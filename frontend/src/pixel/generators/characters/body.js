// Part frames and skin rendering. Frames are larger than the skin so garments
// can extend past the body; the rig builder trims them after drawing.
import { Grid } from "../core/pixels.js";
import { RAMP } from "../../character-engine/palette.js";
import { tone } from "../../character-engine/shading.js";
import { armHalf, legHalf, torsoHalf } from "./proportions.js";
import { bump, clamp, lerp, onto, smooth, sweep } from "./draw.js";

export const SIDE_SIGN = { left: -1, right: 1 };

export function torsoFrame(layout) {
  const widest = Math.max(layout.shoulderW, layout.chestW, layout.waistW, layout.hipW);
  const cx = Math.ceil(widest * 0.5 + layout.bodyH * 0.13) + 5;
  const top = Math.ceil(layout.neckH + layout.headH * 0.3) + 5;
  const crotch = Math.max(1, Math.round(layout.leg.thickness * 0.5));
  return { width: cx * 2, height: top + layout.torsoH + crotch + 6, cx, top, crotch, pivotX: cx, pivotY: top };
}

export function neckFrame(layout) {
  const cx = Math.ceil(layout.neckW * 0.85) + 4;
  // Runs up behind the chin and down into the collar so no pose opens a gap.
  const tuck = Math.max(1, Math.round(layout.headH * 0.16));
  const drop = Math.max(1, Math.round(layout.slopeRows + layout.neckW * 0.2));
  return { width: cx * 2, height: tuck + layout.neckH + drop + 4, cx, top: tuck + 1, tuck, drop, pivotX: cx, pivotY: tuck + 1 };
}

// Below this figure height arms and trunk share a handful of columns. The arms
// are then drawn beside the trunk instead of on top of it.
const CROWDED = 30;

// How far the artwork of an arm moves outward inside its frame. The joint stays
// where it is; only the pixels around it move.
export function armOutset(layout, side) {
  if (layout.view === "side" || layout.targetH >= CROWDED) return 0;
  const arm = layout.arm[side];
  const trunk = Math.round(torsoHalf(layout, 0.4) + 0.2);
  const inner = Math.abs(arm.x - layout.centerX) - Math.max(1, Math.round(arm.thickness)) / 2;
  return clamp(Math.ceil(trunk - inner), 0, 2);
}

// How far artwork on an arm may reach outward from the joint line, `along` rows
// below the shoulder. One column stays free at the edge of the canvas and one
// is needed for the outline. Arms hang slightly outward, the forearm less than
// the upper arm, so the room shrinks on the way down.
export function armRoom(layout, side, along = 0) {
  const arm = layout.arm[side];
  const edge = (side === "left" ? arm.x : layout.canvasW - arm.x) - 2;
  const lean = layout.view === "side" ? 0 : Math.max(0, Math.min(along, arm.upperLen)) * 0.23 + Math.max(0, along - arm.upperLen) * 0.14;
  return Math.max(1, edge - lean);
}

export function armFrame(layout, side, segment) {
  const arm = layout.arm[side];
  const total = arm.upperLen + arm.foreLen;
  const start = segment === "upper" ? 0 : arm.upperLen;
  const length = segment === "upper" ? arm.upperLen : arm.foreLen;
  const reach = Math.ceil(arm.thickness * 1.7 + layout.bodyH * 0.05) + 6;
  const top = Math.ceil(arm.thickness * 1.2) + 4;
  return {
    side, segment, sign: SIDE_SIGN[side], total, start, length, top,
    cx: reach + SIDE_SIGN[side] * armOutset(layout, side),
    width: reach * 2, height: top + length + Math.ceil(arm.thickness * 1.4) + 5,
    pivotX: reach, pivotY: top, half: (s) => armHalf(layout, side, s),
  };
}

export function legFrame(layout, side, segment) {
  const leg = layout.leg[side];
  const total = leg.thighLen + leg.shinLen;
  const start = segment === "thigh" ? 0 : leg.thighLen;
  const length = segment === "thigh" ? leg.thighLen : leg.shinLen;
  const reach = Math.ceil(Math.max(leg.thickness * 1.3, layout.hipW * 0.5 - Math.abs(leg.x - layout.centerX) + 2)) + 5;
  const top = Math.ceil(leg.thickness) + 4;
  return {
    side, segment, sign: SIDE_SIGN[side], total, start, length, cx: reach, top,
    width: reach * 2, height: top + length + Math.ceil(leg.thickness) + 5,
    pivotX: reach, pivotY: top, half: (s) => legHalf(layout, side, s),
  };
}

