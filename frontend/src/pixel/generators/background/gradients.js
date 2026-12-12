// Multi-stop gradients with ordered dithering and palette quantization.
import { bayer, hexToRgb, mix, nearestIndex } from "../core/color.js";
import { quantizeWithDither } from "../core/dither.js";
import { hashString } from "../core/seed.js";
import { sampleStops } from "../core/paint.js";

export const GRADIENT_TYPES = ["linear", "radial", "conic", "diamond", "mesh"];
export const SPREAD_MODES = ["clamp", "repeat", "reflect"];

export function normalizeStops(stops) {
  const valid = (Array.isArray(stops) ? stops : [])
    .filter(
      (stop) =>
        stop &&
        /^#[0-9a-f]{6}$/i.test(String(stop.color)) &&
        Number.isFinite(Number(stop.position)),
    )
    .map((stop) => ({
      position: Math.max(0, Math.min(1, Number(stop.position))),
      color: String(stop.color).toLowerCase(),
      opacity:
        stop.opacity === undefined
          ? 1
          : Number(stop.opacity) <= 1
            ? Math.max(0, Math.min(1, Number(stop.opacity)))
            : Math.max(0, Math.min(100, Number(stop.opacity))) / 100,
    }))
    .sort((a, b) => a.position - b.position);
  if (!valid.length)
    return [
      { position: 0, color: "#000000", opacity: 1 },
      { position: 1, color: "#ffffff", opacity: 1 },
    ];
  if (valid.length === 1)
    return [
      { ...valid[0], position: 0 },
      { ...valid[0], position: 1 },
    ];
  if (valid[0].position > 0) valid.unshift({ ...valid[0], position: 0 });
  if (valid.at(-1).position < 1)
    valid.push({ ...valid.at(-1), position: 1 });
  return valid;
}

function applySpread(t, spread) {
  if (spread === "repeat") return t - Math.floor(t);
  if (spread === "reflect") {
    const period = 2;
    const value = ((t % period) + period) % period;
    return value > 1 ? 2 - value : value;
  }
  return Math.max(0, Math.min(1, t));
}

export function gradientParameter(type, x, y, options) {
  const {
    angle = 90,
    centerX = 0.5,
    centerY = 0.5,
    spread = "clamp",
    width = 1,
    height = 1,
  } = options;
  const u = width > 1 ? x / (width - 1) : 0.5;
  const v = height > 1 ? y / (height - 1) : 0.5;
  const dx = u - centerX;
  const dy = v - centerY;
  const radians = (angle * Math.PI) / 180;
  let t;
  if (type === "radial") {
    const radius = Math.hypot(
      Math.max(centerX, 1 - centerX),
      Math.max(centerY, 1 - centerY),
    );
    t = Math.hypot(dx, dy) / (radius || 1);
  } else if (type === "conic") {
    t = (Math.atan2(dy, dx) + Math.PI) / (Math.PI * 2);
    t = (t + angle / 360) % 1;
  } else if (type === "diamond") {
    t = Math.abs(dx) + Math.abs(dy);
  } else if (type === "mesh") {
    // Mesh corners: stop 0 = top-left, 1 = top-right, 2 = bottom-left,
    // 3 = bottom-right. Missing corners fall back to a radial blend.
    return { u, v, t: Math.max(0, Math.min(1, Math.hypot(dx, dy))) };
  } else {
    t = (dx * Math.cos(radians) + dy * Math.sin(radians)) + 0.5;
  }
  return { u, v, t: applySpread(t, spread) };
}

export function gradientColorAt(stops, t, mesh = null) {
  const sorted = normalizeStops(stops);
  if (!mesh) {
    const color = sampleStops(sorted, t);
    const right = sorted.find((stop) => stop.position >= t) || sorted.at(-1);
    return { color, opacity: right.opacity };
  }
  const corners = [0, 1, 2, 3].map(
    (index) => sorted[Math.min(sorted.length - 1, index)],
  );
  const top = mix(corners[0].color, corners[1].color, mesh.u);
  const bottom = mix(corners[2].color, corners[3].color, mesh.u);
  return { color: mix(top, bottom, mesh.v), opacity: 1 };
}

