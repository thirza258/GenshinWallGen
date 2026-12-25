// Modular hair. A style is a silhouette recipe: crown volume, back shape, side
// locks and optional tails. Fringes are height profiles made of tapered tufts,
// so every edge ends in a deliberate point instead of a straight slab.
//
// Inside the silhouette the hair is a set of locks. They leave the parting,
// follow the skull and end in the tufts of the contour, and every lock carries
// its own light side, dark edge, highlight and tip.
import { RAMP, stubbleColor } from "../../character-engine/palette.js";
import {
  darker,
  finishOutline,
  hash2,
  RENDER_VALUE_KEYS,
  tone,
} from "../../character-engine/shading.js";
import { Grid } from "../core/pixels.js";
import { createRandom } from "../core/seed.js";
import { bump, clamp, ellipse, gem, lerp, onto, polygon, smooth, trimPart } from "./draw.js";
import {
  backLength,
  BEHIND,
  evenOutline,
  eyeClearance,
  fringeEdge,
  hairShape,
  PART_LIMIT,
  resolvedHairStyle,
  settle,
} from "./hair-shape.js";
import { browPixels, earPolygon, faceMetrics, headWorld } from "./head-geometry.js";
import { mouthCells } from "./mouth.js";

// Every value read while drawing hair, including the face values used to place
// brows, beards and pointed ears. The rig memoises on this list.
export const HAIR_VALUE_KEYS = [
  "hairstyle", "hairLength", "hairVolume", "hairThickness", "hairColor", "hairHighlight",
  "hairGradient", "hairTipColor", "hairTexture", "hairShine", "bangs", "bangsCoverEyes",
  "sideHair", "sideLockLength", "backHair", "ahoge", "hairAccessory", "hairAccessoryColor",
  "facialHair", "accentColor", "headwear", "skinTone", "expression", "asymmetry",
  "faceShape", "jawWidth", "chinLength", "cheeks", "eyeStyle", "eyeSize", "eyeSpacing",
  "eyebrowShape", "eyebrowThickness", "eyebrowPosition", "earShape", "earSize", "noseStyle",
  "noseLength", "mouthPosition", "mouthStyle", "mouthWidth", "lipStyle", "lipColor", "makeup",
  "species", "view", "facing", ...RENDER_VALUE_KEYS,
];

// Schema defaults for the hair and its highlight.
const STOCK_COLOR = "#6b4a37";

const STOCK_HIGHLIGHT = "#a37754";

function createContext(layout, values, palette, rng) {
  const shape = hairShape(layout, values, faceMetrics(layout, values));
  const { definition, rendering, rows, top, outset, cx, radiusX } = shape;
  const base = palette.tones(values.hairColor);
  // An untouched highlight follows the hair colour; brown shine on pink hair
  // reads as a mistake, not as a choice.
  const stock = String(values.hairHighlight).toLowerCase() === STOCK_HIGHLIGHT && String(values.hairColor).toLowerCase() !== STOCK_COLOR;
  const shine = stock ? base.map((_, slot) => base[Math.min(RAMP.specular, slot + 1)]) : palette.tones(values.hairHighlight);
  const shineAmount = Number(values.hairShine ?? 58) / 100;
  const locks = rendering.level("hairLocks");
  return {
    ...shape, palette, base, shine, shineAmount, locks,
    source: rng,
    rng: rng.fork("strands"),
    edge: rendering.level("hairFlyaways") ? splitFringe(shape, fringeEdge(layout, values, shape.metrics, rng)) : fringeEdge(layout, values, shape.metrics, rng),
    spikes: crownSpikes(shape, rng.fork("crown")),
    tip: values.hairGradient ? palette.tones(values.hairTipColor) : null,
    volume: rendering.level("hairVolume"),
    strands: rendering.level("hairStrands"),
    tips: rendering.level("hairTips"),
    depth: rendering.level("hairDepth"),
    fine: rendering.level("hairFlyaways"),
    // Which way the light leaves: locks carry their dark edge on that side.
    away: rendering.lightFromLeft ? 1 : -1,
    // Long hair is measured against the body, so it reaches the same landmark on
    // a chibi and on a tall figure instead of a fixed number of head heights.
    drop: clamp((layout.groundY - layout.chinY) / rows / 3.2, 0.42, 1.7),
    // Longest hair, in head heights, that still fits one rig part. Capping the
    // length keeps tapered tips where cropping would leave a flat cut.
    ceiling: top - layout.headTop + 1,
    longest: PART_LIMIT / rows - 0.45 - outset / rows,
    // Pixels between two strands inside a lock. Thick hair has broader ones.
    pitch: (2 + rows * 0.05) * (0.75 + shape.thick * 0.5),
    // Waves and curls bend the flow itself: amplitude and length in pixels.
    bend: shape.form === "wave" ? rows * 0.05 : shape.form === "curl" ? Math.max(0.9, rows * 0.075) : 0,
    turn: shape.form === "curl" ? Math.max(4, rows * 0.36) : Math.max(5, rows * 0.62),
    coil: Math.max(3, rows * (definition.afro ? 0.2 : 0.18)),
    coils: new Map(),
    // Skin seen through very short hair.
    stubble: stubbleColor(palette, values),
    halo: {
      level: shineAmount < 0.08 || rendering.lightNone || rendering.flat || definition.buzz ? 0 : rendering.level("hairShine"),
      lean: rendering.lx < 0 ? -0.18 : rendering.lx > 0 ? 0.18 : 0,
      reach: 0.42 + shineAmount * 0.4,
      height: Math.max(1, rows * (0.02 + shineAmount * 0.09)),
      // A hat covers the crown, so the light catches the hair below its brim.
      latitude: shape.covered ? 0.3 : 0.56,
      left: cx - radiusX,
    },
  };
}

const domeTop = (ctx, x) => {
  const n = (x + 0.5 - ctx.cx) / ctx.radiusX;
  return Math.abs(n) >= 1 ? ctx.domeY : ctx.domeY - ctx.radiusY * Math.sqrt(1 - n * n) ** 0.92;
};

// A tone from the ramp, or from the tip ramp past the gradient line. Every lock
// changes colour in a point of its own, so the two colours interlock instead of
// ending in a hard band.
function ink(ctx, slot, tip = 0, across = 0) {
  return ctx.tip && tip > 0.46 + Math.abs(across) * 0.16 ? ctx.tip[slot] : ctx.base[slot];
}

// Width of a side lock.
const lockWidth = ({ rows, half, thick }, heavy = 1) => Math.max(rows < 12 ? 1 : 2, half * (0.2 + thick * 0.26) * heavy);

// How far a side lock reaches from the centre when seen from the front. A lock
// that has no room beside the eye grows outward, never inward. If only one pixel
// is missing, it stays narrower instead: such a step in the contour would turn
// into a spur as soon as the head tilts.
function lockReach(shape, full) {
  const { rows, radiusX } = shape;
  const reach = Math.min(shape.room, eyeClearance(shape) + Math.min(full, rows < 12 ? 1 : 1.6 + rows * 0.055));
  return reach > radiusX + (rows < 16 ? 0 : 1.05) ? reach : radiusX;
}

// How a lock end may split into two points: the depth of the cut and half its
// width, in pixels. The outline needs a wider cut to leave a gap.
const splitSize = ({ rows }) => ({ deep: Math.max(3, Math.round(rows * 0.1)), side: rows >= 34 ? 1 : 0 });

// Some tufts of the fringe end in two points: the longest one between the eyes
// and a few beside them. Above an eye the fringe is too short for a cut. A cut
// only takes hair away and leaves both points a base of two pixels or more. The
// forehead shadow still follows the whole tuft, so the head does not depend on
// this detail.
function splitFringe(shape, edge) {
  const { form, definition, metrics } = shape;
  if (form === "coil" || definition.buzz || edge.type === "none") return edge;
  const end = edge.end.slice();
  const { deep, side: most } = splitSize(shape);
  const tufts = [];
  for (let from = 0, to = 0; from < end.length; from = to) {
    while (to < end.length && edge.owner[to] === edge.owner[from]) to++;
    const owner = edge.owner[from];
    if (owner < 0 || owner >= BEHIND || edge.tufts[owner].block) continue;
    const low = Math.max(...end.subarray(from, to));
    let [a, b] = [from, to - 1];
    while (end[a] <= low - deep) a++;
    while (end[b] <= low - deep) b--;
    const middle = edge.from + (a + b + 1) / 2;
    if (b - a < 4 || metrics.free.boxes.some((box) => middle > box.x && middle < box.x + box.w)) continue;
    tufts.push({ a, b, low, owner });
  }
  const longest = Math.max(...tufts.map(({ low }) => low));
  for (const { a, b, low, owner } of tufts) {
    if (low < longest && hash2(owner, 3, 83) < 0.4) continue;
    // The cut sits off the middle, so one point is broader than the other.
    const side = b - a >= 6 ? most : 0;
    const at = clamp(Math.round(lerp(a, b, hash2(owner, 5, 89) > 0.5 ? 0.66 : 0.34)), a + side + 2, b - side - 2);
    const small = at - a < b - at ? [a, at] : [at, b + 1];
    for (let i = small[0]; i < small[1]; i++) end[i] = Math.min(end[i], low - 1 - side);
    for (let i = -side; i <= side; i++) end[at + i] = Math.min(end[at + i], low - Math.round(deep * (1 - Math.abs(i) * 0.4)));
  }
  return { ...edge, end };
}

// Outward spikes along the crown, in multiples of the outset. Front and back
// hair share one set, so both parts end in the same silhouette.
function crownSpikes(shape, rng) {
  const { definition, texture, rows, form, covered, rendering, relief } = shape;
  if (covered) return () => 0;
  const point = rendering.level("contourTips");
  const { strength } = relief;
  if (form === "coil" || form === "curl") {
    // Every curl rounds the contour with a bump of its own.
    const count = definition.afro ? 13 : form === "coil" ? 11 : 9;
    const phase = rng.float(0, 1);
    return (angle) => Math.abs(Math.sin((angle * count) / 2 + phase)) * rows * relief.reach;
  }
  if (!strength) return () => 0;
  const count = definition.spike || texture === "spiky" ? 6 : 9;
  const heights = Array.from({ length: count + 1 }, () => rng.float(0.72, 1.15));
  return (angle) => {
    const n = clamp(angle / Math.PI, 0, 0.9999) * count;
    const index = Math.floor(n);
    const f = n - index;
    // Each spike leans away from the parting.
    const peak = index < count / 2 ? 0.3 : 0.7;
    const rise = f < peak ? f / peak : (1 - f) / (1 - peak);
    return rise ** [0.95, 1.25, 1.5][point] * heights[index] * strength * rows * [0.26, 0.3, 0.32][point];
  };
}

function crownRadius(ctx, spikes, x, y) {
  const nx = (x + 0.5 - ctx.cx) / ctx.radiusX;
  const ny = (y + 0.5 - ctx.domeY) / ctx.radiusY;
  const distance = Math.hypot(nx, ny);
  const angle = Math.atan2(-ny, nx);
  // On a narrow canvas what stands out at the side gets shorter, not what rises.
  const extra = angle > -0.25 ? (spikes(clamp(angle, 0, Math.PI)) / ctx.radiusY) * lerp(1, ctx.relief.beside, Math.cos(angle) ** 2) : 0;
  // Without tufts the top row of the skull could shrink to a nub of two pixels.
  const flat = ctx.definition.buzz && angle > 0 ? (0.45 * Math.sin(angle) ** 6) / ctx.radiusY : 0;
  return distance - extra - flat;
}

// Strands leave the parting and follow the skull. This returns the column at the
// widest part of the head that the strand through a pixel reaches, and how far
// the strands are squeezed together there (1 below the crown, 0 at the parting).
// `fan` spreads a parted fringe sideways from its root instead of letting it
// fall straight down.
function flow(ctx, pole, x, y, fan = 0) {
  const height = clamp((ctx.domeY - y - 0.5) / ctx.radiusY, 0, 0.98);
  let squeeze = Math.sqrt(1 - height * height);
  if (fan) squeeze = lerp(squeeze, clamp((y + 0.5 - ctx.domeY + ctx.radiusY * 0.94) / (ctx.radiusY * 0.9), 0.06, 1) ** 0.7, fan);
  const root = pole + (ctx.cx - pole) * 0.45 * height;
  const bend = ctx.bend ? Math.sin(((y - ctx.top) / ctx.turn) * Math.PI * 2) * ctx.bend * smooth((y - ctx.domeY + ctx.radiusY) / ctx.rows) : 0;
  return { column: pole + (x + 0.5 - root) / squeeze + bend, squeeze, bend };
}

