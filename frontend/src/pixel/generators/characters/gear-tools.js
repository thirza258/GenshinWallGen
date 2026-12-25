// Shapes and surfaces that weapons, capes, wings and accessories share.
import { RAMP } from "../../character-engine/palette.js";
import { finishOutline, refineClusters, refineContour } from "../../character-engine/shading.js";
import { clamp, lerp, trimPart } from "./draw.js";

// Suggested stacking for the rig. A gripped weapon sits just under the arm, so
// the fingers close over the handle. The back view turns the figure around, so
// everything worn on the back moves in front of the body.
export const GEAR_Z = {
  wings: { front: 2, side: 2, back: 28 },
  tail: { front: 1, side: 1, back: 27 },
  cape: { front: 3, side: 3, back: 25 },
  mantle: { front: 26, side: 26, back: 26 },
  bag: { front: 23, side: 25, back: 23 },
  aura: { front: 36, side: 36, back: 36 },
};

export const gearZ = (part, view = "front") => GEAR_Z[part][view] ?? GEAR_Z[part].front;

// The part format ends at 256 px, so long gear stops growing on huge canvases.
export const LIMIT = 250;

export const px = (value, min = 1) => Math.max(min, Math.round(value));

/* -------------------------------------------------------------------------- */
/* Shared painting rules                                                      */
/* -------------------------------------------------------------------------- */

// Slots picked by hand obey the same limits as toned ones: flat shading has one
// shadow and no shine, and without light only construction lines remain.
export function slotOf(rendering, slot) {
  if (rendering.lightNone) return RAMP.base;
  if (rendering.flat) return slot < RAMP.base ? RAMP.shadow : RAMP.base;
  return clamp(slot, RAMP.deep, RAMP.specular);
}

// Seams, grooves and laps separate two pieces, so they stay in every light.
export const seamOf = (rendering) => (rendering.flat || rendering.lightNone ? RAMP.shadow : RAMP.deep);

// How far a surface turns toward the light, on the scale `tone` uses.
export const facing = (rendering, nx, ny = 0) => rendering.lx * nx + rendering.ly * ny * 0.75;

// The side that catches the light: -1 left, 1 right. Light from straight above
// still needs one, or a symmetric blade would lose its ridge.
export const litSide = (rendering) => (rendering.lightFromLeft ? -1 : 1);

// A small rounded solid. Its glint and its shadow each span at least two pixels.
export function knobTone(rendering, nx, ny, cap = RAMP.specular) {
  const amount = facing(rendering, nx, ny);
  return Math.min(cap, slotOf(rendering, amount > 0.62 ? RAMP.highlight : amount > 0.4 ? RAMP.light : amount < -0.34 ? RAMP.shadow : RAMP.base));
}

// A flat face that turns `amount` toward the light: lit, plain or shaded.
export const planeSlot = (rendering, amount, lit, dark = -lit) =>
  slotOf(rendering, amount > lit ? RAMP.light : amount < dark ? RAMP.shadow : RAMP.base);

export const lozenge = (x, y, wide, up, down = up) => [[x, y - up], [x + wide, y], [x, y + down], [x - wide, y]];

// Lines need a darker ink where a strict palette gives a material none.
export function threaded(ramp) {
  if (!ramp || ramp[RAMP.deep] !== ramp[RAMP.base]) return ramp;
  return ramp.map((color, slot) => (slot === RAMP.deep ? ramp[RAMP.outline] : color));
}

const alike = (palette, a, b) => {
  const first = palette.slots?.get(a);
  const second = palette.slots?.get(b);
  return !first || !second || first.ramp === second.ramp;
};

// No shade of a material stands alone: a pixel without an equal neighbour takes
// the colour it touches most. Only colours change, never the silhouette. With
// `inside`, the check covers just the contour that was added around it.
export function settle(grid, palette, inside = null) {
  const { width, height, pixels, accents } = grid;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const cell = y * width + x;
      const color = pixels[cell];
      if (color < 0 || accents?.has(cell) || (inside && inside[cell] >= 0)) continue;
      let votes = null;
      let alone = true;
      for (let dy = -1; dy <= 1 && alone; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          if ((!dx && !dy) || x + dx < 0 || y + dy < 0 || x + dx >= width || y + dy >= height) continue;
          const next = cell + dy * width + dx;
          const other = pixels[next];
          if (other < 0) continue;
          if (other === color) {
            alone = false;
            break;
          }
          if (inside ? inside[next] < 0 : (!dx || !dy) && alike(palette, color, other)) (votes ||= []).push(other);
        }
      if (!alone || !votes) continue;
      let best = votes[0];
      let most = 0;
      for (const vote of votes) {
        const count = votes.filter((entry) => entry === vote).length;
        if (count > most) [best, most] = [vote, count];
      }
      pixels[cell] = best;
    }
}