export function renderGradient(grid, paletteContext, options = {}) {
  const {
    type = "linear",
    stops = [],
    angle = 90,
    centerX = 0.5,
    centerY = 0.5,
    spread = "clamp",
    dither = true,
    ditherAmount = 0.5,
    ditherAlgorithm = "ordered",
    grain = 0,
    grainAmount = 0,
    seed = 1,
    transparent = false,
  } = options;
  const width = grid.width;
  const height = grid.height;
  const normalized = normalizeStops(stops);
  const base = hashString(`gradient:${seed}`);
  if (!["ordered", "none"].includes(ditherAlgorithm)) {
    const rgb = new Float32Array(width * height * 3);
    const alpha = new Uint8Array(width * height);
    const before = grid.pixels.slice();
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const index = y * width + x;
        const { u, v, t } = gradientParameter(type, x, y, {
          angle,
          centerX,
          centerY,
          spread,
          width,
          height,
        });
        const sampled =
          type === "mesh"
            ? gradientColorAt(normalized, t, { u, v })
            : gradientColorAt(normalized, t);
        let color = sampled.color;
        const existing = before[index];
        if (sampled.opacity <= 0.02) {
          if (transparent) alpha[index] = 0;
          else color = existing >= 0 ? paletteContext.color(existing) : color;
        } else if (sampled.opacity < 0.98 && existing >= 0) {
          color = mix(paletteContext.color(existing), color, sampled.opacity);
          alpha[index] = 1;
        } else alpha[index] = 1;
        const [r, g, b] = hexToRgb(color);
        rgb[index * 3] = r;
        rgb[index * 3 + 1] = g;
        rgb[index * 3 + 2] = b;
      }
    const pixels = quantizeWithDither(
      rgb,
      width,
      height,
      paletteContext.hexes,
      {
        algorithm: ditherAlgorithm,
        strength: ditherAmount,
        alpha,
        alphaThreshold: 0.5,
        seed,
      },
    );
    for (let index = 0; index < pixels.length; index++)
      if (!alpha[index] && before[index] >= 0) pixels[index] = before[index];
    grid.pixels = pixels;
    return grid;
  }
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const { u, v, t } = gradientParameter(type, x, y, {
        angle,
        centerX,
        centerY,
        spread,
        width,
        height,
      });
      const threshold = dither ? bayer(x, y, 8) * ditherAmount * 0.08 : 0;
      const sampled =
        type === "mesh"
          ? gradientColorAt(normalized, t, { u, v })
          : gradientColorAt(normalized, Math.max(0, Math.min(1, t + threshold)));
      let color = sampled.color;
      let opacity = sampled.opacity;
      if (grain && grainAmount > 0) {
        const noise =
          ((Math.imul(x * 374761393 + y * 668265263 + base, 1274126177) >>>
            0) %
            1000) /
          1000;
        color = mix(color, noise > 0.5 ? "#ffffff" : "#000000", grainAmount * 0.12);
        opacity = Math.max(0, opacity - (noise < grainAmount ? 0.15 : 0));
      }
      const existing = grid.get(x, y);
      if (opacity <= 0.02) {
        if (transparent) grid.set(x, y, -1);
        continue;
      }
      if (opacity < 0.98) {
        if (existing < 0) {
          if (transparent) {
            grid.set(x, y, -1);
            continue;
          }
        } else {
          color = mix(paletteContext.color(existing), color, opacity);
        }
      }
      grid.set(x, y, nearestIndex(hexToRgb(color), paletteContext.rgb));
    }
  return grid;
}

export function addStop(stops, stop) {
  return normalizeStops([...stops, stop]);
}

export function removeStop(stops, index) {
  const next = [...stops];
  if (next.length <= 2) return normalizeStops(next);
  next.splice(index, 1);
  return normalizeStops(next);
}

export function moveStop(stops, index, position) {
  return normalizeStops(
    stops.map((stop, i) =>
      i === index ? { ...stop, position } : stop,
    ),
  );
}

export function duplicateStop(stops, index) {
  const stop = stops[index];
  if (!stop) return stops;
  return addStop(stops, { ...stop, position: Math.min(1, stop.position + 0.05) });
}

export const GRADIENT_PRESETS = [
  {
    id: "clear-day",
    name: "Clear day",
    type: "linear",
    stops: [
      { position: 0, color: "#3a77b5", opacity: 1 },
      { position: 0.55, color: "#7fbbe0", opacity: 1 },
      { position: 1, color: "#d8edf0", opacity: 1 },
    ],
  },
  {
    id: "sunset",
    name: "Sunset",
    type: "linear",
    stops: [
      { position: 0, color: "#2b1d4c", opacity: 1 },
      { position: 0.42, color: "#9a4f78", opacity: 1 },
      { position: 0.72, color: "#e07a68", opacity: 1 },
      { position: 1, color: "#f9cf8a", opacity: 1 },
    ],
  },
  {
    id: "magic",
    name: "Magic dusk",
    type: "radial",
    stops: [
      { position: 0, color: "#ffd0e8", opacity: 1 },
      { position: 0.35, color: "#b45fc1", opacity: 1 },
      { position: 0.72, color: "#5b2f86", opacity: 1 },
      { position: 1, color: "#241447", opacity: 1 },
    ],
  },
  {
    id: "night",
    name: "Starry night",
    type: "linear",
    stops: [
      { position: 0, color: "#0b0f2a", opacity: 1 },
      { position: 0.55, color: "#1b2650", opacity: 1 },
      { position: 1, color: "#39406e", opacity: 1 },
    ],
  },
  {
    id: "cave",
    name: "Cave depth",
    type: "radial",
    stops: [
      { position: 0, color: "#3d4560", opacity: 1 },
      { position: 0.5, color: "#22283f", opacity: 1 },
      { position: 1, color: "#11141f", opacity: 1 },
    ],
  },
  {
    id: "golden",
    name: "Golden hour",
    type: "linear",
    stops: [
      { position: 0, color: "#5a3a52", opacity: 1 },
      { position: 0.45, color: "#c07a5a", opacity: 1 },
      { position: 0.78, color: "#efb568", opacity: 1 },
      { position: 1, color: "#fff0d7", opacity: 1 },
    ],
  },
];