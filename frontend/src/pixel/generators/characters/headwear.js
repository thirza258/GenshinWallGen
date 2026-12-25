// Hats, helmets, veils and head accessories. Everything is drawn in the shared
// head frame and sized from the actual hair volume, so a hat always clears the
// hair underneath it and is never cropped by a fixed-height part.
import { Grid } from "../core/pixels.js";
import { RAMP } from "../../character-engine/palette.js";
import {
  RENDER_VALUE_KEYS, accent, brighter, darker, finishOutline, materialTone, shift, tone,
} from "../../character-engine/shading.js";
import { bump, clamp, ellipse, gem, lerp, onto, polygon, smooth, sweep, trimPart } from "./draw.js";
import { faceMetrics, headWorld } from "./head-geometry.js";
import { evenOutline, hairOutset, settle } from "./hair-shape.js";

// Everything the hats and the head accessories read, for memoised parts. The
// features of the face are here because no brim may cover the eyes.
export const HEADWEAR_VALUE_KEYS = [
  "headwear", "headwearColor", "accentColor", "hairstyle", "hairVolume", "view", "facing", "faceShape", "jawWidth",
  "chinLength", "cheeks", "eyeStyle", "eyeSize", "eyeSpacing", "eyebrowPosition", "mouthPosition", "expression",
  "noseStyle", "noseLength", ...RENDER_VALUE_KEYS,
];

export const HEAD_ACCESSORY_VALUE_KEYS = [...HEADWEAR_VALUE_KEYS, "accessory", "accessory2", "accessoryColor"];

// Heads up to this size have no pixel to spare for a line around the face.
const BARE_ROWS = 11;

function setup(layout, values, palette) {
  const metrics = faceMetrics(layout, values);
  const { frame, rendering, limits } = metrics;
  const { cx, top, rows, half } = frame;
  const { level } = rendering;
  const outset = hairOutset(layout, values);
  const line = rendering.outline ? rendering.outlineThickness : 0;
  const shine = level("gearHighlights");
  const polished = shine && !rendering.lightNone && !rendering.flat;
  return {
    layout, values, palette, metrics, frame, cx, top, rows, half, outset, rendering, shine,
    grid: new Grid(frame.width, frame.top + Math.ceil(rows * 2.6) + 6, -1),
    side: values.view === "side",
    back: values.view === "back",
    d: values.facing === "right" ? 1 : -1,
    // Glasses and headphones come here without a hat, whose color is then unused.
    ramp: values.headwear && values.headwear !== "none" ? palette.tones(values.headwearColor) : null,
    trim: palette.tones(values.accentColor),
    unit: Math.max(1, Math.round(rows / 26)),
    // Half-width and top edge that clear the hair.
    reach: half + outset + 1,
    crownTop: top - outset * 1.05 - 1,
    yAt: (t) => top + t * rows,
    // The canvas edge in head-frame rows, one pixel in to leave room for the
    // outline. Tall hats shrink to fit under it instead of being cut off.
    ceiling: top - layout.headTop + Math.max(1, line),
    // The widest half-width that stays on the canvas. A brim gives way to it,
    // but always stays a little wider than the skull.
    room: Math.max(half + 1, Math.min(cx - limits.left, limits.right - cx)),
    // The last row that a brim may paint with its outline still above the eyes,
    // and the half-width that an opening for the face needs beside them.
    eyeLine: metrics.free.top - 1 - line,
    eyesOut: metrics.free.out + (rows <= BARE_ROWS ? 1 : line),
    form: level("gearForm"),
    fittings: level("gearFittings"),
    relief: level("gearRelief"),
    inlay: level("gearInlay"),
    trimming: level("trim"),
    embroidery: level("embroidery"),
    motifs: level("motifs"),
    // The slot of a glint on a polished edge, or 0 without any.
    glint: polished ? (shine > 1 ? RAMP.specular : RAMP.highlight) : 0,
    contact: (px) => rendering.contact(px),
  };
}

// The slot of a surface with the given normal. Without form a hat is one colour
// and its shadow; highlights bring in the way its material answers to light.
const surface = (ctx, material = "fabric") => (nx, ny, x, y, bias = 0) => {
  const { rendering, form, shine } = ctx;
  if (!form) return Math.min(RAMP.base, tone(rendering, nx, ny, x, y, bias));
  if (material === "fabric" || !shine) return tone(rendering, nx, ny, x, y, bias);
  const slot = materialTone(material, rendering, nx, ny, x, y, bias);
  return shine > 1 ? slot : Math.min(RAMP.highlight, slot);
};

// A flat plate of metal takes a single tone from its normal. Glints are drawn
// on their own, so a helmet shows a few planes instead of scattered light.
function plate(ctx, nx, ny = 0, material = "metal") {
  const slot = surface(ctx, material)(nx, ny, 0, 0);
  return ctx.rendering.lightNone ? RAMP.base : Math.min(RAMP.light, slot);
}

// 1 where a normal faces the light, -1 where it is turned away.
const facing = (ctx, nx, ny) => Math.sign(Math.round((ctx.rendering.lx * nx + ctx.rendering.ly * ny) * 4));

// The upper half of an ellipse closed by a gently curved band line.
function dome(ctx, { rx, y0, y1, ramp = ctx.ramp, material = "fabric", cx = ctx.cx, power = 0.5 }) {
  const shade = surface(ctx, material);
  const height = Math.max(1, y1 - y0);
  sweep(
    ctx.grid,
    { cx, y: Math.round(y0), rows: Math.round(height), half: (row) => rx * Math.pow(Math.max(0, 1 - (1 - (row + 0.5) / height) ** 2), power) },
    (nx, row, x, y) => ramp[shade(nx * 0.95, (row / height) * 1.4 - 1, x, y)],
  );
}

// A ribbon around the head, curved like the skull beneath it. Trim gives it a
// dark lower edge first and then a lit upper one.
function band(ctx, { y, rx, height, ramp = ctx.trim, curve = 0.1, cx = ctx.cx, material = "fabric" }) {
  const shade = surface(ctx, material);
  const { trimming, rendering } = ctx;
  for (let x = Math.floor(cx - rx); x < cx + rx; x++) {
    const n = (x + 0.5 - cx) / rx;
    if (Math.abs(n) > 1) continue;
    const y0 = Math.round(y + (1 - n * n) * curve * ctx.rows);
    for (let i = 0; i < height; i++) {
      let slot = shade(n, 0, x, y0 + i);
      if (!rendering.lightNone && trimming && height > 1) {
        if (i === height - 1) slot = Math.min(slot, RAMP.shadow);
        else if (i === 0 && trimming > 1 && height > 2 && !rendering.flat) slot = Math.min(RAMP.highlight, slot + 1);
      }
      ctx.grid.set(x, y0 + i, ramp[slot]);
    }
  }
}

// A brim seen a little from above: a lit far edge, the shadow that the crown
// throws on it and a dark lip right above the hair. Returns the row of the lip
// for every column, so stitches can follow it.
function brim(ctx, { y, rx, ry, foot = 0, cx = ctx.cx, tilt = 0, ramp = ctx.ramp, straw = false }) {
  const { grid, rendering } = ctx;
  const shade = surface(ctx);
  const lips = [];
  const thick = Math.max(1, Math.round(ry * 2));
  const under = thick > 2 ? Math.min(ctx.contact(thick * 0.2), Math.floor(thick / 3)) : 0;
  for (let x = Math.floor(cx - rx); x < cx + rx; x++) {
    const n = (x + 0.5 - cx) / rx;
    if (Math.abs(n) > 1) continue;
    const h = Math.sqrt(1 - n * n) * ry;
    const mid = y + n * tilt;
    const y0 = Math.round(mid - h);
    const y1 = Math.min(ctx.eyeLine, Math.max(y0 + (ry >= 1.5 ? 1 : 0), Math.round(mid + h)));
    // The crown shades the brim on the side that is turned away from the light.
    const cast = (x + 0.5 - cx) * -Math.sign(rendering.lx);
    const shaded = foot && cast > 0 && cast < foot * 1.36;
    for (let py = y0; py <= y1; py++) {
      let slot = shade(n * 0.85, py === y0 ? -0.9 : -0.15, x, py);
      if (straw && ctx.form > 1) slot = straw(slot, n, (py + 0.5 - mid) / ry, x, py);
      if (!rendering.lightNone && ((shaded && py <= mid + h * 0.4) || py > y1 - under)) slot = Math.min(slot, RAMP.shadow);
      grid.set(x, py, ramp[slot]);
    }
    if (y1 >= y0) lips.push([x, y1, n]);
  }
  return lips;
}

