// Anime face construction. Eye size and openness come from the eye style, the
// lid curve comes from the eye shape, and the expression only bends the result,
// so each control keeps its own visible effect.
//
// The art style picks the grammar of the eye itself: solid marks, a flat white
// and iris, the full anime eye, or a luminous one. Style, shape and expression
// stay outside that choice, so they read the same way under every grammar.
import { RAMP } from "../../character-engine/palette.js";
import {
  accent,
  finishOutline,
  RENDER_VALUE_KEYS,
  shift,
  tone,
} from "../../character-engine/shading.js";
import { luminance } from "../core/color.js";
import { Grid } from "../core/pixels.js";
import { clamp, ellipse, lerp, onto, polygon, smooth, trimPart } from "./draw.js";
import { evenOutline, fringeEdge, settle } from "./hair-shape.js";
import {
  browPixels,
  earPolygon,
  EYE_STYLES,
  faceMetrics,
  headWorld,
  insideFace,
  MARK_ROWS,
  moodFor,
} from "./head-geometry.js";
import { drawMouth, faceDetails } from "./mouth.js";

// Every value read while drawing a head. The rig memoises on this list, so a
// key that is missing here would return stale artwork. The hair keys are here
// because the forehead lies in the shadow of the fringe.
export const HEAD_VALUE_KEYS = [
  "faceShape", "jawWidth", "chinLength", "cheeks", "eyeStyle", "eyeShape", "eyeSize",
  "eyeSpacing", "eyeTilt", "irisSize", "irisColor", "irisShape", "pupilSize",
  "heterochromia", "heterochromiaColor", "scleraTint", "eyelashLength", "eyelashDensity",
  "eyeHighlightCount", "eyeHighlightPosition", "eyeHighlightColor", "glowingEyes",
  "animalPupil", "eyebrowShape", "eyebrowThickness", "eyebrowPosition", "noseStyle",
  "noseWidth", "noseLength", "noseBridge", "mouthWidth", "mouthPosition", "lipStyle",
  "lipColor", "mouthStyle", "expression", "earSize", "earShape", "asymmetry", "freckles",
  "moles", "scars", "makeup", "eyeshadowColor", "blush", "facialMarkings", "markingColor",
  "skinTone", "hairColor", "hairstyle", "bangs", "hairVolume", "hairLength", "hairThickness",
  "hairTexture", "bangsCoverEyes", "sideHair", "sideLockLength", "backHair", "headwear",
  "species", "ageCategory", "view", "facing", ...RENDER_VALUE_KEYS,
];

// Fractions of the eye height removed from the top and bottom edge. `u` runs
// from the inner corner (-1) to the outer corner (1). `calm` gives the eye
// height at which the lid starts to curve and the one at which it reaches its
// full shape: on a small eye a low inner corner would look like a frown.
const EYE_SHAPES = {
  round: { top: (u) => 0.26 * u ** 4, bottom: (u) => 0.3 * u ** 4, calm: [5, 5] },
  almond: {
    top: (u) => 0.34 * Math.max(0, -u) ** 1.6 + 0.1 * Math.max(0, u) ** 2,
    bottom: (u) => 0.24 * Math.max(0, -u) ** 2 + 0.2 * Math.max(0, u) ** 2,
    calm: [5, 12],
  },
  sharp: { top: (u) => 0.38 * ((1 - u) / 2), bottom: (u) => 0.12 + 0.3 * Math.abs(u) ** 1.5, flick: 1 },
  sleepy: { top: (u) => 0.3 + 0.06 * u * u, bottom: (u) => 0.12 * u * u },
  cat: { top: (u) => 0.44 * ((1 - u) / 2) ** 1.2, bottom: (u) => 0.5 * ((1 + u) / 2) ** 1.6, flick: 2 },
  upturned: { top: (u) => 0.3 * ((1 - u) / 2), bottom: (u) => 0.34 * ((1 + u) / 2), flick: 1 },
  downturned: { top: (u) => 0.44 * ((1 + u) / 2) ** 1.2, bottom: (u) => 0.32 * ((1 - u) / 2), flick: -1 },
};

// A single dark mark for the smallest heads. It takes the darkest iris shade
// that still stands out; on very dark skin a light upper pixel does the work.
function drawMark(grid, metrics, values, palette, skin, box, details) {
  const { eyeTop, eyeH, eyeY, half } = metrics;
  const mood = moodFor(values);
  const ramp = palette.tones(values.heterochromia && box.index === 1 ? values.heterochromiaColor : values.irisColor);
  const light = (index) => luminance(palette.hexes[index]) + 0.05;
  const contrast = (index) => light(skin[RAMP.base]) / light(index);
  const dark = contrast(ramp[RAMP.deep]) > 3 ? ramp[RAMP.deep] : ramp[RAMP.outline];
  const color = values.glowingEyes ? ramp[RAMP.base] : dark;
  const inner = box.outer > 0 ? box.x : box.x + box.w - 1;
  if (EYE_STYLES[metrics.eyeStyle].closed) {
    // A smile: one short dash, as wide as the face can spare.
    for (let i = 0; i < (half >= 4 ? 2 : 1); i++) grid.set(inner + box.outer * i, eyeY, skin[RAMP.outline]);
    return;
  }
  // Heavy lids, the smallest eye size and a drooping eye leave the lower half.
  const height = Math.min(3, eyeH);
  const heavy = (mood.lid || 0) >= 0.25 || Number(values.eyeSize ?? 60) < 20 || details.droop === box.index;
  const from = heavy && height > 1 ? 1 : 0;
  for (let i = from; i < height; i++) grid.set(inner, eyeTop + i, color);
  // On pale skin a glow would fade away, so it sits under a dark lid. On dark
  // skin a dark mark gets a light one above it instead.
  if (values.glowingEyes) {
    if (height > 1 && contrast(color) > 0.62) grid.set(inner, eyeTop, dark);
  } else if (height - from > 1 && contrast(dark) < 1.9) grid.set(inner, eyeTop, palette.nearest(values.scleraTint || "#fffaf0"));
  if (mood.tears) grid.set(inner, eyeTop + height, palette.fixed("tear"));
}

