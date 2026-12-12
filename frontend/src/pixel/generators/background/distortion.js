// Nearest-neighbour distortion. No interpolation is ever introduced, so
// palette indices and crisp pixel edges survive every warp.
import { Grid } from "../core/pixels.js";
import { fbm2D } from "./noise.js";

const mod = (n, size) => ((n % size) + size) % size;

export const WARP_TYPES = [
  "ripple",
  "twirl",
  "pinch",
  "bulge",
  "displacement",
  "horizontal",
  "vertical",
  "spiral",
  "perspective",
  "domain-warp",
];

export const WARP_FALLOFF = ["smooth", "linear", "none"];

function sample(grid, x, y, edge) {
  if (edge === "wrap")
    return grid.get(mod(Math.floor(x), grid.width), mod(Math.floor(y), grid.height));
  if (edge === "transparent") return grid.get(x, y);
  return grid.get(
    Math.max(0, Math.min(grid.width - 1, x)),
    Math.max(0, Math.min(grid.height - 1, y)),
  );
}

function falloffFactor(distance, radius, falloff) {
  const normalized = radius > 0 ? Math.max(0, 1 - distance / radius) : 1;
  if (falloff === "none") return 1;
  if (falloff === "linear") return normalized;
  return normalized * normalized * (3 - 2 * normalized);
}

export function warpGrid(grid, options = {}) {
  const {
    type = "ripple",
    strength = 30,
    frequency = 8,
    centerX = 0.5,
    centerY = 0.5,
    edge = "clamp",
    seed = 1,
    displacement = null,
    pixelPreservation = true,
    radius = 1,
    falloff = "smooth",
    iterations = 1,
    offsetX = 0,
    offsetY = 0,
    warpScale = 1,
  } = options;
  const amount = Math.max(0, Math.min(100, strength)) / 100;
  if (amount <= 0) return grid.clone();
  const width = grid.width;
  const height = grid.height;
  const cx = centerX * width + offsetX;
  const cy = centerY * height + offsetY;
  const maxDistance = Math.hypot(Math.max(cx, width - cx), Math.max(cy, height - cy)) || 1;
  const activeRadius = Math.max(1, radius * maxDistance);
  const result = new Grid(width, height, -1);
  const freq = Math.max(0.01, frequency / 10);
  const passes = Math.max(1, Math.min(4, Math.round(iterations)));
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const distance = Math.hypot(dx, dy);
      const influence = falloffFactor(distance, activeRadius, falloff);
      let sx = x;
      let sy = y;
      if (type === "ripple") {
        const wave =
          Math.sin(distance * freq - 1 + seed * 0.01) *
          amount *
          Math.max(1, freq * 0.9) *
          influence;
        const nx = distance ? dx / distance : 0;
        const ny = distance ? dy / distance : 0;
        sx += nx * wave;
        sy += ny * wave;
      } else if (type === "twirl" || type === "spiral") {
        const angle =
          influence *
          amount *
          Math.PI *
          (type === "spiral" ? 3.4 : 2.2) *
          passes;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        sx = cx + dx * cos - dy * sin;
        sy = cy + dx * sin + dy * cos;
        if (type === "spiral") {
          sx += (distance / maxDistance) * amount * freq * 3;
          sy -= (distance / maxDistance) * amount * freq * 2;
        }
      } else if (type === "pinch" || type === "bulge") {
        const power = type === "pinch" ? 1 + amount * 2 : 1 - amount * 0.65;
        const scale = Math.pow(Math.max(0, 1 - influence), power) + influence;
        sx = cx + dx * scale;
        sy = cy + dy * scale;
      } else if (type === "horizontal" || type === "vertical") {
        const wave =
          Math.sin((type === "horizontal" ? y : x) * freq + seed * 0.01) *
          amount *
          freq *
          6 *
          influence;
        if (type === "horizontal") sx += wave;
        else sy += wave;
      } else if (type === "perspective") {
        const perspective = 1 + (y / Math.max(1, height) - 0.5) * amount * 2;
        sx = cx + dx * perspective;
        sy = cy + dy * (1 + amount * 0.3);
      } else {
        const offsetXNoise =
          (fbm2D("perlin", x, y, {
            seed: seed + 7,
            frequency: freq * warpScale,
            octaves: 3,
          }) -
            0.5) *
          amount *
          freq *
          8 *
          influence;
        const offsetYNoise =
          (fbm2D("perlin", x, y, {
            seed: seed + 19,
            frequency: freq * warpScale,
            octaves: 3,
          }) -
            0.5) *
          amount *
          freq *
          8 *
          influence;
        if (displacement) {
          const value = displacement(x, y);
          sx += offsetXNoise + value * amount * freq * 4;
          sy += offsetYNoise + value * amount * freq * 4;
        } else {
          sx += offsetXNoise;
          sy += offsetYNoise;
        }
      }
      if (passes > 1 && type !== "twirl" && type !== "pinch" && type !== "bulge") {
        sx += (sx - x) * (passes - 1) * 0.35;
        sy += (sy - y) * (passes - 1) * 0.35;
      }
      result.pixels[y * width + x] = sample(grid, sx, sy, edge);
    }
  // Pixel preservation is inherent in indexed, nearest-neighbour resampling.
  // The flag is kept in configuration so future resamplers stay explicit.
  void pixelPreservation;
  return result;
}

export function displacementFromGrid(grid, channel = "index") {
  const maxIndex = Math.max(1, ...Array.from(grid.pixels));
  return (x, y) => {
    const value = grid.get(x, y);
    if (value < 0) return 0;
    if (channel === "checker") return (x + y) % 2 ? 1 : 0;
    return value / maxIndex;
  };
}

export function displacementFromNoise(width, height, options = {}) {
  return (x, y) =>
    fbm2D("perlin", x, y, {
      seed: options.seed ?? 1,
      frequency: options.frequency ?? 4,
      octaves: options.octaves ?? 3,
    }) *
    (width + height) *
    0.5;
}