// A small frame, such as a buckle or the setting of a stone. The sides that
// face the light are bright, the others dark.
function setting(ctx, x, y, w, h, ramp, inside = -1) {
  const { grid, unit, rendering, glint } = ctx;
  const bright = glint ? RAMP.highlight : RAMP.light;
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const left = i < unit;
      const right = i >= w - unit;
      const up = j < unit;
      const down = j >= h - unit;
      if (!left && !right && !up && !down) {
        if (inside >= 0) grid.set(x + i, y + j, inside);
        continue;
      }
      const faces = facing(ctx, (right ? 1 : 0) - (left ? 1 : 0), (down ? 1 : 0) - (up ? 1 : 0));
      grid.set(x + i, y + j, ramp[rendering.lightNone || !faces ? RAMP.base : faces > 0 ? bright : RAMP.shadow]);
    }
}

// A second colour stays off the contour, or the outline beside it would change
// its colour for a pixel or two.
const enclosed = (grid, x, y) => grid.get(x - 1, y) >= 0 && grid.get(x + 1, y) >= 0 && grid.get(x, y - 1) >= 0 && grid.get(x, y + 1) >= 0;

// Stitches follow an edge as short dashes whose length grows with the canvas.
function stitches(ctx, points, color, { lift = 0 } = {}) {
  const run = Math.max(2, ctx.unit * 2);
  points.forEach(([x, y], i) => {
    if (i % (run * 2) < run) for (let k = 0; k < Math.max(1, ctx.unit - 1); k++) onto(ctx.grid, x, y - lift - k, color);
  });
}

// Small emblems are drawn by hand: a formula cannot place five pixels well.
// Each has a size for heads of about 25 rows and one for about 50.
const EMBLEMS = {
  moon: [["..#..", ".##..", "##...", "##..#", ".###."], ["...##....", "..##.....", ".###.....", "###......", "###......", "####....#", ".########", "..######.", "....##..."]],
  star: [[".#.", "###", ".#."], ["...#...", "...#...", "..###..", "#######", "..###..", "...#...", "...#..."]],
  bow: [["#..#", "#oo#", "#..#"]],
  flower: [[".#.", "#o#", ".#."], ["..##..", ".####.", "##oo##", "##oo##", ".####.", "..##.."]],
  shield: [["######", "#oooo#", "#oooo#", ".#oo#.", "..##.."], ["##########", "#oooooooo#", "#ooo##ooo#", "#oo####oo#", "#ooo##ooo#", ".#oooooo#.", ".#oooooo#.", "..#oooo#..", "...####..."]],
};

// Prints an emblem onto the hat, centred on a point.
function emblem(ctx, name, x, y, color, heart = color) {
  const art = EMBLEMS[name][ctx.rows >= 36 ? 1 : 0];
  const left = Math.round(x - art[0].length / 2);
  const top = Math.round(y - art.length / 2);
  art.forEach((line, j) => [...line].forEach((mark, i) => mark !== "." && onto(ctx.grid, left + i, top + j, mark === "o" ? heart : color)));
}

// The crest of a helmet in profile: it grows from the brow over the dome and
// ends in a point at the nape.
function crest(ctx, start, brow, shell, headroom) {
  const { grid, cx, rows, half, d, trim, form, relief } = ctx;
  const shade = surface(ctx);
  const cy = brow;
  const ry = brow - start;
  const reach = Math.max(1.5, Math.min(headroom, half * 0.62));
  const wide = Math.ceil(shell + half * 0.7);
  for (let y = Math.floor(start - reach); y < cy + rows * 0.7; y++)
    for (let x = cx - wide; x < cx + wide; x++) {
      // `a` runs from the forehead (-1) over the top (0) to the back (1).
      const px = -(x + 0.5 - cx) * d;
      const py = (cy - (y + 0.5)) / ry;
      const a = Math.atan2(px / shell, py) / (Math.PI / 2);
      if (a < -0.52 || a > 1.42) continue;
      const out = (Math.hypot(px / shell, py) - 1) * (Math.abs(a) < 0.5 ? ry : shell);
      const full = reach * Math.min(1, smooth((a + 0.62) / 0.5)) * (a > 0.7 ? 1 - smooth((a - 0.7) / 0.72) * 0.86 : 1);
      if (out < -1 || out > full) continue;
      const depth = out / Math.max(1, full);
      // Feathers part along lines that sweep backwards.
      const vane = (a * 5.2 - depth * 0.55 + 8) % 1;
      const slot = shade(-px / shell, -py, x, y, depth * 0.25 - 0.12);
      const parted = form > 1 && depth < (relief ? 0.95 : 0.6) && vane * (shell * 0.3) < 1;
      grid.set(x, y, trim[parted ? darker(slot) : slot]);
    }
}

// The pixels of a helmet that border the opening for the face.
function cheekEdge(ctx, inOpening, from, to) {
  const { grid, cx, unit } = ctx;
  const edge = [];
  for (let y = from; y < to; y++)
    for (let x = 0; x < grid.width; x++) {
      if (grid.get(x, y) < 0) continue;
      const s = Math.sign(x + 0.5 - cx);
      let near = false;
      for (let i = 1; i <= unit; i++) near ||= inOpening(x - s * i, y) || inOpening(x + s * i, y);
      if (near) edge.push([x, y]);
    }
  return edge;
}

