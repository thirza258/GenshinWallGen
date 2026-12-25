// Belts, straps, necklaces, bags and other pieces worn over the outfit.
import { RAMP } from "../../character-engine/palette.js";
import { characterRendering, materialTone, occlude, tone } from "../../character-engine/shading.js";
import { Grid } from "../core/pixels.js";
import { drape } from "./capes.js";
import { clamp, ellipse, lerp, onto, polygon } from "./draw.js";
import {
  facing,
  finish,
  knobTone,
  litSide,
  lozenge,
  planeSlot,
  px,
  seamOf,
  slotOf,
  threaded,
} from "./gear-tools.js";
import { armHalf, torsoHalf } from "./proportions.js";

/* -------------------------------------------------------------------------- */
/* Worn accessories                                                           */
/* -------------------------------------------------------------------------- */

const worn = (values) => new Set([values.accessory, values.accessory2].filter((entry) => entry && entry !== "none"));

// First and last painted pixel of a row, or null for an empty one.
function spanOf(grid, y) {
  let left = -1;
  let right = -1;
  for (let x = 0; x < grid.width; x++)
    if (grid.get(x, y) >= 0) {
      if (left < 0) left = x;
      right = x;
    }
  return left < 0 ? null : [left, right];
}

// Rows of contact shadow under something worn, none without light.
const castRows = (rendering, deep) => (rendering.lightNone ? 0 : rendering.contact(Math.max(1, deep)));

// A strap across the body. The edge toward the light is bright, the other one
// dark, and the cloth beside it takes a thin contact shadow.
function strapLine(grid, palette, rendering, from, to, thick, ramp) {
  const rows = Math.max(1, Math.round(to[1] - from[1]));
  const slant = (to[0] - from[0]) / rows;
  const wide = Math.max(1, Math.round(thick * Math.hypot(1, slant)));
  const lit = litSide(rendering);
  const cast = castRows(rendering, wide / 4);
  for (let row = 0; row <= rows; row++) {
    const y = Math.round(from[1]) + row;
    const x = Math.round(from[0] + slant * row);
    for (let i = 0; i < cast; i++) occlude(grid, palette, lit < 0 ? x + wide + i : x - 1 - i, y, 1, 1);
    for (let k = 0; k < wide; k++) {
      const near = lit < 0 ? k : wide - 1 - k;
      let slot = wide < 3 ? RAMP.base : near < wide * 0.3 ? RAMP.light : near >= wide * 0.7 ? RAMP.shadow : RAMP.base;
      if (wide > 4 && near === wide - 1) slot = RAMP.deep;
      onto(grid, x + k, y, ramp[slotOf(rendering, slot)]);
    }
  }
}

// A small metal stud: a bright upper half and a darker lower one.
function stud(grid, x, y, width, height, ramp, rendering) {
  const upper = rendering.ly > 0 ? RAMP.base : RAMP.light;
  for (let row = 0; row < height; row++)
    for (let i = 0; i < width; i++) grid.set(x + i, y + row, ramp[slotOf(rendering, height > 1 && row >= height / 2 ? RAMP.light + RAMP.base - upper : upper)]);
}

// A metal frame with the strap showing through it and a prong across. Below
// four pixels there is no room for the opening.
function buckle(grid, x, y, width, height, ramp, inside, rendering) {
  if (width < 4 || height < 4) return stud(grid, x, y, width, height, ramp, rendering);
  const cap = rendering.level("gearHighlights") ? RAMP.highlight : RAMP.base;
  for (let row = 0; row < height; row++)
    for (let i = 0; i < width; i++) {
      const rim = Math.min(i, row, width - 1 - i, height - 1 - row);
      const thick = Math.min(width, height) > 9 ? 2 : 1;
      if (rim >= thick) {
        const prong = height > 4 && row === Math.floor(height / 2) && i < width - thick;
        grid.set(x + i, y + row, prong ? ramp[slotOf(rendering, RAMP.light)] : inside);
        continue;
      }
      const amount = facing(rendering, ((i + 0.5) / width) * 2 - 1, ((row + 0.5) / height) * 2 - 1);
      grid.set(x + i, y + row, ramp[Math.min(cap, slotOf(rendering, amount > 0.42 ? RAMP.highlight : amount < -0.42 ? RAMP.shadow : RAMP.base))]);
    }
}

