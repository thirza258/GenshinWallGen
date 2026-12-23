// Structured wardrobe rendering. Every garment is a construction recipe: sleeve
// cut, collar, front closure, hem and details. Recipes are painted from the
// shared anatomy layout and may extend past the body, so cut and fit change the
// silhouette instead of recolouring the skin underneath.
import { RAMP, materialColor } from "../../character-engine/palette.js";
import {
  characterRendering,
  finishOutline,
  materialPalette,
  materialTone,
  tone,
} from "../../character-engine/shading.js";
import { Grid } from "../core/pixels.js";
import { footShape, limbSweep, SIDE_SIGN } from "./body.js";
import { bump, clamp, gem, lerp, onto, ontoRect, polygon, smooth, sweep, trimPart } from "./draw.js";
import { legHalf, torsoHalf } from "./proportions.js";

// sleeve  default cut, used while sleeveStyle is "auto"
// collar  default collar, used while collarStyle is "auto"
// hem     where the body of the garment ends (1 = hip line)
// skirt   panel below the hip line: length range in leg lengths, flare, kind
// inner   colour of the shirt that shows at the opening
// open    half-width of a front opening, relative to the chest
export const TOP_RECIPES = {
  shirt: { sleeve: "long", collar: "shirt", hem: 0.96, front: ["buttons", "pocket"], cuff: "band" },
  blouse: { sleeve: "puff-long", collar: "high", hem: 0.78, front: ["ruffle", "bow"], cuff: "frill" },
  "sailor-uniform": { sleeve: "short", collar: "sailor", hem: 0.86, front: [], cuff: "stripe" },
  sweater: { sleeve: "long", collar: "turtleneck", hem: 0.98, front: ["cable"], cuff: "rib", ease: 0.12, material: "knit", rib: true },
  cardigan: { sleeve: "long", collar: "v-neck", hem: 1, front: ["buttons"], open: 0.3, inner: "shirt", cuff: "rib", ease: 0.1, material: "knit", skirt: { len: [0.06, 0.2], flare: 0.04, kind: "open" } },
  hoodie: { sleeve: "long", collar: "hood", hem: 1, front: ["strings", "pouch"], cuff: "rib", ease: 0.18, rib: true },
  jacket: { sleeve: "long", collar: "open", hem: 0.9, front: ["zip-edge"], open: 0.34, inner: "shirt", cuff: "band", ease: 0.08, rib: true },
  "adventurer-jacket": { sleeve: "rolled", collar: "fur", hem: 0.72, front: ["straps", "pouches"], open: 0.42, inner: "shirt", cuff: "fur", ease: 0.06 },
  blazer: { sleeve: "long", collar: "lapel", hem: 1, front: ["tie", "button-pair", "pocket"], inner: "shirt", cuff: "none", skirt: { len: [0.04, 0.16], flare: 0.03, kind: "open" } },
  suit: { sleeve: "long", collar: "lapel", hem: 1, front: ["vest", "tie"], inner: "shirt", cuff: "white", skirt: { len: [0.1, 0.26], flare: 0.02, kind: "tails" } },
  formal: { sleeve: "long", collar: "lapel", hem: 0.86, front: ["bowtie", "studs"], inner: "shirt", cuff: "white", skirt: { len: [0.4, 0.8], flare: 0.02, kind: "tails" } },
  coat: { sleeve: "long", collar: "lapel", hem: 1, front: ["double-buttons"], open: 0.2, inner: "shirt", cuff: "band", ease: 0.1, skirt: { len: [0.34, 0.8], flare: 0.16, kind: "open" }, belt: true },
  military: { sleeve: "long", collar: "high", hem: 1, front: ["double-buttons", "epaulettes", "cord"], cuff: "band", skirt: { len: [0.1, 0.32], flare: 0.1, kind: "split" }, belt: true },
  royal: { sleeve: "long", collar: "high", hem: 1, front: ["jabot", "sash", "epaulettes"], cuff: "wide", skirt: { len: [0.36, 0.84], flare: 0.2, kind: "open", trim: true } },
  gothic: { sleeve: "long", collar: "high", hem: 0.94, front: ["corset-lace", "jabot"], cuff: "frill", skirt: { len: [0.24, 0.7], flare: 0.2, kind: "ragged" } },
  tunic: { sleeve: "elbow", collar: "v-neck", hem: 1, front: ["lacing"], cuff: "trim", ease: 0.06, skirt: { len: [0.14, 0.42], flare: 0.14, kind: "flat", trim: true }, belt: true },
  medieval: { sleeve: "long", collar: "cowl", hem: 1, front: ["quilt"], cuff: "band", ease: 0.1, skirt: { len: [0.1, 0.34], flare: 0.08, kind: "scallop" }, belt: true },
  tabard: { sleeve: "mail", collar: "crew", hem: 1, front: ["emblem"], cuff: "none", skirt: { len: [0.34, 0.8], flare: 0, kind: "panel", trim: true }, mail: true, belt: true },
  vest: { sleeve: "long", sleeveFrom: "shirt", collar: "v-neck", hem: 0.92, front: ["buttons", "vest-points"], inner: "shirt", cuff: "white" },
  corset: { sleeve: "off-shoulder", sleeveFrom: "shirt", collar: "none", hem: 0.94, front: ["corset-lace", "boning"], inner: "shirt", cuff: "frill", bust: true, fitted: true, skirt: { len: [0.05, 0.16], flare: 0.16, kind: "frill" } },
  "tank-top": { sleeve: "none", collar: "scoop", hem: 0.8, front: [], cuff: "none", straps: true, fitted: true },
  overalls: { sleeve: "short", collar: "crew", hem: 0.8, front: ["bib"], cuff: "band" },
  tracksuit: { sleeve: "long", collar: "high", hem: 0.92, front: ["zip", "side-stripe"], cuff: "rib", ease: 0.08, stripe: true, rib: true },
  streetwear: { sleeve: "drop", collar: "crew", hem: 1, front: ["graphic"], cuff: "none", ease: 0.24, skirt: { len: [0.04, 0.2], flare: 0.02, kind: "flat" } },
  dress: { sleeve: "puff", collar: "scoop", hem: 1, front: ["sash-waist"], cuff: "trim", fitted: true, skirt: { len: [0.24, 0.92], flare: 0.4, kind: "gather", trim: true } },
  "layered-dress": { sleeve: "puff-long", collar: "high", hem: 1, front: ["apron-top", "bow"], cuff: "frill", fitted: true, skirt: { len: [0.4, 1], flare: 0.44, kind: "tier" } },
  magical: { sleeve: "puff", collar: "scoop", hem: 0.96, front: ["big-bow", "boning"], cuff: "trim", fitted: true, skirt: { len: [0.12, 0.42], flare: 0.44, kind: "petal", trim: true } },
  robe: { sleeve: "wide", collar: "cross", hem: 1, front: ["stole"], cuff: "wide", ease: 0.12, skirt: { len: [0.62, 1.02], flare: 0.2, kind: "robe", trim: true }, belt: true },
  yukata: { sleeve: "kimono", collar: "cross", hem: 1, front: ["obi"], cuff: "none", ease: 0.04, skirt: { len: [0.62, 0.98], flare: 0.05, kind: "wrap" } },
  haori: { sleeve: "kimono", collar: "open", hem: 1, front: ["cord"], open: 0.36, inner: "dark", cuff: "trim", ease: 0.1, skirt: { len: [0.22, 0.6], flare: 0.08, kind: "open", trim: true } },
  armor: { sleeve: "plate", collar: "gorget", hem: 0.86, front: ["cuirass"], cuff: "none", material: "metal", skirt: { len: [0.12, 0.34], flare: 0.12, kind: "fauld" } },
  "sci-fi": { sleeve: "long", collar: "high", hem: 1, front: ["circuit", "core"], cuff: "glow", fitted: true, panels: true },
  none: { sleeve: "none", collar: "none", hem: 0, front: [], cuff: "none" },
};

const BOTTOM_SKIRTS = {
  skirt: { len: [0.18, 0.86], flare: 0.2, kind: "flat" },
  "pleated-skirt": { len: [0.16, 0.72], flare: 0.38, kind: "pleat" },
  "layered-skirt": { len: [0.24, 0.94], flare: 0.44, kind: "tier" },
};
const OUTER_COATS = {
  jacket: { sleeve: "long", ease: 0.24, open: 0.36, hem: 0.88, collar: "wing" },
  coat: { sleeve: "long", ease: 0.24, open: 0.3, hem: 1, collar: "lapel", skirt: { len: [0.36, 0.84], flare: 0.18, kind: "open" } },
  haori: { sleeve: "kimono", ease: 0.24, open: 0.4, hem: 1, collar: "band", skirt: { len: [0.24, 0.64], flare: 0.1, kind: "open", trim: true } },
};
const FIT = { fitted: 0, regular: 0.12, loose: 0.46, oversized: 0.9 };
// Roomy cuts also hang lower. Garments with their own skirt panel keep it.
const FIT_HEM = { loose: 0.07, oversized: 0.17 };
const SLEEVE_ALIASES = { sleeveless: "none" };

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

function easeOf(values, recipe) {
  const fit = FIT[values.fit] ?? FIT.regular;
  return recipe.fitted ? fit * 0.75 : fit + (recipe.ease || 0);
}

function topMaterial(values, palette) {
  const recipe = topRecipe(values);
  const kind = values.topMaterial === "fabric" && recipe.material ? recipe.material : values.topMaterial;
  return materialPalette(palette, values.topColor, kind);
}

function innerRamp(values, palette, inner) {
  if (inner === "dark") return palette.tones(values.bottomColor);
  return palette.fixedRamp("shirt");
}

const patternMod = (value, size) => ((value % size) + size) % size;

// Prints scale with the artwork, so they stay legible instead of turning to noise.
export function patternAt(pattern, x, y, unit = 1) {
  const u = unit;
  const px = Math.floor(x / u);
  const py = Math.floor(y / u);
  const mod = patternMod;
  switch (pattern) {
    case "stripes":
      return mod(py, 4) === 0 ? "accent" : null;
    case "plaid": {
      const a = mod(px, 6);
      const b = mod(py, 6);
      if (a === 0 && b === 0) return "accent-dark";
      if (a === 0 || b === 0) return "accent";
      return a === 3 || b === 3 ? "shade" : null;
    }
    case "checks":
      return mod(Math.floor(px / 2) + Math.floor(py / 2), 2) === 0 ? "accent" : null;
    case "dots":
      return (mod(px, 4) === 1 && mod(py, 4) === 1) || (mod(px, 4) === 3 && mod(py, 4) === 3) ? "accent" : null;
    case "stars": {
      const row = Math.floor(py / 5);
      const a = mod(px + row * 3, 6);
      const b = mod(py, 5);
      if (a === 2 && b === 2) return "accent-light";
      return (a === 2 && (b === 1 || b === 3)) || (b === 2 && (a === 1 || a === 3)) ? "accent" : null;
    }
    case "floral": {
      const row = Math.floor(py / 6);
      const a = mod(px + row * 3, 7);
      const b = mod(py, 6);
      if (a === 2 && b === 2) return "accent-light";
      if ((a === 2 && (b === 1 || b === 3)) || (b === 2 && (a === 1 || a === 3))) return "accent";
      return a === 4 && b === 4 ? "shade" : null;
    }
    default:
      return null;
  }
}

