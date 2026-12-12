// Modular wardrobe rendered against shared body anchors. Garments are drawn
// into the same part grids as the body, so sleeves, trousers and shoes always
// stay attached when proportions change.
import { Grid } from "../core/pixels.js";
import { outlineColorFor } from "../core/styles.js";
import {
  armDimensions,
  footDimensions,
  handDimensions,
  legDimensions,
  skirtDimensions,
  torsoDimensions,
} from "./body.js";
import { headGridDimensions } from "./face.js";
import { torsoProfile } from "./proportions.js";

function ramp(palette, color, steps = 5) {
  return palette.ramp(color, steps);
}

function patternPixel(pattern, x, y) {
  switch (pattern) {
    case "stripes":
      return y % 4 === 0 ? 1 : 0;
    case "plaid":
      return x % 4 === 0 || y % 4 === 0 ? 1 : (x + y) % 8 === 0 ? 2 : 0;
    case "dots":
      return (x % 4 === 2 && y % 4 === 2) || (x % 4 === 1 && y % 4 === 2) ? 1 : 0;
    default:
      return 0;
  }
}

function shadeGarmentRow(grid, x, y, half, center, rampColors, pattern, patternColor) {
  const normalized = (x - center) / Math.max(1, half);
  let color = rampColors[2];
  if (normalized < -0.45) color = rampColors[3];
  else if (normalized > 0.48) color = rampColors[1];
  const patternValue = patternPixel(pattern, x, y);
  if (patternValue === 1) color = patternColor;
  else if (patternValue === 2) color = rampColors[0];
  grid.set(x, y, color);
}

