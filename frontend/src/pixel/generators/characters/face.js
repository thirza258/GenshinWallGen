// Face construction: head silhouette, eyes, brows, nose, mouth and details.
import { Grid } from "../core/pixels.js";
import { outlineColorFor } from "../core/styles.js";
import { headProfile } from "./proportions.js";

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function headGridDimensions(layout) {
  return {
    width: Math.max(4, Math.ceil(layout.headW) + 6),
    height: Math.max(4, Math.ceil(layout.headH) + 4),
  };
}

export function drawHead(layout, values, palette, style, rng) {
  const { width, height } = headGridDimensions(layout);
  const grid = new Grid(width, height, -1);
  const cx = width / 2;
  const top = 2;
  const rows = Math.max(2, Math.round(layout.headH));
  const profile = headProfile(layout, {
    faceShape: values.faceShape,
    jawWidth: values.jawWidth,
    chinLength: values.chinLength,
    cheeks: values.cheeks,
  });
  const skin = palette.ramp(values.skinTone, 5);
  const shade = skin[1];
  const light = skin[4];
  const outline = values.outline
    ? outlineColorFor(style, palette, values.skinTone)
    : -1;
  const eyeColor = palette.nearest(values.irisColor);
  const secondEyeColor = palette.nearest(values.heterochromiaColor);
  const pupilColor = palette.nearest("#151222");
  const scleraColor = palette.nearest(values.scleraTint);
  const browColor = palette.nearest(
    values.hairColor === "#78503e" ? "#4b332a" : "#38323b",
  );
  const lipColor = palette.nearest(values.lipColor);
  const mouthDark = palette.nearest("#714735");
  const blushColor = palette.nearest("#df8da3");
  const markingColor = palette.nearest(values.markingColor);

  // Base head silhouette with a warm light from the upper-left.
  for (let row = 0; row < rows; row++) {
    const half = Math.max(1, profile[Math.min(profile.length - 1, row)]);
    const y = top + row;
    const left = Math.round(cx - half);
    const right = Math.round(cx + half);
    for (let x = left; x <= right; x++) {
      const normalized = (x - cx) / Math.max(1, half);
      let color = skin[2];
      if (normalized < -0.45) color = light;
      else if (normalized > 0.5) color = shade;
      if (row > rows * 0.82) color = shade;
      grid.set(x, y, color);
    }
    // Edge pixels darken slightly before the outline pass.
    grid.set(left, y, skin[1]);
    grid.set(right, y, skin[0]);
  }
  // Ears, drawn before the outline so they share the silhouette edge.
  const earY = top + Math.round(rows * 0.56);
  const earHalf = Math.max(1, profile[Math.round(rows * 0.56)] || 2);
  const earSize = Math.max(1, Math.round((values.earSize / 100) * 2.4) || 1);
  const drawEar = (side) => {
    const x = Math.round(cx + side * (earHalf + 1));
    if (values.earShape === "pointed" || values.species === "elf") {
      grid.triangle(
        x - side,
        earY - earSize,
        x - side * 2,
        earY,
        x + side * 2,
        earY + earSize,
        skin[2],
      );
      grid.set(x + side * 2, earY + earSize, skin[1]);
    } else if (values.earShape === "long") {
      grid.ellipse(x, earY, 1, earSize + 1, skin[2]);
      grid.ellipse(x + side * 0.4, earY, 0.6, earSize, skin[1]);
    } else {
      grid.ellipse(x, earY, earSize * 0.75, earSize, skin[2]);
      grid.set(x, earY, skin[1]);
    }
  };
  if (rows >= 5) {
    drawEar(-1);
    drawEar(1);
  }
  // Fantasy horns / orc tusks.
  if (values.species === "fantasy" && rows >= 6) {
    for (const side of [-1, 1]) {
      grid.triangle(
        Math.round(cx + side * 2),
        top,
        Math.round(cx + side * 3.5),
        top,
        Math.round(cx + side * 3),
        top - 2,
        palette.nearest("#fff0d7"),
      );
    }
  }
  const beastSpecies = ["cat-like", "fox-like", "wolf-like"].includes(values.species);
  if (beastSpecies && rows >= 5) {
    const fur = palette.ramp(values.hairColor, 4);
    const inner = palette.nearest("#df8da3");
    for (const side of [-1, 1]) {
      const baseX = cx + side * layout.headW * 0.28;
      const tipX = baseX + side * layout.headW * 0.16;
      grid.triangle(
        baseX - layout.headW * 0.12,
        top + 1,
        baseX + layout.headW * 0.12,
        top + 1,
        tipX,
        Math.max(0, top - rows * 0.28),
        fur[2],
      );
      grid.triangle(
        baseX - layout.headW * 0.055,
        top + 1,
        baseX + layout.headW * 0.055,
        top + 1,
        tipX - side * 1,
        Math.max(0, top - rows * 0.17),
        inner,
      );
    }
  }
  if (["dragon-like", "demon-like"].includes(values.species) && rows >= 6) {
    const hornColor = palette.nearest(values.species === "demon-like" ? "#644565" : "#fff0d7");
    for (const side of [-1, 1]) {
      const baseX = cx + side * layout.headW * 0.2;
      grid.triangle(
        baseX - 1,
        top + 1,
        baseX + 2,
        top + 1,
        baseX + side * 2,
        Math.max(0, top - rows * 0.22),
        hornColor,
      );
      grid.line(
        baseX,
        top,
        baseX + side * 3,
        Math.max(0, top - rows * 0.12),
        palette.ramp(values.species === "demon-like" ? "#644565" : "#fff0d7", 4)[1],
      );
    }
  }
  if (values.species === "angelic") {
    grid.ellipseOutline(cx, Math.max(1, top - 1), layout.headW * 0.3, 1.4, palette.nearest("#e1b568"));
    grid.set(cx, Math.max(0, top - 1), palette.nearest("#fffaf0"));
  }

  if (rows >= 6) {
    const asymmetry =
      values.asymmetry > 0
        ? ((rng ? rng.float(-1, 1) : 0) * values.asymmetry) / 100
        : 0;
    const eyeY = top + Math.round(rows * 0.54);
    const spacing = Math.max(
      2,
      Math.round(layout.headW * (0.14 + (values.eyeSpacing / 100) * 0.12)),
    );
    const anime = values.artStyle === "anime" || values.artStyle === "chibi";
    const eyeW = clamp(
      Math.round(
        layout.headW * (0.13 + (values.eyeSize / 100) * 0.12) * (anime ? 1.18 : 1),
      ) + ((values.eyeSize > 70 && anime) ? 1 : 0),
      1,
      5,
    );
    const eyeH = clamp(
      Math.round(layout.headH * (0.09 + (values.eyeSize / 100) * 0.1)),
      1,
      4,
    );
    const expression = values.expression || "neutral";
    const happyEyes = expression === "happy" || expression === "confident";
    const sleepyEyes = expression === "sleepy" || expression === "tired";
    const angryEyes = expression === "angry" || expression === "determined";
    const eyeXs = [
      Math.round(cx - spacing + asymmetry),
      Math.round(cx + spacing + asymmetry),
    ];
    const drawEye = (eyeX, side, irisIndex) => {
      if (happyEyes) {
        grid.set(eyeX - Math.max(1, eyeW / 2), eyeY, pupilColor);
        grid.set(eyeX, eyeY - 1, pupilColor);
        grid.set(eyeX + Math.max(1, eyeW / 2), eyeY, pupilColor);
        if (values.eyelashLength > 30) {
          grid.set(eyeX - eyeW / 2 - 1, eyeY, pupilColor);
          grid.set(eyeX + eyeW / 2 + 1, eyeY, pupilColor);
        }
        return;
      }
      const sleepy = sleepyEyes;
      const surprised = expression === "surprised";
      const angry = angryEyes;
      const sad = expression === "sad" || expression === "embarrassed";
      const height = Math.max(1, eyeH - (sleepy ? 1 : 0) + (surprised ? 1 : 0));
      const width = Math.max(2, eyeW);
      // Sclera.
      grid.ellipse(eyeX, eyeY, width / 2, height / 2, scleraColor);
      // Iris and pupil, offset toward the light.
      const irisRadius = Math.max(1, Math.round(width * 0.32));
      grid.ellipse(eyeX + (surprised ? 0 : 0.2), eyeY, irisRadius, Math.max(1, height / 2), irisIndex);
      const pupilRadius = Math.max(1, Math.round((values.pupilSize / 100) * irisRadius));
      if (values.animalPupil === "slit") {
        grid.rect(
          eyeX,
          eyeY - Math.max(1, Math.floor(height / 2)),
          1,
          Math.max(1, height),
          pupilColor,
        );
      } else if (values.animalPupil !== "none") {
        grid.ellipse(eyeX + 0.2, eyeY, pupilRadius * 0.75, Math.max(1, pupilRadius * 0.8), pupilColor);
      }
      if (values.glowingEyes) {
        grid.set(eyeX - 1, eyeY, palette.nearest("#fffaf0"));
        grid.set(eyeX + 1, eyeY, irisIndex);
        grid.set(eyeX, eyeY - Math.ceil(height / 2), irisIndex);
        grid.set(eyeX - Math.ceil(width / 2), eyeY, irisIndex);
      }
      const highlightCount = Math.max(1, Math.min(4, Math.round(values.eyeHighlightCount || 1)));
      const highlightX =
        values.eyeHighlightPosition === "top-right"
          ? eyeX + 1
          : values.eyeHighlightPosition === "center"
            ? eyeX
            : eyeX - 1;
      for (let i = 0; i < highlightCount; i++)
        grid.set(
          highlightX + (i % 2),
          eyeY - 1 + Math.floor(i / 2),
          palette.nearest("#fffaf0"),
        );
      // Shape the upper lid.
      const lid = angry ? eyeY - Math.round(height / 2) + 1 : eyeY - Math.round(height / 2);
      if (angry || sad || values.eyeShape === "sharp") {
        const direction = angry ? (side < 0 ? 1 : -1) : side < 0 ? -1 : 1;
        grid.line(eyeX - width / 2, lid + (direction < 0 ? 1 : 0), eyeX + width / 2, lid + (direction > 0 ? 1 : 0), pupilColor);
      } else if (values.eyeShape === "almond" || values.eyeShape === "round") {
        grid.set(eyeX - width / 2, eyeY - 1, pupilColor);
        grid.set(eyeX + width / 2, eyeY - 1, pupilColor);
      }
      if (sleepy) grid.line(eyeX - width / 2, eyeY - 1, eyeX + width / 2, eyeY - 1, skin[1]);
      if (values.eyelashLength > 35 && side < 0) {
        grid.set(eyeX - width / 2 - 1, eyeY - 1, pupilColor);
        if (values.eyelashDensity > 55) grid.set(eyeX - width / 2 - 1, eyeY, pupilColor);
      }
      if (values.eyelashLength > 55 && side > 0) {
        grid.set(eyeX + width / 2 + 1, eyeY - 1, pupilColor);
      }
    };
    drawEye(eyeXs[0], -1, eyeColor);
    drawEye(eyeXs[1], 1, values.heterochromia ? secondEyeColor : eyeColor);

    // Eyebrows.
    const browY = eyeY - eyeH - 2 - Math.round((values.eyebrowPosition - 50) / 25);
    const browThickness = values.eyebrowThickness > 62 ? 2 : 1;
    for (const side of [-1, 1]) {
      const bx = side < 0 ? eyeXs[0] : eyeXs[1];
      const direction = side;
      if (expression === "confident" || expression === "determined") {
        const direction = side < 0 ? 1 : -1;
        grid.line(bx - eyeW / 2, browY + direction, bx + eyeW / 2, browY - direction, browColor, browThickness);
      } else if (values.eyebrowShape === "angled")
        grid.line(bx - eyeW / 2, browY + (side > 0 ? 0 : 1), bx + eyeW / 2, browY + (side > 0 ? 1 : 0), browColor, browThickness);
      else if (values.eyebrowShape === "arched") {
        grid.line(bx - eyeW / 2, browY + 1, bx, browY, browColor, browThickness);
        grid.line(bx, browY, bx + eyeW / 2, browY + 1, browColor, browThickness);
      } else if (values.eyebrowShape === "straight")
        grid.line(bx - eyeW / 2, browY, bx + eyeW / 2, browY, browColor, browThickness);
      else {
        grid.line(bx - eyeW / 2, browY + 1, bx + eyeW / 2, browY, browColor, browThickness);
        void direction;
      }
      // Makeup / eyeshadow above the eye.
      if (values.makeup > 0) {
        const shadow = palette.nearest(values.eyeshadowColor);
        for (let i = 0; i < Math.ceil(values.makeup / 30); i++)
          grid.set(bx - eyeW / 2 + i, eyeY - eyeH - i, shadow);
      }
    }

    // Nose.
    const noseLength = Math.round((values.noseLength / 100) * 2);
    const noseWidth = values.noseWidth > 55 ? 2 : 1;
    const noseY = eyeY + eyeH + 1 + Math.round((values.noseLength / 100) * 1.5);
    grid.rect(cx - Math.floor(noseWidth / 2), noseY, noseWidth, Math.max(1, noseLength), skin[1]);
    if (values.noseBridge > 55) grid.set(cx, noseY - 1, skin[1]);

    // Mouth.
    const mouthY = top + Math.round(rows * 0.8);
    const mouthWidth = Math.max(1, Math.round((values.mouthWidth / 100) * 4));
    const lip = values.lipStyle === "thin" ? mouthDark : lipColor;
    if (expression === "confident") {
      grid.line(cx - mouthWidth, mouthY, cx + mouthWidth - 1, mouthY + 1, lip);
      grid.set(cx + mouthWidth, mouthY - 1, lip);
    } else if (expression === "embarrassed") {
      grid.line(cx - 1, mouthY, cx + 1, mouthY, lip);
      grid.set(cx - 2, mouthY - 1, blushColor);
      grid.set(cx + 2, mouthY - 1, blushColor);
    } else if (expression === "tired") {
      grid.rect(cx - 1, mouthY, 2, 1, mouthDark);
      grid.set(cx - 3, mouthY - 1, lip);
      grid.set(cx + 3, mouthY - 1, lip);
    } else if (expression === "determined") {
      grid.line(cx - mouthWidth, mouthY, cx + mouthWidth, mouthY, mouthDark);
    } else if (expression === "happy" || values.lipStyle === "smile") {
      grid.set(cx - mouthWidth, mouthY, lip);
      grid.set(cx, mouthY + 1, lip);
      grid.set(cx + mouthWidth, mouthY, lip);
    } else if (expression === "sad") {
      grid.set(cx - mouthWidth, mouthY + 1, lip);
      grid.set(cx, mouthY, lip);
      grid.set(cx + mouthWidth, mouthY + 1, lip);
    } else if (expression === "surprised") {
      grid.ellipse(cx, mouthY, Math.max(1, mouthWidth * 0.4), 1.2, mouthDark);
    } else if (expression === "angry") {
      grid.line(cx - mouthWidth, mouthY + 1, cx + mouthWidth, mouthY, lip);
    } else {
      grid.line(cx - mouthWidth, mouthY, cx + mouthWidth, mouthY, lip);
    }
    if (values.lipStyle === "full" && expression !== "surprised")
      grid.rect(cx - Math.max(1, mouthWidth - 1), mouthY - 1, Math.max(1, mouthWidth * 2 - 1), 1, lipColor);

    // Cheek blush, freckles, moles and facial markings.
    const cheekY = top + Math.round(rows * 0.68);
    if (values.blush > 0 || expression === "embarrassed") {
      for (const side of [-1, 1]) {
        const bx = cx + side * (spacing + 1);
        const blushStrength =
          values.blush + (expression === "embarrassed" ? 40 : 0);
        const count = Math.max(1, Math.round(blushStrength / 25));
        for (let i = 0; i < count; i++) {
          const x = bx + (i % 2 ? 1 : -1) * (i % 3);
          if (i % 3 === 0 || blushStrength > 50) grid.set(x, cheekY, blushColor);
        }
      }
    }
    if (values.freckles > 0) {
      const spots = Math.round(values.freckles / 12) + 1;
      for (let i = 0; i < spots; i++) {
        const side = i % 2 ? 1 : -1;
        grid.set(
          cx + side * (spacing + 1 + (i % 3)),
          cheekY + (i % 2),
          skin[0],
        );
      }
    }
    if (values.moles > 0) {
      grid.set(cx + spacing + 2, mouthY - 2, palette.nearest("#38323b"));
      if (values.moles > 60) grid.set(cx - spacing - 1, eyeY + 2, palette.nearest("#38323b"));
    }
    if (values.scars > 0) {
      const length = Math.max(2, Math.round(values.scars / 25));
      for (let i = 0; i < length; i++)
        grid.set(cx - Math.round(layout.headW * 0.24) + i, cheekY - 1 + i, skin[1]);
    }
    if (values.facialMarkings > 0) {
      const lines = Math.max(1, Math.round(values.facialMarkings / 30));
      for (let i = 0; i < lines; i++) {
        grid.rect(cx - i * 2 - 1, cheekY - i, 1, 2, markingColor);
        grid.rect(cx + i * 2 + 1, cheekY - i, 1, 2, markingColor);
      }
    }
    // Elder wrinkles and child roundness.
    if (values.ageCategory === "elder") {
      grid.line(cx - spacing, eyeY + eyeH + 1, cx - spacing + 2, eyeY + eyeH + 1, skin[0]);
      grid.line(cx + spacing - 2, eyeY + eyeH + 1, cx + spacing, eyeY + eyeH + 1, skin[0]);
      grid.set(cx - 1, mouthY - 2, skin[0]);
      grid.set(cx + 1, mouthY - 2, skin[0]);
    }
    if (values.ageCategory === "child") {
      grid.set(cx - spacing - 1, cheekY, blushColor);
      grid.set(cx + spacing + 1, cheekY, blushColor);
    }
  }

  // Orc tusks.
  if (values.species === "orc" && rows >= 6) {
    const mouthY = top + Math.round(rows * 0.8);
    grid.set(cx - 2, mouthY + 1, palette.nearest("#fffaf0"));
    grid.set(cx + 2, mouthY + 1, palette.nearest("#fffaf0"));
  }

  if (outline >= 0) grid.outline(outline, { diagonal: false });
  return { grid, width, height, pivotX: cx, pivotY: height - 1, top };
}

