// Capes, cloaks, scarves and hoods: hanging cloth with folds, hems and trim.
import { RAMP } from "../../character-engine/palette.js";
import { characterRendering, hash2, tone } from "../../character-engine/shading.js";
import { Grid } from "../core/pixels.js";
import { bump, clamp, ellipse, lerp, polygon, smooth } from "./draw.js";
import {
  bezier,
  facing,
  finish,
  knobTone,
  LIMIT,
  litSide,
  lozenge,
  planeSlot,
  px,
  seamOf,
  slotOf,
  stroke,
  threaded,
} from "./gear-tools.js";

/* -------------------------------------------------------------------------- */
/* Hanging cloth                                                              */
/* -------------------------------------------------------------------------- */

// Cloth is planned in shades first and dyed at the end. Folds, borders and
// contact shadows can then build on each other without knowing any colour. The
// one exception is a strict palette in which cloth and shadow look the same:
// `plain` cloth shows its folds as thin dark lines instead.
function bolts(width, height, plain = false) {
  return { width, height, plain, shade: new Int8Array(width * height).fill(-1), dye: new Uint8Array(width * height) };
}

export const plainCloth = (ramp) => ramp[RAMP.shadow] === ramp[RAMP.base];

export function lay(cloth, x, y, slot, dye = 0) {
  if (x < 0 || y < 0 || x >= cloth.width || y >= cloth.height) return;
  cloth.shade[y * cloth.width + x] = slot;
  cloth.dye[y * cloth.width + x] = dye;
}

// Moves one spot a few shades. Flat shading has a single shadow, and without
// light only the lines of a fold remain, one shade below the cloth.
export function bend(cloth, rendering, x, y, steps) {
  if (x < 0 || y < 0 || x >= cloth.width || y >= cloth.height) return;
  const cell = y * cloth.width + x;
  const slot = cloth.shade[cell];
  if (slot < 0) return;
  if (rendering.flat || rendering.lightNone) {
    if (steps < 0) cloth.shade[cell] = RAMP.shadow;
    return;
  }
  cloth.shade[cell] = clamp(slot + steps, rendering.figure < 44 && !cloth.plain ? RAMP.shadow : RAMP.deep, Math.max(slot, RAMP.light));
}

// A stitch or a shade that ended up alone joins its neighbours first: its own
// thread if there is one beside it, otherwise the cloth around it. Without
// highlights every material keeps two plain shades.
export function hang(grid, cloth, dyes, rendering) {
  const { width, height, shade, dye } = cloth;
  const around = [-1, 1, -width, width, -width - 1, 1 - width, width - 1, width + 1];
  for (let y = 1; y < height - 1; y++)
    for (let x = 1; x < width - 1; x++) {
      const cell = y * width + x;
      if (shade[cell] < 0 || around.some((step) => shade[cell + step] === shade[cell] && dye[cell + step] === dye[cell])) continue;
      const next = around.find((step) => shade[cell + step] >= 0 && dye[cell + step] === dye[cell]) ?? around.find((step) => shade[cell + step] >= 0);
      if (next === undefined) continue;
      shade[cell] = shade[cell + next];
      dye[cell] = dye[cell + next];
    }
  const cap = rendering.level("gearHighlights") ? RAMP.specular : RAMP.base;
  const threads = dyes.map(threaded);
  for (let cell = 0; cell < shade.length; cell++)
    if (shade[cell] >= 0) grid.pixels[cell] = threads[dye[cell]][Math.min(cap, shade[cell])];
}

// One valley of a fold, thin where it starts and open where it ends. The wall
// on the side of the light turns away from it and is dark; the lap across the
// valley catches the light. The bottom of a wide valley is darker still.
export function valley(cloth, rendering, points, radius, lap = true) {
  const end = points[points.length - 1];
  const samples = clamp(Math.ceil(Math.hypot(end[0] - points[0][0], end[1] - points[0][1]) * 1.5), 10, 240);
  const lit = lap && rendering.level("gearHighlights") > 0;
  // Which side of the line the light comes from, decided once per point of the
  // line, so a wall never changes its shade from row to row. A fold that points
  // straight at the light still needs a dark side.
  const walls = Array.from({ length: samples + 1 }, (_, i) => {
    const [x, y] = bezier(points, Math.max(0, i / samples - 0.03));
    const [x2, y2] = bezier(points, Math.min(1, i / samples + 0.03));
    const run = Math.hypot(x2 - x, y2 - y) || 1;
    const amount = facing(rendering, (y - y2) / run, (x2 - x) / run);
    return (Math.abs(amount) < 0.2 ? (y - y2) * litSide(rendering) : amount) >= 0 ? 1 : -1;
  });
  stroke({ set: (x, y, code) => bend(cloth, rendering, x, y, code === 3 ? 1 : -code) }, points,
    (t) => (rendering.lightNone || cloth.plain ? 0.62 : Math.max(0.62, radius(t))),
    (nx, ny, t, x, y, side) => {
      const r = radius(t);
      if (cloth.plain) return 2;
      if (rendering.lightNone || r < 1.15) return 1;
      if (side * walls[Math.round(t * samples)] >= 0) return r > 2.4 && Math.abs(side) < 0.44 ? 2 : 1;
      return Math.abs(side) < 0.22 ? 1 : lit && Math.abs(side) < 0.8 ? 3 : -1;
    }, samples);
}

// Rows of cloth between two edges. Both edges are rounded on their own, so a
// slanted side climbs in even steps instead of wobbling with the width.
export function drape(rows, middle, half, paint) {
  for (let row = 0; row < rows; row++) {
    const h = half(row);
    const center = middle(row);
    const left = Math.round(center - h);
    const right = Math.max(left + 1, Math.round(center + h));
    for (let x = left; x < right; x++) paint((x + 0.5 - center) / Math.max(0.5, h), row, x, x - left, right - left);
  }
}