function drawIris(grid, metrics, values, palette, box, column, look, mood) {
  const { eyeTop, eyeH, rendering, side } = metrics;
  const { w } = box;
  const grammar = rendering.face;
  const solid = grammar === "dot";
  const hetero = values.heterochromia && box.index === 1;
  const ramp = palette.tones(hetero ? values.heterochromiaColor : values.irisColor);
  const ink = palette.fixed("ink");
  const shine = palette.nearest(values.eyeHighlightColor || "#fffaf0");
  const size = Number(values.irisSize ?? 58) / 100;
  const shape = values.irisShape || "round";
  let irisW = clamp(Math.round(w * (0.42 + size * 0.5) * look.iris * (mood.iris || 1)), 1, w);
  if (shape === "vertical") irisW = Math.max(1, Math.round(irisW * 0.66));
  if (w >= 4 && irisW >= w) irisW = w - 1;
  // In profile the iris sits at the front of the eye and the white behind it.
  const start = side ? 0 : Math.floor((w - irisW) / 2);
  const whole = look.whole || mood.iris;
  const irisH = whole ? Math.max(1, Math.round(eyeH * (0.5 + size * 0.36) * (mood.iris || 1))) : eyeH;
  const iy0 = whole ? Math.round(eyeTop + (eyeH - irisH) * 0.55) : eyeTop;
  const iy1 = iy0 + irisH - 1;
  // The tones share the rows that the lids leave open, so a heavy lid shades
  // the iris below it instead of cutting its dark upper half away.
  const cells = Array.from({ length: irisW }, (_, k) => column(start + k));
  const lowest = Math.max(...cells.map((cell) => cell.to));
  const first = Math.max(Math.min(iy0, lowest), Math.min(...cells.map((cell) => cell.from)));
  const last = Math.max(first, whole ? Math.min(iy1, lowest) : lowest);
  const span = last - first + 1;
  const midY = lerp(first, last, whole || span > 8 ? 0.5 : 0.53);
  const glow = !!values.glowingEyes;
  const pupil = Number(values.pupilSize ?? 48) / 100;
  const gradient = solid || grammar === "simple" ? 0 : rendering.level("eyeGradient");
  const depth = grammar === "simple" || solid ? 0 : rendering.level("eyeDepth");
  // Without a pupil of its own, the dark upper half stands for it.
  const split = clamp((solid ? 0.42 : 0.22) + pupil * 0.44, 0.24, 0.86);
  const slotAt = (f) => {
    if (glow) return f < 0.3 ? RAMP.base : RAMP.light;
    if (span < 3) return solid ? RAMP.deep : RAMP.shadow;
    if (!gradient) return f < split ? RAMP.deep : RAMP.base;
    // Three bands. The dark one stands for the pupil and grows with it.
    if (gradient === 1) return f < 0.18 + pupil * 0.34 ? RAMP.deep : f < 0.76 ? RAMP.base : RAMP.light;
    // A step between dark and base needs two rows of its own. In a smaller eye
    // the pupil would leave only single pixels of it on either side.
    const between = span > 10;
    if (grammar === "luminous") return f < (between ? 0.26 : 0.34) ? RAMP.deep : f < 0.42 && between ? RAMP.shadow : f < 0.62 ? RAMP.base : f < 0.82 ? RAMP.light : RAMP.highlight;
    return f < (between ? 0.3 : 0.38) ? RAMP.deep : f < 0.45 && between ? RAMP.shadow : f < 0.8 ? RAMP.base : RAMP.light;
  };
  cells.forEach(({ x, from, to }, k) => {
    const across = irisW > 1 ? Math.abs(((k + 0.5) / irisW) * 2 - 1) : 0;
    for (let y = Math.max(from, first); y <= Math.min(to, last); y++) {
      const f = (y - first + 0.5) / span;
      // Round the lower corners once there are enough pixels to do so, unless
      // the lids have already cut the corner.
      if (irisW >= 4 && span >= 5 && across > 0.72 && to >= last && (y === last || (whole && y === first) || (irisW >= 7 && y === last - 1 && across > 0.8))) continue;
      let slot = slotAt(f);
      // A darker rim keeps a bright iris apart from the white.
      if (!glow && depth && irisW >= 8 && across > 1 - 1.9 / irisW) slot = f < 0.6 ? RAMP.deep : RAMP.shadow;
      if (shape === "ring" && irisW >= 3) {
        const ring = Math.hypot(across, (y - midY) / Math.max(1, span / 2));
        slot = ring > 0.62 ? RAMP.deep : ring > 0.3 ? RAMP.highlight : RAMP.shadow;
      }
      grid.set(x, y, ramp[slot]);
    }
  });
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
    const from = Math.round(lerp(first, last, 0.08));
    const to = Math.round(lerp(first, last, 0.88));
    for (let y = from; y <= to; y++) for (let i = 0; i < width; i++) paintPupil(Math.round(middle - (width - 1) / 2) + i, y, solid || !gradient ? (y - first + 0.5) / span < split ? ramp[RAMP.specular] : ink : ink);
  } else if (glow && irisW >= 3 && span >= 3) {
    // A glowing eye has a bright core where others have a pupil.
    const inset = Math.max(1, Math.round(irisW * 0.28));
    for (let k = inset; k < irisW - inset; k++)
      for (let y = Math.round(lerp(first, last, 0.3)); y <= Math.round(lerp(first, last, 0.72)); y++) paintPupil(k, y, ramp[RAMP.specular]);
  } else if (values.animalPupil !== "none" && !glow && gradient > 1 && irisW >= 2 && span >= 3) {
    let width = Math.max(1, Math.round(irisW * (0.18 + pupil * 0.44)));
    if (width % 2 !== irisW % 2 && width + 1 < irisW) width += 1;
    const height = Math.max(Math.min(2, span), Math.round(irisH * (0.14 + pupil * 0.42)));
    const y0 = Math.round(midY - height / 2);
    for (let i = 0; i < width; i++)
      for (let j = 0; j < height; j++) {
        if (width >= 4 && height >= 4 && (i === 0 || i === width - 1) && (j === 0 || j === height - 1)) continue;
        paintPupil(Math.round(middle - (width - 1) / 2) + i, y0 + j, irisW === 2 ? ramp[RAMP.outline] : ink);
      }
  }
  // Light that passes through the iris collects at its lower edge.
  if (!glow && irisW >= 4 && span >= 5 && (depth || (grammar === "luminous" && gradient > 1))) {
    const high = span >= 11 ? 2 : 1;
    for (let i = 0; i < high; i++) {
      const inset = irisW >= 7 ? 2 + i : 1;
      for (let k = inset; k < irisW - inset; k++) {
        const y = Math.min(last - (span >= 8 ? 1 : 0), column(start + k).to) - (high - 1 - i);
        paintPupil(k, y, ramp[grammar === "luminous" ? RAMP.specular : RAMP.highlight]);
      }
    }
  }
  // With one or two iris pixels, a highlight would erase the eye colour.
  const level = rendering.level("eyeHighlights");
  if (glow || !level || span * irisW < 6 || (irisW < 3 && (solid || w > 4))) return;
  // Highlights stay on the same screen side in both eyes, as one light would.
  const single = level === 1 || solid || grammar === "simple";
  const count = single ? 1 : clamp(Math.round(values.eyeHighlightCount || 2), 1, 4);
  const lights = [cells[0].x, cells[irisW - 1].x];
  const left = Math.min(...lights);
  const right = Math.max(...lights);
  const more = grammar === "luminous" && irisW >= 4 ? 1 : 0;
  const bigW = Math.min(irisW - 1, (irisW >= 9 ? 3 : irisW >= 4 ? 2 : 1) + (irisW >= 6 ? more : 0));
  const bigH = Math.max(1, Math.min(span >> 1, (span >= 14 ? 4 : span >= 9 ? 3 : span >= 4 ? 2 : 1) + more));
  // The light stays inside the iris. Touching the white, it would bite a notch
  // out of the eye and make it look sideways.
  const inset = irisW >= 4 ? 1 : 0;
  const position = values.eyeHighlightPosition || "top-left";
  const hx = position === "top-right" ? right - bigW + 1 - (irisW >= 5 ? 1 : 0) : position === "center" ? Math.floor((left + right + 1 - bigW) / 2) : left + inset;
  const hy = first + (span > 6 && !more ? 1 : 0) + (position === "center" ? Math.max(1, Math.round(span * 0.16)) : 0);
  const dot = (x, y, width, height, color = shine, rounded = false) => {
    for (let py = y; py < y + height; py++)
      for (let qx = x; qx < x + width; qx++) {
        if (rounded && (qx === x || qx === x + width - 1) && (py === y || py === y + height - 1)) continue;
        const k = box.outer > 0 ? qx - box.x : box.x + w - 1 - qx;
        if (k < 0 || k >= w) continue;
        const cell = column(k);
        if (py >= cell.from && py <= cell.to) grid.set(qx, py, color);
      }
  };
  dot(hx, hy, bigW, bigH, shine, bigW >= 4 && bigH >= 4);
  const fromLeft = hx <= (left + right) / 2;
  const wide = irisW >= 7 ? 2 : 1;
  const rim = irisW >= 6 ? 1 : 0;
  const farLeft = fromLeft ? right - rim - wide + 1 : left + rim;
  // A small iris has no room to keep the other lights off its edge, so they
  // take its brightest own tone and do not melt into the white.
  const small = irisW < 6 ? ramp[RAMP.specular] : shine;
  if (count > 1 && span > 4) dot(farLeft, last - 1 - Math.round(span * 0.16), wide, 2, small);
  if (count > 2 && span > 4) dot(farLeft, hy, wide, 2, small);
  if (count > 3 && span > 4) dot(hx, last - 1, wide, 2, small);
}

