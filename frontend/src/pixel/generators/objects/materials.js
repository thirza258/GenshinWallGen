// Material rendering: wood grain, stone grain, metal highlights, glass,
// fabric weave, crystal facets and organic dithering — all in indexed pixels.
import { adjustHsl, bayer, mix } from "../core/color.js";
import { Grid } from "../core/pixels.js";
import { noise2D } from "../background/noise.js";

export const MATERIALS = [
  { id: "wood", name: "Wood", roughness: 0.6, metalness: 0, tones: 5 },
  { id: "stone", name: "Stone", roughness: 0.8, metalness: 0, tones: 5 },
  { id: "metal", name: "Metal", roughness: 0.25, metalness: 0.9, tones: 6 },
  { id: "glass", name: "Glass", roughness: 0.08, metalness: 0.1, tones: 6 },
  { id: "fabric", name: "Fabric", roughness: 0.9, metalness: 0, tones: 4 },
  { id: "crystal", name: "Crystal", roughness: 0.15, metalness: 0.2, tones: 6 },
  { id: "organic", name: "Organic", roughness: 0.75, metalness: 0, tones: 5 },
  { id: "paper", name: "Paper", roughness: 0.95, metalness: 0, tones: 4 },
  { id: "ceramic", name: "Ceramic", roughness: 0.35, metalness: 0.05, tones: 5 },
  { id: "food", name: "Food", roughness: 0.8, metalness: 0, tones: 5 },
  { id: "energy", name: "Energy", roughness: 0.1, metalness: 0, tones: 6 },
  { id: "iron", name: "Iron", roughness: 0.4, metalness: 0.8, tones: 5 },
  { id: "gold", name: "Gold", roughness: 0.2, metalness: 0.95, tones: 6 },
  { id: "leather", name: "Leather", roughness: 0.85, metalness: 0, tones: 4 },
  { id: "grass", name: "Grass", roughness: 0.9, metalness: 0, tones: 5 },
  { id: "water", name: "Water", roughness: 0.1, metalness: 0.05, tones: 6 },
  { id: "ice", name: "Ice", roughness: 0.15, metalness: 0.1, tones: 6 },
  { id: "bone", name: "Bone", roughness: 0.7, metalness: 0, tones: 5 },
];

const MATERIAL_ALIASES = {
  iron: "metal",
  gold: "metal",
  leather: "fabric",
  grass: "organic",
  water: "glass",
  ice: "crystal",
  bone: "ceramic",
};

const MATERIAL_BY_ID = Object.fromEntries(
  MATERIALS.map((material) => [material.id, material]),
);

