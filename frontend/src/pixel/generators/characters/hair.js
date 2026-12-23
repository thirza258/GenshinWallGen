// Modular hair. A style is a silhouette recipe: crown volume, back shape, side
// locks and optional tails. Fringes are height profiles made of tapered tufts,
// so every edge ends in a deliberate point instead of a straight slab.
import { HAIR_STYLE_ALIASES } from "./hair-aliases.js";
import { Grid } from "../core/pixels.js";
import { createRandom } from "../core/seed.js";
import { RAMP } from "../../character-engine/palette.js";
import { finishOutline, tone } from "../../character-engine/shading.js";
import { bump, clamp, ellipse, gem, lerp, onto, polygon, smooth, trimPart } from "./draw.js";
import { browPixels, earPolygon, faceMetrics, headFrame, headWorld } from "./face.js";

// `len` is the back length in head heights measured from the top of the skull,
// `crown` the volume multiplier and `lock` the side-lock multiplier.
export const HAIR_STYLE_DEFINITIONS = {
  buzz: { category: "short", back: 0.22, volume: 0.78, bangs: "none", texture: "short", crown: 0.12, len: 0.86, lock: 0, buzz: true },
  "short-layered": { category: "short", back: 0.4, volume: 0.96, bangs: "side", layered: true, crown: 1, len: 1.06, lock: 0.42, tips: 3 },
  spiky: { category: "short", back: 0.46, volume: 1.04, bangs: "messy", spikes: true, crown: 1.05, len: 1.1, lock: 0.34, spike: 1 },
  textured: { category: "short", back: 0.52, volume: 1.02, bangs: "wispy", layered: true, crown: 1.35, len: 1.02, lock: 0.5, choppy: true },
  bob: { category: "medium", back: 0.82, volume: 1.02, bangs: "straight", bob: true, crown: 1.1, len: 1.16, lock: 0.8, blunt: true, panel: 1.7 },
  "wolf-cut": { category: "medium", back: 0.95, volume: 1.1, bangs: "messy", layered: true, shaggy: true, crown: 1.45, len: 1.56, lock: 0.7, flare: 1.62, tips: 7 },
  "medium-layered": { category: "medium", back: 1.05, volume: 1.02, bangs: "side", layered: true, crown: 1, len: 1.46, lock: 0.8, flare: 1.26, flip: 1, tips: 5 },
  "side-swept": { category: "medium", back: 0.95, volume: 0.98, bangs: "side", crown: 1.1, len: 1.12, lock: 0.6, swept: true },
  "long-straight": { category: "long", back: 1.9, volume: 1.04, bangs: "straight", crown: 0.95, len: 2.75, lock: 1.45, flare: 1.42, blunt: true },
  "long-wavy": { category: "long", back: 2.0, volume: 1.1, bangs: "curtain", wavy: true, crown: 1.15, len: 2.6, lock: 1.5, flare: 1.62, tips: 6 },
  "long-flowing": { category: "long", back: 2.2, volume: 1.14, bangs: "middle", wavy: true, flowing: true, crown: 1.1, len: 3.05, lock: 1.6, flare: 1.95, tips: 7, sweep: 0.55 },
  "ponytail-high": { category: "ponytail", back: 0.44, volume: 0.96, bangs: "side", tail: "high", crown: 0.75, len: 0.92, lock: 0.75 },
  "ponytail-low": { category: "ponytail", back: 0.46, volume: 0.94, bangs: "side", tail: "low", crown: 0.7, len: 1.02, lock: 0.6 },
  "ponytail-side": { category: "ponytail", back: 0.5, volume: 0.98, bangs: "side", tail: "side", crown: 0.8, len: 0.98, lock: 0.8 },
  "twintails-short": { category: "twintails", back: 0.44, volume: 0.96, bangs: "side", tails: "short", crown: 0.8, len: 0.94, lock: 0.6 },
  "twintails-long": { category: "twintails", back: 0.48, volume: 1, bangs: "side", tails: "long", crown: 0.85, len: 0.94, lock: 0.8 },
  "twintails-curled": { category: "twintails", back: 0.48, volume: 1.04, bangs: "side", tails: "curled", crown: 0.9, len: 0.94, lock: 0.6 },
  curly: { category: "curly", back: 0.92, volume: 1.16, bangs: "wispy", curls: true, crown: 1.7, len: 1.38, lock: 0.7, flare: 1.42, tips: 5 },
  ringlets: { category: "curly", back: 1.25, volume: 1.2, bangs: "curtain", curls: true, ringlets: true, crown: 1.05, len: 1.1, lock: 0 },
  afro: { category: "curly", back: 0.7, volume: 1.45, bangs: "wispy", afro: true, crown: 3.4, len: 1, lock: 0 },
  braids: { category: "fantasy", back: 0.5, volume: 0.98, bangs: "side", braids: true, crown: 0.8, len: 1, lock: 0.3 },
  ornamental: { category: "fantasy", back: 0.62, volume: 1.05, bangs: "hime", ornament: true, crown: 1, len: 2.4, lock: 1.5, flare: 1.5, buns: true, blunt: true },
  asymmetrical: { category: "special", back: 1.0, volume: 1, bangs: "side", asymmetric: true, crown: 1.05, len: 2.3, lock: 1.9, flare: 1.5, tips: 4 },
  ahoge: { category: "special", back: 0.54, volume: 1, bangs: "side", ahoge: true, crown: 1.05, len: 1.2, lock: 0.8, flip: 0.6, tips: 5 },
  undercut: { category: "special", back: 0.42, volume: 0.88, bangs: "side", undercut: true, crown: 1.5, len: 0.86, lock: 0 },
  bun: { category: "medium", back: 0.58, volume: 1, bangs: "side", bun: true, crown: 0.7, len: 0.98, lock: 0.7 },
  none: { category: "none", back: 0, volume: 0, bangs: "none", none: true },
};

export { HAIR_STYLE_ALIASES };

// Every value read while drawing hair, including the face values used to place
// brows, beards and pointed ears. The rig memoises on this list.
// Rig parts are cropped at this size (see trimPart).
const PART_LIMIT = 256;

// Schema defaults for the hair and its highlight.
const STOCK_COLOR = "#6b4a37";
const STOCK_HIGHLIGHT = "#a37754";

export const HAIR_VALUE_KEYS = [
  "hairstyle", "hairLength", "hairVolume", "hairThickness", "hairColor", "hairHighlight",
  "hairGradient", "hairTipColor", "hairTexture", "hairShine", "bangs", "bangsCoverEyes",
  "sideHair", "sideLockLength", "backHair", "ahoge", "hairAccessory", "hairAccessoryColor",
  "facialHair", "accentColor", "headwear", "skinTone", "expression", "asymmetry",
  "faceShape", "jawWidth", "chinLength", "cheeks", "eyeStyle", "eyeSize", "eyeSpacing",
  "eyebrowShape", "eyebrowThickness", "eyebrowPosition", "earShape", "earSize", "noseStyle",
  "noseLength", "mouthPosition", "artStyle", "outline", "outlineStyle", "outlineThickness",
  "detailLevel", "lightDirection", "shadowDirection", "view", "facing",
];

export function resolvedHairStyle(values = {}) {
  const requested = values.hairstyle || "short-layered";
  const id = HAIR_STYLE_ALIASES[requested] || requested;
  return { id, definition: HAIR_STYLE_DEFINITIONS[id] || HAIR_STYLE_DEFINITIONS["short-layered"] };
}

const CAPPING_HATS = new Set(["hat", "helmet", "hood", "beret", "cap", "sunhat", "veil"]);

// How far hair stands off the skull, in pixels. Hats use it to clear the hair.
export function hairOutset(layout, values) {
  const { definition } = resolvedHairStyle(values);
  if (definition.none) return 0;
  const volume = Number(values.hairVolume ?? 52) / 100;
  const outset = layout.headW * (0.035 + volume * 0.13) * (definition.crown ?? 1);
  const limit = CAPPING_HATS.has(values.headwear) ? layout.headW * 0.1 : layout.headW * 0.42;
  return Math.max(definition.buzz ? 0.5 : 1, Math.min(limit, outset));
}

