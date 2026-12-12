// Parametric 2D silhouettes: the "geometry" layer for procedural props.
import { Grid } from "../core/pixels.js";

const clamp01 = (value) => Math.max(0, Math.min(1, value));

function hash(x, y, seed) {
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function shapeMask(width, height, descriptor = {}) {
  const grid = new Grid(width, height, 0);
  const shape = descriptor.shape || "ellipse";
  if (shape === "ellipse") {
    grid.ellipse(
      descriptor.cx ?? width / 2,
      descriptor.cy ?? height / 2,
      descriptor.rx ?? width / 2,
      descriptor.ry ?? height / 2,
      1,
    );
  } else if (shape === "rect") {
    const radius = Math.max(0, Math.round(descriptor.radius || 0));
    if (radius)
      grid.roundedRect(
        descriptor.x ?? 0,
        descriptor.y ?? 0,
        descriptor.width ?? width,
        descriptor.height ?? height,
        radius,
        1,
      );
    else
      grid.rect(
        descriptor.x ?? 0,
        descriptor.y ?? 0,
        descriptor.width ?? width,
        descriptor.height ?? height,
        1,
      );
  } else if (shape === "triangle") {
    grid.triangle(
      descriptor.x1 ?? width / 2,
      descriptor.y1 ?? 0,
      descriptor.x2 ?? 0,
      descriptor.y2 ?? height,
      descriptor.x3 ?? width,
      descriptor.y3 ?? height,
      1,
    );
  } else if (shape === "polygon") {
    grid.polygon(descriptor.points || [], 1);
  } else if (shape === "capsule") {
    const thickness = Math.max(1, descriptor.thickness ?? 4);
    grid.line(
      descriptor.x1 ?? width / 2,
      descriptor.y1 ?? 0,
      descriptor.x2 ?? width / 2,
      descriptor.y2 ?? height,
      1,
      thickness,
    );
    grid.ellipse(
      descriptor.x1 ?? width / 2,
      descriptor.y1 ?? 0,
      thickness / 2,
      thickness / 2,
      1,
    );
    grid.ellipse(
      descriptor.x2 ?? width / 2,
      descriptor.y2 ?? height,
      thickness / 2,
      thickness / 2,
      1,
    );
  } else if (shape === "blob") {
    const cx = descriptor.cx ?? width / 2;
    const cy = descriptor.cy ?? height / 2;
    const rx = descriptor.rx ?? width / 2;
    const ry = descriptor.ry ?? height / 2;
    const jitter = descriptor.jitter ?? 0.18;
    const roughness = descriptor.roughness ?? 0.2;
    const lobes = descriptor.lobes ?? 9;
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const nx = (x + 0.5 - cx) / Math.max(1, rx);
        const ny = (y + 0.5 - cy) / Math.max(1, ry);
        const angle = Math.atan2(ny, nx);
        const wobble =
          1 +
          (Math.sin(angle * lobes) * 0.5 + 0.5) * jitter +
          (Math.sin(angle * (lobes * 2 + 1) + 1.7) * 0.5 + 0.5) * jitter * 0.45;
        const edge = 1 + (hash(x, y, descriptor.seed || 1) - 0.5) * roughness * 0.25;
        if (nx * nx + ny * ny <= wobble * edge) grid.set(x, y, 1);
      }
  } else if (shape === "cone") {
    const w = descriptor.width ?? width;
    const h = descriptor.height ?? height;
    const x = descriptor.x ?? (width - w) / 2;
    const y = descriptor.y ?? height - h;
    const taper = clamp01(descriptor.taper ?? 1);
    for (let row = 0; row < h; row++) {
      const t = row / Math.max(1, h - 1);
      const rowWidth = Math.max(1, Math.round(w * (1 - taper * (1 - t))));
      grid.rect(x + (w - rowWidth) / 2, y + row, rowWidth, 1, 1);
    }
  } else if (shape === "canopy") {
    const cx = descriptor.cx ?? width / 2;
    const cy = descriptor.cy ?? height / 2;
    const rx = descriptor.rx ?? width / 3;
    const ry = descriptor.ry ?? height / 3;
    const clusters = descriptor.clusters ?? 5;
    const seed = descriptor.seed || 1;
    for (let i = 0; i < clusters; i++) {
      const angle = (i / clusters) * Math.PI * 2;
      const spread = descriptor.spread ?? 0.55;
      const px = cx + Math.cos(angle) * rx * spread;
      const py = cy + Math.sin(angle) * ry * spread * 0.8;
      const r = Math.min(rx, ry) * (0.5 + hash(i, 1, seed) * 0.35);
      grid.ellipse(px, py, r, r * 0.82, 1);
    }
    grid.ellipse(cx, cy, rx, ry, 1);
  } else if (shape === "cluster") {
    const count = descriptor.count ?? 6;
    const cx = descriptor.cx ?? width / 2;
    const cy = descriptor.cy ?? height / 2;
    const radius = descriptor.radius ?? Math.min(width, height) * 0.35;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const distance = radius * (0.35 + hash(i, 2, descriptor.seed || 1) * 0.65);
      grid.ellipse(
        cx + Math.cos(angle) * distance,
        cy + Math.sin(angle) * distance * 0.75,
        radius * 0.42,
        radius * 0.34,
        1,
      );
    }
  }
  return grid.mask();
}

