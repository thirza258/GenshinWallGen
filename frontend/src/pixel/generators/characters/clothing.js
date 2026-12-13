// Structured wardrobe rendering. Garments are built from a family (shirt,
// jacket, coat, armor, robe, knit, etc.), a collar and a sleeve construction,
// then shaded by material. Everything adapts to the anatomy layout.
import { Grid } from "../core/pixels.js";
import {
  applyOutline,
  applyOutlineOpen,
  characterRendering,
  fabricFold,
  materialPalette,
} from "../../character-engine/shading.js";
import {
  armDimensions,
  footDimensions,
  handDimensions,
  legDimensions,
  skirtDimensions,
  torsoDimensions,
} from "./body.js";
import { faceMetrics, headGridDimensions } from "./face.js";
import { torsoProfile } from "./proportions.js";

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

const TOP_FAMILY = {
  shirt: "shirt",
  blouse: "shirt",
  "sailor-uniform": "sailor",
  sweater: "knit",
  cardigan: "knit",
  hoodie: "knit",
  jacket: "jacket",
  blazer: "jacket",
  coat: "jacket",
  suit: "jacket",
  military: "jacket",
  gothic: "jacket",
  "sci-fi": "jacket",
  "adventurer-jacket": "jacket",
  streetwear: "jacket",
  royal: "jacket",
  medieval: "tunic",
  formal: "jacket",
  armor: "armor",
  tabard: "armor",
  robe: "robe",
  dress: "robe",
  "layered-dress": "robe",
  magical: "robe",
  overalls: "overalls",
  tunic: "tunic",
  yukata: "tunic",
  haori: "tunic",
  vest: "vest",
  corset: "vest",
  tracksuit: "tracksuit",
  "tank-top": "sleeveless",
  none: "none",
};

export function garmentFamily(kind) {
  return TOP_FAMILY[kind] || "shirt";
}

function patternPixel(pattern, x, y) {
  switch (pattern) {
    case "stripes":
      return y % 4 === 0 ? 1 : 0;
    case "plaid":
    case "checks":
      return x % 4 === 0 || y % 4 === 0 ? 1 : (x + y) % 8 === 0 ? 2 : 0;
    case "dots":
      return (x % 4 === 2 && y % 4 === 2) || (x % 4 === 1 && y % 4 === 2) ? 1 : 0;
    case "stars":
      return (x * 3 + y * 7) % 19 === 0 ? 1 : (x + y) % 13 === 0 ? 2 : 0;
    case "floral":
      return (x + 2) % 6 === 0 && (y + 1) % 6 === 0 ? 1 : (x + y) % 9 === 0 ? 2 : 0;
    default:
      return 0;
  }
}

function garmentColor(material, pattern, accent, x, y) {
  const value = patternPixel(pattern, x, y);
  if (value === 1) return accent[2];
  if (value === 2) return material.shadow;
  return null;
}

function paintGarmentRow(grid, x, y, half, center, material, pattern, accent, rendering, { contrast = 1, foldSeed = 0 } = {}) {
  const normalized = (x - center) / Math.max(1, half);
  const lit = rendering.lightFromLeft ? -normalized : normalized;
  let amount = 0.5 - lit * 0.24;
  if (rendering.detail > 1.2)
    amount -= fabricFold(x, y, grid.width, grid.height, foldSeed) > 0.8 ? 0.1 : 0;
  amount = clamp(amount * contrast, 0, 1);
  const narrow = half <= 3.5;
  const index = material.ramp[
    narrow
      ? normalized < -0.25
        ? Math.min(4, material.ramp.length - 1)
        : normalized > 0.35
          ? 1
          : Math.min(3, material.ramp.length - 1)
      : clamp(Math.round(amount * (material.ramp.length - 1)), 0, material.ramp.length - 1)
  ];
  const patterned = garmentColor(material, pattern, accent, x, y);
  grid.set(x, y, patterned ?? index);
  if (x === Math.round(center - half)) grid.set(x, y, material.shadow);
  else if (x === Math.round(center + half)) grid.set(x, y, material.ramp[Math.min(material.ramp.length - 1, 2)]);
}

function necklineGap(row, kind, collar, layout, family) {
  if (row > 2) return 0;
  const base = Math.max(1, Math.round(layout.neckW * 0.55));
  if (family === "armor" && row === 0) return Math.max(1, base - 1);
  if (collar === "high" || collar === "turtleneck" || collar === "none") return row === 0 ? Math.max(1, Math.round(base * 0.7)) : 0;
  if (collar === "v-neck" || collar === "lapel" || collar === "open")
    return row === 0 ? base : Math.max(0, Math.round(base * 0.7));
  if (collar === "sailor") return row < 2 ? base : 0;
  if (collar === "crew") return row === 0 ? base : 0;
  return row === 0 ? base : 0;
}

function drawCollar(grid, layout, dims, values, material, accent, palette) {
  const cx = dims.pivotX;
  const top = dims.pivotY;
  const family = garmentFamily(values.topStyle);
  const collar = values.collarStyle || (family === "jacket" ? "lapel" : "crew");
  const halfNeck = Math.max(1, Math.round(layout.neckW * 0.55));
  if (collar === "sailor") {
    // Wide back-and-front sailor flap.
    for (let x = cx - Math.round(layout.shoulderW * 0.36); x <= cx + Math.round(layout.shoulderW * 0.36); x++) {
      const edge = Math.round(Math.abs(x - cx) * 0.12);
      grid.set(x, top + 1 + edge, accent[1]);
      grid.set(x, top + 2 + edge, accent[2]);
    }
    grid.rect(cx - 1, top + 2, 2, 2, accent[3]);
  } else if (collar === "lapel") {
    for (const side of [-1, 1]) {
      for (let i = 0; i < Math.max(2, Math.round(layout.torsoH * 0.18)); i++) {
        const x = Math.round(cx + side * (halfNeck + i * 0.55));
        grid.set(x, top + 1 + i, accent[1]);
        grid.set(x + side, top + 1 + i, material.ramp[Math.min(4, i)]);
      }
    }
    // Inner shirt/chest opening.
    const inner = palette.ramp(values.collarInnerColor || "#f4efe4", 5);
    for (let row = 2; row < Math.max(3, Math.round(layout.torsoH * 0.3)); row++)
      for (let x = cx - 1; x <= cx + 1; x++) if (grid.get(x, top + row) >= 0) grid.set(x, top + row, inner[2]);
  } else if (collar === "sailor" || collar === "v-neck") {
    for (const side of [-1, 1]) {
      grid.line(cx + side * halfNeck, top, cx, top + Math.max(2, Math.round(layout.torsoH * 0.2)), accent[1]);
    }
  } else if (collar === "high" || collar === "turtleneck") {
    grid.rect(cx - halfNeck, top, halfNeck * 2, 2, material.ramp[Math.min(4, material.ramp.length - 1)]);
    grid.rect(cx - halfNeck, top + 1, halfNeck * 2, 1, material.shadow);
  } else if (collar !== "none") {
    grid.rect(cx - halfNeck, top, Math.max(1, halfNeck * 2), 1, accent[2]);
    grid.set(cx - halfNeck, top, accent[1]);
    grid.set(cx + halfNeck, top, accent[1]);
  }
}

