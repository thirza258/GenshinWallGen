// What each garment is made of, and the choices the painters share: collar, belt,
// ease, material and the color of the shirt underneath.
import { materialPalette } from "../../character-engine/shading.js";
import { clamp, lerp, smooth } from "./draw.js";
import { torsoHalf } from "./proportions.js";

// sleeve  default cut, used while sleeveStyle is "auto"
// collar  default collar, used while collarStyle is "auto"
// hem     where the body of the garment ends (1 = hip line)
// skirt   panel below the hip line: length range in leg lengths, flare, kind
// inner   colour of the shirt that shows at the opening
// open    half-width of a front opening, relative to the chest
// cut     where the body is seamed: yoke, princess, raglan, panel or drop
// border  embroidered edge for hems, cuffs and collars, motif its emblem
// pressed trousers worn with it have a front crease
// over    it hangs over a skirt; the others are tucked into its waistband
// ornate  its emblem is also strewn over the skirt and the sleeves
export const TOP_RECIPES = {
  shirt: { sleeve: "long", collar: "shirt", hem: 0.96, front: ["buttons", "pocket"], cuff: "band", cut: "yoke", border: "band", motif: "monogram", pressed: true, tail: true },
  blouse: { sleeve: "puff-long", collar: "high", hem: 0.78, front: ["ruffle", "bow"], cuff: "frill", cut: "yoke", border: "lace", motif: "sprig", tucked: true },
  "sailor-uniform": { sleeve: "short", collar: "sailor", hem: 0.86, front: ["pocket"], cuff: "stripe", cut: "princess", border: "double", motif: "anchor" },
  sweater: { sleeve: "long", collar: "turtleneck", hem: 0.98, front: ["cable"], cuff: "rib", ease: 0.12, material: "knit", rib: true, over: true, cut: "raglan", border: "zigzag", motif: "flake" },
  cardigan: { sleeve: "long", collar: "v-neck", hem: 1, front: ["buttons", "patch-pockets"], open: 0.3, inner: "shirt", cuff: "rib", ease: 0.1, material: "knit", cut: "raglan", border: "zigzag", motif: "sprig", skirt: { len: [0.06, 0.2], flare: 0.04, kind: "open" } },
  hoodie: { sleeve: "long", collar: "hood", hem: 1, front: ["strings", "pouch"], cuff: "rib", ease: 0.18, rib: true, over: true, cut: "raglan", border: "band", motif: "bolt" },
  jacket: { sleeve: "long", collar: "open", hem: 0.9, front: ["zip-edge", "slant-pockets"], open: 0.34, inner: "shirt", cuff: "band", ease: 0.08, rib: true, over: true, cut: "yoke", border: "band", motif: "wing" },
  "adventurer-jacket": { sleeve: "rolled", collar: "fur", hem: 0.72, front: ["straps", "pouches"], open: 0.42, inner: "shirt", cuff: "turned", ease: 0.06, cut: "yoke", border: "zigzag", motif: "compass" },
  blazer: { sleeve: "long", collar: "lapel", hem: 1, front: ["tie", "button-pair", "pocket", "flap-pockets"], inner: "shirt", cuff: "none", cut: "princess", border: "double", motif: "crest", pressed: true, skirt: { len: [0.04, 0.16], flare: 0.03, kind: "open" } },
  suit: { sleeve: "long", collar: "lapel", hem: 1, front: ["vest", "tie", "button-pair"], inner: "shirt", cuff: "white", cut: "princess", border: "double", motif: "crest", pressed: true, skirt: { len: [0.1, 0.26], flare: 0.02, kind: "tails" } },
  formal: { sleeve: "long", collar: "lapel", hem: 0.86, front: ["bowtie", "studs"], inner: "shirt", cuff: "white", cut: "princess", border: "double", motif: "sprig", pressed: true, skirt: { len: [0.4, 0.8], flare: 0.02, kind: "tails" } },
  coat: { sleeve: "long", collar: "lapel", hem: 1, front: ["double-buttons", "flap-pockets"], open: 0.2, inner: "shirt", cuff: "band", ease: 0.1, cut: "yoke", border: "double", motif: "compass", skirt: { len: [0.34, 0.8], flare: 0.16, kind: "open" }, belt: true },
  military: { sleeve: "long", collar: "high", hem: 1, front: ["double-buttons", "epaulettes", "cord"], cuff: "band", cut: "princess", border: "braid", motif: "wing", pressed: true, skirt: { len: [0.1, 0.32], flare: 0.1, kind: "split" }, belt: true },
  royal: { sleeve: "long", collar: "high", hem: 1, front: ["jabot", "sash", "epaulettes"], cuff: "wide", ornate: true, cut: "princess", border: "vine", motif: "crest", pressed: true, skirt: { len: [0.36, 0.84], flare: 0.2, kind: "open", trim: true } },
  gothic: { sleeve: "long", collar: "high", hem: 0.94, front: ["corset-lace", "jabot"], cuff: "frill", ornate: true, cut: "princess", border: "vine", motif: "moon", skirt: { len: [0.24, 0.7], flare: 0.2, kind: "ragged" } },
  tunic: { sleeve: "elbow", collar: "v-neck", hem: 1, front: ["lacing"], cuff: "trim", ornate: true, ease: 0.06, cut: "drop", border: "meander", motif: "sun", skirt: { len: [0.14, 0.42], flare: 0.14, kind: "flat", trim: true }, belt: true },
  medieval: { sleeve: "long", collar: "cowl", hem: 1, front: ["quilt"], cuff: "band", ease: 0.1, cut: "drop", border: "zigzag", motif: "sun", skirt: { len: [0.1, 0.34], flare: 0.08, kind: "scallop" }, belt: true },
  tabard: { sleeve: "mail", collar: "crew", hem: 1, front: ["emblem"], cuff: "none", cut: "panel", border: "zigzag", motif: "sun", skirt: { len: [0.34, 0.8], flare: 0, kind: "panel", trim: true }, mail: true, belt: true },
  vest: { sleeve: "long", sleeveFrom: "shirt", collar: "v-neck", hem: 0.92, front: ["buttons", "vest-points", "welt-pockets"], inner: "shirt", cuff: "white", over: true, cut: "princess", border: "band", motif: "monogram", pressed: true },
  corset: { sleeve: "off-shoulder", sleeveFrom: "shirt", collar: "none", hem: 0.94, front: ["corset-lace", "boning"], inner: "shirt", cuff: "frill", cut: "panel", border: "lace", motif: "sprig", bust: true, fitted: true, skirt: { len: [0.05, 0.16], flare: 0.16, kind: "frill" } },
  "tank-top": { sleeve: "none", collar: "scoop", hem: 0.8, front: [], cuff: "none", cut: "princess", border: "band", motif: "bolt", straps: true, fitted: true },
  overalls: { sleeve: "short", collar: "crew", hem: 0.8, front: ["bib"], cuff: "band", cut: "yoke", border: "band", motif: "gear" },
  tracksuit: { sleeve: "long", collar: "high", hem: 0.92, front: ["zip", "side-stripe"], cuff: "rib", ease: 0.08, stripe: true, rib: true, over: true, cut: "raglan", border: "double", motif: "bolt" },
  streetwear: { sleeve: "drop", collar: "crew", hem: 1, front: ["graphic"], cuff: "none", ease: 0.24, cut: "drop", border: "band", motif: "bolt", skirt: { len: [0.04, 0.2], flare: 0.02, kind: "flat" } },
  dress: { sleeve: "puff", collar: "scoop", hem: 1, front: ["sash-waist"], cuff: "trim", ornate: true, fitted: true, cut: "princess", border: "lace", motif: "sprig", skirt: { len: [0.24, 0.92], flare: 0.4, kind: "gather", trim: true } },
  "layered-dress": { sleeve: "puff-long", collar: "high", hem: 1, front: ["apron-top", "bow"], cuff: "frill", fitted: true, cut: "princess", border: "lace", motif: "sprig", skirt: { len: [0.4, 1], flare: 0.44, kind: "tier" } },
  magical: { sleeve: "puff", collar: "scoop", hem: 0.96, front: ["boning", "big-bow"], cuff: "trim", ornate: true, fitted: true, cut: "panel", border: "scallop", motif: "star", skirt: { len: [0.12, 0.42], flare: 0.44, kind: "petal", trim: true } },
  robe: { sleeve: "wide", collar: "cross", hem: 1, front: ["stole"], cuff: "wide", ornate: true, ease: 0.12, cut: "drop", border: "meander", motif: "rune", skirt: { len: [0.62, 1.02], flare: 0.2, kind: "robe", trim: true }, belt: true },
  yukata: { sleeve: "kimono", collar: "cross", hem: 1, front: ["obi"], cuff: "none", ornate: true, ease: 0.04, cut: "drop", border: "wave", motif: "wave", skirt: { len: [0.62, 0.98], flare: 0.05, kind: "wrap" } },
  haori: { sleeve: "kimono", collar: "open", hem: 1, front: ["cord"], open: 0.36, inner: "dark", cuff: "trim", ornate: true, ease: 0.1, cut: "drop", border: "wave", motif: "crest", skirt: { len: [0.22, 0.6], flare: 0.08, kind: "open", trim: true } },
  armor: { sleeve: "plate", collar: "gorget", hem: 0.86, front: ["cuirass"], cuff: "none", material: "metal", cut: "plate", border: "braid", motif: "crest", skirt: { len: [0.12, 0.34], flare: 0.12, kind: "fauld" } },
  "sci-fi": { sleeve: "long", collar: "high", hem: 1, front: ["circuit", "core"], cuff: "glow", fitted: true, cut: "panel", border: "circuit", motif: "node", panels: true },
  none: { sleeve: "none", collar: "none", hem: 0, front: [], cuff: "none" },
};

