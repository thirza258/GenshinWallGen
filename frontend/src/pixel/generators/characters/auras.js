// Magical effects around the figure.
import { RAMP } from "../../character-engine/palette.js";
import { characterRendering, finishOutline } from "../../character-engine/shading.js";
import { Grid } from "../core/pixels.js";
import { createRandom } from "../core/seed.js";
import { bump, clamp, ellipse, lerp, polygon, sweep, trimPart } from "./draw.js";
import { facing, LIMIT, settle, slotOf, stroke } from "./gear-tools.js";
import { gearScale, handAt, REACH_UP, solveStance } from "./weapons.js";

/* -------------------------------------------------------------------------- */
/* Auras                                                                      */
/* -------------------------------------------------------------------------- */

// A four-point star with a bright heart. Every shade spans at least two pixels,
// so even the smallest star stays one shape instead of a few loose dots.
function spark(grid, x, y, size, ramp) {
  x = Math.round(x);
  y = Math.round(y);
  const put = (dx, dy, slot) => grid.set(x + dx, y + dy, ramp[slot]);
  if (size < 1) {
    put(0, 0, RAMP.light);
    put(0, 1, RAMP.light);
    return;
  }
  const limit = Math.pow(size + 0.35, 0.62);
  const heart = Math.max(1, Math.round(size * 0.22));
  for (let dy = -size; dy <= size; dy++)
    for (let dx = -size; dx <= size; dx++) {
      const far = Math.max(Math.abs(dx), Math.abs(dy));
      const axis = !dx || !dy;
      if (axis ? false : size < 4 || Math.pow(Math.abs(dx), 0.62) + Math.pow(Math.abs(dy), 0.62) > limit) continue;
      if (size < 3) put(dx, dy, size < 2 ? RAMP.light : dy ? RAMP.base : RAMP.highlight);
      else if (far <= heart && (axis || size === 4)) put(dx, dy, RAMP.specular);
      else put(dx, dy, far > size * 0.55 || size < 5 ? RAMP.base : RAMP.light);
    }
  // The middle size stands upright: its short arms belong to the heart.
  if (size === 2) for (const side of [-2, 2]) grid.set(x + side, y, -1);
}

// One continuous zigzag: a wide coloured glow under a thin hot core. Both ends
// run out into the bare core, and a fork leaves the bolt at one of the kinks.
function bolt(grid, rng, from, to, swing, thick, ramp, fork = 0) {
  const steps = 4;
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const length = Math.hypot(dx, dy) || 1;
  const normal = [-dy / length, dx / length];
  const path = [from];
  const first = rng.chance(0.5) ? 1 : -1;
  for (let i = 1; i < steps; i++) {
    const offset = first * (i % 2 ? 1 : -1) * swing * rng.float(0.75, 1.1);
    // Kinks double back a little, which separates lightning from a wavy line.
    const t = (i + (i % 2 ? 0.28 : -0.28)) / steps;
    path.push([from[0] + dx * t + normal[0] * offset, from[1] + dy * t + normal[1] * offset]);
  }
  path.push(to);
  const line = (points, slot, width) => {
    for (let i = 1; i < points.length; i++) grid.line(points[i - 1][0], points[i - 1][1], points[i][0], points[i][1], ramp[slot], width);
  };
  const part = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
  const middle = [part(path[0], path[1], 0.4), ...path.slice(1, -1), part(path[steps], path[steps - 1], 0.45)];
  const kink = path[2];
  const away = Math.sign(kink[0] - path[1][0]) || 1;
  const twig = [kink, [kink[0] + away * swing * 0.9, kink[1] + swing * 0.7], [kink[0] + away * swing * 0.8, kink[1] + swing * 1.7]];
  return {
    // On small sprites a full rim would read as a hollow tube.
    glow: () => (swing < 4 ? line(path.map(([x, y]) => [x + 1, y]), RAMP.base, thick) : line(middle, RAMP.base, thick + 2)),
    core: () => {
      if (fork) line(fork > 1 ? twig : twig.slice(0, 2), RAMP.light, 1);
      line(path, RAMP.specular, thick);
    },
  };
}