export function drawTorsoGarment(grid, layout, dims, values, palette, style) {
  const kind = values.topStyle || "none";
  const outer = values.outerwear;
  if (kind === "none" && ["none", "jacket"].includes(outer) && values.accessory === "none")
    return grid;
  const base = ramp(palette, values.topColor, 6);
  const accent = palette.ramp(values.accentColor, 4);
  const patternColor = palette.ramp(values.accentColor, 4)[2];
  const outline = values.outline
    ? outlineColorFor(style, palette, values.topColor)
    : -1;
  const profile = torsoProfile(layout, Math.round(layout.torsoH));
  const fitted = values.fit === "loose" ? 1.5 : values.fit === "fitted" ? -0.5 : 0.5;
  const neckline = kind === "armor" ? 0 : kind === "coat" || kind === "hoodie" ? 2 : 1;
  const center = dims.pivotX;
  const top = dims.pivotY;
  for (let row = 0; row < profile.length; row++) {
    const y = top + row;
    const half = profile[row] / 2 + fitted;
    const neckGap = row < neckline ? Math.max(1, layout.neckW / 2 - 1) : 0;
    for (let x = Math.round(center - half); x <= Math.round(center + half); x++) {
      if (neckGap && Math.abs(x - center) < neckGap) continue;
      shadeGarmentRow(grid, x, y, half, center, base, kind === "none" ? "none" : values.topPattern, patternColor, 1);
      if (kind === "armor") {
        if (row === Math.round(profile.length * 0.32) || row === Math.round(profile.length * 0.64))
          grid.set(x, y, base[0]);
        if (Math.abs(x - center) > half - 2) grid.set(x, y, base[4]);
      }
      if (kind === "sweater" && row >= profile.length - 2 && (x + row) % 2 === 0)
        grid.set(x, y, base[1]);
      if (kind === "coat" && Math.abs(x - center) < 2 && row > neckline)
        grid.set(x, y, accent[1]);
    }
    if (neckGap) {
      grid.set(Math.round(center - neckGap), y, accent[2]);
      grid.set(Math.round(center + neckGap), y, accent[2]);
    }
  }
  // Collars and lapels.
  if (["shirt", "coat", "sweater", "hoodie"].includes(kind)) {
    grid.rect(center - layout.neckW * 0.7, top + neckline, Math.max(1, layout.neckW * 0.5), 1, accent[2]);
    grid.rect(center + layout.neckW * 0.2, top + neckline, Math.max(1, layout.neckW * 0.5), 1, accent[2]);
  }
  if (kind === "shirt") {
    grid.set(center, top + 2, accent[1]);
  } else if (kind === "coat") {
    grid.line(center - 2, top + neckline, center - layout.hipW * 0.18, top + profile.length - 2, accent[1]);
    grid.line(center + 2, top + neckline, center + layout.hipW * 0.18, top + profile.length - 2, accent[1]);
    grid.rect(center - layout.hipW * 0.3, top + profile.length * 0.55, layout.hipW * 0.6, 1, accent[0]);
  } else if (kind === "hoodie") {
    grid.rect(center - layout.neckW, top + neckline - 1, layout.neckW * 2, 2, accent[2]);
    grid.set(center - 2, top + profile.length * 0.6, accent[3]);
    grid.set(center + 1, top + profile.length * 0.6, accent[3]);
  } else if (kind === "armor") {
    grid.rect(center - layout.shoulderW * 0.5, top + 1, layout.shoulderW, 1, base[4]);
    grid.rect(center - 2, top + 3, 4, 2, accent[2]);
  } else if (kind === "robe") {
    grid.line(center + 2, top + neckline, center - 2, top + profile.length - 2, accent[1]);
    grid.rect(center - 2, top + 2, 4, 2, accent[1]);
  }
  if (outer === "jacket") {
    const outerRamp = ramp(palette, values.outerColor, 5);
    for (let row = 0; row < profile.length; row++) {
      const y = top + row;
      const half = profile[row] / 2 + fitted;
      for (let x = Math.round(center - half); x <= Math.round(center - half + 2); x++)
        if (grid.get(x, y) >= 0) grid.set(x, y, outerRamp[2]);
      for (let x = Math.round(center + half - 2); x <= Math.round(center + half); x++)
        if (grid.get(x, y) >= 0) grid.set(x, y, outerRamp[1]);
    }
  }
  // Baked accessories that belong against the body.
  if (values.accessory === "necklace") {
    const accessory = palette.ramp(values.accessoryColor, 4);
    grid.rect(center - layout.neckW * 0.6, top + neckline, layout.neckW * 1.2, 1, accessory[2]);
    grid.set(center, top + neckline + 1, accessory[3]);
  } else if (values.accessory === "belt") {
    const accessory = palette.ramp(values.accessoryColor, 4);
    grid.rect(center - layout.hipW * 0.5, top + profile.length - 2, layout.hipW, 1, accessory[1]);
    grid.rect(center - 1, top + profile.length - 2, 2, 1, accessory[3]);
  } else if (values.accessory === "bag") {
    const bag = palette.ramp(values.accessoryColor, 5);
    grid.line(center - layout.shoulderW * 0.3, top + 1, center + layout.hipW * 0.4, top + profile.length - 3, bag[1]);
    grid.roundedRect(center + layout.hipW * 0.22, top + profile.length - 5, Math.max(3, layout.hipW * 0.34), Math.max(3, layout.hipW * 0.3), 1, bag[2]);
    grid.rect(center + layout.hipW * 0.26, top + profile.length - 4, 1, 1, bag[0]);
  }
  if (outline >= 0) grid.outline(outline, { diagonal: false });
  return grid;
}

