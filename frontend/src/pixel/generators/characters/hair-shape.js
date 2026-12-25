// The styles and the shape they give the hair: volume, length and the lower edge
// of the fringe. No artwork. The face reads it for the shadow of the fringe, hats
// for the room they need.
import { createRandom } from "../core/seed.js";
import { clamp, lerp } from "./draw.js";
import { HAIR_STYLE_ALIASES } from "./hair-aliases.js";

// `len` is the back length in head heights measured from the top of the skull,
// `crown` the volume multiplier and `lock` the side-lock multiplier.
export const HAIR_STYLE_DEFINITIONS = {
  buzz: { category: "short", back: 0.22, volume: 0.78, bangs: "none", texture: "short", crown: 0.12, len: 0.86, lock: 0, buzz: true },
  "short-layered": { category: "short", back: 0.4, volume: 0.96, bangs: "side", layered: true, crown: 1, len: 1.06, lock: 0.42, tips: 3 },
  spiky: { category: "short", back: 0.46, volume: 1.04, bangs: "messy", spikes: true, crown: 1.05, len: 1.1, lock: 0.34, spike: 1 },
  textured: { category: "short", back: 0.52, volume: 1.02, bangs: "wispy", layered: true, crown: 1.35, len: 1.02, lock: 0.5, choppy: true },
  bob: { category: "medium", back: 0.82, volume: 1.02, bangs: "straight", bob: true, crown: 1.1, len: 1.16, lock: 0.8, blunt: true, panel: 1.7 },
  "wolf-cut": { category: "medium", back: 0.95, volume: 1.1, bangs: "messy", layered: true, shaggy: true, crown: 1.45, len: 1.56, lock: 0.7, flare: 1.62, tips: 7 },
  "medium-layered": { category: "medium", back: 1.05, volume: 1.02, bangs: "side", layered: true, crown: 1, len: 1.46, lock: 0.8, flare: 1.26, flip: 1, tips: 5 },
  "side-swept": { category: "medium", back: 0.95, volume: 0.98, bangs: "side", crown: 1.1, len: 1.12, lock: 0.6, swept: true },
  "long-straight": { category: "long", back: 1.9, volume: 1.04, bangs: "straight", crown: 0.95, len: 2.75, lock: 1.45, flare: 1.42, blunt: true },
  "long-wavy": { category: "long", back: 2.0, volume: 1.1, bangs: "curtain", wavy: true, crown: 1.15, len: 2.6, lock: 1.5, flare: 1.62, tips: 6 },
  "long-flowing": { category: "long", back: 2.2, volume: 1.14, bangs: "middle", wavy: true, flowing: true, crown: 1.1, len: 3.05, lock: 1.6, flare: 1.95, tips: 7, sweep: 0.55 },
  "ponytail-high": { category: "ponytail", back: 0.44, volume: 0.96, bangs: "side", tail: "high", crown: 0.75, len: 0.92, lock: 0.75 },
  "ponytail-low": { category: "ponytail", back: 0.46, volume: 0.94, bangs: "side", tail: "low", crown: 0.7, len: 1.02, lock: 0.6 },
  "ponytail-side": { category: "ponytail", back: 0.5, volume: 0.98, bangs: "side", tail: "side", crown: 0.8, len: 0.98, lock: 0.8 },
  "twintails-short": { category: "twintails", back: 0.44, volume: 0.96, bangs: "side", tails: "short", crown: 0.8, len: 0.94, lock: 0.6 },
  "twintails-long": { category: "twintails", back: 0.48, volume: 1, bangs: "side", tails: "long", crown: 0.85, len: 0.94, lock: 0.8 },
  "twintails-curled": { category: "twintails", back: 0.48, volume: 1.04, bangs: "side", tails: "curled", crown: 0.9, len: 0.94, lock: 0.6 },
  curly: { category: "curly", back: 0.92, volume: 1.16, bangs: "wispy", curls: true, crown: 1.7, len: 1.38, lock: 0.7, flare: 1.42, tips: 5 },
  ringlets: { category: "curly", back: 1.25, volume: 1.2, bangs: "curtain", curls: true, ringlets: true, crown: 1.05, len: 1.1, lock: 0 },
  afro: { category: "curly", back: 0.7, volume: 1.45, bangs: "wispy", afro: true, crown: 3.4, len: 1, lock: 0 },
  braids: { category: "fantasy", back: 0.5, volume: 0.98, bangs: "side", braids: true, crown: 0.8, len: 1, lock: 0.3 },
  ornamental: { category: "fantasy", back: 0.62, volume: 1.05, bangs: "hime", ornament: true, crown: 1, len: 2.4, lock: 1.5, flare: 1.5, buns: true, blunt: true },
  asymmetrical: { category: "special", back: 1.0, volume: 1, bangs: "side", asymmetric: true, crown: 1.05, len: 2.3, lock: 1.9, flare: 1.5, tips: 4 },
  ahoge: { category: "special", back: 0.54, volume: 1, bangs: "side", ahoge: true, crown: 1.05, len: 1.2, lock: 0.8, flip: 0.6, tips: 5 },
  undercut: { category: "special", back: 0.42, volume: 0.88, bangs: "side", undercut: true, crown: 1.5, len: 0.86, lock: 0 },
  bun: { category: "medium", back: 0.58, volume: 1, bangs: "side", bun: true, crown: 0.7, len: 0.98, lock: 0.7 },
  none: { category: "none", back: 0, volume: 0, bangs: "none", none: true },
};