// A cut stone: four facets that take the light one after the other, and a glint
// of two pixels on the facet that faces it.
function pendant(grid, x, y, wide, high, ramp, rendering) {
  const cap = rendering.level("gearHighlights") ? RAMP.specular : RAMP.base;
  polygon(grid, [[x, y - high], [x + wide, y - high * 0.1], [x, y + high], [x - wide, y - high * 0.1]], (nx, ny) => {
    // Tiny stones have two facets, or each would be a single pixel.
    const amount = facing(rendering, nx < 0 ? -0.7 : 0.7, wide < 3 ? 0 : ny < -0.1 ? -0.7 : 0.7);
    return ramp[Math.min(cap, slotOf(rendering, amount > 0.6 ? RAMP.highlight : amount > 0.1 ? RAMP.light : amount < -0.6 ? RAMP.shadow : RAMP.base))];
  });
  if (cap === RAMP.specular && wide > 2 && !rendering.flat && !rendering.lightNone) {
    const gx = Math.round(x + litSide(rendering) * wide * 0.36 - 0.5);
    const gy = Math.round(y - high * (rendering.ly > 0 ? -0.3 : 0.36));
    onto(grid, gx, gy, ramp[RAMP.specular]);
    onto(grid, gx, gy + 1, ramp[RAMP.specular]);
  }
}

