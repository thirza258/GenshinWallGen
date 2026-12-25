// Skirts and everything below the hip line that hangs from the waist.
import { RAMP } from "../../character-engine/palette.js";
import { characterRendering, shift } from "../../character-engine/shading.js";
import { Grid } from "../core/pixels.js";
import {
  bandWidth,
  border,
  buttonBand,
  cable,
  chase,
  clothLayer,
  columnAt,
  fold,
  motif,
  outlinePart,
  outward,
  patternMod,
  scallop,
  seam,
  stitch,
  threadOn,
  trace,
} from "./cloth.js";
import { clamp, lerp, smooth, sweep, trimPart } from "./draw.js";
import {
  BOTTOM_SKIRTS,
  easeOf,
  FIT,
  FIT_HEM,
  garmentHalf,
  OUTER_COATS,
  topMaterial,
  topRecipe,
} from "./garment-recipes.js";
import { torsoHalf } from "./proportions.js";

// ---------------------------------------------------------------------------
// Skirts, coat tails and robes
// ---------------------------------------------------------------------------

export function skirtPanels(layout, values) {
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
  if (recipe.skirt) add({ border: recipe.border, motif: recipe.motif, ornate: recipe.ornate, ...recipe.skirt }, "top", 0.96, easeOf(values, recipe));
  else if (FIT_HEM[values.fit] && recipe.hem >= 0.86)
    add({ len: [FIT_HEM[values.fit], FIT_HEM[values.fit]], flare: 0.02, kind: recipe.open ? "open" : "flat" }, "top", Math.min(0.96, recipe.hem - 0.04), easeOf(values, recipe));
  const coat = OUTER_COATS[values.outerwear];
  if (coat?.skirt) add(coat.skirt, "outer", 0.96, coat.ease + (FIT[values.fit] ?? 0.12) * 0.5);
  return panels;
}

// `covered` tells which cells lie under the clothes of the torso.
export function drawSkirt(layout, values, palette, style, covered = null) {
  const panels = skirtPanels(layout, values);
  if (!panels.length) return null;
  const rendering = characterRendering(values, layout);
  const longest = Math.max(...panels.map((panel) => panel.length));
  const reach = Math.ceil(Math.max(layout.hipW, layout.waistW, layout.chestW) * 0.75 + longest * 0.52) + 5;
  const lead = Math.ceil(layout.torsoH * 0.3) + 4;
  const grid = new Grid(reach * 2, lead + longest + Math.ceil(layout.bodyH * 0.06) + 6, -1);
  const cx = reach;
  const scene = {
    grid, layout, values, palette, rendering, cx, lead,
    accent: palette.tones(values.accentColor),
    shirt: palette.fixedRamp("shirt"),
    back: values.view === "back",
    profile: values.view === "side" ? layout.facing : 0,
    covered: (x, y) => Boolean(covered?.(x - cx, y - lead)),
    px: (n) => Math.max(1, Math.round((n * layout.torsoH) / 34)),
  };
  for (const panel of panels) paintPanel(scene, panel);
  // The waist edge joins the torso, so only the sides and hem get a line.
  const start = lead - Math.round((1 - Math.min(...panels.map((panel) => panel.from))) * layout.torsoH);
  outlinePart(grid, palette, values, style, rendering, (x, y) => y < start || scene.covered(x, y));
  return trimPart(grid, cx, lead, { x: layout.centerX, y: layout.hipY });
}

function panelCloth(panel, values, palette, shirt) {
  if (panel.kind === "frill") return { ramp: shirt, kind: "fabric", pattern: "none" };
  if (panel.source === "outer") return { ramp: palette.tones(values.outerColor), kind: OUTER_COATS[values.outerwear].material, pattern: "none" };
  if (panel.source === "bottom") return { ramp: palette.tones(values.bottomColor), kind: "fabric", pattern: values.bottomPattern };
  const material = topMaterial(values, palette);
  return { ramp: material.ramp, kind: material.kind, pattern: values.topPattern };
}

// The folds divide a skirt into cells that get narrower towards its sides, the
// way even pleats look on a cone. Hem, fold lines and gathers all use them.
const skirtCells = (layout, kind) => (layout.hipW < 12 ? 4 : layout.hipW < 36 ? 7 : ["pleat", "frill", "scallop"].includes(kind) ? 11 : 9);