export function handFrame(layout, side = null) {
  const size = layout.arm.handSize;
  const pivotX = Math.ceil(size) + 6;
  const outset = side ? armOutset(layout, side) * SIDE_SIGN[side] : 0;
  return { width: pivotX * 2, height: Math.ceil(size * 1.6) + 8, cx: pivotX + outset, top: 4, pivotX, pivotY: 4, size };
}

export function footFrame(layout) {
  const cx = Math.ceil(layout.leg.footLen * 1.2) + 5;
  const top = Math.ceil(layout.leg.footH) + 5;
  return { width: cx * 2, height: top + layout.leg.footH + 5, cx, top, pivotX: cx, pivotY: top };
}

export const createPartGrid = (frame) => new Grid(frame.width, frame.height, -1);

// ---------------------------------------------------------------------------
// Limb contours
// ---------------------------------------------------------------------------

// Rounding a slowly changing width row by row spaces its steps at random and
// leaves bumps of a row or two, which reads as a ragged edge. Short bumps are
// flattened, and the steps of one slope move until their distances change
// evenly, the way a line is drawn by hand. Works in place on whole widths.
export function evenSteps(widths) {
  const rows = widths.length;
  const shortest = Math.max(2, Math.round(rows * 0.045));
  for (let start = 0, end; start < rows; start = end) {
    end = start + 1;
    while (end < rows && widths[end] === widths[start]) end++;
    if (start === 0 || end === rows || end - start > shortest) continue;
    if (widths[start - 1] === widths[end] && Math.abs(widths[start] - widths[end]) === 1) widths.fill(widths[end], start, end);
  }
  let group = [];
  const settle = () => {
    if (group.length > 2) {
      const step = widths[group[0]] - widths[group[0] - 1];
      const from = group[0] - 1;
      const base = widths[from];
      const at = group.slice();
      for (let pass = 0; pass < 5; pass++)
        for (let i = 1; i < at.length - 1; i++) at[i] = (at[i - 1] + 2 * at[i] + at[i + 1]) / 4;
      for (let row = from + 1; row < group[group.length - 1]; row++) {
        let passed = 0;
        for (const position of at) if (Math.round(position) <= row) passed++;
        widths[row] = base + step * passed;
      }
    }
    group = [];
  };
  for (let row = 1; row < rows; row++) {
    const step = widths[row] - widths[row - 1];
    if (!step) continue;
    if (Math.abs(step) > 1) {
      settle();
      continue;
    }
    if (group.length && step !== widths[group[0]] - widths[group[0] - 1]) settle();
    group.push(row);
  }
  settle();
  return widths;
}

