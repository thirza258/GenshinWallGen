// Character palettes. Snapping seven shades of every garment to a fixed 32
// colour palette made ramps jump between hues (a cream shirt became half green,
// half pink). The adaptive palette keeps the base colours in their original
// slots and appends real, hue-shifted ramps for the colours a design uses.
// Fixed hardware palettes, custom and reference palettes stay strict: shades
// are picked from the existing colours, but every ramp slot keeps its meaning.
import {
  PaletteContext,
  adjustHsl,
  clamp,
  hexToRgb,
  hslToRgb,
  luminance,
  mix,
  rgbToHex,
  rgbToHsl,
} from "../generators/core/color.js";

export const RAMP_STEPS = 7;
export const RAMP = {
  outline: 0,
  deep: 1,
  shadow: 2,
  base: 3,
  light: 4,
  highlight: 5,
  specular: 6,
};
const MAX_COLORS = 256;
const ADAPTIVE_PALETTES = new Set(["Storybook"]);

// Colours the renderer uses for details that have no control of their own.
export const FIXED_COLORS = {
  ink: "#17151f",
  white: "#fffaf0",
  blush: "#e58f98",
  inner: "#dd9fa9",
  tusk: "#f7f0dc",
  tear: "#aedff2",
  lens: "#a9d8e8",
  string: "#e6e2d8",
};
export const FIXED_RAMPS = {
  shirt: "#f4efe4",
  gold: "#e0b04a",
  wood: "#7d4d37",
  leather: "#5b3a2e",
  horn: "#d9cba8",
  demonHorn: "#6d456d",
  paper: "#f1e6cc",
  halo: "#f4d67c",
};

const shiftHue = (hue, target, amount) => {
  let delta = target - hue;
  if (delta > 0.5) delta -= 1;
  if (delta < -0.5) delta += 1;
  return (hue + clamp(delta, -amount, amount) + 1) % 1;
};

// Shadows drift toward violet and lights toward warm yellow, which is what
// keeps small pixel-art ramps from looking muddy or washed out.
export function rampShades(hex, contrast = 1) {
  const [hue, saturation, lightness] = rgbToHsl(hexToRgb(hex));
  const neutral = saturation < 0.08;
  const cool = 0.7;
  const warm = 0.13;
  // HSL saturation means little near white: keeping it while darkening a pale
  // skin tone turns the shadow orange. Limit the growth in actual chroma.
  const chroma = saturation * (1 - Math.abs(2 * lightness - 1));
  const dark = (drop, hueShift, floor) => {
    const next = Math.max(floor, lightness - drop * contrast);
    const room = Math.max(0.05, 1 - Math.abs(2 * next - 1));
    return hslToRgb([
      neutral ? cool : shiftHue(hue, cool, hueShift),
      clamp(neutral ? 0.12 : Math.min(0.9, saturation * 1.04 + 0.03, (chroma * 1.06 + 0.02) / room), 0, 1),
      next,
    ]);
  };
  const lit = (gain, hueShift) =>
    hslToRgb([
      neutral ? warm : shiftHue(hue, warm, hueShift),
      clamp(neutral ? saturation : saturation * 0.96, 0, 1),
      Math.min(0.985, lightness + gain * contrast),
    ]);
  const room = 1 - lightness;
  return [
    dark(Math.max(0.12, lightness * 0.68), 0.07, 0.055),
    dark(Math.max(0.09, Math.min(0.31, lightness * 0.4)), 0.05, 0.045),
    // Pale skin and cloth need a gentler step, or half the face turns brown.
    dark(Math.max(0.05, Math.min(0.145, lightness * 0.21)), 0.028, 0.035),
    hexToRgb(hex),
    lit(Math.max(0.05, room * 0.2), 0.012),
    lit(Math.max(0.1, room * 0.42), 0.022),
    lit(Math.max(0.17, room * 0.68), 0.03),
  ].map(rgbToHex);
}

export class CharacterPalette extends PaletteContext {
  constructor(colors, { adaptive = true, contrast = 1, saturation = 1, ...options } = {}) {
    super(colors, options);
    this.adaptive = adaptive;
    this.contrast = contrast;
    this.saturation = saturation;
    this.baseLength = this.hexes.length;
    this.lookup = new Map(this.hexes.map((hex, index) => [hex.toLowerCase(), index]));
    this.outlines = new Map();
    this.canonical = new Map();
    this.frozen = false;
  }