export function drawArmClothing(grid, layout, dims, values, palette, style) {
  if (!values.topStyle || values.topStyle === "none") return grid;
  const sleeveless = values.topStyle === "vest";
  if (sleeveless) return grid;
  const base = ramp(palette, values.topColor, 5);
  const accent = palette.ramp(values.accentColor, 4);
  const longSleeve = ["sweater", "coat", "armor", "hoodie", "robe"].includes(values.topStyle);
  const coverage = longSleeve ? 0.98 : 0.55;
  const rows = Math.max(1, Math.round(dims.length * coverage));
  const fitted = values.fit === "loose" ? 1 : 0;
  const half = dims.thickness / 2 + fitted;
  const cx = dims.pivotX;
  for (let row = 0; row < rows; row++) {
    const y = dims.pivotY + row;
    for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) {
      if (grid.get(x, y) < 0) continue;
      shadeGarmentRow(grid, x, y, half, cx, base, values.topPattern, accent[2], 5);
    }
    if (row === rows - 1)
      grid.rect(Math.round(cx - half), y, Math.round(half * 2) + 1, 1, accent[1]);
  }
  if (values.topStyle === "armor") {
    grid.ellipse(cx, dims.pivotY + 1, half + 1, Math.max(1, dims.thickness * 0.4), base[3]);
    grid.ellipse(cx, dims.pivotY + 1, half, Math.max(1, dims.thickness * 0.3), base[4]);
    grid.set(cx - 1, dims.pivotY, accent[3]);
  }
  if (values.outline) {
    const outline = outlineColorFor(style, palette, values.topColor);
    if (outline >= 0) grid.outline(outline, { diagonal: false });
  }
  return grid;
}

export function drawHandClothing(grid, layout, dims, values, palette, style) {
  if (!values.gloves || values.gloves === "none") return grid;
  const base = ramp(palette, values.gloveColor, 5);
  const cx = dims.pivotX;
  const rows = Math.max(1, dims.height - 2);
  for (let row = 1; row <= rows; row++) {
    const y = row;
    const half = Math.max(0.5, (dims.width - 2) / 2 - row * 0.05);
    for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) {
      if (grid.get(x, y) < 0) continue;
      grid.set(
        x,
        y,
        values.gloves === "metal"
          ? base[Math.abs(x - cx) < 1 ? 4 : 2]
          : base[Math.abs(x - cx) < 1 ? 3 : 2],
      );
    }
  }
  grid.rect(1, dims.height - 2, Math.max(1, dims.width - 2), 1, base[1]);
  if (values.outline) {
    const outline = outlineColorFor(style, palette, values.gloveColor);
    if (outline >= 0) grid.outline(outline, { diagonal: false });
  }
  return grid;
}

export function drawLegClothing(grid, layout, dims, values, palette, style) {
  const kind = values.bottomStyle || "none";
  if (kind === "none" || kind === "skirt") return grid;
  const base = ramp(palette, values.bottomColor, 5);
  const accent = palette.ramp(values.accentColor, 4);
  const coverage = kind === "shorts" ? 0.5 : 0.98;
  const rows = Math.max(1, Math.round(dims.length * coverage));
  const half = dims.thickness / 2 + (values.fit === "loose" ? 1 : 0);
  const cx = dims.pivotX;
  for (let row = 0; row < rows; row++) {
    const y = dims.pivotY + row;
    for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) {
      if (grid.get(x, y) < 0) continue;
      shadeGarmentRow(grid, x, y, half, cx, base, values.bottomPattern, accent[2], 9);
    }
  }
  if (rows > 2) grid.rect(Math.round(cx - half), dims.pivotY + rows - 1, Math.round(half * 2) + 1, 1, base[0]);
  if (values.socks && values.socks !== "none" && dims.segment === "shin") {
    const sock = ramp(palette, values.sockColor, 4);
    const coverage = values.socks === "long" ? 0.75 : 0.38;
    const sockRows = Math.max(1, Math.round(dims.length * coverage));
    for (let row = 0; row < sockRows; row++) {
      const y = dims.pivotY + Math.round(dims.length) - 1 - row;
      const halfSock = Math.max(1, dims.thickness / 2);
      for (let x = Math.round(cx - halfSock); x <= Math.round(cx + halfSock); x++) {
        if (grid.get(x, y) < 0) continue;
        grid.set(x, y, row % 4 === 0 ? sock[1] : sock[2]);
      }
    }
  }
  if (values.outline) {
    const outline = outlineColorFor(style, palette, values.bottomColor);
    if (outline >= 0) grid.outline(outline, { diagonal: false });
  }
  return grid;
}

