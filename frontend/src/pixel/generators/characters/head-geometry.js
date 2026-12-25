// Where everything on a head lies: outline of skull and jaw, eyes, brows, ears.
// No artwork. Hair, hats and the quality checks measure the face here.
import { characterRendering } from "../../character-engine/shading.js";
import { createRandom } from "../core/seed.js";
import { bump, clamp, lerp, smooth } from "./draw.js";
import { hairOutset, resolvedHairStyle } from "./hair-shape.js";
import { headProfile } from "./proportions.js";

// The oversized drawing frame shared by the head, hair, headwear and glasses.
// One set of coordinates keeps every layer registered; parts are trimmed later.
export function headFrame(layout) {
  const rows = Math.max(3, Math.round(layout.headH));
  const cx = Math.ceil(layout.headW * 1.35) + 8;
  const top = Math.ceil(rows * 1.1) + 8;
  return {
    width: cx * 2,
    height: top + rows + Math.ceil(rows * 0.5) + 6,
    cx,
    top,
    rows,
    half: layout.headW / 2,
    pivotX: cx,
    pivotY: top + rows,
  };
}

export const headWorld = (layout) => ({ x: layout.centerX, y: layout.chinY });

// Up to this many head rows there is no room for a white: an eye is one mark.
export const MARK_ROWS = 8;

// w, h: size. lash: lid weight. iris: iris size. lid: how far the lid hangs.
export const EYE_STYLES = {
  anime: { w: 1, h: 1, lash: 1, iris: 1, lid: 0 },
  large: { w: 1.18, h: 1.22, lash: 1.1, iris: 1.12, lid: 0 },
  round: { w: 1.06, h: 1, lash: 0.8, iris: 0.8, lid: 0, whole: true },
  narrow: { w: 1.16, h: 0.62, lash: 1, iris: 0.86, lid: 0 },
  sharp: { w: 1.14, h: 0.8, lash: 1.5, iris: 0.88, lid: 0.04, wing: 1 },
  droopy: { w: 1.08, h: 0.9, lash: 1, iris: 1, lid: 0.08, sag: 0.24 },
  happy: { w: 1.12, h: 0.7, lash: 1.1, iris: 1, lid: 0, closed: true },
  sleepy: { w: 1.08, h: 0.94, lash: 1.1, iris: 1, lid: 0.36 },
  hunter: { w: 1.16, h: 0.68, lash: 1.7, iris: 0.66, lid: 0.06, wing: 1, whole: true },
  soft: { w: 1.02, h: 0.96, lash: 0.7, iris: 1.04, lid: 0, pale: true },
};

// The widest and the tallest of these styles. Hair and hats leave room for both,
// whatever style is worn, so that choosing another eye never reshapes them.
const EYE_ROOM = {
  w: Math.max(...Object.values(EYE_STYLES).map((style) => style.w)),
  h: Math.max(...Object.values(EYE_STYLES).map((style) => style.h)),
};

// Brow offsets are [inner, outer], positive downward, in face units.
const MOODS = {
  neutral: { brow: [0, 0], mouth: "neutral" },
  happy: { brow: [-0.5, -0.3], mouth: "open-smile", lower: 0.16, blush: 16 },
  sad: { brow: [-1.5, 1], mouth: "frown", lidOuter: 0.3 },
  angry: { brow: [1.8, -1.1], mouth: "grit", lidInner: 0.36 },
  surprised: { brow: [-1.8, -1.8], mouth: "round", iris: 0.72, tall: 1.12 },
  embarrassed: { brow: [-1.2, 0.6], mouth: "wavy", lower: 0.08, blush: 62, sweat: true },
  confident: { brow: [0.5, -0.5], mouth: "smirk", lid: 0.08, raise: 1.3 },
  sleepy: { brow: [0.2, 0.7], mouth: "small", lid: 0.4 },
  tired: { brow: [-0.3, 0.9], mouth: "flat", lid: 0.26, bags: true },
  determined: { brow: [1.3, -0.7], mouth: "flat", lidInner: 0.18 },
  crying: { brow: [-1.6, 1.1], mouth: "wail", lower: 0.14, tears: true, blush: 24 },
  smug: { brow: [0.2, -0.6], mouth: "cat", lid: 0.26, raise: 1.4 },
};