  // After registration nothing may allocate a colour. Memoised artwork then
  // always refers to the same indices, whether it was drawn or reused.
  freeze() {
    this.frozen = true;
    return this;
  }

  styled(hex) {
    return this.saturation === 1 ? hex : adjustHsl(hex, { saturation: this.saturation });
  }

  add(hex) {
    const key = hex.toLowerCase();
    if (this.lookup.has(key)) return this.lookup.get(key);
    if (!this.adaptive || this.frozen || this.hexes.length >= MAX_COLORS) return super.nearest(hex);
    const index = this.hexes.length;
    this.hexes.push(key);
    this.rgb.push(hexToRgb(key));
    this.lookup.set(key, index);
    return index;
  }

  nearest(hex) {
    if (typeof hex !== "string") return super.nearest(hex);
    return this.add(hex);
  }

  strictRamp(shades) {
    const lum = this.hexes.map(luminance);
    const pick = (shade, accept) => {
      const [hue, saturation, lightness] = rgbToHsl(hexToRgb(shade));
      let best = -1;
      let bestScore = Infinity;
      for (let index = 0; index < this.rgb.length; index++) {
        if (accept && !accept(index)) continue;
        const [ph, ps, pl] = rgbToHsl(this.rgb[index]);
        const deltaHue = Math.min(Math.abs(hue - ph), 1 - Math.abs(hue - ph));
        const colored = Math.min(saturation, ps);
        const score =
          (deltaHue * 5 * Math.min(1, colored * 2.4)) ** 2 +
          ((saturation - ps) * 0.5) ** 2 +
          ((lightness - pl) * 1.5) ** 2;
        if (score < bestScore) {
          bestScore = score;
          best = index;
        }
      }
      return { index: best, score: bestScore };
    };
    const ramp = new Array(RAMP_STEPS);
    ramp[RAMP.base] = pick(shades[RAMP.base]).index;
    // Walk outward from the base so brightness never reverses. A poor hue match
    // repeats the previous step instead of introducing a foreign colour.
    for (let step = RAMP.base - 1; step >= 0; step--) {
      const previous = ramp[step + 1];
      const found = pick(shades[step], (index) => lum[index] < lum[previous] - 0.012);
      ramp[step] = found.index >= 0 && (found.score < 0.3 || step === 0) ? found.index : previous;
    }
    for (let step = RAMP.base + 1; step < RAMP_STEPS; step++) {
      const previous = ramp[step - 1];
      const found = pick(shades[step], (index) => lum[index] > lum[previous] + 0.012);
      ramp[step] = found.index >= 0 && found.score < 0.3 ? found.index : previous;
    }
    return ramp;
  }

  // Seven stable slots: outline, deep, shadow, base, light, highlight, specular.
  tones(color) {
    const hex = this.styled(color || "#888888");
    if (this.canonical.has(hex)) return this.canonical.get(hex);
    const shades = rampShades(hex, this.contrast);
    const ramp = this.adaptive && !this.frozen ? shades.map((shade) => this.add(shade)) : this.strictRamp(shades);
    ramp.forEach((index) => {
      if (!this.outlines.has(index)) this.outlines.set(index, { dark: ramp[0], soft: ramp[1] });
    });
    this.canonical.set(hex, ramp);
    return ramp;
  }

  // Compatibility with the shared PaletteContext API: any length samples the
  // canonical ramp, so slot meanings no longer shift with palette contents.
  ramp(hex, steps = RAMP_STEPS) {
    const tones = this.tones(hex);
    if (steps === RAMP_STEPS) return tones;
    return Array.from({ length: steps }, (_, i) =>
      tones[Math.round((i / Math.max(1, steps - 1)) * (RAMP_STEPS - 1))],
    );
  }

  outlineOf(index, soft = false) {
    const entry = this.outlines.get(index);
    if (entry) return soft ? entry.soft : entry.dark;
    return this.fixed("ink");
  }

  fixed(name) {
    return this.nearest(FIXED_COLORS[name]);
  }

  fixedRamp(name) {
    return this.tones(FIXED_RAMPS[name]);
  }
}

