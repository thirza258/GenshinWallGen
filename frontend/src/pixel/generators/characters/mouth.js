// The mouth in all its styles. Apart from the face, because a beard has to know
// which cells to leave open.
import { RAMP } from "../../character-engine/palette.js";
import { accent } from "../../character-engine/shading.js";
import { luminance } from "../core/color.js";
import { Grid } from "../core/pixels.js";
import { createRandom } from "../core/seed.js";
import { insideFace, MARK_ROWS, moodFor } from "./head-geometry.js";

export function drawMouth(grid, metrics, values, palette, skin, details) {
  const { rows, side, facingSign, half, mouthY, rendering } = metrics;
  const level = rendering.level("mouth");
  if (!level || rows <= MARK_ROWS) return;
  const mood = moodFor(values);
  const lips = palette.tones(values.lipColor);
  const lipStyle = values.lipStyle || "soft";
  const chosen = values.mouthStyle && values.mouthStyle !== "neutral" ? values.mouthStyle : mood.mouth;
  const type = chosen === "neutral" && lipStyle === "smile" ? "smile" : chosen;
  // Solid eyes ask for a mouth that is just as reduced.
  const reduced = rendering.face === "dot" ? 0.6 : 1;
  let width = Math.max(2, Math.round(half * 2 * (0.09 + (Number(values.mouthWidth ?? 46) / 100) * 0.23) * reduced));
  if (side) width = Math.max(1, Math.round(width * 0.55));
  else if (width % 2) width += details.wideMouth ? 1 : -1;
  width = Math.max(side ? 1 : 2, width);
  const span = metrics.spans[mouthY - metrics.top] || [metrics.cx, metrics.cx];
  const left = side
    ? facingSign > 0 ? span[1] - width : span[0]
    : metrics.cx - width / 2 + (Number(values.asymmetry || 0) > 45 ? details.lean : 0);
  const right = left + width - 1;
  // On dark skin the deep lip tone would disappear, so the line turns lighter.
  const near = Math.abs(luminance(palette.hexes[lips[RAMP.deep]]) - luminance(palette.hexes[skin[RAMP.base]])) < 0.08;
  const line = lipStyle === "thin" ? skin[RAMP.outline] : lips[near ? RAMP.shadow : RAMP.deep];
  const dark = lips[RAMP.outline];
  const put = (x, y, color) => {
    if (insideFace(metrics, x, y)) accent(grid, x, y, color);
  };
  const row = (from, to, y, color) => {
    for (let x = from; x <= to; x++) put(x, y, color);
  };
  if (level === 1) {
    // Two pixels: an open mouth is dark, a closed one as red as its lip style.
    const loud = ["open", "open-smile", "wail", "round", "grit"].includes(type);
    const closed = { thin: skin[RAMP.deep], full: lips[RAMP.base] }[lipStyle] ?? lips[RAMP.shadow];
    const from = side ? (facingSign > 0 ? span[1] - 2 : span[0]) : metrics.cx - 1;
    row(from, from + 1, mouthY, loud ? dark : type === "small" || type === "flat" ? skin[RAMP.shadow] : closed);
    return;
  }
  const lift = Math.max(1, Math.round(rows * 0.06));
  const tall = Math.max(1, Math.round(rows * 0.09));
  const makeup = Number(values.makeup || 0) > 30;
  const shading = rendering.level("lips");
  if (type === "open" || type === "open-smile" || type === "wail") {
    const height = type === "wail" ? tall + 1 : tall;
    const grow = type === "open" ? 0 : 1;
    row(left - (side ? 0 : grow), right + (side ? 0 : grow), mouthY - 1, dark);
    // The jaw line rounds off toward the bottom, and the tongue lies on it.
    const tongue = height >= 4 ? 2 : 1;
    for (let i = 0; i < height; i++) {
      const inset = width > 3 ? Math.round(((i + 1) / height) ** 2.4 * Math.max(1, width * 0.2)) : 0;
      row(left + inset, right - inset, mouthY + i, i >= height - tongue && height > 1 ? palette.fixed("blush") : lips[RAMP.deep]);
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
      // Gaps between the teeth need two pixels of tooth on either side.
      for (let x = left + 2; x < right - 1; x += 3) put(x, mouthY, skin[RAMP.light]);
      row(left, right, mouthY + 1, dark);
      put(left, mouthY, dark);
      put(right, mouthY, dark);
    } else {
      row(left, right, mouthY - 1, dark);
      put(left, mouthY, dark);
      put(right, mouthY, dark);
    }
  } else if (type === "wavy") {
    // Two pixels up, two pixels down: shorter waves would look like stitches.
    const run = rows >= 34 ? 3 : 2;
    const from = side ? left : metrics.cx - run * 2;
    for (let x = from; x < from + (side ? run * 2 : run * 4); x++) put(x, mouthY - (Math.floor((x - from) / run) % 2), line);
  } else if (type === "cat") {
    for (let x = left - (side ? 0 : 1); x <= right + (side ? 0 : 1); x++) {
      const u = Math.abs(((x - left + 0.5) / width) * 2 - 1);
      put(x, mouthY - (u < 0.25 || u > 0.85 ? 1 : 0), dark);
    }
  } else {
    const flat = type === "small" ? Math.max(2, Math.round(width * 0.45)) : type === "pout" ? Math.max(2, Math.round(width * 0.5)) : width;
    const from = side ? left : Math.round(metrics.cx - flat / 2);
    const to = from + (side ? Math.min(flat, width) : flat) - 1;
    // A frown arches: its middle sits higher than its corners.
    row(from, to, mouthY - (type === "frown" && rows >= 18 ? 1 : 0), line);
    // The corners of a relaxed mouth melt into the skin.
    const relaxed = shading && !side && flat >= 6 && lipStyle === "soft" && ["neutral", "flat"].includes(type);
    if (relaxed) for (const x of [from, to]) for (let i = 0; i < (rows >= 30 ? 2 : 1); i++) put(x, mouthY + i, skin[RAMP.shadow]);
    if (type === "smile" && !side) {
      for (let i = 1; i <= lift; i++) {
        put(from - i, mouthY - i, line);
        put(to + i, mouthY - i, line);
      }
    } else if (type === "smile") put(facingSign > 0 ? from - 1 : to + 1, mouthY - 1, line);
    else if (type === "frown") {
      for (let i = 1; i <= lift; i++) {
        const drop = mouthY + i - (rows >= 18 ? 1 : 0);
        // In profile only the corner behind the lips is visible.
        if (!side || facingSign > 0) put(from - i, drop, line);
        if (!side || facingSign < 0) put(to + i, drop, line);
      }
    } else if (type === "smirk") {
      const up = side ? (facingSign > 0 ? from - 1 : to + 1) : to + 1;
      for (let i = 0; i < Math.max(1, lift); i++) put(up + (side ? -facingSign * i : i), mouthY - 1 - i, line);
      // The other corner tucks in, so the line reads as lopsided.
      if (!side && flat >= 4) for (let i = 0; i < (rows >= 18 ? 2 : 1); i++) put(from, mouthY + i, skin[RAMP.shadow]);
    } else if (type === "pout") {
      row(from, to, mouthY - 1, lips[RAMP.base]);
      row(from, to, mouthY + 1, lips[RAMP.shadow]);
    }
    let lower = null;
    if ((lipStyle === "full" || makeup) && type !== "pout" && rows >= 11) {
      const inset = flat > 3 ? 1 : 0;
      lower = [from + inset, to - inset];
      row(...lower, mouthY + 1, lips[RAMP.light]);
      if (lipStyle === "full" && rows >= 18) row(from + inset, to - inset, mouthY - 1, lips[RAMP.base]);
    } else if (lipStyle === "soft" && shading && flat >= 3) {
      // The lower lip throws a short shadow; the fuller form tints the lip too.
      const inset = relaxed ? 1 : Math.max(1, Math.round(flat * 0.28));
      const tinted = shading > 1 && rows >= 30;
      if (tinted) {
        lower = [from + inset, to - inset];
        row(...lower, mouthY + 1, lips[RAMP.light]);
      }
      row(from + inset, to - inset, mouthY + (tinted ? 2 : 1), skin[RAMP.shadow]);
    }
    if (rendering.level("faceAccents") && lower && lower[1] - lower[0] >= 3 && !side && !rendering.flat && !rendering.lightNone) {
      // The gleam lies on a tinted lip only: on bare skin it would look like a
      // tooth. It sits towards the light and leaves no single tinted pixel.
      const [near, far] = lower;
      let x = Math.round(metrics.cx - (rendering.lightFromLeft ? 2 : 0));
      if (x - near === 1) x = near;
      if (far - x === 2) x = far - 1;
      row(x, x + 1, mouthY + 1, lips[RAMP.specular]);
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

// The cells that the mouth covers at full detail. A beard leaves exactly these
// open, whatever the detail setting draws of them.
export function mouthCells(metrics, values, palette, rng) {
  const grid = new Grid(metrics.width, metrics.height, -1);
  const full = { ...metrics, rendering: { ...metrics.rendering, level: () => 2 } };
  drawMouth(grid, full, values, palette, palette.tones(values.skinTone), faceDetails(values, rng));
  return grid.accents || new Set();
}

// The random decisions of a face. The hair needs the ones about the mouth, so it
// may pass its own stream: only the last part of the label differs.
export function faceDetails(values, rng) {
  const source = createRandom(rng?.seed ?? 1, (rng?.label ?? "head").replace(/[^/]*$/, "head")).fork("head-details");
  const details = {
    lean: source.chance(0.5) ? 1 : -1,
    wideMouth: source.chance(0.5),
    spots: Array.from({ length: 22 }, () => [source.next(), source.next()]),
    droop: -1,
  };
  if (Number(values.asymmetry || 0) > 60) details.droop = details.lean > 0 ? 1 : 0;
  return details;
}