const HATS = {
  hat(ctx) {
    const { cx, rows, half, reach, side, back, d, ramp, trim, grid, unit, form, relief, rendering, palette } = ctx;
    const lean = side ? -d : 1;
    const wide = Math.min(ctx.room, reach * 1.62);
    const ry = rows < 9 ? 0.6 : Math.max(1.4, rows * 0.1);
    const base = Math.min(ctx.yAt(0.17), ctx.eyeLine - ry);
    const foot = Math.min(reach * 0.94, wide * 0.74);
    const tallest = rows * 0.98 + ctx.outset;
    const height = Math.max(rows * 0.45, Math.min(tallest, (base - ctx.ceiling) / 1.05));
    const shade = surface(ctx);
    const lips = brim(ctx, { y: base, rx: wide, ry, foot, tilt: lean * rows * 0.03 });
    // Folds where the cone slumps, from the pinched side towards the middle.
    const folds = [];
    if (form > 1) folds.push({ at: 0.62, slope: -0.05, from: -1, to: 0.42 });
    if (form > 1 && rows >= 14) folds.push({ at: 0.35, slope: 0.05, from: -0.2, to: 1 });
    if (relief > 1) folds.push({ at: 0.79, slope: 0.07, from: 0.3, to: 1 });
    const depth = rows < 14 ? 0 : Math.max(1, ctx.contact(rows * 0.04));
    // Both edges are rounded on their own, or the leaning cone would get a
    // ragged side.
    const edges = (row) => {
      const t = (row + 0.5) / height;
      const wide = Math.max(0.8, foot * t ** 0.86 - bump(t, 0.62, 0.05) * half * 0.08);
      const shift = lean * half * (0.62 * (1 - t) ** 2.2 + bump(t, 0.3, 0.16) * 0.1);
      return [Math.round(shift - wide), Math.round(shift + wide)];
    };
    sweep(
      grid,
      {
        cx, y: Math.round(base - height), rows: Math.round(height), side: 1,
        half: (row) => (edges(row)[1] - edges(row)[0]) / 2,
        shift: (row) => (edges(row)[1] + edges(row)[0]) / 2,
      },
      (nx, row, x, y) => {
        const slot = shade(nx, -0.2, x, y);
        for (const fold of folds) {
          const v = nx * lean;
          if (v < fold.from || v > fold.to) continue;
          const below = row - Math.round((fold.at + fold.slope * v) * height);
          if (below === 0) return ramp[relief ? RAMP.deep : RAMP.shadow];
          if (rendering.lightNone) continue;
          // Cloth bulges above a fold and lies in its shadow below.
          if (below > 0 && below <= depth) return ramp[darker(slot)];
          if (relief && !rendering.flat && below < 0 && below >= -unit && slot >= RAMP.base) return ramp[Math.min(RAMP.light, slot + 1)];
        }
        return ramp[slot];
      },
    );
    // The tip droops over.
    const tipX = cx + lean * half * 0.6;
    const tipY = base - height;
    polygon(
      grid,
      [[tipX - half * 0.18, tipY + rows * 0.16], [tipX + lean * half * 0.12, tipY - rows * 0.04], [tipX + lean * half * 0.52, tipY + rows * 0.24], [tipX + half * 0.2, tipY + rows * 0.2]],
      (nx, ny, x, y) => ramp[form ? shade(nx * 0.8, ny * 0.6, x, y) : RAMP.base],
    );
    const h = Math.max(1, Math.round(rows * 0.11));
    band(ctx, { y: base - h, rx: foot, height: h, curve: rows < 9 ? 0 : 0.045 });
    if (ctx.motifs) {
      // A moon below the lower fold and stars above it.
      emblem(ctx, "moon", cx - lean * half * 0.16, base - h - height * 0.15, trim[RAMP.light]);
      emblem(ctx, "star", cx + lean * half * 0.42, base - h - height * 0.13, trim[RAMP.light], trim[RAMP.light]);
      emblem(ctx, "star", cx + lean * half * 0.2, base - height * 0.52, trim[RAMP.light]);
    }
    if (ctx.embroidery) stitches(ctx, lips.filter(([, , n]) => Math.abs(n) < 0.86), trim[RAMP.base], { lift: 1 });
    if (ctx.fittings && !back) {
      const w = Math.max(3, Math.round(rows * 0.17));
      const tall = h + unit * 2;
      const x = Math.round(cx + (side ? d * foot * 0.6 : 0) - w / 2);
      const y = Math.round(base - h + (side ? 0.6 : 1) * rows * 0.045) - unit;
      setting(ctx, x, y, w, tall, palette.fixedRamp("gold"), trim[RAMP.deep]);
      if (ctx.fittings > 1 && w - unit * 2 > 3) grid.rect(x + unit, y + Math.floor((tall - unit) / 2), w - unit * 2, 1, palette.fixedRamp("gold")[RAMP.light]);
    }
  },

  helmet(ctx) {
    const { cx, rows, half, reach, crownTop, side, back, d, grid, ramp: steel, trim, unit, form, relief, glint, rendering, metrics } = ctx;
    const shell = reach + 0.5;
    const h = Math.max(1, Math.round(rows * 0.08));
    const brow = Math.min(Math.round(ctx.yAt(0.33)), ctx.eyeLine - h + 1);
    const start = Math.round(crownTop - 1);
    const lower = Math.round(ctx.yAt(back ? 1.02 : 0.92));
    const headroom = Math.max(1, Math.min(rows * 0.42, start - ctx.ceiling));
    // A swept plume first, so the shell overlaps its root.
    if (side) crest(ctx, start, brow, shell, headroom);
    else if (headroom > 1.5) {
      // From the front and the back the crest is a tuft that rises from the
      // comb, bends to one side and is fullest near its top.
      const tall = Math.round(headroom + rows * 0.08);
      const top = start - Math.round(headroom);
      const lean = back ? -1 : 1;
      const bend = (row) => lean * half * 0.24 * (1 - (row + 0.5) / tall) ** 1.6;
      const full = Math.max(1, half * 0.36);
      const halfAt = (row) => {
        const t = (row + 0.5) / tall;
        return t < 0.36 ? full * Math.sqrt(1 - ((0.36 - t) / 0.36) ** 2) : lerp(full, half * 0.14, smooth((t - 0.36) / 0.64));
      };
      sweep(grid, { cx, y: top, rows: tall, half: halfAt, shift: bend }, (nx, row, x, y) => trim[surface(ctx)(nx, (row / tall) * 1.2 - 0.8, x, y)]);
      // Feathers part along lines that run from the comb to the tips.
      if (form > 1)
        for (const u of relief ? [-0.34, 0.3] : [0.1])
          for (let row = Math.round(tall * (u > 0 ? 0.2 : 0.34)); row < tall; row++) onto(grid, Math.floor(cx + bend(row) + u * halfAt(row)), top + row, trim[RAMP.shadow]);
    }
    // Four plates meet at the comb. The top of the dome is turned up to the light.
    const plates = rows < 9 ? 2 : 4;
    const open = (t) => Math.max(half * (0.74 - Math.max(0, t - 0.6) * 0.5), t < 0.8 ? ctx.eyesOut : 0);
    const inOpening = (x, y) => {
      if (back || y < brow + h) return false;
      const t = (y + 0.5 - ctx.top) / rows;
      const u = x + 0.5 - cx;
      return side ? u * d > half * (0.12 + Math.max(0, t - 0.66) * 1.4) : Math.abs(u) < open(t);
    };
    ctx.open = inOpening;
    sweep(
      grid,
      {
        cx, y: start, rows: lower - start,
        half: (row) => {
          const y = start + row + 0.5;
          if (y < brow) return shell * Math.sqrt(Math.max(0, 1 - ((brow - y) / (brow - start)) ** 2));
          return shell * (1 - 0.14 * smooth((y - ctx.yAt(0.62)) / (rows * 0.3)));
        },
      },
      (nx, row, x, y) => {
        // The face opening: a brow line, straight cheeks and a pointed nasal.
        if (inOpening(x, y)) return -1;
        const index = clamp(Math.floor(((nx + 1) / 2) * plates), 0, plates - 1);
        const n = ((index + 0.5) / plates) * 2 - 1;
        const t = (y + 0.5 - start) / (brow - start);
        return steel[plate(ctx, n * (plates > 2 ? 1.06 : 1.3), t < 0.42 && plates > 2 ? -0.62 : 0)];
      },
    );
    const lit = facing(ctx, 1, 0) || -1;
    if (!side && form > 1) {
      // The comb: a bright edge towards the light and its shadow behind.
      for (let y = start + 1; y < brow; y++) {
        for (let i = 0; i < unit; i++) {
          onto(grid, cx + (lit > 0 ? i : -1 - i), y, steel[rendering.lightNone ? RAMP.base : glint || RAMP.light]);
          onto(grid, cx + (lit > 0 ? -1 - i : i), y, steel[RAMP.shadow]);
        }
      }
    }
    if (relief && form > 1) {
      // An engraved line runs parallel to the brow band, with a lit lower edge.
      const y = brow - Math.max(2, Math.round(rows * 0.1));
      const wide = shell * Math.sqrt(Math.max(0, 1 - ((brow - y) / (brow - start)) ** 2)) - unit;
      for (let x = Math.ceil(cx - wide); x < cx + wide; x++) {
        const slot = steel.indexOf(grid.get(x, y));
        if (slot < 0 || Math.abs(x + 0.5 - cx) < unit + 1) continue;
        onto(grid, x, y, steel[darker(slot, 1)]);
        if (relief > 1 && glint) onto(grid, x, y + 1, steel[Math.min(RAMP.highlight, brighter(slot))]);
      }
    }
    if (glint) {
      // One glint follows the plate that faces the light.
      const at = lit * 0.66;
      const from = lerp(start, brow, 0.42);
      const to = lerp(start, brow, 0.86);
      for (let y = Math.round(from); y <= to; y++) {
        const wide = shell * Math.sqrt(Math.max(0, 1 - ((brow - y - 0.5) / (brow - start)) ** 2));
        const thick = unit + (y > lerp(from, to, 0.25) && y < lerp(from, to, 0.75) && rows > 20 ? 1 : 0);
        for (let i = 0; i < thick; i++) onto(grid, Math.round(cx + at * wide) + i, y, steel[glint]);
      }
    }
    // The brow band. Trim turns it from plain steel into the second colour; the
    // smallest helmets need that colour to be told from a hood.
    const strap = ctx.trimming || rows < 9 ? trim : steel;
    for (let x = Math.floor(cx - shell - (side && d < 0 ? unit : 0)); x < cx + shell + (side && d > 0 ? unit : 0); x++) {
      const n = (x + 0.5 - cx) / shell;
      for (let i = 0; i < h; i++) {
        if (grid.get(x, brow + i) < 0 && !(side && n * d > 0)) continue;
        let slot = plate(ctx, clamp(n, -1, 1) * 0.8, i ? 0 : -0.7, "gold");
        if (strap === steel) slot = RAMP.deep;
        else if (i && i === h - 1 && !rendering.lightNone) slot = RAMP.shadow;
        grid.set(x, brow + i, strap[slot]);
      }
    }
    const lines = back ? [] : cheekEdge(ctx, inOpening, brow + h, lower);
    if (ctx.trimming > 1) for (const [x, y] of lines) onto(grid, x, y, trim[plate(ctx, side ? d * 0.4 : (x - cx) / shell, 0, "gold")]);
    if (!back && !side && metrics.free.gap >= 2 + unit) {
      // The nasal ends above the tip of the nose.
      const end = Math.min(ctx.yAt(0.58), Math.round(lerp(metrics.free.end, metrics.mouthY, 0.42)) - 1);
      for (let y = brow + h; y < end; y++)
        for (let i = -unit; i < unit; i++) grid.set(cx + i, y, steel[plate(ctx, i < 0 ? -0.7 : 0.7)]);
    }
    if (ctx.fittings) {
      // Rivets sit on the band; a hinge holds each cheek guard.
      const pitch = Math.max(4, Math.round(rows * 0.2));
      const slot = rendering.lightNone ? RAMP.deep : glint || RAMP.light;
      for (let k = -4; k <= 4; k++) {
        const x = cx + k * pitch - (k < 0 ? unit : 0);
        if (!k || Math.abs(x - cx) > shell - 2 || (side && k * d > 0 && Math.abs(x - cx) > shell - 3)) continue;
        for (let i = 0; i < unit * unit; i++) accent(grid, x + (i % unit), brow + Math.floor((h - unit) / 2) + Math.floor(i / unit), strap[slot]);
      }
      const size = Math.max(2, unit * 2);
      if (!back) for (const s of side ? [d * -0.12] : [-1, 1]) {
        const x = side ? cx + s * half : cx + s * (shell + open(0.5)) * 0.5;
        gem(grid, Math.round(x - size / 2), Math.round(ctx.yAt(0.5)), size, trim, rendering);
      }
    }
    if (ctx.inlay && !back && !side) {
      // A stone over the brow in a setting of its own.
      const size = Math.max(2, unit * 2);
      setting(ctx, cx - size / 2 - unit, brow + Math.round((h - size) / 2) - unit, size + unit * 2, size + unit * 2, steel);
      gem(grid, cx - size / 2, brow + Math.round((h - size) / 2), size, trim, rendering);
    }
  },

  crown(ctx) {
    const { cx, rows, half, outset, side, back, grid, ramp, trim, unit, form, relief, glint, rendering, d } = ctx;
    const rx = Math.min(ctx.room, half * 0.8 + outset * 0.5);
    const y = ctx.yAt(0.1) - outset * 0.7;
    const h = Math.max(1, Math.round(rows * 0.12));
    const points = side || rx < 14 ? 3 : 5;
    const high = Math.min(rows * 0.34, y - ctx.ceiling - unit);
    const heightOf = (i) => high * (0.62 + (1 - Math.abs(i - (points - 1) / 2) / points) * 0.42) + rows * 0.04;
    const curve = (n) => (1 - n * n) * rows * 0.05;
    if (rows <= BARE_ROWS) {
      // Here a crown is a ring with two corners and a wider point between them.
      const wide = Math.max(3, Math.round(rx));
      const foot = Math.round(y) + h - 1;
      const tall = Math.min(rows < 7 ? 1 : 2, Math.max(1, foot - Math.ceil(ctx.ceiling) - 1));
      for (let x = cx - wide; x < cx + wide; x++) {
        const n = (x + 0.5 - cx) / wide;
        const point = x === cx - wide || x === cx + wide - 1 ? tall : Math.abs(n) < 1.2 / wide ? tall + (rows > 7 ? 1 : 0) : 0;
        for (let i = 0; i <= point + (rows > 7 ? 1 : 0); i++) grid.set(x, foot - i, ramp[plate(ctx, n * 0.9, 0, "gold")]);
      }
      if (ctx.trimming && !back) for (let i = -1; i < 1; i++) grid.set(cx + (side ? d * Math.round(wide * 0.5) : 0) + i, foot, trim[RAMP.base]);
      return;
    }
    // The far side of the ring shows between the points.
    if (form > 1 && rows >= 14)
      for (let x = Math.ceil(cx - rx * 0.9); x < cx + rx * 0.9; x++) {
        const n = (x + 0.5 - cx) / rx;
        const f = ((n + 1) / 2) * points + 0.5;
        const local = Math.abs((f % 1) * 2 - 1);
        const peak = Math.round((1 - local) * high * 0.62 + rows * 0.05);
        for (let i = -peak; i < h; i++) grid.set(x, Math.round(y - rows * 0.02) + i, ramp[RAMP.deep]);
      }
    for (let x = Math.floor(cx - rx); x < cx + rx; x++) {
      const n = (x + 0.5 - cx) / rx;
      if (Math.abs(n) > 1) continue;
      const f = ((n + 1) / 2) * points;
      const index = Math.min(points - 1, Math.floor(f));
      const across = (f - index) * 2 - 1;
      const peak = Math.round((1 - Math.abs(across)) ** 0.9 * heightOf(index));
      const y1 = Math.round(y + curve(n));
      // Every point is a pyramid: one plane towards the light and one away.
      const middle = ((index + 0.5) / points) * 2 - 1;
      const slot = plate(ctx, middle * 0.55 + (across < 0 ? -0.42 : 0.42), 0, "gold");
      for (let i = -peak; i < 0; i++) grid.set(x, y1 + i, ramp[slot]);
      // The ring below is one smooth band between a lit and a dark rim.
      for (let i = 0; i < h; i++) {
        let tint = plate(ctx, n * 0.9, 0, "gold");
        if (!rendering.lightNone && h > 1) {
          if (i >= h - unit) tint = RAMP.shadow;
          else if (i < unit && ctx.trimming && !rendering.flat) tint = Math.min(RAMP.highlight, tint + 1);
        }
        grid.set(x, y1 + i, ramp[tint]);
      }
    }
    for (let i = 0; i < points; i++) {
      const n = ((i + 0.5) / points) * 2 - 1;
      const x = Math.round(cx + n * rx);
      const y1 = Math.round(y + curve(n));
      const tip = Math.round(y1 - heightOf(i));
      if (form > 1 && rows >= 14) {
        // Small balls crown the points, lit on the side of the light.
        const size = unit * 2;
        grid.rect(x - unit, tip - unit, size, size, ramp[RAMP.base]);
        if (glint) grid.rect(rendering.lx > 0 ? x : x - unit, tip - unit, unit, size, ramp[RAMP.highlight]);
        if (glint && unit > 1) grid.rect(rendering.lx > 0 ? x + unit - 1 : x - unit, tip - unit, 1, unit, ramp[RAMP.specular]);
      }
      if (relief && Math.round(heightOf(i)) > 4)
        for (let k = 0; k < Math.round(heightOf(i) * 0.4); k++) onto(grid, x, y1 - 1 - k, ramp[rendering.lightNone ? RAMP.shadow : RAMP.highlight]);
      const front = side ? n * d > 0.3 : i === (points - 1) / 2;
      if (back) continue;
      if (ctx.inlay || (ctx.fittings && (front || rows >= 18))) {
        // The stone in the middle leads; the others are smaller.
        const size = Math.max(1, Math.min(h, front ? unit * 2 : unit * (h > 3 ? 2 : 1)));
        const gx = Math.round(x - size / 2);
        const gy = y1 + Math.floor((h - size) / 2);
        if (size > 1) gem(grid, gx, gy, size, trim, rendering);
        else accent(grid, gx, gy, trim[RAMP.base]);
        if (ctx.inlay && front && !side) gem(grid, x - unit, Math.round(y1 - heightOf(i) * 0.62), unit * 2, trim, rendering);
      }
    }
    if (ctx.embroidery && rows >= 20)
      // Beading along the lower rim.
      stitches(ctx, Array.from({ length: Math.round(rx * 2) - 2 }, (_, i) => {
        const x = Math.ceil(cx - rx) + 1 + i;
        return [x, Math.round(y + curve((x + 0.5 - cx) / rx)) + h - 1];
      }), ramp[RAMP.base]);
  },

  hood(ctx) {
    const { cx, rows, half, reach, crownTop, side, back, d, grid, ramp, trim, layout, unit, form, relief, rendering, metrics } = ctx;
    const start = Math.max(ctx.ceiling, crownTop - rows * 0.1);
    const lower = ctx.yAt(1.2);
    const mid = ctx.yAt(0.42);
    const wide = Math.min(ctx.room, reach + Math.max(1, rows * 0.05));
    const rx = Math.max(half * 0.95, ctx.eyesOut);
    // Distance from the opening in pixels, negative inside it.
    const away = (x, y) => {
      const u = x + 0.5 - cx;
      const v = (y + 0.5 - ctx.yAt(0.6)) / (rows * 0.52);
      if (side) return (Math.hypot((u * d - half * 0.98) / (half * 0.86), (y + 0.5 - ctx.yAt(0.58)) / (rows * 0.5)) - 1) * half * 0.86;
      return (Math.hypot(u / rx, v) - 1) * rx;
    };
    ctx.open = (x, y) => !back && away(x, y) < 0;
    const hem = ctx.trimming || rows < 9 ? Math.max(1, unit) : 0;
    const inner = hem + Math.max(1, Math.round(rows * 0.05));
    const chin = ctx.top + rows + 1;
    const lit = facing(ctx, 1, 0) || -1;
    // Long folds run around the opening and fall over the shoulders. Each one
    // is a dark line, with a lit edge beside it once there is room for relief.
    const folds = form > 1 ? [{ at: 0.4, from: -0.2, to: 1.3, s: -lit }, { at: 0.28, from: 0.35, to: 1.3, s: lit }] : [];
    if (relief) folds.push({ at: 0.72, from: 0.3, to: 1.3, s: -lit });
    if (relief > 1) folds.push({ at: 0.62, from: 0.62, to: 1.3, s: lit });
    const foldAt = (x, y, nx, t) => {
      for (const { at, from, to, s } of folds) {
        if (t < from || t > to) continue;
        const u = back ? nx * s : (x + 0.5 - cx) * (side ? -d * s : s);
        if (!back && !side && u < 0) continue;
        const gap = back ? (nx * s - at - 0.1 + (t - 0.6) * 0.12) * wide : side ? (nx * -d - at * s - 0.12 + (t - 0.6) * 0.1) * wide : away(x, y) - inner - at * (wide - rx);
        if (gap >= 0 && gap < 1) return -1;
        if (relief && gap >= 1 && gap < 2) return 1;
      }
      return 0;
    };
    const shade = surface(ctx);
    sweep(
      grid,
      {
        cx, y: Math.round(start), rows: Math.round(lower - start),
        half: (row) => {
          const y = start + row + 0.5;
          // A soft point at the crown, draping in to the shoulders.
          if (y < mid) return wide * Math.max(0, 1 - ((mid - y) / (mid - start)) ** 2.1) ** 0.62;
          return lerp(wide, Math.max(layout.neckW * 0.9, half * 0.92), smooth((y - ctx.yAt(0.72)) / (rows * 0.48)));
        },
        shift: (row) => (side ? -d * half * 0.26 * (1 - smooth(row / (rows * 0.6))) : 0),
      },
      (nx, row, x, y) => {
        const t = (y + 0.5 - ctx.top) / rows;
        if (!back) {
          const edge = away(x, y);
          // Below the chin the hood is closed; its lining hides the collar.
          if (edge < 0) return y >= chin && !side ? ramp[RAMP.deep] : -1;
          // In profile the hood ends just in front of the forehead.
          if (side && (x + 0.5 - cx) * d > half * 1.06 + unit) return -1;
          if (edge < hem) return trim[rendering.lightNone || ctx.trimming < 2 ? RAMP.base : shade(nx * 1.1, t - 0.6, x, y)];
          // The lining lies in the shadow of the hem.
          if (edge < inner && rows > 8) return ramp[form ? RAMP.deep : RAMP.shadow];
        }
        const slot = shade(nx * 0.9, clamp(t - 0.7, -0.8, 0.3), x, y);
        const fold = foldAt(x, y, nx, t);
        if (fold < 0) return ramp[darker(Math.min(slot, RAMP.base))];
        if (fold > 0 && !rendering.lightNone && !rendering.flat) return ramp[Math.min(RAMP.light, slot + 1)];
        return ramp[slot];
      },
    );
    if (ctx.embroidery && !back) {
      // A second, thinner border in the cloth beside the hem, broken by small
      // gaps like a running stitch.
      const run = Math.max(5, unit * 5);
      const at = inner + Math.max(1, Math.round(rows * 0.04));
      for (let y = Math.round(start); y < lower; y++)
        for (let x = Math.floor(cx - wide); x < cx + wide; x++) {
          const edge = away(x, y);
          if (edge < at || edge >= at + 1) continue;
          const turn = Math.atan2(y + 0.5 - ctx.yAt(0.6), x + 0.5 - cx) * rx * 1.3 + 400;
          if (turn % run < run - 1 && enclosed(grid, x, y)) onto(grid, x, y, trim[RAMP.shadow]);
        }
    }
    if (ctx.fittings && !back) {
      // A clasp closes the hood below the chin. On a small head the cloth there
      // is short, so the clasp shrinks before it could reach the mouth.
      const from = metrics.top + rows + 1;
      const size = Math.min(Math.max(2, unit * 3), Math.floor(lower) - from);
      const x = Math.round(side ? cx + d * half * 0.34 : cx - size / 2);
      const y = Math.max(from, Math.round(Math.min(lower - size - 1, metrics.top + rows * 1.1)));
      if (size > 1) setting(ctx, x, y, size, size, trim, trim[RAMP.deep]);
    }
  },

  beret(ctx) {
    const { cx, rows, half, reach, side, back, grid, ramp, trim, crownTop, d, unit, form, relief, rendering } = ctx;
    const lean = side ? -d : 1;
    const ry = Math.max(rows < 9 ? 1.4 : 2, Math.min((ctx.yAt(0.16) - crownTop) * 0.62 + rows * 0.05, (ctx.yAt(0.2) - ctx.ceiling) / 2));
    const y = Math.max(ctx.ceiling + ry, lerp(crownTop, ctx.yAt(0.16), 0.38));
    const rx = Math.min(reach * 1.2, ctx.room - half * 0.24);
    const mx = cx + lean * half * 0.24;
    const shade = surface(ctx);
    // Felt sags over the band: a soft fold on the low side of the disc.
    const depth = form > 1 ? Math.max(1, ctx.contact(rows * 0.05)) : 0;
    ellipse(grid, mx, y, rx, ry, (nx, ny, px, py) => {
      const slot = shade(nx * 0.9, ny * 1.1, px, py);
      if (form > 1 && !rendering.lightNone) {
        const sag = (ny - 0.34 + nx * lean * -0.24) * ry;
        if (nx * lean > -0.45 && nx * lean < 0.72 && sag >= 0 && sag < depth) return ramp[darker(slot)];
      }
      return ramp[slot];
    });
    if (relief) {
      // Seams meet at the stem.
      for (const [dx, dy] of relief > 1 ? [[-0.62, 0.5], [0.05, 0.62], [0.66, 0.42]] : [[-0.62, 0.5], [0.66, 0.42]])
        for (let s = 0.22; s < 1; s += 0.5 / Math.max(4, rx)) onto(grid, mx + lean * half * 0.06 + dx * rx * s, y - ry * 0.8 + (dy + 0.8) * ry * s ** 1.6, ramp[RAMP.shadow]);
    }
    const h = Math.max(1, Math.round(rows * 0.09));
    band(ctx, { y: ctx.yAt(0.1), rx: reach * 0.97, height: h, ramp: ramp.map((_, i) => ramp[Math.max(0, i - 1)]), curve: 0.03 });
    if (ctx.embroidery) {
      const wide = reach * 0.97;
      stitches(ctx, Array.from({ length: Math.round(wide * 2) - 4 }, (_, i) => {
        const x = Math.ceil(cx - wide) + 2 + i;
        return [x, Math.round(ctx.yAt(0.1) + (1 - ((x + 0.5 - cx) / wide) ** 2) * 0.03 * rows) + (h > 2 ? 1 : 0)];
      }), trim[RAMP.base]);
    }
    const x = Math.round(cx + lean * half * 0.3);
    grid.rect(x, Math.round(y - ry) - Math.max(1, Math.round(rows * 0.06)), Math.max(1, unit), Math.max(1, Math.round(rows * 0.08)), ramp[RAMP.shadow]);
    if (ctx.fittings && !back) {
      const size = Math.max(2, unit * 2);
      const px = Math.round(cx - lean * half * 0.66 - (lean > 0 ? 0 : size));
      const py = Math.round(ctx.yAt(0.1) - size * 0.6);
      if (ctx.motifs || ctx.inlay) setting(ctx, px - unit, py - unit, size + unit * 2, size + unit * 2, ctx.palette.fixedRamp("gold"));
      gem(grid, px, py, size, trim, rendering);
    }
  },

  cap(ctx) {
    const { cx, rows, half, reach, crownTop, side, back, d, grid, ramp, trim, unit, form, relief, rendering } = ctx;
    const h = Math.max(rows < 9 ? 1 : 2, Math.round(rows * 0.12));
    const shade = surface(ctx);
    const y1 = Math.min(ctx.yAt(0.24), ctx.eyeLine - h * (side ? 0.85 : 1.35) + rows * 0.03);
    const start = crownTop - 1;
    dome(ctx, { rx: reach + 0.5, y0: start, y1 });
    // Seams divide the crown into panels that meet at the button.
    if (form > 1) {
      const panels = side ? [-0.35 * d, 0.62 * d] : relief ? [-0.62, 0, 0.62] : [-0.5, 0.5];
      for (const u of panels)
        for (let y = Math.round(start) + 1; y < y1; y++) {
          const v = 1 - (y + 0.5 - start) / (y1 - start);
          const x = Math.round(cx + u * (reach + 0.5) * Math.sqrt(Math.max(0, 1 - v * v)) - (u < 0 ? 0 : 1));
          if (!u && !back) continue;
          onto(grid, x, y, ramp[RAMP.shadow]);
          const near = grid.get(x + (facing(ctx, 1, 0) > 0 ? -1 : 1), y);
          if (relief && near === ramp[RAMP.base] && !rendering.lightNone && !rendering.flat) onto(grid, x + (facing(ctx, 1, 0) > 0 ? -1 : 1), y, ramp[RAMP.light]);
        }
    }
    grid.rect(cx - unit, Math.round(start) - unit, unit * 2, unit, trim[RAMP.base]);
    const foot = Math.round(y1);
    if (side) {
      // The visor arches forward and dips towards its tip; its underside is dark.
      const from = half * 0.35;
      const reached = Math.min(ctx.room, reach + half * 0.72);
      const lip = [];
      for (let i = Math.floor(from); i < reached; i++) {
        const t = (i + 0.5 - from) / (reached - from);
        const thick = Math.max(1, Math.round(h * (1.15 - t ** 3 * 0.7)));
        const y0 = Math.round(y1 - h * 0.7 + t ** 2.2 * h * 0.9);
        const x = d > 0 ? cx + i : cx - 1 - i;
        for (let j = 0; j < thick; j++) {
          const low = thick > 1 && j >= thick - Math.max(1, Math.round(h * 0.34));
          grid.set(x, y0 + j, trim[low && !rendering.lightNone ? RAMP.shadow : shade(d * t * 0.5, -0.7, x, y0 + j)]);
        }
        if (t > 0.3 && t < 0.92) lip.push([x, y0 + Math.max(0, thick - 1 - Math.max(1, Math.round(h * 0.34)))]);
      }
      if (ctx.embroidery) stitches(ctx, lip, trim[RAMP.deep]);
    } else if (!back) {
      const width = reach * 0.98;
      const lip = [];
      for (let x = Math.floor(cx - width); x < cx + width; x++) {
        const n = (x + 0.5 - cx) / width;
        const drop = Math.sqrt(Math.max(0, 1 - n * n));
        const deep = Math.max(1, Math.round(h * 1.35 * drop));
        const y0 = Math.round(y1 - rows * 0.03);
        for (let i = 0; i < deep; i++) {
          if (y0 + i > ctx.eyeLine) break;
          let slot = shade(n * 0.8, -0.3, x, y0 + i);
          // The crown shades the root of the visor; its lip turns under.
          if (h > 1 && !i) slot = RAMP.deep;
          else if (i >= deep - Math.max(1, Math.round(h * 0.3)) && deep > 2 && !rendering.lightNone) slot = RAMP.shadow;
          grid.set(x, y0 + i, trim[slot]);
          if (i === deep - 2 && Math.abs(n) < 0.8) lip.push([x, y0 + i]);
        }
      }
      if (ctx.embroidery) stitches(ctx, lip, trim[RAMP.deep]);
      if (ctx.fittings) {
        const size = Math.max(1, Math.round(rows * 0.09));
        const y = lerp(start, y1, 0.56);
        // A round badge, or a coat of arms where a motif has room.
        if (ctx.motifs) emblem(ctx, "shield", cx, y, ctx.palette.fixedRamp("gold")[RAMP.light], trim[RAMP.base]);
        else ellipse(grid, cx, y, size, size, (nx, ny, px, py) => trim[shade(nx, ny, px, py)]);
      }
    } else if (rows >= 9) {
      // The adjuster gap at the back: hair shows above a narrow strap.
      const wide = Math.max(2, Math.round(half * 0.34));
      const tall = Math.max(2, Math.round(rows * 0.13));
      const strap = Math.max(1, Math.round(rows * 0.05));
      for (let y = foot - strap - tall; y < foot - strap; y++)
        for (let x = cx - wide; x < cx + wide; x++)
          if (((x + 0.5 - cx) / wide) ** 2 + ((y + 0.5 - foot + strap) / tall) ** 2 < 1) grid.set(x, y, -1);
      grid.rect(cx - wide - 1, foot - strap, wide * 2 + 2, strap, trim[RAMP.base]);
      if (ctx.fittings) grid.rect(cx - unit, foot - strap, unit * 2, strap, trim[RAMP.light]);
    }
    const edge = ctx.contact(rows * 0.04);
    if (!rendering.lightNone && rows >= 12)
      for (let x = Math.floor(cx - reach); x <= cx + reach; x++)
        for (let i = 1; i <= edge; i++) if (side || back) if (ramp.includes(grid.get(x, foot - i))) shift(grid, ctx.palette, x, foot - i, -1);
  },

  sunhat(ctx) {
    const { cx, rows, reach, crownTop, side, back, d, grid, trim, unit, half, form, relief, rendering } = ctx;
    const ry = rows < 9 ? 0.9 : Math.max(1.6, rows * 0.14);
    const mid = Math.min(ctx.yAt(0.19), ctx.eyeLine - ry);
    const y1 = mid - rows * 0.05;
    const wide = Math.min(ctx.room, reach * 1.95);
    const foot = Math.min(reach * 0.92, wide * 0.74);
    const start = Math.max(ctx.ceiling, crownTop - rows * 0.08);
    // Straw is plaited in rings: dashes follow the brim and the crown, and each
    // ring starts a little further along than the one before.
    const plait = (slot, along, ring) => {
      if (ring % 2 || rendering.lightNone) return slot;
      const run = Math.max(3, Math.round(rows * 0.13));
      const at = (((Math.round(along) + (ring / 2) * run) % (run * 2)) + run * 2) % (run * 2);
      return at < run ? darker(slot) : slot;
    };
    const lips = brim(ctx, {
      y: mid, rx: wide, ry, foot,
      // Near the ends the rings run together, so the plait stops before them.
      straw: (slot, n, v) => (Math.abs(n) > 0.86 ? slot : plait(slot, n * wide, Math.round((v + 1) * ry / Math.max(1, unit)))),
    });
    const height = Math.max(1, y1 + 1 - start);
    const shade = surface(ctx);
    sweep(
      grid,
      { cx, y: Math.round(start), rows: Math.round(height), half: (row) => foot * Math.pow(Math.max(0, 1 - (1 - (row + 0.5) / height) ** 2), 0.36) },
      (nx, row, x, y) => {
        const slot = shade(nx * 0.95, (row / height) * 1.4 - 1, x, y);
        const ring = Math.round((height - row) / Math.max(1, unit));
        return ctx.ramp[form > 1 && ring % 2 === 0 ? plait(slot, nx * foot, ring) : slot];
      },
    );
    const h = Math.max(1, Math.round(rows * 0.13));
    band(ctx, { y: y1 - h + 1, rx: foot, height: h, ramp: trim, curve: rows < 9 ? 0 : 0.045 });
    if (ctx.embroidery) stitches(ctx, lips.filter(([, , n]) => Math.abs(n) < 0.86), trim[RAMP.base], { lift: 1 });
    const bow = side ? -d : back ? 0 : 1;
    const bx = cx + bow * foot * 0.86;
    const by = y1 - h * 0.5;
    const w = Math.max(2, half * 0.34);
    if (rows < 9) return;
    if (rows < 18) {
      emblem(ctx, "bow", bx + (bow ? 0.5 : 0), by + 0.5, trim[RAMP.light], trim[RAMP.deep]);
      return;
    }
    // Two tails hang over the brim, clear of the eyes.
    const tail = rows * 0.36;
    for (const s of [-1, 1])
      sweep(
        grid,
        { cx: bx + s * w * 0.3 + bow * w * 0.3, y: Math.round(by), rows: Math.round(tail), half: () => Math.max(0.5, w * 0.24), shift: (row) => (s * 0.3 + bow * 0.2) * w * (row / tail), side: s },
        (nx, row, x, y) => (y > ctx.eyeLine && Math.abs(x + 0.5 - cx) < ctx.eyesOut + 1 && !back ? -1 : trim[rendering.lightNone ? RAMP.base : RAMP.shadow]),
      );
    // The loops stand out from the ribbon by a dark gap around them.
    for (const [grow, ink] of [[1, true], [0, false]])
      for (const s of [-1, 1])
        polygon(grid, [[bx, by - 0.5 - grow], [bx + s * (w + grow), by - w * 0.72 - grow], [bx + s * (w + grow), by + w * 0.62 + grow], [bx, by + 0.5 + grow]], (nx, ny, x, y) => trim[ink ? RAMP.deep : relief && Math.abs(ny) < 0.2 && nx * s < 0.1 ? RAMP.shadow : shade(s * 0.7, ny * 0.6, x, y)]);
    grid.rect(Math.round(bx) - unit, Math.round(by) - unit, unit * 2, unit * 2, trim[rendering.lightNone ? RAMP.shadow : RAMP.light]);
    // A pressed flower on the ribbon.
    if (ctx.motifs && !back && !side) emblem(ctx, "flower", cx - foot * 0.5, by + rows * 0.03, ctx.palette.fixed("white"), ctx.palette.fixedRamp("gold")[RAMP.base]);
  },

  tiara(ctx) {
    const { cx, rows, half, outset, side, back, d, grid, ramp, trim, unit, form, rendering } = ctx;
    const rx = half * (side ? 0.95 : 0.78);
    const baseAt = (n) => Math.round(ctx.yAt(0.13 + n * n * 0.08) - outset * 0.3);
    const bright = rendering.lightNone || rendering.flat ? RAMP.base : RAMP.light;
    const high = Math.min(rows * 0.32, ctx.yAt(0.13) - outset * 0.3 - ctx.ceiling - unit);
    // A pointed arch in the middle and lower round ones beside it. `v` is the
    // distance from the front of the head, 1 at the end of the band.
    const archAt = (v) => {
      if (v < 0.32) return high * (1 - v / 0.32) ** 0.8;
      if (v < 0.66) return high * 0.5 * Math.sqrt(Math.max(0, 1 - ((v - 0.47) / 0.17) ** 2));
      return v < 0.92 ? high * 0.28 * Math.sqrt(Math.max(0, 1 - ((v - 0.79) / 0.13) ** 2)) : 0;
    };
    const distance = (x) => (side ? 0.86 - ((x + 0.5 - cx) / rx) * d : Math.abs((x + 0.5 - cx) / rx));
    for (let x = Math.floor(cx - rx); x < cx + rx; x++) {
      const n = (x + 0.5 - cx) / rx;
      if (side && n * d < -0.2) continue;
      const y = baseAt(n);
      const slot = plate(ctx, n * 0.8, 0, "gold");
      if (!back) {
        const peak = Math.round(archAt(Math.abs(distance(x))));
        const lowest = Math.min(peak, ...[x - 1, x + 1].map((at) => Math.round(archAt(Math.abs(distance(at))))));
        // The arches are bright wire around a dark gap where there is room.
        for (let i = 1; i <= peak; i++) {
          const wire = i > Math.min(peak - unit, lowest);
          grid.set(x, y - i, ramp[wire || form < 2 || rows < 16 ? Math.max(slot, i === peak ? bright : RAMP.base) : RAMP.deep]);
        }
      }
      for (let i = 0; i < Math.max(1, unit); i++) grid.set(x, y + i, ramp[ctx.trimming > 1 && !i ? Math.max(slot, bright) : slot]);
    }
    if (!back) {
      const size = Math.max(2, unit * 2);
      const mx = cx + (side ? d * half * 0.74 : 0);
      const y = baseAt(0) - size - (rows >= 16 ? 0 : -1);
      gem(grid, Math.round(mx - size / 2), y, size, trim, rendering);
      if (ctx.glint) accent(grid, Math.round(mx) - (side ? 0 : 1), baseAt(0) - Math.round(archAt(0.02)), ramp[ctx.glint]);
      if (ctx.fittings > 1 && !side && rows >= 20)
        for (const s of [-1, 1]) {
          // Smaller stones hang in the arches beside it.
          const px = Math.round(cx + s * rx * 0.47 - unit / 2);
          for (let i = 0; i < unit * unit; i++) accent(grid, px + (i % unit), baseAt(0.47) - unit + Math.floor(i / unit), trim[RAMP.light]);
        }
      if (ctx.inlay && !side) for (const s of [-1, 1]) for (let i = 0; i < unit; i++) accent(grid, Math.round(cx + s * rx * 0.79 - unit / 2) + i, baseAt(0.79), trim[RAMP.light]);
    }
  },

  veil(ctx) {
    const { cx, rows, half, reach, crownTop, side, back, d, grid, ramp, trim, unit, layout, form, relief, rendering } = ctx;
    const start = Math.max(ctx.ceiling, crownTop - 1);
    const mid = ctx.yAt(0.4);
    const lower = Math.min(ctx.yAt(2.35), ctx.top + rows + layout.bodyH * 0.55);
    const wide = Math.max(reach + 1, layout.shoulderW * 0.5 + layout.arm.thickness * 0.4);
    const spread = side ? wide * 1.18 : Math.min(ctx.room, wide * 1.18);
    // A scalloped lace hem ends the cloth.
    const scallop = Math.max(3, Math.round(rows * 0.2));
    const dip = form > 1 ? Math.max(1, Math.round(rows * 0.05)) : 0;
    const shade = surface(ctx, "silk");
    const face = Math.max(half * 0.8, ctx.eyesOut);
    const top = Math.min(ctx.yAt(0.2), ctx.eyeLine + 1);
    ctx.open = (x, y) => {
      if (back || y + 0.5 < top) return false;
      const t = (y + 0.5 - ctx.top) / rows;
      const u = x + 0.5 - cx;
      return side ? u * d > half * (0.05 - Math.max(0, t - 0.6) * 0.55) : Math.abs(u) < face + Math.max(0, t - 0.8) * 0.42 * half && t > 0.2 + (u / half) ** 2 * 0.08;
    };
    const pitch = back ? 5 : 3.4;
    sweep(
      grid,
      {
        cx, y: Math.round(start), rows: Math.round(lower - start) + dip,
        half: (row) => {
          const y = start + row + 0.5;
          if (y < mid) return (reach + 1) * Math.sqrt(Math.max(0, 1 - ((mid - y) / (mid - start)) ** 2));
          return lerp(reach + 1, spread, smooth((y - mid) / (lower - mid)));
        },
        shift: (row) => (side ? -d * half * 0.55 * smooth((start + row - mid) / (rows * 0.9)) : 0),
      },
      (nx, row, x, y, i, width) => {
        if (ctx.open(x, y)) return -1;
        const t = (y + 0.5 - ctx.top) / rows;
        // Sheer cloth: the hem ends in rounded scallops of lace.
        const wave = Math.abs((((x + 4096) % (scallop * 2)) - scallop) / scallop);
        const hem = lower + dip * (1 - 2 * wave ** 2) - y - 0.5;
        if (hem < 0) return -1;
        if (hem < unit && form) return ramp[rendering.lightNone || rendering.flat ? RAMP.base : RAMP.light];
        const slot = shade(nx * 0.7, -0.2, x, y);
        if (ctx.embroidery && hem >= unit * 3 && hem < unit * 4 && wave < 0.62) return trim[RAMP.light];
        // Folds fall from the band and open towards the hem.
        if (form > 1 && t > 0.24) {
          const f = (nx + 1) * 0.5 * pitch + 0.5;
          const across = ((f % 1) - 0.5) * (width / pitch);
          if (across >= 0 && across < 1) return ramp[darker(Math.min(slot, RAMP.base))];
          if (relief && !rendering.lightNone && !rendering.flat && across < 0 && across >= -1) return ramp[Math.min(RAMP.light, slot + 1)];
        }
        return ramp[slot];
      },
    );
    band(ctx, { y: Math.min(ctx.yAt(0.1) - ctx.outset * 0.3, ctx.eyeLine - unit), rx: reach * 0.96, height: Math.max(1, unit * 2), ramp: trim, curve: rows < 9 ? 0 : 0.05 });
    if (!back && ctx.fittings) {
      const y = Math.round(ctx.yAt(0.15) - ctx.outset * 0.3);
      if (ctx.inlay && !side) setting(ctx, cx - unit * 2, y - unit, unit * 4, unit * 4, ctx.palette.fixedRamp("gold"));
      gem(grid, Math.round(cx + (side ? d * half * 0.6 : -unit)), y, unit * 2, ramp, rendering);
    }
  },
};