// Rounded caps at both ends keep elbows, knees and shoulders closed when they
// bend. `half` receives the position along the whole limb, not the segment.
// The contour is worked out for the whole limb and then cut at the joint, so
// both segments meet with the same width. `flow` widens the screen-left and the
// screen-right side by whole pixels, for hips that run into a thigh.
export function limbSweep(grid, frame, { from = 0, to = 1, half, capTop = true, capBottom = true, flow = null }, paint) {
  const first = Math.max(0, from * frame.total - frame.start);
  const last = Math.min(frame.length, to * frame.total - frame.start);
  if (last <= first) return;
  const startsHere = from * frame.total >= frame.start;
  const endsHere = to * frame.total <= frame.start + frame.length;
  const begin = Math.round(from * frame.total);
  const end = Math.max(begin + 1, Math.round(to * frame.total));
  const at = (row) => clamp((row + 0.5) / frame.total, 0, 1);
  const halves = [];
  const widths = [];
  for (let row = begin; row < end; row++) {
    const h = half(at(row));
    halves.push(h);
    widths.push(h > 0 ? Math.max(1, Math.round(h * 2)) : 0);
  }
  evenSteps(widths);
  // The flow is rounded on its own, so both edges are evened out once more with it.
  const inward = (width) => (frame.sign < 0 ? Math.ceil(width / 2) : Math.floor(width / 2));
  const lefts = flow && evenSteps(widths.map((width, i) => inward(width) + flow(begin + i)[0]));
  const rights = flow && evenSteps(widths.map((width, i) => width - inward(width) + flow(begin + i)[1]));
  const index = (row) => clamp(row, begin, end - 1) - begin;
  const top = Math.round(first);
  const bottom = Math.round(last);
  const upper = capTop && !(startsHere && from > 0) ? Math.max(0, Math.round(halves[index(frame.start + top)] * 0.9)) : 0;
  const lower = capBottom && !(endsHere && to < 1) ? Math.max(0, Math.round(halves[index(frame.start + bottom - 1)] * 0.8)) : 0;
  for (let row = top - upper; row < bottom + lower; row++) {
    const whole = index(frame.start + row);
    const s = at(frame.start + row);
    const beyond = row < top ? (top - row - 0.5) / (upper + 0.6) : row >= bottom ? (row + 0.5 - bottom) / (lower + 0.6) : 0;
    const round = beyond ? Math.sqrt(Math.max(0.04, 1 - beyond ** 2)) : 1;
    const h = halves[whole];
    if (!(h > 0)) continue;
    const full = widths[whole];
    const more = flow ? lefts[whole] - inward(full) : 0;
    const less = flow ? rights[whole] - full + inward(full) : 0;
    const edge = (width) => frame.cx - inward(width) - more;
    const width = Math.max(1, Math.round(full * round));
    const left = edge(width);
    const wide = full + more + less;
    // Normals come from the smooth width: shade bands then run as calmly as the
    // limb itself instead of jumping with every step of its edge. A limb of a few
    // columns takes them from its pixels, so every shade keeps whole columns. The
    // cap only cuts the limb short: it is shaded like the rows it lies on.
    const middle = wide < 7 ? edge(full) + wide / 2 : frame.cx + (less - more) / 2;
    const reach = wide < 7 ? wide / 2 : h + (more + less) / 2;
    for (let i = 0; i < width + more + less; i++) {
      const x = left + i;
      const color = paint(clamp((x + 0.5 - middle) / reach, -1, 1), s, x, frame.top + row, x - edge(full), wide);
      if (color !== undefined && color !== null && color >= 0) grid.set(x, frame.top + row, color);
    }
  }
}

// Seen from the side, the seat already draws in towards the thighs above the hip
// line. Straight trousers would stick out over them on both sides otherwise.
const SEAT = 0.86;
export const seat = (layout, t) => (layout.view === "side" ? 1 - (1 - SEAT) * smooth((t - 0.78) / 0.22) : 1);

// How far a thigh is widened at the hip line so that its edge continues the
// edge of the pelvis. `hip` and `thigh` are half-widths of the same layer, skin
// or cloth. Seen from the front only the outer side has room to grow.
export function hipFlow(layout, side, hip, thigh) {
  const leg = layout.leg[side];
  const sign = SIDE_SIGN[side];
  const offset = leg.x - layout.centerX;
  const width = Math.max(1, Math.round(thigh * 2));
  const left = offset - (sign < 0 ? Math.ceil(width / 2) : Math.floor(width / 2));
  const reach = Math.max(1, Math.round(hip * seat(layout, 1)));
  const both = layout.view === "side";
  const more = both || sign < 0 ? Math.max(0, left + reach) : 0;
  const less = both || sign > 0 ? Math.max(0, reach - left - width) : 0;
  if (!more && !less) return null;
  const span = Math.max(2, (leg.thighLen + leg.shinLen) * (both ? 0.3 : 0.22));
  return (row) => {
    const fade = 1 - smooth((row + 0.5) / span);
    return [Math.round(more * fade), Math.round(less * fade)];
  };
}

// Half-width of the trunk per row, from the neck to the crotch. It leans out to
// thighs that stand wider than the hips. Below the hip line only a wedge
// between the legs is left; the thighs carry the contour from there.
export function trunkHalf(layout, frame, half, thigh) {
  const H = layout.torsoH;
  const hip = half(1) * seat(layout, 1);
  const legs = Math.max(...["left", "right"].map((side) => Math.abs(layout.leg[side].x - layout.centerX) + thigh(side)));
  const lean = layout.view === "side" ? 0 : Math.max(0, legs - hip);
  return (row) => {
    const t = (row + 0.5) / H;
    if (row < H) return half(t) * seat(layout, t) + lean * smooth((t - 0.74) / 0.26);
    const local = (row - H + 0.5) / frame.crotch;
    return Math.max(0.9, (hip + lean) * (1 - smooth(local * 0.94)) * 0.94);
  };
}