const foldAcross = (k, cells) => Math.sin((k / cells - 0.5) * Math.PI);

// Where cloth is gathered at the waist: the number of a fold, counted from the
// middle, and its position. The folds keep a gap that lets each stand alone,
// and the fuller ones of a drawing with drape keep a wider one. The flanks stay
// free, because folds that slant that much would break into steps.
export function gathers(layout, kind, rendering) {
  const cells = skirtCells(layout, kind);
  const gap = ((rendering.level("drape") > 1 ? 4 : 3) + (rendering.unit > 1 ? 1.5 : 0)) / torsoHalf(layout, 1);
  const half = [0];
  for (let i = 1; i < cells - 1; i++) {
    const nx = foldAcross((cells + i) / 2, cells);
    if (nx < 0.8 && nx - half[half.length - 1] >= gap) half.push(nx);
  }
  return half.flatMap((nx, k) => (k ? [[k, -nx], [k, nx]] : [[k, nx]]));
}

function skirtGeometry(s, panel) {
  const { layout, rendering, back, profile } = s;
  const { kind, length: L } = panel;
  const u = rendering.unit;
  const before = Math.round((1 - panel.from) * layout.torsoH);
  const bottom = panel.source === "bottom";
  const hip = bottom ? torsoHalf(layout, 1) + 0.5 : garmentHalf(layout, 1, panel.ease) + (panel.source === "outer" ? 0.8 : 0);
  const waist = bottom ? torsoHalf(layout, panel.from) + 0.5 : hip;
  const flare = panel.flare * L;
  const curve = Math.max(0, Math.min(3 * u, L * 0.08));
  const breaks = rendering.level("contourBreaks");
  const cells = skirtCells(layout, kind);
  const cellAt = (nx) => (Math.asin(clamp(nx, -1, 1)) / Math.PI + 0.5) * cells;
  // Tiers of a dress or lames of armour below each other.
  const rows = kind === "tier" ? (L < 9 ? 2 : 3) : kind === "fauld" ? Math.max(1, Math.round(L / Math.max(3, s.px(4)))) : 0;
  const half = (row) => {
    const y = row - before;
    if (kind === "panel") return Math.max(2, layout.chestW * 0.3);
    if (y < 0) return lerp(waist, hip, (row + 0.5) / Math.max(1, before));
    const t = (y + 0.5) / L;
    const wrap = kind === "wrap" ? 1 - t * 0.06 : 1;
    // Each tier starts narrow under the one above it and opens to its hem.
    const step = rows > 1 && breaks ? ((t * rows) % 1) * 1.2 * u : 0;
    return (hip + flare * Math.pow(Math.min(1.1, t), kind === "gather" || kind === "petal" ? 0.7 : 0.95)) * wrap + step;
  };
  const hemAt = (nx, dx) => {
    const base = L + curve * (1 - nx * nx) - curve * 0.5;
    const q = cellAt(nx);
    // 0 where two folds meet, 1 in the middle of a fold.
    const middle = 1 - Math.abs(q - Math.floor(q) - 0.5) * 2;
    switch (kind) {
      case "pleat":
        return base - (middle < 0.36 ? u : 0);
      case "gather":
      case "robe":
        return base - (breaks && middle < 0.3 ? u : 0);
      case "ragged":
        return base - (1 - middle) * L * 0.21;
      case "petal":
        return base - (1 - Math.sin((middle * Math.PI) / 2)) * L * 0.22;
      case "scallop":
        return base - (middle < 0.2 ? 2 * u : middle < 0.44 ? u : 0);
      case "frill":
        return base - (middle < 0.3 ? u : 0);
      case "tails":
        if (profile) return base * smooth((0.4 - nx * profile) / 0.8);
        return Math.abs(dx) < hip * 0.3 ? 0 : base * (back ? 1 : 0.35 + 0.65 * Math.abs(nx));
      case "panel":
        return base - Math.abs(nx) * L * 0.08;
      default:
        return base;
    }
  };
  return { before, hip, curve, cells, cellAt, rows, rims: [], half, hemAt, breaks, u, L };
}