// Inside the head with a neighbour on every side, so never on the contour.
const inner = (grid, x, y) => grid.get(x, y) >= 0 && grid.get(x - 1, y) >= 0 && grid.get(x + 1, y) >= 0 && grid.get(x, y - 1) >= 0 && grid.get(x, y + 1) >= 0;

// Where the pupil, a light or a lid cuts a tone down to one pixel, that pixel
// joins the tone beside it. Lights, lashes and the pupil stay as drawn.
function mendEye(grid, metrics, box, families) {
  const { eyeTop, eyeH } = metrics;
  const reach = Math.ceil(eyeH * 0.4);
  const changes = [];
  for (let y = eyeTop - reach; y <= eyeTop + eyeH + 2; y++)
    for (let x = box.x - 3; x < box.x + box.w + 3; x++) {
      const color = grid.get(x, y);
      const family = families.find((ramp) => ramp.includes(color));
      // Freckles and moles are single pixels on purpose.
      if (!family || grid.accents?.has(y * grid.width + x)) continue;
      let alone = true;
      for (let dy = -1; dy <= 1 && alone; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && grid.get(x + dx, y + dy) === color) alone = false;
      if (!alone) continue;
      const beside = [[0, -1], [0, 1], [-1, 0], [1, 0]].map(([dx, dy]) => grid.get(x + dx, y + dy)).filter((value) => family.includes(value));
      const best = beside.sort((a, b) => beside.filter((value) => value === b).length - beside.filter((value) => value === a).length)[0];
      if (best !== undefined) changes.push([x, y, best]);
    }
  for (const [x, y, color] of changes) grid.set(x, y, color);
}

