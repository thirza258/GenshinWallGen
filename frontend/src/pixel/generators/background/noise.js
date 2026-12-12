// Seeded procedural noise. Value, Perlin, Simplex, Worley and white noise all
// return 0…1 and support exact periodic wrapping for seamless artwork.
import { hashString } from "../core/seed.js";

const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const lerp = (a, b, t) => a + (b - a) * t;
const mod = (n, size) => ((n % size) + size) % size;

function hash2(x, y, seed) {
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function hash3(x, y, z, seed) {
  let h =
    (x * 374761393 + y * 668265263 + z * 2147483647 + seed * 1442695041) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function gradient(hash, x, y) {
  switch (hash & 7) {
    case 0:
      return x + y;
    case 1:
      return x - y;
    case 2:
      return -x + y;
    case 3:
      return -x - y;
    case 4:
      return x;
    case 5:
      return -x;
    case 6:
      return y;
    default:
      return -y;
  }
}

function permutation(seed) {
  const table = new Uint8Array(512);
  const values = Array.from({ length: 256 }, (_, index) => index);
  let state = seed >>> 0 || 1;
  for (let i = 255; i > 0; i--) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const j = state % (i + 1);
    [values[i], values[j]] = [values[j], values[i]];
  }
  for (let i = 0; i < 512; i++) table[i] = values[i & 255];
  return table;
}

const permutationCache = new Map();
function getPermutation(seed) {
  if (!permutationCache.has(seed)) {
    permutationCache.set(seed, permutation(seed));
    if (permutationCache.size > 24)
      permutationCache.delete(permutationCache.keys().next().value);
  }
  return permutationCache.get(seed);
}

const wrap = (value, period) => (period ? mod(value, period) : value);

export function valueNoise2D(x, y, seed, periodX = 0, periodY = 0) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const tx = fade(x - x0);
  const ty = fade(y - y0);
  const left = wrap(x0, periodX);
  const right = wrap(x0 + 1, periodX);
  const top = wrap(y0, periodY);
  const bottom = wrap(y0 + 1, periodY);
  const a = hash2(left, top, seed);
  const b = hash2(right, top, seed);
  const c = hash2(left, bottom, seed);
  const d = hash2(right, bottom, seed);
  return lerp(lerp(a, b, tx), lerp(c, d, tx), ty);
}

export function perlin2D(x, y, seed, periodX = 0, periodY = 0) {
  const table = getPermutation(seed);
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const tx = fade(x - x0);
  const ty = fade(y - y0);
  const left = wrap(x0, periodX);
  const right = wrap(x0 + 1, periodX);
  const top = wrap(y0, periodY);
  const bottom = wrap(y0 + 1, periodY);
  const corner = (cx, cy, dx, dy) => {
    const hashValue = table[(table[cx & 255] + cy) & 511];
    return gradient(hashValue, dx, dy);
  };
  const n00 = corner(left, top, x - x0, y - y0);
  const n10 = corner(right, top, x - x0 - 1, y - y0);
  const n01 = corner(left, bottom, x - x0, y - y0 - 1);
  const n11 = corner(right, bottom, x - x0 - 1, y - y0 - 1);
  return lerp(lerp(n00, n10, tx), lerp(n01, n11, tx), ty) * 0.7071;
}

// Standard 2D simplex noise using a seeded permutation table.
export function simplex2D(x, y, seed) {
  const table = getPermutation(seed);
  const F2 = 0.5 * (Math.sqrt(3) - 1);
  const G2 = (3 - Math.sqrt(3)) / 6;
  const s = (x + y) * F2;
  const i = Math.floor(x + s);
  const j = Math.floor(y + s);
  const t = (i + j) * G2;
  const x0 = x - (i - t);
  const y0 = y - (j - t);
  const i1 = x0 > y0 ? 1 : 0;
  const j1 = x0 > y0 ? 0 : 1;
  const x1 = x0 - i1 + G2;
  const y1 = y0 - j1 + G2;
  const x2 = x0 - 1 + 2 * G2;
  const y2 = y0 - 1 + 2 * G2;
  const ii = i & 255;
  const jj = j & 255;
  const contribution = (offsetX, offsetY, xd, yd) => {
    const value = 0.5 - xd * xd - yd * yd;
    if (value <= 0) return 0;
    const hash = table[(table[(ii + offsetX) & 255] + jj + offsetY) & 511] & 7;
    return value ** 4 * gradient(hash, xd, yd);
  };
  return 70 * (
    contribution(0, 0, x0, y0) +
    contribution(i1, j1, x1, y1) +
    contribution(1, 1, x2, y2)
  );
}

export function worley2D(x, y, seed, periodX = 0, periodY = 0) {
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  let f1 = Infinity;
  let f2 = Infinity;
  let nearestX = 0;
  let nearestY = 0;
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      const gx = wrap(cx + dx, periodX);
      const gy = wrap(cy + dy, periodY);
      // The hash uses the wrapped cell so the pattern repeats; the point's
      // position stays unwrapped so opposite tile edges meet correctly.
      const targetX = cx + dx + hash3(gx, gy, 1, seed);
      const targetY = cy + dy + hash3(gx, gy, 2, seed);
      const distance = Math.hypot(targetX - x, targetY - y);
      if (distance < f1) {
        f2 = f1;
        f1 = distance;
        nearestX = targetX;
        nearestY = targetY;
      } else if (distance < f2) f2 = distance;
    }
  return { f1, f2, x: nearestX, y: nearestY };
}

export const NOISE_TYPES = ["perlin", "simplex", "value", "worley", "white"];

