import { useEffect, useMemo, useRef, useState } from "react";
import { Modal } from "./Dialogs";
import { pixelizeReference } from "./generators/reference.js";
import { projectFromReference } from "./generators/apply.js";
import { extractCharacterTraits } from "./character-engine/reference.js";
import { HAIR_STYLE_DEFINITIONS } from "./generators/characters/hair-shape.js";
import { pixelCanvas } from "./render.js";
import { download } from "./export.js";

const CROP_DEFAULT = { x: 0, y: 0, width: 100, height: 100 };

const PRESENTATIONS = ["feminine", "masculine", "androgynous", "neutral", "nonbinary"];
const PROPORTIONS = ["chibi", "super-deformed", "anime-rpg", "standard-anime", "tall-anime"];
const OUTFITS = ["shirt", "jacket", "coat", "robe", "dress", "armor", "hoodie", "tunic", "sailor-uniform", "suit", "gothic", "sci-fi", "magical"];
const BOTTOMS = ["pants", "skirt", "pleated-skirt", "shorts", "leggings", "greaves"];

function cropImageData(imageData, crop) {
  if (!imageData) return null;
  const percent = (value, fallback) => {
    const number = Number(value);
    return Number.isFinite(number) ? Math.max(0, Math.min(100, number)) : fallback;
  };
  const leftPercent = percent(crop.x, 0);
  const topPercent = percent(crop.y, 0);
  const widthPercent = percent(crop.width, 100);
  const heightPercent = percent(crop.height, 100);
  const x = Math.max(0, Math.min(imageData.width - 1, Math.floor((imageData.width * leftPercent) / 100)));
  const y = Math.max(0, Math.min(imageData.height - 1, Math.floor((imageData.height * topPercent) / 100)));
  const width = Math.max(1, Math.min(imageData.width - x, Math.floor((imageData.width * widthPercent) / 100)));
  const height = Math.max(1, Math.min(imageData.height - y, Math.floor((imageData.height * heightPercent) / 100)));
  if (x === 0 && y === 0 && width === imageData.width && height === imageData.height) return imageData;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let row = 0; row < height; row++) {
    const sourceStart = ((y + row) * imageData.width + x) * 4;
    data.set(imageData.data.subarray(sourceStart, sourceStart + width * 4), row * width * 4);
  }
  return { data, width, height };
}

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

