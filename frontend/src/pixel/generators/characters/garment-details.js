// Fronts, backs and trim of the single garments: buttons, lacing, lapels, aprons,
// plates and emblems. One entry per detail a recipe can name.
import { materialColor, RAMP } from "../../character-engine/palette.js";
import { tone } from "../../character-engine/shading.js";
import {
  across,
  addLayer,
  band,
  bandWidth,
  button,
  buttonBand,
  cable,
  castShadow,
  cellsIn,
  chase,
  columnAt,
  darken,
  fold,
  lean,
  mailSlot,
  outward,
  patternMod,
  piece,
  scallop,
  seam,
  stitch,
  stone,
  trace,
} from "./cloth.js";
import { bump, lerp, onto, ontoRect, polygon } from "./draw.js";
import { resolvedCollar } from "./garment-recipes.js";

// ---------------------------------------------------------------------------
// Fronts
// ---------------------------------------------------------------------------

// A tied ribbon: two loops, a knot and optional tails.
function ribbon(c, x, y, w, ramp, { tails = 1.3, wide = false } = {}) {
  const knot = Math.max(1, Math.round(w * 0.24));
  // The ends of a small ribbon are strips. As points they would fall apart.
  const strips = tails && w < 6;
  if (strips)
    for (const side of [-1, 1]) {
      const long = Math.max(2, Math.round(w * tails)) - (side < 0 ? 1 : 0);
      const wide = w < 4 ? 1 : 2;
      for (let row = 0; row < long; row++) {
        const out = wide > 1 && row > 0 ? 1 : 0;
        for (let k = 0; k < wide; k++) c.put(side < 0 ? x - 1 - out - k : x + out + k, y + 1 + row, ramp[side * c.rendering.lx > 0 ? RAMP.base : RAMP.shadow]);
      }
    }
  for (const side of [-1, 1]) {
    const slot = lean(c.rendering, side, 0.1);
    if (tails && !strips)
      piece(c, [[x, y + 1], [x + side * w * (wide ? 0.7 : 0.62), y + w * tails], [x + side * w * 0.18, y + w * tails * 0.92]], ramp[Math.max(RAMP.shadow, slot - 1)]);
    piece(c, [[x, y - 0.5], [x + side * w, y - w * 0.55], [x + side * w * 1.04, y + w * 0.5], [x, y + 1]], ramp[slot]);
    // The loop is gathered at the knot.
    if (w >= 5 && !c.rendering.lightNone)
      for (let i = 0; i < Math.round(w * 0.5); i++) onto(c.grid, x + side * (knot + i) - (side > 0 ? 0 : 1), y - Math.round(i * 0.2), ramp[Math.max(RAMP.deep, slot - 1)]);
  }
  const rows = Math.max(2, knot + 1);
  c.grid.rect(x - knot, y - Math.ceil(knot / 2), knot * 2, rows, ramp[RAMP.base]);
  if (knot > 1) c.grid.rect(x - knot, y - Math.ceil(knot / 2) + rows - 1, knot * 2, 1, ramp[RAMP.deep]);
}

// A metal frame around a strap or belt, with the strap showing inside.
function buckle(c, x, y, w, h, inner) {
  const gold = c.palette.fixedRamp("gold");
  c.grid.rect(x, y, w, h, gold[RAMP.base]);
  c.grid.rect(x, y, w, 1, gold[RAMP.highlight]);
  if (h > 2 && w > 2) {
    c.grid.rect(x + 1, y + 1, w - 2, h - 2, inner[RAMP.deep]);
    if (w > 4) c.grid.rect(x + Math.floor(w / 2), y + Math.floor(h / 2), Math.ceil(w / 2), 1, gold[RAMP.light]);
  }
}

// Columns and rows of a straight band that is laid across the trunk.
function diagonal(c, from, to, share0, share1, width) {
  const cells = [];
  const slant = c.back ? -1 : 1;
  for (let y = from; y < to; y++) {
    const x = c.cx + Math.round(slant * lerp(share0, share1, (y - c.top) / c.H) * c.layout.chestW);
    for (let k = 0; k < width; k++) if (c.grid.get(x + k, y) >= 0) cells.push([x + k, y, k]);
  }
  return cells;
}

// Rows of cloth wrapped around the trunk, such as sashes and belts.
export function girdle(c, t, rows, extra) {
  const cells = [];
  for (let row = 0; row < rows; row++) {
    const reach = Math.round(c.half(t + row / c.H)) + extra;
    for (let x = c.cx - reach; x < c.cx + reach; x++) cells.push([x, c.y(t) + row, (x + 0.5 - c.cx) / reach]);
  }
  return cells;
}

// The sides a detail appears on: both from the front, only the near one in profile.
export const flanks = (c) => (c.profile ? [-c.profile] : [-1, 1]);

export const sideX = (c, side, distance) => columnAt(c.cx, side * distance);