// How far that column moves from one pixel to the next. A line along the flow
// that is this wide stays one pixel thin in every direction. The second number
// is the same move straight across the flow.
function flowStep(ctx, pole, x, y, fan = 0) {
  const { column } = flow(ctx, pole, x, y, fan);
  const [right, down] = [flow(ctx, pole, x + 1, y, fan).column - column, flow(ctx, pole, x, y + 1, fan).column - column];
  return [Math.max(Math.abs(right), Math.abs(down)), Math.hypot(right, down)];
}

// A lock in the crown and the fringe: a run of columns that ends in one tuft.
// Styles without a fringe are combed back along a few fixed partings.
function frontLocks(ctx) {
  const { edge, cx, half, side, d, radiusX } = ctx;
  const count = edge.end.length;
  const ids = new Int16Array(count);
  for (let i = 0; i < count; i++) {
    const f = ((edge.from + i + 0.5 - cx) / half) * (side ? d : 1);
    ids[i] = edge.owner[i];
    if (edge.type === "none" && ids[i] < BEHIND) ids[i] = [-0.6, -0.25, 0.12, 0.5].filter((seam) => f > seam).length;
  }
  // Columns at the hairline, between two tufts, belong to the nearest one.
  for (let i = 1; i < count; i++) if (ids[i] < 0) ids[i] = ids[i - 1];
  for (let i = count - 2; i >= 0; i--) if (ids[i] < 0) ids[i] = ids[i + 1];
  const locks = [];
  const index = new Int16Array(count);
  for (let i = 0; i < count; i++) {
    if (!i || ids[i] !== ids[i - 1]) locks.push({ from: edge.from + i, to: edge.from + i, tip: -Infinity, ...lockCharacter(locks.length, ids[i] + 3) });
    const lock = locks[locks.length - 1];
    lock.to = edge.from + i + 1;
    lock.tip = Math.max(lock.tip, edge.end[i]);
    index[i] = locks.length - 1;
  }
  const left = Math.max(locks[0].from, cx - radiusX);
  const right = Math.min(locks[locks.length - 1].to, cx + radiusX);
  locks[0].from = left;
  locks[locks.length - 1].to = right;
  const pole = side ? cx - d * half * 0.22 : ctx.xAt(edge.part);
  // The lock boundary at the parting runs all the way up; the others fade out.
  locks.forEach((lock) => { if (edge.type !== "none" && Math.abs((ctx.away > 0 ? lock.to : lock.from) - pole) < half * 0.12) lock.start = 0.14; });
  const fan = ({ side: 1, middle: 0.9, curtain: 0.9, messy: 0.55, wispy: 0.4 }[edge.type] ?? 0) * (side ? 0.4 : 1);
  // Strands that sweep past the widest part of the head end behind it. They form
  // locks of their own, so the crown shows the flow as well as the fringe.
  const width = half * 0.5;
  const beyond = new Map();
  const outside = (column) => {
    const step = column < left ? -Math.ceil((left - column) / width) : Math.floor((column - right) / width) + 1;
    if (!beyond.has(step)) {
      const from = step < 0 ? left + step * width : right + (step - 1) * width;
      beyond.set(step, { from, to: from + width, tip: ctx.yAt(0.8), ...lockCharacter(step + 40, step + 50), start: 0.24 + (Math.abs(step) % 3) * 0.05 });
    }
    return beyond.get(step);
  };
  const at = (column) => (column < left || column >= right ? outside(column) : locks[index[clamp(Math.floor(column) - edge.from, 0, count - 1)]]);
  haloGroups(ctx, locks, pole, fan);
  return { locks, pole, fan, at };
}

// Highlights need a few pixels to read as a glint, so neighbouring locks that
// are too narrow at the height of the halo share one.
function haloGroups(ctx, locks, pole, fan) {
  const { squeeze } = flow(ctx, pole, ctx.cx, ctx.domeY - ctx.radiusY * ctx.halo.latitude, fan);
  const least = 3.6 + ctx.rows * 0.03;
  let group = [];
  let last = null;
  const close = () => {
    const span = { from: group[0].from, to: group[group.length - 1].to, slide: group[0].slide };
    for (const lock of group) lock.glint = span;
    last = group;
    group = [];
  };
  for (const lock of locks) {
    group.push(lock);
    if ((lock.to - group[0].from) * squeeze >= least) close();
  }
  if (group.length && last) {
    group = [...last, ...group];
    close();
  } else if (group.length) close();
}

// Small differences between neighbouring locks, fixed per position: a value
// offset, where the dark edge begins, whether the lock dives under the next one
// and how far its highlight slides along the skull.
function lockCharacter(index, key) {
  return {
    index,
    key,
    bias: (index % 2 ? 0.05 : -0.05) + (hash2(key, 3) - 0.5) * 0.06,
    start: 0.52 + hash2(key, 7) * 0.14,
    under: hash2(key, 11) > 0.42,
    slide: hash2(key, 13) - 0.5,
  };
}

// The value of one hair pixel. `nx, ny` is where the whole mass faces, `across`
// runs over the lock from -1 to 1, `wide` is its width in pixels, `along` runs
// from the root (0) to the tip (1) and `rest` counts the pixels left to the tip.
// `seam` marks the last pixel before the next lock.
function lockSlot(ctx, lock, { nx, ny, across, wide, along, rest, x, y, seam = false, bias = 0 }) {
  const { rendering, away, form } = ctx;
  const grouped = ctx.locks > 0 && wide >= 2.4;
  // The simple form of the volume has a light and a dark side, but no crown
  // that turns up to the light and no hollow at the nape.
  let value = ctx.volume > 1 ? bias : Math.max(0, bias);
  if (grouped) value += lock.bias;
  // Waves and curls catch the light on every bend that turns toward it. Curls
  // turn half a step later in every second lock, so they interlock.
  if (ctx.bend && ctx.locks) {
    const step = form === "curl" ? (lock.index % 2) * 0.5 : (lock.index % 3) * 0.12;
    const turned = Math.cos(((y - ctx.top) / ctx.turn + step) * Math.PI * 2) * -away;
    value += turned * (form === "curl" ? 0.46 : 0.26);
  }
  if (ctx.tips && rest < ctx.rows * (0.03 + 0.09 * (1 - Math.abs(across)))) value -= 0.5;
  let slot = tone(rendering, nx + (grouped ? across * 0.16 : 0), ctx.volume > 1 ? ny : 0, x, y, value);
  if (form === "coil") return ctx.locks ? coil(ctx, slot, x, y) : slot;
  if (!grouped) return slot;
  const fromEdge = ((1 - across * away) * wide) / 2;
  const fromLight = wide - fromEdge;
  // Dark lines grow out of the notches of the contour and fade below the halo.
  if (seam && along > lock.start) return darker(slot, ctx.rows >= 34 && rest < ctx.rows * 0.2 ? 2 : 1);
  // The neighbour on the lit side overlaps this lock and shades its rim.
  // The shadow opens below the crown and runs out toward the tip.
  if (ctx.depth && lock.under && !rendering.lightNone && fromLight < Math.min(1 + ctx.rows * 0.04, wide * 0.4) * smooth((along - 0.3) / 0.26) * (1.3 - along * 0.6)) return darker(slot);
  if (ctx.strands && wide >= ctx.pitch * 1.6) {
    // Long hairlines inside a wide lock, each with a beginning and an end.
    const lanes = Math.max(2, Math.round(wide / ctx.pitch));
    const lane = wide / lanes;
    const index = Math.floor(fromEdge / lane);
    const inside = fromEdge - index * lane;
    const chance = hash2(lock.key, index, 17);
    if (index > 0 && inside < 1 && along > 0.3 + chance * 0.3 && along < 0.98 - chance * 0.16) return darker(slot);
    if (index < lanes - 1 && lane >= 3 && inside >= lane - 1 && !rendering.lightNone && !rendering.flat && along > 0.12 + chance * 0.2 && along < 0.5 + chance * 0.2)
      return slot >= RAMP.base ? Math.min(RAMP.light, slot + 1) : slot;
  }
  return slot;
}

// Coils sit in staggered rows, each a little off its place, so they pack like
// curls and not like tiles. A ring is dark where it turns away from the light;
// some also catch it on the other side. The dark arcs touch and stay connected.
function coil(ctx, slot, x, y) {
  const size = ctx.coil;
  const pace = size * 0.88;
  const row = Math.floor((y + 0.5 - ctx.top) / pace);
  let nearest = Infinity;
  let ring = null;
  for (let r = row - 1; r <= row + 1; r++) {
    const column = Math.floor((x + 0.5 - ctx.cx) / size - (r & 1) / 2);
    for (let c = column - 1; c <= column + 1; c++) {
      const key = (r + 200) * 1000 + c + 500;
      let entry = ctx.coils.get(key);
      if (!entry) {
        entry = [
          ctx.cx + (c + (r & 1) / 2 + 0.5 + (hash2(c, r, 5) - 0.5) * 0.4) * size,
          ctx.top + (r + 0.5 + (hash2(c, r, 9) - 0.5) * 0.4) * pace,
          hash2(c, r, 13),
        ];
        ctx.coils.set(key, entry);
      }
      const distance = (x + 0.5 - entry[0]) ** 2 + (y + 0.5 - entry[1]) ** 2;
      if (distance < nearest) {
        nearest = distance;
        ring = entry;
      }
    }
  }
  const distance = Math.sqrt(nearest) / (size / 2);
  const facing = ((x + 0.5 - ring[0]) * ctx.away + (y + 0.5 - ring[1])) / (Math.max(0.1, distance) * size * 0.71);
  // Between the coils, and on their far side, the hair lies in shadow.
  if (distance > 1.04 || (distance > 0.62 && facing > 0.05)) return darker(slot);
  return distance < 0.84 && distance > 0.2 && facing < -0.45 && ring[2] > 0.3 && ctx.locks > 1 && !ctx.rendering.lightNone && !ctx.rendering.flat ? Math.min(RAMP.light, slot + 1) : slot;
}

// The halo: light that follows the curve of the skull, one tapered dash per
// lock. Each dash is flat toward the crown and runs out in a point.
function haloColor(ctx, slide, { x, y, across, wide }) {
  const { halo, shine, shineAmount, cx } = ctx;
  if (!halo.level) return -1;
  const n = (x + 0.5 - cx) / ctx.radiusX;
  const falloff = 1 - Math.abs(n - halo.lean) / halo.reach;
  if (falloff <= 0 || wide < 2) return -1;
  const ring = ctx.domeY - ctx.radiusY * halo.latitude * Math.sqrt(Math.max(0.04, 1 - 0.86 * n * n));
  const bright = shineAmount > 0.32 ? RAMP.light : RAMP.base;
  if (halo.level === 1) {
    // Small heads have room for a single glint on the lit side.
    const reach = Math.max(1.2, ctx.radiusX * (0.12 + shineAmount * 0.22));
    return Math.abs(x + 0.5 - cx - ctx.radiusX * halo.lean * 1.9) < reach && Math.floor(ring) === y ? shine[bright] : -1;
  }
  const height = Math.max(1, halo.height * (0.55 + falloff * 0.6));
  const shifted = (y + 0.5 - ring - slide * ctx.rows * 0.04) / height;
  const a = Math.min(1, Math.abs(across + ctx.away * 0.1));
  const far = shifted < 0 ? shifted * 1.9 : shifted / Math.max(0.2, 1 - a * 0.6);
  const distance = a ** 1.7 + far * far;
  if (distance > 1 || a * wide > wide - 1) return -1;
  // A bright core with a softer rim, so the dash melts into the lock.
  if (distance < 0.52) return shine[shineAmount > 0.72 ? RAMP.highlight : bright];
  return shine[Math.max(RAMP.base, bright - 1)];
}