export const moodFor = (values) => MOODS[values.expression] || MOODS.neutral;

// Side view: distance of the face edge and the skull edge from the centre, in
// half head widths. The jaw settings still shape the lower face.
function sideSpans(frame, values) {
  const { rows, half } = frame;
  const jaw = (Number(values.jawWidth ?? 50) - 50) / 50;
  const chin = (Number(values.chinLength ?? 50) - 50) / 50;
  const nose = values.noseStyle === "none" ? 0.02 : 0.07 + (Number(values.noseLength ?? 42) / 100) * 0.12;
  const end = 1 - Math.max(0, -chin) * 0.07;
  return Array.from({ length: rows }, (_, row) => {
    const t = (row + 0.5) / rows;
    if (t > end) return [0, 0];
    const dome = t < 0.42 ? Math.sqrt(Math.max(0, 1 - ((0.42 - t) / 0.42) ** 2)) ** 0.86 : 1;
    const brow = 0.92 * dome;
    const front =
      t < 0.42
        ? brow
        : 0.9 - bump(t, 0.56, 0.08) * 0.05 + bump(t, 0.7, 0.055) * nose -
          smooth((t - 0.72) / 0.2) * 0.1 + smooth((t - 0.84) / 0.12) * (0.03 + chin * 0.07) -
          smooth((t - 0.95) / 0.05) * 0.16;
    const back = t < 0.56 ? dome : lerp(1, -0.12 + jaw * 0.12, smooth((t - 0.56) / (0.4 + jaw * 0.05)));
    return [front * half, back * half];
  });
}

