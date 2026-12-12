// Modular object assembly: ordered components, transforms, overlap checks and
// a flattened composite for stamping into other projects.
import { Grid, shiftMask } from "../core/pixels.js";
import { shiftGrid } from "./geometry.js";

export function component({ key, name, grid, parent = null, order = 0, color = null, material = null, allowOverlap = false, visible = true, locked = false }) {
  return {
    key,
    name,
    grid,
    parent,
    order,
    color,
    material,
    allowOverlap,
    visible,
    locked,
  };
}

function transformGrid(grid, { rotation = 0, flipX = false, flipY = false, scale = 1, anchor = null, width, height }) {
  let result = grid;
  if (Math.abs(scale - 1) > 0.001) {
    const nextWidth = Math.max(1, Math.round(width * scale));
    const nextHeight = Math.max(1, Math.round(height * scale));
    result = result.scale(nextWidth, nextHeight);
    const centered = new Grid(width, height, -1);
    centered.blit(
      result,
      Math.round((width - nextWidth) / 2),
      Math.round((height - nextHeight) / 2),
    );
    result = centered;
  }
  if (flipX) result = result.clone().flipX();
  if (flipY) result = result.clone().flipY();
  if (rotation) {
    const pivotX = (anchor?.x ?? 0.5) * width;
    const pivotY = (anchor?.y ?? 0.5) * height;
    result = result.rotate(rotation, { pivotX, pivotY });
  }
  return result;
}

export function renderAssembly(components, options = {}) {
  const {
    width = 64,
    height = 64,
    rotation = 0,
    flipX = false,
    flipY = false,
    scale = 1,
    offsetX = 0,
    offsetY = 0,
    anchor = { x: 0.5, y: 1 },
    pivot = "bottom",
    snapGrid = false,
    snapGround = true,
    tileSize = 8,
    perspective = "front",
  } = options;
  const anchorPoint =
    pivot === "center"
      ? { x: 0.5, y: 0.5 }
      : pivot === "custom"
        ? anchor
        : { x: 0.5, y: 1 };
  const ordered = [...components].sort((a, b) => a.order - b.order);
  const layers = ordered.map((entry) => {
    let grid = entry.visible === false ? new Grid(width, height, -1) : entry.grid;
    grid = transformGrid(grid, {
      rotation,
      flipX,
      flipY,
      scale,
      anchor: anchorPoint,
      width,
      height,
    });
    let dx = Math.round(offsetX);
    let dy = Math.round(offsetY);
    if (snapGrid) {
      dx = Math.round(dx / tileSize) * tileSize;
      dy = Math.round(dy / tileSize) * tileSize;
    }
    const shifted = dx || dy ? shiftGrid(grid, dx, dy) : grid;
    return { ...entry, rendered: shifted };
  });
  const composite = new Grid(width, height, -1);
  for (const layer of layers) composite.composite(layer.rendered);
  if (snapGround) {
    const bounds = composite.bounds();
    if (!bounds.empty) {
      const dy = height - 1 - (bounds.y + bounds.height - 1);
      if (dy) {
        for (const layer of layers)
          layer.rendered = shiftGrid(layer.rendered, 0, dy);
        composite.fill(-1);
        for (const layer of layers) composite.composite(layer.rendered);
      }
    }
  }
  const warnings = validateOverlaps(layers, width, height);
  return {
    width,
    height,
    layers,
    composite,
    warnings,
    anchor: anchorPoint,
    pivot,
    perspective,
  };
}

function validateOverlaps(layers, width, height) {
  const warnings = [];
  for (let i = 0; i < layers.length; i++)
    for (let j = i + 1; j < layers.length; j++) {
      const a = layers[i];
      const b = layers[j];
      if (a.allowOverlap || b.allowOverlap) continue;
      if (a.parent === b.key || b.parent === a.key) continue;
      const maskA = a.rendered.mask();
      const maskB = b.rendered.mask();
      let overlap = 0;
      let areaA = 0;
      let areaB = 0;
      for (let index = 0; index < maskA.length; index++) {
        if (maskA[index]) areaA++;
        if (maskB[index]) areaB++;
        if (maskA[index] && maskB[index]) overlap++;
      }
      const minimum = Math.min(areaA, areaB);
      if (minimum > 0 && overlap / minimum > 0.55)
        warnings.push({
          a: a.name,
          b: b.name,
          overlap,
          ratio: overlap / minimum,
        });
    }
  void width;
  void height;
  return warnings;
}

export function flattenAssembly(assembly) {
  return assembly.composite;
}

export function assemblyLayerSpecs(assembly) {
  return assembly.layers.map((layer) => ({
    key: layer.key,
    name: layer.name,
    pixels: layer.rendered,
    color: layer.color,
    material: layer.material,
    parent: layer.parent,
    order: layer.order,
  }));
}

// Apply a 2D boolean mask pair to two component grids (union/subtract/intersect).
export function booleanGrid(a, b, op = "union") {
  const result = a.clone();
  const maskA = a.mask();
  const maskB = b.mask();
  let mask;
  if (op === "subtract") mask = maskA.map((value, i) => (value && !maskB[i] ? 1 : 0));
  else if (op === "intersect") mask = maskA.map((value, i) => (value && maskB[i] ? 1 : 0));
  else mask = maskA.map((value, i) => (value || maskB[i] ? 1 : 0));
  for (let i = 0; i < result.pixels.length; i++)
    result.pixels[i] = mask[i] ? (a.pixels[i] >= 0 ? a.pixels[i] : b.pixels[i]) : -1;
  return result;
}

export { shiftMask };