// Head-relative space: u is -1..1 across the skull, t is 0..1 from skull to chin.
function createContext(layout, values, palette, rng) {
  const frame = headFrame(layout);
  const metrics = faceMetrics(layout, values);
  const { id, definition } = resolvedHairStyle(values);
  const outset = hairOutset(layout, values);
  const base = palette.tones(values.hairColor);
  // An untouched highlight follows the hair colour; brown shine on pink hair
  // reads as a mistake, not as a choice.
  const stock = String(values.hairHighlight).toLowerCase() === STOCK_HIGHLIGHT && String(values.hairColor).toLowerCase() !== STOCK_COLOR;
  const shine = stock ? base.map((_, slot) => base[Math.min(RAMP.specular, slot + 1)]) : palette.tones(values.hairHighlight);
  const texture = values.hairTexture || "straight";
  const { cx, top, rows, half } = frame;
  const covered = CAPPING_HATS.has(values.headwear);
  const radiusX = half + outset;
  const domeY = top + rows * 0.46;
  const radiusY = rows * 0.46 + outset * (definition.afro ? 0.9 : 1.05);
  return {
    layout, values, palette, rng, frame, metrics, id, definition, outset, base, shine, texture, cx, top, rows, half,
    covered, radiusX, domeY, radiusY,
    rendering: metrics.rendering,
    side: metrics.side,
    back: values.view === "back",
    d: metrics.facingSign,
    tip: values.hairGradient ? palette.tones(values.hairTipColor) : null,
    length: Number(values.hairLength ?? 42) / 100,
    thick: Number(values.hairThickness ?? 50) / 100,
    shineAmount: Number(values.hairShine ?? 58) / 100,
    // Long hair is measured against the body, so it reaches the same landmark on
    // a chibi and on a tall figure instead of a fixed number of head heights.
    drop: clamp((layout.groundY - layout.chinY) / rows / 3.2, 0.42, 1.7),
    // Longest hair, in head heights, that still fits one rig part. Capping the
    // length keeps tapered tips where cropping would leave a flat cut.
    ceiling: top - layout.headTop + 1,
    longest: PART_LIMIT / rows - 0.45 - outset / rows,
    detail: rows >= 18 && metrics.rendering.detailLevel > 0.32,
    // More detail packs finer strands; less detail leaves broad cel-shaded masses.
    fineness: clamp(1.5 - metrics.rendering.detailLevel * 0.66, 0.72, 1.4),
    yAt: (t) => top + t * rows,
    xAt: (u) => cx + u * half,
  };
}

const domeTop = (ctx, x) => {
  const n = (x + 0.5 - ctx.cx) / ctx.radiusX;
  return Math.abs(n) >= 1 ? ctx.domeY : ctx.domeY - ctx.radiusY * Math.sqrt(1 - n * n) ** 0.92;
};

// A tone from the ramp, or from the tip ramp past the gradient line. The line
// is dithered so the two colours interlock instead of ending in a hard band.
function ink(ctx, slot, x, y, tip = 0) {
  if (ctx.tip && tip > 0) {
    const edge = ((x * 2 + y * 3) % 5) / 5;
    if (tip > 0.5 + (edge - 0.4) * 0.34) return ctx.tip[slot];
  }
  return ctx.base[slot];
}

// Repeating strand pattern used on every long surface.
function strandSlot(ctx, slot, across, along, scale = 1) {
  if (!ctx.detail) return slot;
  const { texture } = ctx;
  const grain = Math.max(1, ctx.rows / 30);
  if (texture === "coily" || texture === "curly" || ctx.definition.afro || ctx.definition.curls) {
    across /= grain;
    along /= grain;
  }
  if (texture === "coily" || ctx.definition.afro) {
    const n = (Math.floor(across * 1.1) * 7 + Math.floor(along * 1.1) * 13) % 9;
    return n < 2 ? Math.max(RAMP.deep, slot - 1) : n === 4 ? Math.min(RAMP.light, slot + 1) : slot;
  }
  if (texture === "curly" || ctx.definition.curls) {
    const n = Math.sin(across * 0.95 + Math.sin(along * 0.62) * 1.7) + Math.sin(along * 0.85 + across * 0.35);
    return n > 1.35 ? Math.min(RAMP.highlight, slot + 1) : n < -1.35 ? Math.max(RAMP.deep, slot - 1) : slot;
  }
  const wave = texture === "wavy" || ctx.definition.wavy ? Math.sin(along * 0.42) * 1.5 : 0;
  const period = (texture === "layered" ? 4 : 5.5) * scale * ctx.fineness * (0.75 + ctx.thick * 0.5) * Math.max(1, ctx.rows / 26);
  const phase = (((across + wave) % period) + period) % period;
  return phase < Math.max(1, ctx.rows / 34) ? Math.max(RAMP.deep, slot - 1) : slot;
}

// Distance from the face centre to the outer corner of the eyes, in pixels.
const eyeEdge = (ctx) => ctx.metrics.eyeSpacingInner + ctx.metrics.eyeW;

// Tufts: [from, to, tip position, root height, tip height, sharpness].
function fringeTufts(ctx) {
  const { definition, values, rng, length, thick } = ctx;
  const type = values.bangs && values.bangs !== "auto" ? values.bangs : definition.bangs;
  const reach = (length - 0.42) * 0.12;
  const jitter = (amount) => rng.float(-amount, amount);
  const limit = 1 + ctx.outset / ctx.half;
  const tufts = [];
  const add = (from, to, tip, root, end, power = 0.8) =>
    tufts.push({ from, to, tip: clamp(tip + jitter(0.04), from, to), root, end: end + reach + jitter(0.018), power: power * (1.25 - thick * 0.5) });
  if (type === "none") return { type, tufts };
  if (type === "straight" || type === "hime") {
    const count = type === "hime" ? 5 : 6;
    for (let i = 0; i < count; i++) {
      const from = lerp(-0.86, 0.86, i / count);
      const to = lerp(-0.86, 0.86, (i + 1) / count);
      add(from, to, (from + to) / 2, type === "hime" ? 0.43 : 0.36, type === "hime" ? 0.45 : 0.46, 0.5);
    }
    if (type === "hime" && !ctx.side) {
      const edge = Math.max(0.7, (eyeEdge(ctx) + 1) / ctx.half);
      tufts.push({ from: -limit, to: -edge, tip: -0.92, root: 0.86, end: 0.9 + reach, power: 0.2, block: true });
      tufts.push({ from: edge, to: limit, tip: 0.92, root: 0.86, end: 0.9 + reach, power: 0.2, block: true });
    }
  } else if (type === "side") {
    const part = -0.42;
    add(-0.92, part, -0.8, 0.2, 0.52, 1);
    add(part, 0.02, -0.1, 0.12, 0.36, 1.1);
    add(-0.06, 0.4, 0.32, 0.26, 0.47, 0.95);
    add(0.34, 0.74, 0.7, 0.32, 0.54, 0.95);
    add(0.66, 0.98, 0.94, 0.4, 0.62, 0.9);
  } else if (type === "middle") {
    for (const s of [-1, 1]) {
      const span = (a, b, tip, root, end, power) => (s > 0 ? add(a, b, tip, root, end, power) : add(-b, -a, -tip, root, end, power));
      span(0, 0.42, 0.36, 0.08, 0.34, 1.25);
      span(0.36, 0.72, 0.68, 0.24, 0.5, 1);
      span(0.66, 0.98, 0.92, 0.38, 0.64, 0.9);
    }
  } else if (type === "curtain") {
    for (const s of [-1, 1]) {
      const span = (a, b, tip, root, end, power) => (s > 0 ? add(a, b, tip, root, end, power) : add(-b, -a, -tip, root, end, power));
      span(0, 0.56, 0.54, 0.06, 0.4, 0.62);
      span(0.44, 0.98, 0.86, 0.32, 0.76, 0.6);
    }
  } else if (type === "messy") {
    const cuts = [-0.96, -0.62, -0.3, 0.04, 0.34, 0.66, 0.98];
    for (let i = 0; i < cuts.length - 1; i++) {
      const long = i % 2 === 0;
      add(cuts[i] - 0.03, cuts[i + 1] + 0.03, lerp(cuts[i], cuts[i + 1], rng.float(0.15, 0.85)), 0.26, (long ? 0.55 : 0.42) + jitter(0.05), 1.15);
    }
  } else {
    // Wispy: narrow separated strands with forehead between them.
    for (const u of [-0.84, -0.5, -0.16, 0.2, 0.54, 0.86]) {
      const width = 0.13 + thick * 0.06;
      add(u - width, u + width, u + 0.05, 0.16, 0.47 + (Math.abs(u) > 0.7 ? 0.1 : 0), 1.35);
    }
  }
  // One heavy side falls across the brow.
  if (definition.asymmetric) for (const tuft of tufts) if (tuft.tip > 0.2) tuft.end += 0.13;
  if (values.bangsCoverEyes)
    for (const tuft of tufts) if (!tuft.block) tuft.end = Math.max(tuft.end + 0.12, 0.7 - Math.abs(tuft.tip) * 0.04);
  return { type, tufts };
}

