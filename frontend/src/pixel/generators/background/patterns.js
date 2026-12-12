// Reusable tileable patterns: walls, foliage, water, clouds, runes and panels.
import { fbm2D, worley2D } from "./noise.js";

const mod = (n, size) => ((n % size) + size) % size;
const clamp01 = (n) => Math.max(0, Math.min(1, n));

function hash(x, y, seed) {
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export const PATTERN_TYPES = [
  "grid",
  "checker",
  "dots",
  "stripes",
  "crosshatch",
  "waves",
  "blobs",
  "geometric",
  "hex",
  "cellular",
  "topographic",
  "brick",
  "panels",
  "runes",
  "foliage",
  "stars",
  "stone",
  "water",
  "grass",
  "scatter",
  "ornamental",
];

function rotatePoint(x, y, degrees) {
  const radians = (degrees * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return [x * cos - y * sin, x * sin + y * cos];
}

export function samplePattern(type, x, y, options = {}) {
  const {
    cellSize = 8,
    spacing = 2,
    rotation = 0,
    strokeWidth = 1,
    positionJitter = 0,
    sizeJitter = 0,
    warp = 0,
    seed = 1,
    frequency = 4,
  } = options;
  const [rx, ry] = rotatePoint(x, y, rotation);
  const cell = Math.max(1, cellSize);
  const stride = cell + Math.max(0, spacing);
  const cx = Math.floor(rx / stride);
  const cy = Math.floor(ry / stride);
  const localX = mod(rx, stride);
  const localY = mod(ry, stride);
  const jitterX = positionJitter ? (hash(cx, cy, seed) - 0.5) * positionJitter * cell : 0;
  const jitterY = positionJitter
    ? (hash(cx, cy, seed + 17) - 0.5) * positionJitter * cell
    : 0;
  const sizeJitterAmount = sizeJitter
    ? 1 + (hash(cx, cy, seed + 31) - 0.5) * sizeJitter
    : 1;
  const warpX = warp
    ? (fbm2D("value", x, y, { seed, frequency: frequency / 24, octaves: 3 }) - 0.5) * warp * cell
    : 0;
  const warpY = warp
    ? (fbm2D("value", x, y, { seed: seed + 9, frequency: frequency / 24, octaves: 3 }) - 0.5) * warp * cell
    : 0;
  const lx = localX - jitterX - warpX;
  const ly = localY - jitterY - warpY;
  const centerX = cell / 2;
  const centerY = cell / 2;
  const stroke = Math.max(1, strokeWidth) * sizeJitterAmount;

  switch (type) {
    case "checker": {
      const parity = (cx + cy) % 2 === 0;
      return { value: 1, tone: parity ? 1 : 2 };
    }
    case "dots": {
      const radius = Math.max(0.5, cell * 0.22 * sizeJitterAmount);
      return {
        value: Math.hypot(lx - centerX, ly - centerY) <= radius ? 1 : 0,
        tone: 1,
      };
    }
    case "stripes": {
      const position = mod(lx, cell);
      return { value: position < stroke ? 1 : 0, tone: position < stroke / 2 ? 2 : 1 };
    }
    case "waves": {
      const wave =
        Math.sin((lx / cell) * Math.PI * 2 + Math.sin((ly / cell) * Math.PI) * 1.4) * 0.5 + 0.5;
      return { value: wave > 0.55 ? wave : 0, tone: wave > 0.75 ? 2 : 1 };
    }
    case "crosshatch": {
      const diagonalA = (rx + ry) % stride < stroke;
      const diagonalB = (rx - ry + 10000) % stride < stroke;
      return { value: diagonalA || diagonalB ? 1 : 0, tone: diagonalA && diagonalB ? 2 : 1 };
    }
    case "hex": {
      const hx = mod(rx, cell * 2);
      const hy = mod(ry, cell * 2);
      const edge = hx < stroke || hy < stroke || Math.abs(hx - hy) < stroke;
      return { value: edge ? 1 : 0, tone: edge ? 1 : 0 };
    }
    case "cellular": {
      const cellValue = worley2D(x / Math.max(2, cell), y / Math.max(2, cell), seed);
      const ridgeLine = Math.abs(cellValue.f1 - cellValue.f2) < 0.05;
      return { value: ridgeLine ? 1 : 0, tone: ridgeLine ? 2 : 1 };
    }
    case "scatter": {
      const chance = hash(cx, cy, seed);
      return { value: chance > 0.72 ? 1 : 0, tone: chance > 0.9 ? 2 : 1 };
    }
    case "ornamental": {
      const ring = Math.abs(Math.hypot(lx - centerX, ly - centerY) - cell * 0.28) < stroke * 0.8;
      const spoke = Math.abs(lx - centerX) < stroke && ly < centerY;
      return { value: ring || spoke ? 1 : 0, tone: ring ? 2 : 1 };
    }
    case "blobs": {
      const value = fbm2D("value", x, y, {
        seed,
        frequency: Math.max(0.5, 64 / Math.max(2, cell * 6)),
        octaves: 4,
        contrast: 1.4,
      });
      return { value: value > 0.56 ? 1 : 0, tone: value > 0.68 ? 2 : 1 };
    }
    case "geometric": {
      const diamond = Math.abs(lx - centerX) + Math.abs(ly - centerY);
      return {
        value: diamond < cell * 0.3 * sizeJitterAmount || diamond > cell * 0.46 ? 1 : 0,
        tone: diamond < cell * 0.3 ? 2 : 1,
      };
    }
    case "topographic": {
      const value = fbm2D("value", x, y, {
        seed,
        frequency: Math.max(0.5, frequency / 8),
        octaves: 4,
      });
      const band = Math.abs(((value * 7) % 1) - 0.5);
      return { value: band < 0.12 ? 1 : 0, tone: band < 0.05 ? 2 : 1 };
    }
    case "brick": {
      const row = Math.floor(ry / cell);
      const offset = row % 2 ? cell / 2 : 0;
      const bx = mod(rx + offset, cell * 2);
      const by = mod(ry, cell);
      const mortar = bx < stroke || by < stroke;
      return {
        value: mortar ? 1 : 0,
        tone: mortar ? 0 : hash(Math.floor((rx + offset) / cell), row, seed) > 0.5 ? 2 : 1,
      };
    }
    case "panels": {
      const panel = Math.floor(cell * 2);
      const px = mod(rx, panel);
      const py = mod(ry, panel);
      const edge = px < stroke || py < stroke || px > panel - stroke - 1 || py > panel - stroke - 1;
      const rivet =
        (px === 2 && py === 2) ||
        (px === panel - 3 && py === 2) ||
        (px === 2 && py === panel - 3) ||
        (px === panel - 3 && py === panel - 3);
      return { value: edge || rivet ? 1 : 0, tone: rivet ? 2 : edge ? 0 : 1 };
    }
    case "runes": {
      const glyphX = Math.floor(rx / cell);
      const glyphY = Math.floor(ry / cell);
      const glyph = Math.floor(hash(glyphX, glyphY, seed) * 4);
      const mx = mod(rx, cell);
      const my = mod(ry, cell);
      const strokes = [
        my === 2 || mx === Math.floor(cell / 2) || (mx === my + 1 && my < cell - 2),
        mx === 1 || my === cell - 2 || mx + my === cell - 1,
        (mx === 1 || mx === cell - 2) && my > 1,
        my === 2 || (mx === my && my > 0 && my < cell - 1),
      ][glyph];
      return { value: strokes ? 1 : 0, tone: strokes ? 2 : 0 };
    }
    case "foliage": {
      const value = fbm2D("value", x, y, {
        seed,
        frequency: Math.max(0.6, 32 / Math.max(2, cell * 3)),
        octaves: 3,
        contrast: 1.6,
      });
      return {
        value: value > 0.5 ? 1 : 0,
        tone: value > 0.62 ? 2 : value > 0.55 ? 1 : 0,
      };
    }
    case "stars": {
      const star = hash(cx, cy, seed) > 0.86;
      const twinkle = hash(Math.floor(x / 2), Math.floor(y / 2), seed + 5) > 0.5;
      return {
        value: star && (lx === centerX || ly === centerY || lx === centerX - 1)
          ? star
            ? 1
            : 0
          : 0,
        tone: twinkle ? 2 : 1,
      };
    }
    case "stone": {
      const cellValue = worley2D(x / Math.max(2, cell), y / Math.max(2, cell), seed);
      const crack = cellValue.f2 - cellValue.f1 < 0.08;
      return { value: crack ? 1 : 0, tone: crack ? 0 : 1 };
    }
    case "water": {
      const wave =
        Math.sin((rx / Math.max(2, cell)) * Math.PI * 0.7 + Math.sin(ry / 3) * 1.2) * 0.5 + 0.5;
      const highlight = wave > 0.72;
      return { value: highlight ? 1 : 0, tone: highlight ? 2 : 1 };
    }
    case "grass": {
      const blade = hash(Math.floor(rx / 2), Math.floor(ry / 4), seed) > 0.55;
      const tall = hash(Math.floor(rx / 2), Math.floor((ry + 1) / 4), seed) > 0.6;
      return { value: blade ? 1 : 0, tone: tall ? 2 : 1 };
    }
    case "grid":
    default: {
      const line = lx < stroke || ly < stroke;
      return { value: line ? 1 : 0, tone: line ? 1 : 0 };
    }
  }
}

export function renderPattern(grid, paletteContext, options = {}) {
  const {
    type = "grid",
    fill = "#78503e",
    stroke = "#5b3a2e",
    background = null,
    transparent = false,
    textured = false,
    colors = null,
    seed = 1,
  } = options;
  const fillIndex = paletteContext.nearest(fill);
  const strokeIndex = paletteContext.nearest(stroke);
  const backgroundIndex =
    background === null || transparent ? -1 : paletteContext.nearest(background);
  const tones = colors?.length
    ? colors.map((color) => paletteContext.nearest(color))
    : null;
  for (let y = 0; y < grid.height; y++)
    for (let x = 0; x < grid.width; x++) {
      const sample = samplePattern(type, x, y, { ...options, seed });
      if (textured && tones && !(transparent && sample.value < 0.5)) {
        grid.set(x, y, tones[Math.max(0, Math.min(tones.length - 1, sample.tone))]);
        continue;
      }
      if (sample.value < 0.5) {
        if (backgroundIndex >= 0 || !transparent) grid.set(x, y, backgroundIndex);
        else grid.set(x, y, -1);
        continue;
      }
      let index;
      if (sample.tone === 2) index = paletteContext.rampAt(fill, 0.8, 4);
      else index = sample.tone === 0 ? strokeIndex : fillIndex;
      grid.set(x, y, index);
    }
  return grid;
}

// Preset tile recipes used by the pattern panel and seamless tilesets.
export const PATTERN_PRESETS = [
  {
    id: "brick-wall",
    name: "Brick wall",
    type: "brick",
    cellSize: 8,
    spacing: 2,
    strokeWidth: 1,
    fill: "#a96c50",
    stroke: "#6c4638",
    background: "#a96c50",
    textured: true,
    colors: ["#714735", "#a96c50", "#dc9b72"],
  },
  {
    id: "stone-wall",
    name: "Stone wall",
    type: "stone",
    cellSize: 10,
    spacing: 2,
    strokeWidth: 1,
    fill: "#aebccc",
    stroke: "#5d6578",
    background: "#8b96a8",
    textured: true,
    colors: ["#5d6578", "#aebccc", "#d6dae0"],
  },
  {
    id: "grass-field",
    name: "Grass",
    type: "grass",
    cellSize: 6,
    spacing: 1,
    strokeWidth: 1,
    fill: "#89aa75",
    stroke: "#53785b",
    background: "#4e7052",
    textured: true,
    colors: ["#53785b", "#89aa75", "#b7cba2"],
  },
  {
    id: "water",
    name: "Water & waves",
    type: "water",
    cellSize: 8,
    spacing: 0,
    strokeWidth: 1,
    fill: "#6aa9b0",
    stroke: "#a5d5df",
    background: "#46787d",
    textured: true,
    colors: ["#46787d", "#6aa9b0", "#a5d5df"],
  },
  {
    id: "clouds",
    name: "Clouds",
    type: "blobs",
    cellSize: 14,
    spacing: 0,
    strokeWidth: 1,
    fill: "#fffaf0",
    stroke: "#d6dae0",
    background: null,
    transparent: true,
    textured: true,
    colors: ["#d6dae0", "#fff0d7", "#fffaf0"],
  },
  {
    id: "stars",
    name: "Stars",
    type: "stars",
    cellSize: 10,
    spacing: 0,
    strokeWidth: 1,
    fill: "#fffaf0",
    stroke: "#f6d0ae",
    background: null,
    transparent: true,
  },
  {
    id: "runes",
    name: "Magic runes",
    type: "runes",
    cellSize: 9,
    spacing: 4,
    strokeWidth: 1,
    fill: "#e1b568",
    stroke: "#816594",
    background: null,
    transparent: true,
  },
  {
    id: "sci-fi-panels",
    name: "Sci-fi panels",
    type: "panels",
    cellSize: 10,
    spacing: 2,
    strokeWidth: 1,
    fill: "#5f574f",
    stroke: "#29adff",
    background: "#1d2b53",
    textured: true,
    colors: ["#1d2b53", "#5f574f", "#29adff"],
  },
  {
    id: "floor-tiles",
    name: "Floor tiles",
    type: "grid",
    cellSize: 8,
    spacing: 1,
    strokeWidth: 1,
    fill: "#c2c3c7",
    stroke: "#83769c",
    background: "#c2c3c7",
  },
  {
    id: "foliage",
    name: "Foliage",
    type: "foliage",
    cellSize: 7,
    spacing: 0,
    strokeWidth: 1,
    fill: "#89aa75",
    stroke: "#53785b",
    background: null,
    transparent: true,
    textured: true,
    colors: ["#354f45", "#53785b", "#89aa75"],
  },
];

export function patternPreset(id) {
  return PATTERN_PRESETS.find((preset) => preset.id === id) || PATTERN_PRESETS[0];
}

export function patternCoverage(type, x, y, options) {
  return clamp01(samplePattern(type, x, y, options).value);
}

export function tileablePattern(type, options, width, height) {
  // Confirms the recipe is aligned to its cell grid at the tile seam.
  const cell = Math.max(1, Math.round(options.cellSize ?? 8));
  const spacing = Math.max(0, Math.round(options.spacing ?? 0));
  return width % (cell + spacing) === 0 && height % (cell + spacing) === 0;
}