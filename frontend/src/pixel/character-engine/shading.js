// Shared pixel-art rendering helpers for the anime character engine.
// All decisions are deterministic and depend only on parameters, the canvas
// layout and the palette, never on time or browser state.
import { bayer, mix } from "../generators/core/color.js";
import { outlineColorFor } from "../generators/core/styles.js";

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function characterRendering(values = {}, layout = {}) {
  const resolution = Math.min(layout.canvasW || layout.width || 64, layout.canvasH || layout.height || 64);
  const detailLevel = Number(values.detailLevel ?? 68) / 100;
  const resolutionDetail = clamp(resolution / 96, 0.28, 2.2);
  return {
    resolution,
    detail: clamp(detailLevel * resolutionDetail, 0.18, 1.8),
    highDetail: resolution >= 96 && detailLevel > 0.45,
    ultraDetail: resolution >= 160 && detailLevel > 0.5,
    lightFromLeft: String(values.lightDirection || "top-left").includes("left"),
    lightFromTop: String(values.lightDirection || "top-left").startsWith("top"),
    lightNone: values.lightDirection === "none",
    outline:
      values.outline !== false &&
      values.outlineStyle !== "none",
    outlineThickness: clamp(Math.round(Number(values.outlineThickness ?? 1)), 1, 2),
  };
}

export function shadeRamp(ramp, normalizedX, rendering, { width = 1, contrast = 1 } = {}) {
  if (!ramp?.length) return -1;
  if (rendering.lightNone) return ramp[Math.min(ramp.length - 1, Math.round(ramp.length * 0.5))];
  const n = clamp(normalizedX, -1, 1);
  const lit = rendering.lightFromLeft ? -n : n;
  const amount = clamp(contrast * (0.5 - lit * 0.36 * width), 0, 1);
  return ramp[clamp(Math.round(amount * (ramp.length - 1)), 0, ramp.length - 1)];
}

export function shadeVertical(ramp, t, { top = 0.72, bottom = 0.36 } = {}) {
  if (!ramp?.length) return -1;
  const amount = top + (bottom - top) * clamp(t, 0, 1);
  return ramp[clamp(Math.round(amount * (ramp.length - 1)), 0, ramp.length - 1)];
}

export function shadeMaskPixel(x, y, amount = 0.75) {
  return bayer(x, y) * amount;
}

export function outlineIndexFor(values, palette, style, color) {
  if (!values.outline || values.outlineStyle === "none") return -1;
  if (values.outlineStyle === "dark") {
    return palette.nearest("#151222");
  }
  if (values.outlineStyle === "colored") {
    return outlineColorFor({ ...style, outline: "colored" }, palette, color);
  }
  if (values.outlineStyle === "selective") {
    return palette.ramp(color || "#38445f", 6)[1];
  }
  return outlineColorFor(style, palette, color);
}

export function applyOutline(grid, values, palette, style, color) {
  const index = outlineIndexFor(values, palette, style, color);
  if (index < 0) return grid;
  grid.outline(index, { diagonal: false });
  if (Number(values.outlineThickness ?? 1) > 1) grid.outline(index, { diagonal: false });
  return grid;
}

// Outlining every rigid part creates black bands at elbows, knees and wrists,
// making characters read as segmented dolls. Opening the connected edge lets
// adjacent parts merge into one silhouette while keeping the outer contour.
export function applyOutlineOpen(grid, values, palette, style, color, { top = false, bottom = false } = {}) {
  if (!top && !bottom) return applyOutline(grid, values, palette, style, color);
  const before = grid.pixels.slice();
  applyOutline(grid, values, palette, style, color);
  const rows = Math.max(1, Number(values.outlineThickness ?? 1));
  if (top) {
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < grid.width; x++)
        if (before[y * grid.width + x] < 0) grid.set(x, y, -1);
  }
  if (bottom) {
    for (let offset = 0; offset < rows; offset++) {
      const y = grid.height - 1 - offset;
      for (let x = 0; x < grid.width; x++)
        if (before[y * grid.width + x] < 0) grid.set(x, y, -1);
    }
  }
  return grid;
}

export function materialPalette(palette, color, material = "fabric") {
  const neutral = material === "metal" || material === "iron";
  const gold = material === "gold";
  const highlightTarget = neutral ? "#f2f6fa" : gold ? "#fff0b8" : "#fffaf0";
  const darkTarget = neutral ? "#151222" : gold ? "#3a280f" : "#201a22";
  const ramp = [
    palette.nearest(mix(color, darkTarget, 0.58)),
    palette.nearest(mix(color, darkTarget, 0.3)),
    palette.nearest(mix(color, darkTarget, 0.12)),
    palette.nearest(color),
    palette.nearest(mix(color, highlightTarget, material === "silk" ? 0.3 : 0.22)),
    palette.nearest(mix(color, highlightTarget, material === "leather" ? 0.35 : 0.48)),
  ];
  return {
    ramp,
    highlight: palette.nearest(highlightTarget),
    mid: ramp[3],
    shadow: ramp[1],
    edge: ramp[0],
    shine: neutral || gold || material === "silk",
  };
}

export function hairPalette(palette, values = {}) {
  const color = values.hairColor || "#6b4a37";
  const highlight = values.hairHighlight || mix(color, "#fffaf0", 0.28);
  const tip = values.hairTipColor || highlight;
  const outline = mix(color, "#151222", 0.62);
  return {
    ramp: [
      palette.nearest(outline),
      palette.nearest(mix(color, "#151222", 0.34)),
      palette.nearest(color),
      palette.nearest(mix(color, highlight, 0.52)),
      palette.nearest(highlight),
      palette.nearest(mix(highlight, "#fffaf0", 0.4)),
    ],
    tip: [
      palette.nearest(mix(tip, "#151222", 0.38)),
      palette.nearest(mix(tip, "#151222", 0.16)),
      palette.nearest(tip),
      palette.nearest(mix(tip, "#fffaf0", 0.35)),
    ],
  };
}

export function fabricFold(x, y, width, height, seed = 0) {
  const nx = x / Math.max(1, width);
  const ny = y / Math.max(1, height);
  return Math.sin(nx * Math.PI * 3 + seed + ny * 2) + (bayer(x, y) - 0.5) * 0.35;
}

export function pixelCluster(x, y, scale = 2) {
  return (x >> scale) + (y >> scale);
}

export function rimLight(grid, color, { side = "left", skip = 0 } = {}) {
  const source = grid.pixels.slice();
  for (let y = 0; y < grid.height; y++) {
    let first = -1;
    let last = -1;
    for (let x = 0; x < grid.width; x++) {
      if (source[y * grid.width + x] >= 0) {
        if (first < 0) first = x;
        last = x;
      }
    }
    if (first < 0) continue;
    const x = side === "left" ? first + skip : last - skip;
    if (x >= 0 && x < grid.width) grid.set(x, y, color);
  }
  return grid;
}

export function clamp01(value) {
  return clamp(value, 0, 1);
}