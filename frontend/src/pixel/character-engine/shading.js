// Shared pixel-art rendering helpers for the anime character engine.
// All decisions are deterministic and depend only on parameters, the canvas
// layout and the palette, never on time or browser state.
import { bayer } from "../generators/core/color.js";
import { RAMP, materialColor } from "./palette.js";

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

// Vectors point toward the light. Negative y is up.
const LIGHTS = {
  "top-left": [-0.8, -0.6],
  "top-right": [0.8, -0.6],
  "front-left": [-0.55, 0],
  "front-right": [0.55, 0],
  top: [0, -1],
  none: [0, 0],
};
export const DEFAULT_SHADOW_DIRECTION = 315;

export function lightVector(values = {}) {
  const legacy = Number(values.shadowDirection ?? DEFAULT_SHADOW_DIRECTION);
  // The legacy angle only takes over when someone moves it off its default.
  if (values.lightDirection !== "none" && legacy !== DEFAULT_SHADOW_DIRECTION) {
    const angle = (legacy * Math.PI) / 180;
    return [Math.sin(angle), -Math.cos(angle)];
  }
  return LIGHTS[values.lightDirection] || LIGHTS["top-left"];
}

export function characterRendering(values = {}, layout = {}) {
  const resolution = Math.min(layout.canvasW || layout.width || 64, layout.canvasH || layout.height || 64);
  const style = layout.renderStyle || {};
  const detailLevel = clamp((Number(values.detailLevel ?? 68) / 100) * (0.55 + (style.detail ?? 0.65) * 0.7), 0, 1.2);
  const [lx, ly] = lightVector(values);
  const artStyle = values.artStyle;
  return {
    resolution,
    detail: clamp(detailLevel * clamp(resolution / 96, 0.28, 2.2), 0.12, 2),
    detailLevel,
    highDetail: resolution >= 96 && detailLevel > 0.4,
    ultraDetail: resolution >= 160 && detailLevel > 0.5,
    lx,
    ly,
    lightFromLeft: lx < 0 || (lx === 0 && ly <= 0),
    lightNone: lx === 0 && ly === 0,
    flat: style.shading === "flat" || artStyle === "retro",
    dither: style.shading === "dither" ? clamp(style.dither ?? 0.6, 0.2, 1) : 0,
    soft: artStyle === "soft-anime",
    crisp: artStyle === "modern-anime" || artStyle === "high-detail",
    outline: values.outline !== false && values.outlineStyle !== "none",
    outlineThickness: clamp(Math.round(Number(values.outlineThickness ?? 1)), 1, 2),
    // One design pixel at 128 px. Details scale instead of vanishing at 256 px.
    unit: Math.max(1, Math.round((layout.targetH || resolution) / 110)),
  };
}

// Cel-shaded tone for a surface normal: mostly base colour, a crisp shadow on
// the far side and a narrow light on the near side. Returns a ramp slot.
export function tone(rendering, nx, ny = 0, x = 0, y = 0, bias = 0) {
  if (rendering.lightNone) return RAMP.base;
  let amount = rendering.lx * nx + rendering.ly * ny * 0.75 + bias;
  if (rendering.dither) amount += bayer(x, y, 4) * 0.55 * rendering.dither;
  if (rendering.flat) return amount < -0.34 ? RAMP.shadow : RAMP.base;
  if (rendering.soft) return amount < -0.56 ? RAMP.shadow : amount > 0.42 ? RAMP.light : RAMP.base;
  if (rendering.highDetail && amount < -0.8) return RAMP.deep;
  if (amount < -0.36) return RAMP.shadow;
  if (rendering.crisp && rendering.highDetail && amount > 0.84) return RAMP.highlight;
  if (amount > 0.54) return RAMP.light;
  return RAMP.base;
}

export function materialPalette(palette, color, material = "fabric") {
  const ramp = palette.tones(materialColor(color, material));
  return {
    kind: material,
    ramp,
    highlight: ramp[RAMP.highlight],
    mid: ramp[RAMP.base],
    shadow: ramp[RAMP.shadow],
    edge: ramp[RAMP.deep],
    shine: ["metal", "iron", "gold", "silk", "ice"].includes(material),
  };
}

// Materials have different light responses, not just different tints.
export function materialTone(material, rendering, nx, ny, x, y, bias = 0) {
  const base = tone(rendering, nx, ny, x, y, bias);
  if (rendering.lightNone || rendering.flat) return base;
  const amount = rendering.lx * nx + rendering.ly * ny * 0.75;
  switch (material) {
    case "metal":
    case "iron":
    case "gold":
      if (amount > 0.34 && amount < 0.62) return material === "iron" ? RAMP.highlight : RAMP.specular;
      if (amount >= 0.62) return RAMP.light;
      if (amount < -0.78) return RAMP.light;
      if (amount < -0.2) return amount < -0.52 ? RAMP.deep : RAMP.shadow;
      return base;
    case "silk":
      if (amount > 0.2 && amount < 0.46) return RAMP.highlight;
      return base;
    case "leather":
      if (amount > 0.5) return (x + y) % 5 === 0 ? RAMP.highlight : RAMP.light;
      if (amount < -0.12) return amount < -0.6 ? RAMP.deep : RAMP.shadow;
      return base;
    case "ice":
      if ((x * 3 + y * 5) % 17 === 0) return RAMP.specular;
      if ((x - y + 64) % 9 === 0) return RAMP.highlight;
      return base;
    case "knit":
      return (x + (y % 2)) % 2 === 0 && y % 3 !== 2 ? base : Math.max(RAMP.deep, base - 1);
    default:
      return base;
  }
}

export function outlineMode(values, style) {
  const mode = values.outlineStyle || "auto";
  if (values.outline === false || mode === "none") return "none";
  if (mode !== "auto") return mode;
  return style?.outline || "colored";
}

// One outline pass per finished part. Coloured outlines take the darkest shade
// of whatever they border, so skin, cloth and hair each keep their own line.
// `skip` leaves joints open so adjoining parts merge into one silhouette.
export function finishOutline(grid, palette, values, style, { skip = null } = {}) {
  const mode = outlineMode(values, style);
  if (mode === "none") return grid;
  const [lx, ly] = lightVector(values);
  const passes = clamp(Math.round(Number(values.outlineThickness ?? 1)), 1, 2);
  const ink = palette.fixed("ink");
  const { width, height } = grid;
  for (let pass = 0; pass < passes; pass++) {
    const source = grid.pixels.slice();
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        if (source[y * width + x] >= 0 || skip?.(x, y)) continue;
        for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          const neighbor = source[ny * width + nx];
          if (neighbor < 0) continue;
          let color = ink;
          if (mode === "colored") color = pass ? neighbor : palette.outlineOf(neighbor);
          // A selective line stays dark in shadow and softens toward the light.
          else if (mode === "selective")
            color = pass ? neighbor : palette.outlineOf(neighbor, -dx * lx - dy * ly > 0.2);
          grid.pixels[y * width + x] = color;
          break;
        }
      }
  }
  return grid;
}

export function clamp01(value) {
  return clamp(value, 0, 1);
}