// Normal across the trunk. Towards the hip line one barrel turns into two
// thighs, so the pelvis has the same planes as the legs below it.
export function trunkNormal(layout, half, thigh) {
  const H = layout.torsoH;
  const front = layout.view !== "side";
  return (dx, row) => {
    const t = (row + 0.5) / H;
    const barrel = clamp(dx / Math.max(1, half(Math.min(1, t)) * seat(layout, t)), -1, 1);
    const split = front ? smooth((t - 0.84) / 0.18) : 0;
    if (!split) return barrel;
    const side = dx < 0 ? "left" : "right";
    const offset = layout.leg[side].x - layout.centerX;
    const inner = thigh(side);
    const outer = Math.max(inner, half(1) - Math.abs(offset));
    const local = dx - offset;
    return lerp(barrel, clamp(local / (local * offset > 0 ? outer : inner), -1, 1), split);
  };
}

// ---------------------------------------------------------------------------
// Skin
// ---------------------------------------------------------------------------

// Dithering is for cloth. On bare skin its checkerboard reads as a rash.
const undithered = (rendering) => (rendering.dither ? { ...rendering, dither: 0 } : rendering);

// Skin turns in two soft steps. Light stays on the parts that really face it,
// and the darkest shade is kept for places where something touches.
export function skinSlot(rendering, nx, ny = 0, x = 0, y = 0, bias = 0) {
  const slot = tone(rendering, nx, ny, x, y, bias);
  if (slot < RAMP.shadow) return RAMP.shadow;
  if (slot > RAMP.base && tone(rendering, nx, ny, x, y, bias - 0.2) <= RAMP.base) return RAMP.base;
  return Math.min(slot, RAMP.light);
}

// On a limb the light is a column along the edge that faces it. It is measured
// in whole pixels of that row, so it runs on evenly instead of breaking up into
// dots wherever the width rounds the other way.
function limbSlot(rendering, nx, ny, x, y, bias, i, width) {
  const slot = skinSlot(rendering, nx, ny, x, y, bias);
  if (slot !== RAMP.base && slot !== RAMP.light) return slot;
  return tone(rendering, ((i + 0.5) / width) * 2 - 1, ny, x, y, bias - 0.05) > RAMP.base ? RAMP.light : RAMP.base;
}

export function drawNeck(grid, layout, frame, palette, values, rendering) {
  rendering = undithered(rendering);
  const skin = palette.tones(values.skinTone);
  const half = layout.neckW / 2;
  const back = values.view === "back";
  // The chin throws a shadow over the top half of the neck, deepest in the middle.
  const cast = back || rendering.lightNone ? 0 : Math.max(1, Math.round(layout.neckH * 0.62 + 0.5));
  sweep(
    grid,
    {
      cx: frame.cx,
      y: frame.top - frame.tuck,
      rows: frame.tuck + layout.neckH + frame.drop,
      half: (row) => {
        const below = row - frame.tuck - layout.neckH * 0.55;
        return half * (1 + (Math.max(0, below) / (layout.neckH + frame.drop)) * 0.35);
      },
    },
    (nx, row) => {
      if (row - frame.tuck < cast - Math.round(nx * nx * layout.neckH * 0.2)) return skin[RAMP.shadow];
      return skin[skinSlot(rendering, nx * 0.9)];
    },
  );
}

const thighAt = (layout) => (side) => legHalf(layout, side, 0);

