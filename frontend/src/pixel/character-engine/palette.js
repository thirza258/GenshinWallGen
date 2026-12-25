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
  colorDistance,
  grayscale,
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
// Hair closer to the skin than this loses its hairline.
export const HAIR_SKIN_DISTANCE = 34;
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

// Which of the seven slots stay distinct when a material may only use so many
// colours. The outline, base and main shadow survive longest, because they carry
// the form; the accents next to them are the first to merge.
const SLOT_MERGES = {
  7: [0, 1, 2, 3, 4, 5, 6],
  6: [0, 1, 2, 3, 4, 5, 5],
  5: [0, 1, 2, 3, 4, 4, 4],
  4: [0, 2, 2, 3, 4, 4, 4],
  3: [0, 2, 2, 3, 3, 3, 3],
};

// Shadows drift toward violet and lights toward warm yellow, which is what
// keeps small pixel-art ramps from looking muddy or washed out. `drift` scales
// that shift: 0 darkens and lightens within one hue.
export function rampShades(hex, contrast = 1, drift = 1) {
  const [hue, saturation, lightness] = rgbToHsl(hexToRgb(hex));
  const neutral = saturation < 0.08;
  const cool = 0.7;
  const warm = 0.13;
  // HSL saturation means little near white: keeping it while darkening a pale
  // skin tone turns the shadow orange. Limit the growth in actual chroma.
  const chroma = saturation * (1 - Math.abs(2 * lightness - 1));
  const dark = (drop, hueShift, floor, richness = 1.06) => {
    const next = Math.max(floor, lightness - drop * contrast);
    const room = Math.max(0.05, 1 - Math.abs(2 * next - 1));
    return hslToRgb([
      neutral ? cool : shiftHue(hue, cool, hueShift * drift),
      clamp(neutral ? 0.12 * Math.min(1, drift) : Math.min(0.9, saturation * 1.04 + 0.03, (chroma * richness + 0.02) / room), 0, 1),
      next,
    ]);
  };
  const lit = (gain, hueShift) =>
    hslToRgb([
      neutral ? warm : shiftHue(hue, warm, hueShift * drift),
      clamp(neutral ? saturation : saturation * 0.96, 0, 1),
      Math.min(0.985, lightness + gain * contrast),
    ]);
  const room = 1 - lightness;
  return [
    // A line around pale skin or cloth is a muted brown, not a red contour.
    dark(Math.max(0.12, lightness * 0.68), 0.07, 0.055, 0.74),
    dark(Math.max(0.09, Math.min(0.31, lightness * 0.4)), 0.05, 0.045),
    // Pale skin and cloth need a gentler step, or half the face turns brown.
    dark(Math.max(0.05, Math.min(0.145, lightness * 0.21)), 0.028, 0.035),
    hexToRgb(hex),
    lit(Math.max(0.05, room * 0.2), 0.012),
    lit(Math.max(0.1, room * 0.42), 0.022),
    lit(Math.max(0.17, room * 0.68), 0.03),
  ].map(rgbToHex);
}

// Closer than this, a palette color stands for the wanted one.
const SAME_COLOR = 32;

// Whether all colors of a palette share one hue. Black and white go with every
// hue. A gray does not: colors that have no match of their own turn gray there.
function hasOneHue(colors) {
  const hues = [];
  for (const [hue, saturation, lightness] of colors.map(rgbToHsl)) {
    if (lightness < 0.08 || lightness > 0.94) continue;
    if (saturation * (1 - Math.abs(2 * lightness - 1)) < 0.08) return false;
    hues.push(hue);
  }
  hues.sort((a, b) => a - b);
  // On the hue circle the colors lie opposite their widest gap.
  const gaps = hues.map((hue, index) => (index ? hue - hues[index - 1] : hue + 1 - hues.at(-1)));
  return hues.length > 0 && 1 - Math.max(...gaps) <= 1 / 6;
}

// Palette indices from dark to light, without tones too close to tell apart.
function distinctTones(hexes) {
  const kept = [];
  const order = hexes.map((hex, index) => ({ index, tone: luminance(hex) })).sort((a, b) => a.tone - b.tone);
  for (const entry of order) if (!kept.length || entry.tone - kept.at(-1).tone >= 0.05) kept.push(entry);
  return kept.map(({ index }) => index);
}