// Folds of each drape: start, bend and end as [across, down], then the width.
// `across` runs from -1 to 1 over the cloth at that height, `down` from the
// shoulder to the hem. Long folds come first and carry the hem; short ones fill
// the panels between them on larger sprites. They are placed by hand and never
// evenly, because even folds turn into stripes.
const FOLDS = {
  cape: {
    long: [
      [-0.56, 0.05, -0.38, 0.5, -0.5, 1], [0.5, 0.03, 0.54, 0.45, 0.4, 1], [-0.12, 0.5, -0.05, 0.72, -0.03, 0.8],
      [-0.9, 0.16, -0.75, 0.55, -0.83, 0.75], [0.88, 0.12, 0.84, 0.6, 0.77, 0.9],
    ],
    short: [
      [0.24, 0.46, 0.17, 0.7, 0.19, 0.5], [-0.3, 0.62, -0.24, 0.8, -0.27, 0.45], [0.63, 0.55, 0.6, 0.8, 0.6, 0.45],
      [-0.68, 0.52, -0.62, 0.8, -0.67, 0.4], [0.1, 0.74, 0.09, 0.9, 0.09, 0.35],
    ],
  },
  cloak: {
    long: [
      [-0.5, 0.04, -0.62, 0.45, -0.5, 1], [0.22, 0.12, 0.36, 0.5, 0.3, 1], [0.74, 0.05, 0.7, 0.5, 0.74, 0.8],
      [-0.12, 0.3, -0.16, 0.65, -0.1, 0.85], [-0.86, 0.1, -0.84, 0.5, -0.86, 0.7],
    ],
    short: [
      [0.52, 0.44, 0.55, 0.7, 0.53, 0.5], [-0.32, 0.55, -0.34, 0.8, -0.3, 0.45], [0.1, 0.5, 0.12, 0.8, 0.1, 0.45],
      [-0.7, 0.6, -0.68, 0.8, -0.69, 0.4], [0.92, 0.4, 0.9, 0.7, 0.91, 0.4],
    ],
  },
  lining: {
    long: [[-0.56, 0.16, -0.6, 0.55, -0.68, 1], [0.54, 0.2, 0.68, 0.6, 0.6, 1]],
    short: [
      [-0.36, 0.5, -0.42, 0.75, -0.46, 0.6], [0.84, 0.4, 0.8, 0.7, 0.82, 0.55], [-0.86, 0.45, -0.84, 0.7, -0.87, 0.5],
      [0.36, 0.6, 0.38, 0.8, 0.41, 0.5],
    ],
  },
  side: {
    long: [[-0.3, 0.04, -0.4, 0.5, -0.3, 1], [0.4, 0.1, 0.24, 0.5, 0.36, 1]],
    short: [[0.05, 0.42, 0.02, 0.7, 0.04, 0.55], [-0.72, 0.3, -0.7, 0.6, -0.68, 0.6], [0.76, 0.42, 0.68, 0.7, 0.72, 0.5]],
  },
  shoulders: {
    long: [
      [-0.5, 0.2, -0.46, 0.6, -0.54, 1], [0.44, 0.26, 0.52, 0.6, 0.48, 1], [-0.06, 0.5, -0.02, 0.7, 0.02, 0.7],
      [0.84, 0.3, 0.82, 0.6, 0.83, 0.7], [-0.86, 0.34, -0.84, 0.6, -0.86, 0.7],
    ],
    short: [
      [-0.26, 0.56, -0.24, 0.8, -0.25, 0.45], [0.24, 0.5, 0.26, 0.7, 0.24, 0.45], [0.66, 0.6, 0.68, 0.8, 0.67, 0.4],
      [-0.7, 0.58, -0.7, 0.8, -0.7, 0.4],
    ],
  },
};

// The folds that fit into a drape of this width: long ones first, short ones
// only where the panels between them would otherwise be empty.
function foldsOf(kind, rendering, span) {
  const { long, short } = FOLDS[kind];
  const main = long.slice(0, clamp(Math.floor(span / 14), 2, 5));
  const extra = rendering.level("gearHighlights") ? clamp(Math.floor((span - 78) / 26), 0, 5) : 0;
  return { main, all: [...main, ...short.slice(0, extra)] };
}

// How far the hem is lifted at one place, from 0 on a ridge to 1 in a valley.
function hemLift(folds, across, reach = 0.24) {
  let most = 0;
  for (const [, , , , at, wide] of folds) most = Math.max(most, wide * Math.pow(Math.max(0, 1 - Math.abs(across - at) / reach), 1.7));
  return most;
}

// How high the valleys of a hem rise when it may move `high` rows at most.
function hemWave(rendering, high) {
  const waves = rendering.level("contourBreaks");
  return waves ? Math.max(1, high * (waves > 1 ? 1 : 0.7)) : 0;
}

// Borders are measured from the hem upward, so they follow every fold. `along`
// is the pixel position on the border and decides where a motif repeats. `room`
// is the height of the cloth; a border never takes more than its share of it.
function borderAt(kit, gap, along, { room = Infinity, embroidered = true } = {}) {
  const { rendering, B } = kit;
  const trim = rendering.level("trim");
  if (!trim) return 0;
  const rows = trim > 1 ? px(B * 0.026) : 1;
  if (gap < rows) return 1;
  const stitched = embroidered ? rendering.level("embroidery") : 0;
  if (!stitched || B < 40) return 0;
  const from = rows + 1 + Math.round(B / 80);
  const wave = (step) => ((along % step) + step) % step;
  // A row of lozenges between two stitched lines, or a single line where the
  // cloth is too short for that.
  const tall = Math.max(5, 2 * Math.round(B * 0.028) + 1);
  if (stitched < 2 || room < (tall + 4) * 3.4) return gap >= from && gap < from + 1 ? 1 : 0;
  const at = gap - from;
  if (at < 0 || at >= tall + 4) return 0;
  if (at < 1 || at >= tall + 3) return 1;
  const reach = (tall - 1) / 2;
  const spot = Math.abs(wave(tall + 3) - reach) + Math.abs(at - 2 - reach);
  return spot <= reach && (tall < 7 || spot >= reach - 1 || spot < 1) ? 1 : 0;
}