// Rig parts are cropped at this size (see trimPart).
export const PART_LIMIT = 256;

export function resolvedHairStyle(values = {}) {
  const requested = values.hairstyle || "short-layered";
  const id = HAIR_STYLE_ALIASES[requested] || requested;
  return { id, definition: HAIR_STYLE_DEFINITIONS[id] || HAIR_STYLE_DEFINITIONS["short-layered"] };
}

const CAPPING_HATS = new Set(["hat", "helmet", "hood", "beret", "cap", "sunhat", "veil"]);

// How far hair stands off the skull, in pixels. Hats use it to clear the hair.
export function hairOutset(layout, values) {
  const { definition } = resolvedHairStyle(values);
  if (definition.none) return 0;
  const volume = Number(values.hairVolume ?? 52) / 100;
  const outset = layout.headW * (0.035 + volume * 0.13) * (definition.crown ?? 1);
  const limit = CAPPING_HATS.has(values.headwear) ? layout.headW * 0.1 : layout.headW * 0.42;
  return Math.max(definition.buzz ? 0.5 : 1, Math.min(limit, outset));
}

// What stands out from the contour of the crown: spikes of some strength, or a
// bump for every curl. `reach` is how far they go, in head heights.
function crownRelief(definition, texture, form, covered) {
  if (covered) return { strength: 0, reach: 0 };
  if (form === "coil" || form === "curl") return { strength: 0, reach: definition.afro ? 0.055 : 0.07 };
  const strength = definition.spike ? 1 : texture === "spiky" ? 0.72 : definition.shaggy ? 0.46 : definition.choppy ? 0.34 : texture === "layered" ? 0.22 : 0;
  return { strength, reach: strength * 0.34 };
}

// How the strands run. The form decides the flow of the locks and their shading.
function strandForm({ definition, texture }) {
  if (definition.afro || texture === "coily") return "coil";
  if (definition.curls || texture === "curly") return "curl";
  if (definition.wavy || texture === "wavy") return "wave";
  return "straight";
}