// Below the halo a second band answers it: thinner, dimmer and with wider gaps.
// It returns the slot it lifts the hair to, one step less on the shaded side.
function echoes(ctx, slot, slide, { x, y, across, wide }) {
  const { halo, cx } = ctx;
  if (!ctx.depth || halo.level < 2 || ctx.covered || wide < 4) return slot;
  const n = (x + 0.5 - cx) / ctx.radiusX;
  if (Math.abs(n - halo.lean) > 0.76) return slot;
  const ring = ctx.domeY - ctx.radiusY * (halo.latitude - 0.16 - ctx.shineAmount * 0.12) * Math.sqrt(Math.max(0.04, 1 - 0.86 * n * n));
  const a = Math.abs(across + ctx.away * 0.14);
  if (a > 0.84 || Math.abs(y + 0.5 - ring - slide * ctx.rows * 0.02) > halo.height * 0.36 * (1 - a * a) + 0.3) return slot;
  return Math.max(slot, n * ctx.away > 0.42 ? RAMP.base : RAMP.light);
}

// The same second band where a side lock or a tied tail swells: a slanted
// streak that is widest in the middle of the lock. `from` counts the rows from
// its centre.
function bandOn(ctx, across, from, wide) {
  if (!ctx.depth || ctx.halo.level < 2 || wide < 3) return false;
  return Math.abs(from + across * ctx.away * 1.2) < ctx.halo.height * 0.66 * (1 - across * across) - 0.2;
}

// Fine strands: single lines one step lighter or darker than the hair around
// them. They run with the flow in groups of one to three and leave uneven gaps;
// the lit side stays clean.
// `at` is the place across the hair and `run` the way from the root, in pixels;
// `step` is how far `at` moves from one pixel to the next, along the axes and
// straight across the flow.
function fineStrand(ctx, slot, key, at, [step, across], run) {
  const { rows, rendering } = ctx;
  // Tight curls of a smaller head already fill the hair with short arcs, and a
  // slanted line of a few pixels would look like a checkerboard there.
  if (!ctx.fine || step > 2.2 || slot >= RAMP.light || (rows < 34 && (ctx.bend || across > step * 1.15))) return slot;
  const pitch = 2 + rows * 0.16;
  const reach = rows * 0.62;
  const group = Math.floor(at / pitch);
  const stretch = Math.floor(run / reach);
  const seed = key * 31 + group * 7;
  const chance = hash2(seed, stretch, 61);
  if (chance < 0.12) return slot;
  const count = chance > 0.72 && rows >= 34 ? 3 : chance > 0.46 ? 2 : 1;
  // Slanted lines that lie closer together would look like a checkerboard.
  const gap = Math.max(rows >= 34 ? 2.5 : 2, across * 2.1);
  const first = (group + 0.12 + hash2(seed, stretch, 67) * 0.3) * pitch;
  for (let i = 0; i < count; i++) {
    if (Math.abs(at - first - i * gap) >= step / 2) continue;
    const place = run / reach - stretch - hash2(seed, stretch, 71 + i) * 0.36;
    if (place < 0 || place > 0.42 + hash2(seed, stretch, 79 + i) * 0.34) return slot;
    if (rendering.lightNone || rendering.flat) return darker(slot);
    return slot === RAMP.deep || hash2(seed, stretch, 89) > 0.45 ? slot + 1 : darker(slot);
  }
  return slot;
}

const bezier = (a, b, c, e) => (s) => {
  const r = 1 - s;
  return [0, 1].map((i) => r ** 3 * a[i] + 3 * r * r * s * b[i] + 3 * r * s * s * c[i] + s ** 3 * e[i]);
};

const isWavy = (ctx) => ctx.definition.wavy || ctx.texture === "wavy";

const isCurly = (ctx) => ctx.definition.curls || ctx.texture === "curly" || ctx.texture === "coily";

// Layered hair steps in and out like the teeth of a saw.
const isToothed = (ctx) => !isCurly(ctx) && !isWavy(ctx) && (ctx.definition.shaggy || ctx.texture === "layered" || ctx.texture === "spiky");

function edgeWave(ctx, row) {
  const scale = Math.max(1, ctx.rows / 25);
  if (isCurly(ctx)) return Math.abs(Math.sin((row / scale) * 0.62)) * 2.1 * scale - 0.5;
  if (isWavy(ctx)) return Math.sin((row / scale) * 0.52) * 1.35 * scale;
  if (ctx.texture === "layered") return -(((row / scale) % 7) / 7) * 1.5 * scale + 0.8;
  if (ctx.definition.shaggy) return (((row / scale) % 7) / 7) * 3.2 * scale - 0.8;
  if (ctx.texture === "spiky") return (((row / scale) % 6) / 6) * 1.8 * scale;
  return 0;
}

// The mass behind the head and shoulders. Short styles taper into the nape;
// long ones flare past the arms so their length reads from the front.
function drawBack(ctx, grid) {
  const { definition, values, cx, top, rows, half, radiusX, rng, layout, side, back, d, spikes, rendering } = ctx;
  const full = values.backHair !== false;
  const len = full ? backLength(ctx) : Math.min(0.82, definition.len);
  const long = len > 1.18;
  const nape = Math.max(2, layout.neckW * 0.62);
  const shoulder = (layout.shoulderW / 2 + layout.arm.thickness * 0.5) / half;
  const flare = Math.max(definition.flare || 1.16, long && (definition.flare || 0) > 1.3 ? shoulder * 1.08 : 0) * (0.86 + ctx.thick * 0.28);
  const y0 = Math.floor(ctx.domeY - ctx.radiusY - rows * 0.5);
  const y1 = Math.ceil(top + rows * (len + 0.22));
  const count = Math.max(3, Math.round((definition.tips || (long ? 6 : 4)) * (ctx.rows < 15 ? 0.7 : 1)));
  const tips = Array.from({ length: count }, () => [rng.float(0.25, 0.75), rng.float(-1, 1)]);
  const point = rendering.level("contourTips");
  // Short hair ends in the narrow nape. Its tips are not much longer than they
  // are broad, or they would stand side by side like the teeth of a comb.
  const depth = long || definition.bob ? 1 : (nape * 1.2) / count / rows;
  const jag = Math.min(depth, definition.buzz ? 0 : definition.blunt ? 0.035 : definition.shaggy || definition.spikes || ctx.texture === "spiky" ? 0.24 : long ? 0.15 : 0.1) * [0.72, 1, 1.16][point];
  const locks = tips.map((_, index) => lockCharacter(index, 40 + index));
  // Where a tip splits, beside its peak on the broader half of the lock.
  const cuts = tips.map(([peak], index) => (ctx.fine && ctx.form !== "coil" && !definition.buzz && hash2(index, count, 97) > 0.36 ? peak + (peak < 0.5 ? 0.2 : -0.2) : -1));
  const cut = splitSize(ctx);
  const pole = side ? cx - d * half * 0.22 : cx + half * 0.06;
  // Long hair is as broad as the side locks in front of it, or the contour would
  // step out at the temple and in again where the locks end.
  const broad = side || !values.sideHair || !definition.lock ? radiusX : lockReach(ctx, lockWidth(ctx));
  // Above the tips the teeth of layered hair end, or they would cut off a tip.
  const toothed = isToothed(ctx);
  const plain = len - jag - 0.12;
  const halfAt = (t, row, waves = 1) => {
    if (definition.afro) return t <= 0.6 ? radiusX : radiusX * Math.sqrt(Math.max(0, 1 - ((t - 0.46) / (0.5 + ctx.outset / rows)) ** 2));
    const bob = definition.bob || (definition.blunt && !long);
    if (t <= 0.6) return bob || long ? broad : radiusX;
    // The edge starts to wave below the eyes. Beside them a first small wave
    // would look like an ear.
    const wave = waves * edgeWave(ctx, row) * smooth((t - 0.58) / 0.34) * (toothed ? 1 - smooth((t - plain) / 0.1) : 1);
    if (bob) return Math.max(broad, radiusX + half * 0.12 * bump(t, 1.02, 0.24)) + wave;
    if (!long) return lerp(radiusX, nape, smooth((t - 0.62) / Math.max(0.2, len - 0.62)));
    const wide = lerp(broad, Math.max(broad, half * flare), smooth((t - 0.75) / 0.75));
    const end = clamp((t - (len - 0.55)) / 0.55, 0, 1);
    const close = definition.blunt ? 1 - end * 0.04 : definition.flip ? 1 + end * 0.16 * definition.flip - 0.02 : 1 - end * end * 0.32;
    return wide * close + wave;
  };
  // Half-width and centre of the hair in a row below the crown, before the
  // canvas has a say.
  const spread = (t, row, waves = 1) => {
    const slim = side ? 1 - (long ? 0.36 : 0.2) * smooth((t - 0.66) / 0.5) : 1;
    const drift = definition.sweep ? definition.sweep * half * smooth((t - 1.1) / Math.max(0.6, len - 1.1)) * (side ? -d : 1) : 0;
    return { reach: halfAt(t, row, waves) * slim, centre: side ? -d * half * (long ? 0.54 : 0.3) * smooth((t - 0.66) / 0.6) : drift };
  };
  // Hair that would leave the canvas flares and sweeps less over its whole
  // length. Cutting it at the edge would leave a straight wall.
  let widest = 0;
  for (let y = y0; y <= y1; y++) {
    const t = (y + 0.5 - top) / rows;
    if (t < 0.46) continue;
    const { reach, centre } = spread(t, y - top);
    widest = Math.max(widest, reach + Math.abs(centre));
  }
  const least = Math.min(broad, ctx.room);
  const calm = widest > ctx.room ? (ctx.room - least) / (widest - least) : 1;
  const fit = (reach) => (calm < 1 && reach > least ? least + (reach - least) * calm : reach);
  const lockAt = (n) => clamp(Math.floor(n), 0, count - 1);
  // Where the head and the neck cover the back hair. A fine strand that ran on
  // below them would leave single pixels at their contour.
  const behindHead = (x, y) => {
    const span = ctx.metrics.spans[y - top];
    return span ? x >= span[0] - ctx.line && x < span[1] + ctx.line : y > top && Math.abs(x + 0.5 - cx) < layout.neckW / 2 + ctx.line;
  };
  // The crown covers all of the wave but its top.
  if (back) drawWave(ctx, grid);
  for (let y = y0; y <= y1; y++) {
    const t = (y + 0.5 - top) / rows;
    const free = spread(t, y - top);
    const centre = free.centre * calm;
    const reach = Math.max(1, t >= 0.46 ? fit(free.reach) : radiusX);
    // The teeth only shape the contour; the locks inside keep running straight.
    const lanes = toothed && t >= 0.46 ? Math.max(1, fit(spread(t, y - top, 0).reach)) : reach;
    // In profile the face is in front; hair behind it would hang over the brow.
    const front = side && t > 0.24 ? lerp(0.42, 0.1, smooth((t - 0.3) / 0.6)) : Infinity;
    for (let x = Math.floor(cx - half * 3); x <= cx + half * 3; x++) {
      const dx = x + 0.5 - cx;
      const u = dx / half;
      if (u * d > front) continue;
      const inCrown = t < (definition.undercut ? 0.3 : 0.6) && crownRadius(ctx, spikes, x, y) <= 1;
      let inside = inCrown && (t < 0.46 || full);
      let across = dx / radiusX;
      let limit = len;
      if (t >= 0.46 && !inCrown) {
        across = (dx - centre) / reach;
        if (Math.abs(across) <= 1) {
          if (definition.asymmetric && !side) limit = u * (back ? -1 : 1) > 0.05 ? len : Math.min(len, 1.02);
          const n = clamp(((dx - centre) / lanes + 1) / 2, 0, 0.9999) * count;
          const index = Math.floor(n);
          const f = n - index;
          const [peak, jitter] = tips[index];
          const rise = f < peak ? f / peak : (1 - f) / (1 - peak);
          limit += (rise ** [0.8, 1.1, 1.3][point] - 0.5) * jag * 2 + jitter * jag * 0.3;
          const room = (2 * lanes) / count;
          if (cuts[index] >= 0 && Math.min(cuts[index], 1 - cuts[index]) * room >= 2.5 + cut.side) limit -= clamp((1 - (Math.abs(f - cuts[index]) * room) / (cut.side + 1)) * 1.3, 0, 1) * (cut.deep / rows);
          inside = t <= limit;
        }
      }
      if (definition.undercut && !inCrown) inside = false;
      if (!inside) continue;
      const run = flow(ctx, pole, x, y);
      const room = inCrown ? radiusX * run.squeeze : lanes;
      const lane = (at) => (((inCrown ? (flow(ctx, pole, at, y).column - cx) / radiusX : (at + 0.5 - cx - centre + run.bend) / lanes) + 1) / 2) * count;
      const n = lane(x);
      const lock = locks[lockAt(n)];
      const inLock = clamp((n - lock.index) * 2 - 1, -1, 1);
      const wide = (room * 2) / count;
      const along = clamp((t - 0.06) / Math.max(0.3, limit - 0.06), 0, 1);
      const cell = { across: inLock, wide, along, rest: (limit - t) * rows, x, y };
      const seam = locks[lockAt(lane(x + ctx.away))] !== lock;
      const nx = across * 0.78;
      const ny = t < 0.5 ? clamp((y - ctx.domeY) / ctx.radiusY, -1, 0.4) * 0.6 : 0.05;
      // Seen from behind, the nape turns away from the light under the crown. The
      // shade runs through all locks and ends in a point of its own on each.
      const hollow = back ? -0.56 * bump(t + lock.slide * 0.1, long ? 0.98 : 0.92, 0.26) * (1 - Math.abs(inLock) * 0.26) : 0;
      let slot = definition.buzz ? tone(rendering, nx, ny, x, y) : lockSlot(ctx, lock, { ...cell, nx, ny, seam, bias: hollow });
      let color = -1;
      if (!back && !rendering.lightNone) {
        // Hair behind the head is one step darker, and behind the neck it sits in
        // the shadow of the head. Only the outermost lit lock keeps its value.
        const shaded = side ? t < 1.2 && u * d > -0.62 : Math.abs(u) < 0.98 && t < 1.3;
        if (t > 0.5 && shaded) slot = RAMP.deep;
        else if (across * ctx.away > -0.62 || t < 0.5) slot = darker(slot);
      }
      if (ctx.fine && !definition.buzz && !seam && (back || !behindHead(x, y)))
        slot = inCrown
          ? fineStrand(ctx, slot, 5, run.column - cx, flowStep(ctx, pole, x, y), Math.hypot(x + 0.5 - pole, y - ctx.domeY + ctx.radiusY))
          : fineStrand(ctx, slot, 6, ((x + 0.5 - cx - centre + run.bend) / lanes) * radiusX, [radiusX / lanes, radiusX / lanes], y - top);
      if (back) color = haloColor(ctx, lock.slide, cell);
      if (back && color < 0) slot = echoes(ctx, slot, lock.slide, cell);
      // Long hair catches a second, softer light where it falls over the back.
      // Shorter hair ends there, and a light on the tips would look like beads.
      if (color < 0 && len > 1.6 && t > 1 && ctx.depth && ctx.halo.level > 1 && ctx.shineAmount > 0.3 && slot > RAMP.deep && Math.abs(across - ctx.halo.lean * 1.6) < ctx.halo.reach * 0.7) {
        const at = (t - lerp(1.24, len, 0.2) + across * across * 0.16) * rows - lock.slide * rows * 0.3 + inLock * inLock * 1.5;
        if (Math.abs(at) < ctx.halo.height * 0.5 * (1 - inLock * inLock) + 0.3 && Math.abs(inLock) < 0.7) color = ctx.shine[RAMP.base];
      }
      const tip = definition.afro ? clamp((crownRadius(ctx, () => 0, x, y) - 0.55) / 0.45, 0, 1) : clamp((t - 0.3) / Math.max(0.3, len - 0.3), 0, 1);
      if (back && definition.buzz) color = clippedColor(ctx, x, y, smooth((t - 0.52) / 0.36));
      grid.set(x, y, color >= 0 ? color : ink(ctx, slot, tip, ctx.locks ? inLock : 0));
    }
  }
  if (back && definition.undercut) shaveSides(ctx, grid);
}