export function deformMask(mask, width, height, options = {}) {
  const {
    taper = 0,
    bulge = 0,
    twist = 0,
    bend = 0,
    thickness = 0,
    symmetry = "none",
    roughness = 0,
    jitter = 0,
    seed = 1,
    axis = "y",
  } = options;
  let current = mask;
  // Taper/bulge/bend are computed by inverse sampling each destination pixel.
  if (taper || bulge || twist || bend) {
    const next = new Uint8Array(current.length);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const t = axis === "y" ? y / Math.max(1, height - 1) : x / Math.max(1, width - 1);
        let sx;
        let sy;
        if (axis === "y") {
          const scale =
            (1 - taper * (1 - t)) *
            (1 + bulge * Math.sin(Math.PI * t));
          sx = Math.round(width / 2 + (x - width / 2) / Math.max(0.15, scale));
          sy = Math.round(y + Math.sin(t * Math.PI) * bend * height * 0.25);
          const angle = (twist * (t - 0.5) * Math.PI) / 2;
          const dx = sx - width / 2;
          const dy = sy - height / 2;
          sx = Math.round(width / 2 + dx * Math.cos(angle) - dy * Math.sin(angle));
          sy = Math.round(height / 2 + dx * Math.sin(angle) + dy * Math.cos(angle));
        } else {
          const scale =
            (1 - taper * (1 - t)) *
            (1 + bulge * Math.sin(Math.PI * t));
          sy = Math.round(height / 2 + (y - height / 2) / Math.max(0.15, scale));
          sx = Math.round(x + Math.sin(t * Math.PI) * bend * width * 0.25);
        }
        if (sx >= 0 && sy >= 0 && sx < width && sy < height)
          next[y * width + x] = current[sy * width + sx];
      }
    current = next;
  }
  if (thickness) {
    const amount = Math.round(Math.abs(thickness));
    for (let pass = 0; pass < amount; pass++) {
      const next = new Uint8Array(current.length);
      const grow = thickness > 0;
      for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
          const index = y * width + x;
          const neighbors = [
            x > 0 ? current[index - 1] : 0,
            x < width - 1 ? current[index + 1] : 0,
            y > 0 ? current[index - width] : 0,
            y < height - 1 ? current[index + width] : 0,
          ];
          next[index] = grow
            ? current[index] || neighbors.some(Boolean)
              ? 1
              : 0
            : current[index] && neighbors.every(Boolean)
              ? 1
              : 0;
        }
      current = next;
    }
  }
  if (roughness || jitter) {
    const noiseMask = new Uint8Array(current.length);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const index = y * width + x;
        const neighborEmpty =
          (x > 0 && !current[index - 1]) ||
          (x < width - 1 && !current[index + 1]) ||
          (y > 0 && !current[index - width]) ||
          (y < height - 1 && !current[index + width]);
        const value = hash(x, y, seed);
        if (current[index] && neighborEmpty && value < roughness * 0.55) continue;
        if (!current[index] && neighborEmpty && value < jitter * 0.6) {
          noiseMask[index] = 1;
          continue;
        }
        noiseMask[index] = current[index];
      }
    current = noiseMask;
  }
  if (symmetry === "bilateral") {
    const half = Math.ceil(width / 2);
    const next = new Uint8Array(current.length);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const mirrored = width - 1 - x;
        next[y * width + x] =
          current[y * width + x] || current[y * width + mirrored] ? 1 : 0;
        void half;
      }
    current = next;
  } else if (symmetry === "radial") {
    const next = new Uint8Array(current.length);
    const cx = width / 2;
    const cy = height / 2;
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const dx = x - cx;
        const dy = y - cy;
        let inside = false;
        for (let turn = 0; turn < 4 && !inside; turn++) {
          const angle = (turn * Math.PI) / 2;
          const sx = Math.round(cx + dx * Math.cos(angle) - dy * Math.sin(angle));
          const sy = Math.round(cy + dx * Math.sin(angle) + dy * Math.cos(angle));
          if (sx >= 0 && sy >= 0 && sx < width && sy < height && current[sy * width + sx])
            inside = true;
        }
        next[y * width + x] = inside ? 1 : 0;
      }
    current = next;
  }
  return current;
}

export function maskToGrid(mask, width, height, color = 0) {
  const grid = new Grid(width, height, -1);
  for (let i = 0; i < mask.length; i++) if (mask[i]) grid.pixels[i] = color;
  return grid;
}

export function gridToMask(grid) {
  return grid.mask();
}

export function silhouetteFromDescriptor(width, height, descriptor, options = {}) {
  const mask = shapeMask(width, height, descriptor);
  return deformMask(mask, width, height, options);
}