// Head-relative space: u is -1..1 across the skull, t is 0..1 from skull to chin.
// The shape holds everything that needs no palette, because the head reads it
// too: its forehead shadow follows the fringe that is really there.
export function hairShape(layout, values, metrics) {
  const { frame, rendering, side } = metrics;
  const { id, definition } = resolvedHairStyle(values);
  const outset = hairOutset(layout, values);
  const { cx, top, rows, half } = frame;
  const texture = values.hairTexture || "straight";
  const form = strandForm({ definition, texture });
  const covered = CAPPING_HATS.has(values.headwear);
  const radiusY = rows * 0.46 + outset * (definition.afro ? 0.9 : 1.05);
  // Volume beside the head ends where the canvas does, spikes and curls included.
  const relief = crownRelief(definition, texture, form, covered);
  const radiusX = Math.min(half + outset, Math.max(half + 1, metrics.hairRoom - relief.reach * rows));
  const spread = (relief.reach * rows * radiusX) / radiusY;
  return {
    layout, values, metrics, frame, rendering, id, definition, outset, texture, cx, top, rows, half, side,
    back: values.view === "back",
    d: metrics.facingSign,
    form,
    covered,
    // Only a fringe can hang over the eyes, not the sides of a bare forehead.
    overEyes: Boolean(values.bangsCoverEyes) && resolvedBangs(values, definition) !== "none",
    radiusX,
    room: metrics.hairRoom,
    // How much of the relief fits beside the head, from 0 to 1.
    relief: { ...relief, beside: spread ? clamp((metrics.hairRoom - radiusX) / spread, 0, 1) : 1 },
    floor: top + layout.floorY - layout.headTop,
    domeY: top + rows * 0.46,
    radiusY,
    length: Number(values.hairLength ?? 42) / 100,
    thick: Number(values.hairThickness ?? 50) / 100,
    // Below this size a dark line around the face would fill the face itself.
    line: rows < 16 || !rendering.outline ? 0 : rendering.outlineThickness,
    yAt: (t) => top + t * rows,
    xAt: (u) => cx + u * half,
  };
}

// Distance from the face centre to the outer corner of the eyes, in pixels.
const eyeEdge = (shape) => shape.metrics.free.out;

// Side hair stays outside this distance at eye level: the eye, the outline of
// the lock and a sliver of skin between them.
export const eyeClearance = (shape) => eyeEdge(shape) + shape.line + Math.max(1, Math.round(shape.rows * 0.05));

// Screen column of a fringe position. In profile the fringe hangs at the front.
const fringeColumn = ({ side, d, cx, half }, u) => (side ? cx + d * half * lerp(0.06, 1, (u + 0.9) / 1.9) : cx + u * half);

const resolvedBangs = (values, definition) => (values.bangs && values.bangs !== "auto" ? values.bangs : definition.bangs);