export function faceMetrics(layout, values = {}) {
  const frame = headFrame(layout);
  const { cx, top, rows, half } = frame;
  const side = values.view === "side";
  const facingSign = values.facing === "right" ? 1 : -1;
  const rendering = characterRendering(values, layout);
  // Fill out the jaw and round the last rows, so the chin never ends in a slab.
  const profile = headProfile(layout, values).map((value, row) => {
    const t = (row + 0.5) / rows;
    if (value <= 0 || t < 0.62) return value;
    const full = half * Math.min(1.1, value / half) ** 0.9;
    const end = clamp((t - 0.88) / 0.12, 0, 1);
    return full * Math.sqrt(Math.max(0.16, 1 - end * end * 0.72));
  });
  const spans = side
    ? sideSpans(frame, values).map(([front, back]) => {
        const f = Math.round(front);
        const b = Math.round(back);
        return facingSign > 0 ? [cx - b, cx + f] : [cx - f, cx + b];
      })
    : profile.map((value, row) => {
        // On the smallest heads the chin keeps skin below both eyes. Without it
        // the outline of the jaw would touch the eyes and make them look longer.
        const least = rows <= MARK_ROWS && row >= rows * 0.6 ? Math.min(half, 2) : 1;
        const h = value > 0 ? Math.max(least, Math.round(value)) : 0;
        return [cx - h, cx + h];
      });
  const eyeStyle = EYE_STYLES[values.eyeStyle] ? values.eyeStyle : "anime";
  const look = EYE_STYLES[eyeStyle];
  const mood = moodFor(values);
  const size = clamp(Number(values.eyeSize ?? 60), 0, 100) / 100;
  const marks = rows <= MARK_ROWS;
  const eyeY = clamp(top + Math.round(rows * 0.6), top + 1, top + rows - 2);
  // Both eyes and the bridge must fit inside the face at the eye row.
  const room = Math.max(2, Math.floor(profile[clamp(eyeY - top, 0, rows - 1)] || half) - (rows > 14 ? 1 : 0));
  const inner = Math.max(1, Math.round(layout.headW * (0.045 + (Number(values.eyeSpacing ?? 50) / 100) * 0.12)));
  const eyesOf = (style) => {
    let eyeW = marks ? 1 : Math.max(1, Math.round(layout.headW * (0.15 + size * 0.15) * style.w));
    const eyeH = marks ? (rows > 4 ? 2 : 1) : Math.max(1, Math.round(rows * (0.15 + size * 0.24) * style.h * (mood.tall || 1)));
    if (eyeW + 1 > room) eyeW = Math.max(1, room - 1);
    const gap = clamp(inner, 1, Math.max(1, room - eyeW));
    if (side) eyeW = Math.max(1, Math.round(eyeW * 0.76));
    const sideX = cx + facingSign * Math.round(half * 0.48) - (facingSign > 0 ? Math.floor(eyeW / 2) : Math.ceil(eyeW / 2));
    const eyeBoxes = side
      ? [{ x: sideX, w: eyeW, outer: -facingSign, index: facingSign > 0 ? 1 : 0 }]
      : [
          { x: cx - gap - eyeW, w: eyeW, outer: -1, index: 0 },
          { x: cx + gap, w: eyeW, outer: 1, index: 1 },
        ];
    return { eyeW, eyeH, gap, eyeBoxes, eyeTop: eyeY - Math.floor(eyeH / 2) };
  };
  const { eyeW, eyeH, gap, eyeBoxes, eyeTop } = eyesOf(look);
  const free = eyesOf(EYE_ROOM);
  const px = rows * 0.045;
  const browLift = (Number(values.eyebrowPosition ?? 50) - 50) / 50;
  const mouthY = clamp(
    top + Math.round(rows * (0.855 + ((Number(values.mouthPosition ?? 50) - 50) / 50) * 0.05)),
    Math.min(top + rows - 2, free.eyeTop + free.eyeH),
    top + rows - 2,
  );
  // Ears and horns end before the canvas does. One pixel is left for the
  // outline and one for a head that tilts.
  const spare = 1 + (rendering.outline ? rendering.outlineThickness : 0);
  const hairRoom = Math.max(half + 1, Math.min(layout.centerX, (layout.canvasW ?? Infinity) - layout.centerX) - spare);
  return {
    rendering,
    frame,
    width: frame.width,
    height: frame.height,
    cx,
    top,
    rows,
    half,
    profile,
    spans,
    side,
    eyeStyle,
    eyeY,
    eyeTop,
    eyeW,
    eyeH,
    eyeBoxes,
    eyeSpacingInner: gap,
    // The space that stays free of hair and hats, the same for every eye style.
    free: { top: free.eyeTop, end: free.eyeTop + free.eyeH, gap: free.gap, out: free.gap + free.eyeW, boxes: free.eyeBoxes },
    eyeXs: [cx - gap - Math.ceil(eyeW / 2), cx + gap + Math.floor(eyeW / 2)],
    browY: Math.round(eyeTop - Math.max(1.6, rows * 0.115) - browLift * rows * 0.075),
    unitY: px,
    mouthY,
    // Always leave bare skin between the nose and the mouth.
    noseY: Math.min(Math.round(lerp(eyeTop + eyeH, mouthY, 0.42)), mouthY - Math.max(2, Math.round(rows * 0.11))),
    facingSign,
    limits: {
      left: cx - layout.centerX + spare,
      right: cx - layout.centerX + (layout.canvasW ?? Infinity) - spare,
      top: top - layout.headTop + spare,
    },
    // The widest half-width that hair can take without leaving the canvas.
    hairRoom,
    // How far the hair beside the face and a hood reach, 0 without them.
    hood: values.headwear === "hood" ? half + hairOutset(layout, values) + 1 + Math.max(1, rows * 0.05) : 0,
    locks: values.sideHair && resolvedHairStyle(values).definition.lock ? Math.min(hairRoom, half + hairOutset(layout, values)) : 0,
  };
}

export const insideFace = (metrics, x, y) => {
  const span = metrics.spans[y - metrics.top];
  return !!span && x >= span[0] && x < span[1];
};