export function materialColor(color, material = "fabric") {
  if (material === "iron") return mix(color, "#69707a", 0.55);
  if (material === "gold") return mix(color, "#dda838", 0.72);
  if (material === "ice") return mix(color, "#a4dff0", 0.55);
  if (material === "metal") return mix(color, "#b4bfcc", 0.3);
  if (material === "leather") return mix(color, "#5c3b26", 0.24);
  return color;
}

export function isAdaptivePalette(config = {}) {
  return (
    ADAPTIVE_PALETTES.has(config.palette || "Storybook") &&
    !config.customPalette?.length &&
    !config.referencePalette?.length
  );
}

export function characterPalette(colors, config, style) {
  const constraints = style?.constraints || {};
  const adaptive = isAdaptivePalette(config);
  return new CharacterPalette(colors, {
    adaptive,
    contrast: clamp(constraints.contrast ?? 1, 0.8, 1.35),
    saturation: adaptive ? clamp(constraints.saturation ?? 1, 0.55, 1.3) : 1,
    grayscaleMode: config.colorMode === "grayscale",
    rgbMode: config.colorMode === "rgb",
  });
}

// Register every colour up front. Head and hair artwork is memoised, so a lazy
// allocation inside a drawing function would be skipped on a cache hit.
export function registerCharacterColors(palette, values) {
  const used = [
    values.skinTone,
    values.hairColor,
    values.hairHighlight,
    values.irisColor,
    materialColor(values.topColor, values.topMaterial),
    materialColor(values.topColor, "metal"),
    values.topColor,
    values.bottomColor,
    values.accentColor,
    values.shoeColor,
    values.lipColor,
  ];
  const when = (condition, ...colors) => {
    if (condition) used.push(...colors);
  };
  const accessories = [values.accessory, values.accessory2];
  when(values.hairGradient, values.hairTipColor);
  when(values.heterochromia, values.heterochromiaColor);
  when(values.outerwear !== "none", values.outerColor);
  when(values.scarf !== "none", values.scarfColor);
  when(values.gloves !== "none", values.gloveColor, materialColor(values.gloveColor, "metal"));
  when(values.footwear === "greaves", materialColor(values.shoeColor, "metal"));
  when(values.bottomStyle === "greaves", materialColor(values.bottomColor, "metal"));
  when(values.socks !== "none", values.sockColor);
  when(values.headwear !== "none", values.headwearColor);
  when(accessories.some((entry) => entry && entry !== "none") || values.beltStyle !== "none", values.accessoryColor);
  when(values.hairAccessory !== "none" || values.hairstyle !== "none", values.hairAccessoryColor);
  when(values.tail !== "none", values.tailColor);
  when(values.wings !== "none", values.wingColor);
  when(values.aura !== "none", values.auraColor);
  when(true, materialColor(values.weaponColor, "metal"));
  when(values.makeup > 0, values.eyeshadowColor);
  when(values.facialMarkings > 0, values.markingColor);
  for (const color of used) if (color) palette.tones(color);
  for (const color of Object.values(FIXED_RAMPS)) palette.tones(color);
  for (const color of Object.values(FIXED_COLORS)) palette.nearest(color);
  palette.nearest(values.scleraTint || FIXED_COLORS.white);
  palette.nearest(values.eyeHighlightColor || FIXED_COLORS.white);
  return palette.freeze();
}

// Keep the base palette in place and drop generated shades nothing uses.
export function compactPalette(palette, parts) {
  if (!palette.adaptive) return { hexes: [...palette.hexes], parts };
  const used = new Set();
  for (const part of parts) for (const value of part.pixels) if (value >= 0) used.add(value);
  const mapping = new Map();
  const hexes = palette.hexes.slice(0, palette.baseLength);
  for (let index = 0; index < palette.baseLength; index++) mapping.set(index, index);
  for (let index = palette.baseLength; index < palette.hexes.length; index++) {
    if (!used.has(index)) continue;
    mapping.set(index, hexes.length);
    hexes.push(palette.hexes[index]);
  }
  return {
    hexes,
    parts: parts.map((part) => ({
      ...part,
      pixels: part.pixels.map((value) => (value < 0 ? -1 : mapping.get(value))),
    })),
  };
}
