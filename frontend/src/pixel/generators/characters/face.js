// Anime face construction: a designed head silhouette, large expressive eyes,
// brows, nose, mouth, expressions, skin shading and species details.
import { Grid } from "../core/pixels.js";
import {
  applyOutline,
  characterRendering,
  pixelCluster,
  shadeMaskPixel,
} from "../../character-engine/shading.js";
import { headProfile } from "./proportions.js";

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const mod = (value, size) => ((value % size) + size) % size;

export function headGridDimensions(layout) {
  return {
    width: Math.max(6, Math.ceil(layout.headW) + 6),
    height: Math.max(6, Math.ceil(layout.headH) + 6),
  };
}

export function faceMetrics(layout, values = {}) {
  const { width, height } = headGridDimensions(layout);
  const cx = width / 2;
  const top = 4;
  const rows = Math.max(2, Math.round(layout.headH));
  const profile = headProfile(layout, {
    faceShape: values.faceShape,
    jawWidth: values.jawWidth,
    chinLength: values.chinLength,
    cheeks: values.cheeks,
  });
  const rendering = characterRendering(values, layout);
  const eyeStyle = values.eyeStyle || "anime";
  const styleScale =
    {
      large: 1.18,
      anime: 1.08,
      round: 1.06,
      soft: 0.98,
      droopy: 1.02,
      happy: 1,
      narrow: 0.76,
      sharp: 0.9,
      sleepy: 0.92,
      hunter: 0.82,
    }[eyeStyle] || 1;
  let eyeW = Math.max(
    1,
    Math.round(
      clamp(
        layout.headW * 0.105 + (values.eyeSize / 100) * layout.headW * 0.2,
        1,
        layout.headW * 0.34,
      ) * styleScale,
    ),
  );
  const eyeHeightScale =
    {
      large: 1.3,
      anime: 1.16,
      round: 1.12,
      soft: 1.04,
      droopy: 1,
      happy: 1,
      narrow: 0.62,
      sharp: 0.98,
      sleepy: 0.9,
      hunter: 0.74,
    }[eyeStyle] || 1;
  let eyeH = Math.max(
    1,
    Math.round(
      clamp(
        layout.headH * 0.082 + (values.eyeSize / 100) * layout.headH * 0.135,
        1,
        layout.headH * 0.3,
      ) * eyeHeightScale,
    ),
  );
  const eyeY = top + Math.round(rows * (values.artStyle === "chibi" ? 0.57 : 0.55));
  const minSpacing = Math.ceil(eyeW / 2) + 1;
  const maxSpacing = Math.floor(layout.headW * 0.5 - eyeW / 2);
  if (maxSpacing < minSpacing) eyeW = Math.max(1, eyeW - 1);
  const spacing = clamp(
    Math.round(layout.headW * (0.145 + (values.eyeSpacing / 100) * 0.12)),
    Math.max(2, Math.ceil(eyeW / 2) + 1),
    Math.max(2, Math.floor(layout.headW * 0.5 - eyeW / 2)),
  );
  const asymmetry =
    values.asymmetry > 0 ? Math.round((((values.asymmetry || 0) - 3) / 100) * 1) : 0;
  return {
    rendering,
    width,
    height,
    cx,
    top,
    rows,
    profile,
    eyeStyle,
    eyeY,
    eyeW,
    eyeH,
    eyeSpacingInner: spacing,
    eyeXs: [Math.round(cx - spacing + asymmetry), Math.round(cx + spacing + asymmetry)],
    browY: eyeY - eyeH - 2 - Math.round((values.eyebrowPosition - 50) / 28),
    facingSign: values.facing === "right" ? 1 : -1,
  };
}

