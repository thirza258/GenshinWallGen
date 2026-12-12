// Error-diffusion and ordered dithering for indexed palette quantisation.
import { bayer, nearestIndex } from "./color.js";

export const DITHER_ALGORITHMS = [
  "none",
  "ordered",
  "floyd-steinberg",
  "atkinson",
  "jarvis",
  "burkes",
  "sierra",
  "blue-noise",
];

const KERNELS = {
  "floyd-steinberg": [
    [1, 0, 7 / 16],
    [-1, 1, 3 / 16],
    [0, 1, 5 / 16],
    [1, 1, 1 / 16],
  ],
  atkinson: [
    [1, 0, 1 / 8],
    [2, 0, 1 / 8],
    [-1, 1, 1 / 8],
    [0, 1, 1 / 8],
    [1, 1, 1 / 8],
    [0, 2, 1 / 8],
  ],
  jarvis: [
    [1, 0, 7 / 48],
    [2, 0, 5 / 48],
    [-2, 1, 3 / 48],
    [-1, 1, 5 / 48],
    [0, 1, 7 / 48],
    [1, 1, 5 / 48],
    [2, 1, 3 / 48],
    [-2, 2, 1 / 48],
    [-1, 2, 3 / 48],
    [0, 2, 5 / 48],
    [1, 2, 3 / 48],
    [2, 2, 1 / 48],
  ],
  burkes: [
    [1, 0, 8 / 32],
    [2, 0, 4 / 32],
    [-2, 1, 2 / 32],
    [-1, 1, 4 / 32],
    [0, 1, 8 / 32],
    [1, 1, 4 / 32],
    [2, 1, 2 / 32],
  ],
  sierra: [
    [1, 0, 5 / 32],
    [2, 0, 3 / 32],
    [-2, 1, 2 / 32],
    [-1, 1, 4 / 32],
    [0, 1, 5 / 32],
    [1, 1, 4 / 32],
    [2, 1, 2 / 32],
    [-1, 2, 2 / 32],
    [0, 2, 3 / 32],
    [1, 2, 2 / 32],
  ],
};

function blueNoise(x, y, seed) {
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function quantizeWithDither(rgb, width, height, palette, options = {}) {
  const {
    algorithm = "none",
    strength = 1,
    alpha = null,
    alphaThreshold = 0,
    seed = 1,
    serpentine = true,
  } = options;
  const pixels = new Int16Array(width * height).fill(-1);
  const paletteRgb = palette.map((hex) =>
    [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16)),
  );
  if (algorithm === "none") {
    for (let i = 0; i < width * height; i++) {
      if (alpha && alpha[i] <= alphaThreshold) continue;
      pixels[i] = nearestIndex(
        [rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]],
        paletteRgb,
      );
    }
    return pixels;
  }
  if (algorithm === "ordered" || algorithm === "blue-noise") {
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const index = y * width + x;
        if (alpha && alpha[index] <= alphaThreshold) continue;
        const threshold =
          algorithm === "blue-noise" ? blueNoise(x, y, seed) - 0.5 : bayer(x, y, 8);
        const offset = threshold * strength * 28;
        pixels[index] = nearestIndex(
          [
            rgb[index * 3] + offset,
            rgb[index * 3 + 1] + offset,
            rgb[index * 3 + 2] + offset,
          ],
          paletteRgb,
        );
      }
    return pixels;
  }
  const kernel = KERNELS[algorithm] || KERNELS["floyd-steinberg"];
  const buffer = new Float32Array(rgb.length);
  for (let i = 0; i < rgb.length; i++) buffer[i] = rgb[i];
  for (let y = 0; y < height; y++) {
    const leftToRight = !serpentine || y % 2 === 0;
    for (let step = 0; step < width; step++) {
      const x = leftToRight ? step : width - 1 - step;
      const index = y * width + x;
      if (alpha && alpha[index] <= alphaThreshold) continue;
      const r = Math.max(0, Math.min(255, buffer[index * 3]));
      const g = Math.max(0, Math.min(255, buffer[index * 3 + 1]));
      const b = Math.max(0, Math.min(255, buffer[index * 3 + 2]));
      const paletteIndex = nearestIndex([r, g, b], paletteRgb);
      pixels[index] = paletteIndex;
      const chosen = paletteRgb[paletteIndex];
      const errorR = (r - chosen[0]) * strength;
      const errorG = (g - chosen[1]) * strength;
      const errorB = (b - chosen[2]) * strength;
      for (const [dx, dy, weight] of kernel) {
        const targetX = x + (leftToRight ? dx : -dx);
        const targetY = y + dy;
        if (targetX < 0 || targetY < 0 || targetX >= width || targetY >= height) continue;
        const target = (targetY * width + targetX) * 3;
        if (alpha && alpha[targetY * width + targetX] <= alphaThreshold) continue;
        buffer[target] += errorR * weight;
        buffer[target + 1] += errorG * weight;
        buffer[target + 2] += errorB * weight;
      }
    }
  }
  return pixels;
}

export function ditherMatrix(size = 8) {
  return Array.from({ length: size }, (_, y) =>
    Array.from({ length: size }, (_, x) => bayer(x, y, size === 4 ? 4 : 8) + 0.5),
  );
}