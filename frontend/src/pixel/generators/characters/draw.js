// Small raster helpers shared by every character part. Shapes are described as
// a half-width per row, which keeps skin, garments and hair on one geometry.
import { Grid } from "../core/pixels.js";
import { RAMP } from "../../character-engine/palette.js";

export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => {
  const v = clamp(t, 0, 1);
  return v * v * (3 - 2 * v);
};
export const bump = (value, center, width) => Math.exp(-(((value - center) / width) ** 2));

// Paint a vertical shape. `side` 0 forces even, symmetric widths; -1 and 1
// round in mirrored directions so left and right limbs are exact reflections.
export function sweep(grid, { cx, y, rows, half, side = 0, shift = null }, paint) {
  for (let row = 0; row < rows; row++) {
    const h = half(row);
    if (!(h > 0)) continue;
    const center = cx + (shift ? shift(row) : 0);
    const width = side === 0 ? 2 * Math.max(1, Math.round(h)) : Math.max(1, Math.round(h * 2));
    const left =
      side === 0
        ? Math.round(center) - width / 2
        : side < 0
          ? Math.floor(center - width / 2)
          : Math.ceil(center - width / 2);
    for (let i = 0; i < width; i++) {
      const color = paint(((i + 0.5) / width) * 2 - 1, row, left + i, y + row, i, width);
      if (color !== undefined && color !== null && color >= 0) grid.set(left + i, y + row, color);
    }
  }
}

export function ellipse(grid, cx, cy, rx, ry, paint) {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const nx = (x + 0.5 - cx) / Math.max(0.5, rx);
      const ny = (y + 0.5 - cy) / Math.max(0.5, ry);
      if (nx * nx + ny * ny > 1) continue;
      const color = typeof paint === "function" ? paint(nx, ny, x, y) : paint;
      if (color !== undefined && color !== null && color >= 0) grid.set(x, y, color);
    }
}

export function polygon(grid, points, paint) {
  const xs = points.map((point) => point[0]);
  const ys = points.map((point) => point[1]);
  const left = Math.min(...xs);
  const right = Math.max(...xs);
  const top = Math.min(...ys);
  const bottom = Math.max(...ys);
  for (let y = Math.floor(top); y <= Math.ceil(bottom); y++)
    for (let x = Math.floor(left); x <= Math.ceil(right); x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      let inside = false;
      for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const [xi, yi] = points[i];
        const [xj, yj] = points[j];
        if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
      }
      if (!inside) continue;
      const nx = ((px - left) / Math.max(1, right - left)) * 2 - 1;
      const ny = ((py - top) / Math.max(1, bottom - top)) * 2 - 1;
      const color = typeof paint === "function" ? paint(nx, ny, x, y) : paint;
      if (color !== undefined && color !== null && color >= 0) grid.set(x, y, color);
    }
}

// Recolour existing pixels only, for prints, seams and cast shadows.
export function onto(grid, x, y, color) {
  if (color >= 0 && grid.get(x, y) >= 0) grid.set(x, y, color);
}

export function ontoRect(grid, x, y, width, height, color) {
  for (let py = Math.round(y); py < Math.round(y) + height; py++)
    for (let px = Math.round(x); px < Math.round(x) + width; px++) onto(grid, px, py, color);
}

// `light` is the rendering's light vector. The glint sits on the corner that
// faces it and the dark corner opposite, whichever way the light comes from.
export function gem(grid, x, y, size, ramp, light = null) {
  if (size <= 1) {
    grid.set(x, y, ramp[RAMP.light]);
    return;
  }
  grid.rect(x, y, size, size, ramp[RAMP.base]);
  if (light?.lightNone) return;
  const fromRight = (light?.lx ?? -1) > 0;
  const fromBelow = (light?.ly ?? -1) > 0;
  const far = size - 1;
  grid.set(x + (fromRight ? far : 0), y + (fromBelow ? far : 0), ramp[RAMP.specular]);
  grid.set(x + (fromRight ? 0 : far), y + (fromBelow ? 0 : far), ramp[RAMP.deep]);
}

const PART_LIMIT = 256;

// Crop to the artwork. The pivot stays inside the part; when it has to move,
// the world anchor moves by the same amount so the drawing does not shift.
export function trimPart(grid, pivotX, pivotY, world) {
  const bounds = grid.bounds();
  if (!bounds) return { grid: new Grid(1, 1, -1), pivotX: 0, pivotY: 0, world: { ...world }, empty: true };
  let { x, y, width, height } = bounds;
  if (width > PART_LIMIT) {
    x = clamp(Math.round(pivotX - PART_LIMIT / 2), x, x + width - PART_LIMIT);
    width = PART_LIMIT;
  }
  height = Math.min(PART_LIMIT, height);
  const nextX = clamp(pivotX - x, 0, width);
  const nextY = clamp(pivotY - y, 0, height);
  return {
    grid: grid.crop(x, y, width, height),
    pivotX: nextX,
    pivotY: nextY,
    world: { x: world.x + (nextX - (pivotX - x)), y: world.y + (nextY - (pivotY - y)) },
    empty: false,
  };
}