function fringeBottom(tufts, u, hairline) {
  let bottom = hairline;
  let owner = -1;
  tufts.forEach((tuft, index) => {
    if (u < tuft.from || u > tuft.to) return;
    const reach = u < tuft.tip ? (u - tuft.from) / Math.max(0.01, tuft.tip - tuft.from) : (tuft.to - u) / Math.max(0.01, tuft.to - tuft.tip);
    const value = lerp(tuft.root, tuft.end, Math.pow(clamp(reach, 0, 1), tuft.power));
    if (value > bottom) {
      bottom = value;
      owner = index;
    }
  });
  return { bottom, owner };
}

// Outward spikes along the crown, in multiples of the outset.
function crownSpikes(ctx) {
  const { definition, texture, rng, covered } = ctx;
  if (covered) return () => 0;
  const strength = definition.spike ? 1 : texture === "spiky" ? 0.72 : definition.shaggy ? 0.46 : definition.choppy ? 0.34 : texture === "layered" ? 0.22 : 0;
  const curls = definition.curls || definition.afro || texture === "curly" || texture === "coily";
  if (curls) {
    const count = definition.afro ? 13 : texture === "coily" ? 11 : 7;
    const phase = rng.float(0, 1);
    return (angle) => Math.abs(Math.sin((angle * count) / 2 + phase)) * ctx.rows * (definition.afro ? 0.055 : 0.07);
  }
  if (!strength) return () => 0;
  const count = definition.spike || texture === "spiky" ? 6 : 9;
  const heights = Array.from({ length: count + 1 }, () => rng.float(0.72, 1.15));
  return (angle) => {
    const n = clamp(angle / Math.PI, 0, 0.9999) * count;
    const index = Math.floor(n);
    const f = n - index;
    // Each spike leans away from the parting.
    const peak = index < count / 2 ? 0.3 : 0.7;
    const rise = f < peak ? f / peak : (1 - f) / (1 - peak);
    return rise ** 1.25 * heights[index] * strength * ctx.rows * 0.3;
  };
}

function crownRadius(ctx, spikes, x, y) {
  const nx = (x + 0.5 - ctx.cx) / ctx.radiusX;
  const ny = (y + 0.5 - ctx.domeY) / ctx.radiusY;
  const distance = Math.hypot(nx, ny);
  const angle = Math.atan2(-ny, nx);
  const extra = angle > -0.25 ? spikes(clamp(angle, 0, Math.PI)) / ctx.radiusY : 0;
  return distance - extra;
}

const crownTone = (ctx, x, y) =>
  tone(ctx.rendering, clamp(((x + 0.5 - ctx.cx) / ctx.radiusX) * 0.8, -0.96, 0.96), clamp((y - ctx.domeY) / ctx.radiusY, -1, 0.4) * 0.6, x, y);

function paintShine(ctx, grid, limit) {
  const { shineAmount, rendering, values, cx, radiusX, rows, shine, top, outset } = ctx;
  if (shineAmount < 0.08 || rendering.lightNone || values.hairstyle === "none") return;
  if (rows < 18 && rendering.detailLevel < 0.2) return;
  // The classic halo: a broken arc that follows the skull below the crown.
  const width = Math.max(1, rows * (0.02 + shineAmount * 0.09));
  const lean = rendering.lightFromLeft ? -0.16 : 0.16;
  const reach = 0.42 + shineAmount * 0.36;
  for (let x = Math.floor(cx - radiusX); x < cx + radiusX; x++) {
    const n = (x + 0.5 - cx) / radiusX;
    if (Math.abs(n - lean) > reach) continue;
    const zig = ctx.detail ? (Math.floor(x / Math.max(2, Math.round(rows / 13))) % 2 ? 0 : Math.max(1, rows * 0.035)) : 0;
    const y0 = top - outset * 0.35 + rows * (0.13 + n * n * 0.2) + zig;
    const falloff = 1 - Math.abs(n - lean) / reach;
    const height = Math.max(1, Math.round(width * (0.5 + falloff * 0.7)));
    for (let i = 0; i < height; i++) {
      const y = Math.round(y0) + i;
      if (y >= limit(x)) continue;
      const strong = shineAmount > 0.72 && i === 0 && falloff > 0.45;
      onto(grid, x, y, shine[strong ? RAMP.highlight : shineAmount > 0.32 ? RAMP.light : RAMP.base]);
    }
  }
}

// One tapering strand along a path. `width` is a half-width in pixels.
function strand(ctx, grid, { path, width, from = 0, slotAt = null, tipAt = null, braid = 0, drill = 0 }) {
  let total = 0;
  let last = path(0);
  for (let i = 1; i <= 24; i++) {
    const next = path(i / 24);
    total += Math.hypot(next[0] - last[0], next[1] - last[1]);
    last = next;
  }
  const steps = Math.max(8, Math.ceil(total * 2.4));
  for (let i = 0; i <= steps; i++) {
    const s = i / steps;
    if (s < from) continue;
    const [x, y] = path(s);
    const [ax, ay] = path(Math.min(1, s + 0.02));
    const [bx, by] = path(Math.max(0, s - 0.02));
    const size = Math.hypot(ax - bx, ay - by) || 1;
    const px = (ay - by) / size;
    const py = -(ax - bx) / size;
    let w = width(s);
    const along = s * total;
    if (braid) w *= 0.72 + 0.34 * Math.abs(Math.sin((along / braid) * Math.PI));
    if (drill) w *= 0.84 + 0.2 * Math.abs(Math.sin((along / drill) * Math.PI));
    if (w <= 0.2) continue;
    // Always sample k = w exactly, or a changing width makes the far edge jitter.
    const samples = Math.max(1, Math.ceil((w * 2) / 0.45));
    for (let j = 0; j <= samples; j++) {
      const n = (j / samples) * 2 - 1;
      const k = n * w;
      const gx = Math.floor(x + px * k);
      const gy = Math.floor(y + py * k);
      let slot = slotAt ? slotAt(n, s) : tone(ctx.rendering, n * (px >= 0 ? 1 : -1), 0, gx, gy);
      if (braid) {
        const phase = (along / braid + Math.abs(n) * 0.5) % 1;
        slot = phase < 0.24 ? RAMP.deep : phase > 0.66 && n * ctx.rendering.lx > -0.2 ? RAMP.light : slot;
      } else if (drill) {
        const phase = (((along + n * w * 0.9) / drill) % 1 + 1) % 1;
        slot = phase < 0.22 ? RAMP.deep : phase < 0.45 ? RAMP.shadow : phase > 0.72 && phase < 0.9 ? RAMP.light : slot;
      } else slot = strandSlot(ctx, slot, n * w * 1.2 + 40, along, 0.9);
      grid.set(gx, gy, ink(ctx, slot, gx, gy, tipAt ? tipAt(s) : s));
    }
  }
}

const bezier = (a, b, c, e) => (s) => {
  const r = 1 - s;
  return [0, 1].map((i) => r ** 3 * a[i] + 3 * r * r * s * b[i] + 3 * r * s * s * c[i] + s ** 3 * e[i]);
};

const isWavy = (ctx) => ctx.definition.wavy || ctx.texture === "wavy";
const isCurly = (ctx) => ctx.definition.curls || ctx.texture === "curly" || ctx.texture === "coily";

function edgeWave(ctx, row) {
  const scale = Math.max(1, ctx.rows / 25);
  if (isCurly(ctx)) return Math.abs(Math.sin((row / scale) * 0.62)) * 2.1 * scale - 0.5;
  if (isWavy(ctx)) return Math.sin((row / scale) * 0.52) * 1.35 * scale;
  if (ctx.texture === "layered") return -(((row / scale) % 7) / 7) * 1.5 * scale + 0.8;
  if (ctx.definition.shaggy) return (((row / scale) % 7) / 7) * 3.2 * scale - 0.8;
  if (ctx.texture === "spiky") return (((row / scale) % 6) / 6) * 1.8 * scale;
  return 0;
}