function drawEye(grid, metrics, values, palette, skin, box, details) {
  const { eyeH, eyeTop, rendering, unitY, rows } = metrics;
  const solid = rendering.face === "dot";
  if (rows <= MARK_ROWS || (solid && rows < 12)) {
    drawMark(grid, metrics, values, palette, skin, box, details);
    return;
  }
  const look = EYE_STYLES[metrics.eyeStyle];
  const mood = moodFor(values);
  const shape = EYE_SHAPES[values.eyeShape] || EYE_SHAPES.almond;
  const hair = palette.tones(values.hairColor);
  const lash = look.pale ? hair[RAMP.deep] : hair[RAMP.outline];
  const sclera = palette.nearest(values.scleraTint || "#fffaf0");
  const lashes = rendering.level("lashes");
  const lids = rendering.level("eyelids");
  const { w, outer } = box;
  const at = (k) => (outer > 0 ? box.x + k : box.x + w - 1 - k);
  const offsetY = details.droop === box.index ? 1 : 0;
  const lashLength = Number(values.eyelashLength ?? 42) / 100;
  const density = Number(values.eyelashDensity ?? 40) / 100;
  const tilt = (Number(values.eyeTilt || 0) / 50) * eyeH * 0.34;
  const shear = (u) => -tilt * u + (look.sag || 0) * eyeH * 0.4 * Math.max(0, u);
  // Tiny eyes keep at most one flick pixel, or the lashes fuse with the outline.
  // Without lashes only the styles that are known for their wing keep one.
  const wing = look.wing || 0;
  const flick = lashes
    ? Math.min(w < 2 ? 0 : w < 4 || lashes < 2 ? 1 : 9, Math.round(lashLength * Math.max(3.2, w * 0.5) + wing * 0.5 - 0.3))
    : wing && w >= 4 ? 1 : 0;
  if (look.closed) {
    // A smiling closed eye: one confident arc with lashes.
    const thickness = eyeH >= 9 ? 2 : 1;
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
  // The lid is one line. Only very large eyes carry a second row, and heavy
  // styles or long lashes thicken the outer half, where a lash line is fullest.
  const heavy = look.lash * (0.75 + lashLength * 0.6);
  const lashRows = !lashes || eyeH < 12 ? 1 : clamp(Math.round(eyeH * 0.1 * heavy), 1, eyeH >= 20 ? 3 : 2);
  const wedge = lashes > 1 && eyeH >= 6 && (look.lash >= 1.4 || lashLength > 0.7) ? 1 : 0;
  const columns = Array.from({ length: w }, (_, k) => {
    const u = w > 1 ? ((k + 0.5) / w) * 2 - 1 : 0;
    const base = eyeTop + offsetY + shear(u);
    const [begin, full] = shape.calm || [2, 2];
    const curve = eyeH <= begin ? 0 : shape.top(u) * (full > begin ? clamp((eyeH - begin) / (full - begin), 0, 1) : 1);
    const hang =
      look.lid + (mood.lid || 0) + (mood.lidInner || 0) * ((1 - u) / 2) + (mood.lidOuter || 0) * ((1 + u) / 2);
    const upper = Math.round(base + curve * eyeH);
    // A hanging lid lies flat across the eye. With the full curve of the open
    // eye its low inner corner would turn a tired look into a scowl.
    const relaxed = 1 - clamp((look.lid + (mood.lid || 0)) * 1.9, 0, 0.8);
    const lid = Math.round(base + Math.min(0.7, curve * relaxed + hang) * eyeH);
    const bottom = Math.round(base + eyeH * (1 - Math.min(0.4, shape.bottom(u) + (mood.lower || 0) * (1 - u * u * 0.4)))) - 1;
    const thick = Math.max(1, lashRows - (w >= 5 && u < -0.65 ? 1 : 0)) + (wedge && u > 0.1 ? 1 : 0);
    const from = lid + thick;
    return { x: at(k), u, upper, lid, thick, from, to: eyeH > 1 ? Math.max(from, bottom) : from - 1 };
  });
  const column = (k) => columns[clamp(k, 0, w - 1)];
  const makeup = Number(values.makeup || 0);
  if (makeup > 0) {
    // Eyeshadow is one clean band above the lid; strong makeup ends in a wing.
    const shadow = palette.tones(values.eyeshadowColor);
    const band = makeup < 35 ? 1 : Math.max(1, Math.round(rows * (0.02 + (makeup / 100) * 0.09)));
    for (const cell of columns) for (let i = 1; i <= band; i++) onto(grid, cell.x, cell.upper - i, shadow[i === band && (band > 1 || makeup < 35) ? RAMP.light : RAMP.base]);
    if (makeup > 45) {
      const corner = column(w - 1);
      for (let i = 1; i <= Math.max(1, Math.round(w * 0.3)); i++) onto(grid, corner.x + outer * i, corner.lid - i + 1, shadow[RAMP.shadow]);
    }
  }
  const depth = solid ? 0 : rendering.level("eyeDepth");
  // The shade of the white: neutral for a pale eye, a skin tone for a tinted one.
  const shaded = luminance(palette.hexes[sclera]) > 0.75 ? palette.fixedRamp("shirt")[RAMP.shadow] : skin[RAMP.light];
  for (const cell of columns) {
    for (let y = cell.upper; y < cell.lid; y++) grid.set(cell.x, y, skin[RAMP.shadow]);
    if (solid) for (let y = cell.from; y <= cell.to; y++) onto(grid, cell.x, y, skin[RAMP.base]);
    else for (let y = cell.from; y <= cell.to; y++) grid.set(cell.x, y, sclera);
    // The lid throws a soft shadow on the white of a large eye.
    if (depth && eyeH >= 10 && cell.to - cell.from >= 5 && !rendering.lightNone)
      for (let i = 0; i < 2; i++) grid.set(cell.x, cell.from + i, shaded);
  }
  const rowsOpen = Math.max(...columns.map((cell) => cell.to - cell.from + 1));
  if (rowsOpen > 0) drawIris(grid, metrics, values, palette, box, column, look, mood);
  columns.forEach((cell, k) => {
    const taper = lashes > 1 && w >= 9 && cell.u < -0.65;
    // Steep lids climb more than one row per column; close those steps, so the
    // lash line stays one stroke.
    const rise = k ? columns[k - 1].lid + 1 : cell.lid;
    const fall = k < w - 1 ? columns[k + 1].lid + 1 : cell.lid;
    for (let y = Math.min(cell.lid, Math.max(rise, cell.lid - 2), Math.max(fall, cell.lid - 2)); y < cell.lid + cell.thick; y++) grid.set(cell.x, y, taper ? hair[RAMP.deep] : lash);
  });
  if (values.glowingEyes && eyeH >= 6) {
    // The light spills onto the skin below the eye and, given room, beside it.
    const ramp = palette.tones(values.heterochromia && box.index === 1 ? values.heterochromiaColor : values.irisColor);
    const from = Math.floor(w * 0.25);
    for (let k = from; k < w - from; k++) onto(grid, column(k).x, column(k).to + 1, ramp[RAMP.light]);
    if (metrics.eyeSpacingInner > 2)
      for (const cell of [column(0), column(w - 1)])
        for (let i = 0; i < 2; i++) onto(grid, cell.x + (cell === column(0) ? -outer : outer), Math.round((cell.from + cell.to - 1) / 2) + i, ramp[RAMP.light]);
  }
  // Outer lashes: a wing whose direction follows the eye shape.
  const last = column(w - 1);
  const rise = shape.flick ?? 0;
  for (let i = 1; i <= Math.max(flick, rise > 1 && w >= 5 ? 2 : 0); i++) {
    const lift = rise < 0 ? i : rise > 0 || wing ? -i : i > 1 ? -(i - 1) : 0;
    onto(grid, last.x + outer * i, last.lid + lift, lash);
  }
  if (lashes > 1 && w >= 5 && last.to - last.from >= 2) grid.set(last.x, last.from, lash);
  // Rows from the lid up to its crease, 0 when there is none.
  const crease = lids && makeup < 35 && !mood.lid && !look.lid ? Math.max(2, Math.round(unitY * 1.6)) : 0;
  if (lashes > 1 && lashLength > 0.3 && w >= 6 && (eyeH >= 14 || density > 0.6)) {
    // A few lashes grow out of the lid and fan toward the outer corner. On a
    // smaller eye they would bridge the gap to the fringe, so they need asking.
    // They end below the crease, or the two would look like a ladder.
    const spikes = Math.max(lashLength > 0.55 ? 1 : 0, Math.round(density * (1.2 + w * 0.34) * (lashLength + 0.35)));
    for (let i = 0; i < spikes; i++) {
      const cell = column(w - 1 - Math.round(((i + 0.5) / Math.max(1, spikes)) * w * 0.8));
      const tall = Math.max(1, Math.min(Math.round(lashLength * eyeH * 0.34), crease ? crease - (lashLength > 0.8 ? 1 : 2) : eyeH));
      for (let j = 1; j <= tall; j++) grid.set(cell.x + (j > 1 ? outer : 0), cell.lid - j, lash);
    }
  }
  // A line below the eye. Where the edge of the eye is steep the line follows it
  // down, so it stays one stroke.
  const underline = (k, color) => {
    const first = column(k).to + 1;
    const end = Math.max(first, column(k - 1).to, column(k + 1).to);
    // On the contour it would change the colour of the outline beside it.
    for (let y = first; y <= end; y++) if (y === first || inner(grid, column(k).x, y)) onto(grid, column(k).x, y, color);
  };
  // Lower lid: a short line under the iris, never a full outline.
  if (eyeH >= 5 && !values.glowingEyes) {
    const from = Math.floor(w * (look.pale || rendering.level("faceAccents") ? 0.3 : 0.45));
    for (let k = from; k < w - (w > 6 ? 1 : 0); k++) underline(k, skin[density > 0.7 ? RAMP.deep : RAMP.shadow]);
  }
  if (mood.bags && rows >= 12)
    for (let k = 0; k < w; k++) onto(grid, column(k).x, column(k).to + 2, skin[RAMP.shadow]);
  // Double-lid crease. It is one shade darker than the skin it lies in, because
  // the shadow of the fringe may already cover that skin.
  const large = eyeH >= 14;
  if (crease)
    for (let k = Math.floor(w * (lids > 1 && large ? 0.15 : 0.4)); k < w; k++) shift(grid, palette, column(k).x, column(k).upper - crease, -1);
  if (rendering.level("faceAccents") && !solid) {
    // The lower lashes are one short line that hugs the white under its outer
    // third and closes the corner. It is softer than the upper lid. The upper
    // lid of a large eye gets a soft tint.
    // Around a glowing eye that skin is lit, so the lashes stay away. Fair hair
    // has fair lashes, and the lower ones may not be darker than the upper ones.
    const long = values.glowingEyes ? 0 : Math.max(2, Math.round(w * 0.36));
    const dark = luminance(palette.hexes[skin[RAMP.outline]]) < luminance(palette.hexes[lash]) * 0.6 ? RAMP.deep : RAMP.outline;
    for (let i = 0; i < long; i++)
      if (inner(grid, column(w - 1 - i).x, column(w - 1 - i).to + 1)) underline(w - 1 - i, skin[long < 4 || i < long / 2 ? dark : RAMP.deep]);
    if (large && makeup < 5 && !look.pale) for (let k = Math.floor(w * 0.4); k < w; k++) shift(grid, palette, column(k).x, column(k).upper - 1, -1);
  }
  if (mood.tears) {
    const tear = palette.fixed("tear");
    const cell = column(Math.floor(w * 0.6));
    const width = w >= 6 ? 2 : 1;
    for (let y = cell.to + 1; y < metrics.top + rows - 1; y++)
      for (let i = 0; i < width; i++) if (insideFace(metrics, cell.x + i, y)) grid.set(cell.x + i, y, i === 0 ? palette.fixed("white") : tear);
  }
}

function drawNose(grid, metrics, values, skin) {
  const { rendering, side, facingSign, rows } = metrics;
  const style = values.noseStyle || "minimal";
  const level = rendering.level("nose");
  // Below twelve rows the bridge is two pixels wide; a nose would join the eyes.
  if (style === "none" || !level || rows < 12) return;
  const width = Number(values.noseWidth ?? 38) / 100;
  const length = Number(values.noseLength ?? 42) / 100;
  const bridge = Number(values.noseBridge ?? 40) / 100;
  const mark = (x, y, slot) => {
    if (grid.get(x, y) >= 0) accent(grid, x, y, skin[slot]);
  };
  if (side) {
    const span = metrics.spans[metrics.noseY - metrics.top];
    if (!span) return;
    const edge = facingSign > 0 ? span[1] - 1 : span[0];
    const nostril = edge - facingSign * Math.max(1, Math.round(metrics.half * 0.1));
    for (let i = 0; i < (rows >= 18 ? 2 : 1); i++) mark(nostril - facingSign * i, metrics.noseY + 1, RAMP.deep);
    return;
  }
  // The nose is a cast shadow, so it sits on the side away from the light.
  const away = rendering.lightFromLeft ? 1 : -1;
  const x = metrics.cx - (away > 0 ? 0 : 1);
  const tall = Math.max(1, Math.round(rows * (0.015 + length * 0.125)));
  const wide = Math.max(1, Math.round(metrics.half * 2 * (0.02 + width * 0.13)));
  const y = metrics.noseY;
  if (bridge > 0.45 && rows >= 14) {
    const from = metrics.eyeTop - Math.round(metrics.unitY);
    const reach = Math.min(y - from - 1, Math.round((bridge - 0.4) * (y - from) * 1.4));
    // In the shadow of the fringe the bridge has to be one step darker.
    for (let i = 0; i < reach; i++) {
      const at = x + away * (bridge > 0.8 && rows > 30 ? 1 : 0);
      onto(grid, at, from + i, skin[grid.get(at, from + i) === skin[RAMP.shadow] ? RAMP.deep : RAMP.shadow]);
    }
  }
  if (level === 1 || (tall < 2 && wide < 2)) {
    // Two pixels are the smallest mark that does not look like a freckle. Next
    // to the eyes a shadow would tie them together, so there the nose is light.
    const beside = y < metrics.eyeTop + metrics.eyeH;
    if (style === "button") for (let i = -1; i < 1; i++) mark(metrics.cx + i, y, RAMP.deep);
    else for (let i = 0; i < (width > 0.72 ? 3 : 2); i++) mark(style === "shadow" ? x : x - away * i, style === "shadow" ? y - i : y, beside && style === "minimal" && !rendering.lightNone ? RAMP.light : RAMP.shadow);
    if (style !== "shadow" && length > 0.72) mark(x, y - 1, beside && style === "minimal" && !rendering.lightNone ? RAMP.light : RAMP.shadow);
    return;
  }
  if (style === "minimal") {
    // The base takes the darkest value; a lone pixel above it would be noise.
    for (let i = 0; i < Math.max(2, wide); i++) mark(x - away * i, y, RAMP.deep);
    if (tall > 2) for (let i = 1; i < tall; i++) mark(x, y - i, RAMP.shadow);
    else if (tall > 1) mark(x, y - 1, RAMP.deep);
  } else if (style === "shadow") {
    for (let i = 0; i < tall + 1; i++) {
      const reach = Math.max(1, Math.round(wide * (1 - i / (tall + 1)) + 0.4));
      for (let k = 0; k < reach; k++) mark(x + away * k, y - i, RAMP.shadow);
    }
    for (let k = 0; k < Math.max(2, wide); k++) mark(x + away * k - (away < 0 ? 0 : 1), y + 1, RAMP.deep);
  } else {
    const reach = Math.max(1, Math.round(wide * 0.75));
    for (let i = -reach; i < reach; i++) {
      mark(metrics.cx + i, y, RAMP.light);
      mark(metrics.cx + i, y + 1, RAMP.deep);
    }
    if (tall > 1) for (let i = -1; i < 1; i++) mark(metrics.cx + i, y - 1, RAMP.highlight);
  }
}

function drawSkinDetails(grid, metrics, values, palette, skin, details) {
  const { rows, half, cx, top, side, facingSign, eyeH, eyeTop, rendering } = metrics;
  const mood = moodFor(values);
  // The row below the eyes. On a short face it touches them, or the cheeks
  // would share a row with the mouth.
  const under = Math.min(eyeTop + eyeH + (rows < 16 ? 0 : Math.max(1, Math.round(rows * 0.03))), top + rows - Math.max(2, Math.round(rows * 0.15)));
  const apart = Math.round(half * (rows < 16 ? 0.5 : 0.6));
  const cheeks = side ? [cx + facingSign * Math.round(half * 0.36)] : [cx - apart, cx + apart - 1];
  const put = (x, y, color) => {
    if (insideFace(metrics, x, y)) onto(grid, x, y, color);
  };
  const dot = (x, y, color) => {
    if (insideFace(metrics, x, y) && grid.get(x, y) >= 0) accent(grid, x, y, color);
  };
  // Colours that are not part of the skin stay off the contour, or the outline
  // next to them would turn black.
  const inner = (x, y) => insideFace(metrics, x - 1, y) && insideFace(metrics, x + 1, y) && insideFace(metrics, x, y + 1);
  // Cheek fullness models the face itself, because hair often hides the contour.
  const fullness = Number(values.cheeks ?? 50);
  if (rows >= 14 && Math.abs(fullness - 50) > 12 && !rendering.flat)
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
  if (blush > 6 && rows >= 12) {
    // One flat patch per cheek that grows with the setting. A strong blush adds
    // short slanted lines, the shorthand for a burning face.
    const pink = palette.fixed("blush");
    const wide = Math.max(1, Math.round(half * (0.12 + blush * 0.0036)));
    // Under war paint only a thin line of it is left.
    const high = Number(values.facialMarkings || 0) > 0 ? 1 : Math.max(1, Math.round(rows * (0.024 + blush * 0.0008)));
    // Next to the mouth a wide patch would read as a second pair of lips.
    const lips = side ? 0 : half * (0.09 + (Number(values.mouthWidth ?? 46) / 100) * 0.23) + (rows < 18 ? 0.8 : 2);
    const clear = (x) => Math.abs(x + 0.5 - cx) > lips;
    for (const x of cheeks) {
      const from = side ? x - Math.floor(wide / 2) : x < cx ? x - Math.floor(wide / 2) - 1 : x - Math.ceil(wide / 2) + 1;
      const s = side ? facingSign : x < cx ? 1 : -1;
      const patch = [];
      for (let j = 0; j < high; j++) {
        // Two rows lean toward the mouth, more rows round off to an oval.
        const inset = high > 2 && (j === 0 || j === high - 1) ? 1 : 0;
        const lean = high === 2 && j ? s : 0;
        for (let i = inset; i <= wide - inset; i++) if (inner(from + i + lean, under + j) && clear(from + i + lean)) patch.push([from + i + lean, under + j]);
      }
      // A cheek with room for one pixel only would get a pimple, not a blush.
      if (patch.length > 1) for (const [px, py] of patch) put(px, py, pink);
      if (blush > 70 && rows >= 34) {
        const outside = side || x < cx ? from + 1 : from + wide - 1;
        for (let i = 0; i < 3; i++) for (let j = 0; j < Math.max(2, high - 1); j++) put(outside - (side || x < cx ? -1 : 1) * i * 3 - j, under + j, skin[RAMP.deep]);
      }
    }
  }
  const freckles = Number(values.freckles || 0);
  if (freckles > 0 && rows >= 12) {
    // Two loose arcs that run over the cheeks and meet on the nose.
    const count = Math.max(2, Math.round((freckles / 100) * (rows >= 18 ? 22 : 7)));
    for (let i = 0; i < count; i++) {
      const spot = details.spots[i % details.spots.length];
      const u = ((i + 0.5 + (spot[0] - 0.5) * 0.7) / count) * 2 - 1;
      const arc = i % 2 ? 0.075 : 0;
      dot(cx + Math.round(u * half * 0.76), under - Math.round(rows * 0.02) + Math.round((arc + (1 - u * u) * 0.03 + spot[1] * 0.03) * rows), skin[i % 3 ? RAMP.shadow : RAMP.deep]);
    }
  }
  const moles = Number(values.moles || 0);
  if (moles > 0 && rows >= 9) {
    const ink = skin[RAMP.outline];
    const size = rows >= 34 ? 2 : 1;
    const mole = (x, y) => {
      for (let i = 0; i < size * size; i++) dot(x + (i % size), y + Math.floor(i / size), ink);
    };
    // Beauty marks sit in open skin: beside the mouth, under an eye, on the brow.
    mole(cx + details.lean * Math.round(half * 0.36), metrics.mouthY - Math.round(rows * 0.04));
    if (moles > 30) mole(cx - details.lean * Math.round(half * 0.52), under + 1);
    if (moles > 75) mole(cx + details.lean * Math.round(half * 0.56), under + Math.round(rows * 0.04));
  }
  const marks = Number(values.facialMarkings || 0);
  if (marks > 0 && rows >= 9) {
    const ink = palette.tones(values.markingColor);
    // War paint: two strokes per cheek. They start on the blush, so no pink is
    // left beside them, and the lower one is shorter because the jaw narrows.
    const length = Math.max(2, Math.round(half * (0.2 + marks * 0.0026)));
    for (const x of cheeks) {
      const sign = side ? -facingSign : x < cx ? -1 : 1;
      for (let line = 0; line < (rows >= 18 ? 2 : 1); line++)
        for (let i = 0; i < length - line; i++) if (inner(x + sign * (i - 1), under + line * 2)) put(x + sign * (i - 1), under + line * 2, ink[RAMP.base]);
    }
    if (marks > 35 && !side) {
      const size = Math.max(1, Math.round(rows * 0.05));
      for (let i = -size; i <= size; i++)
        for (let j = -(size - Math.abs(i)); j <= size - Math.abs(i); j++) put(cx + j - (j > 0 ? 1 : 0), top + Math.round(rows * 0.3) + i, ink[RAMP.base]);
    }
    // Strong markings add a line below each eye, or on a small face, where that
    // line would run into the strokes, a stripe on the chin.
    if (marks > 65 && rows < 34 && !side)
      for (let y = metrics.mouthY + 2; y < top + rows - 1; y++) for (let i = -1; i < 1; i++) put(cx + i, y, ink[RAMP.base]);
    else if (marks > 65)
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
        dot(x, y0 + i, skin[RAMP.deep]);
        // The raised edge catches light, but not on the contour of the cheek.
        if (rows >= 18 && inner(x + 1, y0 + i)) dot(x + 1, y0 + i, skin[RAMP.highlight]);
      }
    };
    slash(cx + details.lean * Math.round(half * (rows < 34 ? 0.56 : 0.66)), under - (rows < 34 ? 0 : 1), details.lean, length);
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
    // Scales are short plates in two staggered rows along the cheekbone.
    const scale = palette.tones(values.hairColor);
    const size = Math.max(2, Math.round(rows * 0.06));
    for (const x of cheeks) {
      const sign = x < cx ? -1 : 1;
      for (let i = 0; i < 3; i++)
        for (let k = 0; k < size; k++) put(x + sign * (1 + (i % 2) + k), eyeTop + eyeH - 1 + i * 2, scale[i % 2 ? RAMP.shadow : RAMP.light]);
    }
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
    // A drop: pointed at the top, round and bright at the bottom.
    const x = cx + Math.round(half * 0.76);
    const y = top + Math.round(rows * 0.36);
    const tear = palette.fixed("tear");
    dot(x, y, tear);
    dot(x, y + 1, palette.fixed("white"));
    if (rows > 20) dot(x + 1, y + 1, tear);
    dot(x, y + 2, tear);
    if (rows > 20) dot(x + 1, y + 2, tear);
  }
  if (values.expression === "angry" && rows >= 18) {
    // The throbbing vein of comics: four bent strokes around an open middle.
    const x = cx + Math.round(half * 0.66);
    const y = top + Math.round(rows * 0.28);
    const red = palette.tones(values.lipColor)[RAMP.base];
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const [dx, dy] of [[1, 1], [2, 1], [1, 2]]) put(x + sx * dx, y + sy * dy, red);
  }
  if (values.ageCategory === "elder" && rows >= 14) {
    for (const box of metrics.eyeBoxes) {
      for (let i = 0; i < 2; i++) put(box.outer > 0 ? box.x + box.w + 1 + i : box.x - 2 - i, metrics.eyeY + 1 + i, skin[RAMP.shadow]);
      for (let i = 0; i < Math.max(2, box.w - 2); i++) put(box.x + 1 + i, eyeTop + eyeH + 1, skin[RAMP.shadow]);
    }
    if (!side)
      for (const sign of [-1, 1])
        for (let i = 0; i < Math.max(2, Math.round(rows * 0.09)); i++)
          put(cx + sign * Math.round(half * 0.36 + i * 0.4) - (sign > 0 ? 1 : 0), metrics.noseY + i, skin[RAMP.shadow]);
  }
}