// Clipped hair fades from hair to skin in clean steps. Short strokes, all
// running the same way, tell it from a flat cap once there is room for them.
function clippedColor(ctx, x, y, fade) {
  const { base, palette, values, rendering, cx, top } = ctx;
  const skin = palette.tones(values.skinTone);
  const stroke = ctx.locks > 1 && ctx.rows >= 16 && (y - top) % 3 === 0 && (((x - Math.floor(cx) + (y - top) * 2) % 7) + 7) % 7 < 3;
  const slot = tone(rendering, ((x + 0.5 - cx) / ctx.radiusX) * 0.8, clamp((y - ctx.domeY) / ctx.radiusY, -1, 0.4) * 0.6, x, y);
  if (fade < 0.42) return base[stroke ? darker(slot) : slot];
  if (fade < 0.74) return stroke ? base[RAMP.shadow] : ctx.stubble;
  return skin[RAMP.shadow];
}

// In profile, clipped hair leaves the ear free. Longer hair covers a round ear
// and only parts around a pointed one.
function profileEar(ctx) {
  const { side, metrics, values, definition } = ctx;
  if (!side) return null;
  const ear = earPolygon(metrics, values, 1);
  if (ear.points) return (x, y) => nearPolygon(ear.points, x, y);
  if (!definition.buzz && !definition.undercut) return null;
  return (x, y) => Math.hypot((x + 0.5 - ear.x) / (ear.rx + 0.5), (y + 0.5 - ear.y) / (ear.ry + 0.5)) < 1;
}

function shaveSides(ctx, grid) {
  const { cx, top, rows, half, side, back, d } = ctx;
  const y0 = Math.round(top + rows * 0.24);
  const y1 = top + rows * (side || back ? 0.86 : 0.62);
  const onEar = profileEar(ctx);
  for (let y = y0; y < y1; y++)
    for (let x = Math.floor(cx - half - 1); x <= cx + half; x++) {
      const u = (x + 0.5 - cx) / half;
      const inside = side ? u * d < 0.3 && u * d > -1 : back ? Math.abs(u) < 0.98 : Math.abs(u) > 0.8 && Math.abs(u) < 1.02;
      if (!inside) continue;
      const t = (y - top) / rows;
      if ((side || back) && t > 0.62 && Math.abs(u) > 1.02 - (t - 0.62) * 1.3) continue;
      if (onEar?.(x, y)) continue;
      grid.set(x, y, clippedColor(ctx, x, y, 0.2 + ((y - y0) / Math.max(1, y1 - y0)) * 0.8));
    }
}

function drawFront(ctx, grid) {
  const { definition, cx, top, rows, half, side, d, edge, spikes } = ctx;
  const limit = ctx.radiusX / half;
  const onEar = profileEar(ctx);
  const field = frontLocks(ctx);
  const crown = ctx.domeY - ctx.radiusY;
  for (let i = 0; i < edge.end.length; i++) {
    const x = edge.from + i;
    const u = (x + 0.5 - cx) / half;
    for (let y = Math.floor(crown - rows * 0.55); y < edge.end[i]; y++) {
      const t = (y + 0.5 - top) / rows;
      if (definition.undercut && t > 0.27 && Math.abs(u) > 0.94 && !side) continue;
      if (t < 0.5 || definition.afro ? crownRadius(ctx, spikes, x, y) > 1 : Math.abs(u) > limit + (definition.afro ? -Math.max(0, t - 0.5) * 0.5 : 0)) continue;
      if (side && t > 0.62 && u * d < 0 && Math.abs(u) > limit - Math.max(0, t - 0.62) * (definition.bob || definition.len > 1.18 ? 0.1 : 0.9)) continue;
      if (onEar && (definition.buzz || u * d < 0) && t > 0.44 && t < 0.8 && onEar(x, y)) continue;
      if (definition.buzz) {
        grid.set(x, y, clippedColor(ctx, x, y, 1 - (edge.end[i] - y) / Math.max(2, rows * 0.13)));
        continue;
      }
      const run = flow(ctx, field.pole, x, y, field.fan);
      const lock = field.at(run.column);
      const span = Math.max(1, lock.to - lock.from);
      const cell = {
        across: clamp(((run.column - lock.from) / span) * 2 - 1, -1, 1),
        wide: span * run.squeeze,
        along: clamp((y - crown) / Math.max(1, lock.tip - crown), 0, 1),
        rest: lock.tip - y,
        x,
        y,
      };
      const seam = field.at(flow(ctx, field.pole, x + ctx.away, y, field.fan).column) !== lock;
      let slot = lockSlot(ctx, lock, {
        ...cell,
        nx: ((x + 0.5 - cx) / ctx.radiusX) * 0.74,
        ny: clamp((y - ctx.domeY) / ctx.radiusY, -1, 0.4) * 0.66,
        seam,
      });
      const glint = lock.glint || lock;
      const light = {
        x,
        y,
        across: clamp(((run.column - glint.from) / (glint.to - glint.from)) * 2 - 1, -1, 1),
        wide: (glint.to - glint.from) * run.squeeze,
      };
      const shine = haloColor(ctx, glint.slide, light);
      if (shine < 0) slot = echoes(ctx, slot, glint.slide, light);
      if (ctx.fine && !seam) slot = fineStrand(ctx, slot, 3, run.column - cx, flowStep(ctx, field.pole, x, y, field.fan), Math.hypot(x + 0.5 - field.pole, y - crown));
      grid.set(x, y, shine >= 0 ? shine : ink(ctx, slot, clamp((t - 0.08) / 0.5, 0, 1), ctx.locks ? cell.across : 0));
    }
  }
  if (definition.undercut) shaveSides(ctx, grid);
  drawWave(ctx, grid);
  if (!definition.buzz && !definition.afro) drawLocks(ctx, grid);
}

// Swept and shaved styles carry a wave of hair that is higher than the crown. It
// is drawn in every view, because from behind it still shows above the head.
function drawWave(ctx, grid) {
  const { definition, cx, rows, half, side, back, d } = ctx;
  const s = side ? d : back ? -1 : 1;
  if (definition.swept && !ctx.covered) {
    // A lifted front wave rolls over the parting.
    strand(ctx, grid, {
      path: bezier([cx - s * half * 0.62, ctx.yAt(0.16)], [cx - s * half * 0.3, ctx.yAt(-0.2)], [cx + s * half * 0.9, ctx.yAt(-0.2)], [cx + s * half * 1.5, ctx.yAt(0.62 + ctx.length * 0.3)]),
      width: (t) => rows * (0.12 + ctx.thick * 0.08) * (0.7 + Math.sin(t * Math.PI) * 0.5) * (t > 0.7 ? (1 - t) / 0.3 : 1),
      tipAt: (t) => t * 0.8,
      key: 21,
    });
  }
  if (definition.undercut && !ctx.covered) {
    strand(ctx, grid, {
      path: bezier([cx - s * half * 0.72, ctx.yAt(0.16)], [cx - s * half * 0.4, ctx.yAt(-0.3)], [cx + s * half * 0.7, ctx.yAt(-0.24)], [cx + s * half * 1.06, ctx.yAt(0.5 + ctx.length * 0.3)]),
      width: (t) => rows * (0.13 + ctx.thick * 0.06) * (t > 0.62 ? (1 - t) / 0.38 : 1),
      tipAt: (t) => t,
      key: 22,
    });
  }
}

function nearPolygon(points, x, y) {
  const xs = points.map((point) => point[0]);
  const ys = points.map((point) => point[1]);
  const n = (x + 0.5 - points[0][0]) / (points[1][0] - points[0][0] || 1);
  if (n < -0.1 || n > 1.05) return false;
  const upper = lerp(points[0][1], points[1][1], clamp(n, 0, 1));
  const lower = lerp(points[3][1], points[1][1], clamp(n, 0, 1));
  return x >= Math.min(...xs) - 1 && x <= Math.max(...xs) && y >= Math.min(upper, Math.min(...ys)) - 0.5 && y <= lower + 0.5;
}

