// Cloth around an arm or a leg. The limb is one shape across both segments, so
// folds, rings and patches continue over the elbow and the knee.
import { RAMP } from "../../character-engine/palette.js";
import { clothLayer, columnAt, fold, seam, stitch, trace } from "./cloth.js";

// ---------------------------------------------------------------------------
// Limbs
// ---------------------------------------------------------------------------

// Cloth on a limb is looked up in rows of the whole limb, so shade, print and
// weave run on across the elbow and the knee.
export const limbLayer = (grid, frame, rendering, options) => clothLayer(grid, rendering, { cx: frame.cx, top: frame.top - frame.start, ...options });

export const limbRow = (frame, s) => frame.top + Math.round(s * frame.total) - frame.start;

export const onSegment = (frame, y) => y >= frame.top && y < frame.top + frame.length;

// Tight cloth is the contour of a limb. Where rounding leaves a column of skin
// or of another garment beside it, that column goes.
export function hug({ width, height, pixels }, layer) {
  for (let y = 0; y < height; y++) {
    const start = y * width;
    const end = start + width;
    let left = start;
    let right = end - 1;
    while (left < end && !layer.owns(left)) left++;
    if (left === end) continue;
    while (!layer.owns(right)) right--;
    pixels.fill(-1, start, left);
    pixels.fill(-1, right + 1, end);
  }
}

// The column on one side of a limb. `side` is 1 for the outer edge.
export const limbX = (frame, side, distance) => columnAt(frame.cx, frame.sign * side * distance);

// A line around a limb, bent like a ring on a cylinder. `share` shortens it.
export function ring(layer, frame, y, half, steps = 1, sag = 0.14, share = 1) {
  const cells = [];
  if (!onSegment(frame, y)) return cells;
  const reach = Math.ceil(half * share);
  for (let x = frame.cx - reach; x < frame.cx + reach; x++) {
    const nx = (x + 0.5 - frame.cx) / half;
    const row = y + Math.round(Math.max(0, 1 - nx * nx) * half * sag);
    cells.push([x, row]);
    // An edge only catches light where the limb is not turned away from it.
    if (steps > 0 || layer.slot(x, row) >= RAMP.base) layer.step(x, row, -steps);
  }
  return cells;
}

// A coloured line around a limb. It stops short of the contour, so the outline
// keeps the colour of the piece.
export function girth(layer, frame, y, half, ramp, steps = 0) {
  if (!onSegment(frame, y)) return;
  const reach = Math.ceil(half) + 1;
  let left = frame.cx - reach;
  let right = frame.cx + reach;
  while (left < right && !layer.has(left, y)) left++;
  while (left < right && !layer.has(right, y)) right--;
  const inset = right - left >= 4 ? 1 : 0;
  for (let x = left + inset; x <= right - inset; x++) layer.paintOver(x, y, ramp, steps);
}

// A fold on a limb that starts at its inner (-1) or outer (1) edge. Limbs are
// cut at the joint, so folds that would start on the other half are left out.
export function limbFold(layer, rendering, frame, s, side, half, slope, share, width, crest) {
  const y = limbRow(frame, s);
  if (onSegment(frame, y)) fold(layer, rendering, limbX(frame, side, half(s) - 0.6), y, -side * frame.sign, slope, Math.max(2, half(s) * 2 * share), width, crest);
}

// A long plate is engraved with a line inside its edges. The richest drawings lay
// a lozenge of coloured metal into the middle, a shape that survives rotation.
const LOZENGES = [[".A.", "AAA", "ALA", "AAA", ".A."], ["..A..", "..A..", ".AAA.", ".ALA.", "AALAA", "AALAA", ".ALA.", ".AAA.", "..A..", "..A.."]];

export function engrave(layer, frame, rendering, half, from, to, ramp) {
  if (rendering.level("gearRelief")) {
    for (const side of [-1, 1]) seam(layer, along(frame, half, [[side * 0.62, from], [side * 0.62, to]]));
    for (const s of [from, to]) ring(layer, frame, limbRow(frame, s), half(s), 1, 0.14, 0.62);
  }
  if (rendering.level("gearInlay")) lozenge(layer, frame, rendering, (from + to) / 2, ramp);
}

export function lozenge(layer, frame, rendering, s, ramp) {
  const map = LOZENGES[rendering.unit > 1 ? 1 : 0];
  const left = Math.round(frame.cx - map[0].length / 2);
  const top = Math.round(limbRow(frame, s) - (map.length - 1) / 2);
  map.forEach((row, j) => {
    if (onSegment(frame, top + j)) [...row].forEach((mark, i) => mark !== "." && layer.paintOver(left + i, top + j, ramp, mark === "L" ? 1 : 0));
  });
}

// A patch sewn over a joint. The halves of the limb each draw their part of it.
export function patch(layer, frame, rendering, half, from, to) {
  if (!rendering.level("stitching")) return;
  const row = (s, at) => ring(layer, frame, limbRow(frame, s) + at, half(s), 0, 0, 0.66);
  for (let y = limbRow(frame, from); y <= limbRow(frame, to); y++) row((y - frame.top + frame.start) / frame.total, 0);
  for (const side of [-1, 1]) {
    const edge = along(frame, half, [[side * 0.66, from], [side * 0.66, to]]);
    seam(layer, edge);
    stitch(layer, rendering, edge, -side * frame.sign * 2, 0, true);
  }
  for (const [s, inward] of [[from, 2], [to, -2]]) {
    const edge = ring(layer, frame, limbRow(frame, s), half(s), 1, 0, 0.66);
    stitch(layer, rendering, edge, 0, inward, true);
  }
}

// The cells of a line along a limb. Each point gives a share of the half-width,
// positive towards the outer side, and a place along the whole limb. Both halves
// of the limb draw their piece of the same line, so it runs on over the joint.
export function along(frame, half, points) {
  const line = trace(points.map(([share, s]) => [limbX(frame, Math.sign(share) || 1, Math.abs(share) * half(s)), limbRow(frame, s)]));
  return line.filter(([, y], i) => onSegment(frame, y) && (!i || line[i - 1][0] !== line[i][0] || line[i - 1][1] !== y));
}
