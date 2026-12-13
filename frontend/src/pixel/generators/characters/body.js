// Shared body-part dimensions and skin rendering. Clothing draws into the same
// grids, so garments always follow the current anatomy and lighting.
import { Grid } from "../core/pixels.js";
import {
  applyOutline,
  applyOutlineOpen,
  characterRendering,
} from "../../character-engine/shading.js";
import { limbProfile, torsoProfile } from "./proportions.js";

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function torsoDimensions(layout) {
  const width = Math.max(
    4,
    Math.ceil(Math.max(layout.shoulderW, layout.chestW, layout.hipW, layout.neckW) + 4),
  );
  const height = Math.max(4, Math.ceil(layout.torsoH) + 2);
  return { width, height, pivotX: width / 2, pivotY: 1, neckH: 0 };
}

export function neckDimensions(layout) {
  const width = Math.max(3, Math.ceil(layout.neckW) + 4);
  const height = Math.max(2, Math.ceil(layout.neckH) + 1);
  return { width, height, pivotX: width / 2, pivotY: 0, neckH: Math.ceil(layout.neckH) };
}

export function armDimensions(layout, side, segment = "upper") {
  const metrics = layout.arm[side] || layout.arm;
  const thickness = (metrics.thickness || layout.arm.thickness) * (segment === "upper" ? 1.1 : 0.9);
  const length = segment === "upper" ? metrics.upperLen : metrics.foreLen;
  const width = Math.max(3, Math.ceil(thickness + 4));
  const height = Math.max(3, Math.ceil(length + 2));
  return { width, height, pivotX: width / 2, pivotY: 1, thickness, length, side, segment };
}

export function handDimensions(layout) {
  const size = Math.max(2, Math.ceil(layout.arm.handSize + 2));
  return { width: size, height: size, pivotX: size / 2, pivotY: 1, size };
}

export function legDimensions(layout, side, segment = "thigh") {
  const metrics = layout.leg[side] || layout.leg;
  const thickness = (metrics.thickness || layout.leg.thickness) * (segment === "thigh" ? 1.1 : 0.86);
  const length = segment === "thigh" ? metrics.thighLen : metrics.shinLen;
  const width = Math.max(3, Math.ceil(thickness + 4));
  const height = Math.max(3, Math.ceil(length + 2));
  return { width, height, pivotX: width / 2, pivotY: 1, thickness, length, side, segment };
}

export function footDimensions(layout) {
  const width = Math.max(4, Math.ceil(layout.leg.footLen + 4));
  const height = Math.max(3, Math.ceil(layout.leg.footH + 4));
  return { width, height, pivotX: width / 2, pivotY: 2, footH: layout.leg.footH, footLen: layout.leg.footLen };
}

export function skirtDimensions(layout, values) {
  const long = ["dress", "layered-dress", "robe", "magical"].includes(values.topStyle);
  const length = Math.max(
    3,
    Math.round(
      layout.leg.thighLen *
        (long ? 1.2 + (values.skirtLength / 100) * 1.35 : 0.62 + (values.skirtLength / 100) * 0.78),
    ),
  );
  const width = Math.max(6, Math.ceil(layout.hipW * (long ? 2.05 : 1.55) + 6));
  return { width, height: Math.min(256, length + 4), pivotX: width / 2, pivotY: 1, length };
}

function skinRamps(palette, values) {
  return palette.ramp(values.skinTone, 7);
}

function skinShade(normalized, rendering, vertical = 0.5, detail = 1) {
  if (rendering.lightNone) return 3;
  const lit = rendering.lightFromLeft ? -normalized : normalized;
  let amount = 0.52 - lit * 0.24 - (vertical > 0.8 ? (vertical - 0.8) * 0.5 : 0);
  amount = clamp(amount, 0, 1);
  if (detail < 1.1) return amount > 0.6 ? 4 : amount < 0.4 ? 2 : 3;
  return clamp(Math.round(amount * 6), 0, 6);
}