export class CharacterPalette extends PaletteContext {
  constructor(colors, { adaptive = true, contrast = 1, saturation = 1, drift = 1, depth = RAMP_STEPS, pinned = [], ...options } = {}) {
    super(colors, options);
    this.adaptive = adaptive;
    this.contrast = contrast;
    this.saturation = saturation;
    this.pinned = new Set(pinned);
    this.drift = drift;
    this.merges = SLOT_MERGES[clamp(Math.round(depth), 3, RAMP_STEPS)];
    this.slots = new Map();
    this.baseLength = this.hexes.length;
    this.lookup = new Map(this.hexes.map((hex, index) => [hex.toLowerCase(), index]));
    this.scale = !adaptive && hasOneHue(this.rgb) ? distinctTones(this.hexes) : null;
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

  // Everything the artwork can depend on. In a strict palette the same colors
  // can stand for other materials, so the ramps are part of its identity.
  get signature() {
    return [this.hexes, ...this.canonical];
  }

  styled(hex) {
    return this.saturation === 1 || this.pinned.has(hex) ? hex : adjustHsl(hex, { saturation: this.saturation });
  }

  add(hex) {
    const key = (this.grayscale ? grayscale(hex) : hex).toLowerCase();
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

  // Shades from a palette of one hue. The color is placed on its tones by its own
  // brightness, pale skin on the lightest one. It always gets a darker and a
  // lighter step, because without them neither folds nor locks would show.
  toneRamp(shades) {
    const last = this.scale.length - 1;
    const place = (shade) => Math.round(Math.min(1, luminance(shade) / 0.9) * last);
    const base = place(shades[RAMP.base]);
    const steps = shades.map((shade, slot) => (slot < RAMP.base ? Math.min(base, place(shade)) : Math.max(base, place(shade))));
    steps[RAMP.outline] = 0;
    steps[RAMP.shadow] = Math.min(steps[RAMP.shadow], Math.max(0, base - 1));
    steps[RAMP.deep] = Math.min(steps[RAMP.deep], steps[RAMP.shadow]);
    steps[RAMP.highlight] = Math.max(steps[RAMP.highlight], Math.min(last, base + 1));
    steps[RAMP.specular] = Math.max(steps[RAMP.specular], steps[RAMP.highlight]);
    return steps.map((step) => this.scale[step]);
  }

  strictRamp(shades) {
    // With one hue on offer the nearest hue says nothing: brown hair would turn
    // into the lightest green of GameBoy. A color the palette does have, for
    // example one from a reference image, is still matched below.
    if (this.scale && this.hexes.every((hex) => colorDistance(hex, shades[RAMP.base]) > SAME_COLOR)) return this.toneRamp(shades);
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
    const shades = rampShades(hex, this.contrast, this.drift);
    const wanted = this.merges.map((slot) => shades[slot]);
    const full = this.adaptive && !this.frozen ? wanted.map((shade) => this.add(shade)) : this.strictRamp(shades);
    // Fewer colours per material: neighbouring slots share one shade, wherever
    // the artwork picks a slot directly instead of asking for a tone.
    const ramp = this.merges.map((slot) => full[slot]);
    ramp.forEach((index, slot) => {
      if (!this.outlines.has(index)) this.outlines.set(index, { dark: ramp[0], soft: ramp[1] });
      this.register(index, hex, slot);
    });
    this.canonical.set(hex, ramp);
    return ramp;
  }

  // Remembers which ramp and slots an index stands for. A colour that belongs to
  // two ramps is ambiguous, and cluster refinement leaves it alone.
  register(index, ramp, slot) {
    const known = this.slots.get(index);
    if (known === undefined) this.slots.set(index, { ramp, low: slot, high: slot });
    else if (known && known.ramp === ramp) known.high = Math.max(known.high, slot);
    else this.slots.set(index, null);
  }

  // Whether two indices are neighbouring shades of the same material.
  adjacent(a, b) {
    const first = this.slots.get(a);
    const second = this.slots.get(b);
    if (!first || !second || first.ramp !== second.ramp) return false;
    return first.low - second.high <= 1 && second.low - first.high <= 1;
  }

  // The same material, this many shades lighter or darker. The outline shade is
  // never reached, and colours without a clear ramp stay as they are.
  step(index, steps) {
    const entry = this.slots.get(index);
    if (!entry || !steps) return index;
    const ramp = this.canonical.get(entry.ramp);
    const slot = steps < 0 ? entry.low + steps : entry.high + steps;
    if (entry.high === RAMP.outline) return index;
    return ramp[clamp(slot, RAMP.deep, RAMP.specular)];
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
  if (material === "wood") return mix(color, "#8a5a38", 0.62);
  if (material === "stone") return mix(color, "#8d8b88", 0.66);
  if (material === "glass") return mix(color, "#c4e6ee", 0.42);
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

const TINTING_MATERIALS = ["fabric", "wood", "stone", "glass", "iron", "gold", "ice", "metal", "leather"];

export function characterPalette(colors, config, style, values = {}) {
  const constraints = style?.constraints || {};
  const adaptive = isAdaptivePalette(config);
  // A style paints calmer or stronger, but never touches a locked color.
  const pinned = (config.locked || [])
    .map((key) => values[key])
    .filter((value) => /^#[0-9a-f]{6}$/i.test(value))
    .flatMap((color) => TINTING_MATERIALS.map((material) => materialColor(color, material)));
  const amount = (key, fallback) => clamp(Number(values[key] ?? fallback), 0, 100) / fallback;
  return new CharacterPalette(colors, {
    adaptive,
    // 50 on either slider is what the style asks for.
    contrast: clamp((constraints.contrast ?? 1) * (0.62 + amount("rampContrast", 50) * 0.38), 0.55, 1.75),
    drift: amount("hueShift", 50),
    depth: Number(values.paletteDepth ?? RAMP_STEPS),
    saturation: adaptive ? clamp(constraints.saturation ?? 1, 0.55, 1.3) : 1,
    pinned,
    grayscaleMode: config.colorMode === "grayscale",
    rgbMode: config.colorMode === "rgb",
  });
}

// Skin seen through very short hair: halfway between the two.
export function stubbleColor(palette, values) {
  const shade = (color, slot) => palette.hexes[palette.tones(color)[slot]];
  return palette.nearest(mix(shade(values.skinTone, RAMP.shadow), shade(values.hairColor, RAMP.base), 0.5));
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
    materialColor(values.topColor, "knit"),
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
  when(accessories.some((entry) => entry && entry !== "none"), values.accessoryColor);
  when(values.hairAccessory !== "none" || values.hairstyle !== "none", values.hairAccessoryColor);
  when(values.tail !== "none", values.tailColor);
  when(values.wings !== "none", values.wingColor);
  when(values.aura !== "none", values.auraColor);
  when(true, materialColor(values.weaponColor, "metal"));
  when(values.weapon !== "none" && values.weaponMaterial !== "auto", materialColor(values.weaponColor, values.weaponMaterial));
  when(values.makeup > 0, values.eyeshadowColor);
  when(values.facialMarkings > 0, values.markingColor);
  for (const color of used) if (color) palette.tones(color);
  for (const color of Object.values(FIXED_RAMPS)) palette.tones(color);
  for (const color of Object.values(FIXED_COLORS)) palette.nearest(color);
  palette.nearest(values.scleraTint || FIXED_COLORS.white);
  palette.nearest(values.eyeHighlightColor || FIXED_COLORS.white);
  stubbleColor(palette, values);
  return palette.freeze();
}

// Keep the base palette in place and drop generated shades nothing uses. The
// ramps tell the diagnostics which shade of which material a pixel shows; a
// dropped shade is -1. A strict palette keeps every color, so its ramps are whole.
export function compactPalette(palette, parts) {
  const used = new Set();
  for (const part of parts) for (const value of part.pixels) if (value >= 0) used.add(value);
  const ramps = (place) =>
    [...palette.canonical]
      .map(([color, slots]) => ({ color, slots: slots.map((index) => (used.has(index) ? place(index) : -1)) }))
      .filter(({ slots }) => slots.some((index) => index >= 0));
  if (!palette.adaptive)
    return { hexes: [...palette.hexes], parts, ramps: [...palette.canonical].map(([color, slots]) => ({ color, slots: [...slots] })) };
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
    ramps: ramps((index) => mapping.get(index)),
    parts: parts.map((part) => ({
      ...part,
      pixels: part.pixels.map((value) => (value < 0 ? -1 : mapping.get(value))),
    })),
  };
}