function drawEar(grid, metrics, layout, values, skin, rendering) {
  if (metrics.rows < 4) return;
  const { cx, top, rows, profile, facingSign } = metrics;
  const side = values.view === "side" ? -facingSign : 1;
  const earRow = Math.min(profile.length - 1, Math.round(rows * 0.56));
  const earHalf = Math.max(1, Math.round(profile[earRow] || 2));
  const earSize = Math.max(1, Math.round(1 + (values.earSize / 100) * 2.6));
  const pointed =
    values.earShape === "pointed" ||
    values.earShape === "elf" ||
    values.species === "elf" ||
    values.species === "beastfolk";
  const sides = values.view === "side" ? [side] : [-1, 1];
  for (const s of sides) {
    const x = Math.round(cx + s * (earHalf + 1));
    const y = top + earRow;
    const shade = (s < 0) === rendering.lightFromLeft ? skin[3] : skin[2];
    if (pointed) {
      grid.triangle(x - s * 1, y - earSize, x + s * 2, y, x - s * 1, y + earSize, shade);
      grid.set(x + s * 2, y, skin[1]);
      grid.set(x, y, skin[3]);
    } else if (values.earShape === "long") {
      grid.ellipse(x, y, 1, earSize + 1, skin[2]);
      grid.ellipse(x + s * 0.4, y, 0.6, earSize, skin[1]);
    } else {
      grid.ellipse(x, y, Math.max(1, earSize * 0.72), earSize, skin[2]);
      grid.set(x, y, skin[1]);
      if (earSize > 2) grid.set(x + s, y, skin[3]);
    }
  }
}

function drawSpeciesHead(grid, metrics, layout, values, palette) {
  const { cx, top, rows } = metrics;
  const beast = ["cat-like", "fox-like", "wolf-like", "beastfolk"].includes(values.species);
  if (beast && rows >= 4) {
    const fur = palette.ramp(values.hairColor, 6);
    const inner = palette.nearest("#d99ba7");
    for (const side of [-1, 1]) {
      if (values.view === "side" && side !== -metrics.facingSign) continue;
      const baseX = cx + side * layout.headW * 0.3;
      const tipX = baseX + side * layout.headW * 0.22;
      const tippy = Math.max(0, top - Math.round(rows * 0.3));
      grid.triangle(baseX - layout.headW * 0.13, top + 1, baseX + layout.headW * 0.13, top + 1, tipX, tippy, fur[3]);
      grid.triangle(baseX - layout.headW * 0.06, top + 1, baseX + layout.headW * 0.06, top + 1, tipX - side, tippy + 2, inner);
    }
  }
  if (["dragon-like", "demon-like"].includes(values.species) && rows >= 5) {
    const hornRamp = palette.ramp(values.species === "demon-like" ? "#6d456d" : "#e8ddc1", 5);
    for (const side of [-1, 1]) {
      const baseX = Math.round(cx + side * layout.headW * 0.22);
      grid.triangle(baseX - 1, top + 1, baseX + 2, top + 1, baseX + side * 3, Math.max(0, top - 4), hornRamp[3]);
      grid.line(baseX, top, baseX + side * 2, Math.max(0, top - 3), hornRamp[1]);
    }
  }
  if (values.species === "orc" && rows >= 5) {
    const mouthY = top + Math.round(rows * 0.78);
    const tusk = palette.nearest("#f7f0dc");
    grid.set(cx - 2, mouthY + 1, tusk);
    grid.set(cx + 2, mouthY + 1, tusk);
  }
  if (values.species === "angelic" || values.halo) {
    const gold = palette.ramp("#f0d17b", 5);
    grid.ellipseOutline(cx, Math.max(1, top - 2), layout.headW * 0.32, 1.6, gold[4]);
    grid.set(cx, Math.max(1, top - 2), gold[2]);
  }
}

function eyeShapeIndex(values, side) {
  const style = values.eyeStyle || "anime";
  const shape = values.eyeShape || "almond";
  if (style === "sharp" || shape === "sharp") return side < 0 ? 1 : -1;
  if (style === "droopy" || shape === "downturned") return -1;
  if (shape === "upturned" || shape === "cat") return 1;
  return 0;
}

