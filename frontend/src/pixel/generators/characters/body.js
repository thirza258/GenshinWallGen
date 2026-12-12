// Shared body-part dimensions and skin rendering. Clothing draws into the
// same grids, so garments always follow the current proportions.
import { Grid } from "../core/pixels.js";
import { outlineColorFor } from "../core/styles.js";
import { limbProfile, torsoProfile } from "./proportions.js";

export function torsoDimensions(layout) {
  const width = Math.max(4, Math.ceil(Math.max(layout.shoulderW, layout.chestW, layout.hipW, layout.neckW) + 4));
  const neck = Math.max(0, Math.round(layout.neckH));
  const height = Math.max(4, Math.ceil(neck + layout.torsoH + 2));
  return {
    width,
    height,
    pivotX: width / 2,
    pivotY: neck + 1,
    neckH: neck,
  };
}

export function armDimensions(layout, side, segment = "upper") {
  const metrics = layout.arm[side] || layout.arm;
  const thickness = (metrics.thickness || layout.arm.thickness) * (segment === "upper" ? 1.08 : 0.9);
  const length = segment === "upper" ? metrics.upperLen : metrics.foreLen;
  const width = Math.max(3, Math.ceil(thickness + 4));
  const height = Math.max(3, Math.ceil(length + 2));
  return {
    width,
    height,
    pivotX: width / 2,
    pivotY: 1,
    thickness,
    length,
    side,
    segment,
  };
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
  const length = Math.max(
    3,
    Math.round(layout.torsoH * (0.65 + (values.skirtLength / 100) * 1.15)),
  );
  const width = Math.max(6, Math.ceil(layout.hipW * 1.9 + 4));
  return { width, height: length + 3, pivotX: width / 2, pivotY: 1, length };
}

function paintSkinRamp(palette, skinTone) {
  return palette.ramp(skinTone, 6);
}

export function drawTorsoBody(grid, layout, dims, palette, values, style) {
  const ramp = paintSkinRamp(palette, values.skinTone);
  const outline = values.outline ? outlineColorFor(style, palette, values.skinTone) : -1;
  const { width, pivotX, pivotY, neckH } = dims;
  const cx = pivotX;
  const profile = torsoProfile(layout, Math.round(layout.torsoH));
  const neckW = Math.max(1, layout.neckW);
  for (let y = 0; y < neckH; y++) {
    const half = neckW / 2;
    for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) {
      grid.set(x, y + 1, ramp[2]);
      grid.set(x, y + 1, x < cx ? ramp[3] : x > cx + half - 1 ? ramp[1] : ramp[2]);
    }
  }
  for (let row = 0; row < profile.length; row++) {
    const half = profile[row] / 2;
    const y = pivotY + row;
    for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) {
      const normalized = (x - cx) / Math.max(1, half);
      let color = ramp[2];
      if (normalized < -0.5) color = ramp[3];
      else if (normalized > 0.5) color = ramp[1];
      if (row > profile.length * 0.82) color = ramp[1];
      grid.set(x, y, color);
    }
    grid.set(Math.round(cx - half), y, ramp[1]);
    grid.set(Math.round(cx + half), y, ramp[0]);
  }
  // Collarbone hint and hip shading.
  if (profile.length > 6) {
    grid.rect(cx - layout.neckW * 0.6, pivotY + 2, Math.max(1, layout.neckW * 0.4), 1, ramp[1]);
    grid.rect(cx + layout.neckW * 0.2, pivotY + 2, Math.max(1, layout.neckW * 0.4), 1, ramp[1]);
  }
  if (outline >= 0) grid.outline(outline, { diagonal: false });
  void width;
  return grid;
}

export function drawArmBody(grid, layout, dims, palette, values, style) {
  const ramp = paintSkinRamp(palette, values.skinTone);
  const outline = values.outline ? outlineColorFor(style, palette, values.skinTone) : -1;
  const profile = limbProfile(
    dims.length,
    dims.thickness,
    { muscle: layout.muscle, top: 1.05, bottom: dims.segment === "upper" ? 0.86 : 0.72 },
  );
  const cx = dims.pivotX;
  for (let row = 0; row < profile.length; row++) {
    const half = profile[row] / 2;
    const y = dims.pivotY + row;
    for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) {
      const normalized = (x - cx) / Math.max(1, half);
      grid.set(x, y, normalized < -0.35 ? ramp[3] : normalized > 0.45 ? ramp[1] : ramp[2]);
    }
    if (row === profile.length - 1)
      grid.rect(cx - half, y, Math.max(1, half * 2), 1, ramp[1]);
  }
  if (outline >= 0) grid.outline(outline, { diagonal: false });
  return grid;
}

export function drawHandBody(grid, layout, dims, palette, values, style) {
  const ramp = paintSkinRamp(palette, values.skinTone);
  const outline = values.outline ? outlineColorFor(style, palette, values.skinTone) : -1;
  const cx = dims.pivotX;
  grid.roundedRect(1, 1, dims.width - 2, dims.height - 2, 1, ramp[2]);
  grid.rect(cx - 1, 1, 1, Math.max(1, dims.height - 3), ramp[3]);
  grid.set(1, 2, ramp[2]);
  grid.set(1, 3, ramp[2]);
  if (outline >= 0) grid.outline(outline, { diagonal: false });
  return grid;
}

export function drawLegBody(grid, layout, dims, palette, values, style) {
  const ramp = paintSkinRamp(palette, values.skinTone);
  const outline = values.outline ? outlineColorFor(style, palette, values.skinTone) : -1;
  const profile = limbProfile(
    dims.length,
    dims.thickness,
    { muscle: layout.muscle * 0.6, top: 1.08, bottom: dims.segment === "thigh" ? 0.82 : 0.6 },
  );
  const cx = dims.pivotX;
  for (let row = 0; row < profile.length; row++) {
    const half = profile[row] / 2;
    const y = dims.pivotY + row;
    for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) {
      const normalized = (x - cx) / Math.max(1, half);
      grid.set(x, y, normalized < -0.35 ? ramp[3] : normalized > 0.45 ? ramp[1] : ramp[2]);
    }
  }
  if (outline >= 0) grid.outline(outline, { diagonal: false });
  return grid;
}

export function drawFootBody(grid, layout, dims, palette, values, style) {
  const ramp = paintSkinRamp(palette, values.skinTone);
  const outline = values.outline ? outlineColorFor(style, palette, values.skinTone) : -1;
  const cx = dims.pivotX;
  const length = Math.max(2, Math.round(dims.footLen));
  const height = Math.max(2, Math.round(dims.footH));
  grid.ellipse(cx + length * 0.18, dims.pivotY + height * 0.5, length * 0.55, height * 0.5, ramp[2]);
  grid.ellipse(cx + length * 0.18, dims.pivotY + height * 0.5 - 1, length * 0.45, height * 0.35, ramp[3]);
  if (outline >= 0) grid.outline(outline, { diagonal: false });
  return grid;
}

export function createPartGrid(dims) {
  return new Grid(dims.width, dims.height, -1);
}