// Tufts: [from, to, tip position, root height, tip height, sharpness]. `part`
// is where the hair divides; all locks of the crown run toward it.
function fringeTufts(shape, rng) {
  const { definition, values, length, thick, rows, half, metrics, rendering } = shape;
  const type = resolvedBangs(values, definition);
  const point = rendering.level("contourTips");
  const reach = (length - 0.42) * 0.12 + [-0.02, 0, 0.015][point];
  const sharp = [0.8, 1, 1.15][point];
  const jitter = (amount) => rng.float(-amount, amount);
  const limit = 1 + shape.outset / half;
  // Tips are two or three pixels broad; a lone pixel would read as a splinter.
  const soft = [1.3, 1, 0.7][point] / half;
  const tufts = [];
  const add = (from, to, tip, root, end, power = 0.8) =>
    tufts.push({ from, to, soft, tip: clamp(tip + jitter(0.04), from, to), root, end: end + reach + jitter(0.018), power: power * (1.25 - thick * 0.5) * sharp });
  let part = 0;
  if (type === "none") return { type, tufts, part };
  if (type === "straight" || type === "hime") {
    const count = type === "hime" ? 5 : 6;
    for (let i = 0; i < count; i++) {
      const from = lerp(-0.86, 0.86, i / count);
      const to = lerp(-0.86, 0.86, (i + 1) / count);
      add(from, to, (from + to) / 2, type === "hime" ? 0.43 : 0.36, type === "hime" ? 0.45 : 0.46, 0.5);
    }
    if (type === "hime" && !shape.side) {
      const edge = Math.max(0.7, eyeClearance(shape) / half);
      tufts.push({ from: -limit, to: -edge, tip: -0.92, root: 0.86, end: 0.9 + reach, power: 0.2, block: true });
      tufts.push({ from: edge, to: limit, tip: 0.92, root: 0.86, end: 0.9 + reach, power: 0.2, block: true });
    }
  } else if (type === "side") {
    part = -0.42;
    add(-0.92, part, -0.8, 0.14, 0.52, 0.66);
    add(part, 0.06, -0.02, 0.1, 0.42, 0.72);
    add(0, 0.46, 0.4, 0.22, 0.47, 0.66);
    add(0.4, 0.8, 0.74, 0.28, 0.54, 0.66);
    add(0.7, 0.98, 0.94, 0.4, 0.62, 0.8);
  } else if (type === "middle") {
    for (const s of [-1, 1]) {
      const span = (a, b, tip, root, end, power) => (s > 0 ? add(a, b, tip, root, end, power) : add(-b, -a, -tip, root, end, power));
      span(0, 0.44, 0.38, 0.07, 0.36, 0.95);
      span(0.38, 0.76, 0.7, 0.22, 0.5, 0.7);
      span(0.68, 0.98, 0.92, 0.38, 0.64, 0.8);
    }
  } else if (type === "curtain") {
    for (const s of [-1, 1]) {
      const span = (a, b, tip, root, end, power) => (s > 0 ? add(a, b, tip, root, end, power) : add(-b, -a, -tip, root, end, power));
      span(0, 0.56, 0.54, 0.06, 0.4, 0.62);
      span(0.44, 0.98, 0.86, 0.32, 0.76, 0.6);
    }
  } else if (type === "messy") {
    part = 0.1;
    const cuts = [-0.96, -0.62, -0.3, 0.04, 0.34, 0.66, 0.98];
    for (let i = 0; i < cuts.length - 1; i++) {
      const long = i % 2 === 0;
      add(cuts[i] - 0.03, cuts[i + 1] + 0.03, lerp(cuts[i], cuts[i + 1], rng.float(0.15, 0.85)), 0.22, (long ? 0.55 : 0.42) + jitter(0.05), 0.92);
    }
  } else {
    // Wispy: narrow separated strands with forehead between them. Their number
    // follows the head, because gaps under three pixels would close up again.
    part = -0.14;
    const count = clamp(Math.round(rows / 5), 3, 6);
    for (let i = 0; i < count; i++) {
      const u = lerp(-0.84, 0.86, i / (count - 1));
      const width = (0.13 + thick * 0.06) * Math.sqrt(6 / count);
      add(u - width, u + width, u + 0.05, 0.15, 0.47 + (Math.abs(u) > 0.7 ? 0.1 : 0), 1.05);
    }
  }
  // One heavy side falls across the brow.
  if (definition.asymmetric) for (const tuft of tufts) if (tuft.tip > 0.2) tuft.end += 0.13;
  if (shape.overEyes) {
    for (const tuft of tufts) if (!tuft.block) tuft.end = Math.max(tuft.end + 0.12, 0.7 - Math.abs(tuft.tip) * 0.04);
    return { type, tufts, part };
  }
  // Tufts above an eye stop short of the lid, each at its own height.
  const free = eyeGap(shape, type) / rows;
  const blunt = type === "straight" || type === "hime";
  tufts.forEach((tuft, index) => {
    const x = fringeColumn(shape, tuft.tip);
    if (tuft.block || !metrics.free.boxes.some((box) => x >= box.x - 1.5 && x <= box.x + box.w + 1.5)) return;
    tuft.end = Math.min(tuft.end, free - (rows >= 16 && index % 2 ? 1 / rows : 0));
    tuft.root = Math.min(tuft.root, tuft.end - (blunt ? 0.05 : 0.17));
  });
  return { type, tufts, part };
}

// Head rows the fringe may cover above an eye. Its outline and a little skin
// have to fit in between, or the lid and the fringe melt into one dark bar.
function eyeGap({ rows, line, metrics }, type) {
  const blunt = type === "straight" || type === "hime";
  const gap = rows < 12 ? (blunt ? 0 : 1) : Math.max(1, line + Math.round(rows * 0.012));
  return Math.max(1, metrics.free.top - metrics.top - gap);
}