// Face-framing locks. Long styles let them fall over the shoulders. They are
// filled row by row between an inner and an outer edge, which keeps both edges
// clean and lets the inner one give way to the eye.
function drawLocks(ctx, grid) {
  const { definition, values, half, rows, cx, rng, side, d, metrics } = ctx;
  const setting = Number(values.sideLockLength ?? 48) / 100;
  if (!values.sideHair || !definition.lock) return;
  const stretch = definition.len > 1.4 ? 0.45 + ctx.length * 1.3 : 0.8 + ctx.length * 0.48;
  const point = ctx.rendering.level("contourTips");
  const clear = side ? 0 : eyeClearance(ctx);
  const eyeEnd = metrics.free.end + 1;
  const blunt = definition.blunt || values.bangs === "hime";
  for (const s of side ? [d] : [-1, 1]) {
    const factor = definition.asymmetric && s < 0 ? 0.35 : definition.lock;
    const free = 0.56 + (0.12 + setting * 0.9) * factor * stretch;
    const end = free > 1 ? 1 + (free - 1) * ctx.drop : free;
    const heavy = definition.panel || (definition.shaggy ? 1.15 : definition.asymmetric && s > 0 ? 1.7 : 1);
    const full = lockWidth(ctx, heavy);
    const outer = side ? half * 0.02 + full / 2 : lockReach(ctx, full);
    const y0 = Math.round(ctx.yAt(0.4));
    const y1 = Math.max(y0 + 2, Math.round(ctx.yAt(end)));
    const drape = Math.min(Math.max(0, end - 1.05) * half * 0.42 * (definition.blunt ? 0.35 : 1), Math.max(0, ctx.room - outer));
    const sway = rng.float(0.4, 1) * half * 0.05;
    const lock = lockCharacter(s > 0 ? 1 : 0, 60 + s);
    lock.start = 2;
    // A broad lock that hangs free ends in two points. It stays fuller until the
    // cut opens. Beside the jaw a cut would only show specks of what lies behind,
    // and on a slim lock it stays narrow enough for the outline to close it.
    const cut = ctx.fine && !blunt && full >= 5 && end > 1.05 ? (full >= 9 ? splitSize(ctx).side : 0) + 0.6 : 0;
    for (let y = y0; y < y1; y++) {
      const t = (y + 0.5 - y0) / (y1 - y0);
      const wave = ctx.bend || isCurly(ctx) ? Math.sin(((y - ctx.top) / ctx.turn) * Math.PI * 2) * Math.max(ctx.bend, half * 0.06) * smooth((y - eyeEnd) / (rows * 0.2)) : 0;
      const swing = wave + drape * smooth((t - 0.35) / 0.65);
      const taper = blunt ? (t > 0.96 ? 0.8 : 1) : t > 0.42 ? Math.max(0.02, 1 - (t - 0.42) / 0.58) ** ([0.5, 0.72, 0.9][point] * (cut ? 0.68 : 1)) : 1;
      // The outer edge runs on from the crown without a bulge: a step of one
      // pixel would break into spurs as soon as the head tilts. Only the inner
      // edge sways. The lock is fine at the temple and fullest at the cheek.
      const gone = full * (1 - taper) * 0.42;
      const far = outer + swing - gone;
      let near = outer - full * taper * (0.78 + 0.22 * smooth(t * 2.4)) - Math.sin(t * Math.PI) * sway + swing - gone;
      // Below the eye the lock may swing in and frame the cheek.
      if (!side) near = Math.max(near, clear - smooth((y - eyeEnd) / (rows * 0.26)) * full);
      // On a small head it meets the face, or a dark line would fill the gap.
      if (!side && rows < 12) near = Math.min(near, half);
      const width = far - near;
      if (width < 0.5) continue;
      const x0 = Math.round(s > 0 ? cx + near : cx - far);
      const x1 = Math.max(x0 + 1, Math.round(s > 0 ? cx + far : cx - near));
      for (let x = x0; x < x1; x++) {
        if (cut && t > 0.74 && Math.abs(x + 0.5 - lerp(x0, x1, s > 0 ? 0.4 : 0.6)) < ((t - 0.74) / 0.26) * cut + 0.3) continue;
        const across = clamp(((x + 0.5 - x0) / (x1 - x0)) * 2 - 1, -1, 1);
        const cell = { across, wide: x1 - x0, along: 0.3 + t * 0.7, rest: y1 - y, x, y };
        // Locks turn with the head: the outer edge faces away from the viewer.
        let slot = lockSlot(ctx, lock, { ...cell, nx: s * 0.34 + across * 0.42, ny: 0, bias: side ? 0 : 0.04 });
        if (slot < RAMP.light && bandOn(ctx, across, y + 0.5 - ctx.yAt(0.66), x1 - x0)) slot++;
        slot = fineStrand(ctx, slot, 60 + s, ((across + 1) / 2) * full, [full / (x1 - x0), full / (x1 - x0)], y - y0);
        grid.set(x, y, ink(ctx, slot, 0.2 + t * 0.8, ctx.locks ? across : 0));
      }
    }
  }
}

// A tail or a ringlet that would leave the canvas swings out less, then gets
// slimmer, and at last hangs closer to the head. One that fits stays as it is.
function fitted({ cx, room, floor }, free, width) {
  const steps = Array.from({ length: 25 }, (_, index) => index / 24);
  // Neither does it reach the ground: a longer one is shortened as a whole.
  const root = free(0)[1];
  const fall = Math.max(...steps.map((t) => free(t)[1])) - root;
  const share = fall > floor - root ? Math.max(0.2, (floor - root) / fall) : 1;
  const path = share < 1 ? (t) => { const [x, y] = free(t); return [x, y > root ? root + (y - root) * share : y]; } : free;
  const away = (t) => Math.abs(path(t)[0] - cx);
  if (Math.max(...steps.map((t) => away(t) + width(t))) <= room) return { path, width };
  const start = away(0);
  const swing = Math.max(0, ...steps.map((t) => away(t) - start));
  const thick = Math.max(...steps.map(width));
  const slim = clamp((room - start - swing * 0.4) / thick, 0.72, 1);
  const calm = swing ? clamp((room - start - thick * slim) / swing, 0.35, 1) : 1;
  const inward = Math.max(0, start + swing * calm + thick * slim - room);
  return {
    path: (t) => {
      const [x, y] = path(t);
      const out = Math.abs(x - cx);
      return [cx + Math.sign(x - cx) * Math.max(0, (out > start ? start + (out - start) * calm : out) - inward), y];
    },
    width: (t) => width(t) * slim,
  };
}

// One tapering ribbon of hair along a path. `width` is a half-width in pixels.
// Every pixel is shaded once, from the nearest point of the path, so the lock
// lines of a long tail stay smooth. Returns the path it took in the end.
function strand(ctx, grid, { path: wanted, width: full, tipAt = null, braid = 0, drill = 0, key = 30, tied = false }) {
  const { rendering, rows } = ctx;
  const { path, width } = fitted(ctx, wanted, full);
  let total = 0;
  let last = path(0);
  for (let i = 1; i <= 24; i++) {
    const next = path(i / 24);
    total += Math.hypot(next[0] - last[0], next[1] - last[1]);
    last = next;
  }
  const steps = Math.max(8, Math.ceil(total * 1.8));
  const nearest = new Float32Array(grid.width * grid.height).fill(Infinity);
  const from = new Int32Array(grid.width * grid.height);
  const samples = [];
  const cells = [];
  let widest = 0;
  for (let i = 0; i <= steps; i++) {
    const s = i / steps;
    const [x, y] = path(s);
    const [ax, ay] = path(Math.min(1, s + 0.02));
    const [bx, by] = path(Math.max(0, s - 0.02));
    const size = Math.hypot(ax - bx, ay - by) || 1;
    const px = (ay - by) / size;
    const py = -(ax - bx) / size;
    let w = width(s);
    const along = s * total;
    if (braid) w *= 0.76 + 0.3 * Math.abs(Math.sin((along / braid) * Math.PI));
    if (drill) w *= 0.84 + 0.2 * Math.abs(Math.sin((along / drill) * Math.PI));
    if (w <= 0.2) continue;
    widest = Math.max(widest, w);
    samples.push({ s, x, y, px, py, w, along });
    // Always sample k = w exactly, or a changing width makes the far edge jitter.
    const count = Math.max(1, Math.ceil((w * 2) / 0.45));
    for (let j = 0; j <= count; j++) {
      const k = ((j / count) * 2 - 1) * w;
      const gx = Math.floor(x + px * k);
      const gy = Math.floor(y + py * k);
      if (!grid.inside(gx, gy)) continue;
      const cell = gy * grid.width + gx;
      const distance = (gx + 0.5 - x) ** 2 + (gy + 0.5 - y) ** 2;
      if (distance >= nearest[cell]) continue;
      if (nearest[cell] === Infinity) cells.push(cell);
      nearest[cell] = distance;
      from[cell] = samples.length - 1;
    }
  }
  const lanes = ctx.locks && !braid && !drill ? clamp(Math.round((widest * 2) / (2.2 + rows * 0.07)), 1, 4) : 1;
  const locks = Array.from({ length: lanes }, (_, index) => ({ ...lockCharacter(index, key + index * 5), start: tied ? 0.05 : 0.12 }));
  const cut = ctx.fine && tied && !drill && widest >= 3 ? splitSize(ctx).side + 1 : 0;
  const cutAt = hash2(key, 101) > 0.5 ? 0.22 : -0.22;
  for (const cell of cells) {
    const gx = cell % grid.width;
    const gy = (cell - gx) / grid.width;
    const { s, x, y, px, py, w, along } = samples[from[cell]];
    const n = clamp(((gx + 0.5 - x) * px + (gy + 0.5 - y) * py) / w, -1, 1);
    // Tied hair may end in two points.
    if (cut && s > 0.8 && Math.abs(n - cutAt) * w < ((s - 0.8) / 0.2) * cut + 0.3) continue;
    // The dark edge of a lane lies where the ribbon turns away from the light.
    const facing = px * rendering.lx + py * rendering.ly * 0.75;
    const dark = facing > 0 ? -1 : 1;
    const tip = tipAt ? tipAt(s) : s;
    const u = (gx + 0.5 - ctx.cx) / ctx.radiusX;
    if (braid || drill) {
      const slot = braid ? braidSlot(ctx, n, along / braid, facing, u) : drillSlot(ctx, n, w, along, drill, facing, u);
      grid.set(gx, gy, ink(ctx, slot, tip));
      continue;
    }
    const q = clamp(((n + 1) / 2) * lanes, 0, lanes - 0.001);
    const lock = locks[Math.floor(q)];
    const inLane = (q - lock.index) * 2 - 1;
    const wide = (w * 2) / lanes;
    const across = inLane * dark * ctx.away;
    const last = dark > 0 ? lock.index === lanes - 1 : lock.index === 0;
    const seam = !last && ((1 - inLane * dark) / 2) * wide < 1;
    // Tied hair starts dark under the ribbon and swells into the light.
    const root = tied ? -0.62 * (1 - smooth(s / 0.13)) : 0;
    // A loose wave on a small head is too narrow for a lit and a shaded half.
    const own = tied || rows >= 12;
    let slot = lockSlot(ctx, lock, { nx: own ? px * n * 0.8 : u * 0.74, ny: own ? py * n * 0.8 : 0, across, wide, along: s, rest: total - along, x: gx, y: gy, seam, bias: root + 0.1 * bump(s, 0.26, 0.14) });
    let color = -1;
    if (tied && ctx.halo.level && wide >= 2.4 && facing * n > -0.3) {
      const glint = (s - 0.27) * total - lock.slide * rows * 0.1 + inLane * inLane * 1.2;
      const height = ctx.halo.level > 1 ? ctx.halo.height * 0.55 : 0.6;
      if (Math.abs(inLane) < 0.72 && Math.abs(glint) < height * (1 - inLane * inLane) + 0.3) color = ctx.shine[ctx.shineAmount > 0.32 ? RAMP.light : RAMP.base];
    }
    if (tied && slot < RAMP.light && bandOn(ctx, inLane, (s - 0.56) * total + lock.slide * rows * 0.12, wide)) slot++;
    slot = fineStrand(ctx, slot, key, (n + 1) * widest, [widest / w, widest / w], along);
    grid.set(gx, gy, color >= 0 ? color : ink(ctx, slot, tip, ctx.locks ? inLane : 0));
  }
  return path;
}

