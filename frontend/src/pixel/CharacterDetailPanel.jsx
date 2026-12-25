import { useMemo } from "react";
import CharacterPreview from "./CharacterPreview";
import { figureArea, useCharacterPreviews } from "./characterPreviews.js";
import { samePicture } from "./character-engine/comparisons.js";
import { DETAIL_PRESETS, describeBudget, resolutionTier } from "./character-engine/detail.js";
import { fullFormHeights, planCharacter } from "./generators/characters/index.js";
import { STYLE_PRESETS, styleById } from "./generators/core/styles.js";

const STATES = {
  rendered: { mark: "●", label: "Drawn" },
  simplified: { mark: "◐", label: "Simplified" },
  omitted: { mark: "○", label: "Left out" },
};
// Cards show the real canvas size, because a preset means something different
// at every size. Only very large canvases are previewed smaller.
const CARD_LIMIT = 256;
const CARD_WIDTH = 78;
const CARD_HEIGHT = 112;

// The top of the figure in whole enlarged pixels: all of a small sprite, head
// and chest of a large one. Shared by all cards, so nothing shifts between them.
function cardView(image) {
  const area = figureArea([image], 1);
  if (!area) return { crop: null, scale: 1 };
  const scale = Math.max(1, Math.floor(CARD_HEIGHT / area.height));
  const width = Math.min(image.width, Math.floor(CARD_WIDTH / scale));
  const height = Math.min(image.height, Math.floor(CARD_HEIGHT / scale));
  return {
    scale,
    crop: { x: Math.floor((image.width - width) / 2), y: Math.min(area.y, image.height - height), width, height },
  };
}

function cardSize({ width, height }) {
  const scale = Math.min(1, CARD_LIMIT / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

function RegionRow({ name, features }) {
  const drawn = features.filter((feature) => feature.level).length;
  return (
    <details className="pg-budget-region">
      <summary>
        <span>{name}</span>
        <span className="pg-budget-dots" aria-hidden="true">
          {features.map((feature) => <i key={feature.id} className={feature.state} />)}
        </span>
        <small>{drawn} of {features.length}</small>
      </summary>
      <ul>
        {features.map((feature) => (
          <li key={feature.id} className={feature.state}>
            <span role="img" aria-label={STATES[feature.state].label}>{STATES[feature.state].mark}</span>
            <div>
              <strong>{feature.label}</strong>
              {feature.level < 2 && (
                <small>
                  {feature.reason}
                  {feature.canvas ? ` Full form from ${feature.canvas}px height.` : feature.cause === "resolution" ? " No canvas is large enough for this figure." : ""}
                </small>
              )}
            </div>
          </li>
        ))}
      </ul>
    </details>
  );
}

// Detail presets with live previews, the art style, and what the pixel budget
// of the current canvas allows.
export default function CharacterDetailPanel({ config, onChange, onStyle }) {
  const locked = config.locked || [];
  const preset = config.params.detailPreset;
  const { width, height } = cardSize(config);
  const cells = useMemo(
    () => Object.keys(DETAIL_PRESETS).map((id) => ({ id, params: id === "custom" ? {} : { detailPreset: id }, width, height })),
    [width, height],
  );
  const { images } = useCharacterPreviews(config, cells);
  const view = useMemo(() => cardView(images.custom || images[preset]), [images, preset]);
  // The custom card repeats the current settings, so it has no picture of its own.
  const twins = useMemo(
    () => Object.keys(DETAIL_PRESETS).filter((id) => id !== "custom" && id !== preset && samePicture(images[id], images[preset])),
    [images, preset],
  );
  const { layout } = useMemo(() => planCharacter(config), [config]);
  const heights = useMemo(() => fullFormHeights(config), [config]);
  const tier = resolutionTier(config.width, config.height);
  const features = describeBudget(layout.budget, heights);
  const regions = [...new Set(features.map((feature) => feature.region))];
  const count = (state) => features.filter((feature) => feature.state === state).length;
  const style = styleById(config.style);
  const presetLocked = locked.includes("detailPreset");
  return (
    <div className="pg-detail">
      <div className="pg-detail-tier">
        <strong>{tier.label} size</strong>
        <span>{config.width}×{config.height}px, the head is {layout.headH}px high</span>
        <p className="pg-small">{tier.summary}.</p>
        {layout.headEnlarged && (
          <p className="pg-small">The head is drawn larger than its proportions ask for, so the face keeps enough pixels.</p>
        )}
      </div>
      <div className="pg-profile-heading">
        <span>Detail preset</span>
        <small>{presetLocked ? "Locked" : "Added on top of your sliders"}</small>
      </div>
      <div className="pg-detail-cards" role="radiogroup" aria-label="Detail preset">
        {Object.entries(DETAIL_PRESETS).map(([id, { label, summary }]) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={preset === id}
            className={preset === id ? "active" : ""}
            disabled={presetLocked}
            title={summary}
            onClick={() => onChange("detailPreset", id)}
          >
            {images[id] ? <CharacterPreview image={images[id]} crop={view.crop} scale={view.scale} label={`${label} preview`} /> : <span className="pg-detail-loading" />}
            {label}
          </button>
        ))}
      </div>
      <p className="pg-small">
        {DETAIL_PRESETS[preset]?.summary}.
        {preset !== "custom" && twins.length > 0 && ` On this canvas it looks the same as ${twins.map((id) => DETAIL_PRESETS[id].label).join(" and ")}.`}
      </p>
      <label className="pg-detail-style">
        Art style
        <select value={config.style} onChange={(event) => onStyle(event.target.value)}>
          {STYLE_PRESETS.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
        </select>
      </label>
      <p className="pg-small">{style.description}</p>
      <details className="pg-budget">
        <summary>
          <span>Pixel budget</span>
          <small>{count("rendered")} drawn, {count("simplified")} simplified, {count("omitted")} left out</small>
        </summary>
        <p className="pg-small">
          A feature is drawn when it stays recognizable at this size. Open a region to see why something is missing.
        </p>
        {regions.map((region) => (
          <RegionRow key={region} name={region} features={features.filter((feature) => feature.region === region)} />
        ))}
      </details>
    </div>
  );
}