function fringeBottom(tufts, u, hairline) {
  let bottom = hairline;
  let owner = -1;
  tufts.forEach((tuft, index) => {
    if (u < tuft.from || u > tuft.to) return;
    const soft = tuft.soft || 0;
    const reach = u < tuft.tip ? (u - tuft.from + soft) / Math.max(0.01, tuft.tip - tuft.from) : (tuft.to - u + soft) / Math.max(0.01, tuft.to - tuft.tip);
    const value = lerp(tuft.root, tuft.end, Math.pow(clamp(reach, 0, 1), tuft.power));
    if (value > bottom) {
      bottom = value;
      owner = index;
    }
  });
  return { bottom, owner };
}

export const BEHIND = 100;

// The lower edge of the front hair. For every column from `from` on: the first
// row below the hair and the tuft that ends there. The head draws its forehead
// shadow from the same numbers, so detail settings must not change them.
export function fringeEdge(layout, values, metrics, rng = null) {
  const shape = hairShape(layout, values, metrics);
  const { definition, cx, top, rows, half, side, d } = shape;
  const fringe = fringeTufts(shape, createRandom(rng?.seed ?? 1, "fringe"));
  const { type, tufts } = fringe;
  const hairline = definition.buzz ? 0.24 : definition.afro ? 0.24 : type === "none" ? 0.17 : 0.14;
  const from = Math.floor(cx - half * 2.4);
  const count = Math.ceil(half * 4.8) + 2;
  const end = new Int16Array(count);
  const owner = new Int16Array(count);
  const free = top + eyeGap(shape, type);
  for (let i = 0; i < count; i++) {
    const x = from + i;
    const u = (x + 0.5 - cx) / half;
    // Without a fringe the hairline arches over the brow and meets the temples.
    const arch = tufts.length ? hairline : hairline - 0.02 + 0.3 * Math.min(1, Math.abs(u)) ** 3;
    let { bottom, owner: tuft } = fringeBottom(tufts, u, arch);
    if (side) {
      // In profile the fringe hangs at the front and the mass sits behind the ear.
      const f = u * d;
      const across = lerp(-0.9, 1, clamp((f - 0.06) / 0.94, 0, 1));
      const found = fringeBottom(tufts, across, tufts.length ? hairline : hairline + 0.24 * clamp((0.42 - f) / 0.36, 0, 1) ** 2);
      bottom = f > 0.06 ? found.bottom : definition.buzz ? 0.62 : 0.5;
      tuft = f > 0.06 ? found.owner : BEHIND + clamp(Math.floor((0.06 - f) / 0.27), 0, 4);
      if (f <= 0.06 && !definition.undercut && !definition.buzz) {
        const behind = f < -0.2;
        const nape = Math.min(1.06, Math.max(0.78, backLength(shape)));
        bottom = behind ? nape - Math.max(0, -f - 0.55) * 0.5 : values.sideHair ? 0.56 + (Number(values.sideLockLength) / 100) * 0.55 * Math.max(0.4, definition.lock) : 0.48;
        if (values.backHair === false && behind) bottom = 0.6;
      }
      if (f <= 0.06 && definition.buzz) bottom = f < -0.2 ? 0.82 - Math.max(0, -f - 0.6) * 0.6 : 0.5;
    } else if (Math.abs(u) > 0.84) {
      const temple = definition.undercut ? 0.26 : definition.buzz ? 0.46 : definition.afro ? 0.74 + (Math.abs(u) - 0.84) * 0.5 : values.sideHair === false ? 0.42 : 0.56;
      // On tiny heads the outermost skin column belongs to the face.
      const fit = rows < 12 && Math.abs(u) < 1 ? (metrics.free.top - top) / rows : 1;
      bottom = Math.max(bottom, Math.min(fit, temple - (Math.abs(u) - 0.84) * 0.2));
    }
    end[i] = top + Math.round(bottom * rows);
    // Whatever a neighbouring tuft adds, no eye disappears under the hair.
    if (!shape.overEyes && metrics.free.boxes.some((box) => x >= box.x - (rows < 12 ? 0 : 1) && x < box.x + box.w + (rows < 12 ? 0 : 1))) end[i] = Math.min(end[i], free);
    owner[i] = tuft;
  }
  closeNotches(end, shape.line ? 3 + Math.floor(rows / 40) : 2);
  return { ...fringe, hairline, from, end, owner };
}