// A plait: lobes from both sides cross in the middle, each half a step later
// than its neighbour, with a dark crease between them. `u` is the place on the
// head, from -1 to 1.
function braidSlot(ctx, n, turns, facing, u) {
  const phase = turns + Math.abs(n) * 0.55 + (n < 0 ? 0 : 0.5);
  const at = phase - Math.floor(phase);
  if (ctx.rows < 12) {
    // A plait of two pixels has no lit and shaded half. It takes the light of
    // the whole head and shows every crossing as one darker step.
    const slot = tone(ctx.rendering, u * 0.74, 0);
    return at < 0.34 ? darker(slot) : slot;
  }
  if (at < 0.24) return RAMP.deep;
  if (ctx.rendering.lightNone) return RAMP.base;
  const lit = n * facing > -0.12;
  if (at > 0.82) return RAMP.shadow;
  // Only the plait on the lit side of the head catches the light.
  return at < 0.62 && lit && u * ctx.away < 0.4 && !ctx.rendering.flat && ctx.locks ? RAMP.light : lit ? RAMP.base : RAMP.shadow;
}

// A corkscrew: every turn shows a lit front and a dark underside. Small heads
// show the turns as single darker steps, like the crossings of a plait.
function drillSlot(ctx, n, w, along, drill, facing, u) {
  const phase = (along + n * w * 0.9) / drill;
  const at = phase - Math.floor(phase);
  if (ctx.rows < 12) {
    const slot = tone(ctx.rendering, u * 0.74, 0);
    return at < 0.34 ? darker(slot) : slot;
  }
  if (at < 0.18) return RAMP.deep;
  if (ctx.rendering.lightNone) return RAMP.base;
  const lit = n * facing;
  if (at < 0.4 || lit < -0.42) return RAMP.shadow;
  return at > 0.6 && at < 0.86 && lit > -0.16 && u * ctx.away < 0.4 && !ctx.rendering.flat && ctx.locks ? RAMP.light : RAMP.base;
}

function drawTails(ctx, grid, front) {
  const { definition, half, rows, thick, length, side, back, d, cx } = ctx;
  const accentRamp = ctx.palette.tones(ctx.values.hairAccessory !== "none" ? ctx.values.hairAccessoryColor : ctx.values.accentColor);
  const reach = Math.min((ctx.longest + 0.02) / 2.35, (0.55 + length * 1.08) * lerp(1, ctx.drop, 0.9));
  const wave = (amount, turns, t) => Math.sin(t * Math.PI * turns) * half * amount * (isCurly(ctx) ? 1.6 : isWavy(ctx) ? 1.3 : ctx.texture === "straight" ? 0.7 : 1);
  const tie = (x, y, size) => {
    const w = Math.max(1, Math.round(Math.min(size, half * 0.24)));
    const h = Math.max(1, Math.round(rows * 0.06));
    front.rect(Math.round(x - w), Math.round(y - h / 2), w * 2, h, accentRamp[RAMP.base]);
    if (w >= 2 && !ctx.rendering.lightNone) front.rect(Math.round(ctx.away > 0 ? x - w : x), Math.round(y - h / 2), w, 1, accentRamp[RAMP.highlight]);
  };
  const spots = [];
  const taper = (w) => (t) => w * (t < 0.12 ? 0.62 + t * 3.2 : t > 0.55 ? Math.sqrt(Math.max(0.02, (1 - t) / 0.45)) : 1);
  if (definition.tail) {
    const w = half * (0.26 + thick * 0.26);
    let from;
    let path;
    let target = grid;
    // A hat presses a high ponytail down, so it leaves from below the brim.
    const height = definition.tail === "high" && ctx.covered ? "side" : definition.tail;
    if (height === "high") {
      // It rises above the tie before it falls. From behind it swings to the
      // other side of the picture and hangs over the back of the head.
      const s = side ? -d : back ? -1 : 1;
      from = side ? [cx - d * half * 0.86, ctx.yAt(0.02)] : [cx + s * half * (back ? -0.16 : 0.32), ctx.yAt(-0.08) - ctx.outset * 0.4];
      const rise = from[1] - clamp((from[1] - ctx.ceiling - w) / 0.42, rows * 0.15, rows * 0.62);
      const curve = back
        ? bezier(from, [from[0] + s * half * 0.5, rise], [from[0] + s * half * 0.95, from[1] + rows * 0.8 * reach], [from[0] + s * half * 0.3, from[1] + rows * 2.05 * reach])
        : bezier(from, [from[0] + s * half * 1.25, rise], [from[0] + s * half * 1.75, from[1] + rows * 0.9 * reach], [from[0] + s * half * 1.05, from[1] + rows * 2.15 * reach]);
      path = (t) => { const p = curve(t); return [p[0] + wave(0.1, 3, t) * t, p[1]]; };
    } else if (height === "low") {
      // Gathered at the nape and brought forward over one shoulder.
      from = side ? [cx - d * half * 0.8, ctx.yAt(0.86)] : [cx + (back ? 0 : half * 0.72), ctx.yAt(back ? 0.92 : 1.02)];
      const s = side ? -d * 0.5 : back ? 0 : 0.3;
      const curve = bezier(from, [from[0] + (back ? 0 : side ? s * half : half * 0.5), from[1] + rows * 0.2], [from[0] + s * half * 0.8, from[1] + rows * 0.7 * reach], [from[0] - (back ? 0 : half * 0.12), from[1] + rows * 1.5 * reach]);
      path = (t) => { const p = curve(t); return [p[0] + wave(0.08, 3, t) * t, p[1]]; };
      target = side ? grid : front;
    } else {
      const s = side ? -d : back ? -1 : 1;
      from = [cx + s * half * (side ? 0.4 : 0.98), ctx.yAt(0.42)];
      const curve = bezier(from, [from[0] + s * half * 0.95, from[1] - rows * 0.18], [from[0] + s * half * 0.95, from[1] + rows * 0.8 * reach], [from[0] + s * half * 0.22, from[1] + rows * 1.75 * reach]);
      path = (t) => { const p = curve(t); return [p[0] + wave(0.1, 3, t) * t, p[1]]; };
    }
    const run = strand(ctx, target, { path, width: taper(definition.tail === "low" ? w * 0.8 : w), tied: true });
    spots.push([...run(0), w * 0.62]);
  }
  if (definition.tails) {
    const short = definition.tails === "short";
    const curled = definition.tails === "curled";
    const w = half * ((short ? 0.34 : 0.25) + thick * (short ? 0.34 : 0.26));
    for (const s of side ? [-d] : [-1, 1]) {
      const from = [cx + s * half * (side ? 0.5 : 1), ctx.yAt(short ? 0.24 : 0.16)];
      const drop = (short ? 0.95 : curled ? 1.65 : 2.35) * reach;
      const curve = short
        ? bezier(from, [from[0] + s * half * 0.9, from[1] - rows * 0.35], [from[0] + s * half * 1.15, from[1] + rows * 0.3], [from[0] + s * half * 0.7, from[1] + rows * drop])
        : bezier(from, [from[0] + s * half * 0.95, from[1] - rows * 0.3], [from[0] + s * half * (curled ? 0.72 : 1.05), from[1] + rows * drop * 0.45], [from[0] + s * half * (curled ? 0.6 : 0.5), from[1] + rows * drop]);
      const run = strand(ctx, grid, {
        path: (t) => { const p = curve(t); return [p[0] + (curled ? 0 : s * wave(0.1, 3, t) * t), p[1]]; },
        width: curled ? (t) => w * 1.15 * (t < 0.1 ? 0.6 + t * 4 : 1 - t * 0.55) : taper(w),
        drill: curled ? Math.max(3, rows * 0.27) : 0,
        tied: true,
        key: 34 + s,
      });
      spots.push([...run(0), w * 0.6]);
    }
  }
  if (definition.braids) {
    const w = half * (0.17 + thick * 0.15);
    for (const s of side ? [d] : [-1, 1]) {
      const from = [cx + s * half * (side ? -0.22 : 0.98), ctx.yAt(0.62)];
      const end = [from[0] + s * half * (side ? -0.1 : 0.12), from[1] + rows * 1.75 * reach];
      const curve = bezier(from, [from[0] + s * half * 0.3, from[1] + rows * 0.4], [from[0] + s * half * 0.34, end[1] - rows * 0.7], end);
      const run = strand(ctx, front, { path: curve, width: (t) => (t > 0.88 ? w * 0.75 * (1 - (t - 0.88) * 5) : w), braid: Math.max(3, rows * 0.17) });
      const at = run(0.88);
      tie(at[0], at[1], w * 0.6);
      // A crown braid ties both sides together over the parting.
      if (!back) spots.push([...run(0), 0]);
    }
    if (!ctx.covered && rows >= 12)
      strand(ctx, front, {
        path: (t) => { const a = Math.PI * (side ? lerp(0.1, 0.9, t) : lerp(0.08, 0.92, t)); return [cx + Math.cos(a) * ctx.radiusX * 0.98, ctx.domeY - Math.sin(a) * (ctx.radiusY * 0.86)]; },
        width: () => Math.max(1, rows * 0.055),
        braid: Math.max(3, rows * 0.15),
        tipAt: () => 0,
      });
  }
  if (definition.ringlets) {
    const w = half * (0.19 + thick * 0.13);
    const drops = side ? [[-d * 0.08, 0.5, 1.45], [-d * 0.4, 0.62, 1.7], [-d * 0.86, 0.56, 1.6]] : [[-1.02, 0.42, 1.55], [1.02, 0.42, 1.55], [-1.36, 0.5, 1.95], [1.36, 0.5, 1.95]];
    drops.forEach(([u, start, end], index) => {
      const x = ctx.xAt(u);
      strand(ctx, index < (side ? 1 : 2) ? front : grid, {
        path: (t) => [x + Math.sign(u) * Math.sin(t * Math.PI) * half * 0.12, ctx.yAt(lerp(start, start + (end - start) * (0.5 + length * 1.2) * lerp(1, ctx.drop, 0.6), t))],
        width: (t) => w * (t < 0.15 ? 0.7 + t * 2 : 1.05 - t * 0.5),
        drill: Math.max(3, rows * 0.23),
      });
    });
    if (back) for (const u of [-0.55, 0, 0.55]) strand(ctx, grid, { path: (t) => [ctx.xAt(u), ctx.yAt(lerp(0.6, 1 + (0.4 + length) * ctx.drop, t))], width: (t) => w * (1.05 - t * 0.5), drill: Math.max(3, rows * 0.23) });
  }
  for (const [x, y, size] of spots) if (size) tie(x, y, size);
  return spots;
}

function drawBuns(ctx, grid) {
  const { definition, half, rows, cx, thick, side, d, outset, length, rendering } = ctx;
  if (ctx.covered) return;
  const accentRamp = ctx.palette.tones(ctx.values.accentColor);
  const ball = (x, y, r) => {
    ellipse(grid, x, y, r, r * 0.92, (nx, ny, px, py) => {
      const slot = tone(rendering, nx, ny, px, py);
      const lit = nx * rendering.lx + ny * rendering.ly;
      const radius = Math.hypot(nx, ny);
      // Hair wound around itself: one spiral crease and a curved glint.
      if (ctx.halo.level && ctx.shineAmount > 0.2 && radius > 0.44 && radius < 0.44 + Math.max(0.2, 1.1 / r) && lit > radius * 0.72) return ctx.shine[RAMP.light];
      const swirl = Math.sin(Math.atan2(ny, nx) * 2 + radius * 5.5);
      return ink(ctx, ctx.locks > 1 && swirl > 0.82 && radius > 0.24 ? darker(slot) : slot);
    });
  };
  if (definition.bun) {
    const r = half * (0.36 + thick * 0.18 + length * 0.14);
    const x = cx - (side ? d * half * 0.62 : 0);
    const y = ctx.yAt(-0.02) - outset - r * 0.55;
    ball(x, y, r);
    const w = Math.max(1, Math.round(r * 0.62));
    grid.rect(Math.round(x) - w, Math.round(y + r * 0.72), w * 2, Math.max(1, Math.round(rows * 0.05)), accentRamp[RAMP.base]);
  }
  if (definition.buns) {
    const r = half * (0.3 + thick * 0.14);
    for (const s of side ? [-d] : [-1, 1]) ball(cx + s * Math.min(half * (side ? 0.5 : 0.8), ctx.room - r), ctx.yAt(0.02) - outset * 0.7, r);
  }
}