function backLength(ctx) {
  const { definition, length } = ctx;
  if (definition.len > 1.4) return Math.min(ctx.longest - 0.12, 1 + (definition.len - 1) * (0.42 + length * 1.38) * ctx.drop);
  return definition.len + (length - 0.42) * (definition.buzz || definition.undercut ? 0.12 : 0.62);
}

// The mass behind the head and shoulders. Short styles taper into the nape;
// long ones flare past the arms so their length reads from the front.
function drawBack(ctx, grid) {
  const { definition, values, cx, top, rows, half, radiusX, rng, layout, side, back, d } = ctx;
  const spikes = crownSpikes(ctx);
  const full = values.backHair !== false;
  const len = full ? backLength(ctx) : Math.min(0.82, definition.len);
  const long = len > 1.18;
  const nape = Math.max(2, layout.neckW * 0.62);
  const shoulder = (layout.shoulderW / 2 + layout.arm.thickness * 0.5) / half;
  const flare = Math.max(definition.flare || 1.16, long && (definition.flare || 0) > 1.3 ? shoulder * 1.08 : 0) * (0.86 + ctx.thick * 0.28);
  const y0 = Math.floor(ctx.domeY - ctx.radiusY - rows * 0.5);
  const y1 = Math.ceil(top + rows * (len + 0.22));
  const count = Math.max(3, Math.round((definition.tips || (long ? 6 : 4)) * (ctx.rows < 15 ? 0.7 : 1)));
  const tips = Array.from({ length: count }, () => [rng.float(0.25, 0.75), rng.float(-1, 1)]);
  const jag = definition.blunt ? 0.035 : definition.shaggy || definition.spikes || ctx.texture === "spiky" ? 0.24 : long ? 0.15 : 0.1;
  const halfAt = (t, row) => {
    if (t <= 0.6) return radiusX;
    if (definition.afro) return radiusX * Math.sqrt(Math.max(0, 1 - ((t - 0.46) / (0.5 + ctx.outset / rows)) ** 2));
    if (definition.bob || (definition.blunt && !long)) return radiusX + half * 0.12 * bump(t, 1.02, 0.24) + edgeWave(ctx, row);
    if (!long) return lerp(radiusX, nape, smooth((t - 0.62) / Math.max(0.2, len - 0.62)));
    const wide = lerp(radiusX, half * flare, smooth((t - 0.75) / 0.75));
    const end = clamp((t - (len - 0.55)) / 0.55, 0, 1);
    const close = definition.blunt ? 1 - end * 0.04 : definition.flip ? 1 + end * 0.16 * definition.flip - 0.02 : 1 - end * end * 0.32;
    return wide * close + edgeWave(ctx, row);
  };
  for (let y = y0; y <= y1; y++) {
    const t = (y + 0.5 - top) / rows;
    for (let x = Math.floor(cx - half * 3); x <= cx + half * 3; x++) {
      const dx = x + 0.5 - cx;
      const u = dx / half;
      const inCrown = t < (definition.undercut ? 0.3 : 0.6) && crownRadius(ctx, spikes, x, y) <= 1;
      let inside = inCrown && (t < 0.46 || full);
      let across = dx / radiusX;
      if (t >= 0.46 && !inCrown) {
        const h = halfAt(t, y - top);
        const drift = definition.sweep ? definition.sweep * half * smooth((t - 1.1) / Math.max(0.6, len - 1.1)) * (side ? -d : 1) : 0;
        let centre = drift;
        if (side) centre = -d * half * (long ? 0.54 : 0.3) * smooth((t - 0.66) / 0.6);
        const reach = side ? h * (1 - (long ? 0.36 : 0.2) * smooth((t - 0.66) / 0.5)) : h;
        across = (dx - centre) / Math.max(1, reach);
        if (Math.abs(across) <= 1) {
          let limit = len;
          if (definition.asymmetric && !side) limit = u * (back ? -1 : 1) > 0.05 ? len : Math.min(len, 1.02);
          const n = clamp((across + 1) / 2, 0, 0.9999) * count;
          const index = Math.floor(n);
          const f = n - index;
          const [peak, jitter] = tips[index];
          const rise = f < peak ? f / peak : (1 - f) / (1 - peak);
          limit += (rise ** 1.1 - 0.5) * jag * 2 + jitter * jag * 0.3;
          inside = t <= limit;
        }
      }
      if (definition.undercut && !inCrown) inside = false;
      if (!inside) continue;
      let slot = t < 0.5 ? crownTone(ctx, x, y) : tone(ctx.rendering, across * 0.78, 0.05, x, y);
      // Hair behind the neck sits in the shadow of the head.
      if (!back && !side && t > 0.55 && Math.abs(u) < 0.98 && t < 1.35 && !ctx.rendering.lightNone) slot = RAMP.deep;
      else if (t > 0.4) slot = strandSlot(ctx, slot, dx + 80, y - top);
      const tip = definition.afro ? clamp((crownRadius(ctx, () => 0, x, y) - 0.55) / 0.45, 0, 1) : clamp((t - 0.3) / Math.max(0.3, len - 0.3), 0, 1);
      grid.set(x, y, ink(ctx, slot, x, y, tip));
    }
  }
  if (back && definition.buzz) {
    for (let y = y0; y <= y1; y++) for (let x = Math.floor(cx - half * 1.3); x <= cx + half * 1.3; x++) if ((x + y) % 2) onto(grid, x, y, ctx.base[RAMP.shadow]);
  } else if (back) {
    // The crown whorl and a centre fall give the plain back view structure.
    const whorl = Math.round(top + rows * 0.12);
    for (let i = -3; i <= 3; i++) {
      const end = [cx + i * half * 0.34, top + rows * (0.72 + Math.abs(i % 2) * 0.12)];
      for (let s = 0.12; s < 1; s += 1 / rows) onto(grid, Math.round(lerp(cx, end[0], Math.sin(s * 1.45))), Math.round(lerp(whorl, end[1], s)), ink(ctx, RAMP.shadow, 0, 0));
    }
    if (definition.undercut) shaveSides(ctx, grid);
    paintShine(ctx, grid, () => Infinity);
  }
  if (long && ctx.shineAmount > 0.3 && !ctx.rendering.lightNone && ctx.detail) {
    const y = Math.round(top + rows * lerp(1.2, len, 0.35));
    for (let x = Math.floor(cx - half * 2.4); x < cx + half * 2.4; x++)
      if (Math.abs(x + 0.5 - cx) > half && (x % 3 !== 0)) onto(grid, x, y + (x % 2), ctx.shine[RAMP.light]);
  }
}

function shaveSides(ctx, grid) {
  const { cx, top, rows, half, base, palette, values, side, back, d } = ctx;
  const skin = palette.tones(values.skinTone);
  for (let y = Math.round(top + rows * 0.24); y < top + rows * (side || back ? 0.86 : 0.62); y++)
    for (let x = Math.floor(cx - half - 1); x <= cx + half; x++) {
      const u = (x + 0.5 - cx) / half;
      const inside = side ? u * d < 0.3 && u * d > -1 : back ? Math.abs(u) < 0.98 : Math.abs(u) > 0.8 && Math.abs(u) < 1.02;
      if (!inside) continue;
      const t = (y - top) / rows;
      if ((side || back) && t > 0.62 && Math.abs(u) > 1.02 - (t - 0.62) * 1.3) continue;
      // Clipped hair: scalp shows between the strands.
      grid.set(x, y, (x + y) % 2 ? base[RAMP.shadow] : skin[RAMP.shadow]);
    }
}