function paintPanel(s, panel) {
  const { grid, layout, values, palette, rendering, cx, lead, back, profile, accent, shirt, px } = s;
  const { kind } = panel;
  const g = skirtGeometry(s, panel);
  const { before, hip, L, u, cells, cellAt, half, hemAt } = g;
  const cloth = panelCloth(panel, values, palette, shirt);
  const layer = clothLayer(grid, rendering, { ...cloth, accent, cx, top: lead - layout.torsoH });
  const shaded = !rendering.flat && !rendering.lightNone;
  // A fold comes out from under its neighbour on the side the light comes from.
  const turn = rendering.lx > 0 ? 1 : -1;
  const trim = panel.trim ? rendering.level("trim") : 0;
  const trimRows = !trim ? 0 : trim > 1 ? Math.max(1, Math.round(1.6 * u)) : 1;
  const bottom = panel.source === "bottom";
  const waistband = bottom && layout.torsoH >= 14 ? Math.max(2, Math.round(before * 0.4)) : 0;
  const lined = rendering.level("contourLayers");
  const knitted = cloth.kind === "knit" && kind === "open" && layout.torsoH >= 22;
  // Seen from the side, the front of a garment lies near the edge it faces.
  const fx = cx + Math.round(profile * hip * 0.55);
  const inset = kind === "robe" && !back ? clothLayer(grid, rendering, { ramp: accent, cx, top: lead - layout.torsoH }) : null;
  const strip = kind === "robe" && !back ? Math.max(1.5, layout.hipW * 0.1) * (profile ? 0.7 : 1) : 0;
  g.strip = strip;
  // An open front goes on as wide as it is on the torso.
  const slit = layout.chestW * (profile ? 0.62 : 1) * (panel.source === "outer" ? OUTER_COATS[values.outerwear].open : bottom ? 0 : (topRecipe(values).open || 0) * 0.5);
  const sewn = rendering.level("stitching");
  const drape = rendering.level("drape");
  const low = new Int16Array(grid.width).fill(-1);
  const hemmed = new Uint8Array(grid.width);
  sweep(grid, { cx, y: lead - before, rows: before + L + Math.ceil(L * 0.08) + 2, half }, (nx, row, x, y, i, width) => {
    const depth = row - before;
    const dx = x + 0.5 - cx;
    const hem = hemAt(nx, dx);
    if (depth > hem || (bottom && s.covered(x, y))) return undefined;
    const t = clamp(depth / L, 0, 1);
    let edge = 99;
    if (panel.open && !back && !(kind === "tails" && profile)) {
      const gap = kind === "split" ? smooth(t) * hip * 0.34 : kind === "tails" ? hip * 0.42 : hip * (0.22 + 0.3 * t);
      if (slit && kind === "open") edge = Math.abs(dx - Math.round(profile * layout.chestW * 0.27)) - (profile ? slit + hip * 0.1 * t : Math.max(slit, gap));
      else edge = profile ? hip * (kind === "split" ? 0.95 - 0.4 * smooth(t) : 0.68 - 0.18 * t) - dx * profile : Math.abs(dx) - gap;
      if (edge < 0) {
        // Behind the open edge the inside of the garment shows near the hem.
        if (lined && kind !== "tails" && edge >= -Math.round(px(1.8) * smooth(t * 1.4 - 0.2))) grid.set(x, y, cloth.ramp[RAMP.deep]);
        return undefined;
      }
    }
    low[x] = y;
    hemmed[x] = hem - depth < 1 ? 1 : 0;
    const front = kind === "robe" ? Math.abs(x + 0.5 - fx) - strip - t * hip * (profile ? 0.08 : 0.16) : 1;
    if (strip && front < 0) {
      // The front panel of a robe, between two dark edges.
      inset.paint(x, y, nx, 0, 0, strip);
      if (front > -1 && hip > 7) inset.fill(x, y, RAMP.shadow);
      return undefined;
    }
    // Cloth turns in below the belly and leans out towards its hem.
    layer.paint(x, y, nx * 0.95, bottom ? 0.05 : lerp(0.5, -0.05, smooth(depth / Math.max(3, L * 0.34))), 0, width / 2);
    if (strip && front < 1) layer.step(x, y, -2);
    if (edge < 1) panel.trim && trim ? layer.paintOver(x, y, accent) : layer.step(x, y, -2);
    else if (edge < trimRows && panel.trim) layer.paintOver(x, y, accent, -1);
    if (knitted && depth >= 0) {
      const welt = px(4);
      if (rendering.level("embroidery") && hem - depth < welt) layer.step(x, y, patternMod(outward(x, cx), u > 1 ? 4 : 3) === 1 || hem - depth >= welt - 1 ? -1 : 0);
      else if (!back && !profile) {
        if (rendering.level("motifs")) cable(layer, cx + Math.sign(dx) * (Math.round(slit) + bandWidth(px) + (layout.torsoH >= 48 ? 6 : 4)), y, y + 1, lead - layout.torsoH, layout.torsoH >= 48);
      }
      buttonBand(layer, rendering, x, y, Math.floor(edge), bandWidth(px));
    }
    if (waistband && row <= waistband) {
      if (row === waistband) layer.step(x, y, -2);
      else if (sewn && (row === 0 || row === waistband - 1) && patternMod(x - cx, u > 1 ? 6 : 5) < 3) layer.step(x, y, 1);
      return undefined;
    }
    // The torso casts a soft shadow right under a separate waistband, and so
    // does the hem of a longer top.
    if (bottom && ((depth === 0 && before > 2 && !waistband) || (!rendering.lightNone && s.covered(x, y - 1)))) layer.step(x, y, -1);
    const q = cellAt(nx);
    // Whether the edge of the cell above lies `k` columns away from here.
    const edgeAt = (k) => Math.floor(cellAt(nx - (turn * 2 * k) / width)) !== Math.floor(cellAt(nx - (turn * 2 * (k - 1)) / width));
    const fold = edgeAt(0);
    const local = turn < 0 ? q - Math.floor(q) : 1 - (q - Math.floor(q));
    const roomy = width / cells >= 4;
    if (kind === "pleat" && depth > 0) {
      // Full pleats open towards the hem and are deep and dark there.
      if (fold || (drape && roomy && local < (t - 0.3) * 0.34)) layer.step(x, y, roomy ? -2 : -1);
      else if (roomy && local < 0.36 + (drape ? 0.14 * t : 0)) layer.step(x, y, -1);
      else if (sewn && u > 1 && patternMod(depth, u > 1 ? 6 : 5) < 3 && edgeAt(1 + u)) layer.step(x, y, layer.slot(x, y) > RAMP.shadow ? -1 : 1);
      else if (roomy && shaded && local > 0.74 && layer.slot(x, y) >= RAMP.base) layer.step(x, y, 1);
    } else if (kind === "frill" && depth > 0) {
      if (fold) layer.step(x, y, -1);
    } else if (g.rows && depth >= 0) paintRow(s, g, layer, kind, x, y, nx, depth, hem);
    return undefined;
  });
  paintSkirtFolds(s, g, panel, layer, low, hemmed);
  paintSkirtSeams(s, g, panel, layer, low, hemmed, trimRows);
  paintSkirtEdge(s, g, panel, layer, low, hemmed, trimRows);
  if (panel.ornate && L >= 14) strew(s, g, panel, layer, inset, low, trimRows, fx);
  if (kind === "tier" && !bottom && !back && topRecipe(values).front.includes("apron-top")) paintApron(s, g);
}