function drawAhoge(ctx, grid) {
  const { definition, values, half, rows, cx, outset, side, d } = ctx;
  if ((!definition.ahoge && !values.ahoge) || ctx.covered || definition.buzz) return;
  const s = side ? d : 1;
  const y = ctx.yAt(0.03) - outset;
  const size = definition.ahoge ? 1.25 : 1;
  // The arc is 0.28 heads high. Over tall hair it stays flatter, because without
  // its top only the tip would be left, floating beside the head.
  const rise = clamp((y - ctx.ceiling - 1) / (rows * 0.28 * size), 0.2, 1);
  strand(ctx, grid, {
    path: bezier([cx - s * half * 0.08, y + rows * 0.08], [cx - s * half * 0.4 * size, y - rows * 0.26 * size * rise], [cx + s * half * 0.3 * size, y - rows * 0.36 * size * rise], [cx + s * half * 0.66 * size, y - rows * 0.1 * rise]),
    width: (t) => Math.max(0.7, rows * 0.056 * (1.15 - t)),
    tipAt: (t) => t * 0.7,
  });
}

function drawHairAccessory(ctx, grid, spots) {
  const { values, palette, half, rows, cx, side, back, d, radiusX, outset, rendering } = ctx;
  const kind = values.hairAccessory;
  if (!kind || kind === "none") return;
  const color = palette.tones(values.hairAccessoryColor);
  const gold = palette.fixedRamp("gold");
  const unit = Math.max(1, Math.round(rows / 26));
  // The loop that faces the light is one step brighter than the other.
  const lit = (s) => (rendering.lightNone ? RAMP.base : s === -ctx.away ? RAMP.light : RAMP.base);
  const bow = (x, y, size) => {
    const w = Math.max(2, size);
    for (const s of [-1, 1]) {
      polygon(grid, [[x, y], [x + s * w, y - w * 0.68], [x + s * w * 0.9, y + w * 0.5]], (nx, ny) => color[ny > 0.35 || (w >= 6 && nx * s < -0.5) ? RAMP.shadow : lit(s)]);
      if (w >= 4) polygon(grid, [[x, y + 0.5], [x + s * w * 0.62, y + w * 1.25], [x + s * w * 0.1, y + w * 0.85]], () => color[RAMP.shadow]);
    }
    const knot = Math.max(1, Math.round(w * 0.3));
    grid.rect(Math.round(x) - Math.ceil(knot / 2), Math.round(y) - Math.ceil(knot / 2), Math.max(1, knot), Math.max(1, knot), color[RAMP.highlight]);
  };
  const at = (u) => cx + (side ? -d * Math.abs(u) * 0.6 : u) * half;
  if (kind === "ribbon") {
    const ties = spots.filter((spot) => spot[2]);
    if (ties.length) for (const [x, y] of ties) bow(x, y, half * 0.42);
    else bow(at(0.72), ctx.yAt(0.02) - outset * 0.5, half * 0.5);
  } else if (kind === "hairpin") {
    const s = side ? -d : 1;
    for (let i = 0; i < 2; i++) {
      const x = at(0.46) + s * i * rows * 0.12;
      const long = rows * 0.2;
      grid.line(x + unit, ctx.yAt(0.17) + unit, x + s * long * 0.7 + unit, ctx.yAt(0.17) + long + unit, ctx.base[RAMP.outline], unit);
      grid.line(x, ctx.yAt(0.17), x + s * long * 0.7, ctx.yAt(0.17) + long, color[i ? RAMP.base : RAMP.light], unit + (rows > 18 ? 1 : 0));
    }
  } else if (kind === "flower") {
    const x = at(-0.78);
    const y = ctx.yAt(0.16);
    const r = Math.max(1, rows * 0.085);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      const facing = Math.cos(a) * rendering.lx + Math.sin(a) * rendering.ly;
      ellipse(grid, x + Math.cos(a) * r * 1.15, y + Math.sin(a) * r * 1.15, r, r, () => color[facing > 0.3 ? RAMP.light : facing < -0.6 ? RAMP.shadow : RAMP.base]);
    }
    ellipse(grid, x, y, r * 0.7, r * 0.7, () => gold[RAMP.light]);
  } else if (kind === "tiara") {
    const reach = side ? 0.9 : 0.62;
    for (let x = Math.round(cx - half * reach); x < cx + half * reach; x++) {
      const n = (x + 0.5 - cx) / (half * reach);
      const y = Math.round(ctx.yAt(0.17 + n * n * 0.09));
      grid.rect(x, y, 1, unit + 1, color[Math.abs(n) < 0.5 ? RAMP.light : RAMP.base]);
      onto(grid, x, y + unit + 1, ctx.base[RAMP.outline]);
      // An arch on the band: a bright rim around an open, shaded field.
      const peak = Math.round(rows * 0.2 * Math.max(0, 1 - Math.abs(n) * 1.5));
      if (!back) for (let i = 1; i <= peak; i++) grid.set(x, y - i, color[i > peak - 1 - Math.round(Math.abs(n) * 3) || Math.abs(n) < 0.12 ? RAMP.highlight : RAMP.shadow]);
    }
    if (!back) gem(grid, Math.round(cx) - unit, Math.round(ctx.yAt(0.13)), Math.max(1, unit * 2), palette.tones(values.accentColor), rendering);
  } else if (kind === "headband") {
    const thickness = Math.max(1, Math.round(rows * 0.09));
    for (let x = Math.floor(cx - radiusX); x < cx + radiusX; x++) {
      const n = (x + 0.5 - cx) / radiusX;
      const y = Math.round(domeTop(ctx, x) + rows * (0.09 + 0.02 * n * n));
      const near = !rendering.lightNone && n * ctx.away < 0.35;
      // The back view keeps its hair on another part, so the band draws itself.
      for (let i = 0; i < thickness; i++) (back ? grid.set.bind(grid) : (px, py, slot) => onto(grid, px, py, slot))(x, y + i, color[i === thickness - 1 && thickness > 1 ? RAMP.shadow : i === 0 && near ? RAMP.light : RAMP.base]);
    }
  } else if (kind === "bells") {
    for (const s of side ? [d] : [-1, 1]) {
      const r = Math.max(1.2, rows * 0.085);
      const x = cx + s * (side ? half * 0.1 : Math.min(radiusX - half * 0.12, ctx.room - r));
      const y = ctx.yAt(0.5);
      grid.line(x - r, y - r * 1.5, x + r, y - r * 1.5, color[RAMP.base], unit);
      ellipse(grid, x, y, r, r, (nx, ny) => gold[rendering.lightNone ? RAMP.base : ny > 0.2 ? RAMP.shadow : nx * ctx.away < 0 ? RAMP.highlight : RAMP.base]);
      grid.set(x, y + r * 0.6, gold[RAMP.outline]);
    }
  } else if (kind === "ornament") {
    const r = Math.max(1.4, rows * 0.1);
    const x = Math.min(at(0.86), cx + ctx.room - Math.max(half * 0.3, r * 0.9) - unit);
    const y = ctx.yAt(0.12);
    grid.line(x - half * 0.5, y - rows * 0.24, x + half * 0.3, y + rows * 0.12, gold[RAMP.light], unit);
    ellipse(grid, x, y, r, r, (nx, ny) => color[Math.hypot(nx, ny) < 0.45 ? RAMP.highlight : RAMP.base]);
    for (let i = 0; i < 3; i++) {
      const bx = Math.round(x + (i - 1) * r * 0.9);
      const long = Math.round(rows * (0.22 + (i === 1 ? 0.1 : 0)));
      grid.rect(bx, Math.round(y + r), 1, long, gold[RAMP.base]);
      grid.rect(bx, Math.round(y + r + long), unit, unit, color[RAMP.light]);
    }
  }
}

function drawFacialHair(ctx, grid) {
  const { values, metrics, base, palette, half, rows, top, side, d, cx, rendering } = ctx;
  const kind = values.facialHair;
  if (!kind || kind === "none" || ctx.back) return;
  const mouth = metrics.mouthY;
  const open = mouthCells(metrics, values, palette, ctx.source);
  const cells = new Set();
  ctx.facial = { cells, open };
  const span = (y) => metrics.spans[clamp(y - top, 0, rows - 1)];
  const front = side ? (d > 0 ? 1 : 0) : 0;
  const centre = side ? span(mouth)[front] - (front ? 1 : 0) - d * half * 0.12 : cx;
  const cell = (x, y) => y * grid.width + x;
  const put = (x, y, color) => {
    grid.set(x, y, color);
    cells.add(cell(x, y));
  };
  // Skin stays visible between the eyes and the hair below them. Beside the
  // eyes there has to be a free pixel as well.
  const low = metrics.free.end + (rows >= 16 ? 1 : 0);
  const nearEye = (x) => metrics.free.boxes.some((box) => x >= box.x - 1 && x <= box.x + box.w);
  const eyeEnd = Math.max(...metrics.free.boxes.map((box) => Math.max(Math.abs(box.x - cx), Math.abs(box.x + box.w - cx))));
  // Beards grow in clumps that hang from the cheeks and meet below the chin.
  const clump = Math.max(3, Math.round(rows * 0.15));
  const shade = (x, y) => {
    let slot = tone(rendering, (x + 0.5 - cx) / half, 0.1, x, y);
    // The lower lip and the chin throw the hair below them into shadow.
    if (rows >= 16 && ctx.locks && !rendering.lightNone && (open.has(cell(x, y - 1)) || y >= top + rows * 1.02)) slot = darker(slot);
    if (ctx.locks < 2 || rows < 16) return slot;
    const lean = Math.round(((x + 0.5 - centre) / half) * (y - mouth) * -0.5);
    const column = x - Math.round(centre) + lean + clump * 20;
    const index = Math.floor(column / clump);
    const from = mouth - rows * 0.12 + hash2(index, 5) * rows * 0.16;
    return column % clump === 0 && y > from && y < from + rows * 0.26 ? darker(slot) : slot;
  };
  const moustache = (wide) => {
    const w = Math.max(2, Math.round(half * wide));
    const h = Math.max(rows >= 18 ? 2 : 1, Math.round(rows * 0.055));
    const from = Math.max(metrics.free.end, mouth - h - 1);
    for (let i = 0; i < w; i++) {
      const drop = Math.round(((i / w) ** 1.5) * rows * 0.07);
      for (let j = 0; j < Math.max(1, Math.round(h * (1.3 - i / w))); j++)
        for (const x of side ? [centre - d * i] : [cx + i, cx - 1 - i]) {
          const y = from + drop + j;
          const [left, right] = span(y);
          if (open.has(cell(Math.round(x), y)) || (y < top + rows && (Math.round(x) < left || Math.round(x) >= right))) continue;
          put(Math.round(x), y, base[i === 0 && ctx.locks > 1 && rows >= 16 ? RAMP.deep : RAMP.base]);
        }
    }
  };
  if (kind === "stubble") {
    // A shaded jaw with short strokes: one clean plane, no scattered dots.
    const skin = palette.tones(values.skinTone);
    const from = Math.max(low, Math.round(top + rows * 0.76)) + (rows >= 34 ? 1 : 0);
    for (let y = from; y < top + rows; y++) {
      const [left, right] = span(y);
      for (let x = left; x < right; x++) {
        if (open.has(cell(x, y)) || (side && (x + 0.5 - cx) * d < -half * 0.3)) continue;
        // The upper edge climbs along the cheeks toward the ears.
        const across = Math.abs(x + 0.5 - centre);
        if (y < from + Math.round((1 - Math.min(1, across / half)) * rows * 0.07)) continue;
        const stroke = rows >= 16 && (y - from) % 2 === 0 && (((x - Math.round(cx) + (y - from) * 2) % 6) + 6) % 6 < 2;
        put(x, y, stroke ? base[RAMP.shadow] : skin[RAMP.shadow]);
      }
    }
  } else if (kind === "beard") {
    // The upper edge comes down from the ears, passes below the eyes and sags
    // toward the corners of the mouth, so nose and cheeks stay free.
    const bottom = top + rows * 1.14;
    const sag = rows * 0.08;
    const corner = half * 0.3;
    for (let y = Math.round(top + rows * 0.56); y < bottom; y++) {
      const t = (y - top) / rows;
      const [left, right] = span(Math.min(y, Math.round(top + rows * 0.92)));
      const close = clamp((t - 0.92) / 0.22, 0, 1);
      const middle = (left + right) / 2;
      for (let x = left; x < right; x++) {
        if (open.has(cell(x, y)) || Math.abs(x + 0.5 - middle) > ((right - left) / 2) * Math.sqrt(1 - close * close)) continue;
        const across = side ? (x + 0.5 - cx) * d : Math.abs(x + 0.5 - cx);
        if (side && across < -half * 0.25) continue;
        const behind = side ? across < half * 0.12 && !nearEye(x) : across > eyeEnd + 1;
        const inward = side ? clamp(across / Math.max(1, half * 0.6), 0, 1) : 1 - clamp((across - corner) / Math.max(1, eyeEnd - corner), 0, 1);
        if (!behind && y < Math.min(mouth, low + Math.round(sag * inward))) continue;
        put(x, y, base[shade(x, y)]);
      }
    }
    if (rows >= 16) moustache(0.42);
  } else if (kind === "mustache") moustache(0.5);
  else if (kind === "goatee") {
    moustache(0.3);
    const w = Math.max(1, Math.round(half * 0.3));
    for (let y = mouth + 1; y < top + rows * 1.1; y++) {
      const narrow = Math.max(1, Math.round(w * (1 - clamp((y - mouth) / (rows * 0.3), 0, 0.7))));
      for (let x = Math.round(centre - narrow); x < centre + narrow; x++) if (!open.has(cell(x, y)) && y > mouth + (rows >= 16 ? 1 : 0)) put(x, y, base[shade(x, y)]);
    }
  } else if (kind === "sideburns") {
    for (let y = Math.round(top + rows * 0.48); y < top + rows * 0.88; y++) {
      const [left, right] = span(y);
      const room = side || y >= low ? Infinity : cx - eyeEnd - 1 - left;
      const w = Math.min(room, Math.max(1, Math.round(half * (0.16 + ((y - top) / rows - 0.48) * 0.5))));
      for (let i = 0; i < w; i++)
        for (const x of side ? [Math.round(cx - d * half * 0.02) + d * i] : [left + i, right - 1 - i]) put(x, y, base[shade(x, y)]);
    }
  }
}