// Half the width of the head or blade of a held item, as a share of body height.
const HALF_WIDTH = { sword: 0.034, dagger: 0.034, staff: 0.1, wand: 0.1, bow: 0.1, shield: 0.2, spear: 0.045, axe: 0.13, tome: 0.15, orb: 0.13 };

// The space a held weapon takes in the standing pose, in canvas pixels.
function weaponZone(values, layout) {
  if (!values.weapon || values.weapon === "none") return null;
  const { hand, upper, fore } = solveStance(values, layout);
  const at = handAt(layout, hand, upper, fore);
  const B = gearScale(layout);
  const sideView = values.view === "side";
  const out = sideView ? layout.facing : hand === "left" ? -1 : 1;
  const x = sideView ? layout.centerX + out * at.out : layout.arm[hand].x + out * at.out;
  const half = Math.max(3, HALF_WIDTH[values.weapon] * B + 2);
  return { x, half, top: at.y - REACH_UP[values.weapon] * B - 1, bottom: at.y + (values.weapon === "shield" ? B * 0.3 : 3) };
}

// Small sprites have no pixels to spare for an effect, so it is set by hand: a
// few connected marks in the free corners around the figure. `room` says which
// boxes are free; every kind keeps its own mark and its own places.
const SMALL_BOLT = [["..h", ".h.", "hhh", ".h.", "h.."], ["..bhh", ".bhh.", "bhhhh", "..bhh", ".bhh.", "bhh.."]];

const SMALL_FLAME = [["b.", "bb", "bb"], [".b.", ".bb", "bhb", "bhb"]];

const SMALL_PETAL = [["hh", ".h"], ["hh.", "hbb", ".b."], [".hh", "bbh", "b.."]];