function hash(x, y, seed) {
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function materialTone(materialId, x, y, ctx, seed, textureScale) {
  const scale = Math.max(1, textureScale || 1);
  const material = MATERIAL_ALIASES[materialId] || materialId;
  switch (material) {
    case "wood": {
      const grain =
        Math.sin((y * 1.1 + Math.sin(x * 0.22) * 1.7) / scale) * 0.5 + 0.5;
      const knot = hash(Math.floor(x / (4 * scale)), Math.floor(y / (3 * scale)), seed) > 0.9 ? -1 : 0;
      return grain > 0.66 ? 3 + knot : grain < 0.24 ? 1 : 2 + knot;
    }
    case "stone": {
      const block = hash(Math.floor(x / (3 * scale)), Math.floor(y / (2 * scale)), seed);
      const crack = noise2D("worley", x / (scale * 3), y / (scale * 2), { seed });
      if (crack > 0.78) return 0;
      return block > 0.66 ? 3 : block > 0.25 ? 2 : 1;
    }
    case "metal": {
      const band = Math.sin((x + y * 1.6) / (2.2 * scale)) * 0.5 + 0.5;
      const scratch = hash(Math.floor(x / scale), Math.floor(y / (6 * scale)), seed) > 0.93;
      return scratch ? 0 : band > 0.74 ? 5 : band > 0.46 ? 3 : 1;
    }
    case "glass": {
      const reflection = Math.abs(((x - ctx.width * 0.3) / (ctx.width * 0.22)) - ((y - ctx.height * 0.2) / (ctx.height * 0.3)));
      const sparkle = hash(x, y, seed) > 0.94;
      return sparkle ? 5 : reflection < 0.22 ? 4 : reflection < 0.55 ? 3 : 1;
    }
    case "fabric": {
      const weave = (x + y) % (2 * scale) === 0 ? 3 : 2;
      return (x % scale === 0 || y % scale === 0) ? 1 : weave;
    }
    case "crystal": {
      const angle = Math.atan2(y - ctx.height / 2, x - ctx.width / 2);
      const sector = Math.floor(((angle + Math.PI) / (Math.PI * 2)) * 6);
      const facet = [4, 2, 5, 3, 5, 2][sector % 6];
      const sparkle = hash(x, y, seed) > 0.93;
      return sparkle ? 5 : facet;
    }
    case "organic": {
      const mottle = noise2D("value", x / (scale * 2), y / (scale * 2), { seed });
      return mottle > 0.66 ? 3 : mottle > 0.36 ? 2 : 1;
    }
    case "paper":
      return hash(Math.floor(x / scale), Math.floor(y / scale), seed) > 0.85 ? 3 : 2;
    case "ceramic":
      return y < ctx.height * 0.35 ? 4 : 2;
    case "food": {
      const value = y / Math.max(1, ctx.height);
      return value < 0.28 ? 4 : value > 0.8 ? 1 : 2;
    }
    case "energy": {
      const pulse = Math.sin((x + y) / (1.8 * scale)) * 0.5 + 0.5;
      return pulse > 0.66 ? 5 : pulse > 0.3 ? 4 : 2;
    }
    default:
      return 2;
  }
}

export function paintMaterial(mask, width, height, paletteContext, options = {}) {
  const {
    baseColor = "#a57c5b",
    material = "wood",
    roughness = MATERIAL_BY_ID[material]?.roughness ?? 0.6,
    metalness = MATERIAL_BY_ID[material]?.metalness ?? 0,
    textureScale = 1,
    bump = 1,
    emission = null,
    emissionIntensity = 0,
    opacity = 100,
    hueVariation = 0,
    saturationVariation = 0,
    valueVariation = 0,
    seed = 1,
    style = null,
    lightAngle = -45,
    outline = null,
    bevel = true,
  } = options;
  const grid = new Grid(width, height, -1);
  const ramp = paletteContext.ramp(baseColor, 7);
  const altRamp =
    hueVariation || saturationVariation || valueVariation
      ? paletteContext.ramp(
          adjustHsl(baseColor, {
            hue: hueVariation * 9,
            saturation: 1 + saturationVariation * 0.5,
            lightness: 1 + valueVariation * 0.35,
          }),
          7,
        )
      : null;
  const lightRadians = (lightAngle * Math.PI) / 180;
  const lightX = Math.cos(lightRadians);
  const lightY = Math.sin(lightRadians);
  const opacityLimit = clamp(opacity, 0, 100) / 100;
  const detail = style?.detail ?? 0.65;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const index = y * width + x;
      if (!mask[index]) continue;
      if (opacityLimit < 1 && bayer(x, y, 8) + 0.5 > opacityLimit) continue;
      const sample = (dx, dy) => {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) return false;
        return !!mask[ny * width + nx];
      };
      const lit = !sample(-Math.round(lightX), -Math.round(lightY));
      const shadow = !sample(Math.round(lightX), Math.round(lightY));
      let tone = materialTone(material, x, y, { width, height }, seed, textureScale);
      if (bevel) {
        if (lit) tone += bump + 1;
        if (shadow) tone -= 1;
      }
      if (metalness > 0.5) tone += lit ? 1 : shadow ? -1 : 0;
      if (roughness > 0.7 && hash(x, y, seed + 3) > 0.86) tone -= 1;
      if (detail < 0.45) tone = tone > 3 ? 3 : tone > 1 ? 2 : 1;
      if (style?.shading === "dither" && hash(x, y, seed + 9) > 0.7) tone += 1;
      const activeRamp =
        altRamp && hash(x, y, seed + 21) < (hueVariation + saturationVariation) * 0.8
          ? altRamp
          : ramp;
      let indexColor = activeRamp[clamp(tone, 0, activeRamp.length - 1)];
      if (
        emission &&
        emissionIntensity > 0 &&
        hash(x, y, seed + 11) < emissionIntensity / 100
      )
        indexColor = paletteContext.nearest(emission);
      if (valueVariation)
        indexColor =
          activeRamp[
            clamp(
              tone + (hash(x, y, seed + 13) - 0.5) * valueVariation * 2,
              0,
              activeRamp.length - 1,
            )
          ];
      grid.pixels[index] = indexColor;
    }
  if (outline !== null && outline >= 0) grid.outline(outline, { diagonal: false });
  return { grid, ramp };
}

export function shadeComponentGrid(grid, mask, paletteContext, options = {}) {
  const width = grid.width;
  const height = grid.height;
  const { grid: shaded } = paintMaterial(mask, width, height, paletteContext, options);
  for (let i = 0; i < shaded.pixels.length; i++)
    if (shaded.pixels[i] >= 0) grid.pixels[i] = shaded.pixels[i];
  return grid;
}

export function materialPreset(id) {
  return MATERIAL_BY_ID[id] || MATERIAL_BY_ID.wood;
}

export function materialColor(baseColor, material, paletteContext) {
  if (material === "metal") return paletteContext.nearest(mix(baseColor, "#d6dae0", 0.45));
  if (material === "glass") return paletteContext.nearest(mix(baseColor, "#d8edf0", 0.5));
  if (material === "crystal") return paletteContext.nearest(mix(baseColor, "#a5d5df", 0.25));
  if (material === "energy") return paletteContext.nearest("#ffec27");
  return paletteContext.nearest(baseColor);
}

export function bumpHighlight(grid, mask, color) {
  const width = grid.width;
  const height = grid.height;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const index = y * width + x;
      if (!mask[index]) continue;
      if (y === 0 || !mask[index - width]) grid.pixels[index] = color;
    }
  return grid;
}