// Emblems in staggered rows above the hem, one on every fold, that get smaller
// and thin out on the way up. They also run down the front panel of a robe.
function strew(s, g, panel, layer, inset, low, trimRows, fx) {
  const { grid, rendering, cx, lead, accent, px } = s;
  const { u, L, cells, half, before } = g;
  const size = u > 1 ? 1 : -1;
  const tall = u > 1 ? 7 : 3;
  const above = trimRows + (["petal", "scallop", "ragged"].includes(panel.kind) ? 2 * u + 1 : rendering.level("embroidery") > 1 ? 3 * u + 3 : 1) + Math.ceil(tall / 2) + 1;
  for (let k = 0; k < cells; k++)
    for (let row = Math.abs(k - (cells - 1) / 2) % 2; row < 4 && above + row * (tall + u) < L * 0.66; row += 2) {
      const up = above + row * (tall + u);
      const x = Math.round(cx + foldAcross(k + 0.5, cells) * half(before + L - up - 1));
      if (low[x] >= 0) motif(layer, rendering, grid, panel.motif, x, low[x] - up, accent, size - row);
    }
  // The panel is too narrow for the larger drawing near the waist.
  if (inset) for (let y = lead + tall; y < lead + L - tall; y += px(6) + 1) motif(inset, rendering, grid, panel.motif, fx, y, layer.ramp, y - lead < L * 0.4 ? Math.min(size, 0) : size);
}