function drawEar(grid, metrics, values, skin, sign) {
  const ear = earPolygon(metrics, values, sign);
  const { rendering, side, rows } = metrics;
  const base = tone(rendering, side ? 0 : sign * 0.8);
  const detail = rendering.level("earDetail");
  const dark = (slot) => Math.max(RAMP.deep, slot - 1);
  const cells = [];
  const paint = (nx, ny, x, y) => {
    cells.push([x, y]);
    return skin[base];
  };
  if (ear.points) polygon(grid, ear.points, paint);
  else ellipse(grid, ear.x, ear.y, ear.rx, ear.ry, paint);
  if (side && rows >= 12) {
    // On a bare temple the ear needs an edge of its own to stand out.
    const own = new Set(cells.map(([x, y]) => y * grid.width + x));
    for (const [x, y] of cells)
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) if (!own.has((y + dy) * grid.width + x + dx)) onto(grid, x + dx, y + dy, skin[RAMP.shadow]);
  }
  if (!ear.points) {
    // One hollow, darker with more detail and then with a lit rim above it.
    if (ear.ry >= 2 && ear.rx >= 2) ellipse(grid, ear.x, ear.y + 0.3, ear.rx * 0.45, ear.ry * 0.5, () => skin[detail ? RAMP.deep : dark(base)]);
    if (detail > 1 && ear.ry >= 3 && !rendering.lightNone) ellipse(grid, ear.x, ear.y - ear.ry * 0.62, ear.rx * 0.6, 0.8, () => skin[Math.min(RAMP.light, base + 1)]);
    return;
  }
  const [root, tip, lower] = ear.points;
  if (rows >= 12)
    polygon(
      grid,
      [
        [lerp(root[0], tip[0], 0.18), lerp(root[1], tip[1], 0.18) + 1],
        [lerp(root[0], tip[0], 0.78), lerp(root[1], tip[1], 0.78) + 0.6],
        [lower[0], lower[1] - 0.6],
      ],
      () => skin[dark(base)],
    );
  // The deep fold next to the head, where the ear leaves the cheek.
  if (detail && rows >= 18)
    polygon(
      grid,
      [
        [lerp(root[0], tip[0], 0.16), lerp(root[1], lower[1], 0.4)],
        [lerp(root[0], tip[0], detail > 1 ? 0.52 : 0.4), lerp(lerp(root[1], tip[1], 0.5), lower[1], 0.5)],
        [lerp(root[0], lower[0], 0.7), lower[1] - 0.4],
      ],
      () => skin[RAMP.deep],
    );
}