// Cleans, outlines and crops a finished drawing. A simplified contour shaves
// every pixel with fewer than three neighbours, which is all that a shaft or a
// cord consists of at small sizes, so `thin` parts keep the gentler pass.
export function finish(grid, palette, values, style, pivotX, pivotY, world, { rendering, thin = false, after = null } = {}) {
  refineContour(grid, thin ? Math.max(1, rendering.contour) : rendering.contour);
  refineClusters(grid, palette, rendering.clusterLimit);
  settle(grid, palette);
  const inside = grid.pixels.slice();
  finishOutline(grid, palette, values, style);
  settle(grid, palette, inside);
  after?.(grid);
  const part = trimPart(grid, pivotX, pivotY, world);
  if (part.empty) return null;
  return { grid: part.grid, pivotX: part.pivotX, pivotY: part.pivotY, world: part.world };
}

export function bezier(points, t) {
  let list = points;
  while (list.length > 1) {
    const next = [];
    for (let i = 1; i < list.length; i++)
      next.push([lerp(list[i - 1][0], list[i][0], t), lerp(list[i - 1][1], list[i][1], t)]);
    list = next;
  }
  return list[0];
}

// A tapered stroke. Each pixel takes the closest point on the curve, so the
// painter receives a true surface normal and the shading follows every bend.
// `side` is the distance from the centre line, negative on the left of the path.
export function stroke(grid, points, radius, paint, samples = 48) {
  const path = Array.from({ length: samples + 1 }, (_, i) => {
    const t = i / samples;
    const [x, y] = bezier(points, t);
    return { x, y, t, r: radius(t) };
  });
  const reach = Math.max(...path.map((point) => point.r)) + 1;
  const left = Math.floor(Math.min(...path.map((point) => point.x)) - reach);
  const right = Math.ceil(Math.max(...path.map((point) => point.x)) + reach);
  const top = Math.floor(Math.min(...path.map((point) => point.y)) - reach);
  const bottom = Math.ceil(Math.max(...path.map((point) => point.y)) + reach);
  const width = right - left + 1;
  // Every point claims the disc it covers and the nearest claim wins, which
  // visits far fewer pixels than asking each pixel for its nearest point.
  const gaps = new Float64Array(width * (bottom - top + 1)).fill(Infinity);
  const owners = new Int16Array(gaps.length).fill(-1);
  path.forEach((point, index) => {
    if (point.r <= 0) return;
    for (let y = Math.floor(point.y - point.r - 0.5); y <= Math.ceil(point.y + point.r); y++)
      for (let x = Math.floor(point.x - point.r - 0.5); x <= Math.ceil(point.x + point.r); x++) {
        const gap = Math.hypot(x + 0.5 - point.x, y + 0.5 - point.y) - point.r;
        const cell = (y - top) * width + x - left;
        if (gap > 0 || gap >= gaps[cell]) continue;
        gaps[cell] = gap;
        owners[cell] = index;
      }
  });
  for (let cell = 0; cell < owners.length; cell++) {
    if (owners[cell] < 0) continue;
    const index = owners[cell];
    const point = path[index];
    const x = (cell % width) + left;
    const y = Math.floor(cell / width) + top;
    const nx = (x + 0.5 - point.x) / point.r;
    const ny = (y + 0.5 - point.y) / point.r;
    const from = path[Math.max(0, index - 1)];
    const to = path[Math.min(samples, index + 1)];
    const side = ((to.x - from.x) * ny - (to.y - from.y) * nx) / (Math.hypot(to.x - from.x, to.y - from.y) || 1);
    const color = paint(nx, ny, point.t, x, y, side);
    if (color !== undefined && color !== null && color >= 0) grid.set(x, y, color);
  }
}