// The lower half of an apron, on top of the first tiers. It continues the bib.
function paintApron(s, g) {
  const { grid, layout, palette, rendering, cx, lead, profile, shirt, px } = s;
  if (g.L < 9) return;
  const top = Math.max(2, Math.round(layout.chestW * (profile ? 0.62 : 1) * 0.28));
  const fx = cx + Math.round(profile * layout.chestW * 0.27);
  const rows = Math.round(g.L * 0.56);
  const lobe = Math.max(4, px(4));
  const lace = Math.max(1, px(1.6));
  const layer = clothLayer(grid, rendering, { ramp: shirt, cx: fx, top: lead });
  const half = (row) => (top + g.L * 0.16 * smooth(row / rows)) * Math.sqrt(clamp(1 - Math.max(0, (row + 0.5) / rows - 0.55) ** 2 * 2.6, 0.05, 1));
  const inside = [];
  sweep(grid, { cx: fx, y: lead - g.before, rows: g.before + rows, half: (row) => half(Math.max(0, row - g.before)) }, (nx, row, x, y, i, width) => {
    if (grid.get(x, y) >= 0) inside.push([x, y, nx, row - g.before, i, width]);
  });
  // It lies on the skirt and shades it.
  const covered = new Set(inside.map(([x, y]) => y * grid.width + x));
  if (rendering.contact(1) && !rendering.lightNone) for (const [x, y] of inside) if (!covered.has((y + 1) * grid.width + x)) shift(grid, palette, x, y + 1, -1);
  for (const [x, y, nx, row, i, width] of inside) {
    layer.paint(x, y, nx * 0.7, 0, 0, width / 2);
    const rim = Math.min(i, width - 1 - i, rows - 1 - row);
    if (row >= 0 && (rim === lace || (rim < lace && !scallop(x - fx + y, lobe)))) layer.step(x, y, -1);
  }
  if (rendering.level("folds") > 1 && g.L >= 20) for (const side of [-1, 1]) fold(layer, rendering, columnAt(fx, side * top * 0.5), lead - g.before + 1, side * 0.2, 1, rows * 0.6, 1, false);
}

// One tier of a dress or one lame of armour. Both end in an edge that lies on
// top of the next row and shades it.
function paintRow(s, g, layer, kind, x, y, nx, depth, hem) {
  const { rendering, shirt, accent, cx, px } = s;
  const tall = hem / g.rows;
  const index = Math.min(g.rows - 1, Math.floor(depth / tall));
  const into = depth - Math.round(index * tall);
  const left = Math.round((index + 1) * tall) - 1 - depth;
  const shaded = !rendering.flat && !rendering.lightNone;
  if (kind === "fauld") {
    if (left === 0) (g.rims[index] ||= []).push([x, y]);
    if (left <= 0) layer.step(x, y, -2);
    else if (into === 0 && shaded && tall >= 3) layer.step(x, y, 1);
    // Rivets hold the lames together at the sides.
    if (rendering.level("gearFittings") > 1 && tall >= 4 && into === Math.floor(tall / 2) - 1) {
      const at = Math.round(g.half(g.before + depth) * 0.7);
      if (x === cx + at || x === cx + at - 1 || x === cx - at || x === cx - at - 1) layer.paintOver(x, y, accent, 1);
    }
    return;
  }
  const lace = tall < 4 ? 1 : clamp(Math.round(tall * 0.22), 1, 4);
  // A ribbon is sewn on where the lace starts.
  if (left === lace && tall >= 6 && rendering.level("embroidery")) {
    layer.paintOver(x, y, accent);
    return;
  }
  if (left < lace) {
    // Its lobes are parted by a crease; wide lace is also cut out between them.
    const gap = lace > 1 && !scallop(x - cx, Math.max(4, px(4)));
    if (gap && lace > 2 && left <= 0) {
      if (g.breaks && index === g.rows - 1) s.grid.set(x, y, -1);
      else layer.step(x, y, -2);
    } else layer.paintOver(x, y, shirt, (lace > 1 && left === lace - 1) || (gap && left < lace - 1) ? -1 : 0);
  } else if (index && into < (g.L >= 14 && !rendering.lightNone ? Math.max(1, rendering.contact(1)) : 1)) layer.step(x, y, -1);
}