const BEASTS = {
  "cat-like": { width: 0.42, height: 0.5, lean: 0.1, at: 0.58 },
  "fox-like": { width: 0.46, height: 0.74, lean: 0.16, at: 0.6, tip: true, pale: true },
  "wolf-like": { width: 0.5, height: 0.58, lean: 0.24, at: 0.66, pale: true },
  beastfolk: { width: 0.3, height: 0.3, lean: 0, at: 0.7, round: true },
};

function drawSpecies(grid, metrics, values, palette) {
  const { cx, top, rows, half, side, facingSign, rendering, limits } = metrics;
  const back = values.view === "back";
  // Ears and horns start under the hair and rise past its volume.
  const volume = values.hairstyle === "none" ? 0 : Number(values.hairVolume ?? 50) / 100;
  const lift = half * 2 * (0.03 + volume * 0.1);
  const beast = BEASTS[values.species];
  const places = side ? [[-facingSign, 0.12], [facingSign, 0.02]] : [[-1, 1], [1, 1]];
  // Room beside the centre line, so nothing grows past the canvas.
  const beside = (sign) => (sign > 0 ? limits.right - cx : cx - limits.left);
  if (beast && rows >= 4) {
    const fur = palette.tones(values.hairColor);
    const inner = palette.fixed("inner");
    for (const [sign, at] of places) {
      const width = Math.max(1.4, half * beast.width);
      const wanted = half * (side ? at + (sign === -facingSign ? 0.12 : 0) : beast.at);
      const x = cx + sign * Math.min(wanted, beside(sign) - width);
      const root = top + rows * 0.12;
      const height = Math.min(rows * beast.height * 0.72 + lift, root - limits.top);
      const slot = tone(rendering, sign * 0.7, -0.2);
      if (beast.round) {
        const r = Math.max(1.5, half * 0.34);
        const y = Math.max(limits.top + r, top - lift * 0.55);
        ellipse(grid, x, y, r, r, () => fur[slot]);
        if (!back) ellipse(grid, x, y + r * 0.2, r * 0.52, r * 0.56, () => inner);
        continue;
      }
      const tip = [x + sign * Math.min(half * beast.lean, beside(sign) - Math.abs(x - cx)), root - height];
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
    const ridge = Math.max(3, Math.round(rows * 0.16));
    for (const [sign] of places) {
      const direction = side ? -facingSign : sign;
      const x0 = cx + (side ? (sign === facingSign ? facingSign * half * 0.34 : 0) : sign * half * 0.52);
      const y0 = top + rows * 0.08;
      const thick = half * (demon ? 0.17 : 0.15);
      const reach = Math.max(0, Math.min(half * (demon ? 0.42 : 0.62), beside(direction) - (x0 - cx) * direction - thick - 0.5));
      const height = Math.min(rows * (demon ? 0.5 : 0.36) + lift, y0 - limits.top - 0.6);
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        // Demon horns hook inward at the tip; dragon horns sweep outward.
        const x = x0 + direction * reach * (demon ? Math.sin(t * 2.7) : t);
        const y = y0 - height * (demon ? t : Math.sin(t * 1.4));
        const r = Math.max(0.6, thick * (1 - t * 0.85));
        ellipse(grid, x, y, r, r, (nx) => horn[i % ridge === 0 && rows >= 12 ? RAMP.shadow : tone(rendering, nx)]);
      }
    }
  }
  if (values.species === "angelic") {
    const gold = palette.fixedRamp("halo");
    const ry = Math.max(1, rows * 0.08);
    const y = Math.max(limits.top + ry, top - lift - Math.max(2, rows * 0.2));
    const rx = Math.min(half * 0.78, beside(1) - 1);
    const thickness = Math.max(1, rows * 0.045);
    for (let a = 0; a < 360; a += 2) {
      const r = (a * Math.PI) / 180;
      for (let i = 0; i < thickness; i++)
        grid.set(cx + Math.cos(r) * rx - (Math.cos(r) > 0 ? 1 : 0), y + Math.sin(r) * ry + i, gold[Math.sin(r) > 0.2 ? RAMP.highlight : RAMP.base]);
    }
  }
}

