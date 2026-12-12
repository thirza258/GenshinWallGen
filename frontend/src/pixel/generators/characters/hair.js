// Modular hair: back and front layers anchored to the same neck pivot.
import { Grid } from "../core/pixels.js";
import { outlineColorFor } from "../core/styles.js";
import { headGridDimensions } from "./face.js";

export function buildHair(layout, values, palette, style) {
  const head = headGridDimensions(layout);
  const headBottom = head.height - 1;
  const headW = layout.headW;
  const headH = layout.headH;
  const base = palette.ramp(values.hairColor, 6);
  const tip = palette.ramp(values.hairTipColor, 5);
  const outline = values.outline
    ? outlineColorFor(style, palette, values.hairColor)
    : -1;
  const requestedStyle = values.hairstyle || "short";
  const styleName =
    requestedStyle === "medium"
      ? "bob"
      : requestedStyle === "spiky"
        ? "short"
        : requestedStyle === "fantasy" || requestedStyle === "custom"
          ? "long"
          : requestedStyle;
  if (styleName === "none" && values.facialHair === "none")
    return { back: null, front: null };

  const volume = 0.85 + (values.hairVolume / 100) * 0.5;
  const thickness = 0.7 + (values.hairThickness / 100) * 0.6;
  const backLengthFactor =
    styleName === "long"
      ? 0.9 + (values.hairLength / 100) * 1.7
      : styleName === "bob" || styleName === "braids"
        ? 0.35 + (values.hairLength / 100) * 0.7
        : 0.15 + (values.hairLength / 100) * 0.45;
  const backLength = Math.round(headH * backLengthFactor * thickness);
  const backWidth = Math.ceil(headW * volume + 4);
  const backHeight = Math.min(256, headBottom + backLength + 3);
  const backPivot = headBottom;
  const width = Math.max(backWidth, Math.ceil(headW + 8));
  const back = new Grid(width, backHeight, -1);
  const front = new Grid(width, Math.min(256, headBottom + 3), -1);
  const cx = width / 2;
  const top = 1;
  const colorAt = (y) => {
    if (!values.hairGradient) return base[2];
    const t = Math.max(0, Math.min(1, (y - top) / Math.max(1, backLength + headH)));
    if (t > 0.72) return tip[Math.min(tip.length - 1, 1 + Math.floor(t * 3))];
    return base[Math.min(base.length - 1, 2 + Math.floor(t * 2))];
  };
  const edge = (grid, x, y, index) => {
    if (grid.inside(Math.round(x), Math.round(y))) grid.set(x, y, index);
  };

  // The cap that covers the skull is shared by most styles.
  const capTop = top;
  back.ellipse(cx, capTop + headH * 0.34, headW * 0.56 * volume, headH * 0.4 * thickness, base[2]);
  for (let y = 0; y < headH; y++)
    for (let x = 0; x < width; x++) {
      const nx = (x - cx) / (headW * 0.56 * volume);
      const ny = (y - (capTop + headH * 0.34)) / (headH * 0.42 * thickness);
      if (nx * nx + ny * ny <= 1) back.set(x, y, colorAt(y));
    }

  if (styleName === "long" || styleName === "bob" || styleName === "braids") {
    const bottom = Math.min(backHeight - 1, backPivot + backLength);
    for (let y = headBottom + 1; y <= bottom; y++) {
      const t = (y - headBottom) / Math.max(1, backLength);
      let half = headW * (0.52 * volume - t * 0.08);
      if (values.hairTexture === "wavy") half += Math.sin(t * Math.PI * 5) * 1.2;
      if (values.hairTexture === "curly" || values.hairTexture === "coily")
        half += Math.sin(t * Math.PI * 9) * 1.6;
      for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) {
        back.set(x, y, colorAt(y));
        if (x <= cx - half + thickness) back.set(x, y, base[1]);
      }
    }
    if (styleName === "bob") {
      const bottomY = Math.min(backHeight - 1, headBottom + Math.max(2, backLength));
      const cutWidth = headW * 0.6 * volume;
      back.rect(cx - cutWidth, bottomY, cutWidth * 2, 2, base[2]);
      back.rect(cx - cutWidth, bottomY + 1, cutWidth * 2, 1, base[0]);
    }
    if (styleName === "braids") {
      const bottom = Math.min(backHeight - 1, backPivot + backLength);
      for (let y = headBottom + 2; y < bottom; y += 3) {
        back.rect(cx - Math.max(2, headW * 0.38), y, Math.max(2, headW * 0.18), 2, base[3]);
        back.rect(cx + Math.max(1, headW * 0.2), y, Math.max(2, headW * 0.18), 2, base[2]);
      }
    }
  } else if (styleName === "ponytail" || styleName === "twintails") {
    const tailLength = Math.max(4, Math.round(headH * (0.5 + values.hairLength / 90)));
    const tails =
      styleName === "ponytail"
        ? [{ x: cx + headW * 0.45, direction: 1 }]
        : [
            { x: cx - headW * 0.5, direction: -1 },
            { x: cx + headW * 0.5, direction: 1 },
          ];
    for (const tail of tails) {
      for (let i = 0; i < tailLength; i++) {
        const t = i / Math.max(1, tailLength);
        const tx = tail.x + tail.direction * t * headW * 0.35 + Math.sin(t * 6) * 1.2;
        const ty = headBottom - headH * 0.35 + i;
        const size = Math.max(1, Math.round((headW * 0.2) * (1 - t * 0.55)));
        back.ellipse(tx, ty, size, size * 0.8, colorAt(ty));
        if (ty < backHeight - 1) back.set(tx, ty, i % 4 === 0 ? base[3] : colorAt(ty));
      }
      // Ribbon.
      back.rect(
        tail.x + tail.direction * headW * 0.15,
        headBottom - headH * 0.45,
        Math.max(2, headW * 0.2),
        1,
        palette.nearest(values.accentColor),
      );
    }
  } else if (styleName === "bun") {
    back.ellipse(cx, top + 1, headW * 0.24, headH * 0.2, base[3]);
    back.ellipse(cx - 1, top, headW * 0.16, headH * 0.13, base[4]);
  }

  // Hair texture strokes on the back layer.
  if (values.hairTexture !== "straight" && styleName !== "short") {
    const count = Math.round((values.hairThickness / 100) * 8 + 3);
    for (let i = 0; i < count; i++) {
      const x = cx - headW * 0.4 + (i / count) * headW * 0.8;
      let y = headBottom - headH * 0.25;
      const length = Math.max(2, Math.round(headH * (0.4 + values.hairLength / 130)));
      for (let step = 0; step < length; step++) {
        const wave = values.hairTexture === "wavy" ? Math.sin(step / 2) : values.hairTexture === "curly" ? Math.sin(step) * 1.5 : 0;
        edge(back, x + wave, y + step, base[i % 2 ? 3 : 1]);
      }
    }
  }

  // Bangs and side hair on the front layer.
  const bangs = values.bangs || "side";
  if (bangs !== "none") {
    const bangBottom = top + Math.round(headH * 0.42);
    if (bangs === "straight") {
      front.rect(cx - headW * 0.5 * volume, top, headW * volume, Math.max(2, bangBottom - top), base[2]);
      for (let x = Math.round(cx - headW * 0.5 * volume); x <= Math.round(cx + headW * 0.5 * volume); x += 2)
        front.rect(x, bangBottom, 1, 1 + (x % 3 === 0 ? 1 : 0), base[1]);
    } else if (bangs === "side") {
      for (let i = 0; i < Math.max(2, headH * 0.5); i++) {
        const width = headW * (0.44 - i / Math.max(4, headH) * 0.25) * volume;
        front.rect(cx - headW * 0.5 * volume, top + i, width * 1.3, 1, colorAt(i));
        if (i % 3 === 0) front.set(cx - headW * 0.5 * volume, top + i, base[1]);
      }
    } else if (bangs === "middle") {
      for (const side of [-1, 1]) {
        front.polygon(
          [
            [cx + side * 1, top],
            [cx + side * headW * 0.56 * volume, top],
            [cx + side * headW * 0.55 * volume, bangBottom],
            [cx + side * 1, bangBottom - 1],
          ],
          colorAt(bangBottom),
        );
      }
      front.rect(cx, top, 1, Math.max(2, bangBottom - top), base[3]);
    } else {
      for (let i = 0; i < Math.max(3, Math.round(headW * 0.6)); i++) {
        const x = cx - headW * 0.52 * volume + i * 2;
        const length = 2 + (i % 4) + (i % 2);
        front.triangle(x, top, x + 2, top, x + 1, top + length, base[2]);
      }
      front.rect(cx - headW * 0.5 * volume, top, headW * volume, 1, base[3]);
    }
    // Side locks in front of the ears.
    if (values.sideHair) {
      for (const side of [-1, 1]) {
        const sx = cx + side * headW * 0.52 * volume;
        front.rect(sx, top + 1, Math.max(1, headW * 0.08), Math.max(2, headH * 0.42), base[2]);
        front.set(sx, top + 1, base[3]);
      }
    }
  }

  if (values.facialHair && values.facialHair !== "none") {
    const mouthY = 2 + Math.round(headH * 0.8);
    const beardColor = base[1];
    if (values.facialHair === "stubble") {
      for (let y = mouthY; y < headBottom - 1; y++)
        for (let x = Math.round(cx - headW * 0.32); x < Math.round(cx + headW * 0.32); x++)
          if ((x + y) % 2 === 0) edge(front, x, y, beardColor);
    } else if (values.facialHair === "beard") {
      front.ellipse(cx, headBottom - 2, headW * 0.3, headH * 0.16, beardColor);
      front.rect(cx - headW * 0.28, mouthY - 1, headW * 0.56, 2, beardColor);
      front.rect(cx - 1, mouthY, 2, 1, palette.nearest(values.skinTone));
    } else if (values.facialHair === "mustache") {
      front.rect(cx - headW * 0.16, mouthY - 1, headW * 0.32, 1, beardColor);
    } else {
      front.rect(cx - headW * 0.12, mouthY, headW * 0.24, 1, beardColor);
      front.rect(cx - 1, mouthY + 1, 2, 2, beardColor);
    }
  }

  if (outline >= 0) {
    back.outline(outline, { diagonal: false });
    front.outline(outline, { diagonal: false });
  }
  return {
    back:
      styleName === "none"
        ? null
        : { grid: back, width, height: backHeight, pivotX: cx, pivotY: backPivot },
    front: {
      grid: front,
      width,
      height: Math.min(256, headBottom + 3),
      pivotX: cx,
      pivotY: backPivot,
    },
  };
}