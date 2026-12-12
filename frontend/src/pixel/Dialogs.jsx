import { useEffect, useRef, useState } from "react";
import { PALETTES, createProject } from "./model";
import { BACKGROUNDS, CHARACTER_GROUPS, GENRES } from "./catalog";

export function Modal({ title, children, onClose, className = "" }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={`ps-dialog ${className}`}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="ps-dialog-heading">
        <h2>{title}</h2>
        <button
          aria-label="Close dialog"
          onClick={onClose}
          className="ps-icon-button"
        >
          ×
        </button>
      </div>
      {children}
    </dialog>
  );
}

export function NewProjectDialog({ onCreate, onClose, onDownload }) {
  const [mode, setMode] = useState("sprite"),
    [width, setWidth] = useState(32),
    [height, setHeight] = useState(32);
  const [customSize, setCustomSize] = useState(false);
  const [name, setName] = useState("Untitled sprite"),
    [palette, setPalette] = useState("PICO-8"),
    [archetype, setArchetype] = useState("Village adventurer"),
    [scene, setScene] = useState(""),
    [sample, setSample] = useState(false);
  function chooseMode(next) {
    setMode(next);
    setName(
      next === "background"
        ? "Untitled world"
        : next === "puppet"
          ? "Untitled character"
          : "Untitled sprite",
    );
    setWidth(next === "background" ? 64 : 32);
    setHeight(next === "background" ? 64 : 32);
    setCustomSize(false);
    if (next !== "sprite") setPalette("Storybook");
  }
  return (
    <Modal title="A little canvas. Endless possibilities." onClose={onClose}>
      <p className="ps-muted">
        Choose what you want to make. Every pixel is yours.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onCreate(
            createProject({
              name: name.trim() || "Untitled",
              mode,
              width: Number(width),
              height: Number(height),
              palette,
              archetype,
              sample,
              scene,
            }),
          );
        }}
      >
        <div className="ps-mode-cards">
          {[
            ["sprite", "▦", "Pixel sprite", "Draw & animate frame by frame"],
            [
              "puppet",
              "♧",
              "Modular character",
              "Pose, reskin & animate a rig",
            ],
            [
              "background",
              "▧",
              "Background & tiles",
              "Build seamless little worlds",
            ],
          ].map(([id, icon, title, text]) => (
            <button
              type="button"
              key={id}
              className={mode === id ? "active" : ""}
              aria-pressed={mode === id}
              onClick={() => chooseMode(id)}
            >
              <span className="ps-mode-icon">{icon}</span>
              <strong>{title}</strong>
              <small>{text}</small>
            </button>
          ))}
        </div>
        <label>
          Project name
          <input
            value={name}
            maxLength={100}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </label>
        <div className="ps-form-row">
          <label>
            Canvas preset
            <select
              aria-label="Canvas preset"
              value={customSize ? "custom" : `${width}x${height}`}
              onChange={(e) => {
                setCustomSize(e.target.value === "custom");
                if (e.target.value !== "custom") {
                  const [w, h] = e.target.value.split("x").map(Number);
                  setWidth(w);
                  setHeight(h);
                }
              }}
            >
              {[16, 32, 64, 128, 256].map((s) => (
                <option key={s} value={`${s}x${s}`}>
                  {s} × {s} px
                </option>
              ))}
              <option value="320x180">320 × 180 · Parallax</option>
              <option value="128x72">128 × 72 · Scene</option>
              <option value="custom">Custom size</option>
            </select>
          </label>
          <label>
            Palette
            <select
              value={palette}
              onChange={(e) => setPalette(e.target.value)}
            >
              {Object.keys(PALETTES).map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="ps-form-row">
          <label>
            Width (px)
            <input
              type="number"
              min={1}
              max={512}
              required
              value={width}
              onChange={(e) => {
                setWidth(e.target.value);
                setCustomSize(true);
              }}
            />
          </label>
          <label>
            Height (px)
            <input
              type="number"
              min={1}
              max={512}
              required
              value={height}
              onChange={(e) => {
                setHeight(e.target.value);
                setCustomSize(true);
              }}
            />
          </label>
        </div>
        {mode === "puppet" && (
          <label>
            Character base
            <select
              value={archetype}
              onChange={(e) => setArchetype(e.target.value)}
            >
              {CHARACTER_GROUPS.map((group) => (
                <optgroup key={group.name} label={group.name}>
                  {group.characters.map((character) => (
                    <option key={character.id}>{character.name}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
        )}
        {mode !== "puppet" && (
          <label className="ps-check">
            <input
              type="checkbox"
              checked={sample}
              onChange={(e) => setSample(e.target.checked)}
            />{" "}
            Start with sample artwork
          </label>
        )}
        {mode === "background" && sample && (
          <label>
            Scene artwork
            <select value={scene} onChange={(e) => setScene(e.target.value)}>
              <option value="">Original parallax hills</option>
              {GENRES.map((genre) => (
                <optgroup key={genre} label={genre}>
                  {BACKGROUNDS.filter((entry) => entry.genre === genre).map(
                    (entry) => (
                      <option key={entry.id} value={entry.id}>
                        {entry.name}
                      </option>
                    ),
                  )}
                </optgroup>
              ))}
            </select>
          </label>
        )}
        <div className="ps-dialog-note">
          This starts a new autosaved project on this device.{" "}
          <button type="button" className="ps-text-button" onClick={onDownload}>
            Download your current project
          </button>{" "}
          to keep a copy.
        </div>
        <div className="ps-dialog-actions">
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="ps-primary">
            Create project →
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function ExportDialog({ project, onClose, onExport, busy, error }) {
  const generatedDefaults =
    project.generator?.export || project.generator?.config?.export || {};
  const initialFormat =
    generatedDefaults.format === "webp"
      ? "webp-still"
      : ["png", "jpg", "avif"].includes(generatedDefaults.format)
        ? generatedDefaults.format
        : "png";
  const [format, setFormat] = useState(initialFormat),
    [scale, setScale] = useState(generatedDefaults.scale || 1),
    [padding, setPadding] = useState(1),
    [extrude, setExtrude] = useState(0),
    [trim, setTrim] = useState(false),
    [layout, setLayout] = useState("grid"),
    [engine, setEngine] = useState("generic"),
    [columns, setColumns] = useState(0),
    [pivotMode, setPivotMode] = useState("bottom"),
    [loop, setLoop] = useState(true),
    [dpi, setDpi] = useState(generatedDefaults.dpi || 0),
    [background, setBackground] = useState("#000000"),
    [quality, setQuality] = useState(0.92);
  const isSheet = ["sheet", "atlas"].includes(format);
  const isStill = ["png", "webp-still", "jpg", "avif", "jpg-cmyk"].includes(format);
  const isAnimated = ["gif", "apng", "webp-anim"].includes(format);
  const needsBackground = ["jpg", "jpg-cmyk"].includes(format);
  return (
    <Modal
      title="Send your pixels into the world."
      onClose={busy ? () => {} : onClose}
    >
      <p className="ps-muted">
        Sharp nearest-neighbor pixels, indexed palettes, editable project files,
        and game-ready metadata.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onExport({
            format,
            scale,
            padding,
            extrude,
            trim,
            layout,
            engine,
            columns,
            pivotMode,
            loop,
            dpi,
            background: needsBackground ? background : null,
            quality,
          });
        }}
      >
        <label>
          Export format
          <select
            value={format}
            onChange={(e) => {
              const next = e.target.value;
              setFormat(next);
              if (next === "atlas" && layout === "grid") setLayout("packed");
              if (next === "sheet" && layout === "packed") setLayout("grid");
            }}
            disabled={busy}
          >
            <optgroup label="Still image">
              <option value="png">PNG · Current frame</option>
              <option value="webp-still">WebP · Current frame</option>
              <option value="jpg">JPEG · Current frame</option>
              <option value="avif">AVIF · Current frame (if supported)</option>
              <option value="jpg-cmyk">JPEG · CMYK print conversion</option>
            </optgroup>
            <optgroup label="Sprite sheets">
              <option value="sheet">Sprite sheet + JSON</option>
              <option value="atlas">Packed atlas + metadata</option>
            </optgroup>
            <optgroup label="Animation">
              <option value="gif">Animated GIF + JSON</option>
              <option value="apng">Animated PNG (APNG) + JSON</option>
              <option value="webp-anim">Animated WebP + JSON</option>
            </optgroup>
            {project.mode === "background" && (
              <optgroup label="Background & tiles">
                <option value="tiles">Extruded canvas tiles + JSON</option>
                <option value="tileset">Extruded autotile atlas + JSON</option>
                <option value="parallax">Parallax PNG layers + JSON</option>
              </optgroup>
            )}
            <option value="project">Editable project (.pixel.json)</option>
          </select>
        </label>
        {format !== "project" && (
          <label>
            Pixel scale
            <select
              value={scale}
              onChange={(e) => setScale(Number(e.target.value))}
              disabled={busy}
            >
              {[1, 2, 4, 8].map((n) => (
                <option key={n} value={n}>
                  {n}× · {project.width * n} × {project.height * n} per frame
                </option>
              ))}
            </select>
          </label>
        )}
        {isSheet && (
          <>
            <div className="ps-form-row">
              <label>
                Layout
                <select
                  value={layout}
                  onChange={(e) => setLayout(e.target.value)}
                  disabled={busy}
                >
                  <option value="grid">Grid</option>
                  <option value="horizontal">Horizontal strip</option>
                  <option value="vertical">Vertical strip</option>
                  <option value="packed">Packed (shelf)</option>
                </select>
              </label>
              <label>
                Engine metadata
                <select
                  value={engine}
                  onChange={(e) => setEngine(e.target.value)}
                  disabled={busy}
                >
                  <option value="generic">Generic 2D</option>
                  <option value="godot">Godot</option>
                  <option value="unity">Unity</option>
                </select>
              </label>
            </div>
            <div className="ps-form-row">
              <label>
                Padding (px)
                <input
                  type="number"
                  min={0}
                  max={16}
                  value={padding}
                  onChange={(e) => setPadding(Number(e.target.value))}
                />
              </label>
              <label>
                Extrusion (px)
                <input
                  type="number"
                  min={0}
                  max={8}
                  value={extrude}
                  onChange={(e) => setExtrude(Number(e.target.value))}
                />
              </label>
            </div>
            <div className="ps-form-row">
              <label>
                Columns (0 = auto)
                <input
                  type="number"
                  min={0}
                  max={64}
                  value={columns}
                  onChange={(e) => setColumns(Number(e.target.value))}
                />
              </label>
              <label>
                Pivot
                <select
                  value={pivotMode}
                  onChange={(e) => setPivotMode(e.target.value)}
                >
                  <option value="bottom">Bottom center</option>
                  <option value="center">Center</option>
                  <option value="top-left">Top left</option>
                </select>
              </label>
            </div>
            <label className="ps-check">
              <input
                type="checkbox"
                checked={trim}
                onChange={(e) => setTrim(e.target.checked)}
              />{" "}
              Trim transparent frame edges
            </label>
          </>
        )}
        {isStill && (
          <div className="ps-form-row">
            <label>
              DPI metadata (0 = none)
              <input
                type="number"
                min={0}
                max={1200}
                value={dpi}
                onChange={(e) => setDpi(Number(e.target.value))}
              />
            </label>
            {["webp-still", "jpg", "avif"].includes(format) && (
              <label>
                Quality
                <input
                  type="range"
                  min={0.4}
                  max={1}
                  step={0.02}
                  value={quality}
                  onChange={(e) => setQuality(Number(e.target.value))}
                />
              </label>
            )}
          </div>
        )}
        {needsBackground && (
          <label>
            Background fill
            <input
              type="color"
              value={background}
              onChange={(e) => setBackground(e.target.value)}
            />
          </label>
        )}
        {["tileset", "tiles"].includes(format) && (
          <label>
            Extrusion per edge (px)
            <input
              type="number"
              min={1}
              max={8}
              value={padding}
              onChange={(e) => setPadding(Number(e.target.value))}
              required
            />
          </label>
        )}
        {isAnimated && (
          <>
            <label className="ps-check">
              <input
                type="checkbox"
                checked={loop}
                onChange={(e) => setLoop(e.target.checked)}
              />{" "}
              Loop animation
            </label>
            <p className="ps-dialog-note">
              Animation exports need a server connection. GIF uses 1-bit
              transparency; APNG and animated WebP preserve partial opacity.
            </p>
          </>
        )}
        {format === "jpg-cmyk" && (
          <p className="ps-dialog-note">
            CMYK JPEG is converted server-side. The project itself stays in its
            indexed RGB palette.
          </p>
        )}
        {format === "avif" && (
          <p className="ps-dialog-note">
            AVIF encoding depends on browser support. If unavailable, choose WebP
            or PNG.
          </p>
        )}
        {isSheet && (
          <p className="ps-dialog-note">
            Downloads as a ZIP with the sheet, frame metadata, pivots, frame
            durations, animation tags and engine-specific JSON. Trimming keeps
            sprites tight; extrusion prevents texture bleeding.
          </p>
        )}
        {!["png", "webp-still", "jpg", "avif", "jpg-cmyk", "project"].includes(format) &&
          !isSheet &&
          !isAnimated && (
            <p className="ps-dialog-note">
              Downloads as a ZIP with artwork and JSON metadata for your game
              engine.
            </p>
          )}
        {error && (
          <p className="ps-error" role="alert">
            {error}
          </p>
        )}
        <div className="ps-dialog-actions">
          <button type="button" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="ps-primary" disabled={busy}>
            {busy ? "Preparing export…" : "↓ Download export"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