export function drawFootClothing(grid, layout, dims, values, palette, style) {
  const kind = values.footwear || "none";
  if (kind === "none") return grid;
  const base = ramp(palette, values.shoeColor, 5);
  const accent = palette.ramp(values.accentColor, 4);
  const cx = dims.pivotX;
  const length = Math.max(2, Math.round(dims.footLen));
  const height = Math.max(2, Math.round(dims.footH));
  if (kind === "boots") {
    grid.roundedRect(cx - length * 0.42, dims.pivotY - 1, length * 0.9, height + 2, 1, base[1]);
    grid.rect(cx - length * 0.5, dims.pivotY + height + 1, length * 1.15, 1, base[0]);
    grid.rect(cx - length * 0.3, dims.pivotY, length * 0.6, 1, base[3]);
    grid.rect(cx - length * 0.3, dims.pivotY + 1, 1, height, base[2]);
    grid.set(cx + length * 0.2, dims.pivotY, accent[2]);
  } else if (kind === "shoes") {
    grid.ellipse(cx + length * 0.12, dims.pivotY + height * 0.55, length * 0.52, height * 0.55, base[2]);
    grid.rect(cx - length * 0.4, dims.pivotY + height, length * 1.05, 1, base[0]);
    grid.rect(cx - length * 0.2, dims.pivotY + height * 0.5, length * 0.3, 1, base[3]);
  } else {
    // Sandals leave the foot visible with a few straps.
    grid.rect(cx - length * 0.3, dims.pivotY + height * 0.55, length * 0.75, 1, base[1]);
    grid.rect(cx - length * 0.2, dims.pivotY + height * 0.8, length * 0.55, 1, base[0]);
    grid.line(cx + length * 0.05, dims.pivotY + height * 0.2, cx + length * 0.2, dims.pivotY + height * 0.8, accent[2]);
    grid.set(cx - length * 0.1, dims.pivotY + height * 0.2, accent[3]);
  }
  if (values.outline) {
    const outline = outlineColorFor(style, palette, values.shoeColor);
    if (outline >= 0) grid.outline(outline, { diagonal: false });
  }
  return grid;
}

export function drawSkirt(layout, values, palette, style) {
  const kind = values.topStyle;
  const useSkirt =
    kind === "dress" ||
    kind === "robe" ||
    values.bottomStyle === "skirt" ||
    values.outerwear === "cloak";
  if (!useSkirt) return null;
  const dims = skirtDimensions(layout, values);
  const grid = new Grid(dims.width, dims.height, -1);
  const color =
    values.bottomStyle === "skirt"
      ? values.bottomColor
      : values.outerwear === "cloak"
        ? values.outerColor
        : values.topColor;
  const base = ramp(palette, color, 6);
  const accent = palette.ramp(values.accentColor, 4);
  const cx = dims.pivotX;
  const top = dims.pivotY;
  const length = dims.length;
  for (let row = 0; row < length; row++) {
    const t = row / Math.max(1, length - 1);
    const half = layout.hipW * (0.56 + t * 0.34);
    const y = top + row;
    for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) {
      const normalized = (x - cx) / Math.max(1, half);
      let colorIndex = base[2];
      if (normalized < -0.45) colorIndex = base[3];
      else if (normalized > 0.5) colorIndex = base[1];
      if (values.bottomPattern !== "none" && patternPixel(values.bottomPattern, x, y) === 1)
        colorIndex = accent[2];
      grid.set(x, y, colorIndex);
      if (row % 4 === 0 && (x + row) % 3 === 0) grid.set(x, y, base[1]);
    }
    if (row === length - 1)
      grid.rect(Math.round(cx - half), y, Math.round(half * 2) + 1, 1, accent[2]);
  }
  if (values.topStyle === "robe")
    grid.rect(cx - layout.hipW * 0.3, top + 1, layout.hipW * 0.6, 1, accent[1]);
  if (values.outline) {
    const outline = outlineColorFor(style, palette, color);
    if (outline >= 0) grid.outline(outline, { diagonal: false });
  }
  return { grid, dims };
}