/* -------------------------------------------------------------------------- */
/* Drapes behind the body                                                     */
/* -------------------------------------------------------------------------- */

// Shoulder line that clears the arms, measured in rows below the neck base.
function shoulderDrape(layout, ease = 1) {
  const neck = layout.neckW * 0.6 + 1;
  const outer = layout.shoulderW / 2 + layout.arm.thickness * 0.46 + ease;
  const drop = layout.slopeRows + layout.arm.thickness * 0.35;
  return { neck, outer, drop, half: (d) => (d >= drop ? outer + (d - drop) * 0.17 : lerp(neck, outer, Math.pow(clamp((d + 1) / (drop + 1), 0, 1), 0.62))) };
}

// The cloth that covers the shoulders of a cape or a cloak. Its hem ends `depth`
// rows below the neck and rises by `curve` toward the arms.
function shoulderPiece(layout, cloak) {
  const B = layout.bodyH;
  const ease = cloak ? Math.max(1, B * 0.02) : 1;
  const line = shoulderDrape(layout, ease);
  const depth = Math.round(line.drop + (cloak ? layout.arm.left.upperLen * 1.02 : layout.arm.thickness * 0.72));
  return { ease, depth, curve: B * (cloak ? 0.03 : -0.03), lift: cloak ? 0.022 : 0, half: line.half(depth) };
}

// Its shadow on the long cloth below, which keeps the shape of that hem.
function shadeUnder(cloth, rendering, { depth, curve, lift, half }, B, cx, y0) {
  const deep = rendering.lightNone ? 0 : rendering.contact(Math.max(1, B * 0.02));
  if (!deep) return;
  const folds = foldsOf("shoulders", rendering, half * 2);
  const wave = hemWave(rendering, B * lift);
  for (let x = Math.ceil(cx - half); x < cx + half; x++) {
    const across = (x + 0.5 - cx) / half;
    const end = Math.floor(depth - curve * across * across - wave * hemLift(folds.main, across));
    for (let row = 1; row <= deep; row++) bend(cloth, rendering, x, y0 + end + row, -1);
  }
}

// The woven crest on the back of a cape: a lozenge, or a full coat of arms.
function crest(cloth, kit, x, y, r) {
  const { rendering } = kit;
  const mark = (px0, py0, slot) => {
    const cell = py0 * cloth.width + px0;
    if (cloth.shade[cell] >= 0) lay(cloth, px0, py0, slot, 1);
  };
  const relief = (nx, ny) => planeSlot(rendering, facing(rendering, nx, ny), 0.2);
  const line = Math.max(1.5, r * 0.3);
  polygon({ set: mark }, lozenge(x, y, r, r * 1.35), relief);
  polygon({ set: (px0, py0, slot) => lay(cloth, px0, py0, slot, 0) }, lozenge(x, y, r - line, (r - line) * 1.35), RAMP.base);
  if (!rendering.level("motifs")) {
    if (r > 6) polygon({ set: mark }, lozenge(x, y, r * 0.3, r * 0.42), relief);
    return;
  }
  // The full crest: a star in the lozenge, two wings beside it and a pendant.
  const arm = Math.max(2, Math.round(r * 0.5));
  for (let d = -arm; d <= arm; d++) {
    mark(Math.floor(x), Math.round(y) + d, RAMP.light);
    mark(Math.floor(x) - 1, Math.round(y) + d, RAMP.light);
    mark(Math.floor(x) - 1 + d, Math.round(y), RAMP.light);
    mark(Math.floor(x) - 1 + d, Math.round(y) - 1, RAMP.light);
  }
  for (const side of [-1, 1])
    for (let i = 0; i < 3; i++) {
      const [fx, fy] = [x + side * r * 1.15, y + r * (0.55 - i * 0.42)];
      const reach = side * r * (0.95 + i * 0.28);
      const quill = [[fx, fy], [fx + reach * 0.7, fy + r * 0.05], [fx + reach, fy - r * (0.35 + i * 0.12)]];
      stroke({ set: mark }, quill, (t) => Math.max(0.7, r * 0.13 * (1.1 - t * 0.6)), relief, 20);
    }
  polygon({ set: mark }, lozenge(x, y + r * 1.95, r * 0.3, r * 0.33, r * 0.4), relief);
}