export const BOTTOM_SKIRTS = {
  skirt: { len: [0.18, 0.86], flare: 0.2, kind: "flat" },
  "pleated-skirt": { len: [0.16, 0.72], flare: 0.38, kind: "pleat" },
  "layered-skirt": { len: [0.24, 0.94], flare: 0.44, kind: "tier" },
};

export const OUTER_COATS = {
  jacket: { sleeve: "long", ease: 0.24, open: 0.36, hem: 0.88, collar: "wing", material: "leather" },
  coat: { sleeve: "long", ease: 0.24, open: 0.3, hem: 1, collar: "lapel", material: "fabric", skirt: { len: [0.36, 0.84], flare: 0.18, kind: "open" } },
  haori: { sleeve: "kimono", ease: 0.24, open: 0.4, hem: 1, collar: "band", material: "silk", skirt: { len: [0.24, 0.64], flare: 0.1, kind: "open", trim: true } },
};

export const FIT = { fitted: 0, regular: 0.12, loose: 0.46, oversized: 0.9 };

// Roomy cuts also hang lower. Garments with their own skirt panel keep it.
export const FIT_HEM = { loose: 0.07, oversized: 0.17 };

export const SLEEVE_ALIASES = { sleeveless: "none" };

export function topRecipe(values) {
  return TOP_RECIPES[values.topStyle] || TOP_RECIPES.shirt;
}