export function drawAccessory(layout, values, palette, style) {
  const accessory = values.accessory;
  if (!accessory || accessory === "none") return null;
  if (accessory === "earrings") {
    const head = headGridDimensions(layout);
    const grid = new Grid(head.width, head.height, -1);
    const cx = head.width / 2;
    const earY = 2 + Math.round(layout.headH * 0.62);
    const gold = palette.ramp(values.accessoryColor, 4);
    for (const side of [-1, 1]) {
      const x = Math.round(cx + side * layout.headW * 0.58);
      grid.rect(x, earY, 1, 2, gold[2]);
      grid.set(x, earY + 2, gold[3]);
      grid.set(x + side, earY + 2, gold[1]);
    }
    if (values.outline) {
      const outline = outlineColorFor(style, palette, values.accessoryColor);
      if (outline >= 0) grid.outline(outline, { diagonal: false });
    }
    return {
      grid,
      width: head.width,
      height: head.height,
      pivotX: cx,
      pivotY: head.height - 1,
      anchor: "head",
    };
  }
  if (["glasses", "headphones"].includes(accessory)) {
    const head = headGridDimensions(layout);
    const grid = new Grid(head.width, head.height, -1);
    const cx = head.width / 2;
    const eyeY = 2 + Math.round(layout.headH * 0.54);
    const spacing = Math.max(2, Math.round(layout.headW * (0.14 + (values.eyeSpacing / 100) * 0.12)));
    const color = palette.ramp(values.accessoryColor, 4);
    const dark = palette.nearest("#38323b");
    if (accessory === "glasses") {
      for (const side of [-1, 1]) {
        const x = cx + side * spacing;
        grid.rect(x - 2, eyeY - 1, 4, 3, dark);
        grid.rect(x - 1, eyeY, 2, 1, palette.nearest(values.irisColor));
        grid.set(x - 1, eyeY - 1, palette.nearest("#fffaf0"));
      }
      grid.rect(cx - 1, eyeY, 2, 1, dark);
      grid.rect(cx - spacing - 2, eyeY, 1, 1, dark);
      grid.rect(cx + spacing + 2, eyeY, 1, 1, dark);
    } else {
      grid.ellipse(cx, 2 + layout.headH * 0.2, layout.headW * 0.55, layout.headH * 0.22, color[2]);
      grid.ellipse(cx, 2 + layout.headH * 0.24, layout.headW * 0.46, layout.headH * 0.16, -1);
      for (const side of [-1, 1]) {
        grid.roundedRect(cx + side * layout.headW * 0.56 - 1, eyeY - 1, 2, 4, 1, color[1]);
        grid.rect(cx + side * layout.headW * 0.56, eyeY, 1, 2, color[3]);
      }
    }
    if (values.outline) {
      const outline = outlineColorFor(style, palette, values.accessoryColor);
      if (outline >= 0) grid.outline(outline, { diagonal: false });
    }
    return {
      grid,
      width: head.width,
      height: head.height,
      pivotX: cx,
      pivotY: head.height - 1,
      anchor: "head",
    };
  }
  return null;
}

