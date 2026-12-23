// Part frames and skin rendering. Frames are larger than the skin so garments
// can extend past the body; the rig builder trims them after drawing.
import { Grid } from "../core/pixels.js";
import { RAMP } from "../../character-engine/palette.js";
import { tone } from "../../character-engine/shading.js";
import { armHalf, legHalf, torsoHalf } from "./proportions.js";
import { bump, clamp, onto, sweep } from "./draw.js";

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

export function armFrame(layout, side, segment) {
  const arm = layout.arm[side];
  const total = arm.upperLen + arm.foreLen;
  const start = segment === "upper" ? 0 : arm.upperLen;
  const length = segment === "upper" ? arm.upperLen : arm.foreLen;
  const reach = Math.ceil(arm.thickness * 1.7 + layout.bodyH * 0.05) + 4;
  const top = Math.ceil(arm.thickness * 1.2) + 4;
  return {
    side, segment, sign: SIDE_SIGN[side], total, start, length, cx: reach, top,
    width: reach * 2, height: top + length + Math.ceil(arm.thickness * 1.4) + 5,
    pivotX: reach, pivotY: top, half: (s) => armHalf(layout, side, s),
  };
}

export function legFrame(layout, side, segment) {
  const leg = layout.leg[side];
  const total = leg.thighLen + leg.shinLen;
  const start = segment === "thigh" ? 0 : leg.thighLen;
  const length = segment === "thigh" ? leg.thighLen : leg.shinLen;
  const reach = Math.ceil(leg.thickness * 1.3) + 5;
  const top = Math.ceil(leg.thickness) + 4;
  return {
    side, segment, sign: SIDE_SIGN[side], total, start, length, cx: reach, top,
    width: reach * 2, height: top + length + Math.ceil(leg.thickness) + 5,
    pivotX: reach, pivotY: top, half: (s) => legHalf(layout, side, s),
  };
}

export function handFrame(layout) {
  const size = layout.arm.handSize;
  const cx = Math.ceil(size) + 4;
  return { width: cx * 2, height: Math.ceil(size * 1.6) + 8, cx, top: 4, pivotX: cx, pivotY: 4, size };
}

export function footFrame(layout) {
  const cx = Math.ceil(layout.leg.footLen * 1.2) + 5;
  const top = Math.ceil(layout.leg.footH) + 5;
  return { width: cx * 2, height: top + layout.leg.footH + 5, cx, top, pivotX: cx, pivotY: top };
}

export const createPartGrid = (frame) => new Grid(frame.width, frame.height, -1);

// Rounded caps at both ends keep elbows, knees and shoulders closed when they
// bend. `half` receives the position along the whole limb, not the segment.
export function limbSweep(grid, frame, { from = 0, to = 1, half, capTop = true, capBottom = true }, paint) {
  const first = Math.max(0, from * frame.total - frame.start);
  const last = Math.min(frame.length, to * frame.total - frame.start);
  if (last <= first) return;
  const startsHere = from * frame.total >= frame.start;
  const endsHere = to * frame.total <= frame.start + frame.length;
  const at = (row) => clamp((frame.start + row) / frame.total, 0, 1);
  const upper = capTop && !(startsHere && from > 0) ? Math.max(0, Math.round(half(at(first)) * 0.9)) : 0;
  const lower = capBottom && !(endsHere && to < 1) ? Math.max(0, Math.round(half(at(last)) * 0.8)) : 0;
  const y0 = Math.round(first) - upper;
  const rows = Math.round(last) - Math.round(first) + upper + lower;
  sweep(
    grid,
    {
      cx: frame.cx,
      y: frame.top + y0,
      rows,
      side: frame.sign,
      half: (index) => {
        const row = y0 + index + 0.5;
        const h = half(at(row));
        const above = first - row;
        const below = row - last;
        if (above > 0 && upper) return h * Math.sqrt(Math.max(0.04, 1 - (above / (upper + 0.6)) ** 2));
        if (below > 0 && lower) return h * Math.sqrt(Math.max(0.04, 1 - (below / (lower + 0.6)) ** 2));
        return h;
      },
    },
    (nx, index, x, y, i, width) => paint(nx, at(y0 + index + 0.5), x, y, i, width),
  );
}

export function drawNeck(grid, layout, frame, palette, values, rendering) {
  const skin = palette.tones(values.skinTone);
  const half = layout.neckW / 2;
  const back = values.view === "back";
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
      // The chin throws a shadow over the top half of the neck.
      const cast = row - frame.tuck < Math.max(1, layout.neckH * 0.62 + 0.5);
      if (cast && !back && !rendering.lightNone) return skin[rendering.flat ? RAMP.shadow : RAMP.deep + 1];
      return skin[tone(rendering, nx * 0.9)];
    },
  );
}