export function drawTorsoSkin(grid, layout, frame, palette, values, rendering) {
  rendering = undithered(rendering);
  const skin = palette.tones(values.skinTone);
  const body = (t) => torsoHalf(layout, t);
  const half = trunkHalf(layout, frame, body, thighAt(layout));
  const normal = trunkNormal(layout, body, thighAt(layout));
  const H = layout.torsoH;
  const bulk = clamp((layout.muscle - 0.3) / 0.5, 0, 1);
  // Chest, waist and belly are planes of their own, so a bare trunk is not a tube.
  const relief = (nx, t) =>
    H < 12 || rendering.lightNone ? 0
    : bump(t, 0.28, 0.1) * (0.08 + bulk * 0.12) - bump(t, 0.62, 0.09) * Math.abs(nx) * 0.2 - bump(t, 0.43, 0.05) * (0.06 + bulk * 0.16);
  sweep(
    grid,
    { cx: frame.cx, y: frame.top, rows: H + frame.crotch, half },
    (nx, row, x, y) => {
      const t = row / H;
      const across = normal(x + 0.5 - frame.cx, row);
      return skin[skinSlot(rendering, across, Math.min(1, t) - 0.5, x, y, relief(across, t))];
    },
  );
  drawTorsoAnatomy(grid, layout, frame, skin, values, rendering);
}

// Marks on the trunk that only fit once it is large enough to hold them.
function drawTorsoAnatomy(grid, layout, frame, skin, values, rendering) {
  const H = layout.torsoH;
  const { cx, top } = frame;
  const mark = (x, y, slot = RAMP.shadow) => onto(grid, x, y, skin[grid.get(x, y) === skin[RAMP.shadow] && slot === RAMP.shadow ? RAMP.deep : slot]);
  const mirrored = (i, y, slot) => {
    mark(cx - 1 - i, y, slot);
    mark(cx + i, y, slot);
  };
  if (H < 12) return;
  if (values.view === "back") {
    // The spine is a groove: a dark line with the shoulder blades beside it.
    const lit = rendering.lx > 0 ? 0 : -1;
    for (let row = Math.round(H * 0.2); row < H * 0.8; row++) mark(cx + lit, top + row);
    if (values.topStyle !== "none" || H < 20 || rendering.lightNone) return;
    const reach = Math.round(layout.chestW * 0.26);
    for (let i = Math.round(layout.chestW * 0.1); i <= reach; i++)
      mirrored(i, top + Math.round(H * (0.36 + 0.05 * ((i / reach) ** 2 - 1))));
    return;
  }
  if (values.view === "side") return;
  // Collarbones, then muscle or soft-form contours.
  const collarY = top + Math.round(layout.slopeRows + H * 0.04);
  const reach = Math.round(layout.shoulderW * 0.2);
  for (let i = Math.max(1, Math.round(layout.neckW * 0.16)); i <= reach; i++) mirrored(i, collarY - Math.round((i / reach) * 1.2));
  if (values.topStyle !== "none") return;
  const chestY = top + Math.round(H * 0.36);
  const chest = Math.round(layout.chestW * 0.36);
  for (let i = 1; i <= chest; i++) mirrored(i, chestY + Math.round(bump(i / chest, 0.55, 0.42) * H * 0.035));
  if (layout.muscle <= 0.4) {
    // A navel is enough to say where a soft belly sits.
    if (H >= 24) for (let k = 0; k < Math.max(2, Math.round(H * 0.045)); k++) mark(cx - (rendering.lx > 0 ? 0 : 1), top + Math.round(H * 0.72) + k);
    return;
  }
  // The middle line runs from the breastbone to the navel, and the abdominal
  // rows cross it. Broad figures also show the edge of the ribcage.
  for (let y = chestY - Math.round(H * 0.1); y < top + H * 0.76; y++) mark(cx - (rendering.lx > 0 ? 0 : 1), y);
  const span = Math.round(layout.waistW * 0.17);
  for (let k = 1; k <= (H >= 30 ? 3 : 2); k++) {
    const y = chestY + Math.round(H * (H >= 30 ? 0.1 : 0.13) * k);
    for (let i = 1; i <= span; i++) mirrored(i, y);
  }
  if (H < 24) return;
  const flank = Math.max(3, Math.round(H * 0.18));
  for (let k = 0; k < flank; k++) mirrored(Math.round(layout.waistW * (0.34 - (k / flank) * 0.07)), chestY + Math.round(H * 0.1) + k);
}