function drawEye(grid, metrics, layout, values, palette, x, side, irisIndex) {
  const { eyeY, eyeW, eyeH, eyeStyle } = metrics;
  const expression = values.expression || "neutral";
  const sclera = palette.nearest(values.scleraTint || "#fffaf0");
  const pupil = palette.nearest("#17151f");
  const highlight = palette.nearest(values.eyeHighlightColor || "#fffaf0");
  const lash = palette.ramp(values.hairColor || "#38323b", 5)[0];
  const happy = expression === "happy" || eyeStyle === "happy";
  const sleepy = expression === "sleepy" || expression === "tired" || eyeStyle === "sleepy";
  const narrow = eyeStyle === "narrow" || eyeStyle === "hunter";
  const width = Math.max(1, eyeW);
  const height = Math.max(1, eyeH - (narrow ? 1 : 0) + (expression === "surprised" ? 1 : 0));
  if (happy) {
    const half = Math.max(1, Math.floor(width / 2));
    grid.line(x - half, eyeY, x, eyeY - 1, lash);
    grid.line(x, eyeY - 1, x + half, eyeY, lash);
    grid.set(x - half, eyeY + 1, lash);
    grid.set(x + half, eyeY + 1, lash);
    return;
  }
  const left = Math.round(x - width / 2);
  const right = Math.round(x + width / 2);
  const topRow = eyeY - Math.floor(height / 2);
  const bottomRow = eyeY + Math.floor(height / 2);
  const shape = eyeShapeIndex(values, side);
  const tilt = Math.round((values.eyeTilt || 0) / 18);
  const openTop = topRow + (sleepy ? 1 : 0) + (narrow ? 1 : 0);
  // Sclera, clipped into a soft almond / rounded rectangle.
  for (let y = openTop; y <= bottomRow; y++) {
    const t = (y - openTop) / Math.max(1, bottomRow - openTop);
    const inset = Math.round(Math.abs(t - 0.5) * (eyeStyle === "round" ? 0.4 : 1.1));
    const shift = Math.round((shape + tilt) * (t - 0.5) * 0.8);
    for (let px = left + inset; px <= right - inset; px++) {
      grid.set(px + shift, y, sclera);
    }
  }
  // Iris fills most of the eye and reaches the upper lid for the anime look.
  const irisRamp = palette.ramp(palette.color(irisIndex), 7);
  const irisW = Math.max(2, Math.min(width, Math.round(width * (0.78 + (values.irisSize / 100) * 0.18))));
  const irisH = Math.max(2, Math.min(height, Math.round(height * (0.82 + (values.irisSize / 100) * 0.16))));
  const irisX = x + (shape === 0 ? 0 : side * 0.3);
  const irisY = eyeY + (sleepy ? 0.5 : 0);
  // A saturated iris disc with a dark upper rim and a bright lower crescent.
  // Avoid drawing a second tiny ellipse over it: at 3–4 px that would erase
  // most of the hue and make the eye look like a blank white bar.
  grid.ellipse(irisX, irisY, irisW / 2, irisH / 2, irisRamp[2]);
  if (irisH >= 3) {
    const rimTop = clamp(Math.round(irisY - irisH / 2), openTop, bottomRow);
    const rimBottom = clamp(Math.round(irisY + irisH / 2 - 1), openTop, bottomRow);
    const rimLeft = Math.round(irisX - irisW / 2 + 0.5);
    const rimWidth = Math.max(1, irisW - 1);
    grid.rect(rimLeft, rimTop, rimWidth, 1, irisRamp[1]);
    grid.rect(rimLeft, rimBottom, rimWidth, 1, irisRamp[4]);
    if (irisW >= 4) {
      grid.set(rimLeft, Math.round(irisY), irisRamp[1]);
      grid.set(rimLeft + rimWidth - 1, Math.round(irisY), irisRamp[1]);
    }
  }
  if (values.irisShape === "star" && irisW >= 3 && metrics.rendering.highDetail) {
    grid.set(Math.round(irisX), Math.round(irisY - irisH / 2), irisRamp[5]);
    grid.set(Math.round(irisX - irisW / 2), Math.round(irisY), irisRamp[4]);
    grid.set(Math.round(irisX + irisW / 2), Math.round(irisY), irisRamp[4]);
  }
  if (values.irisShape === "ring" && irisW >= 3) {
    grid.ellipseOutline(irisX, irisY, irisW / 2 - 0.2, irisH / 2 - 0.2, irisRamp[4]);
  }
  // Pupil.
  const pupilScale = 0.3 + (values.pupilSize / 100) * 0.32;
  const pupilW = clamp(Math.round(irisW * pupilScale), width >= 5 ? 2 : 1, Math.max(1, irisW));
  const pupilH = clamp(Math.round(irisH * pupilScale), height >= 4 ? 2 : 1, Math.max(1, irisH));
  if (values.animalPupil === "slit") {
    grid.rect(Math.round(irisX - 0.5), Math.round(irisY - irisH / 2 + 1), Math.max(1, Math.round(irisW * 0.22)), Math.max(1, irisH - 1), pupil);
  } else if (values.animalPupil !== "none") {
    // A rectangle is intentional at these tiny sizes; a 1-pixel ellipse can
    // fall between sample centers and vanish entirely.
    grid.rect(
      Math.round(irisX - pupilW / 2),
      Math.round(irisY - pupilH / 2),
      pupilW,
      pupilH,
      pupil,
    );
  }
  // Upper lid / lash. Shape and expression change the angle.
  const outerX = side < 0 ? left : right;
  const innerX = side < 0 ? right : left;
  const lidOuter = openTop + (values.eyeStyle === "droopy" ? 1 : 0) + (expression === "sad" || expression === "crying" ? 1 : 0);
  const lidInner = openTop + (shape > 0 ? 1 : 0) - (expression === "angry" || expression === "determined" ? (side < 0 ? 0 : 1) : 0);
  const lashThickness = metrics.rendering.highDetail && values.eyelashLength > 55 ? 2 : 1;
  grid.line(outerX, lidOuter, innerX, lidInner, lash, lashThickness);
  if (expression === "angry" || expression === "determined" || eyeStyle === "sharp" || eyeStyle === "hunter") {
    grid.line(outerX + side, lidOuter - 1, outerX, lidOuter + 1, lash);
  }
  if (values.eyelashLength > 35) {
    grid.set(outerX + side, lidOuter, lash);
    if (values.eyelashDensity > 55) grid.set(outerX + side * 2, lidOuter + 1, lash);
  }
  if (values.eyelashLength > 60 && side < 0) grid.set(outerX - 1, lidOuter - 1, lash);
  // Lower lash is subtle and darker than the sclera.
  if (metrics.rendering.detail > 1 && height > 2)
    grid.set(innerX, bottomRow, irisRamp[1]);
  // Eye highlights are deliberate 1–3 pixel clusters.
  const highlightCount = clamp(Math.round(values.eyeHighlightCount || 2), 1, 4);
  const hx =
    values.eyeHighlightPosition === "top-right"
      ? Math.min(right, Math.round(irisX + irisW * 0.25))
      : values.eyeHighlightPosition === "center"
        ? Math.round(irisX)
        : Math.max(left, Math.round(irisX - irisW * 0.3));
  const hy = Math.max(openTop, Math.round(irisY - irisH * 0.3));
  for (let i = 0; i < highlightCount; i++) {
    const offsetX = i % 2;
    const offsetY = Math.floor(i / 2);
    grid.set(hx + offsetX, hy + offsetY, highlight);
  }
  if (highlightCount > 1 || metrics.rendering.highDetail)
    grid.set(Math.round(irisX + irisW * 0.25), Math.round(irisY + irisH * 0.28), irisRamp[5]);
  if (values.glowingEyes) {
    grid.set(left, eyeY, irisRamp[5]);
    grid.set(right, eyeY, irisRamp[5]);
    grid.set(Math.round(irisX), openTop, palette.ramp(palette.color(irisIndex), 6)[5]);
  }
  if (sleepy) grid.line(left, openTop - 1, right, openTop - 1, lash);
}

