// Scene composition: depth ratios, atmospheric tint, fog and finishing passes.
import { bayer, mix, nearestIndex } from "../core/color.js";
import { hashString } from "../core/seed.js";
import { ATMOSPHERE } from "./terrain.js";

export function depthLayers(kind = "outdoor") {
  if (kind === "indoor")
    return [
      { key: "walls", name: "Back wall", ratio: 0.06 },
      { key: "furniture", name: "Furniture & decor", ratio: 0.28 },
      { key: "floor", name: "Floor & foreground", ratio: 1 },
      { key: "fx", name: "Foreground effects", ratio: 1.2 },
    ];
  return [
    { key: "sky", name: "Sky & light", ratio: 0.05 },
    { key: "far", name: "Distant scenery", ratio: 0.16 },
    { key: "mid", name: "Middle ground", ratio: 0.38 },
    { key: "near", name: "Near scenery", ratio: 0.68 },
    { key: "fore", name: "Foreground details", ratio: 1 },
    { key: "fx", name: "Atmosphere", ratio: 1.24 },
  ];
}

export function atmosphereFor(time, depth = 0) {
  const atmosphere = ATMOSPHERE[time] || ATMOSPHERE.day;
  return {
    tint: atmosphere.tint,
    amount: atmosphere.amount * depth,
    fog: atmosphere.amount * depth * 0.9,
  };
}

export function applyFog(grid, paletteContext, { color = "#cfe8f0", amount = 0.2 } = {}) {
  if (amount <= 0) return grid;
  const strength = Math.max(0, Math.min(1, amount));
  for (let i = 0; i < grid.pixels.length; i++) {
    const value = grid.pixels[i];
    if (value < 0) continue;
    const x = i % grid.width;
    const y = Math.floor(i / grid.width);
    if (bayer(x, y, 8) + 0.5 > strength * 1.4) continue;
    const base = paletteContext.color(value);
    grid.pixels[i] = paletteContext.nearest(mix(base, color, strength));
  }
  return grid;
}

export function applyVignette(grid, paletteContext, { strength = 0.2, color = "#151222" } = {}) {
  if (strength <= 0) return grid;
  const cx = grid.width / 2;
  const cy = grid.height / 2;
  const max = Math.hypot(cx, cy) || 1;
  for (let y = 0; y < grid.height; y++)
    for (let x = 0; x < grid.width; x++) {
      const value = grid.pixels[y * grid.width + x];
      if (value < 0) continue;
      const distance = Math.hypot(x - cx, y - cy) / max;
      const amount = Math.max(0, distance - 0.45) * strength * 2;
      if (amount > 0.03 && bayer(x, y, 8) + 0.5 < amount)
        grid.pixels[y * grid.width + x] = paletteContext.nearest(
          mix(paletteContext.color(value), color, Math.min(1, amount)),
        );
    }
  return grid;
}

export function applyGrain(grid, paletteContext, { amount = 0.05, seed = 1 } = {}) {
  if (amount <= 0) return grid;
  const count = Math.round(grid.width * grid.height * amount);
  const base = hashString(`grain:${seed}`);
  for (let i = 0; i < count; i++) {
    let state = base;
    const index = Math.abs(
      Math.imul(i + 1, 2654435761) ^ Math.imul(state, 2246822519),
    ) % grid.pixels.length;
    const value = grid.pixels[index];
    if (value < 0) continue;
    const ramp = paletteContext.ramp(paletteContext.color(value), 3);
    grid.pixels[index] = ramp[(i % 2) === 0 ? 0 : ramp.length - 1];
  }
  return grid;
}

export function applyDepthTint(grid, paletteContext, { tint, amount }) {
  if (!tint || amount <= 0) return grid;
  for (let i = 0; i < grid.pixels.length; i++) {
    const value = grid.pixels[i];
    if (value < 0) continue;
    grid.pixels[i] = paletteContext.nearest(
      mix(paletteContext.color(value), tint, Math.min(1, amount)),
    );
  }
  return grid;
}

export function combineLayers(layers) {
  const width = layers[0]?.width || 0;
  const height = layers[0]?.height || 0;
  const result = new Int16Array(width * height).fill(-1);
  for (const layer of layers)
    for (let i = 0; i < result.length; i++)
      if (layer.pixels[i] >= 0) result[i] = layer.pixels[i];
  return result;
}

export function lightRays(paint, options = {}) {
  const { count = 4, color = "#fff0d7", opacity = 0.18, seed = 1 } = options;
  const width = paint.grid.width;
  const height = paint.grid.height;
  for (let i = 0; i < count; i++) {
    const x = (i / Math.max(1, count - 1)) * width * 0.9 + width * 0.05;
    const spread = width * (0.06 + (i % 3) * 0.03);
    for (let y = 0; y < height * 0.75; y++) {
      const t = y / (height * 0.75);
      const beam = Math.max(0, 1 - Math.abs((x + t * width * 0.22) - (i + 1) * (width / count)) / spread);
      if (beam > 0.6 && bayer(i, y, 8) + 0.5 < opacity * beam)
        paint.grid.set(Math.round(x + t * width * 0.22), y, paint.color(color));
    }
  }
  void seed;
  return paint;
}

export function compositionNotes(kind, config) {
  const notes = [];
  if (config.transparent) notes.push("Transparent background");
  if (config.values?.seamless) notes.push("Seamless tiling");
  if (kind === "outdoor") notes.push("Parallax layers ready");
  return notes;
}

export function nearestPaletteColor(paletteContext, rgb) {
  return nearestIndex(rgb, paletteContext.rgb);
}