import { useEffect, useRef, useState } from "react";
import { Modal } from "./Dialogs";
import { pixelizeReference } from "./generators/reference.js";
import { projectFromReference } from "./generators/apply.js";
import { pixelCanvas } from "./render.js";
import { download } from "./export.js";

const DEFAULTS = {
  outWidth: 64,
  outHeight: 64,
  paletteSize: 24,
  paletteMethod: "median-cut",
  dither: "floyd-steinberg",
  ditherStrength: 0.8,
  alphaThreshold: 0.1,
  backgroundRemoval: true,
  backgroundTolerance: 46,
  outline: false,
  layers: true,
};

export default function ReferenceDialog({ onClose, onUsePalette, onOpenProject }) {
  const [source, setSource] = useState(null);
  const [sourceUrl, setSourceUrl] = useState("");
  const [imageData, setImageData] = useState(null);
  const [settings, setSettings] = useState(DEFAULTS);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const previewRef = useRef(null);
  const fileRef = useRef(null);

  useEffect(() => {
    if (!imageData) return;
    const timer = setTimeout(() => {
      try {
        const converted = pixelizeReference({
          rgba: imageData.data,
          width: imageData.width,
          height: imageData.height,
          ...settings,
        });
        setResult(converted);
        setError("");
      } catch (problem) {
        setError(problem.message);
      }
    }, 240);
    return () => clearTimeout(timer);
  }, [imageData, settings]);

  useEffect(() => {
    const canvas = previewRef.current;
    if (!canvas || !result) return;
    const image = pixelCanvas(result.pixels, result.width, result.height, result.palette);
    canvas.width = result.width;
    canvas.height = result.height;
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0);
  }, [result]);

  function loadFile(event) {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > 30_000_000) {
      setError("Reference images must be smaller than 30 MB.");
      return;
    }
    if (!file.type.startsWith("image/")) {
      setError("Choose a PNG, JPEG, WebP or GIF image.");
      return;
    }
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      if (image.width > 8192 || image.height > 8192) {
        URL.revokeObjectURL(url);
        setError("Reference images must be at most 8192 × 8192 pixels.");
        return;
      }
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(image, 0, 0);
      setImageData(ctx.getImageData(0, 0, image.width, image.height));
      setSource({ width: image.width, height: image.height });
      if (sourceUrl) URL.revokeObjectURL(sourceUrl);
      setSourceUrl(url);
      setError("");
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      setError("This image could not be read.");
    };
    image.src = url;
  }

  function update(key, value) {
    setSettings((previous) => ({ ...previous, [key]: value }));
  }

  function openProject() {
    if (!result) return;
    try {
      const next = projectFromReference(result, {
        name: "Reference pixel art",
      });
      onOpenProject(next);
    } catch (problem) {
      setError(problem.message);
    }
  }

  function downloadPng() {
    if (!result) return;
    const image = pixelCanvas(result.pixels, result.width, result.height, result.palette);
    image.toBlob((blob) => {
      if (blob) download(blob, "reference-pixels.png");
    }, "image/png");
  }

  return (
    <Modal
      title="Turn a reference into editable pixel art"
      onClose={onClose}
      className="pg-reference-dialog"
    >
      <p className="pg-small">
        The original image stays on your device and is never embedded in the
        generated project. Conversion is fully local and deterministic.
      </p>
      <div className="pg-reference-grid">
        <div className="pg-reference-source">
          <div className="pg-section-heading">
            <h3>1. Reference</h3>
            <button type="button" onClick={() => fileRef.current?.click()}>
              Choose image
            </button>
          </div>
          <input
            type="file"
            accept="image/*"
            hidden
            ref={fileRef}
            onChange={loadFile}
          />
          <div className="pg-reference-image">
            {sourceUrl ? (
              <img src={sourceUrl} alt="Imported reference" />
            ) : (
              <div className="pg-preview-empty">
                <strong>No reference yet</strong>
                <p>PNG, JPEG, WebP or GIF · local only</p>
              </div>
            )}
          </div>
          {source && (
            <p className="pg-small">
              Source {source.width} × {source.height} · output {settings.outWidth} ×{" "}
              {settings.outHeight}
            </p>
          )}
        </div>
        <div className="pg-reference-settings">
          <div className="pg-section-heading">
            <h3>2. Pixelize</h3>
          </div>
          <div className="pg-form-row">
            <label>
              Output width
              <input
                type="number"
                min={8}
                max={512}
                value={settings.outWidth}
                onChange={(e) => update("outWidth", Number(e.target.value))}
              />
            </label>
            <label>
              Output height
              <input
                type="number"
                min={8}
                max={512}
                value={settings.outHeight}
                onChange={(e) => update("outHeight", Number(e.target.value))}
              />
            </label>
          </div>
          <div className="pg-form-row">
            <label>
              Palette colors
              <input
                type="number"
                min={2}
                max={128}
                value={settings.paletteSize}
                onChange={(e) => update("paletteSize", Number(e.target.value))}
              />
            </label>
            <label>
              Palette method
              <select
                value={settings.paletteMethod}
                onChange={(e) => update("paletteMethod", e.target.value)}
              >
                <option value="median-cut">Median cut</option>
                <option value="kmeans">K-means</option>
                <option value="frequency">Frequency</option>
                <option value="ramp">Luminance ramp</option>
              </select>
            </label>
          </div>
          <div className="pg-form-row">
            <label>
              Dithering
              <select
                value={settings.dither}
                onChange={(e) => update("dither", e.target.value)}
              >
                <option value="none">None</option>
                <option value="ordered">Ordered Bayer</option>
                <option value="floyd-steinberg">Floyd–Steinberg</option>
                <option value="atkinson">Atkinson</option>
                <option value="jarvis">Jarvis</option>
                <option value="burkes">Burkes</option>
                <option value="sierra">Sierra</option>
                <option value="blue-noise">Blue-noise inspired</option>
              </select>
            </label>
            <label>
              Dither strength
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.ditherStrength}
                onChange={(e) => update("ditherStrength", Number(e.target.value))}
              />
            </label>
          </div>
          <label className="pg-check">
            <input
              type="checkbox"
              checked={settings.backgroundRemoval}
              onChange={(e) => update("backgroundRemoval", e.target.checked)}
            />
            Remove the connected background
          </label>
          {settings.backgroundRemoval && (
            <label className="pg-range-label">
              Background tolerance <span>{settings.backgroundTolerance}</span>
              <input
                type="range"
                min={4}
                max={160}
                value={settings.backgroundTolerance}
                onChange={(e) => update("backgroundTolerance", Number(e.target.value))}
              />
            </label>
          )}
          <label className="pg-check">
            <input
              type="checkbox"
              checked={settings.outline}
              onChange={(e) => update("outline", e.target.checked)}
            />
            Add a one-pixel outline
          </label>
          <label className="pg-check">
            <input
              type="checkbox"
              checked={settings.layers}
              onChange={(e) => update("layers", e.target.checked)}
            />
            Split tones into editable layers
          </label>
          {error && <p className="pg-error" role="alert">{error}</p>}
        </div>
        <div className="pg-reference-result">
          <div className="pg-section-heading">
            <h3>3. Editable pixels</h3>
            {result && <span className="pg-badge">{result.width} × {result.height}</span>}
          </div>
          <div className="pg-reference-canvas">
            <canvas
              ref={previewRef}
              aria-label="Converted pixel-art preview"
              style={{ width: "100%", height: "auto", imageRendering: "pixelated" }}
            />
          </div>
          {result && (
            <>
              <div className="pg-reference-palette">
                {result.palette.map((color) => (
                  <i key={color} style={{ background: color }} title={color} />
                ))}
              </div>
              <p className="pg-small">
                {result.regions.length} detected region
                {result.regions.length === 1 ? "" : "s"} · {result.layers.length} editable
                layers · {result.palette.length} colors
              </p>
              <div className="pg-action-stack">
                <button type="button" className="pg-primary" onClick={openProject}>
                  Open as pixel project
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onUsePalette(result.palette);
                  }}
                >
                  Use palette in generator
                </button>
                <button type="button" onClick={downloadPng}>
                  ↓ Download PNG
                </button>
              </div>
            </>
          )}
          {!result && (
            <p className="pg-small">
              Choose a reference image to extract a palette, silhouette, regions
              and layered pixel artwork.
            </p>
          )}
        </div>
      </div>
      <div className="pg-dialog-actions">
        <button type="button" onClick={onClose}>
          Close
        </button>
      </div>
    </Modal>
  );
}