// Folds hang from the waist and open towards the hem, so each valley is widest
// at the bottom. Long and short ones alternate from the middle outwards.
function paintSkirtFolds(s, g, panel, layer, low, hemmed) {
  const { layout, rendering, cx, lead, back, profile } = s;
  const { kind } = panel;
  const { L, cells, hip, half, before } = g;
  const level = rendering.level("folds");
  if (!level || layer.rigid || rendering.lightNone || L < 6 || ["pleat", "frill"].includes(kind)) return;
  const drape = rendering.level("drape");
  const thick = Math.max(1, Math.round(L / 15));
  const lit = level > 1 && L >= 14;
  const column = (distance) => columnAt(cx, distance);
  const across = (k) => foldAcross(k, cells);
  const valley = (k, share, wide = thick, crest = lit) => {
    const nx = across(k);
    const x = column(nx * half(before + L - 1));
    if (!hemmed[x]) return;
    const y = low[x];
    fold(layer, rendering, x, y, cx + nx * hip - x - 0.5, lead - y, (y - lead) * share, wide, crest);
  };
  const gather = (k, share) => {
    const nx = across(k);
    fold(layer, rendering, column(nx * hip), lead + 1, nx * (half(before + L - 1) - hip), L, L * share, 1, false);
  };
  if (kind === "tier") {
    // Every tier is gathered where it is sewn on.
    const tall = L / g.rows;
    if (tall < 5) return;
    for (let index = 0; index < g.rows; index++)
      for (let k = index % 2 ? 1 : 1.5; k < cells; k++) {
        const nx = across(k);
        const top = Math.round(index * tall) + 1;
        const x = column(nx * half(before + top));
        const slope = (nx * panel.flare * L) / L;
        fold(layer, rendering, x, lead + top, slope, 1, tall * (Math.round(k) % 2 ? 0.36 : 0.56), 1, false);
        if (level < 2 || Math.round(k) % 2) continue;
        const end = Math.round((index + 1) * tall) - Math.round(tall * 0.22) - 1;
        fold(layer, rendering, column(nx * half(before + end)), lead + end, -slope, -1, tall * 0.44, Math.max(1, Math.round(tall / 9)), lit);
      }
    return;
  }
  const full = ["gather", "petal", "robe", "ragged"].includes(kind);
  for (let k = 1; k < cells; k++) {
    const distance = Math.floor(Math.abs(k - cells / 2));
    const long = distance % 2 === 1;
    if (kind === "petal" || kind === "scallop") {
      valley(k, kind === "petal" ? 0.6 : 0.34, 1, false);
      continue;
    }
    if (kind === "robe" && !back && !profile && distance === 0) continue;
    if (long) valley(k, full ? 0.86 : 0.66, full ? Math.max(thick, Math.round(L / 9)) : thick);
    else if (full && level > 1) valley(k, 0.5, thick);
    else if (drape) valley(k, 0.3, 1, false);
  }
  // The gathers of the waist run out on the first part of the skirt.
  if (["gather", "petal"].includes(kind) && layout.torsoH >= 20) for (const [k, nx] of gathers(layout, kind, rendering)) if (k % 2 === 0) fold(layer, rendering, column(nx * hip), lead - before, nx * (half(before + L - 1) - hip), L, before + L * (k % 4 ? 0.16 : 0.3), 1, false);
  // Secondary folds fall between the main ones on the way down.
  if (drape && full && L >= 20) for (let k = 1.5; k < cells - 1; k += 2) gather(k, 0.45);
}