export function drawHeadwear(layout, values, palette, style) {
  const draw = HATS[values.headwear];
  if (!draw) return null;
  const ctx = setup(layout, values, palette);
  const { grid, cx, room } = ctx;
  draw(ctx);
  // Points and pompoms that would still leave the canvas are trimmed before the
  // outline runs, so the line closes over them.
  for (let y = 0; y < Math.min(grid.height, Math.floor(ctx.ceiling)); y++) grid.rect(0, y, grid.width, 1, -1);
  for (let y = 0; y < grid.height; y++) {
    grid.rect(0, y, Math.floor(cx - room), 1, -1);
    grid.rect(Math.ceil(cx + room), y, grid.width, 1, -1);
  }
  // On the smallest heads a line inside the opening would cover the face. The
  // eyes stay free of the hat and its outline at any size.
  const { free } = ctx.metrics;
  if (!ctx.back) for (const box of free.boxes) grid.rect(box.x, free.top, box.w, free.end - free.top, -1);
  const bare = ctx.open && ctx.rows <= BARE_ROWS ? ctx.open : null;
  const skip = ctx.back ? bare : (x, y) => !!bare?.(x, y) || (y >= free.top && y < free.end && free.boxes.some((box) => x >= box.x && x < box.x + box.w));
  settle(grid);
  const drawn = grid.pixels.slice();
  finishOutline(grid, palette, values, style, { rendering: ctx.rendering, skip });
  evenOutline(grid, drawn);
  const part = trimPart(grid, ctx.frame.pivotX, ctx.frame.pivotY, headWorld(layout));
  return part.empty ? null : part;
}