function smallAura(kit) {
  const { grid, cx, ground, headTop, half, legs, room, ramp, kind, micro, tones, rendering } = kit;
  const put = (x, y, rows, flip = false) =>
    rows.forEach((cells, row) => (flip ? [...cells].reverse() : [...cells]).forEach((cell, i) => {
      if (cell in tones) grid.set(Math.round(x) + i, Math.round(y) + row, tones[cell]);
    }));
  const tall = ground - headTop;
  // Marks go to the first free places, measured from the crown to the ground.
  const scatter = (places, count, width, height, draw) => {
    let left = count;
    for (const [side, share] of places) {
      if (!left) return;
      const y = Math.round(headTop + tall * share - height / 2);
      const x = room(side, y, width, height);
      if (x === null) continue;
      draw(x, y, side, count - left);
      left--;
    }
  };
  if (kind === "sparkles") {
    const large = micro ? 1 : 2;
    scatter([[-1, 0.12], [1, 0.62], [-1, 0.78], [1, 0.02], [1, 0.9], [-1, 0.5], [1, 0.38], [-1, 0.94]], micro ? 3 : 5, 3, micro ? 3 : 5, (x, y, side, i) =>
      spark(grid, x + 1, y + large, i % 2 ? (micro ? 0 : 1) : large, ramp));
  } else if (kind === "petals") {
    scatter([[1, 0.08], [-1, 0.34], [1, 0.72], [-1, 0.8], [1, 0.45], [-1, 0.02], [1, 0.9], [-1, 0.56]], micro ? 3 : 5, micro ? 2 : 3, micro ? 2 : 3, (x, y, side, i) =>
      put(x, y, SMALL_PETAL[micro ? 0 : 1 + (i % 2)], side < 0));
  } else if (kind === "electric") {
    const rows = SMALL_BOLT[micro ? 0 : 1];
    scatter([[-1, 0.3], [1, 0.76], [1, 0.12], [-1, 0.84], [1, 0.4], [-1, 0.6]], micro ? 2 : 3, rows[0].length, rows.length, (x, y, side) => put(x, y, rows, side < 0));
  } else if (kind === "holy") {
    // The ring floats clear of the hair; light pools beside the feet.
    const wide = Math.max(2, Math.round(kit.headW * (micro ? 0.3 : 0.36)));
    const y = Math.max(0, headTop - (micro ? 4 : 5));
    if (micro) grid.rect(cx - wide, y, wide * 2, 1, ramp[RAMP.light]);
    else {
      grid.rect(cx - wide + 1, y, wide * 2 - 2, 1, ramp[RAMP.base]);
      for (const x of [cx - wide - 1, cx + wide - 1]) grid.rect(x, y + 1, 2, 1, ramp[RAMP.base]);
      grid.rect(cx - wide + 1, y + 2, wide * 2 - 2, 1, ramp[RAMP.highlight]);
    }
    for (const side of [-1, 1]) {
      const from = Math.round(legs + 1);
      const length = Math.max(2, Math.min(Math.round(half - legs - 2), micro ? 3 : 7));
      grid.rect(side < 0 ? cx - from - length : cx + from, ground - 1, length, 1, ramp[RAMP.light]);
      if (!micro) grid.rect(side < 0 ? cx - from - length + 2 : cx + from, ground, length - 2, 1, ramp[RAMP.base]);
    }
    if (!micro) scatter([[-1, 0.42], [1, 0.56]], 2, 1, Math.round(tall * 0.3), (x, top) => grid.rect(x, top, 1, Math.round(tall * 0.3), ramp[RAMP.light]));
  } else {
    // Flames and smoke stand on the ground beside the legs and stay low.
    const free = half - legs - 1;
    const count = micro ? 1 : free > 6 ? 2 : 1;
    for (const side of [-1, 1])
      for (let i = 0; i < count; i++) {
        const wide = clamp(free / count, 2, micro ? 3 : 4);
        const x = cx + side * (legs + 0.5 + wide * (i + 0.5) + i * 0.5);
        const rows = Math.round(tall * (micro ? 0.24 : [0.3, 0.17][i]) * (side < 0 ? 1 : 0.84));
        const small = SMALL_FLAME[tall > 14 ? 1 : 0];
        if (kind === "flames" && micro) put(x - small[0].length / 2, ground + 1 - small.length, small, side > 0);
        else if (kind === "flames") {
          const shift = (row) => (row < rows * 0.4 ? side * 0.6 : 0);
          const reach = (row) => (wide / 2) * Math.min(1, 0.35 + (row / rows) * 1.1);
          sweep(grid, { cx: x, y: ground - rows + 1, rows, side, shift, half: reach },
            (nx, row, x0, y0, at, width) => ramp[row > rows * 0.5 && (width < 3 || Math.abs(nx) < 0.6) ? RAMP.highlight : RAMP.base]);
        } else {
          const wisp = [[x, ground + 1], [x + side * 1.6, ground - rows * 0.4], [x - side * 1.8, ground - rows * 0.8], [x + side * 1.4, ground - rows]];
          stroke(grid, wisp, (t) => lerp(wide * 0.42, 0.62, t), (nx, ny, t) => ramp[nx * rendering.lx > 0.3 && t > 0.2 ? RAMP.shadow : RAMP.deep], 24);
        }
      }
    if (kind === "dark" && !micro) scatter([[-1, 0.5], [1, 0.4]], 2, 2, 2, (x, y) => grid.rect(x, y, 2, 2, ramp[RAMP.deep]));
    if (kind === "flames" && !micro) scatter([[1, 0.5], [-1, 0.44]], 2, 1, 2, (x, y) => grid.rect(x, y, 1, 2, ramp[RAMP.base]));
  }
}