export function drawHeadwearBase(layout, values, palette, style) {
  const { width, height } = headGridDimensions(layout);
  const grid = new Grid(width, height, -1);
  const color = palette.ramp(values.headwearColor, 5);
  const cx = width / 2;
  const top = 2;
  if (values.headwear === "none") return { grid, width, height, pivotX: cx, pivotY: height - 1 };
  if (values.headwear === "hat") {
    grid.triangle(cx - layout.headW * 0.42, top + 1, cx + layout.headW * 0.42, top + 1, cx + 1, top - 4, color[2]);
    grid.triangle(cx - layout.headW * 0.5, top + 2, cx + layout.headW * 0.5, top + 2, cx, top - 2, color[3]);
    grid.rect(cx - layout.headW * 0.55, top + 2, layout.headW * 1.1, 1, color[0]);
    grid.set(cx + 2, top, color[4]);
  } else if (values.headwear === "helmet") {
    grid.ellipse(cx, top + 1, layout.headW * 0.5, layout.headH * 0.2, color[2]);
    grid.rect(cx - layout.headW * 0.5, top + 1, layout.headW, Math.max(2, layout.headH * 0.18), color[2]);
    grid.rect(cx - 1, top + 1, 2, layout.headH * 0.4, color[3]);
    grid.ellipse(cx, top + 1, layout.headW * 0.16, layout.headH * 0.06, color[4]);
  } else if (values.headwear === "crown") {
    grid.rect(cx - layout.headW * 0.32, top, layout.headW * 0.64, 2, color[2]);
    for (let i = -1; i <= 1; i++)
      grid.triangle(cx + i * layout.headW * 0.22 - 1, top + 1, cx + i * layout.headW * 0.22 + 1, top + 1, cx + i * layout.headW * 0.22, top - 3, color[3]);
    grid.set(cx, top + 1, palette.nearest("#b95162"));
  } else if (values.headwear === "hood") {
    grid.ellipse(cx, top + layout.headH * 0.2, layout.headW * 0.62, layout.headH * 0.3, color[1]);
    grid.ellipse(cx, top + layout.headH * 0.24, layout.headW * 0.52, layout.headH * 0.24, -1);
  } else if (values.headwear === "cap" || values.headwear === "sunhat") {
    grid.ellipse(cx, top + 1, layout.headW * 0.46, layout.headH * 0.13, color[2]);
    grid.ellipse(cx, top, layout.headW * 0.36, layout.headH * 0.1, color[3]);
    grid.rect(
      cx - layout.headW * (values.headwear === "sunhat" ? 0.62 : 0.4),
      top + 2,
      layout.headW * (values.headwear === "sunhat" ? 1.24 : 0.8),
      1,
      color[1],
    );
    grid.set(cx + layout.headW * 0.2, top, color[4]);
  } else if (values.headwear === "beret") {
    grid.ellipse(cx + 1, top + 1, layout.headW * 0.44, layout.headH * 0.11, color[2]);
    grid.ellipse(cx + 1, top, layout.headW * 0.3, layout.headH * 0.08, color[3]);
    grid.set(cx + 1, top - 2, color[2]);
  }
  if (values.outline) {
    const outline = outlineColorFor(style, palette, values.headwearColor);
    if (outline >= 0) grid.outline(outline);
  }
  return { grid, width, height, pivotX: cx, pivotY: height - 1 };
}