// Gaps narrower than `size` columns would fill up with outline and turn the
// fringe into a comb, so the hair closes over them.
function closeNotches(end, size) {
  const reach = size - 1;
  const source = end.slice();
  const count = end.length;
  for (let i = 0; i < count; i++) {
    let lowest = Infinity;
    for (let shift = -reach; shift <= 0; shift++) {
      let highest = -Infinity;
      for (let k = 0; k <= reach; k++) highest = Math.max(highest, source[clamp(i + shift + k, 0, count - 1)]);
      lowest = Math.min(lowest, highest);
    }
    end[i] = Math.max(source[i], lowest);
  }
}

// How far the tips of layered hair reach below its length, in head heights.
const LONGEST_TIP = 0.24;

export function backLength(shape) {
  const { definition, length, layout, rows, outset } = shape;
  if (definition.len > 1.4) {
    // Long hair is measured against the body, so it reaches the same landmark on
    // a chibi and on a tall figure instead of a fixed number of head heights.
    const drop = clamp((layout.groundY - layout.chinY) / rows / 3.2, 0.42, 1.7);
    // It never reaches the ground, or its tips would be cut off there.
    const floor = Math.max(1.2, (layout.floorY - layout.headTop) / rows - LONGEST_TIP);
    return Math.min(floor, PART_LIMIT / rows - 0.57 - outset / rows, 1 + (definition.len - 1) * (0.42 + length * 1.38) * drop);
  }
  return definition.len + (length - 0.42) * (definition.buzz || definition.undercut ? 0.12 : 0.62);
}

// Shading decides pixel by pixel, so a band can leave a single dot behind where
// two edges cross. Such a dot joins the shade most of its neighbours have.
export function settle(grid, only = null) {
  const { width, height, pixels, accents } = grid;
  const source = pixels.slice();
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const cell = y * width + x;
      const color = source[cell];
      if (color < 0 || accents?.has(cell) || (only && !only(x, y))) continue;
      let alone = true;
      for (let dy = -1; dy <= 1 && alone; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          if ((!dx && !dy) || x + dx < 0 || y + dy < 0 || x + dx >= width || y + dy >= height) continue;
          if (source[cell + dy * width + dx] === color) { alone = false; break; }
        }
      if (!alone) continue;
      const votes = [[0, -1], [0, 1], [-1, 0], [1, 0]]
        .filter(([dx, dy]) => x + dx >= 0 && y + dy >= 0 && x + dx < width && y + dy < height)
        .map(([dx, dy]) => source[cell + dy * width + dx])
        .filter((value) => value >= 0);
      let best = -1;
      let most = 0;
      for (const value of votes) {
        const count = votes.filter((other) => other === value).length;
        if (count > most) { most = count; best = value; }
      }
      if (best >= 0) pixels[cell] = best;
    }
}

// Lines inside the figure are softer than its contour: where hair ends on skin or
// on other hair, the outline takes the deep shade instead of the darkest one.
// A selective outline takes its colour from the pixel it borders. Where that
// leaves a single odd pixel in the line, it follows its neighbours instead.
export function evenOutline(grid, before) {
  const { width, height, pixels } = grid;
  const changes = [];
  for (let cell = 0; cell < before.length; cell++) {
    if (before[cell] >= 0 || pixels[cell] < 0) continue;
    const x = cell % width;
    const y = (cell - x) / width;
    const line = [];
    let alone = true;
    for (let dy = -1; dy <= 1 && alone; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        if ((!dx && !dy) || x + dx < 0 || y + dy < 0 || x + dx >= width || y + dy >= height) continue;
        const next = cell + dy * width + dx;
        if (pixels[next] === pixels[cell]) { alone = false; break; }
        if (before[next] < 0 && pixels[next] >= 0) line.push(pixels[next]);
      }
    if (alone && line.length) changes.push([cell, line.sort((a, b) => line.filter((value) => value === b).length - line.filter((value) => value === a).length)[0]]);
  }
  for (const [cell, color] of changes) pixels[cell] = color;
}