function drawTorsoAccessories(grid, layout, dims, values, palette, material, accent) {
  const cx = dims.pivotX;
  const top = dims.pivotY;
  const accessories = [values.accessory, values.accessory2].filter(Boolean);
  const accessoryRamp = palette.ramp(values.accessoryColor, 6);
  const bodyAccessories = accessories.filter((entry) =>
    ["necklace", "belt", "bag", "satchel", "brooch", "shoulder-pad", "armband"].includes(entry),
  );
  for (const accessory of bodyAccessories) {
    if (accessory === "necklace") {
      grid.rect(cx - Math.round(layout.neckW * 0.55), top + 1, Math.round(layout.neckW * 1.1), 1, accessoryRamp[3]);
      grid.set(cx, top + 2, accessoryRamp[4]);
      if (accessoryRamp.length > 2) grid.set(cx, top + 3, accessoryRamp[2]);
    } else if (accessory === "brooch") {
      grid.set(cx + Math.round(layout.chestW * 0.1), top + 2, accessoryRamp[4]);
      grid.set(cx + Math.round(layout.chestW * 0.1) + 1, top + 2, accessoryRamp[2]);
    } else if (accessory === "belt") {
      grid.rect(cx - Math.round(layout.hipW * 0.52), top + Math.round(layout.torsoH) - 2, Math.round(layout.hipW * 1.04), 1, accessoryRamp[2]);
      grid.rect(cx - 1, top + Math.round(layout.torsoH) - 2, 2, 1, accessoryRamp[4]);
    } else if (accessory === "bag" || accessory === "satchel") {
      grid.line(cx - Math.round(layout.shoulderW * 0.3), top + 1, cx + Math.round(layout.hipW * 0.35), top + Math.round(layout.torsoH) - 3, accessoryRamp[2]);
      const bag = palette.ramp(accessory === "satchel" ? values.outerColor : values.accessoryColor, 6);
      grid.roundedRect(cx + Math.round(layout.hipW * 0.18), top + Math.round(layout.torsoH) - 5, Math.max(3, Math.round(layout.hipW * 0.34)), Math.max(3, Math.round(layout.hipW * 0.3)), 1, bag[2]);
      grid.rect(cx + Math.round(layout.hipW * 0.22), top + Math.round(layout.torsoH) - 4, 1, 1, bag[0]);
      grid.set(cx + Math.round(layout.hipW * 0.3), top + Math.round(layout.torsoH) - 4, bag[4]);
    }
  }
  // Belt parameter independent from the accessory slot.
  if (values.beltStyle && values.beltStyle !== "none") {
    const beltY = top + Math.round(layout.torsoH) - 2;
    const beltRamp = palette.ramp(values.outerColor || values.accessoryColor, 6);
    if (values.beltStyle === "sash") {
      grid.rect(cx - Math.round(layout.waistW * 0.62), beltY - 1, Math.round(layout.waistW * 1.24), 2, accent[2]);
      grid.set(cx + Math.round(layout.waistW * 0.3), beltY + 2, accent[1]);
    } else {
      grid.rect(cx - Math.round(layout.waistW * 0.55), beltY, Math.round(layout.waistW * 1.1), 1, beltRamp[2]);
      if (values.beltStyle === "double") grid.rect(cx - Math.round(layout.waistW * 0.55), beltY + 2, Math.round(layout.waistW * 1.1), 1, beltRamp[1]);
      if (values.beltStyle === "chain")
        for (let x = cx - Math.round(layout.waistW * 0.4); x < cx + Math.round(layout.waistW * 0.4); x += 2)
          grid.set(x, beltY + 1, accessoryRamp[4]);
      grid.rect(cx - 1, beltY, 2, 1, accessoryRamp[4]);
    }
  }
  if (values.chestArmor && values.chestArmor !== "none") {
    const metal = materialPalette(palette, values.weaponColor || "#c2c3c7", "metal");
    const rows = Math.max(2, Math.round(layout.torsoH * 0.45));
    const chestHalf = Math.max(1, Math.round(layout.chestW * 0.5));
    for (let row = 0; row < rows; row++) {
      const half = Math.max(1, Math.round(layout.chestW * (0.5 - row * 0.005)));
      for (let x = cx - half; x <= cx + half; x++) {
        if (grid.get(x, top + row + 1) >= 0)
          grid.set(x, top + row + 1, row % 3 === 0 ? metal.highlight : metal.ramp[3]);
      }
    }
    grid.line(cx, top + 2, cx, top + rows, metal.shadow);
    if (values.chestArmor === "scale")
      for (let row = 2; row < rows; row += 2)
        for (let x = cx - chestHalf; x <= cx + chestHalf; x += 3) grid.set(x, top + row + 1, metal.ramp[4]);
  }
}