export function drawWeapon(layout, values, palette, style) {
  if (!values.weapon || values.weapon === "none") return null;
  const unit = Math.max(1, layout.targetH / 64);
  if (values.weapon === "sword") {
    const width = Math.max(6, Math.round(10 * unit));
    const height = Math.max(12, Math.round(30 * unit));
    const grid = new Grid(width, height, -1);
    const metal = ramp(palette, values.weaponColor, 6);
    const gold = ramp(palette, values.accentColor, 5);
    const cx = width / 2;
    grid.triangle(cx - 1, 1, cx + 1, 1, cx, 3, metal[4]);
    for (let y = 2; y < height * 0.72; y++) {
      grid.rect(cx - 1, y, 2, 1, metal[2]);
      grid.set(cx - 1, y, metal[3]);
      grid.set(cx + 1, y, metal[0]);
    }
    grid.rect(cx - width * 0.3, height * 0.72, width * 0.6, Math.max(1, 2 * unit), gold[2]);
    grid.rect(cx - 1, height * 0.74, 2, Math.max(2, height * 0.14), palette.nearest("#4b332a"));
    grid.ellipse(cx, height * 0.9, Math.max(1, 2 * unit), Math.max(1, 2 * unit), gold[1]);
    if (values.outline) {
      const outline = outlineColorFor(style, palette, values.weaponColor);
      if (outline >= 0) grid.outline(outline);
    }
    return { grid, width, height, pivotX: cx, pivotY: height - 1, anchor: "hand" };
  }
  if (values.weapon === "staff") {
    const width = Math.max(8, Math.round(14 * unit));
    const height = Math.max(16, Math.round(42 * unit));
    const grid = new Grid(width, height, -1);
    const wood = ramp(palette, "#714735", 5);
    const crystal = ramp(palette, values.accentColor, 5);
    const cx = width / 2;
    grid.rect(cx - 1, height * 0.18, 2, height * 0.8, wood[2]);
    grid.set(cx - 1, height * 0.2, wood[3]);
    grid.ellipse(cx, height * 0.16, width * 0.28, height * 0.1, palette.nearest("#4b3a63"));
    grid.triangle(cx - 2, height * 0.15, cx + 2, height * 0.15, cx, height * 0.02, crystal[2]);
    grid.triangle(cx - 1, height * 0.13, cx, height * 0.13, cx, height * 0.04, crystal[4]);
    grid.set(cx, height * 0.02, palette.nearest("#fffaf0"));
    if (values.outline) {
      const outline = outlineColorFor(style, palette, "#714735");
      if (outline >= 0) grid.outline(outline);
    }
    return { grid, width, height, pivotX: cx, pivotY: height - 1, anchor: "hand" };
  }
  if (values.weapon === "shield") {
    const width = Math.max(8, Math.round(16 * unit));
    const height = Math.max(10, Math.round(20 * unit));
    const grid = new Grid(width, height, -1);
    const metal = ramp(palette, values.weaponColor, 6);
    const accent = ramp(palette, values.accentColor, 5);
    const cx = width / 2;
    const outline = values.outline
      ? outlineColorFor(style, palette, values.weaponColor)
      : -1;
    const points = [
      [width * 0.2, 1],
      [width * 0.8, 1],
      [width * 0.78, height * 0.55],
      [cx, height - 2],
      [width * 0.22, height * 0.55],
    ];
    grid.polygon(points, outline >= 0 ? outline : metal[2]);
    const inset = points.map(([x, y]) => [cx + (x - cx) * 0.86, 1 + (y - 1) * 0.88]);
    grid.polygon(inset, metal[2]);
    grid.ellipse(cx, height * 0.4, width * 0.2, height * 0.14, metal[4]);
    grid.ellipse(cx, height * 0.4, width * 0.13, height * 0.09, accent[2]);
    grid.rect(cx - 1, height * 0.48, 2, height * 0.28, accent[1]);
    return { grid, width, height, pivotX: cx, pivotY: 1, anchor: "hand" };
  }
  const width = Math.max(8, Math.round(18 * unit));
  const height = Math.max(14, Math.round(30 * unit));
  const grid = new Grid(width, height, -1);
  const wood = ramp(palette, values.weaponColor, 5);
  const cx = width / 2;
  for (let y = 2; y < height - 2; y++) {
    const t = y / height;
    const x = cx + Math.sin(t * Math.PI) * width * 0.35 - width * 0.1;
    grid.rect(x, y, 1, 1, wood[2]);
    grid.set(x - 1, y, wood[1]);
  }
  grid.line(cx - width * 0.38, 3, cx - width * 0.38, height - 3, palette.nearest("#d6dae0"));
  grid.rect(cx - 1, height * 0.42, 2, height * 0.18, palette.nearest(values.accentColor));
  if (values.outline) {
    const outline = outlineColorFor(style, palette, values.weaponColor);
    if (outline >= 0) grid.outline(outline);
  }
  return { grid, width, height, pivotX: cx, pivotY: height - 1, anchor: "hand" };
}