export function drawTorsoSkin(grid, layout, frame, palette, values, rendering) {
  const skin = palette.tones(values.skinTone);
  const rows = layout.torsoH + frame.crotch;
  sweep(
    grid,
    {
      cx: frame.cx,
      y: frame.top,
      rows,
      half: (row) => {
        const t = (row + 0.5) / layout.torsoH;
        if (row < layout.torsoH) return torsoHalf(layout, t);
        const local = (row - layout.torsoH + 0.5) / frame.crotch;
        return (layout.hipW / 2) * (1 - local * 0.5);
      },
    },
    (nx, row, x, y) => skin[tone(rendering, nx, (row / rows) * 1.1 - 0.5, x, y)],
  );
  if (values.view === "back") {
    for (let row = Math.round(layout.torsoH * 0.18); row < layout.torsoH * 0.82; row++)
      onto(grid, frame.cx - (rendering.lightFromLeft ? 0 : 1), frame.top + row, skin[RAMP.shadow]);
    return;
  }
  if (layout.torsoH < 12) return;
  // Collarbones, then muscle or soft-form contours.
  const collarY = frame.top + Math.round(layout.slopeRows + layout.torsoH * 0.04);
  const reach = Math.round(layout.shoulderW * 0.2);
  for (let i = Math.max(1, Math.round(layout.neckW * 0.16)); i <= reach; i++) {
    onto(grid, frame.cx - 1 - i, collarY - Math.round((i / reach) * 1.2), skin[RAMP.shadow]);
    onto(grid, frame.cx + i, collarY - Math.round((i / reach) * 1.2), skin[RAMP.shadow]);
  }
  if (values.topStyle !== "none") return;
  const chestY = frame.top + Math.round(layout.torsoH * 0.36);
  const chest = Math.round(layout.chestW * 0.36);
  for (let i = 1; i <= chest; i++) {
    const sag = Math.round(bump(i / chest, 0.55, 0.42) * layout.torsoH * 0.035);
    onto(grid, frame.cx - 1 - i, chestY + sag, skin[RAMP.shadow]);
    onto(grid, frame.cx + i, chestY + sag, skin[RAMP.shadow]);
  }
  if (layout.muscle > 0.4) {
    const top = chestY - Math.round(layout.torsoH * 0.1);
    for (let y = top; y < frame.top + layout.torsoH * 0.82; y++) onto(grid, frame.cx, y, skin[RAMP.shadow]);
    for (let k = 1; k <= 2; k++) {
      const y = chestY + Math.round(layout.torsoH * 0.13 * k);
      const span = Math.round(layout.waistW * 0.16);
      for (let i = 1; i <= span; i++) {
        onto(grid, frame.cx - i, y, skin[RAMP.shadow]);
        onto(grid, frame.cx + i, y, skin[RAMP.shadow]);
      }
    }
  }
}

export function drawArmSkin(grid, layout, frame, palette, values, rendering) {
  const skin = palette.tones(values.skinTone);
  limbSweep(grid, frame, { half: frame.half }, (nx, s, x, y) =>
    skin[tone(rendering, nx, s < 0.08 ? -0.4 : 0.1, x, y)],
  );
  if (layout.muscle > 0.6 && frame.segment === "upper" && frame.length > 6) {
    const y = frame.top + Math.round(frame.length * 0.52);
    onto(grid, frame.cx - 1, y, skin[RAMP.shadow]);
    onto(grid, frame.cx, y, skin[RAMP.shadow]);
  }
}

export function drawLegSkin(grid, layout, frame, palette, values, rendering) {
  const skin = palette.tones(values.skinTone);
  limbSweep(grid, frame, { half: frame.half }, (nx, s, x, y) => skin[tone(rendering, nx, 0.1, x, y)]);
  if (frame.segment === "shin" && layout.leg.thickness > 6 && values.view !== "back") {
    onto(grid, frame.cx - 1, frame.top + 1, skin[RAMP.shadow]);
    onto(grid, frame.cx, frame.top + 1, skin[RAMP.shadow]);
  }
}

// A readable mitten: tapered palm, curled fingers and a thumb toward the body.
export function drawHandSkin(grid, layout, frame, side, values, rendering, ramp) {
  const sign = values.view === "side" ? -layout.facing : SIDE_SIGN[side];
  const length = Math.max(2, Math.round(frame.size * 1.12));
  const half = Math.max(1, frame.size * 0.44);
  sweep(
    grid,
    {
      cx: frame.cx,
      y: frame.top - 1,
      rows: length + 1,
      side: SIDE_SIGN[side],
      half: (row) => {
        const t = row / length;
        return half * (t < 0.2 ? 0.78 + t : t > 0.72 ? 1 - (t - 0.72) * 1.5 : 1);
      },
    },
    (nx, row, x, y) => ramp[tone(rendering, nx, (row / length) * 1.2 - 0.6, x, y)],
  );
  if (frame.size < 4) return;
  const thumbX = frame.cx - sign * Math.round(half) - (sign > 0 ? 1 : 0);
  const thumbY = frame.top + Math.round(length * 0.26);
  grid.rect(thumbX, thumbY, 1, Math.max(1, Math.round(length * 0.32)), ramp[RAMP.base]);
  if (frame.size >= 6)
    for (let i = 0; i < 2; i++)
      onto(grid, frame.cx - 1 + i * 2, frame.top + length - 2, ramp[RAMP.shadow]);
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
  const skin = palette.tones(values.skinTone);
  const shape = footShape(layout, side, values);
  sweep(
    grid,
    { cx: frame.cx, y: frame.top - 1, rows: shape.rows + 1, side: SIDE_SIGN[side], half: shape.half, shift: shape.shift },
    (nx, row, x, y) => skin[tone(rendering, nx, 0.2, x, y)],
  );
  if (layout.leg.footH > 2 && values.view !== "back")
    for (let i = -1; i <= 1; i++)
      onto(grid, frame.cx + i * 2 + Math.round(shape.shift(shape.rows - 1)), frame.top + shape.rows - 1, skin[RAMP.shadow]);
}