// Straps, chains and jewellery drawn on the finished top. Bags hang in front of
// skirts and coats, so their bodies come from drawBag as a separate part.
export function paintTorsoAccessories(grid, layout, frame, values, palette, rendering) {
  const items = worn(values);
  if (!items.size) return;
  const ramp = threaded(palette.tones(values.accessoryColor));
  const leather = threaded(palette.fixedRamp("leather"));
  const accent = palette.tones(values.accentColor);
  const back = values.view === "back";
  const face = values.view === "side" ? layout.facing : 0;
  const B = layout.bodyH;
  const { cx, top } = frame;
  const shoulderHalf = torsoHalf(layout, layout.slopeRows / layout.torsoH);
  const strap = px(B * 0.03);
  const fitted = rendering.level("gearFittings") > 0;
  const shiny = rendering.level("gearHighlights") > 0;
  const row = (t) => top + Math.round(layout.torsoH * t);
  if (items.has("satchel")) {
    const flip = back ? -1 : 1;
    const from = [cx - flip * shoulderHalf * 0.62, row(0.04)];
    const to = [cx + flip * layout.hipW * 0.5, row(1.02)];
    strapLine(grid, palette, rendering, from, to, strap, leather);
    if (!back && B > 45) {
      // The buckle that sets the length of the strap sits on the chest.
      const size = px(B * 0.03);
      const y = row(0.52);
      const x = Math.round(lerp(from[0], to[0], (y - from[1]) / (to[1] - from[1])));
      if (fitted && size > 2) buckle(grid, x - 1, y - 1, Math.round(size * 1.6) + 1, size + 2, ramp, leather[RAMP.deep], rendering);
      else stud(grid, x, y, Math.max(2, size), Math.max(2, size), ramp, rendering);
    }
  }
  if (items.has("bag"))
    strapLine(grid, palette, rendering, [cx - shoulderHalf * 0.72, row(0.03)], [cx - layout.hipW * 0.42, row(1.02)], strap, leather);
  if (items.has("belt")) {
    // A broad utility belt with a buckle and two pouches.
    const rows = px(B * 0.05, 2);
    const y0 = row(0.68);
    const cast = castRows(rendering, B * 0.014);
    for (let y = y0; y < y0 + rows + cast; y++) {
      const span = spanOf(grid, y);
      if (!span) continue;
      const wide = span[1] - span[0] + 1;
      for (let x = span[0]; x <= span[1]; x++) {
        if (y >= y0 + rows) {
          occlude(grid, palette, x, y, 1, 1);
          continue;
        }
        // The upper edge of the belt catches the light, the lower one is a line.
        const nx = ((x - span[0] + 0.5) / wide) * 2 - 1;
        const slot = rows < 3 ? RAMP.base : materialTone("leather", rendering, nx * 0.9, 0, x, y);
        if (y === y0 + rows - 1) onto(grid, x, y, leather[seamOf(rendering)]);
        else if (y === y0 && rows > 2 && shiny) onto(grid, x, y, leather[slotOf(rendering, Math.min(RAMP.light, slot + 1))]);
        else onto(grid, x, y, leather[Math.min(shiny ? RAMP.light : RAMP.base, slot)]);
      }
    }
    const center = cx + Math.round(face * layout.waistW * 0.4);
    const pouch = px(B * 0.055, 2);
    const deep = rows + Math.round(pouch * 0.7);
    for (const side of back ? [] : face ? [-face] : [-1, 1]) {
      const x = Math.round(cx + side * layout.waistW * 0.34 - pouch / 2);
      const flap = Math.max(1, Math.round(deep * 0.45));
      for (let i = 0; i < pouch; i++)
        for (let k = 0; k < deep + cast; k++) {
          const y = y0 - 1 + k;
          if (k >= deep) {
            occlude(grid, palette, x + i, y, 1, 1);
            continue;
          }
          const amount = facing(rendering, ((i + 0.5) / pouch) * 2 - 1, k < flap ? -0.4 : 0.2);
          const slot = k === deep - 1 && amount <= 0.34 ? slotOf(rendering, RAMP.shadow) : planeSlot(rendering, amount, 0.34, -0.4);
          onto(grid, x + i, y, leather[k === flap && deep > 4 ? seamOf(rendering) : slot]);
        }
      const pin = Math.max(1, Math.round(B / 70));
      if (pouch > 2) grid.rect(x + Math.floor((pouch - pin) / 2), y0 + flap - 1, pin + (pouch % 2 ? 0 : 1), Math.max(2, pin), ramp[slotOf(rendering, RAMP.light)]);
    }
    if (!back) {
      const half = px(B * 0.034);
      if (half > 1) buckle(grid, center - half, y0 - 1, half * 2, rows + 2, ramp, leather[RAMP.outline], rendering);
      else grid.rect(center - half, y0, half * 2, rows, ramp[RAMP.base]);
    } else {
      // Loops hold the belt at the back; each carries a metal stud.
      const wide = Math.max(2, Math.round(B * 0.03));
      for (const place of layout.waistW > wide * 8 ? [-0.3, 0, 0.3] : [0]) {
        const x = Math.round(cx + place * layout.waistW - wide / 2);
        for (let y = y0 - 1; y <= y0 + rows; y++) {
          const metal = (y > y0 && y < y0 + rows - 1) || rows < 4;
          for (let i = 0; i < wide; i++) onto(grid, x + i, y, metal ? ramp[slotOf(rendering, y === y0 + 1 ? RAMP.light : RAMP.base)] : leather[RAMP.shadow]);
        }
      }
    }
  }
  if (back) return;
  if (items.has("necklace")) {
    const reach = Math.max(2, layout.neckW * 0.72);
    const y0 = row(0.03);
    const drop = Math.max(2, layout.torsoH * 0.24);
    const middle = cx + face * layout.chestW * 0.34;
    const height = (x) => Math.round(y0 + (1 - Math.pow(Math.min(1, Math.abs((x + 0.5 - middle) / reach)), 1.7)) * drop);
    const link = 2 * rendering.unit;
    const linked = B > 34 && shiny;
    for (const side of [-1, 1]) {
      // Both halves are laid from the pendant up, so the links mirror.
      const path = [];
      const start = Math.round(middle) + (side < 0 ? -1 : 0);
      for (let x = start; Math.abs(x + 0.5 - middle) <= reach; x += side)
        for (let y = path.length ? Math.max(height(x), path[path.length - 1][1] - 1) : height(x); y >= height(x); y--) path.push([x, y]);
      if (linked) path.length -= path.length % link;
      path.forEach(([x, y], step) => {
        const slot = !linked ? RAMP.base : Math.floor(step / link) % 2 ? RAMP.shadow : RAMP.highlight;
        for (let k = 0; k < rendering.unit; k++) onto(grid, x, y + k, ramp[slotOf(rendering, slot)]);
      });
    }
    const size = Math.max(1.5, B * 0.038);
    const y = y0 + drop + size;
    const cast = castRows(rendering, B * 0.01);
    if (size > 2) polygon({ set: (x0, y1) => occlude(grid, palette, x0, y1, 1, 1) }, lozenge(middle, y + cast, size * 1.2, size * 1.5, size * 1.7), 0);
    pendant(grid, middle, y, size * 1.2, size * 1.6, ramp, rendering);
    if (fitted && size > 2) {
      // The mount that holds the stone.
      const half = Math.max(1, Math.round(size * 0.4));
      grid.rect(Math.round(middle) - half, Math.round(y - size * 1.6) - 1, half * 2, Math.max(1, Math.round(size * 0.5)), accent[slotOf(rendering, RAMP.light)]);
    }
  }
  if (items.has("brooch")) {
    // Worn on the left lapel, or at the collar when seen from the side.
    const x = Math.round(cx + (face ? face * layout.chestW * 0.28 : -layout.chestW * 0.24));
    const y = row(0.24);
    const size = Math.max(1.8, B * 0.036);
    for (const side of [-1, 1]) {
      const ribbon = [[x, y], [x + side * size * 1.3, y + size * 2.8], [x + side * size * 0.2, y + size * 2.5]];
      polygon(grid, ribbon, accent[slotOf(rendering, side * litSide(rendering) > 0 ? RAMP.base : RAMP.shadow)]);
    }
    const cap = shiny ? RAMP.specular : RAMP.base;
    if (fitted && size > 2.4) {
      // A stone set in a rim of the trim colour. The rim shades the stone.
      const rim = Math.max(1, size * 0.24);
      ellipse(grid, x, y, size + rim, size + rim, (nx, ny) => accent[planeSlot(rendering, facing(rendering, nx, ny), 0.3)]);
      ellipse(grid, x, y, size, size, (nx, ny) => {
        const under = Math.hypot(nx, ny) > 1 - 0.9 / size && facing(rendering, nx, ny) > 0.2;
        return ramp[under ? seamOf(rendering) : knobTone(rendering, nx, ny, cap)];
      });
    } else ellipse(grid, x, y, size, size, (nx, ny) => ramp[knobTone(rendering, nx, ny, cap)]);
    if (shiny && size > 2.4 && !rendering.flat && !rendering.lightNone) {
      const wide = Math.max(2, Math.round(size * 0.5));
      const gx = Math.round(x + rendering.lx * size * 0.4 - wide / 2);
      grid.rect(gx, Math.round(y + rendering.ly * size * 0.45 - wide / 2), wide, Math.max(1, wide - 1), ramp[RAMP.specular]);
    }
  }
}