function patterned(slot, ramp, accent, pattern, x, y, unit) {
  const print = patternAt(pattern, x, y, unit);
  if (!print) return ramp[slot];
  if (print === "shade") return ramp[Math.max(RAMP.deep, slot - 1)];
  const shift = print === "accent-light" ? 1 : print === "accent-dark" ? -1 : 0;
  return accent[clamp(slot + shift, RAMP.deep, RAMP.highlight)];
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

function necklineDepth(collar, layout) {
  const H = layout.torsoH;
  switch (collar) {
    case "crew":
      return { a: layout.neckW * 0.6, c: H * 0.1, round: true };
    case "scoop":
      return { a: layout.neckW * 0.92, c: H * 0.24, round: true };
    case "v-neck":
      return { a: layout.neckW * 0.72, c: H * 0.36 };
    case "open":
      return { a: layout.neckW * 0.86, c: H * 0.42 };
    case "shirt":
      return { a: layout.neckW * 0.56, c: H * 0.17 };
    case "lapel":
      return { a: layout.neckW * 0.86, c: H * 0.5, showsInner: true };
    case "sailor":
      return { a: layout.neckW * 0.66, c: H * 0.32 };
    case "cross":
      return { a: layout.neckW * 0.66, c: H * 0.3 };
    case "none":
      return { a: layout.shoulderW * 0.42, c: H * 0.17, boat: true };
    default:
      return null;
  }
}

function insideNeckline(neck, dx, dy) {
  if (!neck || dy < 0) return false;
  if (neck.boat) return Math.abs(dx) < neck.a && dy < neck.c - Math.abs(dx) * 0.06;
  if (neck.round) return (dx / neck.a) ** 2 + (dy / neck.c) ** 2 < 1;
  return Math.abs(dx) < neck.a * (1 - dy / neck.c);
}

function torsoContext(grid, layout, frame, values, palette, rendering) {
  const recipe = topRecipe(values);
  const material = topMaterial(values, palette);
  return {
    grid, layout, frame, values, palette, rendering, recipe, material,
    ramp: material.ramp,
    accent: palette.tones(values.accentColor),
    shirt: palette.fixedRamp("shirt"),
    cx: frame.cx,
    top: frame.top,
    H: layout.torsoH,
    u: rendering.unit,
    ease: easeOf(values, recipe),
    y: (t) => frame.top + Math.round(t * layout.torsoH),
    half: (t) => garmentHalf(layout, t, easeOf(values, recipe)),
    small: layout.torsoH < 13,
  };
}

function paintBottomsOnTorso(c) {
  const { values, layout, frame, palette, rendering } = c;
  const style = values.bottomStyle;
  const bare = style === "none";
  const ramp = bare
    ? palette.tones(values.topStyle === "none" ? values.bottomColor : values.topColor)
    : palette.tones(style === "greaves" ? materialColor(values.bottomColor, "metal") : values.bottomColor);
  const accent = palette.tones(values.accentColor);
  const from = Math.round(c.H * 0.76);
  const rows = c.H + frame.crotch - from;
  const slack = style === "harem-pants" ? 0.1 : style === "pants" ? 0.04 : 0;
  sweep(
    c.grid,
    {
      cx: c.cx,
      y: c.top + from,
      rows,
      half: (row) => {
        const t = (from + row + 0.5) / c.H;
        const base = torsoHalf(layout, Math.min(1, t)) * (1 + slack) + 0.2;
        return t <= 1 ? base : base * (1 - ((t - 1) * c.H) / frame.crotch * 0.45);
      },
    },
    (nx, row, x, y) => {
      const slot = row === 0 ? RAMP.shadow : tone(rendering, nx, 0.1, x, y);
      return patterned(slot, ramp, accent, bare ? "none" : values.bottomPattern, x - c.cx, y - c.top, c.u);
    },
  );
}

function paintBodice(c) {
  const { values, layout, recipe, rendering, material, accent } = c;
  if (values.topStyle === "none") {
    // Bare chests stay an adult masculine option; everyone else keeps a
    // simple wrap under the outfit.
    const bareChest =
      values.genderPresentation === "masculine" && !["child", "teen"].includes(values.ageCategory);
    if (bareChest) return;
    const wrap = c.palette.fixedRamp("shirt");
    const from = Math.round(c.H * 0.2);
    sweep(
      c.grid,
      { cx: c.cx, y: c.top + from, rows: Math.round(c.H * 0.3), half: (row) => torsoHalf(layout, (from + row) / c.H) + 0.2 },
      (nx, row, x, y) => wrap[row % 3 === 2 ? RAMP.shadow : tone(rendering, nx, 0, x, y)],
    );
    return;
  }
  const collar = resolvedCollar(values);
  const neck = values.view === "back" ? null : necklineDepth(collar, layout);
  const inner = recipe.inner ? innerRamp(values, c.palette, recipe.inner) : null;
  const rows = Math.round(c.H * Math.min(1, recipe.hem)) + (recipe.hem >= 1 ? Math.min(2, c.frame.crotch) : 0);
  const back = values.view === "back";
  const chest = layout.chestW / 2;
  const isStrap = recipe.straps || recipe.bust;
  sweep(
    c.grid,
    { cx: c.cx, y: c.top, rows, half: (row) => c.half((row + 0.5) / c.H) },
    (nx, row, x, y) => {
      const t = (row + 0.5) / c.H;
      const dx = x + 0.5 - c.cx;
      const vertical = t * 1.1 - 0.45;
      if (isStrap && t < (recipe.bust ? 0.24 : 0.2)) {
        if (recipe.bust && values.collarStyle === "auto") return null;
        const strap = Math.abs(Math.abs(dx) - layout.shoulderW * 0.27) < Math.max(0.9, layout.shoulderW * 0.06);
        if (!strap && (Math.abs(dx) > layout.shoulderW * 0.32 || !back)) return null;
      }
      const opening = recipe.open ? recipe.open * chest : 0;
      if (!back && opening && Math.abs(dx) < opening) {
        if (insideNeckline(necklineDepth("shirt", layout), dx, row)) return null;
        return inner[materialTone("fabric", rendering, nx, vertical, x, y, -0.12)];
      }
      if (insideNeckline(neck, dx, row)) {
        if ((neck.showsInner || recipe.sleeveFrom) && inner && !insideNeckline(necklineDepth("shirt", layout), dx, row))
          return inner[materialTone("fabric", rendering, nx, vertical, x, y, -0.12)];
        return null;
      }
      const slot = materialTone(material.kind, rendering, nx, vertical, x, y);
      return patterned(slot, c.ramp, accent, values.topPattern, x - c.cx, row, c.u);
    },
  );
  if (!back && neck && !neck.boat) {
    // One dark step around the opening separates cloth from skin.
    for (let row = 0; row < rows; row++)
      for (let x = c.cx - Math.ceil(neck.a) - 1; x <= c.cx + Math.ceil(neck.a); x++) {
        const dx = x + 0.5 - c.cx;
        if (insideNeckline(neck, dx, row)) continue;
        if (insideNeckline(neck, dx - Math.sign(dx), row) || insideNeckline(neck, dx, row - 1))
          onto(c.grid, x, c.top + row, c.ramp[collar === "crew" || collar === "scoop" ? RAMP.shadow : RAMP.deep]);
      }
  }
  if (recipe.rib) {
    const ribRows = Math.max(1, Math.round(c.H * 0.09));
    for (let row = rows - ribRows; row < rows; row++)
      for (let x = 0; x < c.grid.width; x++)
        if (c.grid.get(x, c.top + row) >= 0 && !(recipe.open && !back && Math.abs(x + 0.5 - c.cx) < recipe.open * chest))
          onto(c.grid, x, c.top + row, c.ramp[(x + 1) % 2 ? RAMP.shadow : RAMP.base]);
  }
  paintFolds(c, rows);
}

function paintFolds(c, rows) {
  if (c.small || c.rendering.flat || ["metal", "iron", "gold", "ice"].includes(c.material.kind)) return;
  if (c.rendering.detailLevel < 0.35) return;
  const waist = c.y(0.62);
  const reach = Math.round(c.half(0.62));
  for (const side of [-1, 1]) {
    const edge = side < 0 ? c.cx - reach : c.cx + reach - 1;
    const length = Math.max(2, Math.round(reach * 0.32));
    for (let i = 1; i <= length; i++) {
      if (waist + Math.round(i * 0.4) >= c.top + rows) break;
      onto(c.grid, edge - side * i, waist + Math.round(i * 0.4), c.ramp[RAMP.shadow]);
    }
    if (c.rendering.highDetail)
      for (let i = 1; i < length; i++)
        onto(c.grid, edge - side * i, c.y(0.3) + Math.round(i * 0.8), c.ramp[RAMP.shadow]);
  }
}

function paintCollar(c) {
  const { grid, values, layout, cx, top, ramp, accent, shirt, u } = c;
  if (values.topStyle === "none") return;
  const collar = resolvedCollar(values);
  const back = values.view === "back";
  const neckHalf = layout.neckW / 2;
  const band = (rise, extra, paint) => {
    const up = Math.max(1, Math.round(rise));
    sweep(grid, { cx, y: top - up, rows: up + Math.max(1, Math.round(layout.slopeRows * 0.5)), half: () => neckHalf + extra }, paint);
  };
  const rise = layout.neckH * 0.7 + layout.headH * 0.05;
  const wings = (length, width, fill, edge) => {
    for (const side of [-1, 1]) {
      const near = cx + side * neckHalf * 0.5;
      polygon(
        grid,
        [
          [near, top - 1],
          [cx + side * (neckHalf + width), top + length * 0.18],
          [cx + side * (neckHalf * 0.75 + width * 0.6), top + length * 0.62],
          [cx + side * Math.max(0.5, neckHalf * 0.12), top + length],
        ],
        (nx) => fill[side * c.rendering.lx > 0 ? RAMP.light : nx * side > 0.6 ? RAMP.shadow : RAMP.base],
      );
      if (!c.small)
        grid.line(cx + side * (neckHalf + width) - (side > 0 ? 1 : 0), top + length * 0.18, cx + (side > 0 ? 0 : -1), top + length, edge);
    }
  };
  switch (collar) {
    case "turtleneck":
      band(rise + u, 1.2, (nx, row, x) => ramp[x % 2 ? RAMP.shadow : tone(c.rendering, nx)]);
      break;
    case "high":
      band(rise, 1.4, (nx, row, x) => {
        if (!back && Math.abs(x + 0.5 - cx) < 1 && row < rise) return ramp[RAMP.deep];
        return row === 0 ? accent[RAMP.base] : ramp[tone(c.rendering, nx, 0, 0, 0, -0.12)];
      });
      break;
    case "gorget":
      band(rise, 1.8, (nx, row) => ramp[row === 0 ? RAMP.specular : materialTone("metal", c.rendering, nx, 0, 0, row)]);
      break;
    case "cowl":
      sweep(grid, { cx, y: top - Math.round(rise * 0.7), rows: Math.round(rise * 0.7 + c.H * 0.22), half: (row) => neckHalf + 1.5 + row * 0.9 },
        (nx, row, x, y) => accent[(row + Math.round(Math.abs(nx) * 2)) % 3 === 0 ? RAMP.shadow : tone(c.rendering, nx, 0, x, y)]);
      break;
    case "hood":
      // A lowered hood reads as a thick roll behind and beside the neck.
      sweep(grid, { cx, y: top - Math.round(rise * 0.8), rows: Math.round(rise * 0.8 + c.H * (back ? 0.36 : 0.13)), half: (row) => neckHalf + layout.shoulderW * (back ? 0.2 : 0.13) - row * (back ? 0.35 : -0.1) },
        (nx, row, x, y) => {
          if (!back && Math.abs(nx) < 0.46 && row > rise * 0.5) return ramp[RAMP.deep];
          return ramp[tone(c.rendering, nx, row * 0.1 - 0.3, x, y)];
        });
      break;
    case "fur": {
      const fur = shirt;
      sweep(grid, { cx, y: top - Math.round(rise * 0.7), rows: Math.round(rise * 0.7 + c.H * 0.2), half: (row) => neckHalf + layout.shoulderW * 0.15 + ((row + 1) % 2) * 0.8 },
        (nx, row, x, y) => (!back && Math.abs(nx) < 0.34 && row > 1 ? null : fur[(x * 3 + y * 5) % 4 === 0 ? RAMP.shadow : tone(c.rendering, nx, 0, x, y)]));
      break;
    }
    case "shirt":
      if (back) band(rise * 0.4, 0.8, (nx) => ramp[tone(c.rendering, nx)]);
      else wings(Math.max(3, c.H * 0.2), Math.max(1.2, neckHalf * 0.4), ramp, ramp[RAMP.deep]);
      break;
    case "open":
      if (!back) wings(Math.max(4, c.H * 0.36), Math.max(2, neckHalf * 0.75), ramp, ramp[RAMP.deep]);
      break;
    case "lapel":
      if (back) band(rise * 0.4, 0.8, (nx) => ramp[tone(c.rendering, nx)]);
      else {
        wings(Math.max(3, c.H * 0.18), Math.max(1, neckHalf * 0.3), shirt, shirt[RAMP.shadow]);
        for (const side of [-1, 1]) {
          const outer = neckHalf + Math.max(2, layout.shoulderW * 0.13);
          polygon(grid, [
            [cx + side * neckHalf * 0.95, top],
            [cx + side * outer, top + c.H * 0.16],
            [cx + side * (outer - 0.5), top + c.H * 0.25],
            [cx + side * 0.5, top + c.H * 0.54],
            [cx + side * neckHalf * 0.6, top + c.H * 0.2],
          ], () => ramp[side * c.rendering.lx > 0 ? RAMP.light : RAMP.base]);
          if (!c.small) grid.line(cx + side * outer - (side > 0 ? 1 : 0), top + c.H * 0.24, cx + (side > 0 ? 1 : -2), top + c.H * 0.53, ramp[RAMP.deep]);
        }
      }
      break;
    case "sailor": {
      const flap = values.topStyle === "sailor-uniform" ? c.palette.tones(values.bottomColor) : accent;
      const stripe = values.topStyle === "sailor-uniform" ? shirt[RAMP.base] : ramp[RAMP.light];
      const outer = layout.shoulderW * 0.41;
      const depth = c.H * (back ? 0.38 : 0.24);
      if (back) {
        sweep(grid, { cx, y: top, rows: Math.round(depth), half: (row) => Math.min(outer, c.half((row + 0.5) / c.H)) },
          (nx, row, x, y) => (row >= Math.round(depth) - 1 - u && row < Math.round(depth) - 1 ? stripe : flap[tone(c.rendering, nx, 0, x, y)]));
        break;
      }
      for (const side of [-1, 1]) {
        polygon(grid, [
          [cx + side * neckHalf * 0.9, top - 1],
          [cx + side * outer, top + layout.slopeRows * 0.5],
          [cx + side * outer, top + depth],
          [cx + side * neckHalf * 0.9, top + depth * 1.05],
          [cx + side * 0.5, top + c.H * 0.4],
        ], () => flap[side * c.rendering.lx > 0 ? RAMP.light : RAMP.base]);
        if (!c.small) {
          const x0 = cx + side * (outer - 1 - u) - (side > 0 ? 1 : 0);
          grid.line(x0, top + layout.slopeRows * 0.5 + 1, x0, top + depth - 1 - u, stripe, u);
          grid.line(x0, top + depth - 1 - u, cx + side * neckHalf * 0.8, top + depth - u, stripe, u);
        }
      }
      break;
    }
    case "cross": {
      if (back) {
        band(rise * 0.5, 1, () => accent[RAMP.base]);
        break;
      }
      const width = Math.max(1, Math.round(layout.shoulderW * 0.07));
      const end = c.H * 0.52;
      // Right side first, so the left panel wraps over it.
      for (const side of [1, -1]) {
        const steps = Math.round(end);
        for (let i = -1; i <= steps; i++) {
          const x = cx + side * lerp(neckHalf * 1.05, -neckHalf * 0.7, i / steps) - (side > 0 ? 0 : width);
          for (let k = 0; k < width; k++)
            grid.set(x + k, top + i, accent[side * c.rendering.lx > 0 ? RAMP.light : RAMP.base]);
          onto(grid, side > 0 ? x + width : x - 1, top + i, ramp[RAMP.deep]);
        }
      }
      break;
    }
    default:
      break;
  }
}

const FRONT = {
  buttons(c) {
    const from = c.recipe.open || resolvedCollar(c.values) === "v-neck" ? 0.42 : 0.24;
    const x = c.recipe.open ? c.cx + Math.round(c.recipe.open * c.layout.chestW * 0.5) : c.cx;
    if (!c.recipe.open) ontoRect(c.grid, c.cx - 1, c.y(from - 0.04), 1, c.y(c.recipe.hem) - c.y(from - 0.04), c.ramp[RAMP.shadow]);
    const step = Math.max(3 * c.u, Math.round(c.H * 0.17));
    for (let y = c.y(from); y < c.y(c.recipe.hem) - 1; y += step) ontoRect(c.grid, x, y, c.u, c.u, c.accent[RAMP.light]);
  },
  studs(c) {
    for (let y = c.y(0.3); y < c.y(0.6); y += Math.max(2, 3 * c.u)) ontoRect(c.grid, c.cx, y, c.u, c.u, c.accent[RAMP.base]);
  },
  pocket(c) {
    if (c.small) return;
    const w = Math.max(3, Math.round(c.layout.chestW * 0.17));
    const x = c.cx + Math.round(c.layout.chestW * 0.18);
    const y = c.y(0.4);
    ontoRect(c.grid, x, y, w, 1, c.ramp[RAMP.deep]);
    if (c.rendering.highDetail) ontoRect(c.grid, x, y + 1, w, Math.max(2, Math.round(c.H * 0.1)), c.ramp[RAMP.shadow]);
    if (c.values.topStyle === "blazer") ontoRect(c.grid, x + 1, y - c.u, Math.max(1, w - 2), c.u, c.accent[RAMP.light]);
  },
  "button-pair"(c) {
    ontoRect(c.grid, c.cx, c.y(0.62), c.u, c.u, c.accent[RAMP.light]);
    ontoRect(c.grid, c.cx, c.y(0.78), c.u, c.u, c.accent[RAMP.light]);
    ontoRect(c.grid, c.cx - 1, c.y(0.54), 1, c.y(1) - c.y(0.54), c.ramp[RAMP.deep]);
  },
  "double-buttons"(c) {
    const gap = Math.max(2, Math.round(c.layout.chestW * 0.15));
    const base = c.recipe.open ? Math.round(c.recipe.open * c.layout.chestW * 0.5) : 0;
    for (let y = c.y(0.3); y < c.y(0.95); y += Math.max(3, Math.round(c.H * 0.19)))
      for (const side of [-1, 1])
        ontoRect(c.grid, c.cx + side * (base + gap) - (side > 0 ? c.u : 0), y, c.u, c.u, c.accent[RAMP.light]);
    if (!c.recipe.open) ontoRect(c.grid, c.cx + gap + c.u, c.y(0.1), 1, c.y(0.74) - c.y(0.1), c.ramp[RAMP.shadow]);
  },
  zip(c) {
    for (let y = c.y(0.02); y < c.y(c.recipe.hem); y++) onto(c.grid, c.cx - 1, y, (y - c.top) % 2 ? c.shirt[RAMP.shadow] : c.ramp[RAMP.deep]);
    ontoRect(c.grid, c.cx - 1, c.y(0.12), c.u, 2 * c.u, c.accent[RAMP.light]);
  },
  "zip-edge"(c) {
    const reach = Math.round(c.recipe.open * c.layout.chestW * 0.5);
    for (let y = c.y(0.22); y < c.y(c.recipe.hem); y++) {
      onto(c.grid, c.cx - reach - 1, y, c.ramp[RAMP.deep]);
      onto(c.grid, c.cx + reach, y, c.ramp[RAMP.deep]);
      if ((y - c.top) % (2 * c.u) === 0) onto(c.grid, c.cx + reach, y, c.accent[RAMP.light]);
    }
  },
  tie(c) {
    const w = Math.max(1, Math.round(c.layout.neckW * 0.12));
    const y0 = c.y(0.08);
    const y1 = c.y(0.52);
    for (let y = y0; y < y1; y++) {
      const t = (y - y0) / Math.max(1, y1 - y0);
      const half = t < 0.14 ? w + 0.5 : Math.max(1, w * (0.6 + t * 0.9));
      for (let x = Math.round(c.cx - half); x < Math.round(c.cx + half); x++) c.grid.set(x, y, c.accent[x < c.cx ? RAMP.base : RAMP.shadow]);
    }
  },
  bowtie(c) {
    const w = Math.max(2, Math.round(c.layout.neckW * 0.42));
    const y = c.y(0.09);
    for (const side of [-1, 1])
      polygon(c.grid, [[c.cx, y + 0.5], [c.cx + side * w, y - w * 0.45], [c.cx + side * w, y + 1 + w * 0.45]], c.accent[side * c.rendering.lx > 0 ? RAMP.light : RAMP.shadow]);
    c.grid.rect(c.cx - 1, y, 2, Math.max(1, c.u), c.accent[RAMP.deep]);
  },
  vest(c) {
    const dark = c.palette.tones(c.values.bottomColor);
    for (let y = c.y(0.3); y < c.y(0.74); y++)
      for (let x = c.cx - Math.round(c.layout.neckW * 0.4); x < c.cx + Math.round(c.layout.neckW * 0.4); x++)
        if (c.shirt.includes(c.grid.get(x, y))) c.grid.set(x, y, dark[RAMP.base]);
  },
  "vest-points"(c) {
    const y = c.y(c.recipe.hem);
    for (const side of [-1, 1])
      polygon(c.grid, [[c.cx, y - 1], [c.cx + side * c.layout.waistW * 0.3, y - 1], [c.cx + side * c.layout.waistW * 0.12, y + c.H * 0.09]], c.ramp[RAMP.shadow]);
  },
  ruffle(c) {
    for (let y = c.y(0.14); y < c.y(0.7); y++) {
      const wave = (y - c.top) % 3 === 0 ? 2 : 1;
      ontoRect(c.grid, c.cx - wave * c.u, y, wave * 2 * c.u, 1, (y - c.top) % 3 === 0 ? c.ramp[RAMP.highlight] : c.ramp[RAMP.shadow]);
    }
  },
  jabot(c) {
    const rows = Math.max(3, Math.round(c.H * 0.32));
    sweep(c.grid, { cx: c.cx, y: c.y(0.04), rows, half: (row) => Math.max(1, c.layout.neckW * (0.2 + (row / rows) * 0.26) + (row % 3 === 0 ? 0.8 : 0)) },
      (nx, row, x, y) => c.shirt[row % 3 === 2 ? RAMP.shadow : tone(c.rendering, nx, 0, x, y)]);
    gem(c.grid, c.cx - Math.ceil(c.u / 2), c.y(0.05), Math.max(1, c.u + (c.small ? 0 : 1)), c.accent);
  },
  bow(c) {
    const w = Math.max(2, Math.round(c.layout.shoulderW * 0.15));
    const y = c.y(0.13);
    for (const side of [-1, 1]) {
      polygon(c.grid, [[c.cx, y], [c.cx + side * w, y - w * 0.5], [c.cx + side * w, y + w * 0.6]], c.accent[side * c.rendering.lx > 0 ? RAMP.light : RAMP.base]);
      c.grid.line(c.cx + (side > 0 ? 0 : -1), y + 1, c.cx + side * w * 0.5, y + w * 1.3, c.accent[RAMP.shadow], c.u);
    }
    c.grid.rect(c.cx - 1, y - 1, 2, 2, c.accent[RAMP.deep]);
  },
  "big-bow"(c) {
    const w = Math.max(3, Math.round(c.layout.shoulderW * 0.27));
    const y = c.y(0.27);
    for (const side of [-1, 1]) {
      polygon(c.grid, [[c.cx, y], [c.cx + side * w, y - w * 0.52], [c.cx + side * w * 1.05, y + w * 0.5]], (nx) => c.accent[Math.abs(nx) > 0.7 ? RAMP.light : side * c.rendering.lx > 0 ? RAMP.base : RAMP.shadow]);
      polygon(c.grid, [[c.cx, y + 1], [c.cx + side * w * 0.65, y + w * 1.35], [c.cx + side * w * 0.2, y + w * 1.2]], c.accent[RAMP.shadow]);
    }
    const size = Math.max(2, Math.round(c.layout.shoulderW * 0.09));
    gem(c.grid, c.cx - Math.floor(size / 2), y - Math.floor(size / 2), size, c.palette.tones(c.values.irisColor));
  },
  strings(c) {
    for (const side of [-1, 1]) {
      const x = c.cx + side * Math.max(1, Math.round(c.layout.neckW * 0.26)) - (side > 0 ? 1 : 0);
      ontoRect(c.grid, x, c.y(0.12), c.u, Math.max(2, Math.round(c.H * 0.2)), c.shirt[RAMP.base]);
      onto(c.grid, x, c.y(0.12) + Math.max(2, Math.round(c.H * 0.2)), c.accent[RAMP.base]);
    }
  },
  pouch(c) {
    const w = c.layout.waistW * 0.34;
    const y0 = c.y(0.62);
    const y1 = c.y(0.88);
    for (let y = y0; y <= y1; y++) {
      const reach = Math.round(w * (0.66 + 0.34 * Math.min(1, (y - y0) / Math.max(1, (y1 - y0) * 0.6))));
      onto(c.grid, c.cx - reach - 1, y, c.ramp[RAMP.deep]);
      onto(c.grid, c.cx + reach, y, c.ramp[RAMP.deep]);
      if (y === y0) ontoRect(c.grid, c.cx - reach, y, reach * 2, 1, c.ramp[RAMP.deep]);
    }
  },
  cable(c) {
    if (c.small) return;
    for (const offset of [-0.24, 0, 0.24]) {
      const x = c.cx + Math.round(offset * c.layout.chestW);
      for (let y = c.y(0.14); y < c.y(0.88); y++) {
        const phase = Math.floor((y - c.top) / c.u) % 4;
        onto(c.grid, x + (phase < 2 ? 0 : -1), y, c.ramp[phase % 2 ? RAMP.deep : RAMP.light]);
      }
    }
  },
  straps(c) {
    const leather = c.palette.fixedRamp("leather");
    const w = Math.max(1, Math.round(c.layout.shoulderW * 0.06));
    for (let y = c.y(0.06); y < c.y(0.94); y++) {
      const t = (y - c.top) / c.H;
      const x = c.cx + Math.round(lerp(-0.32, 0.34, t) * c.layout.chestW);
      for (let k = 0; k < w; k++) onto(c.grid, x + k, y, leather[k === 0 ? RAMP.light : RAMP.base]);
      onto(c.grid, x + w, y, leather[RAMP.outline]);
    }
    gem(c.grid, c.cx - 1, c.y(0.44), Math.max(1, w), c.palette.fixedRamp("gold"));
  },
  pouches(c) {
    const leather = c.palette.fixedRamp("leather");
    const y = c.y(0.84);
    const reach = Math.round(c.half(0.84));
    ontoRect(c.grid, c.cx - reach, y, reach * 2, Math.max(1, Math.round(c.H * 0.06)), leather[RAMP.base]);
    const size = Math.max(2, Math.round(c.layout.hipW * 0.17));
    c.grid.rect(c.cx - reach - 1, y, size, size + 1, leather[RAMP.light]);
    c.grid.rect(c.cx - reach - 1, y + Math.ceil(size / 2), size, 1, leather[RAMP.deep]);
  },
  epaulettes(c) {
    const gold = c.accent;
    const w = Math.max(2, Math.round(c.layout.shoulderW * 0.17));
    for (const side of [-1, 1]) {
      const x = side < 0 ? c.cx - Math.round(c.layout.shoulderW / 2) - 1 : c.cx + Math.round(c.layout.shoulderW / 2) + 1 - w;
      const y = c.top + Math.round(c.layout.slopeRows * 0.55);
      c.grid.rect(x, y, w, Math.max(1, c.u), gold[RAMP.light]);
      for (let i = 0; i < w; i++) c.grid.rect(x + i, y + c.u, 1, i % 2 ? c.u : c.u + 1, gold[i % 2 ? RAMP.shadow : RAMP.base]);
    }
  },
  cord(c) {
    if (c.values.topStyle === "haori") {
      const y = c.y(0.4);
      const reach = Math.round(c.recipe.open * c.layout.chestW * 0.5);
      ontoRect(c.grid, c.cx - reach, y, reach * 2, c.u, c.accent[RAMP.light]);
      ontoRect(c.grid, c.cx - 1, y, 2, Math.max(2, Math.round(c.H * 0.14)), c.accent[RAMP.base]);
      return;
    }
    const span = c.layout.chestW * 0.4;
    for (let i = 0; i <= span; i++)
      onto(c.grid, c.cx - span + i, c.y(0.16) + Math.round(Math.sin((i / span) * Math.PI) * c.H * 0.14), c.accent[RAMP.light]);
  },
  sash(c) {
    const w = Math.max(2, Math.round(c.layout.shoulderW * 0.13));
    for (let y = c.y(0.06); y < c.y(1); y++) {
      const x = c.cx + Math.round(lerp(0.36, -0.36, (y - c.top) / c.H) * c.layout.chestW);
      for (let k = 0; k < w; k++) onto(c.grid, x + k, y, c.accent[k === 0 ? RAMP.light : k === w - 1 ? RAMP.shadow : RAMP.base]);
    }
  },
  lacing(c) {
    for (let i = 0; i < (c.small ? 1 : 3); i++) {
      const y = c.y(0.12 + i * 0.08);
      const w = Math.max(1, Math.round(c.layout.neckW * (0.42 - i * 0.12)));
      c.grid.line(c.cx - w, y, c.cx + w - 1, y + c.u, c.accent[RAMP.light]);
    }
  },
  "corset-lace"(c) {
    const w = Math.max(1, Math.round(c.layout.waistW * 0.1));
    for (let y = c.y(0.34); y < c.y(0.9); y++) {
      const phase = Math.floor((y - c.top) / c.u) % 4;
      onto(c.grid, c.cx - w - 1, y, c.ramp[RAMP.deep]);
      onto(c.grid, c.cx + w, y, c.ramp[RAMP.deep]);
      const offset = phase < 2 ? phase : 4 - phase;
      onto(c.grid, c.cx - w + Math.min(w * 2 - 1, offset * w), y, c.accent[RAMP.light]);
      onto(c.grid, c.cx + w - 1 - Math.min(w * 2 - 1, offset * w), y, c.accent[RAMP.base]);
    }
  },
  boning(c) {
    if (c.small) return;
    for (const side of [-1, 1])
      for (let y = c.y(0.3); y < c.y(0.92); y++) {
        const t = (y - c.top) / c.H;
        onto(c.grid, c.cx + Math.round(side * c.half(t) * 0.58), y, c.ramp[RAMP.shadow]);
      }
    const reach = Math.round(c.half(0.27));
    for (let i = -reach; i < reach; i++) onto(c.grid, c.cx + i, c.y(0.26) + (Math.abs(i) % 3 === 0 ? 1 : 0), c.shirt[RAMP.light]);
  },
  quilt(c) {
    const size = 4 * c.u;
    for (let y = c.y(0.2); y < c.y(1) + 2; y++)
      for (let x = 0; x < c.grid.width; x++) {
        if (c.grid.get(x, y) < 0) continue;
        const a = patternMod(x - c.cx + (y - c.top), size);
        const b = patternMod(x - c.cx - (y - c.top), size);
        if (a === 0 && b === 0) onto(c.grid, x, y, c.accent[RAMP.light]);
        else if (a === 0 || b === 0) onto(c.grid, x, y, c.ramp[RAMP.shadow]);
      }
  },
  emblem(c) {
    const half = Math.round(c.layout.chestW * 0.3);
    const mail = c.palette.tones(materialColor(c.values.topColor, "metal"));
    // Mail shows outside the cloth panel.
    for (let row = 1; row < c.H; row++)
      for (let x = 0; x < c.grid.width; x++) {
        if (Math.abs(x + 0.5 - c.cx) < half || c.grid.get(x, c.top + row) < 0) continue;
        onto(c.grid, x, c.top + row, mail[(x + row) % 2 ? RAMP.shadow : RAMP.light]);
      }
    const size = Math.max(2, Math.round(c.H * 0.13));
    const y = c.y(0.4);
    ontoRect(c.grid, c.cx - Math.ceil(size / 3), y - size, Math.ceil(size / 3) * 2, size * 2, c.accent[RAMP.base]);
    ontoRect(c.grid, c.cx - size, y - Math.ceil(size / 2), size * 2, Math.max(1, Math.ceil(size / 1.6)), c.accent[RAMP.light]);
  },
  bib(c) {
    const denim = c.palette.tones(c.values.bottomColor);
    const w = Math.round(c.layout.chestW * 0.3);
    for (let y = c.y(0.34); y < c.y(0.82); y++)
      for (let x = c.cx - w; x < c.cx + w; x++) c.grid.set(x, y, denim[y === c.y(0.34) ? RAMP.light : tone(c.rendering, (x + 0.5 - c.cx) / w, 0, x, y)]);
    const strap = Math.max(1, Math.round(c.layout.shoulderW * 0.07));
    for (const side of [-1, 1]) {
      const x = side < 0 ? c.cx - w : c.cx + w - strap;
      for (let y = c.top + Math.round(c.layout.slopeRows * 0.5); y < c.y(0.36); y++) ontoRect(c.grid, x, y, strap, 1, denim[RAMP.base]);
      c.grid.rect(x, c.y(0.35), strap, Math.max(1, c.u), c.accent[RAMP.light]);
    }
    if (!c.small) ontoRect(c.grid, c.cx - Math.round(w * 0.5), c.y(0.5), Math.round(w), 1, denim[RAMP.deep]);
  },
  "side-stripe"(c) {
    for (let y = c.y(0.1); y < c.y(c.recipe.hem); y++)
      for (const side of [-1, 1]) {
        const reach = Math.round(c.half((y - c.top) / c.H));
        for (let k = 1; k <= c.u; k++) onto(c.grid, side < 0 ? c.cx - reach + k : c.cx + reach - 1 - k, y, c.accent[RAMP.light]);
      }
    const y = c.y(0.3);
    const reach = Math.round(c.half(0.3));
    ontoRect(c.grid, c.cx - reach + 1, y, reach * 2 - 2, Math.max(1, c.u), c.accent[RAMP.base]);
  },
  graphic(c) {
    const s = Math.max(2, Math.round(c.layout.chestW * 0.2));
    const y = c.y(0.34);
    polygon(c.grid, [[c.cx, y - s * 0.5], [c.cx + s, y + s], [c.cx - s, y + s]], c.accent[RAMP.base]);
    if (!c.small) polygon(c.grid, [[c.cx, y + s * 0.3], [c.cx + s * 0.4, y + s], [c.cx - s * 0.4, y + s]], c.ramp[RAMP.deep]);
    ontoRect(c.grid, c.cx - s, y + s + c.u, s * 2, c.u, c.accent[RAMP.light]);
  },
  "sash-waist"(c) {
    const h = Math.max(1, Math.round(c.H * 0.13));
    const reach = Math.round(c.half(0.66)) + 1;
    ontoRect(c.grid, c.cx - reach, c.y(0.62), reach * 2, h, c.accent[RAMP.base]);
    ontoRect(c.grid, c.cx - reach, c.y(0.62) + h - 1, reach * 2, 1, c.accent[RAMP.shadow]);
  },
  "apron-top"(c) {
    const w = Math.round(c.layout.chestW * 0.27);
    for (let y = c.y(0.24); y < c.y(1) + 2; y++)
      for (let x = c.cx - w; x < c.cx + w; x++) onto(c.grid, x, y, c.shirt[x === c.cx - w || x === c.cx + w - 1 ? RAMP.shadow : RAMP.base]);
    const reach = Math.round(c.half(0.66)) + 1;
    ontoRect(c.grid, c.cx - reach, c.y(0.68), reach * 2, Math.max(1, c.u), c.accent[RAMP.shadow]);
  },
  stole(c) {
    const w = Math.max(1, Math.round(c.layout.shoulderW * 0.08));
    for (const side of [-1, 1])
      for (let y = c.y(0.5); y < c.y(1) + 2; y++)
        for (let k = 0; k < w; k++)
          onto(c.grid, side < 0 ? c.cx - w - 1 + k : c.cx + 1 + k, y, c.accent[(y - c.top) % (5 * c.u) === 0 ? RAMP.deep : k === 0 ? RAMP.light : RAMP.base]);
  },
  obi(c) {
    const h = Math.max(2, Math.round(c.H * 0.27));
    const reach = Math.round(c.half(0.66)) + 1;
    c.grid.rect(c.cx - reach, c.y(0.54), reach * 2, h, c.accent[RAMP.base]);
    c.grid.rect(c.cx - reach, c.y(0.54), reach * 2, 1, c.accent[RAMP.light]);
    c.grid.rect(c.cx - reach, c.y(0.54) + Math.floor(h / 2), reach * 2, Math.max(1, c.u), c.shirt[RAMP.base]);
    c.grid.rect(c.cx - reach, c.y(0.54) + h - 1, reach * 2, 1, c.accent[RAMP.deep]);
  },
  cuirass(c) {
    const { grid, cx, ramp, layout } = c;
    const chest = Math.round(layout.chestW * 0.42);
    for (let y = c.y(0.08); y < c.y(0.6); y++) onto(grid, cx, y, ramp[RAMP.deep]);
    for (let y = c.y(0.1); y < c.y(0.56); y++) onto(grid, cx - 1, y, ramp[RAMP.specular]);
    for (let i = 0; i <= chest; i++) {
      const y = c.y(0.46) + Math.round(bump(i / chest, 0.5, 0.45) * c.H * 0.08);
      for (const x of [cx - 1 - i, cx + i]) {
        onto(grid, x, y, ramp[RAMP.deep]);
        onto(grid, x, y + 1, ramp[RAMP.highlight]);
      }
    }
    for (const t of c.small ? [0.7] : [0.62, 0.74]) {
      const reach = Math.round(c.half(t));
      ontoRect(grid, cx - reach, c.y(t), reach * 2, 1, ramp[RAMP.deep]);
    }
    const size = Math.max(1, Math.round(layout.chestW * 0.08));
    gem(grid, cx - Math.ceil(size / 2), c.y(0.22), size, c.accent);
  },
  circuit(c) {
    const glow = c.accent;
    for (const side of [-1, 1]) {
      const inner = cx(side, 0.13);
      const outer = cx(side, 0.34);
      ontoRect(c.grid, inner, c.y(0.08), c.u, c.y(0.44) - c.y(0.08), glow[RAMP.light]);
      for (let i = 0; Math.abs(i) <= Math.abs(outer - inner); i += side) onto(c.grid, inner + i, c.y(0.44) + Math.round(Math.abs(i) * 0.5), glow[RAMP.base]);
      ontoRect(c.grid, outer, c.y(0.52), c.u, c.y(0.94) - c.y(0.52), glow[RAMP.light]);
      ontoRect(c.grid, Math.min(outer, outer - side * 3), c.y(0.3), 3, 1, c.ramp[RAMP.deep]);
    }
    function cx(side, amount) {
      return c.cx + Math.round(side * amount * c.layout.chestW) - (side > 0 ? 1 : 0);
    }
  },
  core(c) {
    const size = Math.max(2, Math.round(c.layout.chestW * 0.15));
    c.grid.rect(c.cx - Math.floor(size / 2) - 1, c.y(0.24) - 1, size + 2, size + 2, c.ramp[RAMP.outline]);
    gem(c.grid, c.cx - Math.floor(size / 2), c.y(0.24), size, c.accent);
  },
};
const BACK_VISIBLE = new Set(["epaulettes", "quilt", "emblem", "side-stripe", "sash-waist", "obi", "sash"]);

function paintBelt(c) {
  const style = resolvedBelt(c.values);
  if (style === "none") return;
  const leather = c.values.accessoryColor && style === "chain" ? c.palette.tones(c.values.accentColor) : c.palette.fixedRamp("leather");
  const at = (t, h, ramp) => {
    const reach = Math.round(c.half(t)) + (c.small ? 0 : 1);
    c.grid.rect(c.cx - reach, c.y(t), reach * 2, h, ramp[RAMP.base]);
    c.grid.rect(c.cx - reach, c.y(t) + h - 1, reach * 2, 1, ramp[RAMP.deep]);
    return reach;
  };
  const h = Math.max(1, Math.round(c.H * 0.08));
  const y = c.y(0.74);
  if (style === "sash") {
    at(0.7, Math.max(2, h * 2), c.accent);
    c.grid.rect(c.cx + Math.round(c.layout.waistW * 0.2), c.y(0.76), Math.max(1, h), Math.round(c.H * 0.3), c.accent[RAMP.shadow]);
    return;
  }
  if (style === "chain") {
    const reach = Math.round(c.half(0.78));
    for (let i = -reach; i < reach; i++)
      if ((i + reach) % 3 !== 2) c.grid.set(c.cx + i, c.y(0.76) + Math.round((1 - (i / reach) ** 2) * c.H * 0.08), c.accent[(i + reach) % 3 ? RAMP.shadow : RAMP.highlight]);
    return;
  }
  at(0.74, h, leather);
  if (style === "double") at(0.88, h, leather);
  const buckle = Math.max(1, h);
  c.grid.rect(c.cx - buckle, y, buckle * 2, h, c.accent[RAMP.light]);
  if (h > 1) c.grid.rect(c.cx - buckle + 1, y + 1, Math.max(1, buckle * 2 - 2), Math.max(1, h - 2), leather[RAMP.deep]);
}

function paintChestArmor(c) {
  const kind = c.values.chestArmor;
  if (!kind || kind === "none") return;
  const metal = c.palette.tones(materialColor(c.values.topColor, "metal"));
  const from = 0.12;
  const to = kind === "robe-trim" ? 1 : 0.6;
  const half = (t) => torsoHalf(c.layout, Math.max(t, 0.2)) * 0.86;
  if (kind === "robe-trim") {
    for (let y = c.y(0.02); y < c.y(1) + 1; y++) {
      const t = (y - c.top) / c.H;
      const x = Math.round(lerp(c.layout.neckW * 0.6, c.layout.waistW * 0.16, smooth(t * 1.6)));
      for (let k = 0; k <= c.u; k++) {
        onto(c.grid, c.cx - x - 1 - k, y, c.accent[k ? RAMP.shadow : RAMP.light]);
        onto(c.grid, c.cx + x + k, y, c.accent[k ? RAMP.shadow : RAMP.base]);
      }
    }
    return;
  }
  const y0 = c.y(from);
  sweep(
    c.grid,
    { cx: c.cx, y: y0, rows: c.y(to) - y0, half: (row) => half(from + row / c.H) * (row / c.H > 0.36 ? 1 - (row / c.H - 0.36) * 1.4 : 1) },
    (nx, row, x, y, i, width) => {
      if (row === 0 || i === 0 || i === width - 1) return c.accent[RAMP.base];
      if (kind === "scale") {
        const size = 2 * c.u + 1;
        const stagger = Math.floor(row / size) % 2 ? Math.floor(size / 2) : 0;
        const edge = row % size === size - 1 || patternMod(x + stagger, size) === 0;
        return metal[edge ? RAMP.deep : row % size === 0 ? RAMP.highlight : materialTone("fabric", c.rendering, nx, 0, x, y)];
      }
      if (x === c.cx) return metal[RAMP.deep];
      return metal[materialTone("metal", c.rendering, nx, row * 0.03 - 0.3, x, y)];
    },
  );
}

function paintOuterTorso(c) {
  const coat = OUTER_COATS[c.values.outerwear];
  if (!coat) return;
  const ramp = c.palette.tones(c.values.outerColor);
  const back = c.values.view === "back";
  const ease = coat.ease + (FIT[c.values.fit] ?? 0.12) * 0.5;
  const opening = coat.open * c.layout.chestW;
  const rows = Math.round(c.H * coat.hem) + (coat.hem >= 1 ? 2 : 0);
  sweep(
    c.grid,
    { cx: c.cx, y: c.top, rows, half: (row) => garmentHalf(c.layout, (row + 0.5) / c.H, ease) + 0.8 },
    (nx, row, x, y) => {
      const dx = Math.abs(x + 0.5 - c.cx);
      const t = row / c.H;
      const gap = Math.min(opening, c.layout.neckW * 0.5 + t * opening);
      if (!back && dx < gap) return null;
      if (!back && dx < gap + 1 + (coat.collar === "band" ? c.u : 0)) return coat.collar === "band" ? c.accent[RAMP.base] : ramp[RAMP.deep];
      return ramp[tone(c.rendering, nx, t - 0.4, x, y)];
    },
  );
  if (back || coat.collar === "band") return;
  for (const side of [-1, 1]) {
    const base = c.layout.neckW * 0.5;
    const reach = base + c.layout.shoulderW * (coat.collar === "lapel" ? 0.2 : 0.15);
    const depth = c.H * (coat.collar === "lapel" ? 0.44 : 0.26);
    polygon(c.grid, [[c.cx + side * base * 0.8, c.top - 1], [c.cx + side * reach, c.top + depth * 0.36], [c.cx + side * (base + 1), c.top + depth]],
      ramp[side * c.rendering.lx > 0 ? RAMP.highlight : RAMP.light]);
  }
}

function paintNeckwear(c) {
  if (c.values.scarf !== "neckerchief" || c.values.view === "back") return;
  const ramp = c.palette.tones(c.values.scarfColor);
  const w = Math.max(2, Math.round(c.layout.neckW * 0.62));
  const y = c.y(resolvedCollar(c.values) === "sailor" ? 0.3 : 0.08);
  if (resolvedCollar(c.values) !== "sailor")
    polygon(c.grid, [[c.cx - w * 1.25, c.top - 1], [c.cx + w * 1.25, c.top - 1], [c.cx + 0.5, y + w * 0.9]], (nx) => ramp[nx * c.rendering.lx > 0.1 ? RAMP.light : RAMP.base]);
  const knot = Math.max(1, Math.round(w * 0.3));
  for (const side of [-1, 1])
    polygon(c.grid, [[c.cx, y + knot], [c.cx + side * w * 0.95, y + w * 1.5], [c.cx + side * w * 0.2, y + w * 1.75]], ramp[side * c.rendering.lx > 0 ? RAMP.base : RAMP.shadow]);
  c.grid.rect(c.cx - knot, y, knot * 2, Math.max(1, knot + 1), ramp[RAMP.light]);
  c.grid.rect(c.cx - knot, y + Math.max(1, knot), knot * 2, 1, ramp[RAMP.deep]);
}

export function paintTorsoClothing(grid, layout, frame, values, palette, rendering) {
  const c = torsoContext(grid, layout, frame, values, palette, rendering);
  paintBottomsOnTorso(c);
  if (c.recipe.bust) {
    // The corset sits over a soft off-shoulder blouse.
    sweep(grid, { cx: c.cx, y: c.y(0.17), rows: Math.round(c.H * 0.24), half: (row) => garmentHalf(layout, 0.2 + row / c.H, 0.1) },
      (nx, row, x, y) => c.shirt[row === 0 ? RAMP.light : tone(rendering, nx, 0, x, y)]);
  }
  paintBodice(c);
  for (const detail of c.recipe.front)
    if (values.view !== "back" || BACK_VISIBLE.has(detail)) FRONT[detail]?.(c);
  if (c.recipe.sleeveFrom === "shirt" && !c.recipe.bust)
    for (const side of [-1, 1]) {
      // Armholes: the shirt shows outside the vest at the shoulder.
      const reach = Math.round(c.half(0.16));
      for (let y = c.y(0.04); y < c.y(0.4); y++) onto(grid, side < 0 ? c.cx - reach : c.cx + reach - 1, y, c.shirt[RAMP.base]);
    }
  paintCollar(c);
  paintChestArmor(c);
  paintBelt(c);
  paintOuterTorso(c);
  paintNeckwear(c);
}

// ---------------------------------------------------------------------------
// Sleeves, shoulders and hands
// ---------------------------------------------------------------------------

function sleeveCut(values) {
  const recipe = topRecipe(values);
  const chosen = values.sleeveStyle || "auto";
  const kind = values.topStyle === "none" ? "none" : chosen === "auto" ? recipe.sleeve : SLEEVE_ALIASES[chosen] || chosen;
  return kind;
}

// Every cut covers one continuous range of the whole arm, so a short sleeve is
// short once instead of repeating on the upper arm and the forearm.
function sleeveShape(kind, base, thickness, ease, layout) {
  const body = (s) => base(s) * (1.08 + ease * 0.62) + 0.25;
  const T = thickness;
  switch (kind) {
    case "none":
      return null;
    case "short":
      return { to: 0.4 + ease * 0.1, half: (s) => body(s) + T * 0.07 + s * T * 0.16 };
    case "elbow":
      return { to: 0.56, half: (s) => body(s) + s * T * 0.18 };
    case "drop":
      return { to: 0.58, half: (s) => body(s) + T * 0.16 + s * T * 0.26 };
    case "rolled":
      return { to: 0.56, half: (s) => body(s) + (s > 0.46 ? T * 0.14 : 0), roll: true };
    case "puff":
      return { to: 0.38, half: (s) => body(s) + T * 0.62 * Math.sin(clamp(s / 0.36, 0, 1) * Math.PI) ** 0.7, gather: true };
    case "puff-long":
      return { to: 0.97, half: (s) => body(s) + (s < 0.36 ? T * 0.5 * Math.sin((s / 0.36) * Math.PI) : 0) + T * 0.34 * bump(s, 0.82, 0.1), gather: true };
    case "bell":
      return { to: 0.95, half: (s) => body(s) + T * 1.05 * smooth((s - 0.42) / 0.55) };
    case "wide":
      return { to: 0.95, half: (s) => body(s) + T * (0.1 + 0.95 * smooth((s - 0.2) / 0.75)) };
    case "kimono":
      return { to: 0.84, half: (s) => body(s) + T * (0.14 + 1.15 * smooth((s - 0.08) / 0.5)), square: true };
    case "off-shoulder":
      return { from: 0.16, to: 0.62, half: (s) => body(s) + T * 0.5 * Math.sin(clamp((s - 0.14) / 0.48, 0, 1) * Math.PI) ** 0.8, gather: true };
    case "mail":
      return { to: 0.72, half: (s) => body(s) + T * 0.04, mail: true };
    case "plate":
      return { to: 0.98, half: (s) => body(s) + T * (0.08 + 0.16 * bump(s, 0.5, 0.06) + 0.14 * bump(s, 0.08, 0.1)), plate: true };
    default:
      return { to: 0.965, half: (s) => body(s) + (layout.arm.thickness < 3 ? 0 : 0.1) };
  }
}

function paintSleeve(grid, layout, frame, palette, rendering, { shape, ramp, kind, accent, pattern, cuff, shirt, stripe }) {
  const cuffFrom = shape.to - (cuff === "wide" ? 0.14 : cuff === "none" ? 0 : 0.075);
  const unit = rendering.unit;
  const metal = shape.plate;
  limbSweep(grid, frame, { from: shape.from || 0, to: shape.to, half: shape.half }, (nx, s, x, y, i, width) => {
    const local = y - frame.top + frame.start;
    const slot = materialTone(metal ? "metal" : kind, rendering, nx, s < 0.08 ? -0.5 : 0.08, x, y);
    if (s >= cuffFrom && cuff !== "none" && !shape.mail && !metal) {
      switch (cuff) {
        case "rib":
          return ramp[i % 2 ? RAMP.shadow : slot];
        case "white":
        case "fur":
          return shirt[cuff === "fur" && (x + y) % 3 === 0 ? RAMP.shadow : tone(rendering, nx)];
        case "frill":
          return shirt[(i + local) % 3 === 0 ? RAMP.shadow : tone(rendering, nx)];
        case "stripe":
        case "trim":
        case "wide":
        case "glow":
          return accent[cuff === "glow" ? RAMP.light : tone(rendering, nx)];
        default:
          return ramp[Math.max(RAMP.deep, slot - 1)];
      }
    }
    if (shape.mail) return ramp[(x + local) % 2 ? RAMP.shadow : Math.min(RAMP.highlight, slot + 1)];
    if (metal) {
      if (Math.abs(s - 0.5) < 0.035) return accent[slot];
      const plate = local % Math.max(4, 5 * unit);
      if (frame.total > 14 && plate === 0 && s > 0.12) return ramp[RAMP.deep];
      return ramp[slot];
    }
    if (shape.roll && s > 0.45 && s < 0.48) return ramp[RAMP.deep];
    if (stripe && Math.abs(nx - frame.sign * 0.42) < 1.2 / width + 0.08) return accent[RAMP.light];
    if (shape.gather && s > 0.3 && s < 0.4 && i % 2) return ramp[RAMP.shadow];
    return patterned(slot, ramp, accent, pattern, x - frame.cx, local, unit);
  });
  // A crease at the inner elbow gives long sleeves some weight.
  if (!metal && shape.to > 0.7 && frame.segment === "fore" && layout.arm.thickness > 5 && !rendering.flat) {
    const reach = Math.round(shape.half(0.55) * 0.7);
    for (let i = 0; i < reach; i++) onto(grid, frame.cx - frame.sign * (Math.round(shape.half(0.55)) - i) - (frame.sign > 0 ? 0 : 1), frame.top + 1 + Math.round(i * 0.4), ramp[RAMP.shadow]);
  }
}

export function paintArmClothing(grid, layout, frame, values, palette, rendering) {
  const recipe = topRecipe(values);
  const accent = palette.tones(values.accentColor);
  const shirt = palette.fixedRamp("shirt");
  const thickness = layout.arm[frame.side].thickness;
  const kind = sleeveCut(values);
  const shape = sleeveShape(kind, frame.half, thickness, easeOf(values, recipe), layout);
  if (shape) {
    const material = topMaterial(values, palette);
    const fromShirt = recipe.sleeveFrom === "shirt";
    paintSleeve(grid, layout, frame, palette, rendering, {
      shape,
      ramp: fromShirt ? shirt : shape.mail ? palette.tones(materialColor(values.topColor, "metal")) : material.ramp,
      kind: fromShirt ? "fabric" : material.kind,
      accent,
      shirt,
      pattern: fromShirt ? "none" : values.topPattern,
      cuff: recipe.cuff,
      stripe: recipe.stripe,
    });
    if (recipe.panels && frame.segment === "upper") {
      const y = frame.top + Math.round(frame.length * 0.45);
      ontoRect(grid, 0, y, grid.width, rendering.unit, accent[RAMP.light]);
    }
  }
  paintGloveCuff(grid, layout, frame, values, palette, rendering, shape);
  const coat = OUTER_COATS[values.outerwear];
  if (coat) {
    const outer = sleeveShape(coat.sleeve, frame.half, thickness, coat.ease + easeOf(values, recipe) * 0.6, layout);
    paintSleeve(grid, layout, frame, palette, rendering, {
      shape: { ...outer, half: (s) => Math.max(outer.half(s), shape ? shape.half(s) * 0.9 : 0) + 0.3 },
      ramp: palette.tones(values.outerColor),
      kind: "fabric",
      accent,
      shirt,
      pattern: "none",
      cuff: coat.collar === "band" ? "trim" : "band",
    });
  }
  if (frame.segment === "upper") paintShoulderArmor(grid, layout, frame, values, palette, rendering);
}

function paintShoulderArmor(grid, layout, frame, values, palette, rendering) {
  const kind = values.shoulderArmor;
  if (!kind || kind === "none") return;
  const metal = palette.tones(materialColor(values.topColor, "metal"));
  const accent = palette.tones(values.accentColor);
  const T = layout.arm[frame.side].thickness;
  const scale = kind === "light" ? 0.86 : 1.3;
  const width = Math.max(2, T * scale + layout.bodyH * 0.012);
  const height = Math.max(3, Math.round(frame.total * (kind === "light" ? 0.2 : 0.3)));
  const rise = Math.round(T * (kind === "light" ? 0.5 : 0.72));
  const rows = height + rise;
  sweep(
    grid,
    {
      cx: frame.cx + frame.sign * T * (kind === "light" ? 0.06 : 0.2),
      y: frame.top - rise,
      rows,
      side: frame.sign,
      half: (row) => width * Math.sqrt(clamp(1 - ((row + 0.5) / rows - 0.62) ** 2 / 0.42, 0.08, 1)),
    },
    (nx, row, x, y, i, w) => {
      if (row >= rows - Math.max(1, rendering.unit)) return accent[RAMP.base];
      if (kind !== "light" && row === Math.round(rows * 0.55)) return metal[RAMP.deep];
      if (i === w - 1 || i === 0) return metal[RAMP.shadow];
      return metal[materialTone("metal", rendering, nx, row / rows - 0.8, x, y)];
    },
  );
  if (kind === "spiked") {
    const tip = frame.cx + frame.sign * (width + T * 0.9);
    polygon(grid, [[frame.cx + frame.sign * width * 0.5, frame.top - rise + 1], [tip, frame.top - rise - T * 0.8], [frame.cx + frame.sign * width * 1.05, frame.top + height * 0.3]], (nx) => metal[nx * frame.sign > 0.3 ? RAMP.specular : RAMP.light]);
    polygon(grid, [[frame.cx - frame.sign * width * 0.15, frame.top - rise + 2], [frame.cx + frame.sign * width * 0.3, frame.top - rise - T * 0.95], [frame.cx + frame.sign * width * 0.7, frame.top - rise + 2]], metal[RAMP.highlight]);
  }
}

function gloveRamp(values, palette) {
  const metal = ["metal", "gauntlets"].includes(values.gloves);
  return palette.tones(metal ? materialColor(values.gloveColor, "metal") : values.gloveColor);
}

function paintGloveCuff(grid, layout, frame, values, palette, rendering, sleeve) {
  const from = { leather: 0.86, metal: 0.76, silk: 0.56, gauntlets: 0.68, fingerless: 0.88 }[values.gloves];
  if (!from) return;
  const ramp = gloveRamp(values, palette);
  const accent = palette.tones(values.accentColor);
  const over = ["gauntlets", "metal"].includes(values.gloves);
  const T = layout.arm[frame.side].thickness;
  // Cloth gloves tuck under a long sleeve; armoured ones go over it.
  if (!over && sleeve && sleeve.to > from) return;
  limbSweep(
    grid,
    frame,
    {
      from,
      to: 1,
      half: (s) => (over && sleeve ? Math.max(frame.half(s), Math.min(sleeve.half(s), frame.half(s) + T * 0.3)) : frame.half(s)) + 0.5 + (values.gloves === "gauntlets" ? T * 0.42 * (1 - smooth((s - from) / 0.2)) : 0),
    },
    (nx, s, x, y) => {
      if (s < from + 0.045) return over ? accent[RAMP.base] : ramp[RAMP.shadow];
      return ramp[materialTone(over ? "metal" : values.gloves === "silk" ? "silk" : "leather", rendering, nx, 0, x, y)];
    },
  );
}

export function handRamp(values, palette) {
  if (values.gloves === "none" || values.gloves === "fingerless") return palette.tones(values.skinTone);
  return gloveRamp(values, palette);
}

export function paintHandClothing(grid, layout, frame, side, values, palette, rendering) {
  if (values.gloves === "none") return;
  const ramp = gloveRamp(values, palette);
  const length = Math.max(2, Math.round(frame.size * 1.12));
  if (values.gloves === "fingerless") {
    for (let y = frame.top - 1; y < frame.top + Math.max(1, Math.round(length * 0.55)); y++)
      for (let x = 0; x < grid.width; x++)
        onto(grid, x, y, ramp[y === frame.top + Math.round(length * 0.55) - 1 ? RAMP.deep : tone(rendering, (x + 0.5 - frame.cx) / (frame.size * 0.5))]);
    return;
  }
  // Leather shows a stitched wrist seam, silk a bright streak along the hand.
  if (values.gloves === "leather")
    for (let x = 0; x < grid.width; x++) onto(grid, x, frame.top + Math.round(length * 0.14), ramp[RAMP.deep]);
  if (values.gloves === "silk")
    for (let row = Math.round(length * 0.2); row < length * 0.7; row++)
      onto(grid, frame.cx + (rendering.lightFromLeft ? -1 : 0), frame.top + row, ramp[RAMP.highlight]);
  if (["metal", "gauntlets"].includes(values.gloves) && frame.size >= 4) {
    const y = frame.top + Math.round(length * 0.4);
    for (let x = 0; x < grid.width; x++) onto(grid, x, y, ramp[RAMP.deep]);
    onto(grid, frame.cx - 1, y - 1, ramp[RAMP.specular]);
  }
}

// ---------------------------------------------------------------------------
// Legs and feet
// ---------------------------------------------------------------------------

function trouserShape(values, base, thickness) {
  const T = thickness;
  switch (values.bottomStyle) {
    case "pants":
      return { to: 0.97, half: (s) => base(s) * 1.06 + 0.3 + T * 0.13 * smooth((s - 0.3) / 0.6), crease: true };
    case "leggings":
      return { to: 0.985, half: (s) => base(s) + 0.1, sheen: true };
    case "shorts":
      return { to: 0.36, half: (s) => base(s) * 1.06 + 0.4 + T * 0.24 * (s / 0.36), cuff: true };
    case "harem-pants":
      return { to: 0.95, half: (s) => base(s) * 1.02 + T * 0.62 * Math.sin(clamp((s - 0.02) / 0.88, 0, 1) * Math.PI) ** 0.75, gather: true };
    case "greaves":
      return { to: 0.985, half: (s) => base(s) * 1.04 + 0.4, plate: true };
    case "none":
      return { to: 0.17, half: (s) => base(s) + 0.2, under: true };
    default:
      return null;
  }
}

export function paintLegClothing(grid, layout, frame, values, palette, rendering) {
  const T = layout.leg[frame.side].thickness;
  const accent = palette.tones(values.accentColor);
  const unit = rendering.unit;
  paintSocks(grid, layout, frame, values, palette, rendering);
  const shape = trouserShape(values, frame.half, T);
  if (shape) {
    const ramp = shape.under
      ? palette.tones(values.topStyle === "none" ? values.bottomColor : values.topColor)
      : palette.tones(shape.plate ? materialColor(values.bottomColor, "metal") : values.bottomColor);
    limbSweep(grid, frame, { to: shape.to, half: shape.half }, (nx, s, x, y, i, width) => {
      const local = y - frame.top + frame.start;
      if (shape.plate) {
        if (Math.abs(s - 0.5) < 0.05) return accent[materialTone("metal", rendering, nx, 0, x, y)];
        if (local % Math.max(4, 6 * unit) === 0 && s > 0.08) return ramp[RAMP.deep];
        return ramp[materialTone("metal", rendering, nx, 0, x, y)];
      }
      const slot = tone(rendering, nx, 0.05, x, y);
      if (shape.cuff && s > shape.to - 0.05) return ramp[RAMP.shadow];
      if (shape.gather && s > 0.88) return accent[i % 2 ? RAMP.shadow : RAMP.base];
      if (shape.sheen && width > 3 && i === Math.floor(width * (0.5 + rendering.lx * 0.24)) && s > 0.12 && s < 0.8) return ramp[RAMP.light];
      if (topRecipe(values).stripe && nx * frame.sign > 0.5 && nx * frame.sign < 0.9) return accent[RAMP.light];
      return patterned(slot, ramp, accent, shape.under ? "none" : values.bottomPattern, x - frame.cx, local, unit);
    });
    if (shape.crease && T > 5 && !rendering.flat && frame.segment === "shin") {
      const reach = Math.round(shape.half(0.55));
      for (let i = 0; i < reach; i++) onto(grid, frame.cx - reach + i, frame.top + 1 + Math.round(i * 0.35), ramp[RAMP.shadow]);
      if (rendering.highDetail) for (let i = 0; i < reach; i++) onto(grid, frame.cx + reach - 1 - i, frame.top + Math.round(frame.length * 0.72) + Math.round(i * 0.35), ramp[RAMP.shadow]);
    }
  }
  paintLegArmor(grid, layout, frame, values, palette, rendering);
  paintBootShaft(grid, layout, frame, values, palette, rendering, shape);
  paintHemShadow(grid, layout, frame, values, palette);
}

function paintSocks(grid, layout, frame, values, palette, rendering) {
  let from = { short: 0.84, long: 0.54, "thigh-high": 0.24, striped: 0.36 }[values.socks];
  if (!from) return;
  // Socks shorter than a boot would vanish. They fold over its edge instead.
  const boot = { boots: 0.66, greaves: 0.52 }[values.footwear];
  if (boot && from >= boot) from = boot - 0.075;
  const ramp = palette.tones(values.sockColor);
  const accent = palette.tones(values.accentColor);
  limbSweep(grid, frame, { from, to: 1, half: (s) => frame.half(s) + 0.2 + (s < from + 0.05 ? 0.4 : 0) }, (nx, s, x, y) => {
    const local = y - frame.top + frame.start;
    if (values.socks === "striped") return (Math.floor(local / (2 * rendering.unit)) % 2 ? accent : ramp)[tone(rendering, nx, 0, x, y)];
    if (s < from + 0.045) return values.socks === "thigh-high" ? accent[RAMP.base] : ramp[RAMP.shadow];
    return ramp[tone(rendering, nx, 0, x, y)];
  });
}

function paintLegArmor(grid, layout, frame, values, palette, rendering) {
  if (!values.legArmor || values.legArmor === "none") return;
  const metal = palette.tones(materialColor(values.topColor, "metal"));
  const accent = palette.tones(values.accentColor);
  const T = layout.leg[frame.side].thickness;
  const plate = (from, to, extra, trim) =>
    limbSweep(grid, frame, { from, to, half: (s) => frame.half(s) + T * extra + 0.5 }, (nx, s, x, y) => {
      if (trim && s < from + 0.03) return accent[RAMP.light];
      if (Math.abs(nx) < 0.12) return metal[RAMP.specular];
      return metal[materialTone("metal", rendering, nx, 0, x, y)];
    });
  if (values.legArmor === "plates") {
    plate(0.06, 0.2, 0.2, true);
    plate(0.22, 0.38, 0.16, true);
  }
  plate(0.56, 0.95, 0.12, true);
  plate(0.45, 0.56, 0.24, false);
}

function paintBootShaft(grid, layout, frame, values, palette, rendering, trousers) {
  const from = { boots: 0.66, greaves: 0.52 }[values.footwear];
  if (!from) return;
  const metal = values.footwear === "greaves";
  const ramp = palette.tones(metal ? materialColor(values.shoeColor, "metal") : values.shoeColor);
  const accent = palette.tones(values.accentColor);
  const T = layout.leg[frame.side].thickness;
  const wide = trousers && !trousers.under ? Math.min(T * 0.1, 1) : 0;
  limbSweep(
    grid,
    frame,
    { from, to: 1, half: (s) => Math.max(legHalf(layout, frame.side, s) + 0.6 + wide, T * 0.36) + (s < from + 0.07 ? Math.max(0.5, T * 0.09) : 0) },
    (nx, s, x, y) => {
      if (s < from + 0.065) return metal ? accent[RAMP.light] : ramp[RAMP.light];
      if (s < from + 0.09) return ramp[RAMP.deep];
      if (metal && Math.abs(nx) < 0.14) return ramp[RAMP.specular];
      return ramp[materialTone(metal ? "metal" : "leather", rendering, nx, 0, x, y)];
    },
  );
}

function hemReach(layout, values) {
  const legs = layout.leg.thighLen + layout.leg.shinLen;
  return skirtPanels(layout, values).reduce((max, panel) => Math.max(max, panel.open ? 0 : panel.length), 0) / Math.max(1, legs);
}

function paintHemShadow(grid, layout, frame, values, palette) {
  const reach = hemReach(layout, values);
  if (!reach || values.lightDirection === "none") return;
  const from = Math.round(reach * frame.total) - frame.start;
  const depth = Math.max(1, Math.round(frame.total * 0.05));
  for (let row = Math.max(0, from); row < Math.min(frame.length, from + depth); row++)
    for (let x = 0; x < grid.width; x++) {
      const color = grid.get(x, frame.top + row);
      if (color >= 0) grid.set(x, frame.top + row, palette.outlineOf(color, true));
    }
}

export function paintFootClothing(grid, layout, frame, side, values, palette, rendering) {
  const kind = values.footwear;
  if (kind === "none") {
    if (values.socks !== "none") paintShoe(grid, layout, frame, side, values, rendering, palette.tones(values.sockColor), { extra: 0.2, material: "fabric", sole: null });
    return;
  }
  const metal = kind === "greaves";
  const ramp = palette.tones(metal ? materialColor(values.shoeColor, "metal") : values.shoeColor);
  const accent = palette.tones(values.accentColor);
  const shape = footShape(layout, side, values, 0);
  const bottom = frame.top + layout.leg.footH - 1;
  const toe = frame.cx + Math.round(shape.shift(layout.leg.footH - 1));
  if (kind === "sandals") {
    if (values.socks !== "none") paintShoe(grid, layout, frame, side, values, rendering, palette.tones(values.sockColor), { extra: 0.1, material: "fabric", sole: null });
    const reach = Math.round(shape.half(layout.leg.footH - 1)) + 1;
    grid.rect(toe - reach, bottom, reach * 2, 1, ramp[RAMP.deep]);
    for (let y = frame.top; y < bottom; y += 2) for (let x = 0; x < grid.width; x++) onto(grid, x, y, ramp[RAMP.base]);
    return;
  }
  paintShoe(grid, layout, frame, side, values, rendering, ramp, {
    extra: kind === "boots" ? 0.6 : metal ? 0.7 : 0.3,
    material: metal ? "metal" : "leather",
    sole: kind === "shoes" ? palette.fixedRamp("shirt")[RAMP.shadow] : ramp[RAMP.outline],
    heel: kind === "heels",
  });
  if (kind === "shoes" && layout.leg.footH > 2 && values.view !== "back") ontoRect(grid, toe - 1, frame.top + 1, 2, 1, accent[RAMP.light]);
  if (metal && layout.leg.footH > 2) for (let x = 0; x < grid.width; x++) onto(grid, x, frame.top + Math.floor(layout.leg.footH / 2), ramp[RAMP.deep]);
}

function paintShoe(grid, layout, frame, side, values, rendering, ramp, { extra, material, sole, heel }) {
  const shape = footShape(layout, side, values, extra);
  const rows = shape.rows;
  const narrow = heel ? 0.8 : 1;
  sweep(
    grid,
    { cx: frame.cx, y: frame.top - 1, rows: rows + 1, side: SIDE_SIGN[side], half: (row) => shape.half(row) * (row > 0 ? narrow : 1), shift: shape.shift },
    (nx, row, x, y) => {
      if (row === rows && sole !== null && sole !== undefined && rows > 1) return sole;
      return ramp[materialTone(material, rendering, nx, row / rows - 0.6, x, y)];
    },
  );
  if (heel && rows > 1) {
    // A raised arch: the heel post sits under the ankle, away from the toe.
    const x = frame.cx - shape.direction * Math.max(1, Math.round(shape.half(0) * 0.6)) - (shape.direction < 0 ? 0 : 1);
    grid.rect(x, frame.top + rows - 1, 1, 2, ramp[RAMP.deep]);
  }
}

// ---------------------------------------------------------------------------
// Skirts, coat tails and robes
// ---------------------------------------------------------------------------

function skirtPanels(layout, values) {
  const legs = layout.leg.thighLen + layout.leg.shinLen;
  const recipe = topRecipe(values);
  const amount = Number(values.skirtLength ?? 48) / 100;
  const panels = [];
  const add = (spec, source, from, ease) =>
    panels.push({
      ...spec,
      source,
      from,
      ease,
      open: ["open", "tails", "split"].includes(spec.kind),
      length: Math.max(1, Math.round(legs * lerp(spec.len[0], spec.len[1], amount))),
    });
  const bottom = BOTTOM_SKIRTS[values.bottomStyle];
  if (bottom) add(bottom, "bottom", 0.76, 0);
  if (recipe.skirt) add(recipe.skirt, "top", 0.96, easeOf(values, recipe));
  else if (FIT_HEM[values.fit] && recipe.hem >= 0.86)
    add({ len: [FIT_HEM[values.fit], FIT_HEM[values.fit]], flare: 0.02, kind: recipe.open ? "open" : "flat" }, "top", Math.min(0.96, recipe.hem - 0.04), easeOf(values, recipe));
  const coat = OUTER_COATS[values.outerwear];
  if (coat?.skirt) add(coat.skirt, "outer", 0.96, coat.ease + (FIT[values.fit] ?? 0.12) * 0.5);
  return panels;
}

export function drawSkirt(layout, values, palette, style) {
  const panels = skirtPanels(layout, values);
  if (!panels.length) return null;
  const rendering = characterRendering(values, layout);
  const accent = palette.tones(values.accentColor);
  const shirt = palette.fixedRamp("shirt");
  const longest = Math.max(...panels.map((panel) => panel.length));
  const reach = Math.ceil(Math.max(layout.hipW, layout.waistW, layout.chestW) * 0.75 + longest * 0.52) + 5;
  const lead = Math.ceil(layout.torsoH * 0.3) + 4;
  const grid = new Grid(reach * 2, lead + longest + Math.ceil(layout.bodyH * 0.06) + 6, -1);
  const cx = reach;
  const back = values.view === "back";
  const u = rendering.unit;
  for (const panel of panels) {
    const material = panel.source === "top" ? topMaterial(values, palette) : null;
    const ramp =
      panel.source === "outer"
        ? palette.tones(values.outerColor)
        : panel.source === "bottom"
          ? palette.tones(values.bottomColor)
          : material.ramp;
    const pattern = panel.source === "top" ? values.topPattern : panel.source === "bottom" ? values.bottomPattern : "none";
    paintPanel({ grid, layout, panel, ramp, accent, shirt, pattern, rendering, cx, lead, back, u, kind: material?.kind || "fabric" });
  }
  // The waist edge joins the torso, so only the sides and hem get a line.
  const start = lead - Math.round((1 - Math.min(...panels.map((panel) => panel.from))) * layout.torsoH);
  finishOutline(grid, palette, values, style, { skip: (x, y) => y < start });
  return trimPart(grid, cx, lead, { x: layout.centerX, y: layout.hipY });
}

function paintPanel({ grid, layout, panel, ramp, accent, shirt, pattern, rendering, cx, lead, back, u, kind }) {
  const before = Math.round((1 - panel.from) * layout.torsoH);
  const L = panel.length;
  const hip = panel.source === "bottom" ? torsoHalf(layout, 1) + 0.5 : garmentHalf(layout, 1, panel.ease) + (panel.source === "outer" ? 0.8 : 0);
  const waist = panel.source === "bottom" ? torsoHalf(layout, panel.from) + 0.5 : hip;
  const flare = panel.flare * L;
  const curve = Math.max(0, Math.min(3 * u, L * 0.08));
  const pleats = layout.hipW < 12 ? 4 : 7;
  const phaseOf = (nx) => ((Math.asin(clamp(nx, -1, 1)) / Math.PI + 0.5) * pleats) % 1;
  const panelHalf = Math.max(2, layout.chestW * 0.3);
  const half = (row) => {
    const y = row - before;
    if (panel.kind === "panel") return panelHalf;
    if (y < 0) return lerp(waist, hip, (row + 0.5) / Math.max(1, before));
    const t = (y + 0.5) / L;
    const wrap = panel.kind === "wrap" ? 1 - t * 0.06 : 1;
    return (hip + flare * Math.pow(Math.min(1.1, t), panel.kind === "gather" || panel.kind === "petal" ? 0.7 : 0.95)) * wrap;
  };
  const hemAt = (nx, dx) => {
    const base = L + curve * (1 - nx * nx) - curve * 0.5;
    const phase = phaseOf(nx);
    switch (panel.kind) {
      case "pleat":
        return base - (phase < 0.3 ? u : 0);
      case "ragged":
        return base - Math.abs(phase - 0.5) * L * 0.42;
      case "petal":
        return base - Math.abs(phase - 0.5) * L * 0.36;
      case "scallop":
      case "frill":
        return base - (phase < 0.2 ? u : 0);
      case "tails":
        return Math.abs(dx) < hip * 0.3 ? 0 : base * (back ? 1 : 0.35 + 0.65 * Math.abs(nx));
      case "panel":
        return base - Math.abs(nx) * L * 0.08;
      default:
        return base;
    }
  };
  sweep(grid, { cx, y: lead - before, rows: before + L + Math.ceil(curve) + 1, half }, (nx, row, x, y, i, width) => {
    const depth = row - before;
    const dx = x + 0.5 - cx;
    const hem = hemAt(nx, dx);
    if (depth > hem) return null;
    const t = clamp(depth / L, 0, 1);
    if (panel.open && !back) {
      const gap =
        panel.kind === "split"
          ? smooth(t) * hip * 0.34
          : panel.kind === "tails"
            ? hip * 0.42
            : hip * (0.22 + 0.3 * t);
      if (Math.abs(dx) < gap) return null;
      if (Math.abs(dx) < gap + 1) return panel.trim ? accent[RAMP.light] : ramp[RAMP.deep];
    }
    const phase = phaseOf(nx);
    let slot = materialTone(kind, rendering, nx * 0.95, 0.1, x, y);
    const trimmed = panel.trim && hem - depth < Math.max(1, 1.6 * u);
    switch (panel.kind) {
      case "pleat":
        if (depth > 0) slot = phase < 0.26 ? RAMP.deep : phase > 0.72 ? Math.min(RAMP.light, slot + 1) : slot;
        if (row < Math.max(1, before * 0.45)) slot = RAMP.shadow;
        break;
      case "gather":
      case "petal":
        if (t > 0.12 && phase < 0.2) slot = RAMP.shadow;
        if (t > 0.3 && phase > 0.45 && phase < 0.58) slot = Math.min(RAMP.highlight, slot + 1);
        break;
      case "tier": {
        const tiers = 3;
        const local = (t * tiers) % 1;
        const index = Math.min(tiers - 1, Math.floor(t * tiers));
        if (depth >= 0 && local > 1 - 2.2 / Math.max(3, L / tiers)) return shirt[i % 2 ? RAMP.shadow : RAMP.light];
        if (local < 0.12 && index) slot = RAMP.deep;
        else if (phase < 0.22) slot = RAMP.shadow;
        break;
      }
      case "fauld":
        if (Math.round(depth) % Math.max(3, Math.round(L / 3)) === 0) return ramp[RAMP.deep];
        if (Math.abs(phase - 0.5) < 0.05) return ramp[RAMP.shadow];
        break;
      case "robe":
        if (!back && Math.abs(dx) < Math.max(1.5, layout.hipW * 0.1) + t * hip * 0.16) return accent[Math.abs(dx) < 1 ? RAMP.shadow : tone(rendering, nx, 0, x, y)];
        if (t > 0.15 && phase < 0.14) slot = RAMP.shadow;
        break;
      case "wrap":
        if (!back && Math.abs(dx - lerp(-hip * 0.1, hip * 0.5, t)) < 0.8) return ramp[RAMP.deep];
        break;
      case "ragged":
        if (phase < 0.16 && t > 0.1) slot = RAMP.deep;
        if (hem - depth < 1.2) return shirt[RAMP.shadow];
        break;
      case "frill":
        return shirt[phase < 0.3 ? RAMP.shadow : tone(rendering, nx, 0, x, y)];
      case "panel":
        if (i === 0 || i === width - 1) return accent[RAMP.base];
        break;
      default:
        if (t > 0.16 && (Math.abs(phase - 0.5) < 0.07) && L > 6) slot = RAMP.shadow;
    }
    if (trimmed) return accent[tone(rendering, nx, 0, x, y)];
    // The torso casts a soft shadow right under a separate waistband.
    if (panel.source === "bottom" && depth === 0 && before > 2) slot = Math.max(RAMP.deep, slot - 1);
    return patterned(slot, ramp, accent, pattern, x - cx, depth, u);
  });
}