function drawFront(ctx, grid) {
  const { definition, values, cx, top, rows, half, side, d, outset } = ctx;
  const spikes = crownSpikes(ctx);
  const { type, tufts } = fringeTufts(ctx);
  const limit = 1 + outset / half;
  const hairline = definition.buzz ? 0.24 : definition.afro ? 0.24 : type === "none" ? 0.17 : 0.14;
  const ear = side && ["pointed", "long", "elf"].includes(values.earShape) ? earPolygon(ctx.metrics, values, 1) : null;
  const bottoms = new Map();
  for (let x = Math.floor(cx - half * 2.4); x <= cx + half * 2.4; x++) {
    const u = (x + 0.5 - cx) / half;
    // Without a fringe the hairline arches over the brow and meets the temples.
    const arch = tufts.length ? hairline : hairline - 0.02 + 0.3 * Math.min(1, Math.abs(u)) ** 3;
    let { bottom, owner } = fringeBottom(tufts, u, arch);
    if (side) {
      // In profile the fringe hangs at the front and the mass sits behind the ear.
      const f = u * d;
      const across = lerp(-0.9, 1, clamp((f - 0.06) / 0.94, 0, 1));
      const found = fringeBottom(tufts, across, tufts.length ? hairline : hairline + 0.24 * clamp((0.42 - f) / 0.36, 0, 1) ** 2);
      bottom = f > 0.06 ? found.bottom : definition.buzz ? 0.62 : 0.5;
      owner = f > 0.06 ? found.owner : 99;
      if (f <= 0.06 && !definition.undercut && !definition.buzz) {
        const behind = f < -0.2;
        const nape = Math.min(1.06, Math.max(0.78, backLength(ctx)));
        bottom = behind ? nape - Math.max(0, -f - 0.55) * 0.5 : values.sideHair ? 0.56 + (Number(values.sideLockLength) / 100) * 0.55 * Math.max(0.4, definition.lock) : 0.48;
        if (values.backHair === false && behind) bottom = 0.6;
      }
      if (f <= 0.06 && definition.buzz) bottom = f < -0.2 ? 0.82 - Math.max(0, -f - 0.6) * 0.6 : 0.5;
    } else if (Math.abs(u) > 0.84) {
      const temple = definition.undercut ? 0.26 : definition.buzz ? 0.46 : definition.afro ? 0.74 + (Math.abs(u) - 0.84) * 0.5 : values.sideHair === false ? 0.42 : 0.56;
      bottom = Math.max(bottom, temple - (Math.abs(u) - 0.84) * 0.2);
    }
    // On tiny heads every eye pixel counts, so the fringe stops above the eyes.
    if (rows < 18 && !values.bangsCoverEyes && ctx.metrics.eyeBoxes.some((box) => x >= box.x && x < box.x + box.w))
      bottom = Math.min(bottom, (ctx.metrics.eyeTop - top) / rows);
    bottoms.set(x, { bottom, owner });
  }
  for (let y = Math.floor(ctx.domeY - ctx.radiusY - rows * 0.55); y < top + rows * 1.2; y++)
    for (let x = Math.floor(cx - half * 2.4); x <= cx + half * 2.4; x++) {
      const { bottom, owner } = bottoms.get(x);
      const t = (y + 0.5 - top) / rows;
      if (t > bottom) continue;
      const u = (x + 0.5 - cx) / half;
      if (definition.undercut && t > 0.27 && Math.abs(u) > 0.94 && !side) continue;
      if (t < 0.5 || definition.afro ? crownRadius(ctx, spikes, x, y) > 1 : Math.abs(u) > limit + (definition.afro ? -Math.max(0, t - 0.5) * 0.5 : 0)) continue;
      if (side && t > 0.62 && u * d < 0 && Math.abs(u) > limit - Math.max(0, t - 0.62) * (definition.bob || definition.len > 1.18 ? 0.1 : 0.9)) continue;
      if (ear && u * d < 0 && t > 0.44 && t < 0.8 && nearPolygon(ear.points, x, y)) continue;
      let slot = crownTone(ctx, x, y);
      if (definition.buzz) slot = (x + y) % 2 ? RAMP.shadow : RAMP.base;
      else if (definition.afro || isCurly(ctx) || (side && u * d < -0.1 && t > 0.3)) slot = strandSlot(ctx, slot, x - cx + 60, y - top);
      // The last pixels of a tuft catch less light, which separates the tips.
      if (owner >= 0 && ctx.detail && bottom - t < 1.6 / rows && bottom > hairline + 0.05) slot = Math.max(RAMP.deep, slot - 1);
      grid.set(x, y, ink(ctx, slot, x, y, clamp((t - 0.08) / 0.5, 0, 1)));
    }
  if (definition.undercut) shaveSides(ctx, grid);
  // Seams run from each notch back toward the parting.
  if (!definition.buzz && !definition.afro) {
    const part = type === "side" ? -0.42 : type === "messy" ? 0.1 : 0;
    const seams = type === "none" ? [-0.6, -0.25, 0.12, 0.5] : tufts.filter((tuft) => !tuft.block).map((tuft) => tuft.from).filter((u) => Math.abs(u) < 0.9);
    for (const u of seams) {
      const at = side ? d * lerp(0.06, 1, (u + 0.9) / 1.9) : u;
      const x0 = ctx.xAt(at);
      const column = bottoms.get(Math.floor(x0));
      if (!column) continue;
      const y0 = Math.min(ctx.yAt(column.bottom), ctx.yAt(0.42));
      const height = rows * (type === "none" ? 0.3 : 0.24) * (ctx.detail ? 1 : 0.7);
      const x1 = lerp(x0, side ? cx - d * half * 0.2 : ctx.xAt(part), 0.45);
      for (let s = 0; s <= 1; s += 0.5 / Math.max(2, height))
        onto(grid, Math.floor(lerp(x0, x1, s * s)), Math.round(y0 - s * height), ink(ctx, ctx.detail && s < 0.5 ? RAMP.deep : RAMP.shadow, 1, 1, clamp((column.bottom - s * 0.24 - 0.08) / 0.5, 0, 1)));
    }
  }
  if (definition.swept && !ctx.covered) {
    // A lifted front wave rolls over the parting.
    const s = side ? d : 1;
    strand(ctx, grid, {
      path: bezier([cx - s * half * 0.62, ctx.yAt(0.16)], [cx - s * half * 0.3, ctx.yAt(-0.2)], [cx + s * half * 0.9, ctx.yAt(-0.2)], [cx + s * half * 1.5, ctx.yAt(0.62 + ctx.length * 0.3)]),
      width: (t) => rows * (0.12 + ctx.thick * 0.08) * (0.7 + Math.sin(t * Math.PI) * 0.5) * (t > 0.7 ? (1 - t) / 0.3 : 1),
      tipAt: (t) => t * 0.8,
    });
  }
  if (definition.undercut && !ctx.covered) {
    const s = side ? d : 1;
    strand(ctx, grid, {
      path: bezier([cx - s * half * 0.72, ctx.yAt(0.16)], [cx - s * half * 0.4, ctx.yAt(-0.3)], [cx + s * half * 0.7, ctx.yAt(-0.24)], [cx + s * half * 1.06, ctx.yAt(0.5 + ctx.length * 0.3)]),
      width: (t) => rows * (0.13 + ctx.thick * 0.06) * (t > 0.62 ? (1 - t) / 0.38 : 1),
      tipAt: (t) => t,
    });
  }
  paintShine(ctx, grid, (x) => (bottoms.has(x) ? ctx.yAt(bottoms.get(x).bottom) : -Infinity));
  if (!definition.buzz && !definition.afro) drawLocks(ctx, grid);
}

function nearPolygon(points, x, y) {
  const xs = points.map((point) => point[0]);
  const ys = points.map((point) => point[1]);
  const n = (x + 0.5 - points[0][0]) / (points[1][0] - points[0][0] || 1);
  if (n < -0.1 || n > 1.05) return false;
  const upper = lerp(points[0][1], points[1][1], clamp(n, 0, 1));
  const lower = lerp(points[3][1], points[1][1], clamp(n, 0, 1));
  return x >= Math.min(...xs) - 1 && x <= Math.max(...xs) && y >= Math.min(upper, Math.min(...ys)) - 0.5 && y <= lower + 0.5;
}