// The room a part has on the canvas, in its own pixels, with the outline that
// is added around it later already taken off.
function roomFor(layout, values, rendering, cx, y0, worldY) {
  const line = rendering.outline ? rendering.outlineThickness : 0;
  return {
    left: cx - layout.centerX + line,
    right: cx - layout.centerX + layout.canvasW - line,
    bottom: y0 + layout.canvasH - line - worldY,
  };
}

export function drawBag(layout, values, palette, style) {
  const items = worn(values);
  if (!items.has("bag") && !items.has("satchel")) return null;
  const B = layout.bodyH;
  const rendering = characterRendering(values, layout);
  const ramp = threaded(palette.tones(values.accessoryColor));
  const leather = threaded(palette.fixedRamp("leather"));
  const metal = palette.fixedRamp("gold");
  const face = values.view === "side" ? layout.facing : 0;
  const back = values.view === "back";
  const cx = Math.ceil(layout.hipW * 0.6 + B * 0.24) + 6;
  const y0 = 8;
  const grid = new Grid(cx * 2, y0 + Math.ceil(B * 0.34) + 8, -1);
  const lineY = px(B * 0.02);
  const worldY = Math.round(layout.hipY - B * 0.01);
  const room = roomFor(layout, values, rendering, cx, y0, worldY);
  const fitted = rendering.level("gearFittings") > 0;
  const cast = castRows(rendering, B * 0.02);
  const cap = rendering.level("gearHighlights") ? RAMP.light : RAMP.base;
  // Rather a smaller bag than one that is cut off by the edge of the canvas.
  const place = (x, half, top, rows) => {
    const fit = Math.min(half, (room.right - room.left) / 2);
    return { x: clamp(x, room.left + fit, room.right - fit), half: fit, rows: Math.max(2, Math.min(rows, room.bottom - top)) };
  };
  if (items.has("bag")) {
    // A soft rounded shoulder bag in the accessory colour.
    const wanted = Math.max(2.5, B * 0.092);
    const { x, half, rows } = place(cx + (face ? -face * layout.hipW * 0.16 : -(layout.hipW * 0.5 + wanted * 0.35)), wanted, y0, px(B * 0.185, 5));
    const flap = (nx) => rows * 0.46 + (1 - nx * nx) * rows * 0.14;
    drape(rows, () => Math.round(x), (row) => px(half * Math.min(1, 0.78 + (row / rows) * 0.5) * (row > rows * 0.8 ? 0.93 : 1)), (nx, row, px0) => {
      const gap = row + 0.5 - flap(nx);
      const over = gap < 0;
      if (gap >= 0 && gap < 1 && rows > 4) return grid.set(px0, y0 + row, ramp[seamOf(rendering)]);
      let slot = tone(rendering, nx * 0.95, over ? (row / rows) * 1.4 - 0.75 : (row / rows) * 0.9 - 0.4, px0, row, over ? 0.12 : 0);
      if (!over && gap < 1 + cast) slot--;
      // Stitches in pairs follow the edge of the flap.
      if (fitted && rows > 13 && gap < -1.6 && gap >= -2.6 && ((px0 % 5) + 5) % 5 < 2) slot = RAMP.deep;
      return grid.set(px0, y0 + row, ramp[clamp(slotOf(rendering, slot), RAMP.deep, cap)]);
    });
    if (rows > 17 && fitted && !back) {
      // A small pocket on the lower half.
      const wide = Math.round(half * 0.62);
      const from = y0 + Math.round(rows * 0.76);
      for (let i = -wide; i < wide; i++) onto(grid, Math.round(x) + i, from, ramp[seamOf(rendering)]);
      for (const side of [-wide, wide - 1]) for (let k = 0; k < rows * 0.14; k++) onto(grid, Math.round(x) + side, from + k, ramp[seamOf(rendering)]);
    }
    if (rows > 13 && rendering.level("gearInlay")) {
      // A small lozenge in the trim colour marks the flap.
      const accent = palette.tones(values.accentColor);
      polygon(grid, lozenge(Math.round(x), y0 + rows * 0.26, rows * 0.11, rows * 0.143),
        (nx) => accent[slotOf(rendering, nx * litSide(rendering) > 0 ? RAMP.light : RAMP.base)]);
    }
    if (!back) {
      const size = px(B * 0.03);
      const gx = Math.round(x) - Math.round(size / 2);
      const gy = y0 + Math.round(flap(0)) - Math.max(1, Math.round(size * 0.6));
      if (fitted && size > 2) buckle(grid, gx, gy, size + (size % 2), size + 1, metal, ramp[RAMP.deep], rendering);
      else stud(grid, gx, gy, Math.max(2, size), size, metal, rendering);
    }
  }
  if (items.has("satchel")) {
    // A boxy leather case; the accessory colour covers its flap and buckles.
    const wanted = Math.max(3, B * 0.105);
    const top = y0 + lineY;
    const { x: middle, half, rows } = place(cx + (face ? face * layout.hipW * 0.1 : (back ? -1 : 1) * (layout.hipW * 0.5 + wanted * 0.2)), wanted, top, px(B * 0.15, 5));
    const x = Math.round(middle);
    const flap = Math.round(rows * 0.62);
    const corner = rows > 8 ? Math.max(1, Math.round(rows * 0.12)) : 0;
    drape(rows, () => x, () => px(half), (nx, row, px0, i, width) => {
      const edge = Math.min(i, width - 1 - i);
      // The lower corners of the flap are rounded off and show the case.
      const over = row < flap - Math.max(0, corner - edge);
      if (over) {
        const lower = row === flap - 1 - Math.max(0, corner - edge);
        const lift = tone(rendering, nx * 0.9, row === 0 ? -0.9 : 0, px0, row, row === 0 ? 0.2 : 0);
        return grid.set(px0, top + row, ramp[lower && rows > 4 ? seamOf(rendering) : Math.min(cap, slotOf(rendering, lift))]);
      }
      let slot = tone(rendering, nx * 0.95, 0.2, px0, row);
      if (row < flap + cast) slot--;
      if (row === rows - 1 && rows > 6) slot = RAMP.shadow;
      return grid.set(px0, top + row, leather[clamp(slotOf(rendering, slot), RAMP.deep, cap)]);
    });
    if (rows > 9 && rendering.level("gearInlay"))
      // Metal guards protect the lower corners.
      for (const side of [-1, 1]) {
        const color = metal[slotOf(rendering, side * litSide(rendering) > 0 ? RAMP.light : RAMP.base)];
        const from = side < 0 ? x - px(half) : x + px(half) - 1;
        const size = Math.round(rows * 0.26);
        for (let k = 0; k < size; k++) for (let i = 0; i < size - k; i++) onto(grid, from - side * i, top + rows - 1 - k, color);
      }
    for (const side of back ? [] : [-1, 1]) {
      const wide = px(B * 0.024);
      const bx = side < 0 ? x - Math.round(half * 0.5) - Math.floor(wide / 2) : x + Math.round(half * 0.5) - Math.ceil(wide / 2);
      const from = top + Math.max(1, Math.round(flap * 0.34));
      const to = Math.min(top + rows - 1, top + flap + Math.round(rows * 0.14));
      if (fitted && rows > 6) {
        // Leather tongues run over the flap into their buckles.
        for (let i = 0; i < wide; i++) {
          const lit = wide > 1 && (i === 0) === (litSide(rendering) < 0);
          for (let y = from; y < to; y++) onto(grid, bx + i, y, leather[slotOf(rendering, lit ? RAMP.light : RAMP.shadow)]);
        }
        const size = Math.max(2, wide + 1);
        buckle(grid, bx - Math.floor((size - wide) / 2), top + flap - Math.ceil(size / 2), size, size, metal, leather[RAMP.deep], rendering);
      } else grid.rect(bx, top + flap - px(B * 0.03), wide, px(B * 0.05, 2), metal[slotOf(rendering, RAMP.light)]);
    }
  }
  return finish(grid, palette, values, style, cx, y0, { x: layout.centerX, y: worldY }, { rendering });
}