export function drawTorsoGarment(grid, layout, dims, values, palette, style) {
  const kind = values.topStyle || "none";
  const family = garmentFamily(kind);
  const rendering = characterRendering(values, layout);
  const material = materialPalette(palette, values.topColor, values.topMaterial);
  const accent = palette.ramp(values.accentColor, 6);
  const profile = torsoProfile(layout, Math.round(layout.torsoH));
  const cx = dims.pivotX;
  const top = dims.pivotY;
  const fitted = values.fit === "oversized" ? 1.8 : values.fit === "loose" ? 1.2 : values.fit === "fitted" ? -0.4 : 0.4;
  const collar = values.collarStyle || (family === "jacket" ? "lapel" : "crew");
  if (family !== "none") {
    for (let row = 0; row < profile.length; row++) {
      const y = top + row;
      const half = profile[row] / 2 + fitted;
      const gap = necklineGap(row, kind, collar, layout, family);
      for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) {
        if (gap && Math.abs(x - cx) < gap && row < 2) continue;
        paintGarmentRow(grid, x, y, half, cx, material, values.topPattern, accent, rendering, {
          contrast: family === "armor" ? 1.15 : 1,
          foldSeed: row * 0.13,
        });
      }
      // Widened coat / jacket side seams.
      if (["jacket", "armor"].includes(family) && row > 2 && Math.abs(Math.round(cx - half) - cx) > 2) {
        grid.set(Math.round(cx - half), y, material.shadow);
        grid.set(Math.round(cx + half), y, material.ramp[2]);
      }
    }
  }

  if (family === "shirt" || family === "sailor") {
    grid.rect(cx, top + 2, 1, profile.length - 3, accent[1]);
    for (let row = 3; row < profile.length - 1; row += 3) grid.set(cx, top + row, accent[3]);
    drawCollar(grid, layout, dims, values, material, accent, palette);
    if (family === "sailor") {
      grid.rect(cx - Math.round(layout.neckW * 0.5), top + 2, Math.round(layout.neckW), 1, accent[2]);
      grid.triangle(cx - 2, top + 2, cx + 2, top + 2, cx, top + 6, accent[2]);
    }
  } else if (family === "knit") {
    for (let x = Math.round(cx - layout.chestW * 0.45); x <= Math.round(cx + layout.chestW * 0.45); x += 2) {
      for (let row = profile.length - 3; row < profile.length; row++) {
        if (grid.get(x, top + row) >= 0) grid.set(x, top + row, material.ramp[2]);
      }
    }
    drawCollar(grid, layout, dims, values, material, accent, palette);
    if (kind === "hoodie") {
      // Hood behind the neck is represented as a bulky shoulder ridge.
      grid.rect(cx - Math.round(layout.neckW), top + 1, Math.round(layout.neckW * 2), 2, material.ramp[2]);
      grid.line(cx - 2, top + 3, cx - 2, top + Math.round(profile.length * 0.45), accent[2]);
      grid.line(cx + 1, top + 3, cx + 1, top + Math.round(profile.length * 0.45), accent[2]);
      grid.rect(cx - Math.round(layout.hipW * 0.35), top + Math.round(profile.length * 0.68), Math.round(layout.hipW * 0.7), 2, material.ramp[1]);
    }
    if (kind === "cardigan") {
      const inner = palette.ramp(values.collarInnerColor || "#f4efe4", 5);
      for (let row = 2; row < profile.length; row++)
        for (let x = cx - 2; x <= cx + 2; x++) if (grid.get(x, top + row) >= 0) grid.set(x, top + row, inner[2]);
      for (let row = 3; row < profile.length; row += 3) grid.set(cx + 1, top + row, accent[3]);
    }
  } else if (family === "jacket") {
    const inner = palette.ramp(values.collarInnerColor || "#f4efe4", 5);
    const opening = kind === "gothic" ? 3 : 2;
    for (let row = 2; row < profile.length; row++)
      for (let x = cx - opening; x <= cx + opening; x++)
        if (grid.get(x, top + row) >= 0) grid.set(x, top + row, inner[2]);
    drawCollar(grid, layout, dims, values, material, accent, palette);
    for (let row = 4; row < profile.length - 1; row += 4) grid.set(cx + opening + 1, top + row, accent[3]);
    // Pockets and seams.
    const pocketY = top + Math.round(profile.length * 0.7);
    grid.rect(cx - Math.round(layout.hipW * 0.42), pocketY, Math.max(2, Math.round(layout.hipW * 0.16)), 1, material.shadow);
    grid.rect(cx + Math.round(layout.hipW * 0.26), pocketY, Math.max(2, Math.round(layout.hipW * 0.16)), 1, material.shadow);
    if (kind === "sci-fi") {
      const glow = palette.ramp(values.accentColor, 6);
      grid.line(cx - Math.round(layout.chestW * 0.3), top + 2, cx - Math.round(layout.chestW * 0.3), top + Math.round(profile.length * 0.5), glow[4]);
      grid.line(cx + Math.round(layout.chestW * 0.3), top + 2, cx + Math.round(layout.chestW * 0.3), top + Math.round(profile.length * 0.5), glow[4]);
    }
    if (kind === "gothic") {
      for (let row = 3; row < profile.length - 1; row += 2)
        for (let x = cx - Math.round(layout.waistW * 0.22); x <= cx + Math.round(layout.waistW * 0.22); x += 3)
          grid.set(x, top + row, accent[2]);
    }
  } else if (family === "armor") {
    const metal = materialPalette(palette, values.topColor, "metal");
    const light = metal.ramp[Math.min(5, metal.ramp.length - 1)];
    const baseTone = metal.ramp[3];
    const dark = metal.ramp[1];
    for (let row = 1; row < profile.length; row++) {
      const half = profile[row] / 2 + fitted;
      const vertical = row / Math.max(1, profile.length - 1);
      for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) {
        if (grid.get(x, top + row) < 0) continue;
        const normalized = (x - cx) / Math.max(1, half);
        let index = baseTone;
        if (normalized < -0.38) index = light;
        else if (normalized > 0.48) index = dark;
        if (vertical < 0.16) index = Math.max(0, light);
        if (vertical > 0.82) index = dark;
        grid.set(x, top + row, index);
      }
      // Broad plate seams, not ribbed stripes.
      if (row === Math.round(profile.length * 0.34) || row === Math.round(profile.length * 0.66)) {
        const seamHalf = Math.round(half * 0.72);
        grid.rect(cx - seamHalf, top + row, seamHalf * 2, 1, metal.shadow);
      }
    }
    const chestHalf = Math.max(2, Math.round(layout.chestW * 0.28));
    grid.rect(cx - chestHalf, top + 2, chestHalf * 2, 2, accent[2]);
    grid.rect(cx - 1, top + 3, 2, 1, accent[4]);
    // A raised central ridge and rivets.
    grid.line(cx, top + 4, cx, top + Math.round(profile.length * 0.8), metal.ramp[4]);
    for (let row = Math.round(profile.length * 0.22); row < profile.length * 0.8; row += 3) {
      grid.set(cx - Math.round(layout.chestW * 0.24), top + Math.round(row), light);
      grid.set(cx + Math.round(layout.chestW * 0.24), top + Math.round(row), light);
    }
  } else if (family === "robe") {
    drawCollar(grid, layout, dims, values, material, accent, palette);
    // Sash and vertical fabric folds.
    const sashY = top + Math.round(profile.length * 0.55);
    grid.rect(cx - Math.round(layout.waistW * 0.55), sashY, Math.round(layout.waistW * 1.1), 2, accent[2]);
    grid.set(cx - Math.round(layout.waistW * 0.55), sashY, accent[3]);
    for (let row = 3; row < profile.length; row += 3) {
      const x = cx + Math.round(Math.sin(row * 1.3) * layout.chestW * 0.22);
      if (grid.get(x, top + row) >= 0) grid.set(x, top + row, material.shadow);
    }
    if (kind === "magical" || kind === "layered-dress") {
      for (let row = 2; row < profile.length; row += 4) {
        grid.set(cx - Math.round(layout.chestW * 0.3), top + row, accent[3]);
        grid.set(cx + Math.round(layout.chestW * 0.24), top + row + 2, accent[3]);
      }
    }
  } else if (family === "overalls") {
    const bib = palette.ramp(values.topColor, 6);
    const shirt = palette.ramp(values.collarInnerColor || "#f4efe4", 5);
    for (let row = 2; row < profile.length; row++)
      for (let x = Math.round(cx - layout.chestW * 0.25); x <= Math.round(cx + layout.chestW * 0.25); x++)
        if (grid.get(x, top + row) >= 0) grid.set(x, top + row, bib[3]);
    for (let row = 2; row < Math.round(profile.length * 0.5); row++) {
      grid.set(Math.round(cx - layout.chestW * 0.28), top + row, shirt[2]);
      grid.set(Math.round(cx + layout.chestW * 0.28), top + row, shirt[2]);
    }
    grid.set(cx - 1, top + 3, accent[4]);
    grid.set(cx + 1, top + 3, accent[4]);
  } else if (family === "tunic") {
    if (kind === "yukata" || kind === "haori") {
      grid.line(cx - Math.round(layout.neckW * 0.7), top, cx + Math.round(layout.chestW * 0.2), top + Math.round(profile.length * 0.45), accent[1]);
      grid.line(cx + Math.round(layout.neckW * 0.7), top, cx - Math.round(layout.chestW * 0.1), top + Math.round(profile.length * 0.38), accent[2]);
      grid.rect(cx - Math.round(layout.waistW * 0.55), top + Math.round(profile.length * 0.6), Math.round(layout.waistW * 1.1), 2, accent[2]);
    } else {
      grid.rect(cx, top + 2, 1, profile.length - 3, accent[1]);
      drawCollar(grid, layout, dims, values, material, accent, palette);
    }
  } else if (family === "vest") {
    const inner = palette.ramp(values.collarInnerColor || "#f4efe4", 5);
    for (let row = 0; row < profile.length; row++) {
      const innerHalf = Math.max(1, Math.round(layout.neckW * 0.6 + row * 0.12));
      for (let x = cx - innerHalf; x <= cx + innerHalf; x++)
        if (grid.get(x, top + row) >= 0) grid.set(x, top + row, inner[2]);
    }
    if (kind === "corset") {
      for (let row = 2; row < profile.length - 1; row++)
        for (let x = cx - Math.round(layout.waistW * 0.24); x <= cx + Math.round(layout.waistW * 0.24); x += 2)
          grid.set(x, top + row, row % 2 ? accent[2] : material.ramp[1]);
    }
  } else if (family === "tracksuit") {
    grid.rect(cx, top + 2, 1, profile.length - 3, accent[2]);
    for (let row = 3; row < profile.length; row += 4) grid.set(cx, top + row, accent[4]);
    grid.rect(cx - Math.round(layout.chestW * 0.3), top + 2, 1, profile.length - 4, accent[2]);
    grid.rect(cx + Math.round(layout.chestW * 0.3), top + 2, 1, profile.length - 4, accent[2]);
  } else if (family === "sleeveless") {
    drawCollar(grid, layout, dims, values, material, accent, palette);
    grid.rect(cx - Math.round(layout.neckW * 0.25), top, Math.round(layout.neckW * 0.5), 1, material.shadow);
  } else {
    drawCollar(grid, layout, dims, values, material, accent, palette);
  }

  // Outerwear side panels, scarves and body accessories.
  if (values.outerwear && !["none", "cape", "cloak", "shawl", "mantle"].includes(values.outerwear)) {
    const outer = materialPalette(palette, values.outerColor, values.topMaterial);
    const outerWidth = values.outerwear === "coat" ? 3 : 2;
    for (let row = 1; row < profile.length; row++) {
      const half = profile[row] / 2 + fitted;
      for (let offset = 0; offset < outerWidth; offset++) {
        for (const x of [Math.round(cx - half) + offset, Math.round(cx + half) - offset]) {
          if (grid.get(x, top + row) >= 0) grid.set(x, top + row, outer.ramp[offset === 0 ? 2 : 3]);
        }
      }
    }
    if (values.outerwear === "haori") {
      grid.line(cx - Math.round(layout.hipW * 0.25), top + 1, cx - Math.round(layout.hipW * 0.25), top + Math.round(profile.length), outer.ramp[2]);
    }
  }
  if (values.scarf && values.scarf !== "none") {
    const scarf = palette.ramp(values.scarfColor || values.accessoryColor, 6);
    const scarfY = top;
    const scarfW = Math.max(2, Math.round(layout.neckW * 0.9));
    grid.rect(cx - scarfW, scarfY, scarfW * 2, 1, scarf[2]);
    grid.rect(cx - scarfW + 1, scarfY + 1, scarfW * 2 - 2, 1, scarf[3]);
    if (values.scarf === "long-scarf") {
      const tailX = cx + Math.round(layout.chestW * 0.2);
      for (let row = 2; row < Math.round(profile.length * 0.7); row++) grid.set(tailX, top + row, row % 3 === 0 ? scarf[1] : scarf[2]);
    } else if (values.scarf === "shawl") {
      for (let row = 0; row < 2; row++)
        for (let x = cx - Math.round(layout.shoulderW * 0.45); x <= cx + Math.round(layout.shoulderW * 0.45); x++)
          if (grid.get(x, top + row) >= 0) grid.set(x, top + row, scarf[2]);
    } else {
      grid.triangle(cx - 1, scarfY + 1, cx + 2, scarfY + 1, cx, scarfY + 4, scarf[2]);
    }
  }
  drawTorsoAccessories(grid, layout, dims, values, palette, material, accent);
  applyOutline(grid, values, palette, style, values.topColor);
  return grid;
}