export function drawNeckBody(grid, layout, dims, palette, values, style) {
  const ramp = skinRamps(palette, values);
  const rendering = characterRendering(values, layout);
  const cx = dims.pivotX;
  const half = Math.max(1, layout.neckW / 2);
  for (let row = 0; row < dims.neckH; row++) {
    const y = row;
    const taper = 1 - row / Math.max(1, dims.neckH) * 0.1;
    for (let x = Math.round(cx - half * taper); x <= Math.round(cx + half * taper); x++) {
      const normalized = (x - cx) / Math.max(1, half);
      grid.set(x, y, ramp[skinShade(normalized, rendering, row / Math.max(1, dims.neckH), rendering.detail)]);
    }
    grid.set(Math.round(cx - half), y, ramp[1]);
    grid.set(Math.round(cx + half), y, ramp[1]);
  }
  // Jaw shadow at the top, collarbone shadow at the bottom.
  grid.line(cx - half, 0, cx + half, 0, ramp[1]);
  if (dims.neckH > 1) grid.line(cx - half, dims.neckH - 1, cx + half, dims.neckH - 1, ramp[2]);
  applyOutlineOpen(grid, values, palette, style, values.skinTone, { top: true, bottom: true });
  return grid;
}

export function drawTorsoBody(grid, layout, dims, palette, values, style) {
  const ramp = skinRamps(palette, values);
  const rendering = characterRendering(values, layout);
  const { pivotX: cx, pivotY } = dims;
  const profile = torsoProfile(layout, Math.round(layout.torsoH));
  for (let row = 0; row < profile.length; row++) {
    const half = profile[row] / 2;
    const y = pivotY + row;
    const vertical = row / Math.max(1, profile.length - 1);
    for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) {
      const normalized = (x - cx) / Math.max(1, half);
      let index = skinShade(normalized, rendering, vertical, rendering.detail);
      if (row === 0) index = Math.max(2, index - 1);
      grid.set(x, y, ramp[index]);
    }
    grid.set(Math.round(cx - half), y, ramp[1]);
    grid.set(Math.round(cx + half), y, ramp[1]);
  }
  // Collarbones, sternum and waist shading.
  if (profile.length > 5) {
    const neckHalf = layout.neckW * 0.65;
    grid.rect(Math.round(cx - neckHalf), pivotY + 1, Math.max(1, Math.round(neckHalf * 0.6)), 1, ramp[1]);
    grid.rect(Math.round(cx + neckHalf * 0.2), pivotY + 1, Math.max(1, Math.round(neckHalf * 0.6)), 1, ramp[1]);
    grid.set(Math.round(cx), pivotY + 2, ramp[2]);
  }
  if (profile.length > 9 && rendering.highDetail) {
    const waistRow = Math.round(profile.length * 0.58);
    grid.set(Math.round(cx - layout.waistW * 0.25), pivotY + waistRow, ramp[2]);
    grid.set(Math.round(cx + layout.waistW * 0.25), pivotY + waistRow, ramp[2]);
  }
  applyOutline(grid, values, palette, style, values.skinTone);
  return grid;
}

export function drawArmBody(grid, layout, dims, palette, values, style) {
  const ramp = skinRamps(palette, values);
  const rendering = characterRendering(values, layout);
  const profile = limbProfile(
    dims.length,
    dims.thickness,
    { muscle: layout.muscle, top: 1.06, bottom: dims.segment === "upper" ? 0.88 : 0.72 },
  );
  if (profile.length > 2) {
    if (dims.segment === "upper") {
      profile[0] *= 0.82;
      profile[1] *= 1.04;
    } else {
      profile[0] *= 0.9;
      profile[profile.length - 1] *= 0.95;
    }
  }
  const cx = dims.pivotX;
  for (let row = 0; row < profile.length; row++) {
    const half = profile[row] / 2;
    const y = dims.pivotY + row;
    const vertical = row / Math.max(1, profile.length - 1);
    for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) {
      const normalized = (x - cx) / Math.max(1, half);
      let index = half <= 3.4
        ? normalized < -0.2
          ? 4
          : normalized > 0.35
            ? 2
            : 3
        : skinShade(normalized, rendering, vertical, rendering.detail);
      if (dims.segment === "fore" && row === profile.length - 1) index = Math.max(2, index - 1);
      grid.set(x, y, ramp[index]);
    }
    if (row === 0) grid.rect(Math.round(cx - half), y, Math.round(half * 2), 1, ramp[2]);
    if (row === profile.length - 1 && dims.segment === "upper")
      grid.rect(Math.round(cx - half), y, Math.round(half * 2), 1, ramp[1]);
  }
  if (layout.muscle > 0.55 && dims.segment === "upper" && profile.length > 3) {
    grid.set(Math.round(cx + (rendering.lightFromLeft ? -1 : 1) * dims.thickness * 0.2), dims.pivotY + Math.round(profile.length * 0.35), ramp[4]);
  }
  applyOutlineOpen(grid, values, palette, style, values.skinTone, { top: true, bottom: true });
  return grid;
}

