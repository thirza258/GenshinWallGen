// Weapons: how each one is carried, and how it is drawn in its material.
import { materialColor, RAMP } from "../../character-engine/palette.js";
import {
  characterRendering,
  hash2,
  materialTone,
  occlude,
  tone,
} from "../../character-engine/shading.js";
import { Grid } from "../core/pixels.js";
import { ellipse, lerp, onto, polygon, sweep } from "./draw.js";
import {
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
import { bodyLayout } from "./proportions.js";

const metalRamp = (palette, values) => threaded(palette.tones(materialColor(values.weaponColor, "metal")));

/* -------------------------------------------------------------------------- */
/* Weapons                                                                    */
/* -------------------------------------------------------------------------- */

const LEFT_HANDED = new Set(["bow", "shield"]);

// Length above the grip as a share of body height, used to clear the head.
export const REACH_UP = { sword: 0.66, dagger: 0.3, staff: 0.9, wand: 0.34, bow: 0.4, shield: 0.2, spear: 0.95, axe: 0.46, tome: 0.24, orb: 0.24 };

const PALM_UP = new Set(["tome", "orb"]);

const OPEN_ARM = { bow: [30, 46], wand: [20, 74], dagger: [18, 58] };

// Chibi bodies are short, so their gear follows overall height instead. The cap
// keeps the longest one-piece weapon inside a single part at 512 px.
export const gearScale = (layout) => Math.min(LIMIT / 0.86, Math.max(layout.bodyH, layout.targetH * 0.72));

export const weaponHand = (values) => (LEFT_HANDED.has(values.weapon) ? "left" : "right");

export function handAt(layout, hand, upper, fore) {
  const arm = layout.arm[hand];
  const a = (upper * Math.PI) / 180;
  const b = (fore * Math.PI) / 180;
  const reach = arm.foreLen + layout.arm.handSize * 0.5;
  return {
    out: Math.sin(a) * arm.upperLen + Math.sin(b) * reach,
    y: arm.shoulderY + Math.cos(a) * arm.upperLen + Math.cos(b) * reach,
  };
}

export function solveStance(values, layout) {
  const { weapon } = values;
  const hand = weaponHand(values);
  const sideView = values.view === "side";
  const start = sideView ? 0 : Math.abs(layout.arm[hand].x - layout.centerX);
  if (weapon === "shield") return { hand, upper: 14, fore: sideView ? 58 : 8, tilt: 0 };
  if (PALM_UP.has(weapon)) return { hand, upper: 18, fore: 78, tilt: 0 };
  // Raise and extend the arm only as far as the weapon needs to miss the head.
  const clearance = layout.headW * 0.62 + Math.max(2, layout.bodyH * (weapon === "staff" ? 0.17 : 0.06));
  const up = REACH_UP[weapon] * gearScale(layout);
  // Short or two-ended weapons need an open arm, or the sleeve hides them.
  const low = OPEN_ARM[weapon] || (sideView ? [22, 52] : [12, 26]);
  let pose = null;
  for (let step = 0; step <= 12; step++) {
    const k = step / 12;
    const upper = lerp(low[0], 64, k);
    const fore = lerp(low[1], 94, k);
    const at = handAt(layout, hand, upper, fore);
    pose = { hand, upper, fore, tilt: 0 };
    if (at.y - up > layout.chinY - 1 || start + at.out >= clearance) return pose;
  }
  // Very large heads are wider than the arms are long: lean the weapon away.
  return { ...pose, tilt: 18 };
}

// Joint angles that hold the weapon clear of the body in the standing pose. The
// weapon angle cancels the arm, so an upright weapon keeps crisp pixels.
export function weaponStance(values, layout = null) {
  if (!values.weapon || values.weapon === "none") return {};
  const stance = solveStance(values, layout || bodyLayout(values, 128, 128));
  const sign = stance.hand === "left" ? -1 : 1;
  const out = values.view === "side" ? layout?.facing ?? (values.facing === "right" ? 1 : -1) : sign;
  const upper = Math.round(-out * stance.upper);
  const fore = Math.round(-out * (stance.fore - stance.upper));
  return {
    [`${stance.hand}-upper-arm`]: upper,
    [`${stance.hand}-forearm`]: fore,
    weapon: -(upper + fore) + out * stance.tilt,
  };
}

const METALS = new Set(["metal", "iron", "gold"]);

// What an edge that faces the light catches. Wood and stone stay dull.
const EDGES = { metal: RAMP.specular, gold: RAMP.specular, iron: RAMP.light, ice: RAMP.highlight, glass: RAMP.specular };

// A weapon surface: the shared material model, limited to the highlights this
// size and preset ask for. `x` and `y` count from the piece itself, so grain
// and facets sit on it instead of on the canvas. Tiny shapes use plain tones.
function skin(kit, { ramp, kind }, nx, ny, x, y, bias = 0) {
  const { rendering, cap } = kit;
  const slot = rendering.figure < 40 ? tone(rendering, nx, ny, x, y, bias) : materialTone(kind, rendering, nx, ny, x, y, bias);
  return ramp[Math.min(cap, slot)];
}

// Pixels a rough material leaves out of its contour: stone loses chips, ice
// grows in steps. The contour is construction, so no texture setting moves it.
function chipped(kit, kind, row, rows, edge) {
  if (kit.rendering.figure < 60 || row < rows * 0.2 || row > rows * 0.94) return false;
  if (kind === "stone") {
    const step = Math.max(10, Math.round(kit.B * 0.16));
    const at = row + (edge < 0 ? 0 : Math.round(step * 0.55));
    return at % step < Math.max(2, Math.round(kit.B * 0.022)) && hash2(Math.floor(at / step), edge + 2, 7) > 0.24;
  }
  if (kind !== "ice") return false;
  const step = Math.max(6, Math.round(kit.B * 0.085));
  return Math.floor((row + (edge < 0 ? 0 : step * 0.6)) / step) % 2 === 1;
}

// Ice splits into slanted planes that take turns facing the light. Each plane
// begins with a bright rim, so the breaks stay lines and never become grain.
function shardSlot(kit, along, u) {
  const step = Math.max(6, Math.round(kit.B * 0.085));
  const at = along + u * step * 0.5 + step * 8;
  const plane = Math.floor(at / step) % 3;
  if (u < 0.1 && at % step < 1) return RAMP.specular;
  if (u < -0.05) return plane === 1 ? RAMP.base : plane ? RAMP.light : RAMP.highlight;
  return plane === 2 ? RAMP.light : plane ? RAMP.shadow : RAMP.base;
}

// Slot across a straight blade. `near` counts pixels from the edge that faces
// the light, which mirrors the whole blade when the light changes sides. The
// outline slot marks the fuller, a line that stays in every light.
function bladeSlot(kit, near, width, row, rows, groove) {
  const { rendering, main } = kit;
  const { kind } = main;
  const u = ((near + 0.5) / width) * 2 - 1;
  const lit = u < 0;
  const far = near === width - 1;
  const strong = Math.abs(rendering.lx) > 0.2;
  if (width < 3) return near ? (kind === "iron" || kind === "gold" ? RAMP.shadow : RAMP.base) : kind === "wood" || kind === "stone" ? RAMP.light : RAMP.highlight;
  if (!METALS.has(kind)) {
    if (kind === "ice") return shardSlot(kit, row, u);
    if (kind !== "glass") return null;
    // Clear glass is all edge: one bright, one dark, and two streaks between.
    if (near === 0 || far) return far ? RAMP.shadow : RAMP.specular;
    const streak = (row + near * 1.6) % Math.max(14, rows * 0.36);
    return streak < 3 || (streak > 5 && streak < 6.4) ? RAMP.specular : lit ? RAMP.light : RAMP.base;
  }
  const inner = near - (width - groove) / 2;
  if (groove && inner >= 0 && inner < groove) return inner < groove / 2 ? RAMP.outline : RAMP.light;
  if (near === 0) return EDGES[kind];
  if (kind !== "metal") return null;
  if (far) return width > 4 ? RAMP.shadow : RAMP.base;
  // One slanted glint crosses the flat of a polished blade.
  const glint = rendering.level("gearHighlights") > 1 && Math.abs(row + near - rows * 0.3) < Math.max(1.5, rows * 0.045);
  if (lit) return glint ? RAMP.specular : RAMP.light;
  return glint ? RAMP.light : strong ? RAMP.shadow : RAMP.base;
}

// Fills between two contours that are rounded on their own, so a curved piece
// never flickers in width the way a rounded centre line does.
function slab(grid, y, rows, left, right, paint) {
  for (let row = 0; row < rows; row++) {
    const from = Math.round(left(row));
    const width = Math.max(1, Math.round(right(row)) - from);
    for (let i = 0; i < width; i++) {
      const color = paint(((i + 0.5) / width) * 2 - 1, row, from + i, y + row, i, width);
      if (color !== undefined && color >= 0) grid.set(from + i, y + row, color);
    }
  }
}

// A double-edged blade standing on row `y + rows`.
function blade(kit, { y: top, rows, half, groove = 0, piece = kit.main }) {
  const { grid, cx, rendering } = kit;
  const side = litSide(rendering);
  sweep(grid, { cx, y: top, rows, half }, (nx, row, x, y, i, width) => {
    if (width > 5 && rows > 24 && (i === 0 || i === width - 1) && chipped(kit, piece.kind, row, rows, i ? 1 : -1)) return -1;
    const near = side < 0 ? i : width - 1 - i;
    const cut = groove && row > rows * (1 - groove) && width >= 6 ? (width > 9 ? 4 : 2) : 0;
    const slot = bladeSlot(kit, near, width, row, rows, cut);
    if (slot === RAMP.outline) return piece.ramp[width > 7 ? seamOf(rendering) : RAMP.shadow];
    if (slot !== null) return piece.ramp[Math.min(kit.cap, slotOf(rendering, slot))];
    const bias = Math.abs(rendering.lx) > 0.2 || rendering.lightNone ? 0 : near < width / 2 ? 0.25 : -0.25;
    return skin(kit, piece, nx * 0.7, lerp(-0.4, 0.4, row / rows), i + 1, row, bias);
  });
}

// Shafts, rods and handles: a lit line, the body colour and a shaded side.
function rodSlot(kit, kind, near, width) {
  const u = ((near + 0.5) / width) * 2 - 1;
  if (width < 2) return RAMP.base;
  if (width === 2) return near ? (kind === "metal" || kind === "glass" ? RAMP.base : RAMP.shadow) : kind === "wood" || kind === "leather" ? RAMP.base : RAMP.light;
  if (kind === "metal" || kind === "gold") return u < -0.6 ? RAMP.light : u < -0.2 ? RAMP.specular : u < 0.35 ? RAMP.base : RAMP.shadow;
  if (kind === "glass") return near === 0 ? RAMP.specular : near === width - 1 ? RAMP.shadow : RAMP.light;
  return u < -0.5 ? RAMP.light : u < 0.3 ? RAMP.base : RAMP.shadow;
}

function shaft(kit, top, bottom, piece, half = kit.B * 0.014) {
  const { grid, cx, rendering } = kit;
  const side = litSide(rendering);
  const rough = piece.kind === "ice" || piece.kind === "stone";
  sweep(grid, { cx, y: Math.round(top), rows: Math.max(1, Math.round(bottom - top)), side: 1, half: () => Math.max(0.5, half) },
    (nx, row, x, y, i, width) => {
      if (rough && width > 2) return skin(kit, piece, nx, 0, i, row);
      const near = side < 0 ? i : width - 1 - i;
      let slot = rodSlot(kit, piece.kind, near, width);
      // Wood grain: a few long dashes down the middle of the shaft.
      if (piece.kind === "wood" && width > 2 && slot === RAMP.base && materialTone("wood", rendering, 0, 0, i + 3, row) < RAMP.base) slot = RAMP.shadow;
      return piece.ramp[Math.min(kit.cap, slotOf(rendering, slot))];
    });
}

// A flat bar across the weapon: lit along its upper edge and at one end.
function bar(kit, y, half, height, ramp) {
  const { grid, cx, rendering, cap } = kit;
  const rows = px(height);
  sweep(grid, { cx, y: Math.round(y), rows, half: () => half }, (nx, row) => {
    const ny = rows < 2 ? 0 : ((row + 0.5) / rows) * 2 - 1;
    const amount = facing(rendering, nx * 0.75, ny * 0.9);
    return ramp[Math.min(cap, slotOf(rendering, amount > 0.62 ? RAMP.highlight : amount > 0.36 ? RAMP.light : amount < -0.3 ? RAMP.shadow : RAMP.base))];
  });
}

function band(kit, y, half, height, ramp) {
  const { grid, cx, rendering, cap } = kit;
  sweep(grid, { cx, y: Math.round(y), rows: px(height), half: () => half }, (nx) => ramp[Math.min(cap, tone(rendering, nx))]);
}

// Turns of cord or leather around a handle: whole rows, never single pixels.
// They stand one pixel proud of the shaft on both sides.
function wrap(kit, top, bottom, half, ramp, proud = 1) {
  const { grid, cx, rendering, cap } = kit;
  const turn = Math.max(2, Math.round(kit.B * 0.024));
  const width = Math.max(1, Math.round(Math.max(0.5, half) * 2)) + proud * 2;
  sweep(grid, { cx, y: Math.round(top), rows: Math.max(1, Math.round(bottom - top)), side: 1, half: () => width / 2 }, (nx, row) =>
    ramp[row % turn === turn - 1 ? seamOf(rendering) : Math.min(cap, tone(rendering, nx * 0.9))]);
}

function knob(kit, x, y, r, ramp) {
  if (r < 1.3) {
    kit.grid.rect(Math.round(x) - 1, Math.round(y) - 1, 2, 1, ramp[RAMP.base]);
    kit.grid.rect(Math.round(x) - 1, Math.round(y), 2, 1, ramp[slotOf(kit.rendering, RAMP.shadow)]);
    return;
  }
  ellipse(kit.grid, x, y, r, r, (nx, ny) => ramp[knobTone(kit.rendering, nx, ny, kit.cap)]);
}

// A cut stone with four planes. Each one answers to the light on its own.
function crystal(kit, x, y, w, up, down, ramp, bright = 0) {
  const { rendering } = kit;
  polygon(kit.grid, lozenge(x, y, w, up, down), (nx, ny, px0, py0) => {
    const amount = facing(rendering, px0 + 0.5 < x ? -0.62 : 0.62, py0 + 0.5 < y ? -0.62 : 0.62) + bright;
    return ramp[slotOf(rendering, amount > 0.5 ? RAMP.specular : amount > 0.12 ? RAMP.light : amount < -0.5 ? RAMP.shadow : RAMP.base)];
  });
}

// Bent metal such as a crescent or a claw. Below five pixels a full reflection
// breaks into crumbs, so thin pieces keep three clean zones.
function tube(kit, piece, nx, ny, x, y, r) {
  if (r > 2.4 || !METALS.has(piece.kind)) return skin(kit, piece, nx, ny, x, y);
  const amount = facing(kit.rendering, nx, ny);
  return piece.ramp[Math.min(kit.cap, slotOf(kit.rendering, amount > 0.42 ? RAMP.highlight : amount < -0.36 ? RAMP.shadow : RAMP.base))];
}

// Below a dozen pixels a head is set pixel by pixel, the way a sprite artist
// would draw it. Every letter picks a colour and the light mirrors the rows.
// `scales` names the letters that run from lit to shaded.
function stamp(kit, y, rows, colors, scales) {
  const above = kit.rendering.lx === 0 && !kit.rendering.lightNone;
  (above ? fromAbove(rows, scales) : rows).forEach((cells, row) => {
    const line = kit.lit < 0 ? [...cells] : [...cells].reverse();
    line.forEach((cell, i) => {
      if (cell in colors) kit.grid.set(kit.cx - cells.length / 2 + i, Math.round(y) + row, colors[cell]);
    });
  });
}

// Under light from straight above the tones of a stamp follow its rows. Two
// letters are two planes that face up alike, and a glint (*) sits in the middle.
function fromAbove(rows, scales) {
  const glint = rows.findIndex((row) => row.includes("*"));
  return rows.map((row, y) => [...row].map((cell, x) => {
    if (y === glint && Math.abs(x + 0.5 - row.length / 2) < 1) return "*";
    const scale = scales.find((letters) => letters.includes(cell === "*" ? "h" : cell));
    if (!scale) return cell;
    const span = rows.flatMap((line, i) => ([...line].some((letter) => scale.includes(letter)) ? [i] : []));
    const t = (y - span[0]) / span.length;
    return scale[scale.length < 3 || t < 0.36 ? 0 : t < 0.75 ? 1 : 2];
  }));
}

// Letters of a stamp in one ramp, each a step darker than the one before.
const inks = (kit, ramp, letters, from = RAMP.light) =>
  Object.fromEntries([...letters].map((letter, i) => [letter, ramp[Math.min(kit.cap, slotOf(kit.rendering, from - i))]]));

// Runes are cut into the piece. They need both budgets: one asks for ornament,
// the other says that there is room for engraving.
const engraved = (rendering) => rendering.level("motifs") > 0 && rendering.level("gearRelief") > 0;

// Glyphs are single connected strokes without closed loops, so they still read
// when a weapon turns.
const SMALL_RUNES = ["10/11/01", "11/10/11", "01/11/10", "10/01/10", "11/01/10"];

const LARGE_RUNES = ["100/110/101/100/100", "101/101/111/001/001", "010/111/010/010/010", "110/100/110/100/100", "001/010/100/010/001", "100/101/111/101/001"];

function rune(kit, x, y, index, large, color) {
  const glyph = (large ? LARGE_RUNES : SMALL_RUNES)[index % (large ? LARGE_RUNES : SMALL_RUNES).length].split("/");
  glyph.forEach((cells, row) => [...cells].forEach((cell, column) => {
    if (cell === "1") onto(kit.grid, Math.round(x) + column, Math.round(y) + row, color);
  }));
}

// Narrow pieces have no room for glyphs. A meandering inlay keeps every pixel
// joined to the next one, where tiny letters would fall apart into dots.
function meander(kit, x, top, bottom, wide, color) {
  const run = Math.max(3, Math.round(kit.B * 0.034));
  for (let y = Math.round(top); y < Math.round(bottom); y++) {
    const at = y - Math.round(top);
    const step = Math.floor(at / run) % 2;
    onto(kit.grid, Math.round(x) + (step ? wide - 1 : 0), y, color);
    if (at % run === 0 && at) for (let i = 1; i < wide - 1; i++) onto(kit.grid, Math.round(x) + i, y, color);
  }
}

// A mote of light: a pair of pixels, a small cross or a four-point star. It is
// drawn after the outline and only where nothing else is.
function mote(grid, x, y, size, ramp) {
  x = Math.round(x);
  y = Math.round(y);
  const put = (dx, dy, slot) => {
    if (grid.get(x + dx, y + dy) < 0) grid.set(x + dx, y + dy, ramp[slot]);
  };
  put(0, 0, RAMP.light);
  put(0, 1, RAMP.light);
  if (size < 2) return;
  put(0, -1, RAMP.light);
  put(-1, 0, RAMP.light);
  put(1, 0, RAMP.light);
  if (size < 3) return;
  for (const side of [-1, 1])
    for (const step of [2, 3]) {
      put(side * step, 0, RAMP.base);
      put(0, side * step, RAMP.base);
    }
}

// Sparks around a staff or an orb, on fixed places so they frame the head.
function motes(kit, x, y, reach, ramp, places) {
  const level = kit.rendering.level("particles");
  if (!level) return;
  const large = kit.B > 110 ? 1 : 0;
  const draw = kit.after;
  kit.after = (grid) => {
    draw?.(grid);
    for (const [dx, dy, size] of places.slice(0, level > 1 ? 4 : 2)) mote(grid, x + dx * reach, y + dy * reach, size + large, ramp);
  };
}

// Grip with its wrapping. The turns only show from the size that carries them.
function handle(kit, top, bottom, half) {
  if (kit.rendering.level("gearFittings")) wrap(kit, top, bottom, half, kit.leather, 0);
  else shaft(kit, top, bottom, { ramp: kit.leather, kind: "leather" }, half);
}

// Recolours one row under a fitting: the line where two pieces meet.
function ontoRow(kit, y, half, color) {
  for (let x = kit.cx - Math.ceil(half); x < kit.cx + Math.ceil(half); x++) onto(kit.grid, x, y, color);
}

// Shadow that a fitting drops onto the piece it holds, inside the weapon only.
function rest(kit, y, half, depth = 0.014) {
  occlude(kit.grid, kit.palette, kit.cx - Math.ceil(half), y, Math.ceil(half) * 2 + 1, kit.rendering.lightNone ? 0 : kit.rendering.contact(Math.max(1, kit.B * depth)));
}

// Heads of small staffs and wands: a gem in a cup, then in an open crescent.
const SMALL_STAFF = [
  [".hg.", "hggd", "lggs", ".ms."],
  ["..hg..", ".hhgg.", "l.gd.m", "ll..ms", ".lmms."],
  [".l....m.", "l..hg..m", "l.hggd.m", "l.hggd.s", "l..gd..s", ".l....s.", "..mmss.."],
];

const SMALL_STAR = [[".hl.", "hllb", ".lb."], ["...hl...", "..hhll..", "hhhlllbb", ".hhllbb.", "..llbb..", ".lllbbb.", ".ll..bb."]];

// Book and orb rest on a raised palm, right below the face. On the smallest
// sprites they stay flat enough to leave the eyes free.
const SMALL_TOME = [
  ["ww..vv", "wwssvv", "ccmmcc"],
  ["www..vvv", "wwwssvvv", "wllssllv", "cccmmccc"],
  ["www..vvv", "wllssllv", "wwwssvvv", "wllssllv", "cccmmccc"],
  ["wwww..vvvv", "wwwwssvvvv", "wlllssllvv", "wwwwssvvvv", "wllwssvllv", "wwwwssvvvv", "ccccmmcccc"],
  [".wwww..vvvv.", "wwwwwssvvvvv", "wlllwssvlllv", "wwwwwssvvvvv", "wlllwssvlllv", "wwwwwssvvvvv", "wllwwssvllvv", "wwwwwssvvvvv", "cccccmmccccc"],
];

const SMALL_ORB = [
  [".hb.", "hhbd", "hbbd", ".mm."],
  [".hhbb.", "hhhbbb", "hhbbbd", "mbbbdm", ".mmmm."],
  [".hhbb.", "hhhbbb", "hhbbbb", "hbbbbd", "mbbbdm", ".mmmm."],
  ["..hhbb..", ".h**hbb.", "hh*hbbbb", "hhhbbbbd", "mhbbbbdm", "mmbbddmm", ".mmmmmm."],
  ["...hhbb...", ".hhhhbbbb.", ".h**hbbbb.", "hh**hbbbbb", "hhhhbbbbbd", "mhhbbbbbdm", "mmbbbbbdmm", ".mmbbddmm.", "..mmmmmm.."],
];

const smallest = (figure) => (figure < 16 ? 0 : figure < 22 ? 1 : figure < 30 ? 2 : figure < 44 ? 3 : 4);

const WEAPONS = {
  sword(kit) {
    const { grid, cx, gy, B, main, accent, rendering } = kit;
    const guard = gy - px(B * 0.05);
    const length = px(B * 0.58, 7);
    const half = Math.max(1, B * 0.034);
    const width = 2 * Math.max(1, Math.round(half));
    blade(kit, { y: guard - length, rows: length, groove: 0.7, half: (row) => {
      const tip = Math.min(1, Math.pow((row + 0.6) / (length * 0.19), 0.85));
      return Math.max(0.6, half * tip);
    } });
    if (rendering.level("gearRelief") && width >= 6) {
      // The ricasso, a plain block above the guard, and on wide blades a second
      // line that runs along both edges.
      const line = main.ramp[RAMP.shadow];
      const block = guard - px(B * 0.06);
      ontoRow(kit, block, width / 2, line);
      if (width >= 10)
        for (let y = block - Math.round(length * 0.72); y < block; y++) for (const x of [cx - width / 2 + 2, cx + width / 2 - 3]) onto(grid, x, y, line);
    }
    if (engraved(rendering) && width >= 6) {
      const from = guard - length * 0.64;
      if (width < 10) meander(kit, cx - 1, from, guard - length * 0.2, 2, accent[RAMP.base]);
      else for (let i = 0; i < Math.floor((length * 0.44) / 8); i++) rune(kit, cx - 1.5, from + i * 8, i, true, accent[RAMP.base]);
    }
    if (width >= 4) ontoRow(kit, guard - 1, width / 2, main.ramp[slotOf(rendering, RAMP.shadow)]);
    rest(kit, guard - 1 - rendering.contact(Math.max(1, B * 0.014)), width / 2);
    handle(kit, guard, gy + px(B * 0.05), B * 0.018);
    // The guard dips toward the blade and ends in small finials.
    const span = Math.max(2, B * 0.085);
    const thick = px(B * 0.022);
    bar(kit, guard, span, thick, accent);
    if (span >= 4) {
      const end = B > 70 ? 2 : 1;
      for (const side of [-1, 1]) {
        const slot = slotOf(rendering, facing(rendering, side * 0.7, -0.3) > 0.3 ? RAMP.light : RAMP.base);
        const x = side < 0 ? cx - Math.round(span) : cx + Math.round(span) - end;
        grid.rect(x, guard - 1, end, thick + (B > 110 ? 2 : 1), accent[Math.min(kit.cap, slot)]);
      }
    }
    if (B > 70) {
      // A center block locks blade, guard and grip together.
      const block = Math.max(2, Math.round(B * 0.026));
      for (let i = -block; i < block; i++)
        for (let row = -1; row <= thick; row++)
          grid.set(cx + i, guard + row, accent[Math.min(kit.cap, knobTone(rendering, ((i + 0.5) / block) * 0.8, ((row + 1.5) / (thick + 2)) * 1.6 - 0.8))]);
      if (rendering.level("gearInlay")) crystal(kit, cx, guard + thick / 2, Math.max(1.5, B * 0.02), Math.max(1.5, B * 0.022), Math.max(1.5, B * 0.022), main.ramp, 0.3);
    }
    const pommel = Math.max(1, B * 0.024);
    knob(kit, cx, gy + px(B * 0.06) + pommel, pommel, accent);
  },
  dagger(kit) {
    const { grid, cx, gy, B, main, accent, rendering } = kit;
    const guard = gy - px(B * 0.045);
    const length = px(B * 0.24, 4);
    const half = Math.max(1, B * 0.034);
    // A curved single edge keeps it from reading as a short sword.
    if (B < 36)
      slab(grid, guard - length, length, (row) => cx - (row ? 1 : 0), () => cx + 1, (nx, row, x, y, i, width) => {
        const lit = width < 2 || (kit.lit < 0 ? i === 0 : i > 0);
        return main.ramp[Math.min(kit.cap, slotOf(rendering, lit ? RAMP.highlight : RAMP.base))];
      });
    else slab(grid, guard - length, length,
      (row) => cx - half + Math.pow(1 - row / length, 1.5) * (half * 2 + B * 0.012),
      (row) => cx + half + Math.pow(1 - row / length, 2) * B * 0.034,
      (nx, row, x, y, i, width) => {
        const near = kit.lit < 0 ? i : width - 1 - i;
        const slot = bladeSlot(kit, near, width, row, length, 0);
        if (slot === null) return skin(kit, main, nx * 0.7, lerp(-0.4, 0.4, row / length), i + 1, row);
        return main.ramp[Math.min(kit.cap, slotOf(rendering, slot))];
      });
    if (B > 70) {
      ontoRow(kit, guard - 1, half + 1, main.ramp[slotOf(rendering, RAMP.shadow)]);
      rest(kit, guard - 1 - rendering.contact(Math.max(1, B * 0.014)), half + 1);
    }
    if (rendering.level("gearRelief") && half > 2)
      // A short groove follows the back of the blade.
      for (let row = Math.round(length * 0.42); row < length - 3; row++)
        onto(grid, Math.round(cx + Math.pow(1 - row / length, 1.75) * half), guard - length + row, main.ramp[seamOf(rendering)]);
    handle(kit, guard, gy + px(B * 0.045), B * 0.018);
    bar(kit, guard, Math.max(2, B * 0.045), px(B * 0.018), accent);
    const ring = Math.max(1, B * 0.026);
    const y = gy + px(B * 0.05) + ring;
    knob(kit, cx, y, ring, accent);
    if (rendering.level("gearInlay")) crystal(kit, cx, y, ring * 0.6, ring * 0.6, ring * 0.6, main.ramp, 0.3);
    else if (ring > 2) ellipse(grid, cx, y, ring * 0.45, ring * 0.45, accent[RAMP.outline]);
  },
  staff(kit) {
    const { grid, cx, gy, B, main, haft, metal, accent, rendering, up, down } = kit;
    const r = Math.max(2.5, B * 0.08);
    const headY = gy - up + r * 1.5;
    const pole = Math.max(0.5, B * 0.017);
    shaft(kit, headY + r * 0.8, gy + down, haft, pole);
    // The hand slides along the shaft in some poses, so the ornament keeps to
    // both ends: runes and a lashing below the head, carved rings at the foot.
    const relief = rendering.level("gearRelief");
    const step = Math.max(3, B * 0.032);
    if (relief)
      for (let i = 0; i < (relief > 1 ? 4 : 2); i++) ontoRow(kit, Math.round(gy + down - B * 0.07 - step * i), pole + 1, haft.ramp[seamOf(rendering)]);
    if (engraved(rendering) && pole * 2 >= 2.5) {
      const wide = Math.round(pole * 2);
      if (wide < 5) meander(kit, cx - wide / 2, headY + r * 2.4, headY + r * 5.4, Math.min(3, wide), accent[RAMP.light]);
      else for (let i = 0; i < 4; i++) rune(kit, cx - 1.5, headY + r * 2.6 + i * 9, i + 1, true, accent[RAMP.light]);
    }
    if (rendering.level("gearFittings")) wrap(kit, headY + r * 1.4, headY + r * 2.2, pole, kit.leather);
    if (r < 4.5) {
      const colors = { ...inks(kit, accent, "hgd"), ...inks(kit, main.ramp, "lms") };
      const rows = SMALL_STAFF[B < 26 ? 0 : B < 36 ? 1 : 2];
      stamp(kit, headY + r * 0.8 - rows.length + 1, rows, colors, ["hgd", "lms"]);
      motes(kit, cx, headY, r * 2.1, accent, [[-1.05, -0.5, 1], [1, 0.62, 1]]);
      return;
    }
    // An open crescent cradles a floating crystal.
    const arm = Math.max(0.9, B * 0.021);
    for (const side of [-1, 1])
      stroke(grid, [[cx, headY + r * 1.15], [cx + side * r * 1.75, headY + r * 0.95], [cx + side * r * 1.35, headY - r * 1.05], [cx + side * r * 0.42, headY - r * 1.35]],
        (t) => arm * lerp(1.25, 0.6, t), (nx, ny, t, x, y) => tube(kit, main, nx, ny, x - cx + 32, y, arm));
    const c = Math.max(1.4, r * 0.56);
    crystal(kit, cx, headY - c * 0.1, c, c * 1.4, c * 1.35, accent, 0.12);
    if (kit.cap > RAMP.base && !rendering.flat && !rendering.lightNone) {
      const glint = kit.lit < 0 ? -Math.ceil(c * 0.4) : Math.floor(c * 0.4) - 1;
      grid.rect(cx + glint, Math.round(headY - c * 0.55), px(c * 0.2), px(c * 0.5, 2), accent[RAMP.specular]);
    }
    band(kit, headY + r * 1.15, Math.max(1, B * 0.028), px(B * 0.028), accent);
    band(kit, gy + down - px(B * 0.03), Math.max(1, B * 0.022), px(B * 0.03), metal.ramp);
    motes(kit, cx, headY, r * 1.75, accent, [[-1.05, -0.62, 2], [1, 0.72, 2], [1.12, -0.86, 1], [-1.2, 0.5, 1]]);
  },
  wand(kit) {
    const { grid, cx, gy, B, main, haft, made, accent, rendering } = kit;
    const r = Math.max(2.6, B * 0.086);
    const headY = gy - px(B * 0.25, 5);
    shaft(kit, headY + r * 0.6, gy + px(B * 0.07, 2), made ? haft : main, Math.max(0.5, B * 0.014));
    const star = made ? main : { ramp: accent, kind: "accent" };
    if (r < 4) {
      const rows = SMALL_STAR[B < 26 ? 0 : 1];
      stamp(kit, headY - rows.length / 2, rows, inks(kit, star.ramp, "hlb", RAMP.highlight), ["hlb"]);
      if (B > 26) band(kit, gy + px(B * 0.07, 2), 1.5, 1, accent);
      return;
    }
    // The rays are broad, because a pose may turn the wand to any angle. Only a
    // star with rays wide enough for two planes gets a ridge along each of them.
    const facets = r > 12;
    // Large wands carry a pair of short wings under the star, two feathers each.
    const knot = headY + r * 1.3;
    if (B > 100 && rendering.level("gearForm") > 1)
      for (const side of [-1, 1]) {
        const wing = [[0, 0.3], [0.5, -0.1], [1.3, -0.42], [1.16, 0.06], [0.86, 0.2], [0.96, 0.52], [0.5, 0.6], [0, 0.66]].map(([u, v]) => [cx + side * u * r, knot + v * r]);
        polygon(grid, wing, (nx, ny, x, y) => {
          const u = Math.abs(x + 0.5 - cx) / r;
          const v = (y + 0.5 - knot) / r - 0.44 + u * 0.28;
          if (facets && u > 0.36 && Math.abs(v) < 0.5 / r) return accent[seamOf(rendering)];
          const rim = v + u * 0.1 < -0.14 || (facets && v > 0 && v < 0.14);
          return accent[Math.min(kit.cap, planeSlot(rendering, facing(rendering, side * 0.4, rim ? -0.7 : 0.7), 0.3, -0.3))];
        });
      }
    knob(kit, cx, knot, Math.max(1.4, B * 0.024), accent);
    const points = Array.from({ length: 10 }, (_, i) => {
      const angle = -Math.PI / 2 + (i * Math.PI) / 5;
      const radius = i % 2 ? r * 0.6 : r * 1.18;
      return [cx + Math.cos(angle) * radius, headY + Math.sin(angle) * radius];
    });
    polygon(grid, points, (nx, ny, x, y) => {
      let dx = (x + 0.5 - cx) / r;
      let dy = (y + 0.5 - headY) / r;
      if (facets) {
        const turn = Math.atan2(dx, -dy);
        const axis = Math.round(turn / 1.2566) * 1.2566;
        const half = turn > axis ? 1 : -1;
        [dx, dy] = [Math.cos(axis) * half * 0.9, Math.sin(axis) * half * 0.9];
      }
      if (made && !METALS.has(star.kind)) return skin(kit, star, dx, dy, x - cx + 60, y - Math.round(headY) + 60);
      const amount = facing(rendering, dx, dy);
      return star.ramp[Math.min(kit.cap, facets && amount > 0.6 ? slotOf(rendering, RAMP.highlight) : planeSlot(rendering, amount, 0.26, -0.3))];
    });
    if (made || rendering.level("gearInlay")) crystal(kit, cx, headY, r * 0.36, r * 0.36, r * 0.36, made ? accent : main.ramp, 0.3);
    else if (!facets && kit.cap > RAMP.base && !rendering.flat && !rendering.lightNone)
      ellipse(grid, cx + rendering.lx * r * 0.22, headY + rendering.ly * r * 0.22, r * 0.3, r * 0.3, () => star.ramp[Math.min(kit.cap, RAMP.highlight)]);
    if (rendering.level("gearFittings")) band(kit, gy - B * 0.055, Math.max(1, B * 0.02), px(B * 0.016), accent);
    band(kit, gy + px(B * 0.07, 2), Math.max(1, B * 0.02), px(B * 0.018), accent);
  },
  spear(kit) {
    const { grid, cx, gy, B, metal, accent, wood, rendering, up, down } = kit;
    const length = px(B * 0.22, 5);
    const top = gy - up;
    const half = Math.max(1.4, B * 0.044);
    const pole = Math.max(0.5, B * 0.016);
    shaft(kit, top + length, gy + down, wood, pole);
    // The widest part spans a few rows, or it would end in a spike on each side.
    blade(kit, { y: top, rows: length, half: (row) => {
      const t = (row + 0.5) / length;
      return Math.max(0.6, half * Math.min(1, 1.16 * (t < 0.68 ? Math.pow(t / 0.68, 0.8) : lerp(1, 0.32, (t - 0.68) / 0.32))));
    } });
    // A tassel under the head separates it from a plain pole.
    const tassel = px(B * 0.1, 3);
    const strand = Math.max(2, Math.round(B * 0.026));
    sweep(grid, { cx, y: top + length + px(B * 0.022), rows: tassel, half: (row) => Math.max(1, B * (0.022 + 0.03 * (row / tassel))) },
      (nx, row, x) => {
        const from = x - cx + strand * 8 + (strand >> 1);
        if (row === tassel - 1 && Math.floor(from / strand) % 2 && B > 50) return -1;
        return accent[B > 50 && from % strand === 0 && row > tassel * 0.25 ? RAMP.shadow : tone(rendering, nx)];
      });
    band(kit, top + length, Math.max(1, B * 0.026), px(B * 0.022), metal.ramp);
    if (rendering.level("gearRelief") && half > 2.6) {
      // A raised rib with barbs cut below the widest part of the head.
      const line = kit.main.ramp[seamOf(rendering)];
      for (let row = Math.round(length * 0.34); row < length; row++) onto(grid, kit.lit < 0 ? cx : cx - 1, top + row, line);
      for (const side of [-1, 1]) for (let i = 1; i < half; i++) onto(grid, side < 0 ? cx - 1 - i : cx + i, top + Math.round(length * 0.68 - i * 0.7), line);
    }
    if (rendering.level("gearInlay")) {
      const high = Math.max(1.5, B * 0.024);
      crystal(kit, cx, top + length + px(B * 0.022) + tassel * 0.3, Math.max(1.5, B * 0.02), high, high, metal.ramp, 0.3);
    }
    if (rendering.level("gearFittings")) wrap(kit, top + length + tassel + B * 0.04, top + length + tassel + B * 0.1, pole, kit.leather);
    band(kit, gy + down - px(B * 0.03), Math.max(1, B * 0.02), px(B * 0.03), metal.ramp);
  },
  axe(kit) {
    const { grid, cx, gy, B, main, wood, accent, rendering, out, up } = kit;
    const headY = gy - up + B * 0.17;
    const pole = Math.max(1, B * 0.019);
    shaft(kit, gy - up, gy + px(B * 0.3), wood, pole);
    const reach = Math.max(4.5, B * 0.19);
    const tall = Math.max(4, B * 0.17);
    const edge = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      edge.push([cx + out * reach * (0.74 + 0.26 * Math.sin(t * Math.PI)), headY + lerp(-tall, tall, t)]);
    }
    const bevel = Math.max(1.4, reach * 0.24);
    const { ramp, kind } = main;
    polygon(grid, [[cx, headY - B * 0.05], [cx + out * reach * 0.4, headY - B * 0.06], ...edge, [cx + out * reach * 0.4, headY + B * 0.05], [cx, headY + B * 0.045]],
      (nx, ny, x, y) => {
        const v = (y + 0.5 - headY) / tall;
        // Distance from the cutting edge, which bulges in the middle.
        const depth = reach * (0.74 + 0.26 * Math.cos((v * Math.PI) / 2)) - (x + 0.5 - cx) * out;
        if (chipped(kit, kind, Math.round((v * 0.4 + 0.5) * 60), 60, 1) && depth < 1.2) return -1;
        if (rendering.level("gearForm") > 1 && B > 50 && depth >= bevel && depth < bevel + 1) return ramp[RAMP.shadow];
        const sharp = depth < bevel;
        if (!METALS.has(kind)) return skin(kit, main, sharp ? out * 0.45 : -out * 0.2, v * 0.7, (x - cx) * out + 40, y - Math.floor(headY) + 40, sharp ? 0.24 : 0);
        const amount = sharp ? facing(rendering, out * 0.35, v * 0.9) + 0.42 : facing(rendering, -out * 0.3, v * 0.85);
        if (!sharp) return ramp[Math.min(kit.cap, planeSlot(rendering, amount, 0.46, -0.3))];
        const bright = kind === "iron" ? RAMP.light : RAMP.specular;
        return ramp[Math.min(kit.cap, amount > 0.44 ? slotOf(rendering, bright) : planeSlot(rendering, amount, 0.02, -0.24))];
      });
    // Back spike and binding.
    polygon(grid, [[cx, headY - B * 0.035], [cx - out * reach * 0.62, headY], [cx, headY + B * 0.035]],
      (nx, ny) => ramp[slotOf(rendering, facing(rendering, -out * 0.4, ny) > 0.1 ? RAMP.base : RAMP.shadow)]);
    if (rendering.level("gearRelief")) {
      // An engraved line follows the edge across the cheek of the head.
      const inset = bevel + Math.max(2.4, reach * 0.2);
      for (let y = Math.round(headY - tall * 0.52); y <= Math.round(headY + tall * 0.52); y++) {
        const v = (y + 0.5 - headY) / tall;
        onto(grid, Math.floor(cx + out * (reach * (0.74 + 0.26 * Math.cos((v * Math.PI) / 2)) - inset)), y, ramp[RAMP.shadow]);
      }
    }
    if (engraved(rendering)) rune(kit, cx + out * reach * 0.34 - 1.5, headY - 2.5, 5, true, accent[RAMP.base]);
    const collar = Math.max(1, B * 0.028);
    band(kit, headY - B * 0.05, collar, px(B * 0.1), accent);
    if (rendering.level("gearFittings")) {
      for (const at of [-0.05, 0.05]) ontoRow(kit, Math.round(headY + B * at) - (at > 0 ? 2 : -1), collar, accent[seamOf(rendering)]);
      wrap(kit, gy - B * 0.07, gy + B * 0.07, pole, kit.leather);
    }
    if (rendering.level("gearInlay")) crystal(kit, cx, headY, Math.max(1.5, B * 0.022), Math.max(1.5, B * 0.026), Math.max(1.5, B * 0.026), ramp, 0.3);
    rest(kit, Math.round(headY - B * 0.05) + px(B * 0.1), pole + 1);
    band(kit, gy + px(B * 0.3) - 1, Math.max(1, B * 0.028), px(B * 0.03), accent);
  },
  bow(kit) {
    const { grid, cx, gy, B, haft, metal, accent, leather, rendering, out, up } = kit;
    const reach = up;
    const curve = B * 0.17;
    const limb = Math.max(1, B * 0.022);
    const fittings = rendering.level("gearFittings");
    const relief = rendering.level("gearRelief");
    const inlaid = engraved(rendering);
    const turn = Math.max(2, Math.round(B * 0.024));
    for (const side of [-1, 1]) {
      const bent = [[0, 0], [0.35, 0.42], [-1.15, 0.72], [-0.62, 1]].map(([u, v]) => [cx + out * curve * u, gy + side * reach * v]);
      stroke(grid, bent, (t) => limb * lerp(1.35, 0.7, t),
        (nx, ny, t, x, y, across) => {
          if (t > 0.9) return metal.ramp[Math.min(kit.cap, tone(rendering, nx, ny))];
          if (fittings && Math.abs(y + 0.5 - gy) < B * 0.07)
            return leather[(y - Math.round(gy - B * 0.07)) % turn === turn - 1 ? seamOf(rendering) : slotOf(rendering, tone(rendering, nx))];
          // Collars close the grip and bindings hold the limb where it bends.
          // A second layer of wood shows as a line along its back.
          const collar = Math.abs(Math.abs(y + 0.5 - gy) - B * 0.085) < Math.max(0.8, B * 0.014);
          if (collar || (fittings && (Math.abs(t - 0.5) < 0.03 || Math.abs(t - 0.79) < 0.028)))
            return accent[slotOf(rendering, facing(rendering, nx, ny) < -0.3 ? RAMP.shadow : RAMP.base)];
          if (inlaid && limb > 2.4 && Math.abs(across) < 0.42 && t > 0.3 && t < 0.46) return accent[RAMP.base];
          if (relief && limb > 1.6 && t > 0.2 && t < 0.8 && Math.abs(across) < 0.34) return haft.ramp[RAMP.shadow];
          return tube(kit, haft, nx, ny, x - cx + 60, y, limb);
        });
    }
    if (!fittings) ellipse(grid, cx, gy, Math.max(1, limb * 1.5), B * 0.06, (nx, ny) => metal.ramp[knobTone(rendering, nx, ny, kit.cap)]);
    // The string goes on after the outline, so it stays one pixel wide.
    kit.after = (target) => {
      const sx = Math.round(cx - out * curve * 0.62);
      for (let y = Math.round(gy - reach); y < Math.round(gy + reach); y++)
        if (target.get(sx, y) < 0) target.set(sx, y, metal.ramp[RAMP.shadow]);
    };
  },
  shield(kit) {
    const { grid, cx, gy, B, metal, main, made, accent, wood, leather, values, rendering, palette } = kit;
    const tiny = rendering.figure < 16 ? 2 : rendering.figure < 24 ? 1 : 0;
    const half = Math.max(tiny ? 3 : 4, B * (values.view === "side" ? 0.12 : 0.185));
    const top = gy - px(B * 0.2, 4 - tiny);
    const rows = px(B * 0.47, 9 - tiny);
    const rim = px(B * 0.026);
    // Half-width of the outline, or of the same outline drawn further inside.
    const profile = (row, inset = 0) => {
      const t = (row - inset + 0.5) / Math.max(1, rows - inset * 2.2);
      if (t < 0 || t > 1) return 0;
      const wide = half - inset;
      return t < 0.42 ? wide : wide * Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.42) / 0.58, 1.7)));
    };
    const within = (x, row, inset) => Math.abs(x + 0.5 - cx) < Math.round(profile(row, inset));
    const back = values.view === "back";
    // Without a material of its own the face is painted and only the rim is
    // metal. A chosen material covers the face, and the device takes the accent.
    const face = made ? main : back ? wood : { ramp: accent, kind: "accent" };
    // A strict palette can give the accent the colour of the face.
    const device = made && accent[RAMP.base] !== main.ramp[RAMP.base] ? accent : metal.ramp;
    const border = made ? main.ramp : metal.ramp;
    const field = rim + (B > 60 ? 1 : 0);
    const bossY = Math.round(rows * 0.36);
    const arm = Math.max(1, Math.round(B * 0.021));
    const bar = Math.max(1, arm * 2 - 1);
    const plank = Math.max(4, Math.round(B * 0.075));
    const onCross = (x, row) => !back && half > 4.5 && ((x >= cx - arm && x < cx + arm) || (row > bossY - arm && row <= bossY - arm + bar));
    // Raised pieces drop a shadow on the face, away from the light.
    const cast = rendering.lightNone || B < 50 ? 0 : rendering.contact(Math.max(1, B * 0.011));
    const dx = Math.round(Math.sign(rendering.lx) * cast);
    const dy = Math.round(Math.sign(rendering.ly) * cast);
    sweep(grid, { cx, y: top, rows, half: (row) => Math.max(0.6, profile(row)) }, (nx, row, x, y, i, width) => {
      const outer = i === 0 || i === width - 1;
      if (made && outer && row > 3 && row < rows * 0.5 && chipped(kit, made, row + 20, 100, Math.sign(nx))) return -1;
      if (made && row === 0 && i > 3 && i < width - 4 && chipped(kit, made, i + 20, 100, 1)) return -1;
      const v = (row / rows) * 1.3 - 0.65;
      if (!within(x, row, rim)) {
        // The raised rim turns outward, so each side answers to the light alone.
        const upper = row < rim;
        const amount = facing(rendering, upper ? nx * 0.3 : nx, upper ? -1 : row / rows - 0.35);
        return border[Math.min(kit.cap, slotOf(rendering, amount > 0.68 ? RAMP.highlight : amount > 0.26 ? RAMP.light : amount < -0.3 ? RAMP.shadow : RAMP.base))];
      }
      if (!within(x, row, field)) return face.ramp[seamOf(rendering)];
      if (onCross(x, row)) {
        const upright = x >= cx - arm && x < cx + arm;
        const k = upright ? (kit.lit < 0 ? x - cx + arm : cx + arm - 1 - x) : row - bossY + arm - 1;
        const last = upright ? arm * 2 - 1 : bar - 1;
        return device[Math.min(kit.cap, slotOf(rendering, last < 2 ? RAMP.base : k === 0 ? RAMP.light : k === last ? RAMP.shadow : RAMP.base))];
      }
      const shaded = cast && (!within(x + dx, row + dy, field) || onCross(x + dx, row + dy));
      let color;
      if (face.kind === "wood" && B > 34 && Math.abs(x - cx + (plank >> 1) + plank * 16) % plank === 0) color = face.ramp[RAMP.shadow];
      else if (back) color = face.ramp[slotOf(rendering, tone(rendering, nx * 0.8, v * 0.8) - (made ? 1 : 0))];
      else if (made) color = skin(kit, main, nx * 0.8, v, x - cx + 60, row + 8);
      else color = accent[Math.min(kit.cap, tone(rendering, nx * 0.9, v * 0.9, x, y))];
      return shaded ? palette.step(color, -1) : color;
    });
    const stud = (x, y, ramp) => {
      grid.rect(x, y, 2, 1, ramp[Math.min(kit.cap, slotOf(rendering, RAMP.highlight))]);
      grid.rect(x, y + 1, 2, 1, ramp[slotOf(rendering, RAMP.shadow)]);
    };
    const fittings = rendering.level("gearFittings");
    if (back) {
      for (const [y, share] of [[gy - px(B * 0.08), 0.6], [gy + px(B * 0.05), 0.54]]) {
        const from = Math.round(cx - half * share);
        const to = Math.round(cx + half * share);
        const tall = px(B * 0.032);
        for (let x = from; x < to; x++) for (let row = 0; row < tall; row++) grid.set(x, y + row, leather[slotOf(rendering, row ? RAMP.base : RAMP.light)]);
        occlude(grid, palette, from, y + tall, to - from, cast);
        if (fittings) for (const x of [from, to - 2]) grid.rect(x, y, 2, tall, metal.ramp[RAMP.base]);
      }
      return;
    }
    const relief = rendering.level("gearRelief");
    if (relief)
      // A second line follows the rim across the face.
      for (let row = 0; row < rows; row++)
        for (let x = Math.floor(cx - half); x < cx + half; x++)
          if (within(x, row, field + 2) && !within(x, row, field + 3) && !onCross(x, row)) onto(grid, x, top + row, face.ramp[RAMP.shadow]);
    if (fittings && bar > 2) {
      // Studs hold the ends of the cross; a broad rim gets its own.
      const end = Math.round(half) - field - 3;
      for (const side of [-1, 1]) stud(cx + side * end - 1, top + bossY - arm + Math.max(1, bar >> 1), device);
      stud(cx - 1, top + field + 1, device);
      if (rim > 2)
        for (const row of [Math.round(rows * 0.08), Math.round(rows * 0.44)])
          for (const side of [-1, 1]) stud(side < 0 ? Math.round(cx - profile(row, 1)) : Math.round(cx + profile(row, 1)) - 2, top + row, border);
    }
    if (engraved(rendering))
      for (const side of [-1, 1])
        for (const part of [0, 1]) {
          const large = half > 13;
          const x = cx + side * (arm + (half - field - arm) * (part ? 0.4 : 0.5)) - (large ? 1.5 : 1);
          rune(kit, x, top + (part ? bossY + arm + 3 : bossY - arm - (large ? 7 : 5)), side + part * 2 + 1, large, device[RAMP.base]);
        }
    const boss = Math.max(1.5, B * 0.05);
    ellipse(grid, cx, top + bossY + 0.5, boss, boss, (nx, ny) => device[knobTone(rendering, nx, ny, kit.cap)]);
    if (boss > 5 && fittings) {
      // A raised centre with a groove around it.
      const inner = boss * 0.6;
      ellipse(grid, cx, top + bossY + 0.5, inner, inner, (nx, ny) =>
        device[Math.hypot(nx, ny) > 1 - 1.2 / inner ? slotOf(rendering, RAMP.shadow) : knobTone(rendering, nx, ny, kit.cap)]);
    }
    if (rendering.level("gearInlay")) crystal(kit, cx, top + bossY + 0.5, boss * 0.5, boss * 0.5, boss * 0.5, made ? main.ramp : accent, 0.3);
  },
  tome(kit) {
    const { grid, cx, gy, B, metal, accent, paper, rendering } = kit;
    if (rendering.figure < 60) {
      const rows = SMALL_TOME[smallest(rendering.figure)];
      const ink = paper[paper[RAMP.shadow] === paper[RAMP.light] ? RAMP.deep : RAMP.shadow];
      stamp(kit, gy - rows.length, rows, { ...inks(kit, paper, "wv", RAMP.highlight), s: ink, l: ink, c: accent[RAMP.base], m: metal.ramp[RAMP.base] }, ["wv"]);
      return;
    }
    const half = Math.max(4, B * 0.15);
    const tall = px(B * 0.19, 5);
    const bottom = gy - px(B * 0.03);
    const lift = Math.max(1, B * 0.028);
    const wide = Math.round(half);
    const cover = px(B * 0.02);
    // An open book: the covers show as a border, the pages curl from the spine.
    const page = (x) => {
      const u = Math.abs(x + 0.5 - cx) / half;
      return { u, y: bottom - tall + Math.round(lift * (Math.pow(u, 2) * 1.6 - Math.sin(Math.min(1, u * 1.4) * Math.PI) * 0.8)) };
    };
    const line = px(B * 0.042, 2);
    const relief = rendering.level("gearRelief");
    const motif = engraved(rendering);
    // A strict palette may have no grey for the writing and the gutter.
    const ink = paper[RAMP.shadow] === paper[RAMP.light] ? RAMP.deep : RAMP.shadow;
    const level = page(cx + half * 0.5).y;
    for (let x = cx - wide; x < cx + wide; x++) {
      const { u, y } = page(x);
      const side = x < cx ? -1 : 1;
      for (let row = -cover; row < tall + cover; row++)
        grid.set(x, y + row, accent[slotOf(rendering, row >= tall ? RAMP.shadow : row < 0 && kit.cap > RAMP.base && rendering.ly < 0 ? RAMP.light : RAMP.base)]);
      const column = Math.abs(x - cx + (x < cx ? 1 : 0));
      if (column >= wide - cover) continue;
      for (let row = 0; row < tall; row++) {
        // Each page turns toward its own side, then falls into the gutter.
        const lit = facing(rendering, side * 0.55, -0.4);
        let slot = slotOf(rendering, lit > 0.3 ? RAMP.highlight : lit > -0.1 ? RAMP.light : RAMP.base);
        if (column < px(half * 0.12)) slot = column || half < 9 ? ink : RAMP.deep;
        // Lines of writing run straight across the curl of the page and keep a
        // margin; the last one of a page ends early.
        const written = y + row - level;
        const last = written + line >= tall - 1;
        if (written >= line && written < tall - 1 && written % line === 0 && u > 0.26 && u < (last ? 0.56 : 0.82)) slot = ink;
        if (relief && row === tall - 1) slot = ink;
        grid.set(x, y + row, paper[slot]);
      }
    }
    if (motif && half > 9) {
      // A drawn sigil and a painted initial take the place of some lines.
      const x = Math.round(cx - half * 0.56);
      const y = page(x).y + Math.round(tall * 0.46);
      const r = Math.max(2.4, half * 0.27);
      ellipse(grid, x, y, r + 1, r + 1, paper[slotOf(rendering, RAMP.light)]);
      ellipse(grid, x, y, r, r, (nx, ny) =>
        (Math.hypot(nx, ny) > 1 - 1.5 / r || Math.abs(nx) + Math.abs(ny) < 0.5 ? accent[RAMP.shadow] : paper[slotOf(rendering, RAMP.light)]));
    }
    if (rendering.level("gearHighlights") && half > 7) {
      const x = Math.round(cx + half * 0.24);
      grid.rect(x, page(x).y + line - 1, 2, Math.max(2, line - 1), accent[RAMP.shadow]);
    }
    if (rendering.level("gearFittings")) {
      // A ribbon marks the page and hangs out below the covers.
      const x = Math.round(cx - half * 0.3);
      grid.rect(x, page(x).y + tall, B > 110 ? 3 : 2, cover + px(B * 0.05), accent[slotOf(rendering, RAMP.shadow)]);
    }
    const corner = px(B * 0.03, 2);
    for (const x of [cx - wide, cx + wide - corner])
      for (const end of [0, 1]) {
        const { y } = page(x);
        grid.rect(x, end ? y + tall - corner + cover : y - cover, corner, corner, metal.ramp[Math.min(kit.cap, slotOf(rendering, end ? RAMP.base : RAMP.light))]);
      }
    band(kit, bottom - 1, Math.max(1, B * 0.02), px(B * 0.03) + 1, metal.ramp);
  },
  orb(kit) {
    const { grid, cx, gy, B, metal, made, main, accent, rendering } = kit;
    if (rendering.figure < 60) {
      const rows = SMALL_ORB[smallest(rendering.figure)];
      const shell = made ? main.ramp : accent;
      stamp(kit, gy + 1 - rows.length, rows, { ...inks(kit, shell, "hbd"), ...inks(kit, shell, "*", RAMP.specular), m: metal.ramp[RAMP.base] }, ["hbd"]);
      motes(kit, cx, gy - rows.length / 2, rows.length / 2, accent, [[-0.45, -1.7, 1], [1.7, -0.6, 1]]);
      return;
    }
    const r = Math.max(3, B * 0.105);
    const cy = gy - r - px(B * 0.075);
    const motif = engraved(rendering) && r > 10;
    ellipse(grid, cx, cy, r, r, (nx, ny, x, y) => {
      if (made) return skin(kit, main, nx * 1.05, ny * 1.05, x - cx + 40, y - Math.floor(cy) + 40);
      // A four-point star floats inside the shell.
      const star = Math.pow(Math.abs(x + 0.5 - cx) / (r * 0.62), 0.6) + Math.pow(Math.abs(y + 0.5 - Math.round(cy + r * 0.12)) / (r * 0.62), 0.6);
      if (motif && star < 1) return accent[Math.min(kit.cap, slotOf(rendering, star < 0.62 ? RAMP.specular : RAMP.highlight))];
      if (rendering.lightNone || rendering.flat) return accent[slotOf(rendering, tone(rendering, nx, ny))];
      const glint = Math.hypot(nx - rendering.lx * 0.42, ny - rendering.ly * 0.6);
      if (glint < 0.28) return accent[Math.min(kit.cap, RAMP.specular)];
      // Light also collects on the far rim, which is what makes it glass.
      if (Math.hypot(nx, ny) > 0.72 && nx * rendering.lx + ny * rendering.ly < -0.35) return accent[Math.min(kit.cap, RAMP.light)];
      return accent[Math.min(kit.cap, tone(rendering, nx * 1.1, ny * 1.1, x, y))];
    });
    // A clawed metal cradle and two orbiting shards.
    const claw = Math.max(0.8, B * 0.018);
    for (const side of [-1, 1])
      stroke(grid, [[cx, cy + r * 1.3], [cx + side * r * 1.1, cy + r * 1.25], [cx + side * r * 1.18, cy + r * 0.2]],
        (t) => claw * (1.25 - t * 0.6), (nx, ny, t, x, y) => tube(kit, metal, nx, ny, x, y, claw), 24);
    band(kit, cy + r * 1.15, Math.max(1, B * 0.03), px(B * 0.045), metal.ramp);
    if (rendering.level("gearRelief")) ontoRow(kit, Math.round(cy + r * 1.15) + px(B * 0.045) - 1, B * 0.03, metal.ramp[seamOf(rendering)]);
    if (rendering.level("gearInlay")) {
      const high = Math.max(1.5, B * 0.022);
      crystal(kit, cx, cy + r * 1.15 + B * 0.015, Math.max(1.5, B * 0.02), high, high, accent, 0.3);
    }
    const shard = Math.max(1, B * 0.024);
    for (const [dx, dy] of [[-1.5, -0.8], [1.15, -1.3]]) crystal(kit, cx + dx * r, cy + dy * r, shard, shard * 1.7, shard * 1.7, accent, 0.2);
    motes(kit, cx, cy, r, accent, [[-0.45, -1.62, 2], [1.75, -0.35, 1], [-1.85, 0.25, 2], [0.4, -1.95, 1]]);
  },
};

