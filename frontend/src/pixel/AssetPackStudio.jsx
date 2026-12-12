import { useEffect, useMemo, useState } from "react";
import { Thumbnail } from "./PixelCanvas";
import {
  buildAssetPack,
  PACK_THEMES,
  EXPORT_TARGETS,
} from "./generators/assetPack.js";
import { STYLE_PRESETS } from "./generators/core/styles.js";
import { PALETTE_NAMES } from "./generators/core/palettes.js";
import { projectFromGeneration } from "./generators/apply.js";
import { createGenerationClient } from "./workers/generationClient.js";
import { download, pngBlob, zipFiles } from "./export.js";
import { renderFrame } from "./render.js";
import {
  createCollection,
  saveGeneratedAsset,
  updateCollection,
} from "./generatorStore.js";

const DEFAULT_PACK = {
  theme: "fantasy-forest",
  style: "16-bit-rpg",
  palette: "Storybook",
  seed: 7,
  backgroundCount: 3,
  objectCount: 8,
  characterCount: 2,
  includeTiles: true,
  includeAnimations: true,
  includeEffects: true,
  includeUi: true,
  includeCreatures: true,
  exportTarget: "generic",
  backgroundWidth: 256,
  objectSize: 64,
  characterSize: 64,
};

function thumbnailFromResult(result, name) {
  const project = projectFromGeneration(result, { name });
  const frame = renderFrame(project, 0);
  const target = document.createElement("canvas");
  const scale = Math.max(1, Math.min(4, Math.floor(160 / Math.max(frame.width, frame.height))));
  target.width = Math.max(1, frame.width * scale);
  target.height = Math.max(1, frame.height * scale);
  const ctx = target.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(frame, 0, 0, target.width, target.height);
  return target.toDataURL("image/png");
}

function PackCard({ entry, onOpen, busy }) {
  const preview = useMemo(() => {
    try {
      return projectFromGeneration(entry.result, { name: entry.name });
    } catch {
      return null;
    }
  }, [entry]);
  return (
    <article className="pg-pack-card">
      <div className="pg-pack-thumb">
        {preview ? <Thumbnail project={preview} /> : <span>{entry.type}</span>}
      </div>
      <div className="pg-pack-card-body">
        <strong>{entry.name}</strong>
        <small>
          {entry.type} · {entry.result.template || entry.config.template} · seed{" "}
          {entry.result.seed}
        </small>
        <div className="pg-inline-actions">
          <button type="button" onClick={() => onOpen(entry)} disabled={busy}>
            Open
          </button>
        </div>
      </div>
    </article>
  );
}

