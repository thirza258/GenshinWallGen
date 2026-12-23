// Anime face construction. Eye size and openness come from the eye style, the
// lid curve comes from the eye shape, and the expression only bends the result,
// so each control keeps its own visible effect.
import { Grid } from "../core/pixels.js";
import { createRandom } from "../core/seed.js";
import { RAMP } from "../../character-engine/palette.js";
import { characterRendering, finishOutline, tone } from "../../character-engine/shading.js";
import { bump, clamp, ellipse, lerp, onto, polygon, smooth, trimPart } from "./draw.js";
import { headProfile } from "./proportions.js";

// Every value read while drawing a head. The rig memoises on this list, so a
// key that is missing here would return stale artwork.
export const HEAD_VALUE_KEYS = [
  "faceShape", "jawWidth", "chinLength", "cheeks", "eyeStyle", "eyeShape", "eyeSize",
  "eyeSpacing", "eyeTilt", "irisSize", "irisColor", "irisShape", "pupilSize",
  "heterochromia", "heterochromiaColor", "scleraTint", "eyelashLength", "eyelashDensity",
  "eyeHighlightCount", "eyeHighlightPosition", "eyeHighlightColor", "glowingEyes",
  "animalPupil", "eyebrowShape", "eyebrowThickness", "eyebrowPosition", "noseStyle",
  "noseWidth", "noseLength", "noseBridge", "mouthWidth", "mouthPosition", "lipStyle",
  "lipColor", "mouthStyle", "expression", "earSize", "earShape", "asymmetry", "freckles",
  "moles", "scars", "makeup", "eyeshadowColor", "blush", "facialMarkings", "markingColor",
  "skinTone", "hairColor", "hairstyle", "bangs", "hairVolume", "species", "ageCategory",
  "artStyle", "outline", "outlineStyle", "outlineThickness", "detailLevel",
  "lightDirection", "shadowDirection", "view", "facing",
];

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