function softenInnerLines(ctx, grid, before, inside) {
  if (!["colored", "selective"].includes(ctx.rendering.outlineMode)) return;
  const ramps = [ctx.base, ctx.tip].filter((ramp) => ramp && ramp[RAMP.deep] !== ramp[RAMP.shadow]);
  for (let cell = 0; cell < before.length; cell++) {
    if (before[cell] >= 0 || grid.pixels[cell] < 0) continue;
    const ramp = ramps.find((entry) => entry[RAMP.outline] === grid.pixels[cell]);
    if (ramp && inside(cell % grid.width, Math.floor(cell / grid.width))) grid.pixels[cell] = ramp[RAMP.deep];
  }
}

// Whether a pixel lies on the face below the hairline, or on an eye.
function inFace(ctx, x, y) {
  const span = ctx.metrics.spans[y - ctx.top];
  return !!span && y > ctx.yAt(0.1) && x >= span[0] && x < span[1];
}

function inEye(ctx, x, y) {
  const { top, end, boxes } = ctx.metrics.free;
  return y >= top && y < end && boxes.some((box) => x >= box.x && x < box.x + box.w);
}

// A bump or a dent of a single row in the side contour reads as an error once
// the outline runs around it. Longer flicks stay. This runs before ties and
// ornaments are drawn, so it never has to tell them from hair by their colour.
function tidyContour(ctx, grid) {
  if (ctx.rows < 16) return;
  const { width, height, pixels } = grid;
  const source = pixels.slice();
  for (let y = 1; y < height - 1; y++)
    for (let x = 1; x < width - 1; x++) {
      const cell = y * width + x;
      const own = source[cell];
      const [left, right] = [source[cell - 1], source[cell + 1]];
      if (left >= 0 === right >= 0 || (source[cell - width] >= 0) !== own < 0 || (source[cell + width] >= 0) !== own < 0) continue;
      if (!inFace(ctx, x, y) && !inEye(ctx, x, y)) pixels[cell] = own < 0 ? Math.max(left, right) : -1;
    }
}

// The outline joins the last pixels of a thin tip to their lock. Without one they
// would hang free below the hair, so they are left out.
function dropLoose(ctx, grid) {
  if (ctx.rendering.outline || ctx.rows < 16) return;
  const { width, height, pixels } = grid;
  const seen = new Uint8Array(pixels.length);
  const pieces = [];
  for (let start = 0; start < pixels.length; start++) {
    if (pixels[start] < 0 || seen[start]) continue;
    const piece = [start];
    seen[start] = 1;
    for (const cell of piece) {
      const x = cell % width;
      const y = (cell - x) / width;
      for (let ny = Math.max(0, y - 1); ny <= Math.min(height - 1, y + 1); ny++)
        for (let nx = Math.max(0, x - 1); nx <= Math.min(width - 1, x + 1); nx++) {
          const next = ny * width + nx;
          if (pixels[next] < 0 || seen[next]) continue;
          seen[next] = 1;
          piece.push(next);
        }
    }
    pieces.push(piece);
  }
  const small = Math.max(9, ctx.rows * 0.4);
  const low = Math.ceil(ctx.yAt(0.55)) * width;
  for (const piece of pieces)
    if (pieces.length > 1 && piece.length <= small && piece[0] >= low && !piece.some((cell) => ctx.facial?.cells.has(cell)))
      for (const cell of piece) pixels[cell] = -1;
}

// On a small head a single empty pixel between a lock and the jaw looks like a
// hole in the figure, so the end of the lock closes up.
function meetJaw(ctx, grid, under) {
  if (ctx.rows >= 16 || ctx.side || ctx.back) return;
  const line = ctx.rendering.outline ? 1 : 0;
  const behind = (x, y) => [[0, 0], [0, -line], [-line, 0], [line, 0]].some(([dx, dy]) => under.get(x + dx, y + dy) >= 0);
  ctx.metrics.spans.forEach(([from, to], row) => {
    const y = ctx.top + row;
    for (const [x, s] of [[from - line - 1, -1], [to + line, 1]])
      if (grid.get(x, y) < 0 && grid.get(x + s, y) >= 0 && grid.get(x, y - 1) >= 0 && !behind(x, y)) grid.set(x, y, grid.get(x + s, y));
  });
}

function finish(ctx, grid, style, under = null) {
  if (grid.bounds().empty) return null;
  const { frame, layout, definition, rows } = ctx;
  // Clipped and drawn-on hair blends into skin, so it has no inner outline.
  const blended = definition.buzz || definition.undercut || definition.none;
  // Below sixteen rows a line around the face would fill the face itself, and
  // on a larger head it may not spread over an eye.
  const area = blended ? inFace : ctx.back || ctx.overEyes ? null : rows < 16 ? inFace : inEye;
  const guard = area && ((x, y) => area(ctx, x, y));
  // In profile the front hair ends on top of the back hair. A line there would
  // cut the mass in two; the step in value already separates them.
  const joined = under && ctx.side ? (x, y) => y > ctx.yAt(0.5) && (x + 0.5 - ctx.cx) * ctx.d < 0 && under.get(x, y) >= 0 : null;
  // Stubble is a tint of the skin and has no outline, nor has a beard on a small
  // face. The lips always stay free of it.
  const { cells, open } = ctx.facial || {};
  const shaved = cells && ((x, y) => {
    if (open.has(y * grid.width + x)) return true;
    if ((rows >= 34 && ctx.values.facialHair !== "stubble") || !inFace(ctx, x, y)) return false;
    const beside = [[0, -1], [0, 1], [-1, 0], [1, 0]].filter(([dx, dy]) => grid.get(x + dx, y + dy) >= 0);
    return beside.every(([dx, dy]) => cells.has((y + dy) * grid.width + x + dx));
  });
  const skip = joined || shaved ? (x, y) => !!joined?.(x, y) || !!shaved?.(x, y) || !!guard?.(x, y) : guard;
  // Leave the top canvas row free, so the outline can close over tall hair.
  for (let y = 0; y < Math.min(grid.height, Math.floor(ctx.ceiling)); y++) grid.rect(0, y, grid.width, 1, -1);
  settle(grid);
  const inked = grid.pixels.slice();
  finishOutline(grid, ctx.palette, ctx.values, style, { skip, rendering: ctx.rendering });
  softenInnerLines(ctx, grid, inked, (x, y) => under?.get(x, y) >= 0 || inFace(ctx, x, y));
  evenOutline(grid, inked);
  settle(grid, (x, y) => inked[y * grid.width + x] >= 0);
  if (under) meetJaw(ctx, grid, under);
  const part = trimPart(grid, frame.pivotX, frame.pivotY, headWorld(layout));
  return part.empty ? null : part;
}

// Brows show through the fringe, as in most anime art. Dark seams that touch
// them would turn a clear stroke into a blot, so the hair around it stays calm.
function drawBrows(ctx, grid, pixels) {
  const { base, rows } = ctx;
  const dark = new Set([base[RAMP.deep], base[RAMP.outline]]);
  const covered = pixels.filter(([x, y]) => grid.get(x, y) >= 0);
  if (rows >= 24)
    for (const [x, y] of covered)
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++)
          if (dark.has(grid.get(x + dx, y + dy))) grid.set(x + dx, y + dy, base[RAMP.shadow]);
  for (const [x, y, strength] of covered) grid.set(x, y, base[strength > 1 ? RAMP.outline : RAMP.deep]);
}

// Hair hangs beside the eyes, never over them. Next to the outer corner one more
// pixel stays free, because the outline of the lock needs it.
function clearEyes(ctx, grid) {
  const { definition, metrics, rows } = ctx;
  if (ctx.overEyes) return;
  const room = rows < 16 || definition.buzz || definition.undercut ? 0 : 1;
  const { top, end, boxes } = metrics.free;
  for (const { x, w, outer } of boxes) grid.rect(outer > 0 ? x : x - room, top, w + room, end - top, -1);
}

export function buildHair(layout, values, palette, style, rng = null) {
  const { id, definition } = resolvedHairStyle(values);
  const bearded = values.facialHair && values.facialHair !== "none";
  const nothing = { back: null, front: null, tails: null, style: id };
  if (definition.none && !bearded) return nothing;
  const source = rng || createRandom(1, "hair");
  const ctx = createContext(layout, values, palette, source);
  const { frame, rows } = ctx;
  // Hair reaches lower than the head frame, but keeps its width and origin.
  const height = frame.top + Math.ceil(rows * 4.6) + 8;
  const canvas = () => new Grid(frame.width, height, -1);
  const front = canvas();
  if (definition.none) {
    drawFacialHair(ctx, front);
    return { ...nothing, front: finish(ctx, front, style) };
  }
  const back = canvas();
  const tails = canvas();
  drawBack(ctx, back);
  if (!ctx.back) {
    drawFacialHair(ctx, front);
    drawFront(ctx, front);
  }
  const tidy = (grid) => {
    tidyContour(ctx, grid);
    dropLoose(ctx, grid);
  };
  tidy(back);
  tidy(front);
  const spots = drawTails(ctx, tails, front);
  tidy(tails);
  drawBuns(ctx, front);
  drawAhoge(ctx, front);
  drawHairAccessory(ctx, front, spots);
  if (!ctx.back) {
    clearEyes(ctx, front);
    drawBrows(ctx, front, browPixels(ctx.metrics, values, source));
  }
  return {
    front: finish(ctx, front, style, back),
    back: finish(ctx, back, style),
    tails: finish(ctx, tails, style),
    style: id,
  };
}