// Face-framing locks. Long styles let them fall over the shoulders.
function drawLocks(ctx, grid) {
  const { definition, values, half, rows, radiusX, cx, thick, rng, side, d } = ctx;
  const setting = Number(values.sideLockLength ?? 48) / 100;
  if (!values.sideHair || !definition.lock) return;
  const stretch = definition.len > 1.4 ? 0.45 + ctx.length * 1.3 : 0.8 + ctx.length * 0.48;
  for (const s of side ? [d] : [-1, 1]) {
    const factor = definition.asymmetric && s < 0 ? 0.35 : definition.lock;
    const free = 0.56 + (0.12 + setting * 0.9) * factor * stretch;
    const end = free > 1 ? 1 + (free - 1) * ctx.drop : free;
    const heavy = definition.panel || (definition.shaggy ? 1.15 : definition.asymmetric && s > 0 ? 1.7 : 1);
    // Locks may thicken outward only as far as they leave the eyes readable.
    const roomy = side ? Infinity : Math.max(0.9, (radiusX - eyeEdge(ctx) - (rows < 16 ? 0.6 : 0)) / 1.8);
    const least = rows < 12 ? 0.6 : 0.9;
    const width = Math.min(rows < 12 ? Math.min(roomy, 0.8) : roomy, Math.max(least, half * (0.1 + thick * 0.13) * heavy));
    const outer = side ? half * -0.06 : radiusX - width * 0.9;
    const y0 = ctx.yAt(0.4);
    const y1 = ctx.yAt(end);
    const drape = Math.max(0, end - 1.05) * half * 0.42 * (definition.blunt ? 0.35 : 1);
    const sway = rng.float(0.4, 1) * half * 0.07;
    const flip = (definition.flip || 0) * half * 0.22;
    strand(ctx, grid, {
      path: (t) => {
        const y = lerp(y0, y1, t);
        const wave = isWavy(ctx) || isCurly(ctx) ? Math.sin(t * (y1 - y0) * (isCurly(ctx) ? 0.55 : 0.34) * (25 / rows)) * half * 0.09 : 0;
        return [cx + s * (outer - Math.sin(t * Math.PI) * sway + drape * smooth((t - 0.35) / 0.65) + flip * smooth((t - 0.7) / 0.3)) + wave, y];
      },
      width: (t) => width * (definition.blunt || values.bangs === "hime" ? (t > 0.96 ? 0.8 : 1) : t > 0.5 ? Math.sqrt(Math.max(0.02, 1 - (t - 0.5) / 0.5)) : 1),
      tipAt: (t) => 0.2 + t * 0.8,
    });
  }
}

function drawTails(ctx, grid, front) {
  const { definition, half, rows, thick, length, side, back, d, cx } = ctx;
  const accent = ctx.palette.tones(ctx.values.hairAccessory !== "none" ? ctx.values.hairAccessoryColor : ctx.values.accentColor);
  const reach = Math.min((ctx.longest + 0.02) / 2.35, (0.55 + length * 1.08) * lerp(1, ctx.drop, 0.9));
  const wave = (amount, turns, t) => Math.sin(t * Math.PI * turns) * half * amount * (isCurly(ctx) ? 1.6 : isWavy(ctx) ? 1.3 : ctx.texture === "straight" ? 0.7 : 1);
  const tie = (x, y, size) => {
    const w = Math.max(1, Math.round(Math.min(size, half * 0.24)));
    const h = Math.max(1, Math.round(rows * 0.06));
    front.rect(Math.round(x - w), Math.round(y - h / 2), w * 2, h, accent[RAMP.base]);
    front.rect(Math.round(x - w), Math.round(y - h / 2), Math.max(1, w), 1, accent[RAMP.highlight]);
  };
  const spots = [];
  const taper = (w) => (t) => w * (t < 0.12 ? 0.62 + t * 3.2 : t > 0.55 ? Math.sqrt(Math.max(0.02, (1 - t) / 0.45)) : 1);
  if (definition.tail) {
    const w = half * (0.26 + thick * 0.26);
    let from;
    let path;
    let target = grid;
    // A hat presses a high ponytail down, so it leaves from below the brim.
    const height = definition.tail === "high" && ctx.covered ? "side" : definition.tail;
    if (height === "high") {
      const s = side ? -d : 1;
      from = side ? [cx - d * half * 0.86, ctx.yAt(0.02)] : [cx + (back ? 0 : half * 0.32), ctx.yAt(-0.08) - ctx.outset * 0.4];
      const curve = back
        ? bezier(from, [from[0] + half * 0.2, from[1] + rows * 0.2], [from[0] - half * 0.25, from[1] + rows * reach], [from[0] + half * 0.1, from[1] + rows * 1.9 * reach])
        : bezier(from, [from[0] + s * half * 1.25, from[1] - clamp((from[1] - ctx.ceiling - w) / 0.42, rows * 0.15, rows * 0.62)], [from[0] + s * half * 1.75, from[1] + rows * 0.9 * reach], [from[0] + s * half * 1.05, from[1] + rows * 2.15 * reach]);
      path = (t) => { const p = curve(t); return [p[0] + wave(0.1, 3, t) * t, p[1]]; };
    } else if (height === "low") {
      // Gathered at the nape and brought forward over one shoulder.
      from = side ? [cx - d * half * 0.8, ctx.yAt(0.86)] : [cx + (back ? 0 : half * 0.72), ctx.yAt(back ? 0.92 : 1.02)];
      const s = side ? -d * 0.5 : back ? 0 : 0.3;
      const curve = bezier(from, [from[0] + (back ? 0 : side ? s * half : half * 0.5), from[1] + rows * 0.2], [from[0] + s * half * 0.8, from[1] + rows * 0.7 * reach], [from[0] - (back ? 0 : half * 0.12), from[1] + rows * 1.5 * reach]);
      path = (t) => { const p = curve(t); return [p[0] + wave(0.08, 3, t) * t, p[1]]; };
      target = side ? grid : front;
    } else {
      const s = side ? -d : back ? -1 : 1;
      from = [cx + s * half * (side ? 0.4 : 0.98), ctx.yAt(0.42)];
      const curve = bezier(from, [from[0] + s * half * 0.95, from[1] - rows * 0.18], [from[0] + s * half * 0.95, from[1] + rows * 0.8 * reach], [from[0] + s * half * 0.22, from[1] + rows * 1.75 * reach]);
      path = (t) => { const p = curve(t); return [p[0] + wave(0.1, 3, t) * t, p[1]]; };
    }
    strand(ctx, target, { path, width: taper(definition.tail === "low" ? w * 0.8 : w) });
    spots.push([from[0], from[1], w * 0.62]);
  }
  if (definition.tails) {
    const short = definition.tails === "short";
    const curled = definition.tails === "curled";
    const w = half * ((short ? 0.34 : 0.25) + thick * (short ? 0.34 : 0.26));
    for (const s of side ? [-d] : [-1, 1]) {
      const from = [cx + s * half * (side ? 0.5 : 1), ctx.yAt(short ? 0.24 : 0.16)];
      const drop = (short ? 0.95 : curled ? 1.65 : 2.35) * reach;
      const curve = short
        ? bezier(from, [from[0] + s * half * 0.9, from[1] - rows * 0.35], [from[0] + s * half * 1.15, from[1] + rows * 0.3], [from[0] + s * half * 0.7, from[1] + rows * drop])
        : bezier(from, [from[0] + s * half * 0.95, from[1] - rows * 0.3], [from[0] + s * half * (curled ? 0.72 : 1.05), from[1] + rows * drop * 0.45], [from[0] + s * half * (curled ? 0.6 : 0.5), from[1] + rows * drop]);
      strand(ctx, grid, {
        path: (t) => { const p = curve(t); return [p[0] + (curled ? 0 : s * wave(0.1, 3, t) * t), p[1]]; },
        width: curled ? (t) => w * 1.15 * (t < 0.1 ? 0.6 + t * 4 : 1 - t * 0.55) : taper(w),
        drill: curled ? rows * 0.27 : 0,
      });
      spots.push([from[0], from[1], w * 0.6]);
    }
  }
  if (definition.braids) {
    const w = half * (0.17 + thick * 0.15);
    for (const s of side ? [d] : [-1, 1]) {
      const from = [cx + s * half * (side ? -0.22 : 0.98), ctx.yAt(0.62)];
      const end = [from[0] + s * half * (side ? -0.1 : 0.12), from[1] + rows * 1.75 * reach];
      const curve = bezier(from, [from[0] + s * half * 0.3, from[1] + rows * 0.4], [from[0] + s * half * 0.34, end[1] - rows * 0.7], end);
      strand(ctx, front, { path: curve, width: (t) => (t > 0.88 ? w * 0.75 * (1 - (t - 0.88) * 5) : w), braid: rows * 0.17 });
      const at = curve(0.88);
      tie(at[0], at[1], w * 0.6);
      // A crown braid ties both sides together over the parting.
      if (!back) spots.push([from[0], from[1], 0]);
    }
    if (!ctx.covered)
      strand(ctx, front, {
        path: (t) => { const a = Math.PI * (side ? lerp(0.1, 0.9, t) : lerp(0.08, 0.92, t)); return [cx + Math.cos(a) * ctx.radiusX * 0.98, ctx.domeY - Math.sin(a) * (ctx.radiusY * 0.86)]; },
        width: () => Math.max(1, rows * 0.055),
        braid: rows * 0.15,
        tipAt: () => 0,
      });
  }
  if (definition.ringlets) {
    const w = half * (0.19 + thick * 0.13);
    const drops = side ? [[-d * 0.08, 0.5, 1.45], [-d * 0.4, 0.62, 1.7], [-d * 0.86, 0.56, 1.6]] : [[-1.02, 0.42, 1.55], [1.02, 0.42, 1.55], [-1.36, 0.5, 1.95], [1.36, 0.5, 1.95]];
    drops.forEach(([u, start, end], index) => {
      const x = ctx.xAt(u);
      strand(ctx, index < (side ? 1 : 2) ? front : grid, {
        path: (t) => [x + Math.sign(u) * Math.sin(t * Math.PI) * half * 0.12, ctx.yAt(lerp(start, start + (end - start) * (0.5 + length * 1.2) * lerp(1, ctx.drop, 0.6), t))],
        width: (t) => w * (t < 0.15 ? 0.7 + t * 2 : 1.05 - t * 0.5),
        drill: rows * 0.23,
      });
    });
    if (back) for (const u of [-0.55, 0, 0.55]) strand(ctx, grid, { path: (t) => [ctx.xAt(u), ctx.yAt(lerp(0.6, 1 + (0.4 + length) * ctx.drop, t))], width: (t) => w * (1.05 - t * 0.5), drill: rows * 0.23 });
  }
  for (const [x, y, size] of spots) if (size) tie(x, y, size);
  return spots;
}

