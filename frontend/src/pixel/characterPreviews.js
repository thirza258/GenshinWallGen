// Small character renders for cards and comparisons, and the pixel diagnostics.
// They run one after another in a worker of their own, so a row of previews
// never blocks the controls or the main generation.
import { useEffect, useState } from "react";
import { rasterizeRig } from "./generators/animation/keyframes.js";
import { configCacheKey } from "./generators/core/validation.js";
import { validateGeneratorConfig } from "./generators/index.js";
import { createGenerationClient } from "./workers/generationClient.js";

const CACHE_LIMIT = 200;
// Previews follow the controls after a short pause, not on every slider step.
const SETTLE_MS = 160;
const cache = new Map();
let client = null;
const inBackground = (job) => (client ??= createGenerationClient()).run(job);

// The head with some room around it, for enlarged views of the face.
function headArea({ layout, width, height }) {
  const size = Math.min(width, height, Math.max(12, Math.round((layout?.headH || height / 4) * 1.5)));
  const clamp = (value, max) => Math.max(0, Math.min(max, Math.round(value)));
  return {
    x: clamp((layout?.centerX ?? width / 2) - size / 2, width - size),
    y: clamp((layout?.headTop ?? 0) + (layout?.headH || 0) / 2 - size / 2, height - size),
    width: size,
    height: size,
  };
}

// The smallest area around every figure of a group, with a little margin. One
// area for all of them keeps their sizes and positions comparable.
export function figureArea(images, margin = 2) {
  let [left, top, right, bottom] = [Infinity, Infinity, -1, -1];
  let limit = null;
  for (const image of images) {
    if (!image) continue;
    limit = image;
    image.pixels.forEach((value, index) => {
      if (value < 0) return;
      const x = index % image.width;
      const y = Math.floor(index / image.width);
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    });
  }
  if (right < 0) return null;
  const x = Math.max(0, left - margin);
  const y = Math.max(0, top - margin);
  return { x, y, width: Math.min(limit.width, right + 1 + margin) - x, height: Math.min(limit.height, bottom + 1 + margin) - y };
}

function toImage(result) {
  return {
    width: result.width,
    height: result.height,
    palette: result.palette,
    pixels: rasterizeRig(result.rig, result.frames[0].pose, result.width, result.height, { pixelSnap: true }),
    head: headArea(result),
  };
}

function render(config) {
  const key = configCacheKey(config);
  const known = cache.get(key);
  if (known) return known;
  const image = inBackground({ type: "single", config }).then(toImage);
  cache.set(key, image);
  // A failed render may be retried; the oldest entries make room for new ones.
  image.catch(() => cache.delete(key));
  while (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value);
  return image;
}

const cellConfig = (config, { params, ...overrides }) =>
  validateGeneratorConfig({
    ...config,
    ...Object.fromEntries(["width", "height", "style", "palette"].filter((key) => overrides[key] !== undefined).map((key) => [key, overrides[key]])),
    batch: 1,
    params: { ...config.params, animation: "none", ...params },
  });

function useSettled(value) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [value]);
  return settled;
}

// Images for a list of { id, params, width, height, style } variations of one
// character. Earlier images stay visible until their replacement is ready.
// `together` holds everything back until the whole set is complete, for groups
// that share one crop. A cell that cannot be drawn becomes null.
export function useCharacterPreviews(config, cells, { together = false } = {}) {
  const settledConfig = useSettled(config);
  const [images, setImages] = useState({});
  const [pending, setPending] = useState(true);
  useEffect(() => {
    let current = true;
    (async () => {
      setPending(true);
      const finished = {};
      for (const cell of cells) {
        let image = null;
        try {
          image = await render(cellConfig(settledConfig, cell));
        } catch {
          // Shown as unavailable; the main preview reports the actual problem.
        }
        if (!current) return;
        finished[cell.id] = image;
        if (!together) setImages((previous) => ({ ...previous, [cell.id]: image }));
      }
      if (together) setImages(finished);
      setPending(false);
    })();
    return () => {
      current = false;
    };
  }, [settledConfig, cells, together]);
  return { images, pending };
}

// What the diagnostics find in a finished character: undefined until the first
// answer is there, null when none could be given. Looking at every pixel takes a
// moment on large canvases; the last answer stays until the next one is ready.
export function useDiagnosis(result) {
  const [diagnosis, setDiagnosis] = useState();
  useEffect(() => {
    let current = true;
    inBackground({ type: "diagnose", result }).then(
      (found) => current && setDiagnosis(found),
      () => current && setDiagnosis(null),
    );
    return () => {
      current = false;
    };
  }, [result]);
  return diagnosis;
}