export function drawArmSkin(grid, layout, frame, palette, values, rendering) {
  rendering = undithered(rendering);
  const skin = palette.tones(values.skinTone);
  const T = layout.arm[frame.side].thickness;
  const bulk = clamp((layout.muscle - 0.4) / 0.4, 0, 1);
  const detailed = T >= 5 && !rendering.lightNone;
  limbSweep(grid, frame, { half: frame.half }, (nx, s, x, y, i, width) => {
    // Shoulder and forearm swell toward the light; the elbow drops back.
    const swell = detailed ? bump(s, 0.1, 0.08) * 0.14 + bulk * (bump(s, 0.36, 0.07) * 0.2 - bump(s, 0.235, 0.025) * 0.34) - bump(s, 0.53, 0.03) * 0.2 : 0;
    return skin[limbSlot(rendering, nx, s < 0.08 ? -0.4 : 0.1, x, y, swell, i, width)];
  });
  if (!detailed || rendering.flat) return;
  const line = (s, from, to, drop) => {
    const row = Math.round(s * frame.total) - frame.start;
    if (row < 1 || row >= frame.length - 1) return;
    const half = frame.half(s);
    const length = Math.max(2, Math.round((to - from) * half));
    for (let i = 0; i < length; i++) onto(grid, frame.cx + Math.floor(frame.sign * (from * half + i) - (frame.sign < 0 ? 1 : 0)), frame.top + row + Math.round((i / length) * drop), skin[RAMP.shadow]);
  };
  // The lower edge of the deltoid and the biceps, once the arm is trained.
  if (layout.muscle > 0.55) {
    line(0.25, -0.1, 0.9, -T * 0.14);
    line(0.42, -0.85, 0.1, T * 0.12);
  }
  // A crease marks the inside of the elbow.
  if (T >= 6 && frame.segment === "fore") line((frame.start + 1.5) / frame.total, -0.62, 0.05, 1);
}

export function drawLegSkin(grid, layout, frame, palette, values, rendering) {
  rendering = undithered(rendering);
  const skin = palette.tones(values.skinTone);
  const T = layout.leg[frame.side].thickness;
  const knee = layout.leg[frame.side].thighLen / frame.total;
  const front = values.view === "front";
  const detailed = T >= 6 && !rendering.lightNone;
  const flow = frame.segment === "thigh" ? hipFlow(layout, frame.side, torsoHalf(layout, 1), frame.half(0)) : null;
  limbSweep(grid, frame, { half: frame.half, flow }, (nx, s, x, y, i, width) => {
    const plane = detailed && front ? bump(s, knee, 0.035) * 0.2 * (1 - nx * nx) - bump(s, knee + 0.075, 0.025) * 0.22 : 0;
    return skin[limbSlot(rendering, nx, 0.1, x, y, plane, i, width)];
  });
  if (!detailed || rendering.flat || frame.segment !== "shin") return;
  // The kneecap: a short arc below it. The back of the knee is a crease.
  const width = Math.max(2, Math.round(T * 0.42));
  const row = front ? Math.max(1, Math.round(T * 0.2)) : 0;
  for (let i = 0; i < width; i++) {
    const u = ((i + 0.5) / width) * 2 - 1;
    onto(grid, frame.cx - Math.floor(width / 2) + i, frame.top + row + (T >= 9 ? Math.round((front ? 1 - u * u : u * u) * T * 0.09) : 0), skin[RAMP.shadow]);
  }
  // A trained calf ends in a clear lower edge.
  if (layout.muscle > 0.6 && T >= 8) {
    const y = frame.top + Math.round(frame.length * 0.5);
    for (let i = 0; i < Math.round(T * 0.3); i++) onto(grid, frame.cx + frame.sign * Math.round(T * 0.08 + i) - (frame.sign < 0 ? 1 : 0), y - Math.round(i * 0.5), skin[RAMP.shadow]);
  }
}