const HEAD_ACCESSORIES = new Set(["glasses", "headphones", "earrings"]);

// The upper rim is the frame, the lower one its darker edge. Sides follow the
// light like every other surface.
function drawGlasses(ctx, color, palette) {
  const { grid, cx, rows, half, side, d, metrics, form, relief, rendering, glint } = ctx;
  const frame = color[RAMP.outline];
  const rim = color[RAMP.base];
  if (rows <= BARE_ROWS) {
    // Whole rims would cover the eyes of a small head. A mark gets the edge of a
    // lens below it, a larger eye a rim above and beside it.
    const { eyeTop, eyeH, eyeBoxes } = metrics;
    for (const { x, w, outer } of eyeBoxes) {
      const mark = w === 1;
      grid.rect(x, mark ? eyeTop + eyeH : eyeTop - 1, w, 1, rim);
      grid.rect(outer > 0 ? x + w : x - 1, eyeTop, 1, mark ? 1 : eyeH, rim);
      if (mark && side) grid.set(outer > 0 ? x - 1 : x + w, eyeTop, rim);
    }
    const [first, last] = eyeBoxes;
    const from = side && d > 0 ? cx - 1 : first.x + first.w;
    const to = !side ? last.x : d > 0 ? first.x : cx + 1;
    for (let x = from; x < to; x++) grid.set(x, eyeTop, rim);
    return;
  }
  // On a small head the rim lies on the lashes of a tall eye. A low eye would lose
  // half its height to it, so there it goes above.
  const y0 = metrics.eyeTop - (rows > 14 || metrics.eyeH < 4 ? 1 : 0);
  const y1 = metrics.eyeTop + metrics.eyeH;
  const heavy = rows >= 36 ? 2 : 1;
  const fromRight = rendering.lx > 0;
  for (const box of metrics.eyeBoxes) {
    const x0 = box.x - 1 - (rows > 30 ? 1 : 0);
    const x1 = box.x + box.w + (rows > 30 ? 1 : 0);
    for (let i = 0; i < heavy; i++) {
      for (let x = x0 + 1; x < x1; x++) {
        grid.set(x, y0 - i, rim);
        grid.set(x, y1 + i, frame);
      }
      for (let y = y0 + 1; y < y1; y++) {
        grid.set(x0 - i, y, fromRight ? frame : rim);
        grid.set(x1 + i, y, fromRight ? rim : frame);
      }
    }
    // A diagonal glint, kept off the pupil.
    if (box.w >= 5 && (glint || !ctx.shine)) {
      const gx = fromRight ? x0 + 1 : x1 - 1;
      const step = fromRight ? 1 : -1;
      if (ctx.shine || form > 1) {
        grid.set(gx + step, y0 + 1, palette.fixed("lens"));
        grid.set(gx, y0 + 2, palette.fixed("lens"));
      }
      if (relief) grid.set(gx + step * 2, y0 + 1, palette.fixed("lens"));
    }
  }
  const bridgeY = metrics.eyeTop + Math.max(1, Math.round(metrics.eyeH * 0.3));
  if (side) {
    const box = metrics.eyeBoxes[0];
    const from = d > 0 ? cx - Math.round(half * 0.1) : box.x + box.w + 1;
    const to = d > 0 ? box.x - 2 : cx + Math.round(half * 0.1);
    for (let x = from; x <= to; x++) grid.set(x, bridgeY, rim);
  } else {
    const [left, right] = metrics.eyeBoxes;
    for (let x = left.x + left.w + 1; x < right.x - 1; x++) grid.set(x, bridgeY, rim);
  }
}