export function drawCape(layout, values, palette, style) {
  if (!["cape", "cloak"].includes(values.outerwear)) return null;
  const cloak = values.outerwear === "cloak";
  const B = layout.bodyH;
  const rendering = characterRendering(values, layout);
  const ramp = palette.tones(values.outerColor);
  const trim = palette.tones(values.accentColor);
  const back = values.view === "back";
  const side = values.view === "side";
  const lining = !back && !side;
  const reach = layout.floorY - layout.torsoTop;
  const rows = Math.max(5, Math.min(LIMIT - 4, Math.round(reach * (cloak ? 0.97 : 0.84))));
  const line = shoulderDrape(layout, 0);
  // Seen from the front or the back the cloth ends one pixel before the edge of
  // the canvas, which leaves room for its outline.
  const room = side ? LIMIT / 2 : Math.min(layout.centerX, layout.canvasW - layout.centerX) - 1;
  const top = Math.min(room, Math.max(2, layout.shoulderW * (cloak ? 0.52 : 0.42)));
  const bottom = Math.min(LIMIT / 2, room, layout.shoulderW * 0.5 + B * (cloak ? 0.17 : 0.215));
  // Only from the side does the cloth sweep away from the body.
  const cx = Math.ceil(Math.max(bottom, line.outer) + (side ? B * 0.34 : 2)) + 6;
  const grid = new Grid(cx * 2, rows + 14, -1);
  const y0 = 6;
  const cloth = bolts(grid.width, grid.height, plainCloth(ramp));
  const kit = { rendering, B };
  const folds = foldsOf(side ? "side" : lining ? "lining" : cloak ? "cloak" : "cape", rendering, bottom * 2);
  const away = side ? -layout.facing : 0;
  const hemDepth = hemWave(rendering, B * (cloak ? 0.024 : 0.042));
  const flutes = rendering.level("contourLayers");
  // A travelling cloak is worn at the hem: a few tears between the folds, each
  // as [across, depth, half-width].
  const tears = [[-0.34, 0.06, 0.035], [0.52, 0.045, 0.03], [0.05, 0.035, 0.03], [-0.7, 0.05, 0.03], [0.86, 0.06, 0.035]]
    .slice(0, cloak ? [0, 3, 5][flutes] : 0);
  const torn = (across, up) => tears.some(([at, deep, half]) => up < B * deep * (1 - Math.abs(across - at) / Math.max(half, 1.4 / bottom)));
  const width = (row) => {
    const t = row / rows;
    const start = lerp(line.neck, top, Math.min(1, row / Math.max(1, line.drop)));
    if (side) return lerp(start * 0.7, B * (cloak ? 0.2 : 0.17), smooth(t * 1.1));
    // A cape flares from the shoulder; a cloak drops as a heavy column.
    return cloak ? lerp(start, bottom, Math.pow(t, 0.55)) : lerp(start, bottom, Math.pow(t, 0.85));
  };
  // On a narrow canvas the cloth trails less, so its corner is not cut off.
  const free = (away < 0 ? layout.centerX : layout.canvasW - layout.centerX) - 1 - B * (cloak ? 0.2 : 0.17);
  const trail = clamp(free / (layout.torsoH * 0.08 + B * (cloak ? 0.15 : 0.27)), 0.4, 1);
  const shift = (row) => (side ? away * trail * (layout.torsoH * 0.08 + Math.pow(row / rows, 1.25) * B * (cloak ? 0.15 : 0.27)) : 0);
  // Light from straight above fades down the length of the cloth instead of
  // around it, faster where the cloth is only a few rows long. The inside of a
  // trailing edge is dark unless light comes from the front of the figure.
  const fall = Math.abs(rendering.lx) > 0.2 ? 1 : rendering.figure < 30 ? 3 : 2.1;
  // A cape seen from the side is one broad fold, so weak light bends sooner.
  const round = side ? clamp(0.58 / Math.max(0.1, Math.abs(rendering.lx)), 0.85, 1.35) : 0.85;
  const inside = facing(rendering, -away) > 0.2 ? RAMP.shadow : RAMP.deep;
  // The turned-over front edges of an open cape, wider toward the hem.
  const lapel = (t) => (rendering.figure < 34 ? 0 : Math.max(1, B * (0.014 + 0.03 * t)));
  drape(rows, (row) => cx + shift(row), width, (nx, row, x, i, wide) => {
    const y = y0 + row;
    const t = row / rows;
    // The hem rises in every valley, which gives the bottom edge its rhythm.
    const low = rows - 1 - (side ? 0 : Math.pow(Math.abs(nx), 3) * B * 0.04);
    const lift = hemDepth * hemLift(folds.main, nx);
    const hem = low - lift;
    if (torn(nx, low - row)) return;
    if (row > hem) {
      // A raised hem shows the inside of the next fold behind it.
      if (flutes && lift > 1.4 && row <= low - lift * 0.4) lay(cloth, x, y, slotOf(rendering, RAMP.deep));
      return;
    }
    // Beside the body the edge of a trailing cape curls and shows its inside.
    const leading = side && rendering.figure >= 44 && -nx * away > 1 - (Math.max(0, t - 0.2) * B * 0.12) / Math.max(1, wide / 2);
    // Embroidery is stitched on the outside only.
    const dye = borderAt(kit, hem - row, x - cx, { embroidered: !lining && !leading });
    if (!lining) {
      if (leading) lay(cloth, x, y, slotOf(rendering, inside), dye);
      else lay(cloth, x, y, tone(rendering, nx * round, lerp(-0.4, 0.3, t) * fall, x, y), dye);
      return;
    }
    // Seen from the front this is the shaded inside of the cloth. The figure
    // throws its shadow on the half away from the light, and the edges turn over
    // to the outside.
    const edge = Math.min(i, wide - 1 - i);
    const turned = Math.round(lapel(t));
    if (edge < turned) lay(cloth, x, y, slotOf(rendering, nx * litSide(rendering) > 0 ? RAMP.light : RAMP.base), dye);
    else if (edge < turned + 1 && turned) lay(cloth, x, y, seamOf(rendering), dye);
    else lay(cloth, x, y, rendering.lightNone ? RAMP.base : slotOf(rendering, tone(rendering, nx * 0.75, 0.1, x, y) - 1), dye);
  });
  const at = (across, down) => [cx + shift(down * rows) + across * width(down * rows), y0 + down * rows];
  if (rendering.figure >= 20)
    for (const [u0, v0, u1, v1, u2, wide] of folds.all)
      valley(cloth, rendering, [at(u0, v0), at(u1, v1), at(u2, 1.01)], (t) => wide * B * 0.058 * Math.pow(t, 0.85), !lining);
  if (!lining && rendering.figure >= 22) shadeUnder(cloth, rendering, shoulderPiece(layout, cloak), B, cx, y0);
  if (back && !cloak && B > 34 && rendering.level("trim")) crest(cloth, kit, cx, y0 + rows * 0.37, B * 0.085);
  hang(grid, cloth, [ramp, trim], rendering);
  return finish(grid, palette, values, style, cx, y0, { x: layout.centerX, y: layout.torsoTop + 1 }, { rendering });
}

/* -------------------------------------------------------------------------- */
/* Drapes over the shoulders                                                  */
/* -------------------------------------------------------------------------- */

// Dyes of a shoulder drape: its own cloth, the trim, fur and the neck scarf.
const CLOTH = 0;

export const TRIM = 1;

const FUR = 2;

const SCARF = 3;