export function paintArmAccessories(grid, layout, frame, values, palette, rendering) {
  if (frame.segment !== "upper") return;
  const items = worn(values);
  if (!items.size) return;
  // Asymmetry is the point: only the leading arm wears the piece.
  const chosen = values.view === "side" ? layout.arm[frame.side].near : frame.side === "left";
  if (!chosen) return;
  const ramp = palette.tones(values.accessoryColor);
  const accent = palette.tones(values.accentColor);
  const B = layout.bodyH;
  const cap = rendering.level("gearHighlights") ? RAMP.highlight : RAMP.base;
  if (items.has("armband")) {
    const rows = px(B * 0.07, 3);
    const y0 = frame.top + Math.round(frame.length * 0.34);
    const cast = castRows(rendering, B * 0.012);
    for (let y = y0; y < y0 + rows; y++) {
      const span = spanOf(grid, y);
      if (!span) continue;
      const [left, right] = span;
      const edge = y === y0 || y === y0 + rows - 1;
      const width = right - left + 1;
      for (let x = left - 1; x <= right + 1; x++) {
        const nx = ((x - left + 0.5) / width) * 2 - 1;
        const slot = Math.min(cap, slotOf(rendering, tone(rendering, clamp(nx, -1, 1), 0, x, y)));
        const line = rows > 7 && (y === y0 + 2 || y === y0 + rows - 3) && rendering.level("gearRelief");
        grid.set(x, y, edge && rows > 4 ? accent[slot] : ramp[line ? Math.max(RAMP.deep, slot - 1) : slot]);
      }
      // A lozenge marks the front of the band.
      const gap = Math.abs(y - y0 - (rows - 1) / 2) / (rows / 2 - 1);
      if (edge || rows < 5 || gap >= 1) continue;
      const mark = Math.max(1, Math.round(width * 0.26 * (1 - gap)));
      const middle = Math.round((left + right + 1) / 2);
      for (let i = -mark; i < mark; i++) grid.set(middle + i, y, accent[slotOf(rendering, i * litSide(rendering) >= 0 ? RAMP.highlight : RAMP.base)]);
    }
    if (rows > 3) {
      const span = spanOf(grid, y0 + rows);
      if (span) occlude(grid, palette, span[0], y0 + rows, span[1] - span[0] + 1, cast);
    }
  }
  if (items.has("shoulder-pad")) {
    const half = armHalf(layout, frame.side, 0.1);
    const rx = Math.max(3.4, half * 1.75 + B * 0.014);
    const ry = Math.max(3, half * 1.6);
    const x = frame.cx + frame.sign * half * 0.22;
    const y = frame.top + half * 0.1;
    const rim = Math.max(1.1, B * 0.016);
    // Overlapping plates: lower lames first, then the dome with its trimmed rim.
    const plate = (cy, wide, high, cut, dome) => ellipse(grid, x, cy, wide, high, (nx, ny, x0, y0) => {
      if (ny > cut) return -1;
      const gap = (cut - ny) * high;
      if (gap < rim) return accent[Math.min(cap, planeSlot(rendering, facing(rendering, nx, -0.1), 0.3, -0.36))];
      // An engraved line runs inside the rim of the dome.
      if (dome && rx > 8 && gap >= rim + 1.5 && gap < rim + 2.5 && rendering.level("gearRelief")) return ramp[seamOf(rendering)];
      // Small plates are smooth; only a large dome has room for a mirror line.
      const slot = dome && rx > 12 ? materialTone("metal", rendering, nx * 0.9, ny, x0, y0) : tone(rendering, nx, dome ? ny : -0.1, x0, y0, dome ? 0.1 : 0);
      return ramp[Math.min(cap, slotOf(rendering, slot))];
    });
    const lames = ry > 15 ? 2 : ry > 4 ? 1 : 0;
    for (let i = lames; i > 0; i--) {
      plate(y + ry * 0.5 * i, rx * (1 - 0.1 * i), ry * 0.86, 0.6 - (i - 1) * 0.08, false);
      // The plate above keeps the light off the top of the next one.
      const cast = castRows(rendering, B * 0.014);
      const from = Math.round(y + ry * (i > 1 ? 0.5 + 0.86 * 0.6 : 0.36));
      for (let k = 0; k < cast; k++) {
        const span = spanOf(grid, from + k);
        if (span) occlude(grid, palette, span[0], from + k, span[1] - span[0] + 1, 1);
      }
    }
    plate(y, rx, ry, 0.36, true);
    if (rx > 7 && rendering.level("gearFittings")) {
      // Rivets sit in pairs of pixels along the rim.
      for (const place of [-0.62, 0.62]) {
        const bx = Math.round(x + place * rx - 1);
        const by = Math.round(y + ry * 0.36 - rim - 2);
        for (let i = 0; i < 2; i++) onto(grid, bx + i, by, accent[slotOf(rendering, RAMP.light)]);
      }
    }
    if (rx > 8 && rendering.level("gearInlay")) pendant(grid, Math.round(x), y - ry * 0.4, rx * 0.2, ry * 0.26, accent, rendering);
    else if (rx > 4) stud(grid, Math.round(x) - rendering.unit, Math.round(y - ry * 0.55), 2 * rendering.unit, 2 * rendering.unit, accent, rendering);
  }
}