export function drawAura(layout, values, palette, style, rng = createRandom(1, "aura")) {
  if (!values.aura || values.aura === "none") return null;
  const S = gearScale(layout);
  const unit = Math.max(1, Math.round(S / 90));
  const ramp = palette.tones(values.auraColor);
  const rendering = characterRendering(values, layout);
  const plain = !rendering.level("trim");
  const extra = rendering.level("particles");
  // The canvas window the aura may use, positioned for the effect on canvases
  // where the figure is taller than one part can be.
  const width = Math.min(LIMIT, layout.width);
  const fullTop = Math.max(0, Math.round(layout.headTop - layout.headH * 0.45));
  const full = layout.groundY + 2 - fullTop;
  const height = Math.min(LIMIT, full);
  const originY = values.aura === "holy" ? fullTop : layout.groundY + 2 - height;
  const originX = layout.centerX - Math.floor(width / 2);
  const grid = new Grid(width, height, -1);
  const cx = Math.floor(width / 2);
  const ground = layout.groundY - originY;
  const mid = (layout.torsoTop + layout.groundY) / 2 - originY;
  const bodyHalf = layout.shoulderW / 2 + layout.arm.thickness * 1.4 + S * 0.05;
  const outer = Math.min(width / 2 - 2 * unit, bodyHalf + S * 0.32);
  const chin = layout.chinY - originY;
  const headTop = layout.headTop - originY;
  const clearHead = (x, y) => Math.abs(x + 0.5 - cx) < layout.headW * 0.68 && y > headTop - layout.headH * 0.12 && y < chin + layout.headH * 0.08;
  const done = () => {
    const pivotY = Math.min(height, Math.round(mid));
    const part = trimPart(grid, cx, pivotY, { x: originX + cx, y: originY + pivotY });
    return part.empty ? null : { grid: part.grid, pivotX: part.pivotX, pivotY: part.pivotY, world: part.world };
  };
  if (rendering.figure < 30 || rendering.tier === "tiny") {
    const micro = rendering.figure < 30;
    const zone = weaponZone(values, layout);
    const legs = layout.hipW / 2 + (micro ? 1 : 2);
    const hands = layout.arm.left.wristY + layout.arm.handSize - originY;
    // The half-width of the figure in one row: a hat, the head, both arms, then
    // only the legs. Hats differ too much to follow, so marks avoid their rows.
    const hat = values.headwear && values.headwear !== "none";
    const edge = (y) => {
      if (hat && y < headTop + layout.headH * 0.5) return width;
      if (y < headTop - 1) return layout.headW * 0.3;
      return y < chin ? layout.headW * 0.5 + 2 : y < hands ? bodyHalf - S * 0.05 : legs;
    };
    const room = (side, y, wide, high) => {
      let near = 0;
      for (let row = Math.floor(y) - 1; row <= y + high; row++) near = Math.max(near, edge(row));
      const from = Math.round(side < 0 ? cx - near - wide : cx + near);
      if (y < 0 || y + high > height || from < 0 || from + wide > width) return null;
      const beside = zone && from < zone.x - originX + zone.half && from + wide > zone.x - originX - zone.half;
      if (beside && y < zone.bottom - originY && y + high > zone.top - originY) return null;
      // Loose marks keep a gap to the figure when there is space for one.
      const gap = clamp(Math.floor((side < 0 ? from : width - from - wide) / 2), 0, 2);
      return from + side * gap;
    };
    smallAura({
      grid, cx, ground, headTop: Math.max(0, Math.round(headTop)), half: width / 2, legs, room, ramp, rendering, micro,
      kind: values.aura, headW: layout.headW, tones: { h: ramp[RAMP.light], b: ramp[micro && values.aura !== "flames" ? RAMP.light : RAMP.base] },
    });
    settle(grid, palette);
    return done();
  }
  const ring = (index, count, inner = 1) => {
    const angle = ((index + rng.float(0.15, 0.85)) / count) * Math.PI * 2;
    const distance = rng.float(inner, 1);
    return [cx + Math.cos(angle) * lerp(bodyHalf, outer, distance), mid + Math.sin(angle) * (full * 0.5) * lerp(0.78, 1, distance)];
  };
  // Loose marks are drawn whole or not at all: never over the face, across the
  // chest or half outside the canvas.
  const free = (x, y, r) => {
    if (x - r < 0 || y - r < 0 || x + r >= width || y + r >= height) return false;
    for (const dx of [-r, 0, r]) for (const dy of [-r, 0, r]) if (clearHead(x + dx, y + dy)) return false;
    return Math.abs(x - cx) > bodyHalf * 0.8 || y < headTop;
  };
  const star = (x, y, size) => {
    if (free(x, y, size)) spark(grid, x, y, size, ramp);
  };
  // Extra marks of the higher presets use a stream of their own.
  const more = rng.fork("particles");
  const strew = (count, from, to, draw) => {
    for (let i = 0; i < count; i++) {
      const side = i % 2 ? 1 : -1;
      const x = Math.round(cx + side * more.float(bodyHalf * 1.02, outer));
      const y = Math.round(lerp(from, to, (Math.floor(i / 2) + more.float(0.1, 0.9)) / Math.ceil(count / 2)));
      draw(x, y, i, side);
    }
  };
  if (values.aura === "sparkles") {
    for (let i = 0; i < 16; i++) {
      const [x, y] = ring(i, 16, 0);
      const size = i % 4 === 0 ? 0.062 : i % 2 ? 0.024 : 0.04;
      if (!plain || i % 2 === 0) star(x, y, Math.max(1, Math.round(S * size)));
    }
    // Fine dust between the stars.
    strew([0, 6, 12][extra], headTop, ground - 4, (x, y, i) => star(x, y, i % 3 ? 0 : unit));
  } else if (values.aura === "flames") {
    // Tongues rise highest beside the body and stay low in front of the feet.
    const count = S < 50 ? 9 : 13;
    for (const layer of [0, 1]) {
      for (let i = 0; i < count; i++) {
        const u = (i / (count - 1)) * 2 - 1;
        const x = cx + u * outer * 0.96;
        const tall = S * (0.07 + 0.42 * bump(Math.abs(u), 0.72, 0.24)) * rng.float(0.75, 1.15) * (layer ? 0.55 : 1);
        const half = Math.max(1.2, (outer / count) * (layer ? 0.75 : 1.25));
        const lean = rng.float(-0.5, 0.5) * half;
        const rows = Math.max(2, Math.round(tall));
        const sway = (row) => lean * Math.sin((1 - row / rows) * 4);
        sweep(grid, { cx: x, y: Math.round(ground - rows + 1), rows, side: 1, shift: sway, half: (row) => half * Math.pow((row + 0.5) / rows, 0.62) }, (nx, row) => {
          if (layer) return ramp[row / rows > 0.45 && !plain ? RAMP.specular : RAMP.highlight];
          return ramp[row / rows < 0.25 && !plain ? RAMP.shadow : RAMP.base];
        });
      }
    }
    for (let i = 0; i < 9; i++) {
      const side = i % 2 ? 1 : -1;
      const x = Math.round(cx + side * rng.float(bodyHalf, outer));
      const y = Math.round(ground - S * rng.float(0.45, 0.85));
      if (!plain) grid.rect(x, y, unit, unit * 2, ramp[i % 3 ? RAMP.base : RAMP.light]);
    }
    // Torn-off licks of fire climb above the tongues.
    strew([0, 4, 8][extra], ground - S * 0.95, ground - S * 0.5, (x, y, i, side) => {
      const r = Math.max(1, S * 0.016);
      const lick = [[x, y + r * 2], [x + side * r * 1.6, y], [x, y - r * 2.6]];
      if (free(x, y, r * 3)) stroke(grid, lick, (t) => r * lerp(1.1, 0.5, t), (nx, ny, t) => ramp[t < 0.45 ? RAMP.highlight : RAMP.base], 12);
    });
  } else if (values.aura === "holy") {
    // Halo, light shafts and a ring of light on the ground.
    const rx = layout.headW * 0.52;
    const ry = Math.max(1.6, layout.headH * 0.12);
    const haloY = Math.max(ry + 1, headTop - layout.headH * 0.24);
    const band = Math.max(1, S * 0.018);
    const inner = [Math.max(1, rx - band * 1.8), Math.max(0.7, ry - band)];
    ellipse(grid, cx, haloY, rx, ry, (nx, ny) => {
      if (Math.hypot((nx * rx) / inner[0], (ny * ry) / inner[1]) < 1) return -1;
      return ramp[ny > 0.55 && !plain ? RAMP.shadow : ny < -0.4 ? RAMP.base : nx * nx < 0.3 ? RAMP.specular : RAMP.light];
    });
    for (const [u, share] of [[-1, 0.62], [-0.72, 0.86], [0.72, 0.8], [1, 0.56]]) {
      const x = Math.round(cx + u * outer * 0.94);
      const rows = Math.round(full * share * rng.float(0.8, 1));
      const from = Math.round(Math.min(height, ground) - rows - full * 0.06);
      for (let row = 0; row < rows; row++) {
        // Both ends dissolve into dashes that get shorter as they fade.
        const end = Math.floor(Math.min(row, rows - 1 - row) / unit);
        if (plain ? end < 6 : (end > 1 && end < 4) || end === 8 || end === 9) continue;
        grid.rect(x, from + row, unit, 1, ramp[RAMP.base]);
        if (end * unit > rows * 0.24) grid.rect(x + unit, from + row, unit, 1, ramp[RAMP.highlight]);
      }
    }
    if (ground < height) {
      const gx = outer * 0.86;
      const gy = Math.max(1.6, S * 0.045);
      ellipse(grid, cx, ground - gy, gx, gy, (nx, ny) => {
        const edge = Math.min(gy * 0.45, 1 + S * 0.006);
        if (Math.hypot((nx * gx) / (gx - edge * 3), (ny * gy) / (gy - edge)) < 1) return -1;
        return ramp[ny > 0 ? RAMP.base : RAMP.light];
      });
    }
    for (let i = 0; i < 6; i++) {
      const [x, y] = ring(i, 6, 0.1);
      if (!plain) star(x, y, Math.max(1, Math.round(S * 0.034)));
    }
    // Motes rise inside the light.
    strew([0, 5, 12][extra], headTop + layout.headH, ground - S * 0.1, (x, y, i) => star(x, y, i % 4 ? 0 : unit));
  } else if (values.aura === "dark") {
    // Heavy smoke: tendrils that swell and thin out as they climb.
    for (const side of [-1, 1])
      for (let i = 0; i < 3; i++) {
        const base = cx + side * lerp(bodyHalf * 0.86, outer * 0.95, i / 2);
        const rise = S * lerp(0.86, 0.5, i / 2) * rng.float(0.88, 1.1);
        const sway = S * rng.float(0.08, 0.15) * (i % 2 ? -1 : 1) * side;
        const r = Math.max(1.7, S * 0.057);
        const curl = Math.sign(sway) * Math.max(1.5, S * 0.05);
        const path = [[0, 0], [sway * 0.9, 0.3], [-sway * 1.5, 0.66], [sway * 0.8, 1], [sway * 0.8 + curl * 1.6, 0.94]]
          .map(([u, v]) => [base + u, v ? ground - rise * v : ground + 1]);
        stroke(grid, path, (t) => Math.max(0.6, r * Math.pow(1 - t, 0.72) * (1 + 0.24 * Math.sin(t * 13 + i))),
          (nx, ny, t, x, y, across) => {
            // Large tendrils show the current that runs up inside them.
            if (S > 70 && !plain && t > 0.12 && t < 0.66 && Math.abs(across - Math.sin(t * 9 + i) * 0.3) < 0.55 / r) return ramp[RAMP.shadow];
            return ramp[t < 0.26 ? RAMP.outline : RAMP.deep];
          }, 56);
      }
    // The aura's own colour glows along the edge of the whole bank.
    if (!plain || S > 50) {
      const body = grid.pixels.slice();
      const open = (x, y) => x >= 0 && y >= 0 && x < width && y < height && body[y * width + x] < 0;
      for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++)
          if (body[y * width + x] >= 0 && (open(x - 1, y) || open(x + 1, y) || open(x, y - 1))) grid.set(x, y, ramp[y < ground - S * 0.6 ? RAMP.shadow : RAMP.base]);
    }
    const puff = (x, y, r) => {
      if (free(x, y, r)) ellipse(grid, x, y, r, r, (nx, ny) => ramp[r > 1.8 && facing(rendering, nx, ny) > 0.38 ? RAMP.base : RAMP.deep]);
    };
    for (let i = 0; i < 9; i++) {
      const [x, y] = ring(i, 9, 0.2);
      if (!plain) puff(Math.round(x), Math.round(y), i % 3 ? Math.max(1, S * 0.013) : Math.max(1.3, S * 0.024));
    }
    strew([0, 4, 9][extra], headTop + layout.headH * 0.4, ground - S * 0.5, (x, y, i) => puff(x, y, Math.max(1, S * (i % 3 ? 0.013 : 0.03))));
  } else if (values.aura === "petals") {
    // Petals ride one loose spiral, so the eye follows the drift. On the far
    // side of a turn they pass behind the figure.
    const petal = (x, y, size, turn, front) => {
      // Petals behind the figure avoid the whole body, those in front the legs.
      if (Math.abs(x - cx) < (y > layout.hipY - originY && front ? layout.hipW * 0.62 : bodyHalf * 0.92) + size * 1.6 && y > headTop) return;
      const cos = Math.cos(turn);
      const sin = Math.sin(turn);
      const place = (px0, py0) => [x + px0 * cos - py0 * sin, y + px0 * sin + py0 * cos];
      const lift = facing(rendering, sin, -cos) < 0 ? -1 : 1;
      const shape = [[-1.6, 0], [-0.3, -1], [1.4, -0.7], [0.9, 0], [1.4, 0.7], [-0.3, 1]].map(([u, v]) => place(size * u, size * v));
      // The half that curls up toward the light is brighter than the other.
      polygon(grid, shape, (nx, ny, x0, y0) => {
        const raised = ((x0 + 0.5 - x) * -sin + (y0 + 0.5 - y) * cos) * -lift > -0.2;
        return ramp[slotOf(rendering, raised ? RAMP.light : size > 1.6 ? RAMP.shadow : RAMP.base)];
      });
      if (rendering.level("gearFittings") && size > 1.9) stroke(grid, [place(-size * 1.3, 0), place(size * 0.2, 0)], () => 0.5, () => ramp[RAMP.shadow], 8);
    };
    const count = S < 50 ? 12 : 17;
    for (let i = 0; i < count; i++) {
      const t = (i + rng.float(0, 0.7)) / count;
      const angle = t * Math.PI * 4.4 + rng.float(-0.2, 0.2);
      const x = cx + Math.cos(angle) * lerp(outer, bodyHalf, t * 0.5) * rng.float(0.92, 1.05);
      const y = lerp(ground - 2, Math.max(3, headTop + layout.headH * 0.2), t) + Math.sin(angle) * S * 0.07;
      const size = Math.max(1.25, S * rng.float(0.018, 0.032));
      const turn = rng.float(0, Math.PI);
      if (!plain || i % 3) petal(x, y, size, turn, Math.sin(angle) > 0);
    }
    strew([0, 4, 9][extra], headTop, ground - S * 0.08, (x, y, i, side) => petal(x, y, Math.max(1.25, S * (i % 2 ? 0.018 : 0.027)), i * 0.9 + side, true));
  } else if (values.aura === "electric") {
    const bolts = [];
    const thick = Math.max(1, Math.round(S * 0.012));
    const fork = plain ? 0 : 1 + (extra > 1 ? 1 : 0);
    for (const side of [-1, 1])
      for (let i = 0; i < 2; i++) {
        const y = lerp(chin + S * 0.04, ground - S * 0.4, i) + S * rng.float(-0.03, 0.05);
        const x = cx + side * lerp(bodyHalf * 1.02, outer * 0.9, rng.float(0.1, 0.6));
        bolts.push(bolt(grid, rng, [x, y], [x + side * S * rng.float(0.02, 0.1), y + S * rng.float(0.32, 0.4)], Math.max(2, S * 0.062), thick, ramp, extra ? fork : 0));
      }
    // Short arcs crawl along the ground on both sides of the feet.
    for (const side of [-1, 1])
      bolts.push(bolt(grid, rng, [cx + side * bodyHalf * 0.75, ground - S * 0.02], [cx + side * outer * 0.95, ground - S * 0.03], Math.max(1, S * 0.03), thick, ramp));
    if (!plain) for (const entry of bolts) entry.glow();
    for (const entry of bolts) entry.core();
    for (let i = 0; i < 7; i++) {
      const [x, y] = ring(i, 7, 0);
      if (!plain) star(x, y, 1);
    }
    strew([0, 5, 10][extra], headTop + layout.headH * 0.5, ground - 3, (x, y, i) => star(x, y, i % 3 ? 0 : 1 + unit));
  }
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) if (clearHead(x, y)) grid.set(x, y, -1);
  // Light has no ink line. Solid effects still get the usual outline.
  const solid = values.aura === "petals";
  if (solid) finishOutline(grid, palette, values, style, { rendering });
  settle(grid, palette);
  return done();
}