// Puts a finished piece on top of the cloth below it, with its contact shadow.
// Both belong to one part, so they never move against each other.
// `edged` pieces also get a dark line all around, where only shape tells them
// from cloth of the same colour.
export function cover(cloth, piece, kit, deep, edged = false) {
  const { rendering } = kit;
  const { width, height } = cloth;
  const rows = rendering.lightNone ? 0 : rendering.contact(deep);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const cell = y * width + x;
      if (piece.shade[cell] < 0 || (y + 1 < height && piece.shade[cell + width] >= 0)) continue;
      for (let i = 1; i <= rows && y + i < height && piece.shade[cell + i * width] < 0; i++) bend(cloth, rendering, x, y + i, -1);
    }
  if (edged)
    for (let y = 1; y < height - 1; y++)
      for (let x = 1; x < width - 1; x++) {
        const cell = y * width + x;
        if (piece.shade[cell] >= 0 || cloth.shade[cell] < 0) continue;
        if ([1, -1, width, -width].some((step) => piece.shade[cell + step] >= 0)) cloth.shade[cell] = seamOf(rendering);
      }
  for (let cell = 0; cell < piece.shade.length; cell++) {
    if (piece.shade[cell] < 0) continue;
    cloth.shade[cell] = piece.shade[cell];
    cloth.dye[cell] = piece.dye[cell];
  }
}

export const sheet = (kit) => bolts(kit.grid.width, kit.grid.height, kit.plain);

// Loose threads hang in strands with a gap between them, and no two ends are
// quite level. `along` runs across the strands, `gap` up from their tips.
function strands(kit, along, gap, rows) {
  const wide = 2 + Math.floor(kit.B / 90);
  const period = wide + 1 + Math.floor(kit.B / 120);
  const index = Math.floor(along / period);
  return along - index * period < wide && gap >= (rows > 3 ? Math.round(hash2(index, 7) * rows * 0.34) : 0);
}

// Cloth over both shoulders. `open` is the half-width of a front opening at a
// given depth, `curve` lifts the hem toward the arms.
function drapeFront(kit, cloth, { depth, from = -1, open = null, border = true, curve = 0, fringe = 0, ease = 1, taper = 0, folds = null, lift = 0.022, wide = 0.036 }) {
  const { cx, top, layout, rendering, face, B } = kit;
  const line = shoulderDrape(layout, ease);
  const wave = hemWave(rendering, B * lift);
  const half = (row) => line.half(row + from) - Math.max(0, row + from - line.drop) * taper;
  folds ||= foldsOf("shoulders", rendering, half(depth - from) * 2);
  const split = face * layout.shoulderW * 0.42;
  drape(depth - from + 1 + Math.max(0, Math.ceil(-curve)), () => cx, half, (nx, row, x) => {
    const d = row + from;
    const end = depth - curve * nx * nx - wave * hemLift(folds.main, nx);
    if (d > end) return;
    // Openings follow the chest, which turns with the figure in side view.
    const off = x + 0.5 - cx;
    const slit = open ? open(d) : -1;
    const near = Math.abs(off - split);
    if (open && near < slit) return;
    const gap = end - d;
    let slot = tone(rendering, nx * 0.92, lerp(-0.7, 0.5, Math.sqrt(clamp(d / depth, 0, 1))), x, top + d);
    if (fringe && gap < fringe) {
      if (strands(kit, x - cx, gap, fringe)) lay(cloth, x, top + d, gap > fringe - 1.5 ? seamOf(rendering) : slot, CLOTH);
      return;
    }
    let dye = border ? borderAt(kit, gap - fringe, x - cx, { room: depth }) : CLOTH;
    // Both edges of the opening roll over: one catches the light, one does not.
    if (open && slit > 0.5 && near < slit + rendering.unit + 0.5) {
      slot = slotOf(rendering, (off - split) * rendering.lx < 0 ? RAMP.light : RAMP.shadow);
      if (rendering.level("trim") > 1 && B > 60 && border) dye = TRIM;
    }
    lay(cloth, x, top + d, slot, dye);
  });
  const at = (across, down) => [cx + across * half(down * depth - from), top + down * depth - fringe];
  if (rendering.figure >= 20)
    for (const [u0, v0, u1, v1, u2, share] of folds.all)
      valley(cloth, rendering, [at(u0, v0), at(u1, v1), at(u2, 1 - (curve * u2 * u2) / depth + 0.02)], (t) => share * B * wide * Math.pow(t, 0.8));
  return line;
}

// A round clasp with a rim and a set stone. It is painted after the cloth.
function clasp(kit, x, y, radius, ramp, jewel) {
  const { grid, rendering } = kit;
  const cap = rendering.level("gearHighlights") ? RAMP.specular : RAMP.base;
  ellipse(grid, x, y, radius, radius, (nx, ny) => ramp[knobTone(rendering, nx, ny, cap)]);
  if (radius < 2.4 || !rendering.level("gearFittings")) return;
  const stone = radius * 0.52;
  ellipse(grid, x, y, stone + 1.05, stone + 1.05, ramp[seamOf(rendering)]);
  ellipse(grid, x, y, stone, stone, (nx, ny) => jewel[knobTone(rendering, nx, ny, cap)]);
}

// Shadow of a clasp on the cloth under it.
function press(cloth, kit, x, y, radius) {
  const { rendering } = kit;
  const rows = rendering.lightNone ? 0 : rendering.contact(Math.max(1, kit.B * 0.012));
  if (rows) ellipse({ set: (px0, py0) => bend(cloth, rendering, px0, py0, -1) }, x - litSide(rendering) * (rows > 1 ? 1 : 0), y + rows, radius, radius, 0);
}