// Closures, overlaps, vents and hem lines.
function paintSkirtSeams(s, g, panel, layer, low, hemmed, trimRows) {
  const { grid, rendering, cx, lead, back, profile, shirt, px } = s;
  const { kind } = panel;
  const { L, hip, u } = g;
  if (kind === "wrap" && !back) {
    // The left side is wrapped over the right one. A light under-robe shows
    // along its edge once there is room for it.
    const from = cx + Math.round(profile * hip * 0.4);
    const cells = trace([[from - hip * 0.1, lead - g.before], [from + hip * 0.5, lead + L + 2]]);
    seam(layer, cells, 2);
    if (rendering.level("seams") && L >= 14) for (const [x, y] of cells) if (y > lead + L * 0.2 && layer.has(x + 1, y)) grid.set(x + 1, y, shirt[Math.min(RAMP.base, layer.slot(x + 1, y))]);
    if (rendering.level("folds") && L >= 12)
      for (const [share, long] of [[0.05, 0.5], [-0.3, 0.34]]) fold(layer, rendering, from + share * hip, lead + 2, 0.3 - share * 0.6, 1, L * long, Math.max(1, Math.round(L / 18)), rendering.level("folds") > 1 && L >= 20);
  }
  for (const [index, cells] of g.rims.entries()) {
    const rim = (cells || []).sort((a, b) => a[0] - b[0]);
    chase(layer, rendering, rim, L / g.rows);
    // The lames are engraved with arches.
    if (u > 1 && rendering.level("motifs")) for (const [x, y] of rim) layer.step(x, y - 3 - Math.min(2, Math.floor(3.5 - Math.abs(patternMod(outward(x, cx), 8) - 3.5))), -1);
    if (index === g.rows - 1 && rendering.level("gearInlay")) for (const [x, y] of rim) layer.paintOver(x, y - 1, s.accent);
  }
  if (!rendering.level("seams") || layer.rigid) return;
  if (kind === "flat" && panel.source === "bottom" && L >= 12) {
    // A plain skirt is cut from panels: a wide front one between two seams, and
    // a single seam down the side.
    const top = lead - g.before + Math.max(2, Math.round(g.before * 0.4)) + 1;
    for (const side of profile ? [0] : [-1, 1]) {
      const cells = trace([[columnAt(cx, side * hip * 0.34 || -0.5), top], [columnAt(cx, side * g.half(g.before + L - 1) * 0.36 || -0.5), lead + L]]);
      seam(layer, cells);
      stitch(layer, rendering, cells, -side || 1);
    }
  }
  if (back && (panel.open || kind === "robe")) {
    // Coats are cut open at the back so that they fall well on horseback.
    const vent = trace([[cx - 1, lead + (panel.open ? L * 0.35 : 0)], [cx - 1, lead + L + 1]]);
    seam(layer, vent, panel.open ? 2 : 1);
  }
  if (panel.open && !back && !profile && kind !== "tails" && L >= 14)
    for (const side of [-1, 1]) {
      // The facing along the open edge.
      const inset = px(3);
      const cells = [];
      for (let y = lead - g.before; y < lead + L; y++) {
        const t = clamp((y - lead) / L, 0, 1);
        const gap = kind === "split" ? smooth(t) * hip * 0.34 : hip * (0.22 + 0.3 * t);
        cells.push([side < 0 ? Math.floor(cx - gap - inset) : Math.ceil(cx + gap + inset) - 1, y]);
      }
      stitch(layer, rendering, cells);
    }
  if (g.strip && !profile && L >= 14)
    // The front panel of a robe is sewn in with a row on both sides.
    for (const side of [-1, 1]) {
      const cells = [];
      for (let y = lead; y < lead + L; y++) cells.push([columnAt(cx, side * (g.strip + ((y - lead) / L) * hip * 0.16 + px(1.4) + 1)), y]);
      stitch(layer, rendering, cells, 0, 0, true);
    }
  if (trimRows || !["flat", "open", "split", "tails", "wrap", "robe", "pleat"].includes(kind) || L < 12) return;
  // A turned hem shows one line above the edge.
  const line = [];
  if (kind === "pleat") {
    // It runs straight on over the notches between the pleats.
    const wide = g.half(g.before + L - 1);
    for (let x = Math.ceil(cx - wide); x < cx + wide; x++) line.push([x, lead + L - px(2.4) + Math.round(g.curve * (0.5 - ((x + 0.5 - cx) / wide) ** 2))]);
    stitch(layer, rendering, line, 0, 0, true);
    return;
  }
  for (let x = 0; x < grid.width; x++) if (hemmed[x]) line.push([x, low[x] - px(1.8)]);
  seam(layer, line);
  stitch(layer, rendering, line, 0, -1, true);
}