// Brow pixels are exposed so the fringe can let the brows show through, the
// usual anime shorthand that keeps an expression readable under heavy bangs.
// The head and the hair share one stream, or an uneven brow would show twice.
export function browPixels(metrics, values, rng = null) {
  const pixels = [];
  const level = metrics.rendering.level("brows");
  if (values.view === "back" || !level) return pixels;
  const mood = moodFor(values);
  const shape = values.eyebrowShape || "soft";
  const thick = Number(values.eyebrowThickness ?? 42) / 100;
  let weight = metrics.rows * (0.018 + thick * 0.062);
  if (shape === "thick") weight = weight * 1.35 + 0.5;
  if (shape === "thin") weight *= 0.55;
  const rowsHigh = level === 1 ? 1 : clamp(Math.round(weight), 1, Math.max(1, Math.round(metrics.rows * 0.11)));
  // One row cannot grow, so on a small head the weight turns into darkness.
  const strength = metrics.rows < 16 ? (weight < 0.5 ? 0 : weight > 0.85 ? 2 : 1) : weight < 0.72 ? 0 : weight > 1.15 ? 2 : 1;
  const uneven = Number(values.asymmetry || 0) > 30 ? (createRandom(rng?.seed ?? 1, "brows").chance(0.5) ? 0 : 1) : -1;
  for (const box of metrics.eyeBoxes) {
    const length = Math.max(2, Math.round(box.w * (shape === "thin" ? 1 : 1.12)));
    for (let k = 0; k < length; k++) {
      const u = length > 1 ? k / (length - 1) : 0;
      const curve = {
        soft: -0.55 * Math.sin(u * Math.PI),
        straight: 0,
        arched: -1.5 * bump(u, 0.66, 0.3),
        angled: 0.7 - u * 1.7,
        thick: -0.3 * Math.sin(u * Math.PI),
        thin: -0.8 * Math.sin(u * Math.PI * 0.9),
      }[shape] ?? 0;
      const raised = mood.raise && box.index === 1 ? -mood.raise : 0;
      const shift = (curve + lerp(mood.brow[0], mood.brow[1], u) + raised) * metrics.unitY;
      const y = Math.round(metrics.browY + shift) - (uneven === box.index ? 1 : 0);
      const x = box.outer > 0 ? box.x + k : box.x + box.w - 1 - k;
      // The outer third tapers.
      const height = u > 0.7 ? Math.max(1, rowsHigh - 1) : rowsHigh;
      for (let i = 0; i < height; i++) pixels.push([x, y + i, strength]);
    }
  }
  return pixels;
}

// Outline points of one human or elven ear, relative to the shared frame.
export function earPolygon(metrics, values, sign) {
  const { cx, top, rows, half, side, facingSign, limits } = metrics;
  const size = Number(values.earSize ?? 42) / 100;
  const shape = values.earShape || "round";
  const y = top + rows * 0.6;
  const full = {
    round: half * (0.1 + size * 0.22),
    pointed: half * (0.42 + size * 0.5),
    long: half * (0.7 + size * 0.75),
    elf: half * (0.3 + size * 0.4),
  }[shape] ?? half * 0.2;
  const tall = rows * (0.08 + size * 0.1);
  // In profile the ear sits behind the jaw hinge and points to the back.
  const direction = side ? -facingSign : sign;
  const root = side ? cx - facingSign * half * 0.2 : cx + sign * (half - Math.max(1, half * 0.12));
  let reach = Math.max(1, Math.min(full, (direction > 0 ? limits.right - root : root - limits.left) - (shape === "round" ? 0 : half * 0.12)));
  // A long ear comes out at the side of a hood, a large one beside the locks. A
  // shorter one stays under them, because one or two pixels of it would look
  // like dirt.
  const cover = metrics.hood || (shape === "round" ? metrics.locks : 0);
  const bulge = shape === "round" ? 1.5 : 1;
  const out = Math.abs(root - cx) + reach * bulge + (shape === "round" ? 0 : half * 0.12) - cover;
  if (cover && !side && out > -1 && out < (metrics.hood ? 2 : 1.2)) reach = Math.max(1, reach - (out + 1) / bulge);
  if (shape === "round")
    return { points: null, x: side ? root : root + sign * reach * 0.5, y, rx: Math.max(1, side ? half * 0.16 + size * half * 0.1 : reach), ry: Math.max(1.2, tall * 1.1), direction };
  const tipY = { pointed: y - rows * (0.12 + size * 0.12), long: y - rows * 0.02, elf: y - rows * (0.26 + size * 0.24) }[shape];
  return {
    points: [
      [root, y - tall],
      [root + direction * (reach + half * 0.12), tipY],
      [root + direction * reach * 0.42, y + tall * 0.35],
      [root, y + tall * 1.1],
    ],
    direction,
    y,
  };
}