export const FRONT = {
  buttons(c) {
    const level = c.at("fasteners");
    if (!level) return;
    const open = c.recipe.open;
    const from = open || resolvedCollar(c.values) === "v-neck" ? 0.44 : 0.25;
    const reach = open ? Math.round(open * c.W * 0.5) : 0;
    const x = open ? c.fx + reach + 1 : c.fx;
    const bottom = c.y(c.recipe.hem) - 1;
    const wide = c.at("seams") && c.H >= 28 ? c.px(1.4) : 0;
    // The placket: the edge of the upper front, with a second line on canvases
    // that have room for the band between them.
    if (!open) {
      const edge = trace([[x - 1 - wide, c.y(from - 0.05)], [x - 1 - wide, bottom]]);
      seam(c.body, edge);
      stitch(c.body, c.rendering, edge, -1, 0, true);
      if (wide) {
        const other = edge.map(([, y]) => [x + wide, y]);
        seam(c.body, other);
        stitch(c.body, c.rendering, other, 1, 0, true);
      }
    } else if (c.body.kind === "knit" && c.H >= 22) {
      const band = bandWidth(c.px);
      for (const side of [-1, 1]) {
        for (let y = c.y(0.12); y <= c.y(1) + 1; y++) for (let k = 0; k <= band; k++) buttonBand(c.body, c.rendering, c.fx + side * (reach + k) - (side > 0 ? 0 : 1), y, k, band);
        const large = c.H >= 48;
        const next = c.fx + side * (reach + band + (large ? 6 : 4));
        if (c.at("motifs") && !c.profile) cable(c.body, next, c.y(0.1), c.y(1) + 2, c.top, large);
      }
    }
    if (level < 2) return;
    const step = Math.max(4, Math.round(c.H * 0.165));
    for (let y = c.y(from) + 1; y < bottom - 1; y += step) if (open || c.body.has(x, y)) button(c, x + (open ? 1 : 0), y);
  },
  studs(c) {
    if (c.at("fasteners") < 2) return;
    for (let y = c.y(0.24); y < c.y(0.56); y += Math.max(4, c.px(5))) button(c, c.fx, y, c.palette.tones(c.values.bottomColor));
  },
  pocket(c) {
    const level = c.at("pockets");
    if (!level || c.small) return;
    const w = Math.max(3, Math.round(c.W * 0.18));
    const x = c.fx + Math.round(c.W * (c.profile ? -0.24 : 0.17));
    const y = c.y(0.38);
    const h = Math.max(3, Math.round(c.H * 0.13));
    if (["blazer", "sailor-uniform"].includes(c.values.topStyle)) {
      // A welt pocket, with a folded handkerchief on the blazer.
      if (c.values.topStyle === "blazer")
        piece(c, [[x + 0.5, y], [x + 0.5, y - c.px(1.5)], [x + w * 0.5, y - c.px(2.6)], [x + w - 0.5, y - c.px(1.2)], [x + w - 0.5, y]], c.accent[RAMP.light], 0);
      seam(c.body, trace([[x, y], [x + w - 1, y]]), 2);
      if (level > 1) seam(c.body, trace([[x, y + c.px(1.4)], [x + w - 1, y + c.px(1.4)]]));
      return;
    }
    seam(c.body, trace([[x, y], [x + w - 1, y]]), 2);
    if (level < 2) return;
    seam(c.body, trace([[x, y + 1], [x, y + h - 1], [x + w / 2, y + h], [x + w - 1, y + h - 1], [x + w - 1, y + 1]]));
    if (c.H >= 40) stitch(c.body, c.rendering, trace([[x + 2, y + 2], [x + 2, y + h - 3], [x + w / 2, y + h - 2], [x + w - 3, y + h - 3], [x + w - 3, y + 2]]));
  },
  "patch-pockets"(c) {
    if (!c.at("pockets") || c.H < 16) return;
    const w = Math.max(3, Math.round(c.W * 0.2));
    const y = c.y(0.72);
    for (const side of flanks(c)) {
      const x = Math.round(c.cx + side * c.half(0.7) * 0.62 - w / 2);
      // The pocket is knitted plain and lies on top of any cable.
      if (c.body.kind === "knit") for (let row = y; row < c.y(0.9); row++) for (let k = 0; k < w; k++) c.body.step(x + k, row, 0);
      seam(c.body, trace([[x, y], [x + w - 1, y]]), 2);
      stitch(c.body, c.rendering, trace([[x, y], [x + w - 1, y]]), 0, -1, true);
      if (c.at("pockets") > 1) seam(c.body, trace([[x, y + 1], [x, c.y(0.9)], [x + w - 1, c.y(0.9)], [x + w - 1, y + 1]]));
    }
  },
  "slant-pockets"(c) {
    const level = c.at("pockets");
    if (!level || c.H < 16) return;
    for (const side of flanks(c)) {
      const inner = sideX(c, side, c.half(0.66) * 0.56);
      const outer = sideX(c, side, c.half(0.8) * 0.78);
      const slit = trace([[inner, c.y(0.6)], [outer, c.y(0.76)]]);
      seam(c.body, slit, 2);
      stitch(c.body, c.rendering, slit, -side, 0, true);
      if (level > 1 && c.H >= 28) seam(c.body, trace([[inner + side * c.px(1.6), c.y(0.6) - 1], [outer + side * c.px(1.6), c.y(0.76) - 1]]), -1);
    }
  },
  "flap-pockets"(c) {
    const level = c.at("pockets");
    if (!level || c.H < 16) return;
    const w = Math.max(3, Math.round(c.W * 0.21));
    const y = c.y(0.82);
    const h = c.px(2.4);
    for (const side of flanks(c)) {
      const x = Math.round(c.cx + side * c.half(0.8) * 0.64 - w / 2);
      seam(c.body, trace([[x, y], [x + w - 1, y]]), 2);
      if (level < 2) continue;
      const flap = trace([[x, y + h], [x + w - 1, y + h]]);
      seam(c.body, flap);
      stitch(c.body, c.rendering, flap, 0, -1, true);
      if (!c.rendering.flat && !c.rendering.lightNone && h > 1) for (let i = 1; i < w - 1; i++) c.body.step(x + i, y + 1, 1);
    }
  },
  "welt-pockets"(c) {
    if (!c.at("pockets") || c.H < 16) return;
    const w = Math.max(3, Math.round(c.W * 0.16));
    for (const side of flanks(c)) {
      const x = Math.round(c.cx + side * c.half(0.66) * 0.58 - w / 2);
      seam(c.body, trace([[x, c.y(0.68) + (side < 0 ? 0 : 1)], [x + w - 1, c.y(0.68) + (side < 0 ? 1 : 0)]]), 2);
    }
  },
  "button-pair"(c) {
    seam(c.body, trace([[c.fx - 1, c.y(0.54)], [c.fx - 1, c.y(1) + 1]]), 2);
    if (c.at("fasteners") < 2) return;
    button(c, c.fx + 1, c.y(0.6));
    button(c, c.fx + 1, c.y(0.76));
  },
  "double-buttons"(c) {
    const level = c.at("fasteners");
    if (!level) return;
    const gap = Math.max(2, Math.round(c.W * 0.15));
    const base = c.recipe.open ? Math.round(c.recipe.open * c.W * 0.5) : 0;
    const edge = c.fx + gap + c.px(1.6);
    if (!c.recipe.open) seam(c.body, trace([[edge, c.y(0.08)], [edge, c.y(0.72)]]));
    if (level < 2) return;
    for (let y = c.y(0.28); y < c.y(0.95); y += Math.max(4, Math.round(c.H * 0.19)))
      for (const side of [-1, 1]) button(c, c.fx + side * (base + gap), y);
  },
  zip(c) {
    const level = c.at("fasteners");
    if (!level) return;
    const bottom = c.y(c.recipe.hem) - 1;
    // The metal of the closed zip beside the shadow of its tape.
    seam(c.body, trace([[c.fx - 1, c.y(0.02)], [c.fx - 1, bottom]]), 2);
    if (level < 2) return;
    for (let y = c.y(0.02); y < bottom; y++) c.put(c.fx, y, c.shirt[RAMP.shadow]);
    c.grid.rect(c.fx - 1, c.y(0.12), 2, c.px(3), c.accent[RAMP.light]);
  },
  "zip-edge"(c) {
    const level = c.at("fasteners");
    if (!level) return;
    const reach = Math.round(c.recipe.open * c.W * 0.5);
    const bottom = c.y(c.recipe.hem) - 1;
    for (const side of [-1, 1]) {
      const x = side < 0 ? c.fx - reach - 1 : c.fx + reach;
      const tape = trace([[x, c.y(0.2)], [x, bottom]]);
      seam(c.body, tape, 2);
      stitch(c.body, c.rendering, tape, side, 0);
      if (level > 1 && side > 0) for (let y = c.y(0.3); y < bottom; y++) c.put(x, y, c.shirt[patternMod(y - c.top, 6) < 3 ? RAMP.shadow : RAMP.base]);
    }
    if (level > 1) c.grid.rect(c.fx + reach, bottom - c.px(4), Math.min(2, c.px(1)), c.px(3), c.accent[RAMP.light]);
  },
  tie(c) {
    const w = Math.max(1, c.neckW * 0.13);
    const y0 = c.y(0.07);
    const y1 = c.y(c.recipe.front.includes("vest") ? 0.4 : 0.53);
    const knot = Math.max(1, Math.round(c.H * 0.06));
    const cells = [];
    for (let y = y0; y < y1; y++) {
      const row = y - y0;
      const half = row < knot ? w + 0.5 : Math.max(1, w * (0.55 + (row / Math.max(1, y1 - y0)) * 0.95)) * (y1 - y < w ? (y1 - y) / w : 1);
      const from = Math.round(c.fx - half);
      const width = Math.max(1, Math.round(c.fx + half) - from);
      for (let k = 0; k < width; k++) cells.push([from + k, y, across(c.rendering, k, width), row]);
    }
    castShadow(c, cells);
    // Diagonal stripes belong to the richer drawings.
    const striped = c.at("embroidery") > 1;
    for (const [x, y, slot, row] of cells) {
      const raised = striped && row > knot && patternMod(row - x + c.fx, c.px(4) + 1) < c.px(1);
      c.put(x, y, c.accent[row === knot && !c.small ? RAMP.deep : raised ? Math.min(RAMP.highlight, slot + 1) : slot]);
    }
  },
  bowtie(c) {
    ribbon(c, c.fx, c.y(0.1), Math.max(2, Math.round(c.neckW * 0.42)), c.accent, { tails: 0 });
  },
  vest(c) {
    if (!c.inner) return;
    const layer = addLayer(c, { ramp: c.palette.tones(c.values.bottomColor) });
    const reach = Math.round(c.neckW * 0.46);
    for (let x = c.fx - reach; x < c.fx + reach; x++) {
      const from = c.y(0.42 - (Math.abs(x + 0.5 - c.fx) / Math.max(1, reach)) * 0.2);
      for (let y = from; y < c.y(0.76); y++) {
        if (!c.inner.has(x, y)) continue;
        layer.paint(x, y, (x + 0.5 - c.fx) / (c.W * 0.5), 0);
        if (y === from) layer.step(x, y, -1);
      }
    }
    if (c.at("fasteners") > 1) for (let y = c.y(0.46); y < c.y(0.7); y += Math.max(3, c.px(4))) button(c, c.fx, y);
  },
  "vest-points"(c) {
    // The front ends in two points; between them the shirt or belt shows.
    const y = c.y(c.recipe.hem);
    for (const side of [-1, 1])
      for (const [x, py, nx] of cellsIn(c.grid, [[c.fx + side * 0.2, y - 2], [c.cx + side * c.half(0.9) * 0.9, y - 2], [c.fx + side * c.W * 0.13, y + c.H * 0.09]]))
        if (!c.profile || c.grid.get(x, py) >= 0) {
          c.body.paint(x, py, side * 0.35 + nx * 0.1, 0.1, 0, c.W * 0.5);
          darken(c, x, py + 1);
        }
  },
  ruffle(c) {
    const period = Math.max(3, c.px(3.4));
    const wide = c.px(1.4);
    const beside = [];
    for (let y = c.y(0.13); y < c.y(0.7); y++) {
      const at = patternMod(y - c.top, period);
      const reach = wide + (at < period - 2 ? 1 : 0);
      for (let x = c.fx - reach; x < c.fx + reach; x++) c.put(x, y, c.ramp[at === period - 1 ? RAMP.shadow : Math.max(RAMP.base, lean(c.rendering, x < c.fx ? -1 : 1))]);
      beside.push([c.fx - reach - 1, y], [c.fx + reach, y]);
    }
    if (c.H >= 16) seam(c.body, beside);
  },
  jabot(c) {
    const rows = Math.max(3, Math.round(c.H * 0.32));
    const tiers = rows >= 16 ? 3 : 2;
    const tall = rows / tiers;
    const y = c.y(0.04);
    const lobe = Math.max(3, c.px(3));
    for (let tier = 0; tier < tiers; tier++) {
      const cells = [];
      const from = Math.round(tier * tall);
      const to = Math.round((tier + 1) * tall);
      for (let row = from; row < to; row++) {
        const half = Math.max(1, Math.round(c.neckW * (0.17 + (tier / tiers) * 0.2 + ((row - from) / tall) * 0.16)));
        for (let x = c.fx - half; x < c.fx + half; x++) {
          const gap = !scallop(x - c.fx, lobe);
          // Each tier ends in scallops and shades the next one.
          if (row === to - 1 && rows > 5 && gap) continue;
          const crease = rows >= 9 && gap && row >= (from + to) / 2;
          cells.push([x, y + row, crease || (row === from && tier) ? RAMP.shadow : tone(c.rendering, ((x + 0.5 - c.fx) / half) * 0.8, 0)]);
        }
      }
      castShadow(c, cells);
      for (const [x, py, slot] of cells) c.put(x, py, c.shirt[slot]);
    }
    const size = c.px(c.small ? 1 : 1.8);
    stone(c.grid, c.fx - Math.ceil(size / 2), c.y(0.05), size, c.accent, c.rendering);
  },
  bow(c) {
    ribbon(c, c.fx, c.y(0.14), Math.max(2, Math.round(c.layout.shoulderW * 0.15 * (c.profile ? 0.8 : 1))), c.accent, { tails: 1.35 });
  },
  "big-bow"(c) {
    // It sits below the neckline, so the loops stand out from the skin.
    const y = c.y(c.H >= 20 ? 0.37 : 0.28);
    const w = Math.max(3, Math.round(c.layout.shoulderW * 0.23 * (c.profile ? 0.8 : 1)));
    ribbon(c, c.fx, y, w, c.accent, { tails: 1.35, wide: true });
    if (w < 8) return;
    // A jewel in the knot, with the ribbon showing around it.
    const size = Math.max(2, Math.round(w * 0.24) * 2 - 2);
    c.grid.rect(c.fx - size / 2 - 1, y - size / 2 - 1, size + 2, size + 2, c.accent[RAMP.base]);
    stone(c.grid, c.fx - size / 2, y - size / 2, size, c.palette.tones(c.values.irisColor), c.rendering);
  },
  strings(c) {
    if (c.small) return;
    const y = c.y(0.14);
    for (const side of [-1, 1]) {
      const x = c.fx + side * Math.max(1, Math.round(c.neckW * 0.24)) - (side > 0 ? 1 : 0);
      const length = Math.max(3, Math.round(c.H * 0.2)) + (side > 0 ? c.px(2) : 0);
      if (c.rendering.contact(1) && !c.rendering.lightNone) for (let row = 1; row < length; row++) darken(c, x + (c.rendering.lx > 0 ? -1 : 1), y + row);
      for (let row = 0; row < length; row++) c.put(x, y + row, c.shirt[row > length - 1 - c.px(1.6) ? RAMP.shadow : RAMP.base]);
    }
  },
  pouch(c) {
    if (c.small) return;
    const w = c.W * 0.36;
    const y0 = c.y(0.62);
    const y1 = c.y(0.89);
    const level = c.at("pockets");
    const slant = Math.max(2, Math.round((y1 - y0) * 0.62));
    for (const side of [-1, 1]) {
      const at = (share) => c.fx + side * Math.round(w * share) - (side > 0 ? 1 : 0);
      // The slanted hand openings are what makes it a pouch.
      seam(c.body, trace([[at(0.6), y0], [at(1), y0 + slant]]), 2);
      if (level) seam(c.body, trace([[at(1), y0 + slant], [at(1), y1]]));
      if (level > 1 && c.H >= 44) fold(c.body, c.rendering, at(0.84), y0 + slant, -side, 0.5, w * 0.4, 1, true);
    }
    const top = trace([[c.fx - Math.round(w * 0.6), y0], [c.fx + Math.round(w * 0.6) - 1, y0]]);
    seam(c.body, top);
    stitch(c.body, c.rendering, top, 0, 1);
  },
  cable(c) {
    if (c.H < 22 || !c.at("folds")) return;
    const columns = (c.H < 28 || c.profile ? [0] : [-0.27, 0, 0.27]).map((offset) => c.fx + Math.round(offset * c.W));
    for (const x of columns) cable(c.body, x, c.y(0.16), c.y(0.86), c.top, c.H >= 48);
  },
  straps(c) {
    const leather = c.palette.fixedRamp("leather");
    const w = Math.max(1, Math.round(c.layout.shoulderW * 0.07));
    const cells = diagonal(c, c.y(0.06), c.y(0.94), -0.32, 0.34, w);
    castShadow(c, cells);
    const sewn = c.at("stitching") && w > 3 ? (c.rendering.lx > 0 ? w - 2 : 1) : -1;
    for (const [x, y, k] of cells) c.put(x, y, leather[k === sewn && patternMod(y - c.top, 6) < 3 ? RAMP.highlight : across(c.rendering, k, w)]);
    if (!c.back && !c.small) buckle(c, c.cx + Math.round(lerp(-0.32, 0.34, 0.45) * c.layout.chestW) - 1, c.y(0.45), w + 2, Math.max(3, w), leather);
  },
  pouches(c) {
    if (c.small) return;
    const leather = c.palette.fixedRamp("leather");
    const y = c.y(0.84);
    const reach = Math.round(c.half(0.84));
    const tall = c.px(2);
    band(c, c.cx - reach, y, reach * 2, tall, (nx, row) => leather[tall > 1 && row === tall - 1 ? RAMP.deep : tone(c.rendering, nx)]);
    if (c.back) return;
    const size = Math.max(3, Math.round(c.layout.hipW * 0.18));
    const flap = Math.ceil(size * 0.45);
    for (const side of c.profile || c.H < 24 ? [c.profile || -1] : [-1, 1]) {
      const x = Math.round(c.cx + side * reach * 0.68 - size / 2);
      band(c, x, y, size, size + 1, (nx, row) => leather[row === flap ? RAMP.deep : row < flap ? RAMP.light : row === size ? RAMP.shadow : RAMP.base]);
      if (c.at("fasteners") > 1 && size > 3) button(c, x + Math.ceil(size / 2), y + flap, c.palette.fixedRamp("gold"));
    }
  },
  epaulettes(c) {
    // The board lies on the shoulder; its fringe belongs to the sleeve.
    const w = Math.max(2, Math.round(c.layout.shoulderW * 0.17));
    const tall = c.px(1.4);
    for (const side of c.profile ? [] : [-1, 1]) {
      const edge = Math.round(c.layout.shoulderW / 2) + 1;
      const x = side < 0 ? c.cx - edge : c.cx + edge - w;
      const y = c.top + Math.round(c.layout.slopeRows * 0.55);
      c.grid.rect(x, y, w, tall, c.accent[Math.max(RAMP.base, lean(c.rendering, side))]);
      if (tall > 1) c.grid.rect(x, y + tall - 1, w, 1, c.accent[RAMP.shadow]);
    }
  },
  cord(c) {
    if (c.values.topStyle === "haori") {
      // The two halves are tied together with a cord that ends in tassels.
      const y = c.y(0.42);
      const reach = Math.round(c.recipe.open * c.W * 0.5);
      for (const [x, py] of trace([[c.fx - reach - 1, y - 1], [c.fx - 1, y], [c.fx + reach, y - 1]])) c.put(x, py, c.accent[RAMP.light]);
      if (c.small) return;
      for (const side of [-1, 1]) {
        const x = side < 0 ? c.fx - c.u : c.fx;
        const end = Math.max(3, Math.round(c.H * 0.15)) + (side > 0 ? c.px(1.4) : 0);
        for (let row = 1; row < end; row++) c.put(side < 0 ? c.fx - 1 : c.fx, y + row, c.accent[side * c.rendering.lx > 0 ? RAMP.light : RAMP.base]);
        c.grid.rect(x, y + end, c.u, c.px(2.4), c.accent[RAMP.shadow]);
      }
      c.grid.rect(c.fx - 1, y - Math.floor(c.u / 2), 2, c.u + 1, c.accent[RAMP.base]);
      return;
    }
    const level = c.at("trim");
    if (!level) return;
    // Braided cord from the shoulder to the chest, with a second loop above it.
    const span = Math.round(c.W * 0.42);
    const shaded = c.H >= 16 && c.rendering.contact(1) && !c.rendering.lightNone;
    for (const depth of level > 1 && c.H >= 44 ? [0.16, 0.09] : [0.15])
      for (let i = 0; i <= span; i++) {
        const x = c.fx - span + i;
        const y = c.y(0.15) + Math.round(Math.sin((i / span) * Math.PI) * c.H * depth);
        const slot = c.H >= 28 && patternMod(i, 4) > 1 ? RAMP.base : RAMP.light;
        if (shaded) darken(c, x, y + c.u);
        c.put(x, y, c.accent[slot]);
        if (c.u > 1) c.put(x, y + 1, c.accent[Math.max(RAMP.shadow, slot - 1)]);
      }
  },
  sash(c) {
    const w = Math.max(2, Math.round(c.layout.shoulderW * 0.13));
    const cells = diagonal(c, c.y(0.06), c.y(1), 0.36, -0.36, w);
    castShadow(c, cells);
    const edged = c.at("trim") > 1 && w >= 5;
    for (const [x, y, k] of cells) {
      const slot = across(c.rendering, k, w);
      c.put(x, y, edged && (k === 1 || k === w - 2) ? c.shirt[Math.min(RAMP.base, slot)] : c.accent[slot]);
    }
    if (c.back || !c.at("embroidery")) return;
    // An order pinned where the sash crosses the chest.
    const size = c.px(3);
    stone(c.grid, c.cx + Math.round(lerp(0.36, -0.36, 0.4) * c.layout.chestW) + Math.floor((w - size) / 2), c.y(0.4), size, c.palette.fixedRamp("gold"), c.rendering);
  },
  lacing(c) {
    const level = c.at("fasteners");
    if (!level) return;
    const rows = level < 2 ? 1 : 3;
    const drop = c.px(1.6);
    for (let i = 0; i < rows; i++) {
      const y = c.y(0.12 + i * 0.085);
      const w = Math.max(1, Math.round(c.neckW * (0.46 - i * 0.12)));
      if (c.H >= 24) for (const [x, py] of trace([[c.fx + w - 1, y], [c.fx - w, y + drop]])) c.put(x, py, c.accent[RAMP.base]);
      for (const [x, py] of trace([[c.fx - w, y], [c.fx + w - 1, y + drop]])) c.put(x, py, c.accent[RAMP.light]);
    }
    if (rows < 2 || c.H < 20) return;
    // The loose ends of the lace.
    for (const side of [-1, 1]) for (let row = 0; row < c.px(3); row++) c.put(c.fx + side * c.px(1) - (side > 0 ? 1 : 0), c.y(0.38) + row, c.accent[RAMP.base]);
  },
  "corset-lace"(c) {
    const w = Math.max(1, Math.round(c.W * 0.1));
    const from = c.y(0.34);
    const to = c.y(Math.min(0.92, c.recipe.hem));
    // A modesty panel shows between the two laced edges.
    for (let y = from; y < to; y++) {
      for (let x = c.fx - w; x < c.fx + w; x++) c.body.step(x, y, -1);
      for (const x of [c.fx - w - 1, c.fx + w]) c.body.step(x, y, -2);
    }
    if (!c.at("fasteners")) return;
    const pitch = Math.max(4, c.px(5));
    // The strand below is darker, unless there are too few pixels to follow it.
    const under = c.accent[c.H < 24 ? RAMP.light : RAMP.base];
    for (let y = from + 1; y + pitch <= to + 1; y += pitch) {
      for (const [x, py] of trace([[c.fx + w - 1, y], [c.fx - w, y + pitch - 2]])) c.put(x, py, under);
      for (const [x, py] of trace([[c.fx - w, y], [c.fx + w - 1, y + pitch - 2]])) c.put(x, py, c.accent[RAMP.light]);
    }
  },
  boning(c) {
    if (c.small) return;
    if (c.at("folds"))
      for (const side of flanks(c))
        for (const share of c.H >= 24 && c.at("seams") ? [0.4, 0.72] : [0.58]) {
          const bone = [];
          for (let y = c.y(0.28); y < c.y(c.recipe.hem - 0.02); y++) bone.push([sideX(c, side, c.half((y - c.top) / c.H) * share), y]);
          seam(c.body, bone);
          stitch(c.body, c.rendering, bone, -side, 0, true);
        }
    if (!c.at("trim") || c.recipe.front.includes("big-bow")) return;
    // Lace along the upper edge.
    const reach = Math.round(c.half(0.27));
    const lobe = Math.max(4, c.px(4));
    for (let i = -reach; i < reach; i++) {
      const drop = scallop(i, lobe) ? c.px(1.4) : 0;
      for (let k = 0; k <= drop; k++) onto(c.grid, c.cx + i, c.y(0.255) + k, c.shirt[k === drop && drop ? RAMP.shadow : RAMP.base]);
    }
    // A ribbon is drawn through it.
    if (c.at("embroidery")) for (let i = -reach; i < reach; i++) c.body.paintOver(c.cx + i, c.y(0.255) + c.px(1.4) + 1, c.accent);
  },
  quilt(c) {
    if (c.small) return;
    if (c.H < 22) {
      // A small trunk has no room for crossing lines. Its padding is stitched
      // in upright channels.
      for (let x = 0; x < c.grid.width; x++) if (outward(x, c.cx) % 3 === 1) for (let y = c.y(0.2); y < c.y(1) + 2; y++) c.body.step(x, y, -1);
      return;
    }
    const size = c.H >= 60 ? 12 : c.H >= 28 ? 8 : 6;
    const rich = c.at("seams") && !c.rendering.lightNone && !c.rendering.flat;
    // Stitched lines pull the padding down; the top of each pad catches light.
    for (let y = c.y(0.18); y < c.y(1) + 2; y++)
      for (let x = 0; x < c.grid.width; x++) {
        if (!c.body.has(x, y)) continue;
        const a = patternMod(outward(x, c.cx) + (y - c.top), size);
        const b = patternMod(outward(x, c.cx) - (y - c.top), size);
        if (a === 0 || b === 0) c.body.step(x, y, -1);
        else if (rich && c.body.slot(x, y) === RAMP.base && a < size * 0.45 && b > size * 0.55) c.body.step(x, y, 1);
      }
  },
  emblem(c) {
    const half = Math.round(c.layout.chestW * (c.profile ? 0.34 : 0.3));
    const mail = addLayer(c, { ramp: c.palette.tones(materialColor(c.values.topColor, "metal")) });
    // Mail shows outside the cloth panel.
    for (let y = c.top + 1; y < c.top + c.H + 2; y++)
      for (let x = 0; x < c.grid.width; x++) {
        const dx = x + 0.5 - c.cx;
        if (Math.abs(dx) < half || !c.body.has(x, y)) continue;
        mail.paint(x, y, dx / Math.max(1, c.half((y - c.top) / c.H)), 0, -0.1);
        const slot = mail.slot(x, y);
        mail.step(x, y, mailSlot(c.rendering, slot, outward(x, c.cx), y - c.top) - slot);
      }
    if (c.H >= 14)
      for (const side of [-1, 1]) {
        const x = side < 0 ? c.cx - half : c.cx + half - 1;
        for (let y = c.y(0.12); y < c.y(1) + 2; y++) {
          if (c.rendering.contact(1) && !c.rendering.lightNone) darken(c, x + side, y);
          if (c.at("trim")) c.put(x, y, c.accent[Math.min(RAMP.base, lean(c.rendering, side))]);
        }
      }
    if (c.at("motifs") && !c.profile) return;
    // The charge is a cross with widening arms.
    const size = Math.max(2, Math.round(c.H * 0.14));
    const x = c.profile ? c.fx - Math.round(c.profile * size * 0.5) : c.cx;
    const y = c.y(0.36);
    const arm = Math.max(1, Math.round(size * 0.28));
    const flare = c.H >= 24 ? 0.24 : 0;
    for (let j = -size; j < size; j++)
      for (let i = -size; i < size; i++) {
        const a = Math.abs(i + 0.5);
        const b = Math.abs(j + 0.5);
        if (a >= arm + Math.max(0, b - arm) * flare && b >= arm + Math.max(0, a - arm) * flare) continue;
        onto(c.grid, x + i, y + j, c.accent[c.H < 20 ? RAMP.base : tone(c.rendering, (i + 0.5) / size, (j + 0.5) / size)]);
      }
  },
  bib(c) {
    const layer = addLayer(c, { ramp: c.palette.tones(c.values.bottomColor), pattern: c.values.bottomPattern });
    if (c.back) {
      // Behind, the straps cross between the shoulder blades and run down to
      // the raised waistband.
      const w = Math.max(1, Math.round(c.layout.shoulderW * 0.07));
      const reach = c.W * 0.31;
      const rows = c.y(0.82) - c.top;
      const from = Math.round(c.layout.slopeRows * 0.5);
      for (const side of [1, -1]) {
        const cells = [];
        for (let row = from; row < rows; row++) {
          const x = columnAt(c.cx, side * lerp(reach, -reach, (row - from) / Math.max(1, rows - from)));
          for (let k = 0; k < w; k++) if (c.grid.get(x - side * k, c.top + row) >= 0) cells.push([x - side * k, c.top + row, side > 0 ? w - 1 - k : k]);
        }
        castShadow(c, cells);
        for (const [x, y, k] of cells) c.put(x, y, layer.ramp[across(c.rendering, k, w)]);
      }
      const band = Math.max(1, Math.round(c.H * 0.1));
      for (const [x, y, nx] of girdle(c, 0.82 - band / c.H, band, 0)) layer.paint(x, y, nx, 0, 0, c.W / 2);
      return;
    }
    const w = Math.max(2, Math.round(c.W * 0.31));
    const from = c.y(0.34);
    const cells = [];
    for (let y = from; y < c.y(0.82); y++) for (let x = c.fx - w; x < c.fx + w; x++) if (!c.profile || c.grid.get(x, y) >= 0) cells.push([x, y]);
    castShadow(c, cells);
    for (const [x, y] of cells) layer.paint(x, y, ((x + 0.5 - c.fx) / w) * 0.8, 0, 0, w);
    for (let x = c.fx - w; x < c.fx + w; x++) layer.step(x, from, 1);
    const strap = Math.max(1, Math.round(c.layout.shoulderW * 0.07));
    const top = c.top + Math.round(c.layout.slopeRows * 0.5);
    for (const side of [-1, 1]) {
      const x = side < 0 ? c.fx - w : c.fx + w - strap;
      for (let y = top; y <= from; y++) for (let k = 0; k < strap; k++) onto(c.grid, x + k, y, layer.ramp[across(c.rendering, k, strap)]);
      const rim = strap > 2 ? 1 : 0;
      if (!c.small) buckle(c, x - rim, from - 1, strap + rim * 2, Math.max(2, strap), layer.ramp);
    }
    if (c.H < 14) return;
    for (const side of [-1, 1]) {
      const x = side < 0 ? c.fx - w : c.fx + w - 1;
      const edge = trace([[x, from + 1], [x, c.y(0.8)]]);
      seam(layer, edge);
      stitch(layer, c.rendering, edge, -side * 2, 0);
    }
    // The chest pocket.
    if (!c.at("pockets")) return;
    const p = Math.round(w * 0.56);
    seam(layer, trace([[c.fx - p, c.y(0.48)], [c.fx + p - 1, c.y(0.48)]]), 2);
    if (c.at("pockets") > 1) seam(layer, trace([[c.fx - p, c.y(0.48) + 1], [c.fx - p, c.y(0.64)], [c.fx + p - 1, c.y(0.64)], [c.fx + p - 1, c.y(0.48) + 1]]));
    if (c.at("embroidery")) for (let x = c.fx - p + 1; x < c.fx + p - 1; x++) layer.paintOver(x, c.y(0.48) + 2, c.accent);
  },
  "side-stripe"(c) {
    const wide = c.px(1.2);
    const dye = (x, y, ramp, lit) => {
      if (c.body.has(x, y)) onto(c.grid, x, y, ramp[c.body.slot(x, y) < RAMP.base ? lit - 1 : lit]);
    };
    for (let y = c.y(0.1); y < c.y(c.recipe.hem); y++)
      for (const side of flanks(c)) {
        const reach = Math.round(c.half((y - c.top) / c.H) * (c.profile ? 0.3 : 1));
        for (let k = 1; k <= wide; k++) dye(side < 0 ? c.cx - reach + k : c.cx + reach - 1 - k, y, c.accent, RAMP.light);
      }
    // A band across the chest, doubled by a thin line where it fits.
    const y = c.y(0.3);
    for (let x = 0; x < c.grid.width; x++) {
      for (let k = 0; k < wide; k++) dye(x, y + k, c.accent, RAMP.base);
      if (c.at("trim") > 1 && c.H >= 24) dye(x, y + wide + 1, c.shirt, RAMP.base);
    }
  },
  graphic(c) {
    const s = Math.max(2, Math.round(c.W * 0.2));
    const y = c.y(0.34);
    for (const [x, py, nx] of cellsIn(c.grid, [[c.fx, y - s * 0.5], [c.fx + s, y + s], [c.fx - s, y + s]])) onto(c.grid, x, py, c.accent[tone(c.rendering, nx * 0.7, 0)]);
    if (!c.small) polygon(c.grid, [[c.fx, y + s * 0.3], [c.fx + s * 0.4, y + s], [c.fx - s * 0.4, y + s]], c.ramp[RAMP.deep]);
    ontoRect(c.grid, c.fx - s, y + s + 1, s * 2, c.px(1), c.accent[RAMP.light]);
    // A line of lettering: blocks of different length.
    if (!c.at("trim") || c.H < 24) return;
    let x = c.fx - s;
    for (const length of [2, 3, 2, 4, 3, 2]) {
      const w = length * c.u;
      if (x + w > c.fx + s) break;
      ontoRect(c.grid, x, y + s + c.px(1) + 2, w, c.u, c.shirt[RAMP.base]);
      x += w + c.u;
    }
  },
  "sash-waist"(c) {
    const h = Math.max(1, Math.round(c.H * 0.14));
    const y = c.y(0.62);
    const layer = addLayer(c, { ramp: c.accent, kind: "silk" });
    const cells = girdle(c, 0.62, h, c.small ? 0 : 1);
    castShadow(c, cells);
    for (const [x, py, nx] of cells) layer.paint(x, py, nx, 0, 0, c.W / 2);
    const reach = Math.round(c.half(0.68)) + 1;
    const line = (from, to) => seam(layer, trace([[c.cx - reach, from], [c.cx + reach, to]]));
    // Folds run along the wrapped cloth, slightly aslant.
    if (h >= 4 && c.at("folds")) for (const t of h >= 7 ? [0.3, 0.62] : [0.5]) line(y + Math.round(h * t) - 1, y + Math.round(h * t));
    if (h > 1) line(y + h - 1, y + h - 1);
    if (c.H < 14) return;
    const middle = y + Math.round(h / 2);
    if (c.back) ribbon(c, c.cx, middle, Math.max(3, Math.round(c.W * 0.3)), c.accent, { tails: 1.5, wide: true });
    else ribbon(c, c.fx + Math.round(c.W * (c.profile ? -0.3 : 0.26)), middle, Math.max(2, Math.round(c.W * 0.13)), c.accent, { tails: 1.9 });
  },
  "apron-top"(c) {
    const reach = Math.round(c.half(0.66)) + 1;
    const tall = c.px(1.8);
    const waist = () => band(c, c.cx - reach, c.y(0.68), reach * 2, tall, (nx, row) => c.accent[row && row === tall - 1 ? RAMP.shadow : tone(c.rendering, nx)]);
    if (c.back) {
      waist();
      if (c.H >= 14) ribbon(c, c.cx, c.y(0.7), Math.max(3, Math.round(c.W * 0.32)), c.shirt, { tails: 1.6, wide: true });
      return;
    }
    const w = Math.max(2, Math.round(c.W * 0.28));
    const layer = addLayer(c, { ramp: c.shirt });
    const cells = [];
    for (let y = c.y(0.24); y < c.y(1) + 2; y++) for (let x = c.fx - w; x < c.fx + w; x++) if (c.grid.get(x, y) >= 0) cells.push([x, y]);
    castShadow(c, cells);
    for (const [x, y] of cells) layer.paint(x, y, ((x + 0.5 - c.fx) / w) * 0.7, 0, 0, w);
    if (c.H >= 14) {
      // A frill runs up both sides of the bib.
      const period = Math.max(3, c.px(3.2));
      for (const side of [-1, 1]) {
        const x = side < 0 ? c.fx - w : c.fx + w - 1;
        for (let y = c.y(0.24); y < c.y(0.68); y++) {
          if (!scallop(y - c.top, period)) layer.step(x, y, -1);
          layer.step(x - side * (c.px(1.2) + 1), y, -1);
        }
      }
      seam(layer, trace([[c.fx - w, c.y(0.24)], [c.fx + w - 1, c.y(0.24)]]));
    }
    waist();
  },
  stole(c) {
    const w = Math.max(1, Math.round(c.layout.shoulderW * 0.09));
    const bottom = c.y(1) + 2;
    const edged = w > 3 && c.at("trim") > 1;
    for (const side of [-1, 1]) {
      const x = side < 0 ? c.fx - w - c.px(1) : c.fx + c.px(1);
      const cells = [];
      for (let y = c.y(0.5); y < bottom; y++) for (let k = 0; k < w; k++) if (c.grid.get(x + k, y) >= 0) cells.push([x + k, y, k]);
      castShadow(c, cells);
      for (const [px, y, k] of cells) c.put(px, y, c.accent[edged && (k === 0 || k === w - 1) ? RAMP.deep : across(c.rendering, k, w)]);
      if (!c.at("trim") || w < 3) continue;
      // Woven bars across the band.
      for (let y = c.y(0.58); y < bottom - 1; y += c.px(6)) for (let k = 1; k < w - 1; k++) c.put(x + k, y, c.shirt[RAMP.shadow]);
    }
  },
  obi(c) {
    const h = Math.max(2, Math.round(c.H * 0.27));
    const y = c.y(0.54);
    const layer = addLayer(c, { ramp: c.accent, kind: "silk" });
    const cells = girdle(c, 0.54, h, c.small ? 0 : 1);
    castShadow(c, cells, 1.4);
    for (const [x, py, nx] of cells) layer.paint(x, py, nx, 0, 0, c.W / 2);
    const reach = Math.round(c.half(0.66)) + 1;
    const line = (row, steps) => seam(layer, trace([[c.cx - reach, y + row], [c.cx + reach, y + row]]), steps);
    if (h > 3) line(h - 1, 2);
    if (c.at("trim")) line(0, -1);
    if (c.at("folds") > 1 && h >= 8) for (const t of [0.26, 0.76]) line(Math.round(h * t), 1);
    // A thin cord holds the wrapped belt.
    const cord = Math.max(1, Math.round(h * 0.16));
    const from = y + Math.floor(h / 2);
    for (const [x, py, nx] of cells)
      if (py >= from && py < from + cord) c.put(x, py, c.shirt[cord > 1 && py === from + cord - 1 ? RAMP.shadow : Math.min(RAMP.base, tone(c.rendering, nx))]);
    if (c.H < 14) return;
    if (!c.back) {
      button(c, c.fx, from);
      return;
    }
    // The drum knot of a formal obi.
    const w = Math.round(c.W * 0.3);
    const tall = h + c.px(5);
    band(c, c.cx - w, y - c.px(3), w * 2, tall, (nx, row, x, py) => c.accent[row === 0 || row === c.px(5) ? RAMP.light : row === tall - 1 || Math.abs(nx) > 0.94 ? RAMP.deep : tone(c.rendering, nx, 0, x, py)]);
    band(c, c.cx - w, from, w * 2, cord, c.shirt[RAMP.base], 0);
  },
  cuirass(c) {
    const { cx, body } = c;
    const shaded = !c.rendering.flat && !c.rendering.lightNone;
    const ridge = c.fx;
    if (!c.back) {
      // The breastplate has a ridge: one side of it faces the light.
      const right = c.rendering.lx > 0;
      for (let y = c.y(0.08); y < c.y(0.58); y++) {
        body.step(ridge - (right ? 1 : 0), y, -2);
        if (shaded) for (let k = 0; k < c.u; k++) body.step(ridge + (right ? k : -1 - k), y, 2);
      }
      const chest = Math.round(c.W * 0.42);
      const under = [[], []];
      for (let i = 0; i <= chest; i++) {
        const y = c.y(0.46) + Math.round(bump(i / chest, 0.5, 0.45) * c.H * 0.08);
        [ridge - 1 - i, ridge + i].forEach((x, k) => {
          under[k].push([x, y]);
          body.step(x, y, -2);
          if (shaded) body.step(x, y + 1, 1);
        });
      }
      for (const cells of under) chase(body, c.rendering, cells, c.H * 0.3);
    } else {
      seam(body, trace([[cx - 1, c.y(0.1)], [cx - 1, c.y(0.6)]]), 2);
      if (c.H >= 20) for (const side of [-1, 1]) seam(body, trace([[cx + side * c.W * 0.4, c.y(0.24)], [cx + side * c.W * 0.14, c.y(0.44)]]));
    }
    // Lames let the waist bend.
    for (const t of c.H < 20 ? [0.7] : [0.61, 0.73]) {
      const reach = Math.round(c.half(t)) + 1;
      const lame = trace([[cx - reach, c.y(t)], [cx + reach, c.y(t)]]);
      seam(body, lame, 2);
      chase(body, c.rendering, lame, c.H * 0.11);
      if (c.H >= 20 && shaded) seam(body, trace([[cx - Math.round(reach * 0.7), c.y(t) + 1], [cx + Math.round(reach * 0.7), c.y(t) + 1]]), -1);
    }
    if (c.at("gearFittings") > 1 && !c.profile)
      for (const side of [-1, 1]) for (const [share, t] of [[0.84, 0.3], [0.8, 0.52], [0.84, 0.66]]) button(c, cx + side * Math.round(c.half(t) * share), c.y(t));
    if (c.back || c.H < 14) return;
    if (c.at("trim") && c.H >= 22)
      for (const side of c.profile ? [] : [-1, 1])
        for (const [x, y] of trace([[sideX(c, side, c.neckW * 0.62), c.y(0.07)], [sideX(c, side, c.arm), c.y(0.22)]])) onto(c.grid, x, y, c.accent[Math.min(RAMP.light, lean(c.rendering, side))]);
    if (c.at("motifs")) return;
    const size = Math.max(2, Math.round(c.W * 0.09));
    stone(c.grid, ridge - Math.ceil(size / 2), c.y(0.22), size, c.accent, c.rendering);
  },
  circuit(c) {
    const glow = c.accent;
    for (const side of flanks(c)) {
      const at = (share) => c.fx + Math.round(side * share * c.W) - (side > 0 ? 1 : 0);
      if (c.at("seams")) seam(c.body, trace([[at(0.42), c.y(0.3)], [at(0.2), c.y(0.3)]]), 2);
      for (const [x, y] of trace([[at(0.13), c.y(0.08)], [at(0.13), c.y(0.42)], [at(0.34), c.y(0.52)], [at(0.34), c.y(0.94)]])) {
        onto(c.grid, x, y, glow[RAMP.light]);
        // Larger suits show the light falling on the panel beside the line.
        if (c.H >= 48) onto(c.grid, x - side, y, glow[RAMP.shadow]);
      }
      if (c.at("trim") > 1 && c.H >= 24) for (const t of [0.66, 0.78]) ontoRect(c.grid, at(0.34) + (side > 0 ? -c.px(3) : 1), c.y(t), c.px(3), 1, glow[RAMP.base]);
    }
  },
  core(c) {
    const size = Math.max(2, Math.round(c.W * 0.15));
    const x = c.fx - Math.floor(size / 2);
    c.grid.rect(x - 1, c.y(0.24) - 1, size + 2, size + 2, c.ramp[RAMP.deep]);
    stone(c.grid, x, c.y(0.24), size, c.accent, c.rendering);
  },
};

// Ribbons are tied over the collar, so they are drawn after it.
export const OVER_COLLAR = new Set(["bow", "bowtie"]);

export const BACK_VISIBLE = new Set(["bib", "epaulettes", "quilt", "emblem", "side-stripe", "sash-waist", "obi", "sash", "straps", "pouches", "cuirass", "apron-top"]);