function drawBuns(ctx, grid) {
  const { definition, half, rows, cx, thick, side, d, outset, length } = ctx;
  if (ctx.covered) return;
  const accent = ctx.palette.tones(ctx.values.accentColor);
  const ball = (x, y, r) => {
    ellipse(grid, x, y, r, r * 0.92, (nx, ny, px, py) => {
      const swirl = Math.sin(Math.atan2(ny, nx) * 2 + Math.hypot(nx, ny) * 5.5);
      const slot = tone(ctx.rendering, nx, ny, px, py);
      return ink(ctx, ctx.detail && swirl > 0.82 ? Math.max(RAMP.deep, slot - 1) : slot, px, py, 0);
    });
    if (ctx.shineAmount > 0.2 && !ctx.rendering.lightNone) onto(grid, x + ctx.rendering.lx * r * 0.45, y - r * 0.5, ctx.shine[RAMP.highlight]);
  };
  if (definition.bun) {
    const r = half * (0.36 + thick * 0.18 + length * 0.14);
    const x = cx - (side ? d * half * 0.62 : 0);
    const y = ctx.yAt(-0.02) - outset - r * 0.55;
    ball(x, y, r);
    const w = Math.max(1, Math.round(r * 0.62));
    grid.rect(Math.round(x) - w, Math.round(y + r * 0.72), w * 2, Math.max(1, Math.round(rows * 0.05)), accent[RAMP.base]);
  }
  if (definition.buns) {
    const r = half * (0.3 + thick * 0.14);
    for (const s of side ? [-d] : [-1, 1]) ball(cx + s * half * (side ? 0.5 : 0.8), ctx.yAt(0.02) - outset * 0.7, r);
  }
}

function drawAhoge(ctx, grid) {
  const { definition, values, half, rows, cx, outset, side, d } = ctx;
  if ((!definition.ahoge && !values.ahoge) || ctx.covered || definition.buzz) return;
  const s = side ? d : 1;
  const y = ctx.yAt(0.03) - outset;
  const size = definition.ahoge ? 1.25 : 1;
  strand(ctx, grid, {
    path: bezier([cx - s * half * 0.08, y + rows * 0.08], [cx - s * half * 0.4 * size, y - rows * 0.26 * size], [cx + s * half * 0.3 * size, y - rows * 0.36 * size], [cx + s * half * 0.66 * size, y - rows * 0.1]),
    width: (t) => Math.max(0.7, rows * 0.056 * (1.15 - t)),
    tipAt: (t) => t * 0.7,
  });
}

function drawHairAccessory(ctx, grid, spots) {
  const { values, palette, half, rows, cx, side, back, d, radiusX, outset } = ctx;
  const kind = values.hairAccessory;
  if (!kind || kind === "none") return;
  const color = palette.tones(values.hairAccessoryColor);
  const gold = palette.fixedRamp("gold");
  const unit = Math.max(1, Math.round(rows / 26));
  const bow = (x, y, size) => {
    const w = Math.max(2, size);
    for (const s of [-1, 1]) {
      polygon(grid, [[x, y], [x + s * w, y - w * 0.68], [x + s * w * 0.9, y + w * 0.5]], (nx, ny) => color[ny > 0.35 ? RAMP.shadow : nx * s > 0.3 ? RAMP.light : RAMP.base]);
      if (w >= 4) polygon(grid, [[x, y + 0.5], [x + s * w * 0.62, y + w * 1.25], [x + s * w * 0.1, y + w * 0.85]], () => color[RAMP.shadow]);
    }
    const knot = Math.max(1, Math.round(w * 0.3));
    grid.rect(Math.round(x) - Math.ceil(knot / 2), Math.round(y) - Math.ceil(knot / 2), Math.max(1, knot), Math.max(1, knot), color[RAMP.highlight]);
  };
  const at = (u) => cx + (side ? -d * Math.abs(u) * 0.6 : u) * half;
  if (kind === "ribbon") {
    const ties = spots.filter((spot) => spot[2]);
    if (ties.length) for (const [x, y] of ties) bow(x, y, half * 0.42);
    else bow(at(0.72), ctx.yAt(0.02) - outset * 0.5, half * 0.5);
  } else if (kind === "hairpin") {
    const s = side ? -d : 1;
    for (let i = 0; i < 2; i++) {
      const x = at(0.46) + s * i * rows * 0.12;
      const long = rows * 0.2;
      grid.line(x + unit, ctx.yAt(0.17) + unit, x + s * long * 0.7 + unit, ctx.yAt(0.17) + long + unit, ctx.base[RAMP.outline], unit);
      grid.line(x, ctx.yAt(0.17), x + s * long * 0.7, ctx.yAt(0.17) + long, color[i ? RAMP.base : RAMP.light], unit + (rows > 18 ? 1 : 0));
    }
  } else if (kind === "flower") {
    const x = at(-0.78);
    const y = ctx.yAt(0.16);
    const r = Math.max(1, rows * 0.085);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      ellipse(grid, x + Math.cos(a) * r * 1.15, y + Math.sin(a) * r * 1.15, r, r, () => color[i % 2 ? RAMP.base : RAMP.light]);
    }
    ellipse(grid, x, y, r * 0.7, r * 0.7, () => gold[RAMP.light]);
  } else if (kind === "tiara") {
    const reach = side ? 0.9 : 0.62;
    for (let x = Math.round(cx - half * reach); x < cx + half * reach; x++) {
      const n = (x + 0.5 - cx) / (half * reach);
      const y = Math.round(ctx.yAt(0.17 + n * n * 0.09));
      grid.rect(x, y, 1, unit + 1, color[Math.abs(n) < 0.5 ? RAMP.light : RAMP.base]);
      onto(grid, x, y + unit + 1, ctx.base[RAMP.outline]);
      const peak = Math.round(rows * 0.2 * Math.max(0, 1 - Math.abs(n) * 1.5));
      if (!back) for (let i = 1; i <= peak; i++) grid.set(x, y - i, (x + i) % 2 || i === peak ? color[RAMP.highlight] : color[RAMP.shadow]);
    }
    if (!back) gem(grid, Math.round(cx) - unit, Math.round(ctx.yAt(0.13)), Math.max(1, unit * 2), palette.tones(values.accentColor));
  } else if (kind === "headband") {
    const thickness = Math.max(1, Math.round(rows * 0.09));
    for (let x = Math.floor(cx - radiusX); x < cx + radiusX; x++) {
      const n = (x + 0.5 - cx) / radiusX;
      const y = Math.round(domeTop(ctx, x) + rows * (0.09 + 0.02 * n * n));
      // The back view keeps its hair on another part, so the band draws itself.
      for (let i = 0; i < thickness; i++) (back ? grid.set.bind(grid) : (px, py, slot) => onto(grid, px, py, slot))(x, y + i, color[i === 0 ? RAMP.light : i === thickness - 1 && thickness > 1 ? RAMP.shadow : RAMP.base]);
    }
  } else if (kind === "bells") {
    for (const s of side ? [d] : [-1, 1]) {
      const x = cx + s * (side ? half * 0.1 : radiusX - half * 0.12);
      const y = ctx.yAt(0.5);
      const r = Math.max(1.2, rows * 0.085);
      grid.line(x - r, y - r * 1.5, x + r, y - r * 1.5, color[RAMP.base], unit);
      ellipse(grid, x, y, r, r, (nx, ny) => gold[ny > 0.2 ? RAMP.shadow : nx < 0 ? RAMP.highlight : RAMP.base]);
      grid.set(x, y + r * 0.6, gold[RAMP.outline]);
    }
  } else if (kind === "ornament") {
    const x = at(0.86);
    const y = ctx.yAt(0.12);
    const r = Math.max(1.4, rows * 0.1);
    grid.line(x - half * 0.5, y - rows * 0.24, x + half * 0.3, y + rows * 0.12, gold[RAMP.light], unit);
    ellipse(grid, x, y, r, r, (nx, ny) => color[Math.hypot(nx, ny) < 0.45 ? RAMP.highlight : RAMP.base]);
    for (let i = 0; i < 3; i++) {
      const bx = Math.round(x + (i - 1) * r * 0.9);
      const long = Math.round(rows * (0.22 + (i === 1 ? 0.1 : 0)));
      grid.rect(bx, Math.round(y + r), 1, long, gold[RAMP.base]);
      grid.rect(bx, Math.round(y + r + long), unit, unit, color[RAMP.light]);
    }
  }
}