// A chain that sags between two clasps. Small ones are a cord with two shades;
// larger ones show links, alternately from the front and edge-on.
function chain(kit, from, to, y, sag, ramp) {
  const { grid, B, rendering } = kit;
  const middle = (from + to) / 2;
  const reach = (to - from) / 2;
  const height = (x) => Math.round(y + (1 - ((x + 0.5 - middle) / reach) ** 2) * sag);
  const linked = B > 90 && rendering.level("gearFittings");
  const link = 5;
  const step = link + 2;
  const start = Math.round(from);
  const end = Math.round(to);
  for (let x = start; x < end; x++) {
    const row = height(x);
    if (!linked) {
      grid.set(x, row, ramp[slotOf(rendering, B < 34 ? RAMP.base : Math.floor((x - start) / 2) % 2 ? RAMP.light : RAMP.shadow)]);
      continue;
    }
    const spot = (((x - Math.round(middle) + Math.floor(link / 2)) % step) + step) % step;
    if (spot >= link) {
      grid.rect(x, row, 1, 2, ramp[slotOf(rendering, RAMP.shadow)]);
      continue;
    }
    grid.set(x, row - 1, ramp[slotOf(rendering, RAMP.highlight)]);
    if (spot === 0 || spot === link - 1) grid.set(x, row, ramp[slotOf(rendering, RAMP.base)]);
    grid.set(x, row + 1, ramp[slotOf(rendering, RAMP.shadow)]);
  }
}

// Rolled cloth around the neck, used by hoods, cowls and scarves. Every roll is
// round, and the creases between them run out before they reach the far edge.
function neckRoll(kit, dye, { half, rise, drop, creases = 2 }) {
  const { cx, top, rendering } = kit;
  const piece = sheet(kit);
  const rows = rise + drop;
  const rolls = rows > 3 ? creases + 1 : 1;
  const thick = rows / rolls;
  drape(rows, () => cx, (row) => half * (0.86 + 0.2 * Math.sin(((row + 0.5) / rows) * Math.PI)), (nx, row, x) => {
    const place = (row + 0.5) / thick + (nx * nx * 0.62 + nx * 0.14 - 0.16) * (rolls > 1 ? 1 : 0.4);
    const roll = Math.floor(place);
    const within = place - roll;
    const slot = tone(rendering, nx * 0.9, within * 1.5 - 0.8, x, row);
    // The crease is the last row of a roll; it tapers out on alternate sides.
    const seam = rolls > 1 && within > 1 - Math.min(0.5, 1.05 / thick) && (roll % 2 ? nx > -0.7 : nx < 0.72) && row < rows - 1;
    lay(piece, x, top - rise + row, seam ? seamOf(rendering) : row === rows - 1 ? slotOf(rendering, RAMP.shadow) : slot, dye);
  });
  return piece;
}

// The lowered hood of a cloak: a soft pouch on the back with a deep fold on
// both sides, or a bulge behind the neck when seen from the side.
function hood(kit) {
  const { cx, top, layout, rendering, face, B } = kit;
  const piece = sheet(kit);
  const rows = Math.round(layout.torsoH * 0.52);
  const wide = layout.shoulderW * (face ? 0.24 : 0.36);
  const middle = cx - face * layout.shoulderW * 0.36;
  drape(rows, () => middle, (row) => wide * Math.sqrt(Math.max(0.03, 1 - Math.pow(row / rows, 2.6))) * lerp(0.92, 1, bump(row / rows, 0.35, 0.3)), (nx, row, x) => {
    lay(piece, x, top + row, row === rows - 1 ? slotOf(rendering, RAMP.shadow) : tone(rendering, nx, lerp(-0.4, 0.62, row / rows), x, row), CLOTH);
  });
  const at = (across, down) => [middle + across * wide, top + down * rows];
  for (const side of face ? [-face] : [-1, 1])
    valley(piece, rendering, [at(side * 0.78, 0.02), at(side * 0.6, 0.62), at(side * 0.06, 0.84)], (t) => B * 0.026 * Math.sin(Math.min(1, t * 1.15 + 0.1) * Math.PI));
  return piece;
}

// Fur around the neck: overlapping tufts with a dark root and a pointed end,
// laid from both sides toward the middle.
function furCollar(kit) {
  const { cx, top, layout, rendering, B } = kit;
  const back = kit.back;
  const piece = sheet(kit);
  const tuft = Math.max(1.4, B * 0.05);
  const count = Math.max(2, Math.round((layout.shoulderW * 0.5) / (tuft * 1.15)));
  const set = { set: (x, y, slot) => lay(piece, x, y, slot, FUR) };
  const one = (u) => {
    const x = cx + u * layout.shoulderW * 0.44;
    const y = top + layout.slopeRows * 0.5 + (back ? 0 : (1 - u * u) * B * 0.05);
    // The next tuft lies on the dark root of the one before it.
    if (B >= 50) ellipse(set, x - u * tuft * 0.5, y + 1, tuft, tuft * 1.05, RAMP.shadow);
    ellipse(set, x, y, tuft, tuft * 1.05, (nx, ny) => {
      const amount = facing(rendering, nx * 0.7 + u * 0.4, ny);
      return slotOf(rendering, ny > 0.62 || amount < -0.42 ? RAMP.shadow : amount > 0.34 ? RAMP.light : RAMP.base);
    });
    if (B < 34) return;
    // Points at the lower rim keep the fur from looking like a rolled towel.
    for (const lean of B > 90 ? [-0.55, 0.1, 0.72] : [-0.35, 0.5]) {
      const point = [[lean - 0.36, 0.6], [lean + u * 0.4, 1.52], [lean + 0.4, 0.6]].map(([a, b]) => [x + a * tuft, y + b * tuft]);
      polygon(set, point, slotOf(rendering, RAMP.shadow));
    }
  };
  for (let i = count; i > 0; i--) for (const side of [-1, 1]) one((side * i) / count);
  one(0);
  return piece;
}