export default function ReferenceDialog({
  onClose,
  onUsePalette,
  onOpenProject,
  characterMode = false,
  onUseCharacterTraits = null,
}) {
  const [source, setSource] = useState(null);
  const [sourceUrl, setSourceUrl] = useState("");
  const [imageData, setImageData] = useState(null);
  const [settings, setSettings] = useState(DEFAULTS);
  const [crop, setCrop] = useState(CROP_DEFAULT);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [traitEdits, setTraitEdits] = useState({});
  const [traitError, setTraitError] = useState("");
  const previewRef = useRef(null);
  const fileRef = useRef(null);

  useEffect(() => {
    if (!imageData) return;
    const timer = setTimeout(() => {
      try {
        const cropped = cropImageData(imageData, crop);
        const converted = pixelizeReference({
          rgba: cropped.data,
          width: cropped.width,
          height: cropped.height,
          ...settings,
        });
        setResult(converted);
        setError("");
      } catch (problem) {
        setError(problem.message);
      }
    }, 240);
    return () => clearTimeout(timer);
  }, [imageData, settings, crop]);

  const extraction = useMemo(() => {
    if (!characterMode || !result) return null;
    try {
      return extractCharacterTraits(result);
    } catch (problem) {
      return { error: problem.message };
    }
  }, [characterMode, result]);
  const traits = extraction?.traits
    ? { ...extraction.traits, ...traitEdits }
    : null;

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
      setCrop(CROP_DEFAULT);
      setTraitEdits({});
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

  function updateTrait(key, value) {
    setTraitEdits((previous) => ({ ...previous, [key]: value }));
  }

  function applyCharacterTraits() {
    if (!extraction?.traits || !onUseCharacterTraits) return;
    try {
      onUseCharacterTraits({ ...extraction, traits, palette: result.palette });
    } catch (problem) {
      setTraitError(problem.message);
    }
  }

  return (
    <Modal
      title={characterMode ? "Turn a reference into an editable character" : "Turn a reference into editable pixel art"}
      onClose={onClose}
      className={`pg-reference-dialog${characterMode ? " pg-character-reference-dialog" : ""}`}
    >
      <p className="pg-small">
        The original image stays on your device and is never embedded in the
        generated project. Conversion, crop, background removal and trait
        extraction are fully local and deterministic.
      </p>
      {characterMode && (
        <p className="pg-small">
          Traits are broad design cues (proportion, palette, hair length, outfit
          family). The result is an original character interpretation, not a copy
          of the reference.
        </p>
      )}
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
          {imageData && (
            <div className="pg-reference-crop">
              <div className="pg-section-heading">
                <h3>Crop character</h3>
                <button type="button" onClick={() => setCrop(CROP_DEFAULT)}>
                  Reset
                </button>
              </div>
              <div className="pg-form-row">
                <label>
                  Left %
                  <input
                    type="number"
                    min={0}
                    max={95}
                    value={crop.x}
                    onChange={(e) => setCrop((previous) => ({ ...previous, x: Number(e.target.value) }))}
                  />
                </label>
                <label>
                  Top %
                  <input
                    type="number"
                    min={0}
                    max={95}
                    value={crop.y}
                    onChange={(e) => setCrop((previous) => ({ ...previous, y: Number(e.target.value) }))}
                  />
                </label>
              </div>
              <div className="pg-form-row">
                <label>
                  Width %
                  <input
                    type="number"
                    min={5}
                    max={100}
                    value={crop.width}
                    onChange={(e) => setCrop((previous) => ({ ...previous, width: Number(e.target.value) }))}
                  />
                </label>
                <label>
                  Height %
                  <input
                    type="number"
                    min={5}
                    max={100}
                    value={crop.height}
                    onChange={(e) => setCrop((previous) => ({ ...previous, height: Number(e.target.value) }))}
                  />
                </label>
              </div>
              <p className="pg-small">
                Transparent PNG alpha is preserved. Crop first, then pixelize and
                extract traits.
              </p>
            </div>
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
              {characterMode && traits && (
                <div className="pg-reference-traits">
                  <div className="pg-section-heading">
                    <h3>Editable character traits</h3>
                    <span className="pg-badge">local extraction</span>
                  </div>
                  <div className="pg-form-row">
                    <label>
                      Presentation
                      <select
                        value={traits.genderPresentation || traits.presentation}
                        onChange={(e) => updateTrait("genderPresentation", e.target.value)}
                      >
                        {PRESENTATIONS.map((entry) => (
                          <option key={entry} value={entry}>{entry}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Proportions
                      <select
                        value={traits.proportionPreset}
                        onChange={(e) => updateTrait("proportionPreset", e.target.value)}
                      >
                        {PROPORTIONS.map((entry) => (
                          <option key={entry} value={entry}>{entry}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <div className="pg-form-row">
                    <label>
                      Hairstyle
                      <select
                        value={traits.hairstyle}
                        onChange={(e) => updateTrait("hairstyle", e.target.value)}
                      >
                        {Object.keys(HAIR_STYLE_DEFINITIONS).map((entry) => (
                          <option key={entry} value={entry}>{entry}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Outfit
                      <select
                        value={traits.topStyle}
                        onChange={(e) => updateTrait("topStyle", e.target.value)}
                      >
                        {OUTFITS.map((entry) => (
                          <option key={entry} value={entry}>{entry}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <div className="pg-form-row">
                    <label>
                      Bottoms
                      <select
                        value={traits.bottomStyle}
                        onChange={(e) => updateTrait("bottomStyle", e.target.value)}
                      >
                        {BOTTOMS.map((entry) => (
                          <option key={entry} value={entry}>{entry}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Hair length
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={traits.hairLength}
                        onChange={(e) => updateTrait("hairLength", Number(e.target.value))}
                      />
                    </label>
                  </div>
                  <div className="pg-reference-color-row">
                    {[
                      ["skinTone", "Skin"],
                      ["hairColor", "Hair"],
                      ["irisColor", "Eyes"],
                      ["topColor", "Outfit"],
                      ["bottomColor", "Bottoms"],
                      ["accessoryColor", "Accent"],
                    ].map(([key, label]) => (
                      <label key={key}>
                        <span>{label}</span>
                        <input
                          type="color"
                          value={traits[key]}
                          onChange={(e) => updateTrait(key, e.target.value)}
                        />
                      </label>
                    ))}
                  </div>
                  <p className="pg-small">
                    {extraction?.notes?.[0]} Confidence: palette{" "}
                    {extraction?.confidence?.palette || "unknown"}, hair{" "}
                    {extraction?.confidence?.hair || "unknown"}, proportions{" "}
                    {extraction?.confidence?.proportion || "unknown"}.
                  </p>
                  {traitError && <p className="pg-error">{traitError}</p>}
                </div>
              )}
              {characterMode && extraction?.error && (
                <p className="pg-error">{extraction.error}</p>
              )}
              <div className="pg-action-stack">
                {characterMode && onUseCharacterTraits && traits && (
                  <button type="button" className="pg-primary" onClick={applyCharacterTraits}>
                    Apply traits to Character Studio
                  </button>
                )}
                <button type="button" className={characterMode ? "" : "pg-primary"} onClick={openProject}>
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