export function drawWeapon(layout, values, palette, style) {
  const draw = WEAPONS[values.weapon];
  if (!draw) return null;
  const B = gearScale(layout);
  const { hand, upper, fore } = solveStance(values, layout);
  const sign = hand === "left" ? -1 : 1;
  const out = values.view === "side" ? layout.facing : sign;
  // Pole weapons are cut so that the butt stands on the ground at rest.
  const pole = ["staff", "spear"].includes(values.weapon);
  const handY = handAt(layout, hand, upper, fore).y;
  const room = layout.groundY - handY - 1;
  const tall = pole ? Math.min(B * REACH_UP[values.weapon], handY - 2) : B * REACH_UP[values.weapon];
  const scale = Math.min(1, LIMIT / Math.max(1, room + tall));
  const up = Math.max(6, Math.round(tall * (pole ? scale : 1)));
  const down = Math.max(3, Math.round(pole ? room * scale : B * 0.34));
  const cx = Math.ceil(B * 0.3) + 8;
  const gy = Math.ceil(Math.max(up, B * 0.68)) + 6;
  const grid = new Grid(cx * 2, gy + Math.ceil(Math.max(down, B * 0.42)) + 6, -1);
  const rendering = characterRendering(values, layout);
  // The chosen material covers the main body of the item. On auto that is
  // polished metal, with wood for shafts and bows.
  const made = values.weaponMaterial && values.weaponMaterial !== "auto" && values.weapon !== "tome" ? values.weaponMaterial : null;
  const metal = { ramp: metalRamp(palette, values), kind: "metal" };
  const wood = { ramp: threaded(palette.fixedRamp("wood")), kind: "wood" };
  const own = made ? { ramp: threaded(palette.tones(materialColor(values.weaponColor, made))), kind: made } : null;
  const kit = {
    grid, cx, gy, B, up, down, out, values, palette, rendering, made, metal, wood,
    main: own || metal,
    haft: own || wood,
    accent: threaded(palette.tones(values.accentColor)),
    leather: threaded(palette.fixedRamp("leather")),
    paper: threaded(palette.fixedRamp("paper")),
    lit: litSide(rendering),
    // The brightest slot in use. Two light pixels are all that a tiny blade has
    // to look like metal, so there the light is form and not a highlight.
    cap: [rendering.figure < 34 ? RAMP.light : RAMP.base, RAMP.highlight, RAMP.specular][rendering.level("gearHighlights")],
    after: null,
  };
  draw(kit);
  // The grip belongs in the middle of the palm, half a hand below the wrist.
  const arm = layout.arm[hand];
  const world = { x: arm.x, y: arm.wristY + Math.round(layout.arm.handSize * 0.5) };
  const part = finish(grid, palette, values, style, cx, gy, world, { after: kit.after, rendering, thin: true });
  if (!part) return null;
  const carried = PALM_UP.has(values.weapon) || values.weapon === "shield";
  const far = values.view === "side" && !arm.near;
  return { ...part, hand, z: values.view === "back" ? 18 : far ? 9 : carried ? 35 : 23 };
}