export function drawHandBody(grid, layout, dims, palette, values, style) {
  const ramp = skinRamps(palette, values);
  const rendering = characterRendering(values, layout);
  const cx = dims.pivotX;
  const width = Math.max(2, dims.width - 2);
  const height = Math.max(2, dims.height - 2);
  for (let row = 1; row <= height; row++) {
    const t = row / Math.max(1, height);
    const half = Math.max(0.5, width / 2 - (t > 0.6 ? (t - 0.6) * 1.8 : 0));
    for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) {
      const normalized = (x - cx) / Math.max(1, half);
      grid.set(x, row, ramp[skinShade(normalized, rendering, t, rendering.detail)]);
    }
  }
  // Thumb and knuckle separation.
  const thumbSide = rendering.lightFromLeft ? 1 : -1;
  const tx = Math.round(cx + thumbSide * (width / 2 - 1));
  grid.rect(tx, 2, 1, Math.max(1, height - 2), ramp[1]);
  grid.set(tx - thumbSide, 3, ramp[3]);
  if (rendering.highDetail) grid.line(cx - 1, 2, cx - 1, height, ramp[2]);
  applyOutlineOpen(grid, values, palette, style, values.skinTone, { top: true });
  return grid;
}

export function drawLegBody(grid, layout, dims, palette, values, style) {
  const ramp = skinRamps(palette, values);
  const rendering = characterRendering(values, layout);
  const profile = limbProfile(
    dims.length,
    dims.thickness,
    {
      muscle: layout.muscle * 0.7,
      top: dims.segment === "thigh" ? 1.08 : 0.96,
      bottom: dims.segment === "thigh" ? 0.82 : 0.58,
    },
  );
  const cx = dims.pivotX;
  if (profile.length > 2) {
    profile[0] *= dims.segment === "thigh" ? 0.96 : 0.9;
    profile[profile.length - 1] *= 0.95;
  }
  for (let row = 0; row < profile.length; row++) {
    const half = profile[row] / 2;
    const y = dims.pivotY + row;
    const vertical = row / Math.max(1, profile.length - 1);
    for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) {
      const normalized = (x - cx) / Math.max(1, half);
      let index = half <= 3.4
        ? normalized < -0.2
          ? 4
          : normalized > 0.35
            ? 2
            : 3
        : skinShade(normalized, rendering, vertical, rendering.detail);
      if (dims.segment === "shin" && vertical > 0.7) index = Math.min(5, index + 1);
      grid.set(x, y, ramp[index]);
    }
    if (row === Math.round(profile.length * 0.55) && dims.segment === "shin" && profile.length > 4)
      grid.rect(Math.round(cx - half), y, Math.round(half * 2), 1, ramp[2]);
  }
  applyOutlineOpen(grid, values, palette, style, values.skinTone, { top: true, bottom: true });
  return grid;
}

export function drawFootBody(grid, layout, dims, palette, values, style) {
  const ramp = skinRamps(palette, values);
  const rendering = characterRendering(values, layout);
  const cx = dims.pivotX;
  const length = Math.max(2, Math.round(dims.footLen));
  const height = Math.max(2, Math.round(dims.footH));
  const facing = values.view === "side" && values.facing === "right" ? 1 : values.view === "side" ? -1 : 1;
  for (let row = 0; row < height; row++) {
    const t = row / Math.max(1, height - 1);
    const half = Math.max(1, length * (0.3 + t * 0.18));
    const offset = facing * (t * length * 0.18);
    for (let x = Math.round(cx - half + offset); x <= Math.round(cx + half + offset); x++) {
      const normalized = (x - (cx + offset)) / Math.max(1, half);
      grid.set(x, dims.pivotY + row, ramp[skinShade(normalized, rendering, t, rendering.detail)]);
    }
  }
  const toeY = Math.min(grid.height - 1, dims.pivotY + height - 1);
  grid.rect(Math.round(cx - length * 0.3 + facing * length * 0.2), toeY, Math.max(1, Math.round(length * 0.5)), 1, ramp[1]);
  applyOutlineOpen(grid, values, palette, style, values.skinTone, { top: true });
  return grid;
}

export function createPartGrid(dims) {
  return new Grid(dims.width, dims.height, -1);
}