function drawEyebrow(grid, metrics, values, palette, x, side) {
  const { eyeW, browY } = metrics;
  const brow = palette.ramp(values.hairColor || "#38323b", 5);
  const thickness =
    values.eyebrowThickness > 62 || metrics.rendering.highDetail ? 2 : 1;
  const half = Math.max(1, Math.round(eyeW / 2));
  const expression = values.expression || "neutral";
  const style = values.eyebrowShape || "soft";
  let outer = browY + (side < 0 ? 0 : 1);
  let inner = browY + (side < 0 ? 1 : 0);
  if (style === "straight") outer = inner = browY;
  if (style === "arched") {
    grid.line(x - half, browY + 1, x, browY, brow[1], thickness);
    grid.line(x, browY, x + half, browY + 1, brow[1], thickness);
    return;
  }
  if (style === "angled" || expression === "angry" || expression === "determined") {
    if (side < 0) {
      outer = browY;
      inner = browY + 2;
    } else {
      outer = browY + 2;
      inner = browY;
    }
  }
  if (expression === "sad" || expression === "crying") {
    if (side < 0) {
      outer = browY + 2;
      inner = browY;
    } else {
      outer = browY;
      inner = browY + 2;
    }
  }
  if (expression === "confident" || expression === "smug") {
    outer -= 1;
    inner += 1;
  }
  grid.line(x - half, outer, x + half, inner, brow[1], thickness);
  if (style === "thick" || style === "thin") {
    grid.line(x - half, outer + 1, x + half, inner + 1, brow[1], thickness);
  }
}