export function drawArmClothing(grid, layout, dims, values, palette, style) {
  const family = garmentFamily(values.topStyle);
  const cx = dims.pivotX;
  let painted = false;
  let openBottom = false;
  if (family === "none" || family === "sleeveless") {
    // Shoulder pads / armbands can still exist over bare arms.
  } else {
    const rendering = characterRendering(values, layout);
    const material = materialPalette(palette, values.topColor, values.topMaterial);
    const accent = palette.ramp(values.accentColor, 6);
    const metalArmor = materialPalette(palette, values.topColor, "metal");
    const sleeve = values.sleeveStyle || "auto";
    const shortDefault = ["shirt", "sailor", "tunic", "vest"].includes(family);
    const coverage =
      sleeve === "sleeveless"
        ? 0
        : sleeve === "short"
          ? 0.42
          : sleeve === "long"
            ? 0.92
            : sleeve === "puff"
              ? 0.46
              : sleeve === "bell"
                ? 0.9
                : sleeve === "rolled"
                  ? 0.72
                  : shortDefault
                    ? 0.48
                    : 0.92;
    const rows = Math.max(1, Math.round(dims.length * coverage));
    painted = rows > 0 && coverage > 0;
    openBottom = coverage >= 0.9;
    const fitted = values.fit === "oversized" ? 1 : 0;
    for (let row = 0; row < rows; row++) {
      const t = row / Math.max(1, rows - 1);
      let half = dims.thickness / 2 + fitted;
      if (sleeve === "puff" && t < 0.45) half += 0.9;
      if (sleeve === "bell") half += t * 1.1;
      if (family === "armor") half += 0.4;
      if (row === 0) half *= 0.84;
      else if (row === 1) half *= 1.04;
      const y = dims.pivotY + row;
      for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) {
        if (grid.get(x, y) < 0) continue;
        if (family === "armor") {
          const normalized = (x - cx) / Math.max(1, half);
          grid.set(x, y, normalized < -0.3 ? metalArmor.ramp[4] : normalized > 0.45 ? metalArmor.ramp[1] : metalArmor.ramp[3]);
        } else {
          paintGarmentRow(grid, x, y, half, cx, material, values.topPattern, accent, rendering, {
            contrast: 1,
            foldSeed: row * 0.2,
          });
        }
        if (family === "tracksuit" && Math.abs(x - cx) > half - 1) grid.set(x, y, accent[2]);
      }
      if (row === rows - 1 && sleeve !== "rolled") {
        grid.rect(Math.round(cx - half), y, Math.round(half * 2) + 1, 1, accent[1]);
        if (values.cuffStyle === "button") grid.set(Math.round(cx + half - 1), y - 1, accent[4]);
      }
      if (sleeve === "rolled" && row === rows - 1) {
        grid.rect(Math.round(cx - half), y - 1, Math.round(half * 2) + 1, 2, material.ramp[2]);
        grid.rect(Math.round(cx - half), y - 1, Math.round(half * 2) + 1, 1, material.highlight);
      }
    }
    // Armor pauldron and bracer.
    if (family === "armor" || (values.shoulderArmor && values.shoulderArmor !== "none")) {
      const metal = values.weaponColor ? materialPalette(palette, values.weaponColor, "metal") : metalArmor;
      if (dims.segment === "upper") {
        const radius = Math.max(2, Math.round(layout.shoulderW * 0.2));
        grid.ellipse(cx, dims.pivotY, radius, Math.max(1, Math.round(dims.thickness * 0.55)), metal.ramp[3]);
        grid.ellipse(cx, dims.pivotY - 1, radius - 1, Math.max(1, Math.round(dims.thickness * 0.35)), metal.ramp[4]);
        if (values.shoulderArmor === "spiked" || values.shoulderArmor === "heavy")
          grid.triangle(cx - 1, dims.pivotY - 2, cx + 2, dims.pivotY - 2, cx, dims.pivotY - 5, metal.highlight);
      }
      if (dims.segment === "fore" && values.topStyle === "armor") {
        const rowsBrace = Math.max(1, Math.round(dims.length * 0.45));
        for (let row = 0; row < rowsBrace; row++) {
          const half = dims.thickness / 2 + 0.3;
          for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++)
            if (grid.get(x, dims.pivotY + row) >= 0) grid.set(x, dims.pivotY + row, row % 2 ? metal.ramp[2] : metal.ramp[3]);
        }
      }
    }
  }
  // Armband / shoulder pad accessories.
  for (const accessory of [values.accessory, values.accessory2]) {
    if (!accessory) continue;
    const accessoryRamp = palette.ramp(values.accessoryColor, 5);
    if (accessory === "armband" && dims.segment === "upper") {
      grid.rect(1, dims.pivotY + Math.round(dims.length * 0.55), Math.max(1, dims.width - 2), 1, accessoryRamp[3]);
      grid.set(Math.round(dims.width / 2), dims.pivotY + Math.round(dims.length * 0.55) - 1, accessoryRamp[4]);
    } else if (accessory === "shoulder-pad" && dims.segment === "upper") {
      const padding = palette.ramp(values.outerColor, 5);
      grid.ellipse(cx, dims.pivotY + 1, Math.max(2, dims.thickness * 0.7), Math.max(1, dims.thickness * 0.4), padding[3]);
      grid.ellipse(cx, dims.pivotY, Math.max(1, dims.thickness * 0.5), Math.max(1, dims.thickness * 0.25), padding[4]);
    }
  }
  if (painted) applyOutlineOpen(grid, values, palette, style, values.topColor, { top: true, bottom: openBottom });
  return grid;
}