export function drawHeadAccessory(layout, values, palette, style) {
  const worn = new Set([values.accessory, values.accessory2].filter((entry) => HEAD_ACCESSORIES.has(entry)));
  if (!worn.size) return null;
  const ctx = setup(layout, values, palette);
  const { grid, cx, rows, half, outset, side, back, d, unit, metrics, form, relief, rendering, glint } = ctx;
  const color = palette.tones(values.accessoryColor);
  // A few pixels cannot show the bands of polished metal.
  const shade = surface(ctx, rows < 18 ? "fabric" : "metal");
  if (worn.has("headphones")) {
    const wide = side ? half * 0.36 : half * 0.2;
    // Seen from the front the cups stand out past the band.
    const rx = Math.min(ctx.room - unit - (side ? 0 : wide - half * 0.04), half + outset + unit);
    const midY = ctx.yAt(0.5);
    const ry = Math.min(midY - (ctx.crownTop - unit), midY - ctx.ceiling);
    const thickness = Math.max(1.5, rows * 0.085);
    // In profile the cup sits a little behind the middle, clear of the eye and
    // with room for its outline.
    const box = metrics.free.boxes[0];
    const ear = side ? cx - d * Math.max(half * 0.14, (d > 0 ? cx - box.x : box.x + box.w - cx) + 1 + Math.max(1.2, wide)) : cx;
    if (side) {
      for (let y = Math.round(midY - ry); y < midY; y++)
        for (let i = 0; i < Math.round(thickness); i++) grid.set(Math.round(ear - thickness / 2) + i, y, color[y < midY - ry + thickness * 0.5 ? Math.max(RAMP.base, tone(rendering, 0, -1)) : tone(rendering, (i + 0.5) / thickness * 1.6 - 0.8)]);
    } else {
      for (let a = 0; a <= 180; a += 1) {
        const r = (a * Math.PI) / 180;
        for (let i = 0; i < thickness; i += 0.5) {
          // The outer rim answers to the light, the padding below stays dark.
          const slot = i < thickness * 0.55 ? tone(rendering, Math.cos(r), -Math.sin(r)) : rendering.lightNone ? RAMP.base : RAMP.shadow;
          grid.set(cx + Math.cos(r) * (rx - i) - (Math.cos(r) > 0 ? 0.01 : 0), midY - Math.sin(r) * (ry - i), color[slot]);
        }
      }
    }
    const dark = palette.fixed("ink");
    for (const s of side ? [0] : [-1, 1]) {
      const x = ear + s * (rx - half * 0.04);
      const tall = Math.max(1.6, rows * 0.19);
      const y = ctx.yAt(0.6);
      ellipse(grid, x, y, Math.max(1.2, wide), tall, (nx, ny, px, py) => (side && Math.hypot(nx, ny) < 0.45 ? dark : color[shade(nx * 0.8, ny, px, py)]));
      if (!side) grid.rect(Math.round(x - s * wide) - (s > 0 ? 1 : 0), Math.round(ctx.yAt(0.5)), 1, Math.max(2, Math.round(rows * 0.2)), dark);
      if (relief && !side) for (let i = -Math.round(tall * 0.5); i <= tall * 0.5; i++) onto(grid, Math.round(x + s * wide * 0.3) - (s < 0 ? 1 : 0), Math.round(y) + i, color[RAMP.shadow]);
      // The plate needs a dark ring around it, so a small cup has none.
      if (ctx.fittings && side && wide * 0.45 > unit * 1.6) grid.rect(Math.round(x) - unit, Math.round(y) - unit, unit * 2, unit * 2, color[rendering.lightNone ? RAMP.base : RAMP.light]);
      if (ctx.inlay) for (let i = 0; i < unit * 2; i++) onto(grid, Math.round(x + s * wide * 0.4) - (s < 0 ? 1 : 0), Math.round(y - tall * 0.2) + i, ctx.trim[RAMP.light]);
    }
  }
  if (worn.has("earrings")) {
    const y = ctx.yAt(0.78);
    const drop = Math.max(1, Math.round(rows * 0.07));
    // A small earring is one pixel wide and keeps a single tone.
    const plain = rows < 24;
    for (const s of side ? [-d * 0.04] : [-1, 1]) {
      const x = Math.round(cx + s * (side ? half : half * 0.97)) - (s < 0 && !side ? unit : 0);
      grid.rect(x, Math.round(y), unit, drop, color[plain ? RAMP.light : RAMP.base]);
      const r = Math.max(0.9, rows * 0.05);
      ellipse(grid, x + unit / 2, y + drop + unit, r, Math.max(0.9, rows * 0.08), (nx, ny, px, py) => color[form && !plain ? Math.max(RAMP.base, shade(nx, ny, px, py)) : RAMP.light]);
      if (glint && !plain) onto(grid, Math.floor(x + unit / 2 + rendering.lx * r * 0.5), Math.floor(y + drop + unit + rendering.ly * r * 0.5), color[RAMP.specular]);
      if (ctx.inlay && !plain) grid.rect(x, Math.round(y + drop + unit + rows * 0.065), unit, Math.max(1, unit), color[RAMP.shadow]);
    }
  }
  if (worn.has("glasses") && !back && rows >= 7) {
    drawGlasses(ctx, color, palette);
    // Glasses are line work already, so they skip the silhouette outline.
    if (worn.size === 1) {
      const part = trimPart(grid, ctx.frame.pivotX, ctx.frame.pivotY, headWorld(layout));
      return part.empty ? null : part;
    }
  }
  if (!worn.has("glasses")) settle(grid);
  const lines = worn.has("glasses") && !back;
  const drawn = grid.pixels.slice();
  finishOutline(grid, palette, values, style, {
    rendering: ctx.rendering,
    skip: lines ? (x, y) => y >= metrics.eyeTop - 3 && y <= metrics.eyeTop + metrics.eyeH + 3 && Math.abs(x + 0.5 - cx) < half * 0.86 : null,
  });
  evenOutline(grid, drawn);
  const part = trimPart(grid, ctx.frame.pivotX, ctx.frame.pivotY, headWorld(layout));
  return part.empty ? null : part;
}