// w, h: size. lash: lid weight. iris: iris size. lid: how far the lid hangs.
const EYE_STYLES = {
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

// Fractions of the eye height removed from the top and bottom edge. `u` runs
// from the inner corner (-1) to the outer corner (1).
const EYE_SHAPES = {
  round: { top: (u) => 0.26 * u ** 4, bottom: (u) => 0.3 * u ** 4 },
  almond: {
    top: (u) => 0.34 * Math.max(0, -u) ** 1.6 + 0.1 * Math.max(0, u) ** 2,
    bottom: (u) => 0.24 * Math.max(0, -u) ** 2 + 0.2 * Math.max(0, u) ** 2,
  },
  sharp: { top: (u) => 0.38 * ((1 - u) / 2), bottom: (u) => 0.12 + 0.3 * Math.abs(u) ** 1.5, flick: 1 },
  sleepy: { top: (u) => 0.3 + 0.06 * u * u, bottom: (u) => 0.12 * u * u },
  cat: { top: (u) => 0.44 * ((1 - u) / 2) ** 1.2, bottom: (u) => 0.5 * ((1 + u) / 2) ** 1.6, flick: 2 },
  upturned: { top: (u) => 0.3 * ((1 - u) / 2), bottom: (u) => 0.34 * ((1 + u) / 2), flick: 1 },
  downturned: { top: (u) => 0.44 * ((1 + u) / 2) ** 1.2, bottom: (u) => 0.32 * ((1 - u) / 2), flick: -1 },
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
    : profile.map((value) => {
        const h = value > 0 ? Math.max(1, Math.round(value)) : 0;
        return [cx - h, cx + h];
      });
  const eyeStyle = EYE_STYLES[values.eyeStyle] ? values.eyeStyle : "anime";
  const look = EYE_STYLES[eyeStyle];
  const mood = moodFor(values);
  const size = clamp(Number(values.eyeSize ?? 60), 0, 100) / 100;
  let eyeW = Math.max(1, Math.round(layout.headW * (0.15 + size * 0.15) * look.w));
  const eyeH = Math.max(1, Math.round(rows * (0.15 + size * 0.24) * look.h * (mood.tall || 1)));
  const eyeY = clamp(top + Math.round(rows * 0.6), top + 1, top + rows - 2);
  // Both eyes and the bridge must fit inside the face at the eye row.
  const room = Math.max(2, Math.floor(profile[clamp(eyeY - top, 0, rows - 1)] || half) - (rows > 14 ? 1 : 0));
  const inner = Math.max(1, Math.round(layout.headW * (0.045 + (Number(values.eyeSpacing ?? 50) / 100) * 0.12)));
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
  const eyeTop = eyeY - Math.floor(eyeH / 2);
  const px = rows * 0.045;
  const browLift = (Number(values.eyebrowPosition ?? 50) - 50) / 50;
  const mouthY = clamp(
    top + Math.round(rows * (0.855 + ((Number(values.mouthPosition ?? 50) - 50) / 50) * 0.05)),
    Math.min(top + rows - 2, eyeTop + eyeH + 1),
    top + rows - 2,
  );
  return {
    rendering: characterRendering(values, layout),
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
    eyeXs: [cx - gap - Math.ceil(eyeW / 2), cx + gap + Math.floor(eyeW / 2)],
    browY: Math.round(eyeTop - Math.max(1.6, rows * 0.115) - browLift * rows * 0.075),
    unitY: px,
    mouthY,
    // Always leave bare skin between the nose and the mouth.
    noseY: Math.min(Math.round(lerp(eyeTop + eyeH, mouthY, 0.42)), mouthY - Math.max(2, Math.round(rows * 0.11))),
    facingSign,
  };
}

const insideFace = (metrics, x, y) => {
  const span = metrics.spans[y - metrics.top];
  return !!span && x >= span[0] && x < span[1];
};

// Brow pixels are exposed so the fringe can let the brows show through, the
// usual anime shorthand that keeps an expression readable under heavy bangs.
export function browPixels(metrics, values, rng = null) {
  const pixels = [];
  if (values.view === "back" || metrics.rows < 9) return pixels;
  const mood = moodFor(values);
  const shape = values.eyebrowShape || "soft";
  const thick = Number(values.eyebrowThickness ?? 42) / 100;
  let weight = metrics.rows * (0.018 + thick * 0.062);
  if (shape === "thick") weight = weight * 1.35 + 0.5;
  if (shape === "thin") weight *= 0.55;
  const rowsHigh = clamp(Math.round(weight), 1, Math.max(1, Math.round(metrics.rows * 0.11)));
  const strength = weight < 0.72 ? 0 : weight > 1.15 ? 2 : 1;
  const uneven = Number(values.asymmetry || 0) > 30 ? (rng?.chance(0.5) ? 0 : 1) : -1;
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

function drawIris(grid, metrics, values, palette, box, column, rowsOpen, look, mood) {
  const { eyeTop, eyeH } = metrics;
  const { w } = box;
  const hetero = values.heterochromia && box.index === 1;
  const ramp = palette.tones(hetero ? values.heterochromiaColor : values.irisColor);
  const ink = palette.fixed("ink");
  const shine = palette.nearest(values.eyeHighlightColor || "#fffaf0");
  const size = Number(values.irisSize ?? 58) / 100;
  const shape = values.irisShape || "round";
  let irisW = clamp(Math.round(w * (0.42 + size * 0.5) * look.iris * (mood.iris || 1)), 1, w);
  if (shape === "vertical") irisW = Math.max(1, Math.round(irisW * 0.66));
  if (w >= 4 && irisW >= w) irisW = w - 1;
  const start = Math.floor((w - irisW) / 2);
  const whole = look.whole || mood.iris;
  const irisH = whole ? Math.max(1, Math.round(eyeH * (0.5 + size * 0.36) * (mood.iris || 1))) : eyeH;
  const iy0 = whole ? Math.round(eyeTop + (eyeH - irisH) * 0.55) : eyeTop;
  const iy1 = iy0 + irisH - 1;
  const midY = lerp(iy0, iy1, whole ? 0.5 : 0.52);
  const glow = !!values.glowingEyes;
  for (let k = 0; k < irisW; k++) {
    const { x, from, to } = column(start + k);
    const across = irisW > 1 ? Math.abs((k + 0.5) / irisW * 2 - 1) : 0;
    for (let y = Math.max(from, iy0); y <= Math.min(to, iy1); y++) {
      const v = irisH > 1 ? (y - iy0) / (irisH - 1) : 0.5;
      // Round the lower corners once there are enough pixels to do so.
      if (irisW >= 5 && across > 0.72 && (v > 0.86 || (whole && v < 0.14))) continue;
      let slot;
      if (glow) slot = v < 0.3 ? RAMP.light : v < 0.7 ? RAMP.highlight : RAMP.specular;
      else if (rowsOpen <= 1) slot = RAMP.shadow;
      else if (eyeH <= 4) slot = v < 0.4 ? RAMP.shadow : v < 0.75 ? RAMP.base : RAMP.light;
      else slot = v < 0.3 ? RAMP.deep : v < 0.5 ? RAMP.shadow : v < 0.72 ? RAMP.base : v < 0.92 ? RAMP.light : RAMP.highlight;
      if (!glow && irisW >= 5 && across > 0.7) slot = Math.max(RAMP.outline, slot - 2);
      if (shape === "ring" && irisW >= 3) {
        const ring = Math.hypot(across, ((y - midY) / Math.max(1, irisH / 2)));
        slot = ring > 0.62 ? RAMP.deep : ring > 0.3 ? RAMP.highlight : RAMP.shadow;
      }
      grid.set(x, y, ramp[slot]);
    }
  }
  const pupil = Number(values.pupilSize ?? 48) / 100;
  const paintPupil = (k, y, color) => {
    if (k < 0 || k >= irisW) return;
    const { x, from, to } = column(start + k);
    if (y >= from && y <= to) grid.set(x, y, color);
  };
  const middle = (irisW - 1) / 2;
  if (shape === "star" && irisW >= 2) {
    const arm = Math.max(1, Math.round(irisW * 0.34));
    const cy = Math.round(midY);
    for (let i = -arm; i <= arm; i++) {
      paintPupil(Math.round(middle + i), cy, ramp[RAMP.specular]);
      paintPupil(Math.round(middle), cy + i, ramp[RAMP.specular]);
    }
  } else if (values.animalPupil === "slit") {
    const width = Math.max(1, Math.round(irisW * (0.12 + pupil * 0.16)));
    for (let y = Math.round(midY - irisH * 0.4); y <= Math.round(midY + irisH * 0.4); y++)
      for (let i = 0; i < width; i++) paintPupil(Math.round(middle - (width - 1) / 2) + i, y, ink);
  } else if (values.animalPupil !== "none" && !glow && irisW >= 2 && eyeH >= 3) {
    let width = Math.max(1, Math.round(irisW * (0.18 + pupil * 0.44)));
    if (width % 2 !== irisW % 2 && width + 1 < irisW) width += 1;
    const height = Math.max(1, Math.round(irisH * (0.14 + pupil * 0.42)));
    const y0 = Math.round(midY - height / 2);
    for (let i = 0; i < width; i++)
      for (let j = 0; j < height; j++) {
        if (width >= 4 && height >= 4 && (i === 0 || i === width - 1) && (j === 0 || j === height - 1)) continue;
        paintPupil(Math.round(middle - (width - 1) / 2) + i, y0 + j, irisW === 2 ? ramp[RAMP.outline] : ink);
      }
  }
  // With one or two iris pixels, a highlight would erase the eye colour.
  if (glow || rowsOpen * irisW < 3) return;
  // Highlights stay on the same screen side in both eyes, as one light would.
  const count = clamp(Math.round(values.eyeHighlightCount || 2), 1, 4);
  const lights = [column(start).x, column(start + irisW - 1).x];
  const left = Math.min(...lights);
  const right = Math.max(...lights);
  const big = w >= 13 ? 4 : w >= 9 ? 3 : w >= 5 ? 2 : 1;
  const inset = irisW >= 6 ? 1 : 0;
  const position = values.eyeHighlightPosition || "top-left";
  const hx = position === "top-right" ? right - big + 1 - inset : position === "center" ? Math.round((left + right + 1 - big) / 2) : left + inset;
  const opening = column(Math.floor(w / 2));
  const hy = Math.max(opening.from + (rowsOpen > 5 ? 1 : 0), iy0);
  const dot = (x, y, width, height) => {
    for (let py = y; py < y + height; py++)
      for (let qx = x; qx < x + width; qx++) {
        const k = box.outer > 0 ? qx - box.x : box.x + w - 1 - qx;
        if (k < 0 || k >= w) continue;
        const cell = column(k);
        if (py >= cell.from && py <= cell.to) grid.set(qx, py, shine);
      }
  };
  dot(hx, hy, big, Math.max(1, rowsOpen > 5 ? big : 1));
  const farX = hx <= (left + right) / 2 ? right - inset : left + inset;
  const small = big >= 3 ? 2 : 1;
  if (count > 1 && rowsOpen > 3) dot(farX - (farX === right - inset ? small - 1 : 0), Math.min(opening.to - small, iy1 - small), small, small);
  if (count > 2 && rowsOpen > 4) dot(farX, hy + 1, 1, 1);
  if (count > 3 && rowsOpen > 5) dot(hx + (big > 1 ? 1 : 0), opening.to - 1, 1, 1);
}

function drawEye(grid, metrics, values, palette, skin, box, details) {
  const { eyeH, eyeTop, rendering, unitY } = metrics;
  const look = EYE_STYLES[metrics.eyeStyle];
  const mood = moodFor(values);
  const shape = EYE_SHAPES[values.eyeShape] || EYE_SHAPES.almond;
  const hair = palette.tones(values.hairColor);
  const lash = look.pale ? hair[RAMP.deep] : hair[RAMP.outline];
  const sclera = palette.nearest(values.scleraTint || "#fffaf0");
  const { w, outer } = box;
  const at = (k) => (outer > 0 ? box.x + k : box.x + w - 1 - k);
  const offsetY = details.droop === box.index ? 1 : 0;
  const lashLength = Number(values.eyelashLength ?? 42) / 100;
  const density = Number(values.eyelashDensity ?? 40) / 100;
  const tilt = (Number(values.eyeTilt || 0) / 50) * eyeH * 0.34;
  const shear = (u) => -tilt * u + (look.sag || 0) * eyeH * 0.4 * Math.max(0, u);
  // Tiny eyes keep at most one flick pixel, or the lashes fuse with the outline.
  const flick = Math.min(w < 2 ? 0 : w < 4 ? 1 : 9, Math.round(lashLength * Math.max(3.2, w * 0.5) + (look.wing || 0) * 0.5 - 0.3));
  if (look.closed) {
    // A smiling closed eye: one confident arc with lashes.
    const thickness = Math.max(1, Math.round(eyeH * 0.26));
    const height = Math.max(1, eyeH * 0.62);
    const arc = (k) => {
      const u = ((k + 0.5) / w) * 2 - 1;
      return Math.round(metrics.eyeY + offsetY + height * 0.5 - height * (1 - Math.abs(u) ** 2.2) + shear(u) * 0.6);
    };
    for (let k = 0; k < w; k++) {
      const y = arc(k);
      const inward = arc(k + (k < w / 2 ? 1 : -1));
      // Close the vertical steps so the arc stays one unbroken stroke.
      for (let i = Math.min(y, inward + 1); i < y + thickness; i++) grid.set(at(k), i, lash);
    }
    for (let i = 1; i <= flick; i++)
      grid.set(outer > 0 ? box.x + w - 1 + i : box.x - i, Math.round(metrics.eyeY + height * 0.5 + shear(1) * 0.6) - Math.floor(i / 2), lash);
    return;
  }
  let lashRows = Math.max(1, Math.round(eyeH * 0.1 * look.lash * (0.75 + lashLength * 0.6)));
  if (eyeH <= 5) lashRows = 1;
  else if (lashLength > 0.7) lashRows += 1;
  const columns = Array.from({ length: w }, (_, k) => {
    const u = w > 1 ? ((k + 0.5) / w) * 2 - 1 : 0;
    const base = eyeTop + offsetY + shear(u);
    const curve = shape.top(u);
    const hang =
      look.lid + (mood.lid || 0) + (mood.lidInner || 0) * ((1 - u) / 2) + (mood.lidOuter || 0) * ((1 + u) / 2);
    const upper = Math.round(base + curve * eyeH);
    const lid = Math.round(base + Math.min(0.7, curve + hang) * eyeH);
    const bottom = Math.round(base + eyeH * (1 - Math.min(0.4, shape.bottom(u) + (mood.lower || 0) * (1 - u * u * 0.4)))) - 1;
    const from = lid + lashRows;
    return { x: at(k), u, upper, lid, from, to: eyeH > 1 ? Math.max(from, bottom) : from - 1 };
  });
  const column = (k) => columns[clamp(k, 0, w - 1)];
  const makeup = Number(values.makeup || 0);
  if (makeup > 0) {
    const shadow = palette.tones(values.eyeshadowColor);
    const band = Math.max(1, Math.round(metrics.rows * (0.02 + (makeup / 100) * 0.09)));
    for (const cell of columns)
      for (let i = 1; i <= band; i++) {
        if (makeup < 35 && (cell.x + i) % 2) continue;
        onto(grid, cell.x, cell.upper - i, shadow[i === band && band > 1 ? RAMP.light : RAMP.base]);
      }
    if (makeup > 45) {
      const wing = column(w - 1);
      for (let i = 1; i <= Math.max(1, Math.round(w * 0.3)); i++) onto(grid, wing.x + outer * i, wing.lid - i + 1, shadow[RAMP.shadow]);
    }
  }
  for (const cell of columns) {
    for (let y = cell.upper; y < cell.lid; y++) grid.set(cell.x, y, skin[RAMP.shadow]);
    for (let y = cell.from; y <= cell.to; y++) grid.set(cell.x, y, sclera);
    // The lid throws a soft shadow on the white of a large eye.
    if (cell.to - cell.from >= 5 && !rendering.lightNone && rendering.detailLevel > 0.35) grid.set(cell.x, cell.from, skin[RAMP.light]);
  }
  const rowsOpen = Math.max(...columns.map((cell) => cell.to - cell.from + 1));
  if (rowsOpen > 0) drawIris(grid, metrics, values, palette, box, column, rowsOpen, look, mood);
  for (const cell of columns) {
    const taper = w >= 5 && cell.u < -0.65;
    for (let i = 0; i < lashRows; i++) {
      if (taper && i > 0 && lashRows > 1) continue;
      grid.set(cell.x, cell.lid + i, taper ? hair[RAMP.deep] : lash);
    }
  }
  if (values.glowingEyes) {
    const ramp = palette.tones(values.heterochromia && box.index === 1 ? values.heterochromiaColor : values.irisColor);
    for (const cell of [column(0), column(w - 1)])
      onto(grid, cell.x + (cell === column(0) ? -outer : outer), Math.round((cell.from + cell.to) / 2), ramp[RAMP.light]);
    onto(grid, column(Math.floor(w / 2)).x, column(Math.floor(w / 2)).to + 1, ramp[RAMP.light]);
  }
  // Outer lashes: a wing whose direction follows the eye shape.
  const last = column(w - 1);
  const rise = shape.flick ?? 0;
  for (let i = 1; i <= Math.max(flick, rise > 1 && w >= 5 ? 2 : 0); i++) {
    const lift = rise < 0 ? i : rise > 0 || look.wing ? -i : i > 1 ? -(i - 1) : 0;
    grid.set(last.x + outer * i, last.lid + lift, lash);
  }
  if (w >= 5 && last.to - last.from >= 2) grid.set(last.x, last.from, lash);
  if (lashLength > 0.3 && w >= 4) {
    const spikes = Math.max(lashLength > 0.55 ? 1 : 0, Math.round(density * 3.4 * (lashLength + 0.35)));
    for (let i = 0; i < spikes; i++) {
      const cell = column(w - 1 - Math.round(((i + 0.5) / Math.max(1, spikes)) * w * 0.8));
      const tall = Math.max(1, Math.round(lashLength * eyeH * 0.34));
      for (let j = 1; j <= tall; j++) grid.set(cell.x + (j > 1 ? outer : 0), cell.lid - j, hair[RAMP.deep]);
    }
  } else if (density > 0.6 && lashLength > 0.3) grid.set(last.x, last.lid - 1, hair[RAMP.deep]);
  // Lower lid: a short line under the iris, never a full outline.
  if (eyeH >= 5) {
    const from = Math.floor(w * (look.pale ? 0.3 : 0.45));
    for (let k = from; k < w - (w > 6 ? 1 : 0); k++) onto(grid, column(k).x, column(k).to + 1, skin[density > 0.7 ? RAMP.deep : RAMP.shadow]);
  }
  if (mood.bags && metrics.rows >= 12)
    for (let k = 0; k < w; k++) onto(grid, column(k).x, column(k).to + 2, skin[RAMP.shadow]);
  // Double-lid crease.
  if (eyeH >= 7 && makeup < 35 && !mood.lid && rendering.detailLevel > 0.35)
    for (let k = Math.floor(w * 0.35); k < w; k++) onto(grid, column(k).x, column(k).upper - Math.max(2, Math.round(unitY * 1.6)), skin[RAMP.shadow]);
  if (mood.tears) {
    const tear = palette.fixed("tear");
    const cell = column(Math.floor(w * 0.6));
    const width = w >= 6 ? 2 : 1;
    for (let y = cell.to + 1; y < metrics.top + metrics.rows - 1; y++)
      for (let i = 0; i < width; i++) if (insideFace(metrics, cell.x + i, y)) grid.set(cell.x + i, y, i === 0 ? palette.fixed("white") : tear);
  }
}

function drawNose(grid, metrics, values, skin) {
  const style = values.noseStyle || "minimal";
  if (style === "none" || metrics.rows < 9) return;
  const { rendering, side, facingSign } = metrics;
  const width = Number(values.noseWidth ?? 38) / 100;
  const length = Number(values.noseLength ?? 42) / 100;
  const bridge = Number(values.noseBridge ?? 40) / 100;
  if (side) {
    const span = metrics.spans[metrics.noseY - metrics.top];
    if (!span) return;
    const edge = facingSign > 0 ? span[1] - 1 : span[0];
    onto(grid, edge - facingSign * Math.max(1, Math.round(metrics.half * 0.1)), metrics.noseY + 1, skin[RAMP.deep]);
    return;
  }
  // The nose is a cast shadow, so it sits on the side away from the light.
  const away = rendering.lightFromLeft ? 1 : -1;
  const x = metrics.cx - (away > 0 ? 0 : 1);
  const tall = Math.max(1, Math.round(metrics.rows * (0.015 + length * 0.125)));
  const wide = Math.max(1, Math.round(metrics.half * 2 * (0.02 + width * 0.13)));
  const y = metrics.noseY;
  if (style === "minimal") {
    for (let i = 0; i < tall; i++) onto(grid, x, y - i, skin[i === 0 ? RAMP.deep : RAMP.shadow]);
    for (let i = 1; i < wide; i++) onto(grid, x - away * i, y, skin[i * 2 > wide ? RAMP.shadow : RAMP.deep]);
  } else if (style === "shadow") {
    for (let i = 0; i < tall + 1; i++) {
      const reach = Math.max(1, Math.round(wide * (1 - i / (tall + 1)) + 0.4));
      for (let k = 0; k < reach; k++) onto(grid, x + away * k, y - i, skin[RAMP.shadow]);
    }
    onto(grid, x, y + 1, skin[RAMP.deep]);
  } else {
    const reach = Math.max(1, Math.round(wide * 0.75));
    for (let i = -reach; i < reach; i++) {
      onto(grid, metrics.cx + i, y, skin[RAMP.light]);
      onto(grid, metrics.cx + i, y + 1, skin[RAMP.deep]);
    }
    if (tall > 1) onto(grid, metrics.cx - 1, y - 1, skin[RAMP.highlight]);
  }
  if (bridge > 0.45 && metrics.rows >= 14) {
    const from = metrics.eyeTop - Math.round(metrics.unitY);
    const reach = Math.round((bridge - 0.4) * (y - from) * 1.4);
    for (let i = 0; i < reach; i++) onto(grid, x + away * (bridge > 0.8 && metrics.rows > 30 ? 1 : 0), from + i, skin[RAMP.shadow]);
  }
}

function drawMouth(grid, metrics, values, palette, skin, details) {
  const { rows, side, facingSign, half, mouthY } = metrics;
  if (rows < 8) return;
  const mood = moodFor(values);
  const lips = palette.tones(values.lipColor);
  const lipStyle = values.lipStyle || "soft";
  const chosen = values.mouthStyle && values.mouthStyle !== "neutral" ? values.mouthStyle : mood.mouth;
  const type = chosen === "neutral" && lipStyle === "smile" ? "smile" : chosen;
  let width = Math.max(2, Math.round(half * 2 * (0.09 + (Number(values.mouthWidth ?? 46) / 100) * 0.23)));
  if (side) width = Math.max(1, Math.round(width * 0.55));
  else if (width % 2) width += details.wideMouth ? 1 : -1;
  width = Math.max(side ? 1 : 2, width);
  const span = metrics.spans[mouthY - metrics.top] || [metrics.cx, metrics.cx];
  const left = side
    ? facingSign > 0 ? span[1] - width : span[0]
    : metrics.cx - width / 2 + (Number(values.asymmetry || 0) > 45 ? details.lean : 0);
  const right = left + width - 1;
  const line = lipStyle === "thin" ? skin[RAMP.outline] : lips[RAMP.deep];
  const dark = lips[RAMP.outline];
  const put = (x, y, color) => {
    if (insideFace(metrics, x, y)) grid.set(x, y, color);
  };
  const row = (from, to, y, color) => {
    for (let x = from; x <= to; x++) put(x, y, color);
  };
  const lift = Math.max(1, Math.round(rows * 0.06));
  const tall = Math.max(1, Math.round(rows * 0.09));
  const makeup = Number(values.makeup || 0) > 30;
  if (type === "open" || type === "open-smile" || type === "wail") {
    const height = type === "wail" ? tall + 1 : tall;
    const grow = type === "open" ? 0 : 1;
    row(left - (side ? 0 : grow), right + (side ? 0 : grow), mouthY - 1, dark);
    for (let i = 0; i < height; i++) {
      const inset = i === height - 1 && width > 3 ? 1 : 0;
      row(left + inset, right - inset, mouthY + i, i === height - 1 && height > 1 ? palette.fixed("blush") : lips[RAMP.deep]);
    }
    if (width >= 5 && type !== "wail") row(left + 1, right - 1, mouthY, palette.fixed("white"));
    if (type === "open-smile" && !side) {
      put(left - 1, mouthY - 1 - (rows > 18 ? 1 : 0), dark);
      put(right + 1, mouthY - 1 - (rows > 18 ? 1 : 0), dark);
    }
  } else if (type === "round") {
    const w = Math.max(1, Math.round(width * 0.5));
    const from = side ? left : metrics.cx - Math.ceil(w / 2);
    for (let i = 0; i < tall + 1; i++) row(from, from + w - (side ? 1 : 0), mouthY - 1 + i, i === 0 || i === tall ? dark : lips[RAMP.deep]);
  } else if (type === "grit") {
    if (width >= 5) {
      row(left, right, mouthY - 1, dark);
      row(left, right, mouthY, palette.fixed("white"));
      for (let x = left + 1; x < right; x += 2) put(x, mouthY, skin[RAMP.light]);
      row(left, right, mouthY + 1, dark);
      put(left, mouthY, dark);
      put(right, mouthY, dark);
    } else {
      row(left, right, mouthY - 1, dark);
      put(left, mouthY, dark);
      put(right, mouthY, dark);
    }
  } else if (type === "wavy") {
    for (let x = left - (side ? 0 : 1); x <= right + (side ? 0 : 1); x++) put(x, mouthY + ((x - left + 1) % 3 === 1 ? -1 : 0), line);
  } else if (type === "cat") {
    for (let x = left - (side ? 0 : 1); x <= right + (side ? 0 : 1); x++) {
      const u = Math.abs(((x - left + 0.5) / width) * 2 - 1);
      put(x, mouthY - (u < 0.25 || u > 0.85 ? 1 : 0), dark);
    }
  } else {
    const flat = type === "small" ? Math.max(1, Math.round(width * 0.45)) : type === "pout" ? Math.max(1, Math.round(width * 0.5)) : width;
    const from = side ? left : Math.round(metrics.cx - flat / 2);
    const to = from + flat - 1;
    // A frown arches: its middle sits higher than its corners.
    row(from, to, mouthY - (type === "frown" && rows >= 18 ? 1 : 0), line);
    if (type === "smile" && !side) {
      for (let i = 1; i <= lift; i++) {
        put(from - i, mouthY - i, line);
        put(to + i, mouthY - i, line);
      }
    } else if (type === "smile") put(facingSign > 0 ? from - 1 : to + 1, mouthY - 1, line);
    else if (type === "frown") {
      for (let i = 1; i <= lift; i++) {
        const drop = mouthY + i - (rows >= 18 ? 1 : 0);
        put(from - (side ? 0 : i), drop, line);
        put(to + (side ? 0 : i), drop, line);
      }
    } else if (type === "smirk") {
      const up = side ? (facingSign > 0 ? from - 1 : to + 1) : to + 1;
      for (let i = 0; i < Math.max(1, lift); i++) put(up + (side ? -facingSign * i : i), mouthY - 1 - i, line);
      // The other corner tucks in, so the line reads as lopsided.
      if (!side && flat >= 4) put(from, mouthY, skin[RAMP.shadow]);
    } else if (type === "pout") {
      row(from, to, mouthY - 1, lips[RAMP.base]);
      row(from, to, mouthY + 1, lips[RAMP.shadow]);
    }
    if ((lipStyle === "full" || makeup) && type !== "pout" && rows >= 11) {
      const inset = flat > 3 ? 1 : 0;
      row(from + inset, to - inset, mouthY + 1, lips[RAMP.light]);
      if (lipStyle === "full" && rows >= 18) row(from + inset, to - inset, mouthY - 1, lips[RAMP.base]);
    } else if (lipStyle === "soft" && rows >= 20) {
      const inset = Math.max(1, Math.round(flat * 0.28));
      row(from + inset, to - inset, mouthY + 1, skin[RAMP.shadow]);
    }
  }
  const fanged = ["cat-like", "wolf-like", "demon-like", "beastfolk", "dragon-like"].includes(values.species);
  if (values.species === "orc") {
    const tusk = palette.fixed("tusk");
    const height = Math.max(1, Math.round(rows * 0.09));
    for (const x of side ? [facingSign > 0 ? left : right] : [left - 1, right + 1])
      for (let i = 0; i < height; i++) put(x, mouthY - i, tusk);
  } else if (fanged && rows >= 11) put(side ? left : right - (width > 3 ? 1 : 0), mouthY + 1, palette.fixed("tusk"));
}

function drawSkinDetails(grid, metrics, values, palette, skin, details) {
  const { rows, half, cx, top, side, facingSign, eyeH, eyeTop } = metrics;
  const mood = moodFor(values);
  const under = Math.min(eyeTop + eyeH + Math.max(1, Math.round(rows * 0.03)), top + rows - Math.max(2, Math.round(rows * 0.15)));
  const cheeks = side
    ? [cx + facingSign * Math.round(half * 0.36)]
    : [cx - Math.round(half * 0.6), cx + Math.round(half * 0.6) - 1];
  const put = (x, y, color) => {
    if (insideFace(metrics, x, y)) onto(grid, x, y, color);
  };
  // Cheek fullness models the face itself, because hair often hides the contour.
  const fullness = Number(values.cheeks ?? 50);
  if (rows >= 14 && Math.abs(fullness - 50) > 12 && !metrics.rendering.flat)
    for (const x of cheeks) {
      const strength = (Math.abs(fullness - 50) - 12) / 38;
      if (fullness > 50) ellipse(grid, x + 0.5, under + rows * 0.05, half * (0.12 + strength * 0.12), rows * (0.03 + strength * 0.04), (nx, ny, px, py) => (insideFace(metrics, px, py) && grid.get(px, py) >= 0 ? skin[RAMP.light] : -1));
      else {
        const inward = side ? facingSign : x < cx ? 1 : -1;
        const count = Math.max(2, Math.round(rows * (0.06 + strength * 0.1)));
        for (let i = 0; i < count; i++) for (let k = 0; k < 2; k++) put(x + inward * Math.round(i * 0.6) - inward * k, under + 1 + i, skin[RAMP.shadow]);
      }
    }
  const blush = Math.min(100, Number(values.blush || 0) + (mood.blush || 0));
  if (blush > 6 && rows >= 9) {
    const pink = palette.fixed("blush");
    const rx = Math.max(1, half * (0.1 + blush * 0.0022));
    const ry = Math.max(0.6, rows * (0.012 + blush * 0.0006));
    for (const x of cheeks)
      ellipse(grid, x + 0.5, under + ry * 0.5, rx, Math.max(0.8, ry), (nx, ny, px, py) => {
        if (!insideFace(metrics, px, py) || grid.get(px, py) < 0) return -1;
        if (blush < 45 && (px + py) % 2) return -1;
        return pink;
      });
    if (blush > 70 && rows >= 20)
      for (const x of cheeks) for (let i = -1; i <= 1; i++) put(x + i * 2, under, skin[RAMP.deep]);
  }
  const freckles = Number(values.freckles || 0);
  if (freckles > 0 && rows >= 9) {
    const count = Math.max(2, Math.round((freckles / 100) * (rows >= 18 ? 22 : 7)));
    for (let i = 0; i < count; i++) {
      const spot = details.spots[i % details.spots.length];
      put(cx + Math.round((spot[0] * 2 - 1) * half * 0.78), under - Math.round(rows * 0.05) + Math.round(spot[1] * rows * 0.17), skin[i % 3 ? RAMP.shadow : RAMP.deep]);
    }
  }
  const moles = Number(values.moles || 0);
  if (moles > 0 && rows >= 9) {
    const ink = skin[RAMP.outline];
    const dot = rows >= 34 ? 2 : 1;
    const mole = (x, y) => {
      for (let i = 0; i < dot * dot; i++) put(x + (i % dot), y + Math.floor(i / dot), ink);
    };
    // Beauty marks sit in open skin: beside the mouth, under an eye, on the brow.
    mole(cx + details.lean * Math.round(half * 0.36), metrics.mouthY - Math.round(rows * 0.04));
    if (moles > 30) mole(cx - details.lean * Math.round(half * 0.52), under + 1);
    if (moles > 75) mole(cx + details.lean * Math.round(half * 0.56), under + Math.round(rows * 0.04));
  }
  const marks = Number(values.facialMarkings || 0);
  if (marks > 0 && rows >= 9) {
    const ink = palette.tones(values.markingColor);
    const length = Math.max(1, Math.round(half * (0.14 + marks * 0.0022)));
    for (const x of cheeks) {
      const sign = x < cx ? -1 : 1;
      for (let line = 0; line < (rows >= 18 ? 2 : 1); line++)
        for (let i = 0; i < length; i++) put(x + sign * i, under + 1 + line * 2 + Math.round(i * 0.4), ink[RAMP.base]);
    }
    if (marks > 35 && !side) {
      const size = Math.max(1, Math.round(rows * 0.05));
      for (let i = -size; i <= size; i++)
        for (let j = -(size - Math.abs(i)); j <= size - Math.abs(i); j++) put(cx + j - (j > 0 ? 1 : 0), top + Math.round(rows * 0.3) + i, ink[RAMP.base]);
    }
    if (marks > 65)
      for (const box of metrics.eyeBoxes) {
        const x = box.x + Math.floor(box.w / 2);
        for (let y = under; y < top + rows * 0.9; y++) put(x, y, ink[RAMP.shadow]);
      }
  }
  const scars = Number(values.scars || 0);
  if (scars > 0 && rows >= 9) {
    const length = Math.max(2, Math.round(rows * (0.1 + scars * 0.0016)));
    const slash = (x0, y0, lean, count) => {
      for (let i = 0; i < count; i++) {
        const x = x0 - lean * Math.round(i * 0.7);
        put(x, y0 + i, skin[RAMP.deep]);
        if (rows >= 18) put(x + 1, y0 + i, skin[RAMP.highlight]);
      }
    };
    slash(cx + details.lean * Math.round(half * 0.66), under - 1, details.lean, length);
    if (scars > 30) {
      // A second cut runs through one brow and carries on below the eye.
      const box = metrics.eyeBoxes[details.lean > 0 ? metrics.eyeBoxes.length - 1 : 0];
      const x = box.x + Math.floor(box.w / 2);
      const reach = Math.max(1, Math.round(rows * 0.09));
      for (let y = metrics.browY - reach; y <= under + reach; y++) if (y < eyeTop || y >= eyeTop + eyeH) grid.get(x, y) >= 0 && put(x, y, skin[RAMP.deep]);
    }
    if (scars > 70 && !side) slash(cx - details.lean * Math.round(half * 0.5), under, details.lean, Math.max(2, Math.round(length * 0.8)));
  }
  if (["cat-like", "fox-like", "wolf-like"].includes(values.species) && rows >= 16)
    for (const x of cheeks) {
      const sign = x < cx ? -1 : 1;
      for (let line = 0; line < 2; line++)
        for (let i = 1; i <= Math.max(2, Math.round(half * 0.2)); i++) put(x + sign * i, under + 2 + line * 2, skin[RAMP.deep]);
    }
  if (values.species === "dragon-like" && rows >= 12) {
    const scale = palette.tones(values.hairColor);
    for (const x of cheeks)
      for (let i = 0; i < 4; i++) put(x + (x < cx ? -1 : 1) * (1 + (i % 2)) , eyeTop + eyeH - 1 + i, scale[i % 2 ? RAMP.shadow : RAMP.light]);
  }
  if (values.species === "fantasy" && !side && rows >= 9) {
    const jewel = palette.tones(values.irisColor);
    const y = top + Math.round(rows * 0.3);
    put(cx - 1, y, jewel[RAMP.light]);
    put(cx, y, jewel[RAMP.base]);
    if (rows >= 18) {
      put(cx - 1, y - 1, jewel[RAMP.specular]);
      put(cx, y + 1, jewel[RAMP.shadow]);
      put(cx - 1, y + 1, jewel[RAMP.shadow]);
      put(cx, y - 1, jewel[RAMP.light]);
    }
  }
  if (mood.sweat && rows >= 14) {
    const x = cx + Math.round(half * 0.76);
    const y = top + Math.round(rows * 0.36);
    put(x, y, palette.fixed("white"));
    put(x, y + 1, palette.fixed("tear"));
    put(x + (rows > 20 ? 1 : 0), y + 1, palette.fixed("tear"));
  }
  if (values.expression === "angry" && rows >= 18) {
    const x = cx + Math.round(half * 0.66);
    const y = top + Math.round(rows * 0.28);
    const red = palette.tones(values.lipColor)[RAMP.base];
    for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) put(x + dx, y + dy, red);
  }
  if (values.ageCategory === "elder" && rows >= 14) {
    for (const box of metrics.eyeBoxes) {
      put(box.outer > 0 ? box.x + box.w + 1 : box.x - 2, metrics.eyeY + 1, skin[RAMP.shadow]);
      for (let i = 0; i < Math.max(2, box.w - 2); i++) put(box.x + 1 + i, eyeTop + eyeH + 1, skin[RAMP.shadow]);
    }
    if (!side)
      for (const sign of [-1, 1])
        for (let i = 0; i < Math.max(2, Math.round(rows * 0.09)); i++)
          put(cx + sign * Math.round(half * 0.36 + i * 0.4) - (sign > 0 ? 1 : 0), metrics.noseY + i, skin[RAMP.shadow]);
  }
}

// Outline points of one human or elven ear, relative to the shared frame.
export function earPolygon(metrics, values, sign) {
  const { cx, top, rows, half, side, facingSign } = metrics;
  const size = Number(values.earSize ?? 42) / 100;
  const shape = values.earShape || "round";
  const y = top + rows * 0.6;
  const reach = {
    round: half * (0.1 + size * 0.22),
    pointed: half * (0.42 + size * 0.5),
    long: half * (0.7 + size * 0.75),
    elf: half * (0.3 + size * 0.4),
  }[shape] ?? half * 0.2;
  const tall = rows * (0.08 + size * 0.1);
  // In profile the ear sits behind the jaw hinge and points to the back.
  const direction = side ? -facingSign : sign;
  const root = side ? cx - facingSign * half * 0.2 : cx + sign * (half - Math.max(1, half * 0.12));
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

function drawEar(grid, metrics, values, skin, sign) {
  const ear = earPolygon(metrics, values, sign);
  const { rendering, side } = metrics;
  const base = tone(rendering, side ? 0 : sign * 0.8);
  if (!ear.points) {
    ellipse(grid, ear.x, ear.y, ear.rx, ear.ry, () => skin[base]);
    if (ear.ry >= 2) ellipse(grid, ear.x, ear.y + 0.3, ear.rx * 0.45, ear.ry * 0.5, () => skin[RAMP.deep]);
    return;
  }
  polygon(grid, ear.points, () => skin[base]);
  const [root, tip, lower] = ear.points;
  if (metrics.rows >= 12)
    polygon(
      grid,
      [
        [lerp(root[0], tip[0], 0.18), lerp(root[1], tip[1], 0.18) + 1],
        [lerp(root[0], tip[0], 0.78), lerp(root[1], tip[1], 0.78) + 0.6],
        [lower[0], lower[1] - 0.6],
      ],
      () => skin[RAMP.shadow],
    );
}

const BEASTS = {
  "cat-like": { width: 0.42, height: 0.5, lean: 0.1, at: 0.58 },
  "fox-like": { width: 0.46, height: 0.74, lean: 0.16, at: 0.6, tip: true, pale: true },
  "wolf-like": { width: 0.5, height: 0.58, lean: 0.24, at: 0.66, pale: true },
  beastfolk: { width: 0.3, height: 0.3, lean: 0, at: 0.7, round: true },
};

function drawSpecies(grid, metrics, values, palette) {
  const { cx, top, rows, half, side, facingSign, rendering } = metrics;
  const back = values.view === "back";
  // Ears and horns start under the hair and rise past its volume.
  const lift = half * 2 * (0.03 + (Number(values.hairVolume ?? 50) / 100) * 0.1);
  const beast = BEASTS[values.species];
  const places = side ? [[-facingSign, 0.12], [facingSign, 0.02]] : [[-1, 1], [1, 1]];
  if (beast && rows >= 4) {
    const fur = palette.tones(values.hairColor);
    const inner = palette.fixed("inner");
    for (const [sign, at] of places) {
      const x = cx + sign * half * (side ? at + (sign === -facingSign ? 0.12 : 0) : beast.at);
      const width = Math.max(1.4, half * beast.width);
      const height = rows * beast.height * 0.72 + lift;
      const root = top + rows * 0.12;
      const slot = tone(rendering, sign * 0.7, -0.2);
      if (beast.round) {
        const r = Math.max(1.5, half * 0.34);
        const y = top - lift * 0.55;
        ellipse(grid, x, y, r, r, () => fur[slot]);
        if (!back) ellipse(grid, x, y + r * 0.2, r * 0.52, r * 0.56, () => inner);
        continue;
      }
      const tip = [x + sign * half * beast.lean, root - height];
      polygon(grid, [[x - width, root], tip, [x + width, root]], () => fur[slot]);
      if (beast.tip)
        polygon(grid, [[lerp(x - width, tip[0], 0.66), lerp(root, tip[1], 0.66)], tip, [lerp(x + width, tip[0], 0.66), lerp(root, tip[1], 0.66)]], () => fur[RAMP.outline]);
      if (!back && rows >= 7)
        polygon(
          grid,
          [[x - width * 0.5, root], [lerp(x, tip[0], 0.72), lerp(root, tip[1], 0.72)], [x + width * 0.5, root]],
          () => (beast.pale ? palette.fixed("white") : inner),
        );
    }
  }
  if (["dragon-like", "demon-like"].includes(values.species) && rows >= 4) {
    const demon = values.species === "demon-like";
    const horn = palette.fixedRamp(demon ? "demonHorn" : "horn");
    const steps = Math.max(6, Math.round(rows * 1.6));
    for (const [sign] of places) {
      const direction = side ? -facingSign : sign;
      const x0 = cx + (side ? (sign === facingSign ? facingSign * half * 0.34 : 0) : sign * half * 0.52);
      const y0 = top + rows * 0.08;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        // Demon horns hook inward at the tip; dragon horns sweep outward.
        const x = x0 + direction * half * (demon ? Math.sin(t * 2.7) * 0.42 : t * 0.62);
        const y = y0 - (rows * (demon ? 0.5 : 0.36) + lift) * (demon ? t : Math.sin(t * 1.4));
        const r = Math.max(0.6, half * (demon ? 0.17 : 0.15) * (1 - t * 0.85));
        ellipse(grid, x, y, r, r, (nx) => horn[i % Math.max(3, Math.round(rows * 0.16)) === 0 ? RAMP.shadow : tone(rendering, nx)]);
      }
    }
  }
  if (values.species === "angelic") {
    const gold = palette.fixedRamp("halo");
    const y = top - lift - Math.max(2, rows * 0.2);
    const rx = half * 0.78;
    const ry = Math.max(1, rows * 0.08);
    const thickness = Math.max(1, rows * 0.045);
    for (let a = 0; a < 360; a += 2) {
      const r = (a * Math.PI) / 180;
      for (let i = 0; i < thickness; i++)
        grid.set(cx + Math.cos(r) * rx - (Math.cos(r) > 0 ? 1 : 0), y + Math.sin(r) * ry + i, gold[Math.sin(r) > 0.2 ? RAMP.highlight : RAMP.base]);
    }
  }
}

export function drawHead(layout, values, palette, style, rng = null) {
  const metrics = faceMetrics(layout, values);
  const { frame, rendering, spans, top, rows } = metrics;
  const grid = new Grid(frame.width, frame.height, -1);
  const skin = palette.tones(values.skinTone);
  const back = values.view === "back";
  const source = (rng || createRandom(1, "head")).fork("head-details");
  const details = {
    lean: source.chance(0.5) ? 1 : -1,
    wideMouth: source.chance(0.5),
    spots: Array.from({ length: 22 }, () => [source.next(), source.next()]),
    droop: -1,
  };
  if (Number(values.asymmetry || 0) > 60) details.droop = details.lean > 0 ? 1 : 0;
  drawSpecies(grid, metrics, values, palette);
  if (!metrics.side) for (const sign of [-1, 1]) drawEar(grid, metrics, values, skin, sign);
  // Hair throws a band of shadow over the forehead.
  const shaded = !back && values.hairstyle !== "none" && values.bangs !== "none" && !rendering.lightNone;
  spans.forEach(([left, right], row) => {
    const t = (row + 0.5) / rows;
    const width = right - left;
    for (let x = left; x < right; x++) {
      const nx = ((x + 0.5 - left) / width) * 2 - 1;
      // A face stays mostly lit; only a narrow far edge falls into shadow.
      let slot = tone(rendering, nx * (rows < 16 ? 0.52 : 0.6), (t - 0.45) * 0.5, x, top + row);
      if (shaded && t < 0.47) slot = Math.min(slot, RAMP.shadow);
      grid.set(x, top + row, skin[slot]);
    }
  });
  if (metrics.side) drawEar(grid, metrics, values, skin, 1);
  if (back) {
    finishOutline(grid, palette, values, style);
    return trimPart(grid, frame.pivotX, frame.pivotY, headWorld(layout));
  }
  // The far side of the jaw reads as a soft plane once there is room for it.
  if (rows >= 18 && !rendering.lightNone && !rendering.flat && !metrics.side) {
    const dark = rendering.lightFromLeft ? 1 : -1;
    for (let row = Math.round(rows * 0.7); row < rows; row++) {
      const span = spans[row];
      if (span[1] - span[0] < 4) continue;
      onto(grid, dark > 0 ? span[1] - 1 : span[0], top + row, skin[RAMP.shadow]);
      if (row > rows * 0.86) onto(grid, dark > 0 ? span[1] - 2 : span[0] + 1, top + row, skin[RAMP.shadow]);
    }
  }
  drawSkinDetails(grid, metrics, values, palette, skin, details);
  drawNose(grid, metrics, values, skin);
  drawMouth(grid, metrics, values, palette, skin, details);
  for (const box of metrics.eyeBoxes) drawEye(grid, metrics, values, palette, skin, box, details);
  const brow = palette.tones(values.hairColor);
  for (const [x, y, strength] of browPixels(metrics, values, source))
    onto(grid, x, y, brow[strength === 0 ? RAMP.shadow : strength === 2 ? RAMP.outline : RAMP.deep]);
  finishOutline(grid, palette, values, style);
  return trimPart(grid, frame.pivotX, frame.pivotY, headWorld(layout));
}