export function drawHandClothing(grid, layout, dims, values, palette, style) {
  const kind = values.gloves || "none";
  if (kind === "none") return grid;
  const base = palette.ramp(values.gloveColor, 6);
  const cx = dims.pivotX;
  const rows = Math.max(1, dims.height - 1);
  const fingerless = kind === "fingerless";
  for (let row = 1; row <= rows; row++) {
    if (fingerless && row > rows - 2) continue;
    const t = row / Math.max(1, rows);
    const half = Math.max(0.5, (dims.width - 2) / 2 - t * 0.3);
    for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) {
      if (grid.get(x, row) < 0) continue;
      let index = base[3];
      if (x < cx - half * 0.2) index = base[4];
      else if (x > cx + half * 0.35) index = base[2];
      if (kind === "metal" || kind === "gauntlets") index = row % 2 ? base[4] : base[2];
      grid.set(x, row, index);
    }
  }
  const cuff = palette.ramp(values.accentColor, 5);
  grid.rect(Math.round(cx - (dims.width - 2) / 2), 1, Math.max(1, dims.width - 2), 1, cuff[2]);
  if (kind === "gauntlets" || kind === "metal") {
    grid.set(Math.round(cx - 1), 2, cuff[4]);
    grid.set(Math.round(cx + 1), 3, cuff[3]);
  }
  applyOutlineOpen(grid, values, palette, style, values.gloveColor, { top: true });
  return grid;
}

export function drawLegClothing(grid, layout, dims, values, palette, style) {
  const kind = values.bottomStyle || "none";
  const family = ["greaves"].includes(kind) ? "armor" : kind;
  if (kind !== "none" && kind !== "skirt" && kind !== "pleated-skirt" && kind !== "layered-skirt") {
    const material = materialPalette(palette, family === "armor" ? values.weaponColor || values.bottomColor : values.bottomColor, family === "armor" ? "metal" : values.topMaterial);
    const accent = palette.ramp(values.accentColor, 6);
    const rendering = characterRendering(values, layout);
    const coverage = kind === "shorts" ? 0.54 : kind === "leggings" ? 0.98 : kind === "greaves" ? 0.7 : 0.98;
    const rows = Math.max(1, Math.round(dims.length * coverage));
    const fitted = kind === "harem-pants" ? 1.1 : values.fit === "loose" ? 0.8 : 0;
    const half = dims.thickness / 2 + fitted;
    const cx = dims.pivotX;
    for (let row = 0; row < rows; row++) {
      const y = dims.pivotY + row;
      const t = row / Math.max(1, rows - 1);
      for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) {
        if (grid.get(x, y) < 0) continue;
        if (family === "armor") {
          const normalized = (x - cx) / Math.max(1, half);
          grid.set(x, y, normalized < -0.35 ? material.ramp[4] : normalized > 0.45 ? material.ramp[1] : material.ramp[3]);
        } else {
          paintGarmentRow(grid, x, y, half, cx, material, values.bottomPattern, accent, rendering, {
            contrast: 1,
            foldSeed: row * 0.16,
          });
        }
        if (x === Math.round(cx) && family !== "armor") grid.set(x, y, material.ramp[1]);
        if (kind === "leggings" && t > 0.8 && x > cx + half * 0.3) grid.set(x, y, material.ramp[1]);
      }
      if (row === rows - 1 && family !== "armor") grid.rect(Math.round(cx - half), y, Math.round(half * 2) + 1, 1, material.shadow);
    }
    if (family === "armor") {
      const metal = materialPalette(palette, values.weaponColor || values.bottomColor, "metal");
      for (let row = 0; row < rows; row += 3)
        grid.rect(Math.round(cx - half), dims.pivotY + row, Math.round(half * 2) + 1, 1, metal.ramp[2]);
      grid.rect(cx - 1, dims.pivotY + 1, 2, Math.max(1, rows - 2), metal.highlight);
    }
    if (values.legArmor && values.legArmor !== "none" && dims.segment === "shin") {
      const metal = materialPalette(palette, values.weaponColor || "#aebccc", "metal");
      for (let row = 0; row < Math.round(rows * 0.6); row++) {
        for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++)
          if (grid.get(x, dims.pivotY + row) >= 0) grid.set(x, dims.pivotY + row, row % 2 ? metal.ramp[3] : metal.ramp[4]);
      }
    }
    applyOutlineOpen(grid, values, palette, style, values.bottomColor, { top: true, bottom: true });
  }
  // Socks.
  if (values.socks && values.socks !== "none") {
    const sock = palette.ramp(values.sockColor, 5);
    const isThigh = values.socks === "thigh-high";
    const coverage = isThigh ? 0.8 : values.socks === "long" ? 0.78 : 0.4;
    if (dims.segment === "shin" || (isThigh && dims.segment === "thigh")) {
      const rows = Math.max(1, Math.round(dims.length * coverage));
      for (let row = 0; row < rows; row++) {
        const y = dims.pivotY + Math.round(dims.length) - 1 - row;
        const halfSock = Math.max(1, dims.thickness / 2);
        for (let x = Math.round(dims.pivotX - halfSock); x <= Math.round(dims.pivotX + halfSock); x++) {
          if (grid.get(x, y) < 0) continue;
          let index = row % 2 ? sock[2] : sock[3];
          if (values.socks === "striped" && Math.floor(row / 2) % 2 === 0) index = palette.ramp(values.accentColor, 5)[2];
          grid.set(x, y, index);
        }
      }
    }
  }
  // Tall boot shafts on the shin.
  if (dims.segment === "shin" && ["boots", "heels", "greaves"].includes(values.footwear)) {
    const shoe = palette.ramp(values.shoeColor, 6);
    const rows = Math.max(1, Math.round(dims.length * (values.footwear === "greaves" ? 0.65 : 0.3)));
    for (let row = 0; row < rows; row++) {
      const y = dims.pivotY + Math.round(dims.length) - 1 - row;
      const half = Math.max(1, dims.thickness / 2 + 0.3);
      for (let x = Math.round(dims.pivotX - half); x <= Math.round(dims.pivotX + half); x++) {
        if (grid.get(x, y) < 0) continue;
        grid.set(x, y, values.footwear === "greaves" ? shoe[row % 2 ? 4 : 2] : shoe[row % 4 === 0 ? 4 : 3]);
      }
    }
  }
  applyOutlineOpen(grid, values, palette, style, values.bottomColor, { top: true, bottom: true });
  return grid;
}