export function drawCape(layout, values, palette, style) {
  if (!["cape", "cloak"].includes(values.outerwear)) return null;
  const width = Math.max(8, Math.ceil(layout.shoulderW * 1.7 + 4));
  const height = Math.max(8, Math.ceil(layout.torsoH + layout.leg.thighLen * (values.outerwear === "cloak" ? 1.1 : 0.55) + 4));
  const grid = new Grid(width, height, -1);
  const base = ramp(palette, values.outerColor, 5);
  const cx = width / 2;
  const top = 1;
  const length = height - 3;
  for (let y = 0; y < length; y++) {
    const t = y / Math.max(1, length - 1);
    const half = layout.shoulderW * (0.45 + t * 0.3);
    const offset = values.outerwear === "cape" ? Math.sin(t * 2.4) * 1.2 : 0;
    for (let x = Math.round(cx - half + offset); x <= Math.round(cx + half + offset); x++) {
      const normalized = (x - cx) / Math.max(1, half);
      grid.set(x, top + y, normalized < -0.4 ? base[3] : normalized > 0.5 ? base[1] : base[2]);
    }
  }
  grid.rect(cx - layout.neckW * 0.7, top, layout.neckW * 1.4, 1, base[4]);
  if (values.outline) {
    const outline = outlineColorFor(style, palette, values.outerColor);
    if (outline >= 0) grid.outline(outline);
  }
  return { grid, width, height, pivotX: cx, pivotY: 1, anchor: "torso" };
}

export function drawWings(layout, values, palette, style) {
  if (!values.wings || values.wings === "none") return null;
  const width = Math.max(12, Math.ceil(layout.shoulderW * 3.2 + 4));
  const height = Math.max(10, Math.ceil(layout.torsoH * 1.8 + 4));
  const grid = new Grid(width, height, -1);
  const base = ramp(palette, values.wingColor, 6);
  const cx = width / 2;
  for (const side of [-1, 1]) {
    if (values.wings === "feather") {
      for (let i = 0; i < 5; i++) {
        const angle = (i / 5) * Math.PI * 0.42;
        const length = width * (0.28 + i * 0.045);
        const x = cx + side * Math.cos(angle) * length;
        const y = height * 0.4 + Math.sin(angle) * length * 0.4;
        grid.line(cx, height * 0.42, x, y, base[2], 2);
        grid.ellipse(x, y, Math.max(1, 2 + i * 0.35), Math.max(1, 1 + i * 0.3), base[3]);
      }
    } else {
      grid.triangle(cx, height * 0.38, cx + side * width * 0.45, height * 0.1, cx + side * width * 0.4, height * 0.8, base[1]);
      grid.line(cx, height * 0.4, cx + side * width * 0.4, height * 0.2, base[3], 1);
      grid.line(cx, height * 0.4, cx + side * width * 0.42, height * 0.55, base[3], 1);
      grid.line(cx, height * 0.4, cx + side * width * 0.34, height * 0.72, base[2], 1);
    }
  }
  if (values.outline) {
    const outline = outlineColorFor(style, palette, values.wingColor);
    if (outline >= 0) grid.outline(outline);
  }
  return { grid, width, height, pivotX: cx, pivotY: 1, anchor: "torso" };
}

export { armDimensions, footDimensions, handDimensions, legDimensions, torsoDimensions };