export function drawMantle(layout, values, palette, style) {
  const outer = ["cape", "cloak", "shawl", "mantle"].includes(values.outerwear) ? values.outerwear : null;
  const scarf = ["shawl", "long-scarf"].includes(values.scarf) ? values.scarf : null;
  if (!outer && !scarf) return null;
  const B = layout.bodyH;
  const back = values.view === "back";
  const face = values.view === "side" ? layout.facing : 0;
  const cx = Math.ceil(layout.shoulderW * 0.5 + layout.arm.thickness + B * (scarf === "long-scarf" ? 0.42 : 0.14)) + 6;
  const top = Math.ceil(layout.neckH + layout.headH * 0.25 + B * 0.06) + 5;
  const grid = new Grid(cx * 2, top + Math.ceil(B * 0.62) + 8, -1);
  const rendering = characterRendering(values, layout);
  const kit = { grid, cx, top, layout, face, back, B, rendering, plain: plainCloth(palette.tones(outer ? values.outerColor : values.scarfColor)) };
  const accent = palette.tones(values.accentColor);
  const cloth = sheet(kit);
  const line = shoulderDrape(layout);
  const frontX = cx + face * layout.shoulderW * 0.42;
  // Clasps, chains and brooches are metal and go on once the cloth is dyed.
  const metal = [];
  const contact = Math.max(1, B * 0.02);
  if (outer === "cape") {
    // Only the shoulders are covered; a chain joins the two clasps.
    const piece = shoulderPiece(layout, false);
    drapeFront(kit, cloth, { ...piece, open: back ? null : (d) => layout.neckW * 0.62 + Math.max(0, d) * 1.05, border: back || B > 44 });
    if (!back) {
      const reach = layout.shoulderW * 0.29;
      const y = top + Math.max(1, Math.round(layout.slopeRows * 0.85 + B * 0.015));
      const radius = Math.max(1, B * 0.028);
      // On tiny sprites the chain alone has to do; two clasps would fill the chest.
      for (const x of face ? [frontX] : B < 20 ? [] : [cx - reach, cx + reach]) {
        press(cloth, kit, x, y, radius);
        metal.push(() => clasp(kit, x, y, radius, accent, accent));
      }
      if (!face) metal.unshift(() => chain(kit, cx - reach, cx + reach, y, B * 0.045, accent));
    }
  } else if (outer === "cloak") {
    drapeFront(kit, cloth, { ...shoulderPiece(layout, true), border: false,
      open: back || face ? null : (d) => (d < line.drop * 0.8 ? 0 : (d - line.drop * 0.8) * 0.62) });
    if ((back || face) && B > 26) cover(cloth, hood(kit), kit, contact, true);
    // The lowered hood sits in heavy rolls around the neck.
    const rolls = neckRoll(kit, CLOTH, {
      half: Math.max(layout.neckW * 0.95, layout.shoulderW * 0.34) + 1,
      rise: px(layout.neckH * 0.7 + B * 0.02),
      drop: px(layout.slopeRows * 0.6 + B * 0.045, 2),
      creases: back || B > 70 ? 2 : 1,
    });
    cover(cloth, rolls, kit, contact);
    if (!back) {
      const y = top + Math.round(line.drop * 0.8 + B * 0.012);
      const radius = Math.max(1.2, B * 0.032);
      press(cloth, kit, frontX, y, radius);
      metal.push(() => clasp(kit, frontX, y, radius, accent, accent));
    }
  } else if (outer === "shawl") {
    // A wide knitted wrap: tied at the chest, longest in the middle, fringed.
    const depth = Math.round(line.drop + layout.torsoH * (back ? 0.66 : 0.56));
    const y = top + Math.round(line.drop + layout.torsoH * 0.17);
    const taper = 0.25;
    drapeFront(kit, cloth, { depth, curve: layout.torsoH * 0.34, taper, ease: Math.max(1, B * 0.012), lift: 0, folds: { main: [], all: [] },
      open: back || face ? null : (d) => Math.max(0, layout.neckW * 0.72 - Math.max(0, d) * 0.62), fringe: px(B * 0.045) });
    // Folds of the wrap run from both shoulders into the knot; on the back
    // they hang as swags from one shoulder to the other.
    const reach = layout.shoulderW * 0.56;
    const count = rendering.figure < 34 ? 1 : rendering.figure < 130 ? 2 : 3;
    if (back)
      for (let i = 0; i < count; i++) {
        const [far, high, sink] = [[0.92, 0.75, 0.2], [0.74, 0.9, 0.42], [0.98, 1.2, 0.36]][i];
        const y0 = top + line.drop * high;
        const low = top + line.drop + layout.torsoH * sink;
        const swag = [[-1, y0], [-0.5, low + i], [0.56, low], [1, y0 + 1]].map(([u, v]) => [cx + reach * far * u, v]);
        valley(cloth, rendering, swag, (t) => B * 0.026 * Math.sin(Math.PI * clamp(t, 0.05, 0.95)));
      }
    else
      for (const side of [-1, 1])
        for (let i = 0; i < count; i++) {
          const [far, high, sag] = [[0.98, 0.72, 0.02], [0.98, 1.6, 0.07], [0.7, 0.42, 0]][i];
          const pull = [[frontX + side * B * 0.03, y + i * B * 0.012], [cx + side * reach * far * 0.6, y - B * 0.03 + sag * B], [cx + side * reach * far, top + line.drop * high]];
          valley(cloth, rendering, pull, (t) => B * 0.03 * Math.pow(Math.sin(Math.PI * clamp(t * 0.86, 0.04, 1)), 0.8));
        }
    if (!back) {
      const knot = Math.max(1.4, B * 0.04);
      const piece = sheet(kit);
      const set = { set: (x0, y0, slot) => lay(piece, x0, y0, slot, CLOTH) };
      // Two short ends stick out below the knot.
      for (const side of B > 26 ? [-1, 1] : []) {
        const end = [[-0.3, 0], [1.9, 2.3], [0.5, 3.1]].map(([u, v]) => [frontX + side * knot * u, y + knot * v]);
        polygon(set, end, slotOf(rendering, side * litSide(rendering) > 0 ? RAMP.light : RAMP.base));
      }
      ellipse(set, frontX, y, knot * 1.15, knot, (nx, ny) => knobTone(rendering, nx, ny, RAMP.light));
      cover(cloth, piece, kit, contact, B > 26);
    }
  } else if (outer === "mantle") {
    const depth = Math.round(line.drop + layout.arm.left.upperLen * 0.62);
    drapeFront(kit, cloth, { depth, ease: Math.max(1, B * 0.022),
      open: back || B < 30 ? null : (d) => (d > depth * 0.45 ? (d - depth * 0.45) * 0.3 : 0) });
    // A scalloped fur collar makes the short capelet unmistakable.
    cover(cloth, furCollar(kit), kit, contact);
    if (!back) {
      const y = top + Math.round(layout.slopeRows * 0.5 + B * 0.075);
      const radius = Math.max(1, B * 0.028);
      press(cloth, kit, frontX, y, radius);
      metal.push(() => clasp(kit, frontX, y, radius, accent, accent));
    }
  }
  if (scarf) {
    const half = Math.max(layout.neckW * 0.82, layout.headW * 0.27) + 1;
    if (scarf === "shawl") {
      // A soft cowl that pools over the chest without reaching the arms.
      const depth = px(layout.slopeRows + layout.torsoH * 0.27, 3);
      const wide = Math.max(half, layout.shoulderW * 0.47);
      const rise = Math.max(1, Math.round(layout.neckH * 0.55));
      const rows = rise + depth;
      const piece = sheet(kit);
      const edge = (row) => {
        const t = (row + 0.5) / rows;
        return lerp(half * 0.9, wide, smooth(t * 2.2)) * Math.sqrt(Math.max(0.02, 1 - Math.pow(Math.max(0, t - 0.4) / 0.6, 2.4)));
      };
      drape(rows, () => cx, edge, (nx, row, x) => lay(piece, x, top - rise + row, tone(rendering, nx * 0.9, lerp(-0.5, 0.75, row / rows), x, row), SCARF));
      // Loops of cloth sag from side to side, each from its own height.
      const loops = [[-0.8, 0.1, 0.5, 0.86, 0.2], [-0.96, 0.4, 0.84, 0.8, 0.34], [-0.6, 0.02, 0.24, 0.62, 0.08]];
      for (const [from, high, sink, to, low] of loops.slice(0, rendering.figure < 34 ? 1 : rendering.figure < 90 ? 2 : 3)) {
        const loop = [[from, high], [from * 0.5, sink * 1.12], [to * 0.5, sink * 1.12], [to, low]].map(([u, v]) => [cx + u * wide, top - rise + v * rows]);
        valley(piece, rendering, loop, (t) => B * 0.022 * Math.sin(Math.PI * clamp(t, 0.06, 0.94)));
      }
      cover(cloth, piece, kit, contact);
    } else {
      // The free end streams away; the other hangs down the front.
      const thick = Math.max(1.4, B * 0.036);
      const away = face ? -face : 1;
      const weave = Math.max(2, Math.round(B * 0.028));
      const fray = px(B * 0.04, 2);
      const strip = (piece, points) => {
        const length = Math.hypot(points[points.length - 1][0] - points[0][0], points[points.length - 1][1] - points[0][1]) * 1.12;
        const radius = (t) => thick * lerp(0.85, 1.35, t);
        const last = points[points.length - 1];
        const before = points[points.length - 2];
        const run = Math.hypot(last[0] - before[0], last[1] - before[1]) || 1;
        stroke({ set: (x, y, code) => lay(piece, x, y, code % 8, code > 7 ? TRIM : SCARF) }, points, radius, (nx, ny, t, x, y, side) => {
          // Cut straight across: the stroke itself would end in a round tip.
          if (((x + 0.5 - last[0]) * (last[0] - before[0]) + (y + 0.5 - last[1]) * (last[1] - before[1])) / run > 0) return -1;
          const left = (1 - t) * length;
          if (left < fray && B > 30) return strands(kit, Math.floor(side * radius(t)) + 60, left, fray) ? slotOf(rendering, RAMP.shadow) : slotOf(rendering, RAMP.deep);
          // Two woven stripes close to the end, as wide as the gap between them.
          const band = Math.floor((left - fray) / weave);
          const slot = tone(rendering, nx * 0.9, ny * 0.9, x, y);
          return rendering.level("trim") && (band === 1 || band === 3) ? slot + 8 : slot;
        }, clamp(Math.ceil(length * 1.4), 12, 200));
        if (rendering.figure >= 60) valley(piece, rendering, points.length === 3 ? points : [points[0], points[1], points[3]], (t) => B * 0.013 * (1 - t * 0.6));
        return piece;
      };
      const wide = layout.shoulderW;
      const free = [[half * 0.6, 0], [wide * 0.72, -0.07], [wide * 0.52, 0.23], [wide * 0.5 + B * 0.2, 0.27]].map(([u, v]) => [cx + away * u, top + B * v]);
      cover(cloth, strip(sheet(kit), free), kit, contact);
      if (!back) {
        const x = cx + (face ? face * layout.shoulderW * 0.2 : -half * 0.42);
        const fall = Math.round(layout.torsoH * 0.86);
        cover(cloth, strip(sheet(kit), [[x, top], [x - B * 0.012, top + fall * 0.5], [x + B * 0.006, top + fall]]), kit, contact);
      }
      const rolls = neckRoll(kit, SCARF, {
        half,
        rise: px(layout.neckH * 0.8 + layout.headH * 0.03),
        drop: px(layout.slopeRows * 0.7 + B * 0.03, 2),
        creases: B > 70 ? 2 : 1,
      });
      cover(cloth, rolls, kit, contact);
    }
  }
  hang(grid, cloth, [outer ? palette.tones(values.outerColor) : null, accent, palette.fixedRamp("shirt"), scarf ? palette.tones(values.scarfColor) : null], rendering);
  for (const paint of metal) paint();
  return finish(grid, palette, values, style, cx, top, { x: layout.centerX, y: layout.torsoTop }, { rendering, thin: outer === "cape" });
}
