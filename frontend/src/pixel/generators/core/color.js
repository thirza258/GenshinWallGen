// Color math for indexed pixel artwork: ramps, harmony, dithering and quantization.
export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export const lerp = (a, b, t) => a + (b - a) * t;

export function hexToRgb(hex) {
  const value = String(hex).replace("#", "").padEnd(6, "0").slice(0, 6);
  return [
    parseInt(value.slice(0, 2), 16) || 0,
    parseInt(value.slice(2, 4), 16) || 0,
    parseInt(value.slice(4, 6), 16) || 0,
  ];
}

export function rgbToHex(rgb) {
  return (
    "#" +
    rgb
      .map((channel) =>
        clamp(Math.round(channel), 0, 255).toString(16).padStart(2, "0"),
      )
      .join("")
  );
}

export function mix(a, b, amount = 0.5) {
  const left = hexToRgb(a);
  const right = hexToRgb(b);
  return rgbToHex(left.map((channel, i) => lerp(channel, right[i], amount)));
}

export const lighten = (hex, amount) => mix(hex, "#ffffff", amount);
export const darken = (hex, amount) => mix(hex, "#000000", amount);

export function luminance(hex) {
  const [r, g, b] = hexToRgb(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

// Straight distance in RGB, 0 to 441. Good enough to tell whether two flat
// areas would read as one.
export function colorDistance(a, b) {
  const other = hexToRgb(b);
  return Math.hypot(...hexToRgb(a).map((channel, index) => channel - other[index]));
}

export function rgbToHsl(rgb) {
  const [r, g, b] = rgb.map((channel) => channel / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  let hue = 0;
  if (delta) {
    if (max === r) hue = ((g - b) / delta) % 6;
    else if (max === g) hue = (b - r) / delta + 2;
    else hue = (r - g) / delta + 4;
  }
  hue = (hue / 6 + 1) % 1;
  const lightness = (max + min) / 2;
  const saturation = delta ? delta / (1 - Math.abs(2 * lightness - 1)) : 0;
  return [hue, saturation, lightness];
}

export function hslToRgb([hue, saturation, lightness]) {
  const k = (n) => (n + hue * 12) % 12;
  const a = saturation * Math.min(lightness, 1 - lightness);
  const f = (n) => lightness - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0), f(8), f(4)].map((channel) => Math.round(channel * 255));
}

export const rotateHue = (hex, degrees) => {
  const hsl = rgbToHsl(hexToRgb(hex));
  hsl[0] = (hsl[0] + degrees / 360 + 1) % 1;
  return rgbToHex(hslToRgb(hsl));
};

export const adjustHsl = (hex, { hue = 0, saturation = 1, lightness = 1 } = {}) => {
  const hsl = rgbToHsl(hexToRgb(hex));
  hsl[0] = (hsl[0] + hue / 360 + 1) % 1;
  hsl[1] = clamp(hsl[1] * saturation, 0, 1);
  hsl[2] = clamp(hsl[2] * lightness, 0, 1);
  return rgbToHex(hslToRgb(hsl));
};

export function grayscale(hex) {
  const value = Math.round(luminance(hex) * 255);
  return rgbToHex([value, value, value]);
}

export function harmony(base, type, count = 5) {
  const counts = Math.max(1, count);
  if (type === "monochromatic")
    return Array.from({ length: counts }, (_, i) =>
      adjustHsl(base, {
        lightness: 0.45 + (i / Math.max(1, counts - 1)) * 1.25,
      }),
    );
  const offsets = {
    complementary: [0, 180, 0, 180, 0],
    analogous: [-30, -15, 0, 15, 30],
    triadic: [0, 120, 240, 0, 120],
    split: [0, 150, 210, 0, 150],
    tetradic: [0, 90, 180, 270],
  }[type] || [0];
  return Array.from({ length: counts }, (_, i) => {
    const hue = offsets[i % offsets.length];
    const light = 0.9 - (i % 3) * 0.16;
    return adjustHsl(rotateHue(base, hue), {
      lightness: light,
      saturation: 1,
    });
  });
}

export function buildPalette(baseColors, count = 24, constraints = {}) {
  const colors = [];
  const push = (hex) => {
    if (!colors.some((existing) => existing.toLowerCase() === hex.toLowerCase()))
      colors.push(hex);
  };
  for (const base of baseColors) {
    push(base);
    for (const amount of [0.2, 0.4, 0.6]) {
      push(darken(base, amount));
      push(lighten(base, amount));
    }
  }
  for (const base of baseColors)
    for (const derived of harmony(base, constraints.harmony || "analogous", 4))
      push(derived);
  if (constraints.saturation)
    return colors
      .map((hex) =>
        adjustHsl(hex, {
          saturation: constraints.saturation,
          lightness: constraints.lightness || 1,
        }),
      )
      .slice(0, count);
  return colors.slice(0, count);
}

// 8 × 8 ordered Bayer matrix, normalised to -0.5…0.5.
const BAYER8 = [
  [0, 32, 8, 40, 2, 34, 10, 42],
  [48, 16, 56, 24, 50, 18, 58, 26],
  [12, 44, 4, 36, 14, 46, 6, 38],
  [60, 28, 52, 20, 62, 30, 54, 22],
  [3, 35, 11, 43, 1, 33, 9, 41],
  [51, 19, 59, 27, 49, 17, 57, 25],
  [15, 47, 7, 39, 13, 45, 5, 37],
  [63, 31, 55, 23, 61, 29, 53, 21],
];
export function bayer(x, y, size = 8) {
  if (size === 4)
    return (
      [
        [0, 8, 2, 10],
        [12, 4, 14, 6],
        [3, 11, 1, 9],
        [15, 7, 13, 5],
      ][y & 3][x & 3] /
        16 -
      0.5
    );
  return BAYER8[y & 7][x & 7] / 64 - 0.5;
}

export function nearestIndex(rgb, paletteRgb, start, end) {
  let best = start || 0;
  let distance = Infinity;
  const last = end ?? paletteRgb.length;
  for (let i = start || 0; i < last; i++) {
    const color = paletteRgb[i];
    const delta =
      (color[0] - rgb[0]) ** 2 +
      (color[1] - rgb[1]) ** 2 +
      (color[2] - rgb[2]) ** 2;
    if (delta < distance) {
      distance = delta;
      best = i;
    }
  }
  return best;
}

export class PaletteContext {
  constructor(colors, { grayscaleMode = false, rgbMode = false } = {}) {
    this.hexes = grayscaleMode ? colors.map(grayscale) : [...colors];
    this.rgb = this.hexes.map(hexToRgb);
    this.grayscale = grayscaleMode;
    this.rgbMode = rgbMode;
    this.ramps = new Map();
  }

  get length() {
    return this.hexes.length;
  }

  color(index) {
    return this.hexes[index] || "#000000";
  }

  nearest(hex) {
    return nearestIndex(
      typeof hex === "string" ? hexToRgb(hex) : hex,
      this.rgb,
    );
  }

  // A dark → light ramp of actual palette indices for signed pixel-art shading.
  // Shades keep their hue by interpolating in HSL instead of fading to white,
  // which is important for hair, skin and painted cloth.
  ramp(hex, steps = 4) {
    const key = `${hex}:${steps}`;
    if (this.ramps.has(key)) return this.ramps.get(key);
    const base = hexToRgb(hex);
    const [hue, saturation, lightness] = rgbToHsl(base);
    const paletteHsl = this.hexes.map((color) => rgbToHsl(hexToRgb(color)));
    const nearestShade = (shade) => {
      const [sh, ss, sl] = rgbToHsl(shade);
      let best = 0;
      let bestScore = Infinity;
      for (let index = 0; index < this.rgb.length; index++) {
        const [ph, ps, pl] = paletteHsl[index];
        const deltaHue = Math.min(Math.abs(sh - ph), 1 - Math.abs(sh - ph));
        const hueWeight = ss > 0.08 && ps > 0.08 ? 2.6 : 0;
        const deltaSat = ss - ps;
        const deltaLight = sl - pl;
        const rgb = this.rgb[index];
        const rgbDistance =
          ((shade[0] - rgb[0]) ** 2 +
            (shade[1] - rgb[1]) ** 2 +
            (shade[2] - rgb[2]) ** 2) /
          (255 * 255);
        const score =
          (deltaHue * hueWeight) ** 2 +
          (deltaSat * 0.55) ** 2 +
          (deltaLight * 1.35) ** 2 +
          rgbDistance * 0.18;
        if (score < bestScore) {
          bestScore = score;
          best = index;
        }
      }
      return best;
    };
    const indices = [];
    for (let i = 0; i < steps; i++) {
      const t = i / Math.max(1, steps - 1);
      // 0 … 0.5 darkens toward black, 0.5 … 1 lightens toward white while
      // retaining a little hue and saturation.
      const shade = t < 0.5
        ? [
            (base[0] / 255) * (0.48 + t * 1.04),
            (base[1] / 255) * (0.48 + t * 1.04),
            (base[2] / 255) * (0.48 + t * 1.04),
          ].map((channel) => Math.round(clamp(channel, 0, 1) * 255))
        : hslToRgb([
            hue,
            clamp(saturation * (0.92 - (t - 0.5) * 0.25), 0, 1),
            clamp(lightness + (1 - lightness) * ((t - 0.5) * 1.55), 0, 1),
          ]);
      const index = nearestShade(shade);
      if (!indices.includes(index)) indices.push(index);
    }
    if (!indices.length) indices.push(this.nearest(hex));
    // Callers frequently index a fixed ramp slot. Pad with the nearest
    // available extreme rather than allowing undefined palette indices.
    while (indices.length < steps) indices.push(indices[indices.length - 1]);
    this.ramps.set(key, indices);
    return indices;
  }

  rampAt(hex, amount, steps = 4) {
    const ramp = this.ramp(hex, steps);
    return ramp[clamp(Math.round(amount * (ramp.length - 1)), 0, ramp.length - 1)];
  }

  adjust(hex, { hue = 0, saturation = 1, lightness = 1, mixWith, mixAmount = 0 }) {
    let color = adjustHsl(hex, { hue, saturation, lightness });
    if (mixWith) color = mix(color, mixWith, mixAmount);
    return this.nearest(color);
  }
}

export function makePaletteContext(palette, options) {
  return new PaletteContext(palette, options);
}

export function quantizeRgbBuffer(rgb, paletteContext, options = {}) {
  const {
    dither = false,
    ditherStrength = 0.7,
    alpha,
    transparentIndex = -1,
    bayerSize = 8,
  } = options;
  const width = options.width;
  const palette = paletteContext.rgb;
  const pixels = new Int16Array((rgb.length / 3) | 0).fill(transparentIndex);
  const count = (rgb.length / 3) | 0;
  for (let i = 0; i < count; i++) {
    if (alpha && alpha[i] <= 0) {
      pixels[i] = transparentIndex;
      continue;
    }
    let r = rgb[i * 3];
    let g = rgb[i * 3 + 1];
    let b = rgb[i * 3 + 2];
    if (dither) {
      const x = width ? i % width : i;
      const y = width ? Math.floor(i / width) : 0;
      const threshold = bayer(x, y, bayerSize) * ditherStrength * 64;
      r += threshold;
      g += threshold;
      b += threshold;
    }
    pixels[i] = nearestIndex([r, g, b], palette);
  }
  return pixels;
}

export function tintPalette(colors, tintColor, amount) {
  return colors.map((hex) => mix(hex, tintColor, amount));
}

export function paletteHarmony(base, type, count, constraints = {}) {
  const colors = harmony(base, type, count);
  return colors.map((hex) =>
    adjustHsl(hex, {
      saturation: constraints.saturation ?? 1,
      lightness: constraints.lightness ?? 1,
      hue: constraints.hue ?? 0,
    }),
  );
}