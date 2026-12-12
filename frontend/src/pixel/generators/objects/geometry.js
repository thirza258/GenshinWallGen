// 2D boolean geometry for silhouettes and modular masks.
import { Grid, maskIntersect, maskSubtract, maskUnion, shiftMask } from "../core/pixels.js";

export function unionMasks(...masks) {
  return maskUnion(...masks);
}

export function subtractMasks(base, ...masks) {
  return maskSubtract(base, ...masks);
}

export function intersectMasks(...masks) {
  return maskIntersect(...masks);
}

export function applyBoolean(mask, operations = [], width, height) {
  let current = mask;
  for (const operation of operations) {
    const other = operation.mask || operation;
    if (operation.op === "subtract")
      current = maskSubtract(current, other, ...(operation.masks || []));
    else if (operation.op === "intersect")
      current = maskIntersect(current, other, ...(operation.masks || []));
    else current = maskUnion(current, other, ...(operation.masks || []));
    void width;
    void height;
  }
  return current;
}

export function dilateMask(mask, width, height, amount = 1) {
  let current = mask;
  for (let pass = 0; pass < amount; pass++) {
    const next = new Uint8Array(current.length);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const index = y * width + x;
        next[index] =
          current[index] ||
          (x > 0 && current[index - 1]) ||
          (x < width - 1 && current[index + 1]) ||
          (y > 0 && current[index - width]) ||
          (y < height - 1 && current[index + width])
            ? 1
            : 0;
      }
    current = next;
  }
  return current;
}

export function erodeMask(mask, width, height, amount = 1) {
  let current = mask;
  for (let pass = 0; pass < amount; pass++) {
    const next = new Uint8Array(current.length);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const index = y * width + x;
        next[index] =
          current[index] &&
          (x === 0 || current[index - 1]) &&
          (x === width - 1 || current[index + 1]) &&
          (y === 0 || current[index - width]) &&
          (y === height - 1 || current[index + width])
            ? 1
            : 0;
      }
    current = next;
  }
  return current;
}

export function shiftGrid(grid, dx, dy, { wrap = false, fill = -1 } = {}) {
  const result = new Grid(grid.width, grid.height, fill);
  for (let y = 0; y < grid.height; y++)
    for (let x = 0; x < grid.width; x++) {
      let sx = x - dx;
      let sy = y - dy;
      if (wrap) {
        sx = ((sx % grid.width) + grid.width) % grid.width;
        sy = ((sy % grid.height) + grid.height) % grid.height;
      }
      result.set(x, y, grid.get(sx, sy));
    }
  return result;
}

export function maskFromGrid(grid, predicate = (color) => color >= 0) {
  return grid.mask(predicate);
}

export function rotateMask(mask, width, height, degrees) {
  const grid = new Grid(width, height, 0);
  for (let i = 0; i < mask.length; i++) if (mask[i]) grid.pixels[i] = 1;
  const rotated = grid.rotate(degrees, { fill: 0 });
  return rotated.mask((color) => color > 0);
}

export function symmetricMask(mask, width, height, mode = "bilateral") {
  if (mode === "bilateral") {
    const next = new Uint8Array(mask.length);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++)
        next[y * width + x] =
          mask[y * width + x] || mask[y * width + (width - 1 - x)] ? 1 : 0;
    return next;
  }
  if (mode === "radial") {
    const next = new Uint8Array(mask.length);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const dx = x - width / 2;
        const dy = y - height / 2;
        let active = false;
        for (let i = 0; i < 4 && !active; i++) {
          const angle = (i * Math.PI) / 2;
          const sx = Math.round(width / 2 + dx * Math.cos(angle) - dy * Math.sin(angle));
          const sy = Math.round(height / 2 + dx * Math.sin(angle) + dy * Math.cos(angle));
          if (sx >= 0 && sy >= 0 && sx < width && sy < height && mask[sy * width + sx])
            active = true;
        }
        next[y * width + x] = active ? 1 : 0;
      }
    return next;
  }
  return mask;
}

export function maskOverlap(a, b) {
  let count = 0;
  for (let i = 0; i < a.length; i++) if (a[i] && b[i]) count++;
  return count;
}

export { shiftMask };