// A readable mitten: tapered palm, curled fingers and a thumb toward the body.
export function drawHandSkin(grid, layout, frame, side, values, rendering, ramp) {
  rendering = undithered(rendering);
  const sign = values.view === "side" ? -layout.facing : SIDE_SIGN[side];
  const length = Math.max(2, Math.round(frame.size * 1.12));
  const half = Math.max(1, frame.size * 0.44);
  const crowded = layout.targetH < CROWDED;
  if (crowded) {
    // One or two pixels of skin at the end of the sleeve are the whole hand.
    grid.rect(frame.cx - (sign < 0 ? 1 : 0), frame.top - 1, 1, length, ramp[RAMP.base]);
    if (half >= 1.2) grid.rect(frame.cx - 1, frame.top - 1, 2, length, ramp[RAMP.base]);
    return;
  }
  const taper = (t) => (t < 0.2 ? 0.78 + t : t > 0.72 ? 1 - (t - 0.72) * 1.5 : 1);
  sweep(
    grid,
    { cx: frame.cx, y: frame.top - 1, rows: length + 1, side: SIDE_SIGN[side], half: (row) => half * taper(row / length) },
    (nx, row, x, y) => ramp[skinSlot(rendering, nx, (row / length) * 1.2 - 0.6, x, y)],
  );
  if (frame.size < 4) return;
  const thumbX = frame.cx - sign * Math.round(half) - (sign > 0 ? 1 : 0);
  const thumbY = frame.top + Math.round(length * 0.22);
  const thumb = Math.max(2, Math.round(length * 0.36));
  grid.rect(thumbX, thumbY, 1, thumb, ramp[RAMP.base]);
  if (frame.size >= 8) {
    // The thumb gets its own width and a shadow where it leaves the palm.
    grid.rect(thumbX - sign, thumbY + Math.round(thumb * 0.3), 1, Math.round(thumb * 0.7), ramp[RAMP.base]);
    for (let row = Math.round(thumb * 0.4); row <= thumb; row++) onto(grid, thumbX + sign, thumbY + row, ramp[RAMP.shadow]);
  }
  if (frame.size < 6 || rendering.lightNone) return;
  // Fingers separate from the knuckles down; larger hands show every one.
  const gaps = frame.size >= 9 ? 3 : 1;
  const from = Math.round(length * (gaps > 1 ? 0.56 : 0.6));
  for (let k = 1; k <= gaps; k++) {
    const x = Math.round(frame.cx + ((k / (gaps + 1)) * 2 - 1) * half * 0.86 - 0.5);
    for (let row = from + (Math.abs(k * 2 - gaps - 1) > 1 ? 1 : 0); row < length - 1; row++) onto(grid, x, frame.top + row, ramp[RAMP.shadow]);
  }
}

export function footShape(layout, side, values, extra = 0) {
  const sideView = values.view === "side";
  const direction = sideView ? layout.facing : SIDE_SIGN[side];
  const ankle = legHalf(layout, side, 1);
  const length = layout.leg.footLen;
  return {
    direction,
    rows: layout.leg.footH,
    half: (row) => {
      const t = (row + 0.5) / Math.max(1, layout.leg.footH);
      const wide = sideView ? length * 0.5 : Math.max(ankle + 0.6, length * 0.4);
      return ankle * 1.02 + extra + (wide - ankle) * Math.pow(t, 0.6);
    },
    shift: (row) => {
      const t = (row + 0.5) / Math.max(1, layout.leg.footH);
      return direction * Math.pow(t, 0.7) * (sideView ? length * 0.5 - ankle * 0.8 : length * 0.06);
    },
  };
}

export function drawFootSkin(grid, layout, frame, side, palette, values, rendering) {
  rendering = undithered(rendering);
  const skin = palette.tones(values.skinTone);
  const shape = footShape(layout, side, values);
  sweep(
    grid,
    { cx: frame.cx, y: frame.top - 1, rows: shape.rows + 1, side: SIDE_SIGN[side], half: shape.half, shift: shape.shift },
    (nx, row, x, y) => skin[skinSlot(rendering, nx, 0.2, x, y)],
  );
  if (layout.leg.footH < 3 || values.view === "back" || rendering.lightNone) return;
  // Toes: short gaps in the last rows, more of them on a longer foot.
  const rows = layout.leg.footH >= 6 ? 3 : 2;
  const count = layout.leg.footLen >= 14 ? 4 : 2;
  const middle = frame.cx + Math.round(shape.shift(shape.rows - 1));
  const spread = shape.half(shape.rows - 1) * (values.view === "side" ? 0.36 : 0.72);
  const center = middle + (values.view === "side" ? layout.facing * shape.half(shape.rows - 1) * 0.6 : 0);
  for (let i = 0; i < count; i++) {
    const x = Math.round(center + ((i / (count - 1)) * 2 - 1) * spread - 0.5);
    for (let row = 0; row < rows; row++) onto(grid, x, frame.top + shape.rows - 1 - row, skin[RAMP.shadow]);
  }
}