export function resolvedCollar(values) {
  const chosen = values.collarStyle || "auto";
  return chosen === "auto" ? topRecipe(values).collar : chosen;
}

export function resolvedBelt(values) {
  const chosen = values.beltStyle || "auto";
  if (chosen !== "auto") return chosen;
  return topRecipe(values).belt ? "simple" : "none";
}

export function easeOf(values, recipe) {
  const fit = FIT[values.fit] ?? FIT.regular;
  return recipe.fitted ? fit * 0.75 : fit + (recipe.ease || 0);
}

export function topMaterial(values, palette) {
  const recipe = topRecipe(values);
  const kind = values.topMaterial === "fabric" && recipe.material ? recipe.material : values.topMaterial;
  return materialPalette(palette, values.topColor, kind);
}

export function innerRamp(values, palette, inner) {
  if (inner === "dark") return palette.tones(values.bottomColor);
  return palette.fixedRamp("shirt");
}

// ---------------------------------------------------------------------------
// Torso
// ---------------------------------------------------------------------------

export function garmentHalf(layout, t, ease) {
  const body = torsoHalf(layout, Math.min(t, 1));
  if (t < 0.12) return body + ease * layout.shoulderW * 0.03 + 0.2;
  // Looser garments hang from the chest and hide the waist.
  const straight = Math.max(torsoHalf(layout, 0.32), torsoHalf(layout, 1) * 0.98);
  const hang = lerp(body, Math.max(body, straight), clamp(ease * 1.7, 0, 1) * smooth((t - 0.1) / 0.3));
  return hang * (1 + ease * 0.16) + 0.2;
}

// ---------------------------------------------------------------------------
// Legs and feet
// ---------------------------------------------------------------------------

// Where the shaft of tall footwear starts, along the leg.
export const SHAFT_TOP = { boots: 0.66, greaves: 0.52 };

// to       where the legs end, along the whole leg
// half     half-width of the cloth
export const TROUSERS = {
  pants: (base, T) => ({ to: 0.97, half: (s) => base(s) * 1.06 + 0.3 + T * 0.13 * smooth((s - 0.3) / 0.6), crease: true }),
  leggings: (base) => ({ to: 0.985, half: (s) => base(s) + 0.1, sheen: true }),
  shorts: (base, T) => ({ to: 0.36, half: (s) => base(s) * 1.06 + 0.4 + T * 0.24 * (s / 0.36), cuff: true }),
  "harem-pants": (base, T) => ({ to: 0.95, half: (s) => base(s) * 1.02 + T * 0.62 * Math.sin(clamp((s - 0.02) / 0.88, 0, 1) * Math.PI) ** 0.75, gather: true }),
  greaves: (base) => ({ to: 0.985, half: (s) => base(s) * 1.04 + 0.4, plate: true }),
  none: (base) => ({ to: 0.17, half: (s) => base(s) + 0.2, under: true }),
};