// A face is nearly flat in front and turns away quickly at its contour. That
// leaves one narrow plane in shadow, which widens from the cheek to the jaw.
function faceSlot(rendering, nx, t, modelled) {
  const flatness = modelled ? 0.55 : 0.72;
  const turn = Math.sign(nx) * smooth((Math.abs(nx) - flatness) / (1 - flatness));
  return clamp(tone(rendering, turn, smooth((t - 0.8) / 0.2) * (modelled ? 0.7 : 0.4)), RAMP.shadow, RAMP.base);
}

export function drawHead(layout, values, palette, style, rng = null) {
  const shared = faceMetrics(layout, values);
  // A checkerboard across a face reads as dirt, so skin never dithers.
  const rendering = { ...shared.rendering, dither: 0 };
  const metrics = { ...shared, rendering };
  const { frame, spans, top, rows, cx, half } = metrics;
  const grid = new Grid(frame.width, frame.height, -1);
  const skin = palette.tones(values.skinTone);
  const back = values.view === "back";
  const details = faceDetails(values, rng);
  drawSpecies(grid, metrics, values, palette);
  if (!metrics.side) for (const sign of [-1, 1]) drawEar(grid, metrics, values, skin, sign);
  const modelled = rendering.level("faceModelling");
  const shade = back ? null : fringeShade(layout, values, metrics, rng, modelled);
  spans.forEach(([left, right], row) => {
    const t = (row + 0.5) / rows;
    for (let x = left; x < right; x++) {
      const nx = ((x + 0.5 - left) / (right - left)) * 2 - 1;
      let slot = rows < 12 ? RAMP.base : faceSlot(rendering, nx, t, modelled);
      if (shade?.(x, top + row)) slot = Math.min(slot, RAMP.shadow);
      grid.set(x, top + row, skin[slot]);
    }
  });
  if (metrics.side) drawEar(grid, metrics, values, skin, 1);
  if (back) {
    finishOutline(grid, palette, values, style, { rendering });
    return trimPart(grid, frame.pivotX, frame.pivotY, headWorld(layout));
  }
  // The cheek that faces the light catches one small, clean patch of it, unless
  // the blush already sits there.
  const blushing = Number(values.blush || 0) + (moodFor(values).blush || 0) > 6;
  if (modelled && !blushing && !rendering.lightNone && !rendering.flat && Math.abs(rendering.lx) > 0.2) {
    const s = rendering.lx < 0 ? -1 : 1;
    const x = metrics.side ? cx + metrics.facingSign * half * 0.4 : cx + s * half * 0.56;
    if (!metrics.side || s === metrics.facingSign)
      ellipse(grid, x, metrics.eyeTop + metrics.eyeH + rows * 0.07, half * 0.22, Math.max(0.8, rows * 0.032), (nx, ny, px, py) => (insideFace(metrics, px, py) && grid.get(px, py) === skin[RAMP.base] ? skin[RAMP.light] : -1));
  }
  drawSkinDetails(grid, metrics, values, palette, skin, details);
  drawNose(grid, metrics, values, skin);
  drawMouth(grid, metrics, values, palette, skin, details);
  for (const box of metrics.eyeBoxes) drawEye(grid, metrics, values, palette, skin, box, details);
  const brow = palette.tones(values.hairColor);
  for (const [x, y, strength] of browPixels(metrics, values, rng))
    onto(grid, x, y, brow[strength === 0 ? RAMP.shadow : strength === 2 ? RAMP.outline : RAMP.deep]);
  if (metrics.eyeH >= 5)
    for (const box of metrics.eyeBoxes) mendEye(grid, metrics, box, [skin, palette.tones(values.heterochromia && box.index === 1 ? values.heterochromiaColor : values.irisColor)]);
  // Eyes are drawn pixel by pixel on purpose, so clean-up leaves them alone.
  const inEye = (x, y) =>
    y >= metrics.eyeTop - 3 && y <= metrics.eyeTop + metrics.eyeH + 1 &&
    metrics.eyeBoxes.some((box) => x >= box.x - 3 && x < box.x + box.w + 3);
  // Horns, animal ears and halos lie outside the face.
  settle(grid, (x, y) => !insideFace(metrics, x, y));
  const drawn = grid.pixels.slice();
  finishOutline(grid, palette, values, style, { rendering, keep: inEye });
  evenOutline(grid, drawn);
  return trimPart(grid, frame.pivotX, frame.pivotY, headWorld(layout));
}

// Which skin lies in the shadow of the hair: a few rows below the real edge of
// the fringe, moved a little to the side the light does not reach.
function fringeShade(layout, values, metrics, rng, modelled) {
  const { rendering, rows, cx } = metrics;
  const depth = modelled ? rendering.contact(rows * 0.08) : Math.min(1, rendering.contact(1));
  if (!depth || rendering.lightNone || rows < 12 || ["none", "buzz"].includes(values.hairstyle)) return null;
  const edge = fringeEdge(layout, values, metrics, rng);
  const line = rows >= 16 && rendering.outline ? rendering.outlineThickness : 0;
  const slide = (rendering.lx < -0.2 ? 1 : rendering.lx > 0.2 ? -1 : 0) * Math.round(rows * 0.03);
  return (x, y) => {
    const column = clamp(x - slide - edge.from, 0, edge.end.length - 1);
    // Next to a parting the lower of both neighbours counts, so the shadow stays
    // attached to the hair instead of floating beside it.
    const own = edge.end[clamp(x - edge.from, 0, edge.end.length - 1)];
    return y < Math.max(own + line, edge.end[column] + line + depth) && Math.abs(x + 0.5 - cx) < metrics.half * 2;
  };
}