export function drawFootClothing(grid, layout, dims, values, palette, style) {
  const kind = values.footwear || "none";
  if (kind === "none") return grid;
  const base = palette.ramp(values.shoeColor, 6);
  const accent = palette.ramp(values.accentColor, 5);
  const cx = dims.pivotX;
  const length = Math.max(2, Math.round(dims.footLen));
  const height = Math.max(2, Math.round(dims.footH));
  const facing = values.view === "side" && values.facing === "left" ? -1 : 1;
  if (kind === "boots" || kind === "greaves") {
    for (let row = 0; row < height + 1; row++) {
      const half = Math.max(1, length * (0.3 + row * 0.03));
      const offset = facing * row * 0.3;
      for (let x = Math.round(cx - half + offset); x <= Math.round(cx + half + offset); x++) {
        if (!grid.inside(x, dims.pivotY + row)) continue;
        grid.set(x, dims.pivotY + row, row === height ? base[1] : base[row % 4 === 0 ? 4 : 3]);
      }
    }
    grid.rect(Math.round(cx - length * 0.45 + facing * 2), dims.pivotY + height + 1, Math.round(length * 1.05), 1, base[0]);
    grid.rect(Math.round(cx - length * 0.28), dims.pivotY, Math.round(length * 0.56), 1, base[5]);
    grid.set(Math.round(cx + length * 0.18), dims.pivotY + 1, accent[3]);
  } else if (kind === "heels") {
    const bodyRows = Math.max(1, height - 1);
    for (let row = 0; row < bodyRows; row++) {
      const half = Math.max(1, length * (0.32 + row * 0.04));
      for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++)
        grid.set(x, dims.pivotY + row, row % 2 ? base[4] : base[3]);
    }
    grid.rect(cx - 1, dims.pivotY + bodyRows, 2, Math.max(1, height - bodyRows), base[1]);
    grid.rect(Math.round(cx - length * 0.35), dims.pivotY + height, Math.round(length * 0.7), 1, base[0]);
  } else if (kind === "shoes") {
    grid.ellipse(cx + length * 0.1, dims.pivotY + height * 0.6, length * 0.52, height * 0.5, base[3]);
    grid.ellipse(cx + length * 0.06, dims.pivotY + height * 0.45, length * 0.4, height * 0.3, base[4]);
    grid.rect(Math.round(cx - length * 0.38), dims.pivotY + height, Math.round(length * 1.0), 1, base[0]);
    grid.set(Math.round(cx + length * 0.18), dims.pivotY + 1, accent[3]);
  } else {
    // Sandals leave the foot visible with straps.
    grid.rect(Math.round(cx - length * 0.32), dims.pivotY + height * 0.6, Math.round(length * 0.78), 1, base[2]);
    grid.rect(Math.round(cx - length * 0.22), dims.pivotY + height * 0.85, Math.round(length * 0.6), 1, base[1]);
    grid.line(Math.round(cx + length * 0.05), dims.pivotY + height * 0.2, Math.round(cx + length * 0.2), dims.pivotY + height * 0.8, accent[2]);
    grid.set(Math.round(cx - length * 0.1), dims.pivotY + height * 0.2, accent[4]);
  }
  applyOutlineOpen(grid, values, palette, style, values.shoeColor, { top: true });
  return grid;
}

export function drawSkirt(layout, values, palette, style) {
  const kind = values.topStyle;
  const family = garmentFamily(kind);
  const useSkirt =
    ["robe"].includes(family) ||
    ["skirt", "pleated-skirt", "layered-skirt"].includes(values.bottomStyle) ||
    ["coat", "haori"].includes(values.outerwear) ||
    ["coat", "haori"].includes(kind);
  if (!useSkirt) return null;
  const dims = skirtDimensions(layout, values);
  const grid = new Grid(dims.width, dims.height, -1);
  const color =
    ["skirt", "pleated-skirt", "layered-skirt"].includes(values.bottomStyle)
      ? values.bottomColor
      : ["coat", "haori"].includes(values.outerwear)
        ? values.outerColor
        : values.topColor;
  const material = materialPalette(palette, color, values.topMaterial);
  const accent = palette.ramp(values.accentColor, 6);
  const rendering = characterRendering(values, layout);
  const cx = dims.pivotX;
  const top = dims.pivotY;
  const length = dims.length;
  const pleated = values.bottomStyle === "pleated-skirt" || ["dress", "layered-dress"].includes(kind);
  const long = ["dress", "layered-dress", "robe", "magical"].includes(kind);
  for (let row = 0; row < length; row++) {
    const t = row / Math.max(1, length - 1);
    let half = layout.hipW * (long ? 0.54 + t * 0.34 : 0.55 + t * 0.17);
    if (values.outerwear === "cloak" || kind === "coat") half *= 1.12;
    const y = top + row;
    for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) {
      const normalized = (x - cx) / Math.max(1, half);
      const lit = rendering.lightFromLeft ? -normalized : normalized;
      let amount = 0.5 - lit * 0.24;
      if (pleated && (x - Math.round(cx)) % 3 === 0) amount -= 0.12;
      let index = material.ramp[clamp(Math.round(amount * (material.ramp.length - 1)), 0, material.ramp.length - 1)];
      if (values.bottomPattern !== "none") {
        const pattern = patternPixel(values.bottomPattern, x, y);
        if (pattern === 1) index = accent[2];
        else if (pattern === 2) index = material.shadow;
      }
      grid.set(x, y, index);
    }
    // Waistband and hem trim.
    if (row === 0) grid.rect(Math.round(cx - half), y, Math.round(half * 2) + 1, 1, material.shadow);
    if (row === length - 1) {
      grid.rect(Math.round(cx - half), y, Math.round(half * 2) + 1, 1, accent[2]);
      if (pleated)
        for (let x = Math.round(cx - half); x <= Math.round(cx + half); x += 3) grid.set(x, y - 1, material.highlight);
    }
    if (row % 4 === 1 && row < length - 2) {
      const foldX = Math.round(cx + Math.sin(row * 1.7) * half * 0.4);
      if (grid.get(foldX, y) >= 0) grid.set(foldX, y, material.shadow);
    }
  }
  if (values.bottomStyle === "layered-skirt" || kind === "layered-dress") {
    const layerLength = Math.max(2, Math.round(length * 0.58));
    grid.rect(Math.round(cx - layout.hipW * 0.66), top + layerLength, Math.round(layout.hipW * 1.32), 1, accent[2]);
    grid.rect(Math.round(cx - layout.hipW * 0.62), top + layerLength + 1, Math.round(layout.hipW * 1.24), 1, material.ramp[2]);
  }
  applyOutline(grid, values, palette, style, color);
  return { grid, dims };
}

const HEAD_ACCESSORIES = new Set(["glasses", "headphones", "earrings"]);