// Trims, lace and embroidery follow the hem. They only recolour the cloth,
// apart from the petticoat, which is a layer of its own.
function paintSkirtEdge(s, g, panel, layer, low, hemmed, trimRows) {
  const { grid, palette, rendering, cx, lead, profile, accent, shirt, px } = s;
  const { kind } = panel;
  const { L, u } = g;
  const thread = trimRows ? threadOn(palette, layer.ramp, shirt, accent) : accent;
  const near = (x) => (low[x] < 0 ? 9999 : low[x]);
  if (trimRows || (kind === "ragged" && rendering.level("trim"))) {
    const rows = trimRows || 1;
    const ramp = kind === "ragged" ? shirt : accent;
    for (let x = 0; x < grid.width; x++) {
      if (low[x] < 0 || (!hemmed[x] && panel.open)) continue;
      const top = Math.min(low[x], near(x - 1), near(x + 1)) - rows + 1;
      for (let y = top; y <= low[x]; y++) layer.paintOver(x, y, ramp, kind === "ragged" || (rows > 1 && y === low[x]) ? -1 : 0);
      if (rows > 1 && L >= 16) layer.step(x, top - 1, -1);
    }
  }
  if (["petal", "scallop", "ragged"].includes(kind) && L >= 9 && rendering.level("embroidery")) {
    // These hems are too steep for a pattern. A thread follows them instead.
    const above = (trimRows || 1) + (trimRows || kind === "ragged" ? u : 0);
    for (let x = 0; x < grid.width; x++) {
      if (low[x] < 0) continue;
      const top = Math.min(low[x], near(x - 1) + 1, near(x + 1) + 1);
      for (let y = top; y <= low[x]; y++) layer.paintOver(x, y - above, thread);
    }
  }
  if (kind === "panel") {
    // The cloth panel is bound all around.
    const wide = rendering.level("trim") ? u : 0;
    const reach = Math.round(g.half(g.before));
    for (let y = lead - g.before; y < lead + L + 3; y++) for (let k = 0; k < wide; k++) for (const x of [cx - reach + k, cx + reach - 1 - k]) layer.paintOver(x, y, accent, k ? -1 : 0);
    if (!profile) motif(layer, rendering, grid, panel.motif, cx, lead + L * 0.6, accent);
  }
  // The narrow fronts of an open garment have no room for a rich pattern.
  const edging = panel.open && u < 2 ? { vine: "wave", braid: "double" }[panel.border] || panel.border : panel.border;
  if (["gather", "robe", "flat", "open", "split", "wrap", "panel"].includes(kind) && edging && !layer.rigid && !(panel.open && layer.kind === "knit"))
    border(layer, rendering, grid, edging, { from: 0, to: grid.width, edge: (x) => (hemmed[x] ? low[x] : -99), ramp: thread, shirt, center: cx, rise: trimRows ? trimRows + 2 : 1 });
  if (kind !== "gather" || !rendering.level("contourLayers")) return;
  // Lace of a petticoat below the hem.
  const lobe = Math.max(4, px(4));
  for (let x = 0; x < grid.width; x++) {
    if (!hemmed[x]) continue;
    for (let k = 1; k <= u + 1; k++) if (k <= u || scallop(x - cx, lobe)) grid.set(x, low[x] + k, shirt[k === 1 ? RAMP.shadow : RAMP.base]);
  }
}