export default function AssetPackStudio({ notify, onOpenProject }) {
  const [config, setConfig] = useState(DEFAULT_PACK);
  const [generated, setGenerated] = useState(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState("");
  const [error, setError] = useState("");
  const [client] = useState(() => createGenerationClient());
  const pack = useMemo(() => buildAssetPack(config), [config]);

  useEffect(
    () => () => {
      client.terminate();
    },
    [client],
  );

  function update(key, value) {
    setConfig((previous) => ({ ...previous, [key]: value }));
    setGenerated(null);
    setError("");
  }

  async function generatePack() {
    setBusy(true);
    setError("");
    setProgress(0);
    setStage("building pack");
    try {
      const result = await client.run(
        { type: "pack", config },
        {
          onProgress: (event) => {
            setProgress(event.progress || 0);
            setStage(event.asset?.name || event.stage || "generating");
          },
        },
      );
      setGenerated(result);
      notify(`Asset pack generated: ${result.results.length} assets.`);
    } catch (problem) {
      if (!problem.cancelled) setError(problem.message);
    } finally {
      setBusy(false);
      setStage("");
    }
  }

  function openAsset(entry) {
    try {
      const project = projectFromGeneration(entry.result, { name: entry.name });
      onOpenProject(project, `${entry.name} opened as an editable project.`);
    } catch (problem) {
      notify(problem.message, true);
    }
  }

  async function savePack() {
    if (!generated) return;
    setBusy(true);
    setStage("saving to library");
    try {
      const collection = await createCollection(
        generated.name,
        `${generated.genre} · ${generated.assets.length} coordinated assets`,
      );
      const assetIds = [];
      for (let index = 0; index < generated.results.length; index++) {
        const entry = generated.results[index];
        setProgress(index / generated.results.length);
        let thumbnail = null;
        try {
          thumbnail = thumbnailFromResult(entry.result, entry.name);
        } catch {
          thumbnail = null;
        }
        const saved = await saveGeneratedAsset({
          name: entry.name,
          kind: entry.result.kind,
          generator: entry.result.template || entry.config.template,
          generatorVersion: entry.result.engineVersion,
          seed: entry.result.seed,
          style: generated.style,
          palette: generated.palette,
          config: entry.config,
          thumbnail,
          tags: [generated.themeName, entry.type, generated.exportTarget],
          description: `${generated.name} · coordinated ${entry.type} asset`,
          collectionIds: [collection.id],
        });
        assetIds.push(saved.id);
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
      await updateCollection(collection.id, { assetIds });
      notify(`Saved “${generated.name}” as a collection with ${assetIds.length} assets.`);
    } catch (problem) {
      setError(problem.message);
    } finally {
      setBusy(false);
      setProgress(0);
      setStage("");
    }
  }

  async function downloadPack() {
    if (!generated) return;
    setBusy(true);
    setStage("packing files");
    try {
      const files = {};
      for (let index = 0; index < generated.results.length; index++) {
        const entry = generated.results[index];
        setProgress(index / generated.results.length);
        try {
          const project = projectFromGeneration(entry.result, { name: entry.name });
          const frame = renderFrame(project, 0);
          const filename = `${String(index + 1).padStart(3, "0")}-${entry.name
            .replace(/[^a-z0-9]+/gi, "-")
            .toLowerCase()
            .slice(0, 60)}.png`;
          files[filename] = await pngBlob(frame);
        } catch {
          // A single asset failing to serialize should not abort the pack.
        }
        files[`${String(index + 1).padStart(3, "0")}-${entry.type}.json`] = new Blob(
          [
            JSON.stringify(
              {
                asset_id: entry.assetId,
                name: entry.name,
                type: entry.type,
                exportTarget: generated.exportTarget,
                config: entry.config,
                metadata: {
                  seed: entry.result.seed,
                  generator: entry.result.template,
                  generatorVersion: entry.result.engineVersion,
                  palette: generated.palette,
                  style: generated.style,
                },
              },
              null,
              2,
            ),
          ],
          { type: "application/json" },
        );
      }
      files["pack.json"] = new Blob(
        [
          JSON.stringify(
            {
              app: "Pixel Studio Asset Pack",
              version: 1,
              pack: {
                name: generated.name,
                theme: generated.theme,
                genre: generated.genre,
                style: generated.style,
                palette: generated.palette,
                seed: generated.seed,
                exportTarget: generated.exportTarget,
              },
              assets: generated.assets.map((asset) => ({
                id: asset.id,
                name: asset.name,
                type: asset.type,
                template: asset.template,
                config: asset.config,
              })),
            },
            null,
            2,
          ),
        ],
        { type: "application/json" },
      );
      const zip = await zipFiles(files);
      download(zip, `${generated.theme}-asset-pack.zip`);
      notify("Asset pack downloaded.");
    } catch (problem) {
      setError(problem.message);
    } finally {
      setBusy(false);
      setProgress(0);
      setStage("");
    }
  }

  const compatibility = generated?.compatibility || pack?.compatibility;

  return (
    <div className="pg-studio pg-pack-studio">
      <aside className="pg-left">
        <div className="pg-panel-heading">
          <div>
            <span className="pg-eyebrow">ASSET PACK STUDIO</span>
            <h2>Connected game art</h2>
          </div>
          <button
            type="button"
            className="pg-icon"
            title="Randomize pack seed"
            onClick={() => update("seed", Math.floor(Math.random() * 4294967295))}
          >
            ⚄
          </button>
        </div>
        <label>
          Theme
          <select value={config.theme} onChange={(e) => update("theme", e.target.value)}>
            {Object.entries(PACK_THEMES).map(([id, theme]) => (
              <option key={id} value={id}>
                {theme.name} · {theme.genre}
              </option>
            ))}
          </select>
        </label>
        <label>
          Visual style
          <select value={config.style} onChange={(e) => update("style", e.target.value)}>
            {STYLE_PRESETS.map((style) => (
              <option key={style.id} value={style.id}>
                {style.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Palette
          <select value={config.palette} onChange={(e) => update("palette", e.target.value)}>
            {PALETTE_NAMES.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        <label>
          Master seed
          <input
            type="number"
            min={0}
            max={4294967295}
            value={config.seed}
            onChange={(e) => update("seed", Number(e.target.value) || 0)}
          />
        </label>
        <div className="pg-form-row">
          <label>
            Backgrounds
            <input
              type="number"
              min={1}
              max={5}
              value={config.backgroundCount}
              onChange={(e) => update("backgroundCount", Number(e.target.value) || 1)}
            />
          </label>
          <label>
            Objects
            <input
              type="number"
              min={1}
              max={24}
              value={config.objectCount}
              onChange={(e) => update("objectCount", Number(e.target.value) || 1)}
            />
          </label>
        </div>
        <div className="pg-form-row">
          <label>
            Characters
            <input
              type="number"
              min={1}
              max={6}
              value={config.characterCount}
              onChange={(e) => update("characterCount", Number(e.target.value) || 1)}
            />
          </label>
          <label>
            Export target
            <select
              value={config.exportTarget}
              onChange={(e) => update("exportTarget", e.target.value)}
            >
              {EXPORT_TARGETS.map((target) => (
                <option key={target}>{target}</option>
              ))}
            </select>
          </label>
        </div>
        <label>
          Background resolution
          <select
            value={config.backgroundWidth}
            onChange={(e) => update("backgroundWidth", Number(e.target.value))}
          >
            {[128, 192, 256, 320].map((value) => (
              <option key={value} value={value}>
                {value} × {Math.round((value * 9) / 16)}
              </option>
            ))}
          </select>
        </label>
        <div className="pg-toggle-grid">
          {[
            ["includeTiles", "Tilesets"],
            ["includeAnimations", "Animations"],
            ["includeEffects", "VFX"],
            ["includeUi", "UI"],
            ["includeCreatures", "Creatures"],
          ].map(([key, label]) => (
            <button
              type="button"
              key={key}
              className={config[key] ? "active" : ""}
              aria-pressed={config[key]}
              onClick={() => update(key, !config[key])}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="pg-small">
          Every asset inherits the pack style, palette, scale, lighting direction
          and naming convention. The configuration of each asset is preserved.
        </p>
      </aside>

      <section className="pg-center">
        <div className="pg-toolbar">
          <div className="pg-toolbar-status">
            <span className={`pg-status-dot ${busy ? "busy" : generated ? "ready" : ""}`} />
            {busy
              ? `${stage || "Generating"}${progress ? ` · ${Math.round(progress * 100)}%` : ""}`
              : generated
                ? `${generated.results.length} assets generated`
                : `${pack?.assets.length || 0} assets planned`}
          </div>
          <div className="pg-toolbar-actions">
            <button type="button" className="pg-primary" onClick={() => void generatePack()} disabled={busy}>
              ✦ Generate pack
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
        <div className="pg-pack-summary">
          <div>
            <span className="pg-eyebrow">PACK</span>
            <h2>{pack?.name}</h2>
            <p>
              {pack?.genre} · style {pack?.style} · palette {pack?.palette} ·{" "}
              {pack?.assets.length} planned assets
            </p>
          </div>
          <div className="pg-pack-counts">
            {pack?.counts &&
              Object.entries(pack.counts).map(([key, value]) => (
                <span key={key}>
                  <strong>{value}</strong>
                  {key}
                </span>
              ))}
          </div>
        </div>
        {compatibility && compatibility.issues.length > 0 && (
          <ul className="pg-issues">
            {compatibility.issues.map((issue) => (
              <li key={issue.message} className={issue.level}>
                {issue.message}
              </li>
            ))}
          </ul>
        )}
        {generated ? (
          <div className="pg-pack-grid">
            {generated.results.map((entry) => (
              <PackCard
                key={entry.assetId}
                entry={entry}
                onOpen={openAsset}
                busy={busy}
              />
            ))}
          </div>
        ) : (
          <div className="pg-pack-plan">
            {(pack?.assets || []).map((asset) => (
              <div className="pg-pack-plan-row" key={asset.id}>
                <span className={`pg-kind-dot pg-kind-${asset.type}`} />
                <div>
                  <strong>{asset.name}</strong>
                  <small>
                    {asset.type} · {asset.template} · seed {asset.config.seed}
                  </small>
                </div>
              </div>
            ))}
          </div>
        )}
        {generated && (
          <div className="pg-inline-actions pg-pack-actions">
            <button type="button" onClick={() => void savePack()} disabled={busy}>
              ☆ Save pack as collection
            </button>
            <button type="button" onClick={() => void downloadPack()} disabled={busy}>
              ↓ Download ZIP (PNGs + metadata)
            </button>
          </div>
        )}
      </section>

      <aside className="pg-right">
        <section className="pg-panel">
          <h3>Asset relationships</h3>
          <ul className="pg-tips">
            <li>One shared palette and style profile.</li>
            <li>Matching lighting direction and shading.</li>
            <li>Consistent native pixel scale.</li>
            <li>Animation frames for the pack hero.</li>
            <li>Godot / Unity / generic metadata.</li>
          </ul>
        </section>
        <section className="pg-panel">
          <h3>Pack contents</h3>
          <div className="pg-stat-grid">
            {(pack?.assets || []).reduce(
              (counts, asset) => {
                counts[asset.type] = (counts[asset.type] || 0) + 1;
                return counts;
              },
              {},
            ) &&
              Object.entries(
                (pack?.assets || []).reduce((counts, asset) => {
                  counts[asset.type] = (counts[asset.type] || 0) + 1;
                  return counts;
                }, {}),
              ).map(([type, count]) => (
                <div key={type}>
                  <strong>{count}</strong>
                  <span>{type}</span>
                </div>
              ))}
          </div>
          <p className="pg-small">
            Saving a pack writes each asset to the generated library and groups
            them in a collection. The ZIP includes a PNG preview of every asset and
            its full generation configuration.
          </p>
        </section>
        <section className="pg-panel">
          <h3>Export target</h3>
          <p className="pg-small">
            {config.exportTarget === "godot"
              ? "Godot sprite frames, regions, pivots and animation tags are included in JSON."
              : config.exportTarget === "unity"
                ? "Unity TexturePacker-style frame data with source sizes and pivots is included."
                : "Generic sprite-sheet and per-asset JSON metadata for any 2D engine."}
          </p>
        </section>
      </aside>
    </div>
  );
}