export function drawAccessory(layout, values, palette, style) {
  const selected = [values.accessory, values.accessory2].filter((entry) => HEAD_ACCESSORIES.has(entry));
  if (!selected.length) return null;
  const head = headGridDimensions(layout);
  const metrics = faceMetrics(layout, values);
  const grid = new Grid(head.width, head.height, -1);
  const cx = head.width / 2;
  const color = palette.ramp(values.accessoryColor, 6);
  const dark = palette.nearest("#3b3038");
  const eyeY = metrics.eyeY;
  const spacing = metrics.eyeSpacingInner;
  for (const accessory of selected) {
    if (accessory === "glasses") {
      const w = Math.max(2, metrics.eyeW + 2);
      for (const side of [-1, 1]) {
        const x = Math.round(cx + side * spacing);
        grid.outlineRect(Math.round(x - w / 2), eyeY - 1, w, Math.max(2, metrics.eyeH + 1), dark);
        grid.rect(Math.round(x - w / 2) + 1, eyeY, w - 2, Math.max(1, metrics.eyeH - 1), palette.nearest("#a9d8e8"));
        grid.set(Math.round(x - w / 2) + 1, eyeY, palette.nearest("#f7fbff"));
      }
      grid.rect(cx - Math.max(1, spacing - w / 2), eyeY, Math.max(1, (spacing - w / 2) * 2), 1, dark);
    } else if (accessory === "headphones") {
      for (let x = Math.round(cx - layout.headW * 0.46); x <= Math.round(cx + layout.headW * 0.46); x++)
        grid.set(x, 2, color[2]);
      for (const side of [-1, 1]) {
        const x = Math.round(cx + side * layout.headW * 0.52);
        grid.roundedRect(x - 1, eyeY - 1, 3, Math.max(3, metrics.eyeH + 2), 1, color[2]);
        grid.rect(x, eyeY, 1, Math.max(1, metrics.eyeH), color[4]);
      }
    } else if (accessory === "earrings") {
      for (const side of [-1, 1]) {
        const x = Math.round(cx + side * (layout.headW * 0.56));
        const y = topOfEar(metrics);
        grid.set(x, y, color[4]);
        grid.set(x, y + 1, color[2]);
        grid.set(x + side * 0.2, y + 2, color[3]);
      }
    }
  }
  applyOutline(grid, values, palette, style, values.accessoryColor);
  return {
    grid,
    width: head.width,
    height: head.height,
    pivotX: cx,
    pivotY: head.height - 1,
    anchor: "head",
  };
}

function topOfEar(metrics) {
  return metrics.top + Math.round(metrics.rows * 0.56) + 1;
}

export function drawWeapon(layout, values, palette, style) {
  if (!values.weapon || values.weapon === "none") return null;
  const unit = Math.max(0.5, layout.targetH / 96);
  const width = Math.max(5, Math.round((values.weapon === "spear" ? 10 : 12) * unit));
  const height = Math.max(9, Math.round((values.weapon === "spear" ? 46 : 28) * unit));
  const grid = new Grid(width, height, -1);
  const metal = materialPalette(palette, values.weaponColor, "metal");
  const gold = palette.ramp(values.accentColor, 6);
  const wood = palette.ramp("#714735", 6);
  const cx = width / 2;
  if (values.weapon === "sword" || values.weapon === "dagger") {
    const bladeLength = Math.round(height * (values.weapon === "dagger" ? 0.52 : 0.72));
    const bladeWidth = Math.max(2, Math.round(width * 0.22));
    grid.triangle(cx - 1, 1, cx + 1, 1, cx, 3, metal.highlight);
    for (let y = 2; y < bladeLength; y++) {
      grid.rect(cx - bladeWidth / 2, y, bladeWidth, 1, metal.ramp[3]);
      grid.set(cx - bladeWidth / 2, y, metal.highlight);
      grid.set(cx + bladeWidth / 2 - 1, y, metal.ramp[1]);
    }
    grid.rect(cx - Math.round(width * 0.34), bladeLength, Math.round(width * 0.68), Math.max(1, Math.round(2 * unit)), gold[2]);
    grid.rect(cx - 1, bladeLength + 1, 2, Math.max(2, Math.round(height * 0.14)), palette.nearest("#4b332a"));
    grid.ellipse(cx, height - 3, Math.max(1, 2 * unit), Math.max(1, 2 * unit), gold[1]);
  } else if (values.weapon === "staff" || values.weapon === "wand") {
    const length = values.weapon === "wand" ? height * 0.62 : height;
    grid.rect(cx - 1, height - length, 2, length, wood[2]);
    grid.set(cx - 2, height - length + 2, wood[3]);
    grid.ellipse(cx, height - length, width * 0.24, Math.max(1, width * 0.2), values.weapon === "wand" ? gold[2] : palette.nearest("#4b3a63"));
    grid.triangle(cx - 2, height - length - 1, cx + 2, height - length - 1, cx, Math.max(0, height - length - 6), gold[3]);
    grid.set(cx, Math.max(0, height - length - 6), gold[4]);
  } else if (values.weapon === "spear") {
    grid.rect(cx - 1, 4, 2, height - 6, wood[2]);
    grid.triangle(cx - 3, 5, cx + 3, 5, cx, 0, metal.highlight);
    grid.rect(cx - 1, 4, 2, 4, metal.ramp[2]);
    grid.rect(cx - 2, height * 0.82, 4, 1, gold[2]);
  } else if (values.weapon === "axe") {
    grid.rect(cx - 1, 3, 2, height - 5, wood[2]);
    grid.polygon(
      [
        [cx + 1, 5],
        [cx + Math.round(width * 0.38), 2],
        [cx + Math.round(width * 0.42), Math.round(height * 0.32)],
        [cx + 1, Math.round(height * 0.26)],
      ],
      metal.ramp[3],
    );
    grid.line(cx + 3, 5, cx + Math.round(width * 0.34), 3, metal.highlight);
    grid.rect(cx - 2, height - 3, 4, 1, gold[2]);
  } else if (values.weapon === "shield") {
    const points = [
      [width * 0.16, 1],
      [width * 0.84, 1],
      [width * 0.8, height * 0.58],
      [cx, height - 2],
      [width * 0.2, height * 0.58],
    ];
    grid.polygon(points, metal.ramp[1]);
    const inset = points.map(([x, y]) => [cx + (x - cx) * 0.84, 1 + (y - 1) * 0.88]);
    grid.polygon(inset, metal.ramp[3]);
    grid.ellipse(cx, height * 0.38, width * 0.18, height * 0.13, metal.highlight);
    grid.ellipse(cx, height * 0.38, width * 0.1, height * 0.07, gold[2]);
    grid.rect(cx - 1, height * 0.48, 2, height * 0.3, gold[1]);
  } else if (values.weapon === "bow") {
    for (let y = 2; y < height - 2; y++) {
      const t = y / height;
      const x = cx + Math.sin(t * Math.PI) * -width * 0.32;
      grid.rect(x, y, 1, 1, wood[2]);
      grid.set(x - 1, y, wood[1]);
    }
    grid.line(cx - Math.round(width * 0.32), 3, cx - Math.round(width * 0.32), height - 3, palette.nearest("#d6dae0"));
    grid.rect(cx - 1, height * 0.42, 2, height * 0.16, palette.nearest(values.accentColor));
  } else if (values.weapon === "tome") {
    const half = Math.round(width * 0.32);
    grid.roundedRect(cx - half, height * 0.3, half, height * 0.5, 1, palette.nearest("#4a2f4f"));
    grid.rect(cx - half + 1, height * 0.34, half - 2, height * 0.4, palette.nearest("#f4ead7"));
    grid.rect(cx, height * 0.3, 1, height * 0.52, gold[2]);
    for (let i = 0; i < 4; i++) grid.set(cx - half + 2 + i, height * 0.4 + i, gold[3]);
    grid.ellipse(cx - 1, height * 0.25, 2, 1.4, gold[4]);
  } else if (values.weapon === "orb") {
    grid.ellipse(cx, height * 0.62, width * 0.28, width * 0.28, palette.ramp(values.accentColor, 5)[2]);
    grid.ellipse(cx - 1, height * 0.6, width * 0.16, width * 0.16, palette.ramp(values.accentColor, 5)[4]);
    grid.set(cx - 2, height * 0.54, palette.nearest("#fffaf0"));
    for (let i = 0; i < 3; i++) grid.set(cx - 3 + i * 3, height * 0.82 - i, gold[3]);
  }
  applyOutline(grid, values, palette, style, values.weaponColor);
  return { grid, width, height, pivotX: cx, pivotY: height - 1, anchor: "hand" };
}