export function noise2D(type, x, y, { seed = 1, periodX = 0, periodY = 0 } = {}) {
  switch (type) {
    case "simplex": {
      if (periodX || periodY)
        return Math.max(0, Math.min(1, perlin2D(x, y, seed, periodX, periodY) * 0.5 + 0.5));
      return Math.max(0, Math.min(1, simplex2D(x, y, seed) * 0.5 + 0.5));
    }
    case "value":
      return valueNoise2D(x, y, seed, periodX, periodY);
    case "worley": {
      const cell = worley2D(x, y, seed, periodX, periodY);
      return 1 - Math.min(1, cell.f1);
    }
    case "white":
      return hash2(Math.floor(x), Math.floor(y), seed);
    case "perlin":
    default:
      return perlin2D(x, y, seed, periodX, periodY) * 0.5 + 0.5;
  }
}

export const NOISE_MODES = ["fbm", "ridged", "turbulence", "hybrid", "billow"];

export function fbm2D(
  type,
  x,
  y,
  {
    seed = 1,
    frequency = 1,
    octaves = 4,
    persistence = 0.5,
    lacunarity = 2,
    periodX = 0,
    periodY = 0,
    contrast = 1,
    brightness = 1,
    amplitude = 1,
    offsetX = 0,
    offsetY = 0,
    warp = 0,
    warpStrength = 0,
    warpScale = 1,
    mode = "fbm",
  } = {},
) {
  let total = 0;
  let weight = 1;
  let maximum = 0;
  let currentFrequency = frequency;
  let px = x + offsetX;
  let py = y + offsetY;
  const warpAmount = warpStrength || warp;
  if (warpAmount) {
    const wx = noise2D(type, x * currentFrequency * warpScale, y * currentFrequency * warpScale, {
      seed: seed + 71,
      periodX: periodX ? Math.round(periodX * currentFrequency) : 0,
      periodY: periodY ? Math.round(periodY * currentFrequency) : 0,
    });
    const wy = noise2D(type, x * currentFrequency * warpScale, y * currentFrequency * warpScale, {
      seed: seed + 149,
      periodX: periodX ? Math.round(periodX * currentFrequency) : 0,
      periodY: periodY ? Math.round(periodY * currentFrequency) : 0,
    });
    px += (wx - 0.5) * warpAmount;
    py += (wy - 0.5) * warpAmount;
  }
  for (let octave = 0; octave < octaves; octave++) {
    const basePeriodX = periodX ? Math.round(periodX * currentFrequency) : 0;
    const basePeriodY = periodY ? Math.round(periodY * currentFrequency) : 0;
    let sample = noise2D(type, px * currentFrequency, py * currentFrequency, {
      seed: seed + octave * 977,
      periodX: basePeriodX,
      periodY: basePeriodY,
    });
    if (mode === "ridged") sample = 1 - Math.abs(sample * 2 - 1);
    else if (mode === "turbulence") sample = Math.abs(sample * 2 - 1);
    else if (mode === "billow") sample = Math.abs(sample * 2 - 1) * 2 - 2;
    else if (mode === "hybrid") sample = sample * weight;
    total += sample * weight;
    maximum += weight;
    weight *= persistence;
    currentFrequency *= lacunarity;
  }
  let value = maximum ? total / maximum : 0;
  value = Math.max(0, Math.min(1, (value - 0.5) * contrast + 0.5));
  return Math.max(0, Math.min(1, value * brightness * amplitude));
}

export function domainWarp(type, x, y, options = {}) {
  const {
    strength = 8,
    scale = 1,
    seed = 1,
    frequency = 2,
    octaves = 3,
  } = options;
  const wx = fbm2D(type, x, y, { seed: seed + 5, frequency: frequency * scale, octaves });
  const wy = fbm2D(type, x, y, { seed: seed + 21, frequency: frequency * scale, octaves });
  return [x + (wx - 0.5) * strength, y + (wy - 0.5) * strength];
}

export function turbulence2D(type, x, y, options = {}) {
  return fbm2D(type, x, y, { ...options, mode: "turbulence" });
}

export function ridgedMultifractal2D(type, x, y, options = {}) {
  return fbm2D(type, x, y, { ...options, mode: "ridged" });
}

export function hybridMultifractal2D(type, x, y, options = {}) {
  return fbm2D(type, x, y, { ...options, mode: "hybrid" });
}

export function noiseField(width, height, options = {}) {
  const field = new Float32Array(width * height);
  const {
    type = "value",
    frequency = 4,
    octaves = 4,
    persistence = 0.5,
    lacunarity = 2,
    seed = 1,
    seamless = false,
    contrast = 1,
    brightness = 1,
    amplitude = 1,
    offsetX = 0,
    offsetY = 0,
    warp = 0,
    warpStrength = 0,
    warpScale = 1,
    mode = "fbm",
  } = options;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      field[y * width + x] = fbm2D(type, x, y, {
        seed,
        frequency,
        octaves,
        persistence,
        lacunarity,
        periodX: seamless ? width : 0,
        periodY: seamless ? height : 0,
        contrast,
        brightness,
        amplitude,
        offsetX,
        offsetY,
        warp,
        warpStrength,
        warpScale,
        mode,
      });
  return field;
}

export function grainField(width, height, { seed = 1, amount = 0.2 } = {}) {
  const field = new Float32Array(width * height);
  const count = Math.round(width * height * Math.max(0, Math.min(1, amount)));
  for (let i = 0; i < count; i++) {
    const x = Math.floor(hash3(i, 1, 1, seed) * width);
    const y = Math.floor(hash3(i, 2, 1, seed) * height);
    const value = hash3(i, 3, 1, seed);
    field[y * width + x] = value;
  }
  return field;
}

export function ridge2D(type, x, y, options) {
  const value = fbm2D(type, x, y, options);
  return 1 - Math.abs(value * 2 - 1);
}

export function noiseSignature(options) {
  return hashString(JSON.stringify(options));
}