export function drawHead(layout, values, palette, style, rng) {
  void rng;
  const metrics = faceMetrics(layout, values);
  const { width, height, cx, top, rows, profile, rendering, facingSign } = metrics;
  const grid = new Grid(width, height, -1);
  const skin = palette.ramp(values.skinTone, 7);
  const outline = rendering.outline
    ? palette.ramp(values.skinTone, 7)[0]
    : -1;
  const eyeColor = palette.nearest(values.irisColor);
  const secondEyeColor = palette.nearest(values.heterochromiaColor || values.irisColor);
  const lip = palette.nearest(values.lipColor);
  const lipDark = palette.ramp(values.lipColor, 5)[1];
  const blushColor = palette.nearest("#df8da3");
  const markingColor = palette.nearest(values.markingColor);
  const tear = palette.nearest("#aedff2");
  const backView = values.view === "back";
  const sideView = values.view === "side";

  if (backView) {
    const hair = palette.ramp(values.hairColor || "#38323b", 7);
    for (let row = 0; row < rows; row++) {
      const half = Math.max(1, profile[Math.min(profile.length - 1, row)]);
      for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) {
        const nx = (x - cx) / Math.max(1, half);
        const shade = nx < -0.35 ? hair[4] : nx > 0.42 ? hair[2] : hair[3];
        grid.set(x, top + row, shade);
      }
    }
    // Nape and a subtle central part.
    grid.rect(cx - 1, top + Math.round(rows * 0.55), 2, Math.round(rows * 0.4), hair[2]);
    grid.rect(cx - Math.round(layout.headW * 0.5), top + rows - 2, Math.round(layout.headW), 1, hair[2]);
    if (outline >= 0) applyOutline(grid, values, palette, style, values.skinTone);
    return { grid, width, height, pivotX: cx, pivotY: height - 1, top, metrics };
  }

  // Skin base. A designed head has a lit side, midtone and a jaw shadow.
  for (let row = 0; row < rows; row++) {
    const half = Math.max(1, profile[Math.min(profile.length - 1, row)]);
    const y = top + row;
    const left = Math.round(cx - half);
    const right = Math.round(cx + half);
    for (let x = left; x <= right; x++) {
      const normalized = (x - cx) / Math.max(1, half);
      let index = shadePixel(skin, normalized, rendering, row / Math.max(1, rows - 1));
      if (row > rows * 0.84) index = skin[1];
      if (row === 0 && normalized > -0.5) index = skin[2];
      grid.set(x, y, index);
    }
    grid.set(left, y, skin[1]);
    grid.set(right, y, skin[1]);
  }
  // Forehead highlight cluster on the lit side.
  if (rows >= 5) {
    const hx = Math.round(cx + (rendering.lightFromLeft ? -1 : 1) * layout.headW * 0.18);
    grid.set(hx, top + 2, skin[5]);
    if (rows >= 7) grid.set(hx + (rendering.lightFromLeft ? 1 : -1), top + 2, skin[4]);
  }
  drawEar(grid, metrics, layout, values, skin, rendering);

  if (sideView) {
    // Profile nose and a single visible eye. This stays a real generated view,
    // not a mirrored front sprite.
    const noseX = Math.round(cx + facingSign * (layout.headW * 0.5 + 1));
    const noseY = top + Math.round(rows * 0.56);
    grid.set(noseX, noseY, skin[2]);
    grid.set(noseX, noseY + 1, skin[1]);
    grid.set(noseX - facingSign, noseY + 1, skin[2]);
    const eyeX = Math.round(cx + facingSign * layout.headW * 0.13);
    drawEye(grid, metrics, layout, values, palette, eyeX, facingSign, eyeColor);
    drawEyebrow(grid, metrics, values, palette, eyeX, facingSign);
  } else {
    drawEye(grid, metrics, layout, values, palette, metrics.eyeXs[0], -1, eyeColor);
    drawEye(
      grid,
      metrics,
      layout,
      values,
      palette,
      metrics.eyeXs[1],
      1,
      values.heterochromia ? secondEyeColor : eyeColor,
    );
    drawEyebrow(grid, metrics, values, palette, metrics.eyeXs[0], -1);
    drawEyebrow(grid, metrics, values, palette, metrics.eyeXs[1], 1);
  }

  if (rows >= 4) {
    const eyeRow = Math.min(profile.length - 1, Math.round(rows * 0.55));
    const half = profile[eyeRow] || layout.headW / 2;
    const mouthY = clamp(
      top + Math.round(rows * (0.71 + (values.mouthPosition || 50) / 100 * 0.1)),
      top + Math.ceil(rows * 0.62),
      top + rows - 1,
    );
    const noseX = sideView ? Math.round(cx + facingSign * half * 0.2) : cx;
    const noseY = Math.min(
      mouthY - 1,
      metrics.eyeY + Math.ceil(metrics.eyeH / 2) + 1 + Math.round((values.noseLength / 100) * 1.2),
    );
    if (values.noseStyle !== "none") {
      if (values.noseStyle === "button") {
        grid.set(noseX - 1, noseY, skin[1]);
        grid.set(noseX, noseY, skin[1]);
      } else if (values.noseStyle === "shadow" || values.noseWidth > 55) {
        grid.rect(noseX - 1, noseY, 2, 1, skin[1]);
      } else {
        grid.set(noseX, noseY, skin[2]);
        grid.set(noseX + 1, noseY, skin[1]);
      }
      if (values.noseBridge > 55 && metrics.rendering.highDetail)
        grid.set(noseX, noseY - 1, skin[1]);
    }
    const mouthHalf = Math.max(1, Math.round((values.mouthWidth / 100) * layout.headW * 0.18));
    const mouthX = sideView ? Math.round(cx + facingSign * layout.headW * 0.12) : cx;
    const expression = values.expression || "neutral";
    const mouthStyle = values.mouthStyle || "neutral";
    const drawMouthLine = (a, b, c, dark = false) => {
      const color = dark ? lipDark : lip;
      grid.set(mouthX - mouthHalf, mouthY + a, color);
      grid.set(mouthX, mouthY + b, color);
      grid.set(mouthX + mouthHalf, mouthY + c, color);
    };
    if (expression === "happy" || mouthStyle === "smile" || expression === "smug" || mouthStyle === "smirk") {
      grid.set(mouthX - mouthHalf, mouthY, lip);
      grid.set(mouthX, mouthY + 1, lip);
      grid.set(mouthX + mouthHalf, mouthY + 1, lipDark);
      if (expression === "smug" || mouthStyle === "smirk")
        grid.set(mouthX + mouthHalf + 1, mouthY, lip);
    } else if (expression === "sad" || mouthStyle === "frown" || expression === "crying") {
      grid.set(mouthX - mouthHalf, mouthY + 1, lip);
      grid.set(mouthX, mouthY, lipDark);
      grid.set(mouthX + mouthHalf, mouthY + 1, lip);
    } else if (expression === "surprised" || mouthStyle === "open") {
      grid.ellipse(mouthX, mouthY + 1, Math.max(1, mouthHalf * 0.55), Math.max(1, metrics.rendering.detail > 0.7 ? 1.4 : 0.8), lipDark);
      grid.set(mouthX, mouthY, lip);
    } else if (expression === "embarrassed" || mouthStyle === "pout") {
      drawMouthLine(0, 0, 1);
      grid.set(mouthX - 1, mouthY + 1, lipDark);
    } else if (expression === "confident" || expression === "determined") {
      grid.line(mouthX - mouthHalf, mouthY, mouthX + mouthHalf, mouthY + 1, lipDark);
    } else if (expression === "angry") {
      grid.line(mouthX - mouthHalf, mouthY + 1, mouthX + mouthHalf, mouthY, lip);
    } else {
      drawMouthLine(0, 0, 0);
    }
    if (values.lipStyle === "full" && expression !== "surprised" && metrics.rendering.detail > 0.5) {
      grid.set(mouthX - mouthHalf, mouthY - 1, lip);
      grid.set(mouthX + mouthHalf, mouthY - 1, lip);
    }
    // Cheek blush, freckles, moles, scars and markings.
    const cheekY = top + Math.round(rows * 0.69);
    const cheekSpacing = sideView
      ? Math.round(layout.headW * 0.22)
      : Math.round(metrics.eyeSpacingInner * 0.9);
    const cheekSides = sideView ? [facingSign] : [-1, 1];
    const blushStrength = values.blush + (expression === "embarrassed" ? 42 : 0);
    if (blushStrength > 0) {
      for (const side of cheekSides) {
        const bx = Math.round(cx + side * cheekSpacing);
        const count = clamp(Math.round(blushStrength / 24), 1, 3);
        for (let i = 0; i < count; i++) {
          const x = bx + side * (i % 2) - (i > 1 ? side : 0);
          grid.set(x, cheekY, blushColor);
          if (blushStrength > 55) grid.set(x, cheekY + 1, blushColor);
        }
      }
    }
    if (values.freckles > 0) {
      const spots = Math.round(values.freckles / 14) + 1;
      for (let i = 0; i < spots; i++) {
        const side = i % 2 ? 1 : -1;
        const x = Math.round(cx + side * (cheekSpacing + (i % 3)));
        grid.set(x, cheekY + (i % 2), palette.ramp(values.skinTone, 7)[1]);
      }
    }
    if (values.moles > 0) {
      const mole = palette.nearest("#4a332c");
      grid.set(Math.round(cx + cheekSpacing * 0.8), mouthY - 3, mole);
      if (values.moles > 60) grid.set(Math.round(cx - cheekSpacing * 0.9), metrics.eyeY + 2, mole);
    }
    if (values.scars > 0) {
      const length = clamp(Math.round(values.scars / 24), 2, 5);
      const sx = Math.round(cx - layout.headW * 0.24);
      for (let i = 0; i < length; i++) grid.set(sx + i, cheekY - 1 + i, palette.ramp(values.skinTone, 7)[1]);
    }
    if (values.facialMarkings > 0) {
      const lines = clamp(Math.round(values.facialMarkings / 28), 1, 3);
      for (let i = 0; i < lines; i++) {
        grid.rect(cx - i * 2 - 1, cheekY - i, 1, 2, markingColor);
        grid.rect(cx + i * 2 + 1, cheekY - i, 1, 2, markingColor);
      }
    }
    if (values.makeup > 0) {
      const shadow = palette.nearest(values.eyeshadowColor);
      const eyeXs = sideView ? [Math.round(cx + facingSign * layout.headW * 0.13)] : metrics.eyeXs;
      for (const ex of eyeXs) {
        for (let i = 0; i < clamp(Math.ceil(values.makeup / 32), 1, 3); i++)
          grid.set(ex - Math.floor(metrics.eyeW / 2) + i, metrics.eyeY - metrics.eyeH - i, shadow);
      }
    }
    if (values.ageCategory === "elder") {
      grid.line(Math.round(cx - metrics.eyeSpacingInner), metrics.eyeY + metrics.eyeH + 1, Math.round(cx - metrics.eyeSpacingInner + 2), metrics.eyeY + metrics.eyeH + 1, skin[1]);
      grid.line(Math.round(cx + metrics.eyeSpacingInner - 2), metrics.eyeY + metrics.eyeH + 1, Math.round(cx + metrics.eyeSpacingInner), metrics.eyeY + metrics.eyeH + 1, skin[1]);
      grid.set(cx - 1, mouthY - 2, skin[1]);
      grid.set(cx + 1, mouthY - 2, skin[1]);
    }
    if (values.ageCategory === "child") {
      for (const side of [-1, 1]) {
        if (sideView && side !== facingSign) continue;
        grid.set(Math.round(cx + side * (cheekSpacing + 1)), cheekY, blushColor);
      }
    }
    if (expression === "crying") {
      for (const side of sideView ? [facingSign] : [-1, 1]) {
        const ex = Math.round(cx + side * layout.headW * 0.22);
        grid.set(ex, metrics.eyeY + metrics.eyeH + 1, tear);
        grid.set(ex, metrics.eyeY + metrics.eyeH + 2, tear);
        if (metrics.rendering.highDetail) grid.set(ex + side, metrics.eyeY + metrics.eyeH + 2, tear);
      }
    }
  }

  drawSpeciesHead(grid, metrics, layout, values, palette);
  if (outline >= 0) applyOutline(grid, values, palette, style, values.skinTone);
  return { grid, width, height, pivotX: cx, pivotY: height - 1, top, metrics };
}