export function drawCape(layout, values, palette, style) {
  const kind = values.outerwear;
  if (!["cape", "cloak", "shawl", "mantle"].includes(kind)) return null;
  const width = Math.min(256, Math.max(8, Math.ceil(layout.shoulderW * (kind === "shawl" ? 1.35 : 1.5) + 4)));
  const height = Math.min(
    256,
    Math.max(
      8,
      Math.ceil(
        layout.torsoH +
          layout.leg.thighLen * (kind === "cloak" ? 1.15 : kind === "mantle" ? 0.25 : 0.6) +
          4,
      ),
    ),
  );
  const grid = new Grid(width, height, -1);
  const material = materialPalette(palette, values.outerColor, values.topMaterial === "metal" ? "fabric" : values.topMaterial);
  const accent = palette.ramp(values.accentColor, 6);
  const rendering = characterRendering(values, layout);
  const cx = width / 2;
  const length = height - 3;
  for (let y = 0; y < length; y++) {
    const t = y / Math.max(1, length - 1);
    const half = layout.shoulderW * (0.44 + t * (kind === "mantle" ? 0.06 : 0.22));
    const offset = kind === "cape" || kind === "mantle" ? Math.sin(t * 2.4) * 0.9 : 0;
    for (let x = Math.round(cx - half + offset); x <= Math.round(cx + half + offset); x++) {
      const normalized = (x - cx) / Math.max(1, half);
      let index = material.ramp[clamp(Math.round((0.5 - (rendering.lightFromLeft ? -normalized : normalized) * 0.28) * 5), 0, 5)];
      if (y % 5 === 1) index = material.ramp[1];
      grid.set(x, y + 1, index);
    }
  }
  grid.rect(cx - layout.neckW * 0.75, 1, layout.neckW * 1.5, 1, material.highlight);
  grid.set(cx, 2, accent[4]);
  if (kind === "mantle")
    grid.rect(cx - layout.shoulderW * 0.58, 3, layout.shoulderW * 1.16, 1, accent[2]);
  applyOutline(grid, values, palette, style, values.outerColor);
  return { grid, width, height, pivotX: cx, pivotY: 1, anchor: "torso" };
}

export function drawWings(layout, values, palette, style) {
  if (!values.wings || values.wings === "none") return null;
  const width = Math.min(256, Math.max(12, Math.ceil(layout.shoulderW * 3.1 + 4)));
  const height = Math.min(256, Math.max(10, Math.ceil(layout.torsoH * 1.9 + 4)));
  const grid = new Grid(width, height, -1);
  const base = palette.ramp(values.wingColor, 7);
  const cx = width / 2;
  for (const side of [-1, 1]) {
    if (values.wings === "feather") {
      for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * Math.PI * 0.46;
        const length = width * (0.26 + i * 0.045);
        const x = cx + side * Math.cos(angle) * length;
        const y = height * 0.4 + Math.sin(angle) * length * 0.42;
        grid.line(cx, height * 0.4, x, y, base[2], i % 2 === 0 ? 2 : 1);
        grid.ellipse(x, y, Math.max(1, 2 + i * 0.35), Math.max(1, 1 + i * 0.25), base[i % 3 === 0 ? 4 : 3]);
      }
      grid.triangle(cx, height * 0.34, cx + side * width * 0.2, height * 0.24, cx + side * width * 0.16, height * 0.56, base[3]);
    } else {
      grid.polygon(
        [
          [cx, height * 0.38],
          [cx + side * width * 0.46, height * 0.08],
          [cx + side * width * 0.42, height * 0.5],
          [cx + side * width * 0.3, height * 0.82],
          [cx, height * 0.54],
        ],
        base[2],
      );
      for (let i = 1; i <= 3; i++)
        grid.line(cx, height * 0.4, cx + side * width * (0.12 + i * 0.09), height * (0.2 + i * 0.12), base[4]);
    }
  }
  applyOutline(grid, values, palette, style, values.wingColor);
  return { grid, width, height, pivotX: cx, pivotY: 1, anchor: "torso" };
}

export function drawAura(layout, values, palette, style, seed = 1) {
  if (!values.aura || values.aura === "none") return null;
  const width = Math.min(256, Math.max(12, Math.ceil(layout.shoulderW * 2.8 + 8)));
  const height = Math.min(256, Math.max(12, Math.ceil(layout.targetH * 0.92 + 8)));
  const grid = new Grid(width, height, -1);
  const ramp = palette.ramp(values.auraColor || values.accentColor, 7);
  const cx = width / 2;
  const cy = height / 2;
  let state = (Number(seed) || 1) >>> 0;
  const next = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
  if (values.aura === "sparkles" || values.aura === "holy") {
    for (let i = 0; i < 22; i++) {
      const angle = next() * Math.PI * 2;
      const radius = layout.shoulderW * (0.35 + next() * 0.7);
      const x = Math.round(cx + Math.cos(angle) * radius);
      const y = Math.round(cy + Math.sin(angle) * radius * 0.9);
      const size = next() > 0.7 ? 2 : 1;
      grid.rect(x, y, size, 1, ramp[4]);
      if (size > 1) grid.set(x, y - 1, ramp[5]);
    }
    if (values.aura === "holy") {
      for (let y = Math.round(cy - height * 0.3); y < Math.round(cy + height * 0.3); y += 3)
        grid.set(cx + Math.round(Math.sin(y * 0.4) * layout.shoulderW * 0.28), y, ramp[5]);
    }
  } else if (values.aura === "flames") {
    for (let i = 0; i < 9; i++) {
      const x = Math.round(cx + (next() - 0.5) * width * 0.7);
      const baseY = height - 2 - Math.round(next() * height * 0.25);
      const flameH = 2 + Math.round(next() * 3);
      for (let row = 0; row < flameH; row++) {
        grid.set(x, baseY - row, row === flameH - 1 ? ramp[5] : ramp[3]);
        if (row === 0) grid.set(x + 1, baseY, ramp[2]);
      }
    }
  } else if (values.aura === "dark") {
    for (let i = 0; i < 16; i++) {
      const x = Math.round(cx + (next() - 0.5) * width * 0.82);
      const y = Math.round(cy + (next() - 0.5) * height * 0.82);
      grid.set(x, y, ramp[2]);
      if (next() > 0.5) grid.set(x + 1, y + 1, ramp[3]);
    }
  } else if (values.aura === "petals") {
    for (let i = 0; i < 14; i++) {
      const angle = next() * Math.PI * 2;
      const radius = layout.shoulderW * (0.35 + next() * 0.65);
      const x = Math.round(cx + Math.cos(angle) * radius);
      const y = Math.round(cy + Math.sin(angle) * radius * 0.8);
      grid.set(x, y, ramp[4]);
      grid.set(x + 1, y, ramp[3]);
      grid.set(x, y + 1, ramp[3]);
      if (next() > 0.6) grid.set(x + 1, y + 1, ramp[5]);
    }
  } else if (values.aura === "electric") {
    for (let i = 0; i < 6; i++) {
      const startX = Math.round(cx + (next() - 0.5) * width * 0.8);
      const startY = Math.round(cy + (next() - 0.5) * height * 0.8);
      let x = startX;
      let y = startY;
      for (let step = 0; step < 4; step++) {
        x += Math.round((next() - 0.5) * 3);
        y += next() > 0.5 ? 1 : -1;
        grid.set(x, y, step % 2 ? ramp[5] : ramp[3]);
      }
    }
  }
  return { grid, width, height, pivotX: cx, pivotY: Math.round(height / 2), anchor: "torso" };
}

export { armDimensions, footDimensions, handDimensions, legDimensions, torsoDimensions };