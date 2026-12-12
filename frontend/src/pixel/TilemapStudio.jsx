import { useEffect, useMemo, useState } from "react";
import ParameterControls from "./ParameterControls";
import { Thumbnail } from "./PixelCanvas";
import {
  TILEMAP_TEMPLATES,
  tilemapDefaults,
  tilemapSchemaFor,
} from "./generators/tilemap/index.js";
import { defaultConfig } from "./generators/index.js";
import { MAP_ALGORITHMS, MAP_LEGEND } from "./generators/tilemap/maps.js";
import { projectFromGeneration } from "./generators/apply.js";
import { createGenerationClient } from "./workers/generationClient.js";
import { download, zipFiles } from "./export.js";
import { pixelCanvas } from "./render.js";
import { saveGeneratedAsset } from "./generatorStore.js";

const MAP_TEMPLATE_LABELS = {
  "dungeon-map": "Dungeon crawl",
  "cave-map": "Cellular cave",
  "forest-map": "Forest overworld",
  "village-map": "Village clearings",
  "cave-wfc": "Wave Function Collapse",
  tileset: "Tileset atlas",
};

export default function TilemapStudio({
  notify,
  onOpenProject,
  onApplyResult,
  initialConfig = null,
}) {
  const initialTemplate =
    initialConfig &&
    TILEMAP_TEMPLATES.some((template) => template.id === initialConfig.template)
      ? initialConfig.template
      : TILEMAP_TEMPLATES[0].id;
  const [templateId, setTemplateId] = useState(initialTemplate);
  const [config, setConfig] = useState(() =>
    initialConfig && initialConfig.kind === "tilemap"
      ? initialConfig
      : defaultConfig("tilemap", initialTemplate, {
          width: 480,
          height: 360,
          palette: "Storybook",
          style: "16-bit-rpg",
        }),
  );
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [tier, setTier] = useState("basic");
  const [client] = useState(() => createGenerationClient());
  const schema = useMemo(
    () => tilemapSchemaFor(templateId),
    [templateId],
  );
  const defaults = useMemo(() => tilemapDefaults(templateId), [templateId]);
  useEffect(
    () => () => {
      client.terminate();
    },
    [client],
  );

  function chooseTemplate(id) {
    setTemplateId(id);
    setConfig(
      defaultConfig("tilemap", id, {
        width: id === "tileset" ? 64 : 480,
        height: id === "tileset" ? 64 : 360,
        palette: config.palette,
        style: config.style,
      }),
    );
    setResult(null);
    setError("");
  }

  async function generate() {
    setBusy(true);
    setProgress(0);
    setError("");
    try {
      const generated = await client.run(
        { type: "single", config },
        {
          onProgress: (event) => setProgress(event.progress || 0),
        },
      );
      setResult(generated);
      notify(
        generated.kind === "map"
          ? `Map generated: ${generated.map.stats.floor} walkable cells.`
          : `Tileset generated: ${generated.tiles.length} autotile variants.`,
      );
    } catch (problem) {
      if (!problem.cancelled) setError(problem.message);
    } finally {
      setBusy(false);
      setProgress(0);
    }
  }

  const preview = useMemo(() => {
    if (!result) return null;
    try {
      return projectFromGeneration(result, { name: "Tilemap preview" });
    } catch {
      return null;
    }
  }, [result]);

  function openProject() {
    if (!result) return;
    try {
      const project = projectFromGeneration(result, {
        name:
          result.kind === "map"
            ? `${templateId} ${result.seed}`
            : `${result.theme} tileset`,
        scaleToProject: true,
      });
      onOpenProject(project, "Tilemap opened as an editable project.");
    } catch (problem) {
      notify(problem.message, true);
    }
  }

  function applyToProject() {
    if (!result) return;
    try {
      onApplyResult(result);
      notify("Tilemap added to the current project.");
    } catch (problem) {
      notify(problem.message, true);
    }
  }

  async function saveAsset() {
    if (!result) return;
    try {
      const image =
        result.kind === "map"
          ? pixelCanvas(result.pixels, result.width, result.height, result.palette)
          : pixelCanvas(result.atlas.pixels, result.atlas.width, result.atlas.height, result.palette);
      const thumbnail = image.toDataURL("image/png");
      await saveGeneratedAsset({
        name: `${templateId} ${result.seed}`,
        kind: result.kind === "map" ? "map" : "tileset",
        generator: templateId,
        seed: result.seed,
        style: config.style,
        palette: config.palette,
        config,
        thumbnail,
        tags: ["tilemap", config.params.theme || result.theme],
      });
      notify("Saved to the generated asset library.");
    } catch (problem) {
      notify(problem.message, true);
    }
  }

  async function downloadAsset() {
    if (!result) return;
    try {
      if (result.kind === "map") {
        const image = pixelCanvas(result.pixels, result.width, result.height, result.palette);
        const blob = await new Promise((resolve) =>
          image.toBlob(resolve, "image/png"),
        );
        download(blob, `${templateId}-${result.seed}.png`);
        download(
          new Blob(
            [
              JSON.stringify(
                {
                  app: "Pixel Studio",
                  algorithm: result.map.algorithm,
                  width: result.map.width,
                  height: result.map.height,
                  tileSize: result.values.tileSize,
                  spawn: result.map.spawn,
                  resources: result.map.resources,
                  rooms: result.map.rooms,
                  cells: result.map.map,
                  legend: MAP_LEGEND,
                  palette: result.palette,
                  generator: config,
                },
                null,
                2,
              ),
            ],
            { type: "application/json" },
          ),
          `${templateId}-${result.seed}.json`,
        );
      } else {
        const image = pixelCanvas(
          result.atlas.pixels,
          result.atlas.width,
          result.atlas.height,
          result.palette,
        );
        const png = await new Promise((resolve) =>
          image.toBlob(resolve, "image/png"),
        );
        const metadata = new Blob(
          [
            JSON.stringify(
              {
                app: "Pixel Studio",
                tileSize: result.tileSize,
                rule: result.rule,
                theme: result.theme,
                palette: result.palette,
                columns: result.atlas.columns,
                rows: result.atlas.rows,
                tiles: result.tiles.map((tile) => ({
                  id: tile.id,
                  mask: tile.mask,
                })),
              },
              null,
              2,
            ),
          ],
          { type: "application/json" },
        );
        download(
          await zipFiles({
            [`${result.theme}-tileset.png`]: png,
            [`${result.theme}-tileset.json`]: metadata,
          }),
          `${result.theme}-tileset.zip`,
        );
      }
    } catch (problem) {
      notify(problem.message, true);
    }
  }

  const mapStats = result?.kind === "map" ? result.map.stats : null;

  return (
    <div className="pg-studio pg-tilemap-studio">
      <aside className="pg-left">
        <div className="pg-panel-heading">
          <div>
            <span className="pg-eyebrow">TILEMAP STUDIO</span>
            <h2>Maps & tilesets</h2>
          </div>
          <button
            type="button"
            className="pg-icon"
            title="Randomize seed"
            onClick={() =>
              setConfig((previous) => ({
                ...previous,
                seed: Math.floor(Math.random() * 4294967295),
              }))
            }
          >
            ⚄
          </button>
        </div>
        <label>
          Generator template
          <select value={templateId} onChange={(e) => chooseTemplate(e.target.value)}>
            {TILEMAP_TEMPLATES.map((template) => (
              <option key={template.id} value={template.id}>
                {MAP_TEMPLATE_LABELS[template.id] || template.name}
              </option>
            ))}
          </select>
        </label>
        <p className="pg-template-description">
          {TILEMAP_TEMPLATES.find((template) => template.id === templateId)?.description}
        </p>
        <label>
          Seed
          <input
            type="number"
            min={0}
            max={4294967295}
            value={config.seed}
            onChange={(e) =>
              setConfig((previous) => ({
                ...previous,
                seed: Number(e.target.value) || 0,
              }))
            }
          />
        </label>
        <div className="pg-tier-tabs" role="tablist" aria-label="Parameter detail">
          {["basic", "advanced", "expert"].map((entry) => (
            <button
              type="button"
              key={entry}
              role="tab"
              aria-selected={tier === entry}
              className={tier === entry ? "active" : ""}
              onClick={() => setTier(entry)}
            >
              {entry}
            </button>
          ))}
        </div>
        <ParameterControls
          schema={schema}
          values={config.params}
          locked={config.locked}
          variations={config.variations}
          onChange={(key, value) =>
            setConfig((previous) => ({
              ...previous,
              params: { ...previous.params, [key]: value },
            }))
          }
          onLock={(key) =>
            setConfig((previous) => ({
              ...previous,
              locked: previous.locked.includes(key)
                ? previous.locked.filter((entry) => entry !== key)
                : [...previous.locked, key],
            }))
          }
          onRandomize={(key) =>
            setConfig((previous) => {
              const descriptor = schema.find((entry) => entry.key === key);
              if (!descriptor) return previous;
              let value = previous.params[key];
              if (["range", "number"].includes(descriptor.type))
                value =
                  descriptor.min +
                  Math.random() * (descriptor.max - descriptor.min);
              else if (descriptor.type === "select")
                value = descriptor.options[Math.floor(Math.random() * descriptor.options.length)];
              else if (descriptor.type === "boolean") value = Math.random() > 0.5;
              return {
                ...previous,
                params: { ...previous.params, [key]: value },
              };
            })
          }
          onReset={(key) =>
            setConfig((previous) => ({
              ...previous,
              params: { ...previous.params, [key]: defaults[key] },
            }))
          }
          onVariation={(key, range) =>
            setConfig((previous) => ({
              ...previous,
              variations: { ...previous.variations, [key]: range },
            }))
          }
          tier={tier}
        />
      </aside>

      <section className="pg-center">
        <div className="pg-toolbar">
          <div className="pg-toolbar-status">
            <span className={`pg-status-dot ${busy ? "busy" : result ? "ready" : ""}`} />
            {busy
              ? `Generating… ${Math.round(progress * 100)}%`
              : result
                ? result.kind === "map"
                  ? "Map ready"
                  : "Tileset ready"
                : "Ready to generate"}
          </div>
          <div className="pg-toolbar-actions">
            <button type="button" className="pg-primary" onClick={() => void generate()} disabled={busy}>
              ⟳ Generate {templateId === "tileset" ? "tileset" : "map"}
            </button>
            {busy && (
              <button type="button" className="pg-danger" onClick={() => client.cancel()}>
                × Cancel
              </button>
            )}
          </div>
        </div>
        {busy && (
          <div className="pg-progress" role="progressbar" aria-valuenow={Math.round(progress * 100)}>
            <span style={{ width: `${Math.max(2, progress * 100)}%` }} />
          </div>
        )}
        {error && <p className="pg-error" role="alert">{error}</p>}
        <div className="pg-preview-stage pg-map-stage">
          {preview ? (
            <>
              <Thumbnail project={preview} scale={1} />
              <div className="pg-preview-meta">
                <span>
                  {result.width} × {result.height} px
                </span>
                <span>Seed {result.seed}</span>
                {result.kind === "map" && (
                  <span>
                    {result.map.width} × {result.map.height} cells ·{" "}
                    {result.values.tileSize} px tiles
                  </span>
                )}
              </div>
            </>
          ) : (
            <div className="pg-preview-empty">
              <strong>Map generation is deterministic</strong>
              <p>
                Generate a dungeon, cave, overworld or tileset. Map exports include
                spawn, resources and collision-ready terrain cells.
              </p>
            </div>
          )}
        </div>
        {result?.kind === "map" && (
          <div className="pg-map-inspector">
            <section className="pg-panel">
              <h3>Map validation</h3>
              {result.validation.valid ? (
                <p className="pg-ok">
                  Connected map · {result.validation.regions} walkable region
                  {result.validation.regions === 1 ? "" : "s"} · spawn accessible
                </p>
              ) : (
                <p className="pg-error">The map has validation issues.</p>
              )}
              <ul className="pg-issues">
                {result.validation.issues.map((issue, index) => (
                  <li key={`${issue.message}-${index}`} className={issue.level}>
                    {issue.message}
                  </li>
                ))}
              </ul>
            </section>
            <section className="pg-panel">
              <h3>Map stats</h3>
              <div className="pg-stat-grid">
                <div>
                  <strong>{mapStats.floor}</strong>
                  <span>walkable</span>
                </div>
                <div>
                  <strong>{mapStats.water}</strong>
                  <span>water</span>
                </div>
                <div>
                  <strong>{mapStats.wall}</strong>
                  <span>wall / void</span>
                </div>
                <div>
                  <strong>{Math.round(mapStats.floorRatio * 100)}%</strong>
                  <span>open</span>
                </div>
              </div>
              <div className="pg-map-legend">
                {MAP_LEGEND.map((entry) => (
                  <span key={entry.value}>
                    <i style={{ background: entry.color }} />
                    {entry.name}
                  </span>
                ))}
              </div>
              <p className="pg-small">
                Spawn {result.map.spawn?.x}, {result.map.spawn?.y} ·{" "}
                {result.map.resources.length} resources · {result.map.rooms.length} rooms
              </p>
            </section>
            <section className="pg-panel">
              <h3>Algorithm</h3>
              <div className="pg-algorithm-list">
                {MAP_ALGORITHMS.map((algorithm) => (
                  <button
                    type="button"
                    key={algorithm}
                    className={config.params.algorithm === algorithm ? "active" : ""}
                    onClick={() =>
                      setConfig((previous) => ({
                        ...previous,
                        params: { ...previous.params, algorithm },
                      }))
                    }
                  >
                    {algorithm}
                  </button>
                ))}
              </div>
            </section>
          </div>
        )}
      </section>

      <aside className="pg-right">
        <section className="pg-panel">
          <div className="pg-panel-heading">
            <div>
              <span className="pg-eyebrow">TILESET</span>
              <h3>Theme & rule</h3>
            </div>
          </div>
          <label>
            Palette
            <select
              value={config.palette}
              onChange={(e) =>
                setConfig((previous) => ({ ...previous, palette: e.target.value }))
              }
            >
              {["Storybook", "PICO-8", "GameBoy", "NES 54"].map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
          <label>
            Visual style
            <select
              value={config.style}
              onChange={(e) =>
                setConfig((previous) => ({ ...previous, style: e.target.value }))
              }
            >
              {["8-bit-retro", "16-bit-rpg", "gba-inspired", "cozy", "dark-fantasy", "cyberpunk"].map(
                (style) => (
                  <option key={style} value={style}>
                    {style}
                  </option>
                ),
              )}
            </select>
          </label>
          <p className="pg-small">
            The tileset atlas includes 16 cardinal, 47 blob or Wang variants.
            Extruded edge pixels are added on export.
          </p>
        </section>
        <section className="pg-panel">
          <div className="pg-panel-heading">
            <div>
              <span className="pg-eyebrow">ACTIONS</span>
              <h3>Use this {result?.kind === "tileset" ? "tileset" : "map"}</h3>
            </div>
          </div>
          <div className="pg-action-stack">
            <button type="button" className="pg-primary" onClick={openProject} disabled={!result}>
              Open as editable project
            </button>
            <button type="button" onClick={applyToProject} disabled={!result}>
              Add to current project
            </button>
            <button type="button" onClick={() => void saveAsset()} disabled={!result}>
              ☆ Save to library
            </button>
            <button type="button" onClick={() => void downloadAsset()} disabled={!result}>
              ↓ Download PNG + JSON
            </button>
          </div>
        </section>
        <section className="pg-panel">
          <h3>Tilemap tips</h3>
          <ul className="pg-tips">
            <li>Use Room & corridor for connected dungeons.</li>
            <li>Cellular automata produce organic caves.</li>
            <li>WFC respects local wall/floor adjacency rules.</li>
            <li>Validation rejects disconnected walkable regions.</li>
            <li>Autotiles preview at 16 px or 12 px cells.</li>
          </ul>
        </section>
      </aside>
    </div>
  );
}