function shadePixel(ramp, normalized, rendering, rowT) {
  if (rendering.lightNone) return ramp[3];
  const lit = rendering.lightFromLeft ? -normalized : normalized;
  let amount = 0.52 - lit * 0.24;
  amount -= rowT > 0.72 ? (rowT - 0.72) * 0.5 : 0;
  if (rendering.detail < 0.5) return ramp[amount > 0.62 ? 3 : amount < 0.38 ? 1 : 2];
  return ramp[clamp(Math.round(amount * (ramp.length - 1)), 0, ramp.length - 1)];
}

export function drawHeadwearBase(layout, values, palette, style) {
  const { width, height } = headGridDimensions(layout);
  const grid = new Grid(width, height, -1);
  const color = palette.ramp(values.headwearColor, 7);
  const accent = palette.ramp(values.accentColor, 5);
  const cx = width / 2;
  const top = 4;
  if (values.headwear === "none") return { grid, width, height, pivotX: cx, pivotY: height - 1 };
  if (values.headwear === "hat") {
    grid.triangle(cx - layout.headW * 0.46, top + 1, cx + layout.headW * 0.46, top + 1, cx + 1, top - 9, color[3]);
    grid.triangle(cx - layout.headW * 0.36, top + 1, cx + layout.headW * 0.2, top + 1, cx - 1, top - 6, color[4]);
    grid.rect(cx - layout.headW * 0.6, top + 1, layout.headW * 1.2, Math.max(1, Math.round(layout.headH * 0.08)), color[1]);
    grid.set(cx + Math.round(layout.headW * 0.2), top - 2, accent[3]);
  } else if (values.headwear === "helmet") {
    grid.ellipse(cx, top + 1, layout.headW * 0.54, layout.headH * 0.22, color[3]);
    grid.rect(cx - layout.headW * 0.54, top + 1, layout.headW * 1.08, Math.max(2, layout.headH * 0.18), color[2]);
    grid.rect(cx - 1, top + 1, 2, Math.max(2, layout.headH * 0.3), color[5]);
    grid.ellipse(cx, top + 1, layout.headW * 0.18, layout.headH * 0.06, color[5]);
    grid.rect(cx - layout.headW * 0.56, top + Math.max(2, layout.headH * 0.17), layout.headW * 1.12, 1, color[1]);
  } else if (values.headwear === "crown" || values.headwear === "tiara") {
    const crownHalf = layout.headW * (values.headwear === "tiara" ? 0.3 : 0.36);
    grid.rect(cx - crownHalf, top, crownHalf * 2, Math.max(1, Math.round(layout.headH * 0.09)), color[3]);
    grid.rect(cx - crownHalf, top + 1, crownHalf * 2, 1, color[2]);
    const tips = values.headwear === "tiara" ? [-0.6, 0, 0.6] : [-1, 0, 1];
    for (const t of tips) {
      const bx = cx + t * crownHalf * 0.75;
      grid.triangle(bx - 1, top + 1, bx + 1, top + 1, bx, top - (values.headwear === "tiara" ? 2 : 4), color[4]);
    }
    grid.set(cx, top + 1, accent[3]);
  } else if (values.headwear === "hood") {
    grid.ellipse(cx, top + layout.headH * 0.22, layout.headW * 0.68, layout.headH * 0.32, color[2]);
    grid.ellipse(cx, top + layout.headH * 0.25, layout.headW * 0.56, layout.headH * 0.25, -1);
    grid.rect(cx - layout.headW * 0.6, top + layout.headH * 0.38, layout.headW * 1.2, Math.max(2, layout.headH * 0.12), color[1]);
  } else if (["cap", "sunhat", "beret"].includes(values.headwear)) {
    const brim = values.headwear === "sunhat" ? 0.64 : values.headwear === "beret" ? 0.5 : 0.45;
    grid.ellipse(cx, top + 1, layout.headW * 0.48, layout.headH * 0.14, color[2]);
    grid.ellipse(cx, top, layout.headW * 0.36, layout.headH * 0.12, color[3]);
    grid.rect(cx - layout.headW * brim, top + 2, layout.headW * brim * 2, 1, color[1]);
    if (values.headwear === "cap") grid.rect(cx, top + 1, layout.headW * 0.55, 1, color[1]);
    grid.set(cx + layout.headW * 0.18, top, color[5]);
  } else if (values.headwear === "veil") {
    const veil = palette.ramp(values.headwearColor, 7);
    for (let y = top; y < height; y++) {
      const t = (y - top) / Math.max(1, height - top);
      const half = layout.headW * (0.4 + t * 0.15);
      for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++)
        if ((x + y) % 3 === 0) grid.set(x, y, veil[2]);
    }
    grid.rect(cx - layout.headW * 0.42, top, layout.headW * 0.84, 1, color[3]);
  }
  applyOutline(grid, values, palette, style, values.headwearColor);
  return { grid, width, height, pivotX: cx, pivotY: height - 1 };
}

export { mod, pixelCluster, shadeMaskPixel };