function drawFacialHair(ctx, grid) {
  const { values, metrics, base, half, rows, top, side, d, cx } = ctx;
  const kind = values.facialHair;
  if (!kind || kind === "none" || ctx.back) return;
  const mouth = metrics.mouthY;
  const span = (y) => metrics.spans[clamp(y - top, 0, rows - 1)];
  const front = side ? (d > 0 ? 1 : 0) : 0;
  const centre = side ? span(mouth)[front] - (front ? 1 : 0) - d * half * 0.12 : cx;
  const paint = (x, y, slot) => {
    const [left, right] = span(y);
    if (y < top + rows && (x < left || x >= right)) return;
    grid.set(x, y, base[slot]);
  };
  const shade = (x, y) => (ctx.detail && (x * 2 + y) % 5 === 0 ? RAMP.deep : tone(ctx.rendering, (x + 0.5 - cx) / half, 0.1, x, y));
  const lip = Math.max(1, Math.round(half * 0.26));
  const moustache = (wide) => {
    const w = Math.max(2, Math.round(half * wide));
    const h = Math.max(1, Math.round(rows * 0.055));
    for (let i = 0; i < w; i++) {
      const drop = Math.round(((i / w) ** 1.5) * rows * 0.07);
      for (let j = 0; j < Math.max(1, Math.round(h * (1.3 - i / w))); j++)
        for (const x of side ? [centre - d * i] : [cx + i, cx - 1 - i]) paint(Math.round(x), mouth - h - 1 + drop + j, i === 0 && ctx.detail ? RAMP.deep : RAMP.base);
    }
  };
  if (kind === "stubble") {
    for (let y = Math.round(top + rows * 0.76); y < top + rows; y++) {
      const [left, right] = span(y);
      for (let x = left; x < right; x++) {
        if ((x + y * 2) % 4 > (ctx.detail ? 0 : 1) || (Math.abs(x + 0.5 - centre) < lip * 1.6 && Math.abs(y - mouth) <= 1)) continue;
        if (side && (x + 0.5 - cx) * d < -half * 0.3) continue;
        grid.set(x, y, base[RAMP.shadow]);
      }
    }
  } else if (kind === "beard") {
    const bottom = top + rows * 1.14;
    for (let y = Math.round(top + rows * 0.6); y < bottom; y++) {
      const t = (y - top) / rows;
      const [left, right] = span(Math.min(y, Math.round(top + rows * 0.92)));
      const close = clamp((t - 0.92) / 0.22, 0, 1);
      const middle = (left + right) / 2;
      for (let x = left; x < right; x++) {
        if (Math.abs(x + 0.5 - middle) > ((right - left) / 2) * Math.sqrt(1 - close * close)) continue;
        const across = side ? ((x + 0.5 - cx) * d) / half : Math.abs(x + 0.5 - cx) / half;
        // Sideburns widen into a full beard and leave the mouth open.
        if (side ? across < -0.25 || (across > lerp(0.05, 1.2, smooth((t - 0.62) / 0.16))) : across < lerp(0.95, 0, smooth((t - 0.6) / 0.17))) continue;
        if (Math.abs(x + 0.5 - centre) < lip && y >= mouth - 1 && y <= mouth + (rows > 18 ? 1 : 0)) continue;
        grid.set(x, y, base[shade(x, y)]);
      }
    }
    if (rows >= 16) moustache(0.42);
  } else if (kind === "mustache") moustache(0.5);
  else if (kind === "goatee") {
    moustache(0.3);
    const w = Math.max(1, Math.round(half * 0.3));
    for (let y = mouth + 2; y < top + rows * 1.1; y++) {
      const narrow = Math.max(1, Math.round(w * (1 - clamp((y - mouth) / (rows * 0.3), 0, 0.7))));
      for (let x = Math.round(centre - narrow); x < centre + narrow; x++) grid.set(x, y, base[shade(x, y)]);
    }
  } else if (kind === "sideburns") {
    for (let y = Math.round(top + rows * 0.48); y < top + rows * 0.88; y++) {
      const [left, right] = span(y);
      const w = Math.max(1, Math.round(half * (0.16 + ((y - top) / rows - 0.48) * 0.5)));
      for (let i = 0; i < w; i++)
        for (const x of side ? [Math.round(cx - d * half * 0.02) + d * i] : [left + i, right - 1 - i]) grid.set(x, y, base[shade(x, y)]);
    }
  }
}

function finish(ctx, grid, style) {
  if (grid.bounds().empty) return null;
  const { frame, layout, definition } = ctx;
  // Clipped and drawn-on hair blends into skin, so it has no inner outline.
  const blended = definition.buzz || definition.undercut || definition.none;
  const inFace = (x, y) => {
    const span = ctx.metrics.spans[y - ctx.top];
    return !!span && y > ctx.yAt(0.1) && x >= span[0] && x < span[1];
  };
  // On tiny heads the outline may not spread over the few pixels of an eye.
  const { eyeBoxes, eyeTop, eyeH } = ctx.metrics;
  const inEye = (x, y) => y >= eyeTop && y < eyeTop + eyeH && eyeBoxes.some((box) => x >= box.x && x < box.x + box.w);
  const tiny = ctx.rows < 18 && !ctx.values.bangsCoverEyes;
  const skip = ctx.back ? null : blended ? inFace : tiny ? inEye : null;
  // Leave the top canvas row free, so the outline can close over tall hair.
  for (let y = 0; y < Math.min(grid.height, Math.floor(ctx.ceiling)); y++) grid.rect(0, y, grid.width, 1, -1);
  finishOutline(grid, ctx.palette, ctx.values, style, { skip });
  const part = trimPart(grid, frame.pivotX, frame.pivotY, headWorld(layout));
  return part.empty ? null : part;
}

export function buildHair(layout, values, palette, style, rng = null) {
  const { id, definition } = resolvedHairStyle(values);
  const bearded = values.facialHair && values.facialHair !== "none";
  const nothing = { back: null, front: null, tails: null, style: id };
  if (definition.none && !bearded) return nothing;
  const source = (rng || createRandom(1, "hair")).fork("strands");
  const ctx = createContext(layout, values, palette, source);
  const { frame, rows } = ctx;
  // Hair reaches lower than the head frame, but keeps its width and origin.
  const height = frame.top + Math.ceil(rows * 4.6) + 8;
  const canvas = () => new Grid(frame.width, height, -1);
  const front = canvas();
  if (definition.none) {
    drawFacialHair(ctx, front);
    return { ...nothing, front: finish(ctx, front, style) };
  }
  const back = canvas();
  const tails = canvas();
  drawBack(ctx, back);
  if (!ctx.back) {
    drawFacialHair(ctx, front);
    drawFront(ctx, front);
  }
  const spots = drawTails(ctx, tails, front);
  drawBuns(ctx, front);
  drawAhoge(ctx, front);
  drawHairAccessory(ctx, front, spots);
  if (!ctx.back) {
    const visible = browPixels(ctx.metrics, values, null);
    for (const [x, y, strength] of visible) onto(front, x, y, ctx.base[strength ? RAMP.outline : RAMP.deep]);
  }
  return {
    back: finish(ctx, back, style),
    front: finish(ctx, front, style),
    tails: finish(ctx, tails, style),
    style: id,
  };
}
