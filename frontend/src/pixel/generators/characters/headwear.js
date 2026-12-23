// Hats, helmets, veils and head accessories. Everything is drawn in the shared
// head frame and sized from the actual hair volume, so a hat always clears the
// hair underneath it and is never cropped by a fixed-height part.
import { Grid } from "../core/pixels.js";
import { RAMP, materialColor } from "../../character-engine/palette.js";
import { characterRendering, finishOutline, materialTone, tone } from "../../character-engine/shading.js";
import { bump, clamp, ellipse, gem, lerp, onto, polygon, smooth, sweep, trimPart } from "./draw.js";
import { faceMetrics, headFrame, headWorld } from "./face.js";
import { hairOutset } from "./hair.js";

// Everything the hats and the head accessories read, for memoised parts.
export const HEADWEAR_VALUE_KEYS = [
  "headwear", "headwearColor", "accentColor", "hairstyle", "hairVolume", "artStyle", "outline",
  "outlineStyle", "outlineThickness", "detailLevel", "lightDirection", "shadowDirection", "view", "facing",
];

export const HEAD_ACCESSORY_VALUE_KEYS = [
  ...HEADWEAR_VALUE_KEYS, "accessory", "accessory2", "accessoryColor", "faceShape", "jawWidth", "chinLength",
  "cheeks", "eyeStyle", "eyeSize", "eyeSpacing", "eyebrowPosition", "mouthPosition", "expression", "noseStyle", "noseLength",
];

function setup(layout, values, palette) {
  const frame = headFrame(layout);
  const { cx, top, rows, half } = frame;
  const outset = hairOutset(layout, values);
  return {
    layout, values, palette, frame, cx, top, rows, half, outset,
    grid: new Grid(frame.width, frame.top + Math.ceil(rows * 2.6) + 6, -1),
    rendering: characterRendering(values, layout),
    side: values.view === "side",
    back: values.view === "back",
    d: values.facing === "right" ? 1 : -1,
    ramp: palette.tones(values.headwearColor),
    trim: palette.tones(values.accentColor),
    unit: Math.max(1, Math.round(rows / 26)),
    // Half-width and top edge that clear the hair.
    reach: half + outset + 1,
    crownTop: top - outset * 1.05 - 1,
    yAt: (t) => top + t * rows,
    // The canvas edge in head-frame rows, one pixel in to leave room for the
    // outline. Tall hats shrink to fit under it instead of being cut off.
    ceiling: top - layout.headTop + 1,
  };
}

const shadeOf = (ctx, material = "fabric") => (nx, ny, x, y) =>
  material === "fabric" ? tone(ctx.rendering, nx, ny, x, y) : materialTone(material, ctx.rendering, nx, ny, x, y);

// The upper half of an ellipse closed by a gently curved band line.
function dome(ctx, { rx, y0, y1, ramp = ctx.ramp, material = "fabric", cx = ctx.cx, power = 0.5 }) {
  const shade = shadeOf(ctx, material);
  const height = Math.max(1, y1 - y0);
  sweep(
    ctx.grid,
    { cx, y: Math.round(y0), rows: Math.round(height), half: (row) => rx * Math.pow(Math.max(0, 1 - (1 - (row + 0.5) / height) ** 2), power) },
    (nx, row, x, y) => ramp[shade(nx * 0.95, (row / height) * 1.4 - 1, x, y)],
  );
}

function band(ctx, { y, rx, height, ramp, curve = 0.1, cx = ctx.cx }) {
  for (let x = Math.floor(cx - rx); x < cx + rx; x++) {
    const n = (x + 0.5 - cx) / rx;
    if (Math.abs(n) > 1) continue;
    const y0 = Math.round(y + (1 - n * n) * curve * ctx.rows);
    for (let i = 0; i < height; i++) ctx.grid.set(x, y0 + i, ramp[i === 0 ? RAMP.light : i === height - 1 && height > 1 ? RAMP.shadow : tone(ctx.rendering, n)]);
  }
}

function brim(ctx, { y, rx, ry, cx = ctx.cx, tilt = 0, ramp = ctx.ramp, weave = false }) {
  const { grid, rendering } = ctx;
  for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
    const n = (x + 0.5 - cx) / rx;
    if (Math.abs(n) > 1) continue;
    const h = Math.sqrt(1 - n * n) * ry;
    const mid = y + n * tilt;
    const y0 = Math.round(mid - h);
    const y1 = Math.max(y0 + 1, Math.round(mid + h));
    for (let py = y0; py <= y1; py++) {
      // The front lip catches light; the underside right above the hair is dark.
      const low = (py - y0) / Math.max(1, y1 - y0);
      let slot = low < 0.35 ? RAMP.shadow : tone(rendering, n * 0.8, low > 0.75 ? -0.7 : 0);
      if (weave && (x + py * 2) % 4 === 0) slot = Math.max(RAMP.deep, slot - 1);
      grid.set(x, py, ramp[slot]);
    }
  }
}

const HATS = {
  hat(ctx) {
    const { cx, rows, half, reach, side, d, ramp, trim, grid, unit } = ctx;
    const lean = side ? -d : 1;
    const base = ctx.yAt(0.17);
    const tallest = rows * 0.98 + ctx.outset;
    const height = Math.max(rows * 0.45, Math.min(tallest, (base - ctx.ceiling) / 1.05));
    const shade = shadeOf(ctx);
    sweep(
      grid,
      {
        cx, y: Math.round(base - height), rows: Math.round(height),
        half: (row) => {
          const t = (row + 0.5) / height;
          return Math.max(0.8, reach * 0.94 * t ** 0.86 + bump(t, 0.62, 0.05) * -half * 0.08);
        },
        shift: (row) => {
          const t = (row + 0.5) / height;
          return lean * half * (0.62 * (1 - t) ** 2.2 + bump(t, 0.3, 0.16) * 0.1);
        },
      },
      (nx, row, x, y) => {
        const t = row / height;
        // Folds where the cone slumps.
        const crease = Math.abs(t - 0.34 - nx * 0.06) < 0.022 || Math.abs(t - 0.6 + nx * 0.05) < 0.02;
        return ramp[crease ? RAMP.deep : shade(nx, -0.2, x, y)];
      },
    );
    // The tip droops over.
    const tipX = cx + lean * half * 0.6;
    const tipY = base - height;
    polygon(grid, [[tipX - half * 0.18, tipY + rows * 0.16], [tipX + lean * half * 0.12, tipY - rows * 0.04], [tipX + lean * half * 0.52, tipY + rows * 0.24], [tipX + half * 0.2, tipY + rows * 0.2]], () => ramp[RAMP.base]);
    brim(ctx, { y: base + rows * 0.02, rx: reach * 1.62, ry: Math.max(1.5, rows * 0.1), tilt: lean * rows * 0.03 });
    const h = Math.max(1, Math.round(rows * 0.11));
    band(ctx, { y: base - h - rows * 0.05, rx: reach * 0.88, height: h, ramp: trim, curve: 0.04 });
    if (!ctx.back) {
      const gold = ctx.palette.fixedRamp("gold");
      const size = Math.max(2, unit * 3);
      const bx = Math.round(cx + (side ? d * half * 0.4 : -size / 2));
      grid.rect(bx, Math.round(base - h - rows * 0.02), size, h + unit, gold[RAMP.light]);
      if (size > 2) grid.rect(bx + unit, Math.round(base - h - rows * 0.02) + unit, size - unit * 2, Math.max(1, h - unit), trim[RAMP.shadow]);
    }
  },

  helmet(ctx) {
    const { cx, rows, half, reach, crownTop, side, back, d, grid, palette, values, trim, unit } = ctx;
    const steel = palette.tones(materialColor(values.headwearColor, "metal")) || ctx.ramp;
    const shade = shadeOf(ctx, "metal");
    // A swept plume first, so the shell overlaps its root.
    const from = -1.05;
    for (let s = 0; s <= 1; s += 0.012) {
      const a = lerp(from, side || back ? 1.9 : 0.9, s) - Math.PI / 2;
      const direction = side ? -d : 1;
      const room = Math.max(half * 0.12, (crownTop - ctx.ceiling) * 0.56);
      const r = Math.min(room, half * (0.22 + Math.sin(s * Math.PI) * 0.2));
      const x = cx + direction * (Math.cos(a) * reach * (side ? 1.1 : 0.55) + (side ? 0 : half * 0.1));
      const y = ctx.yAt(0.3) + Math.sin(a) * (ctx.yAt(0.3) - crownTop + r * 0.8);
      ellipse(grid, x, y, r, r, (nx, ny, px, py) => trim[(px + py) % 5 === 0 ? RAMP.shadow : tone(ctx.rendering, nx, ny)]);
    }
    const lower = ctx.yAt(back ? 1.02 : 0.92);
    const start = crownTop - 1;
    const mid = ctx.yAt(0.34);
    sweep(
      grid,
      {
        cx, y: Math.round(start), rows: Math.round(lower - start),
        half: (row) => {
          const y = start + row + 0.5;
          if (y < mid) return (reach + 0.5) * Math.sqrt(Math.max(0, 1 - ((mid - y) / (mid - start)) ** 2));
          return (reach + 0.5) * (1 - 0.14 * smooth((y - ctx.yAt(0.62)) / (rows * 0.3)));
        },
      },
      (nx, row, x, y) => {
        const t = (y + 0.5 - ctx.top) / rows;
        const u = (x + 0.5 - cx) / half;
        // The face opening: a brow line, straight cheeks and a pointed nasal.
        if (!back && t > 0.38) {
          if (side ? u * d > 0.12 && u * d > 0.12 + (t > 0.66 ? (t - 0.66) * 1.4 : 0) : Math.abs(u) < 0.74 - Math.max(0, t - 0.6) * 0.5) return -1;
        }
        return steel[shade(nx, (t - 0.3) * 0.8, x, y)];
      },
    );
    const h = Math.max(1, Math.round(rows * 0.08));
    for (let x = Math.floor(cx - reach); x < cx + reach; x++) {
      const y = Math.round(ctx.yAt(0.33));
      for (let i = 0; i < h; i++) onto(grid, x, y + i, steel[i === 0 ? RAMP.specular : RAMP.shadow]);
    }
    if (!back) {
      const nx0 = Math.round(cx + (side ? d * half * 0.86 : 0)) - unit;
      if (!side) for (let i = 0; i < Math.round(rows * 0.2); i++) grid.rect(nx0, Math.round(ctx.yAt(0.38)) + i, unit * 2, 1, steel[i % 2 ? RAMP.base : RAMP.light]);
      for (const s of side ? [d * 0.02] : [-0.92, 0.92]) gem(grid, Math.round(cx + s * half) - unit, Math.round(ctx.yAt(0.48)), unit * 2, trim);
    }
    // Centre ridge.
    for (let y = Math.round(start) + 1; y < ctx.yAt(0.33); y++) onto(grid, cx - (ctx.rendering.lightFromLeft ? 1 : 0), y, steel[RAMP.specular]);
  },

  crown(ctx) {
    const { cx, rows, half, outset, side, back, grid, ramp, trim, unit } = ctx;
    const rx = half * 0.8 + outset * 0.5;
    const y = ctx.yAt(0.1) - outset * 0.7;
    const h = Math.max(1, Math.round(rows * 0.12));
    const shade = shadeOf(ctx, "gold");
    const points = side || rx < 14 ? 3 : 5;
    for (let x = Math.floor(cx - rx); x < cx + rx; x++) {
      const n = (x + 0.5 - cx) / rx;
      if (Math.abs(n) > 1) continue;
      const f = ((n + 1) / 2) * points;
      const local = Math.abs((f % 1) * 2 - 1);
      const middle = 1 - Math.abs(Math.floor(f) - (points - 1) / 2) / points;
      const peak = Math.round((1 - local) * rows * 0.32 * (0.62 + middle * 0.42) + rows * 0.05);
      const y1 = Math.round(y + (1 - n * n) * rows * 0.05);
      for (let i = -peak; i < h; i++) grid.set(x, y1 + i, ramp[i >= h - unit ? RAMP.shadow : i >= 0 && i < unit ? RAMP.highlight : shade(n, -0.1, x, y1 + i)]);
    }
    for (let i = 0; i < points; i++) {
      const n = ((i + 0.5) / points) * 2 - 1;
      const x = Math.round(cx + n * rx);
      const middle = 1 - Math.abs(i - (points - 1) / 2) / points;
      const y1 = Math.round(y + (1 - n * n) * rows * 0.05);
      ellipse(grid, x, y1 - rows * 0.32 * (0.62 + middle * 0.42) - unit * 0.6, unit, unit, () => ramp[RAMP.specular]);
      if (!back && (i % 2 === 0 || rows >= 18)) gem(grid, x - unit, y1 + (h > 2 ? 1 : 0), Math.max(1, Math.min(h, unit * 2)), trim);
    }
  },

  hood(ctx) {
    const { cx, rows, half, reach, crownTop, side, back, d, grid, ramp, trim, layout } = ctx;
    const start = crownTop - rows * 0.1;
    const lower = ctx.yAt(1.2);
    const mid = ctx.yAt(0.42);
    const wide = reach + Math.max(1, rows * 0.05);
    sweep(
      grid,
      {
        cx, y: Math.round(start), rows: Math.round(lower - start),
        half: (row) => {
          const y = start + row + 0.5;
          // A soft point at the crown, draping in to the shoulders.
          if (y < mid) return wide * Math.max(0, 1 - ((mid - y) / (mid - start)) ** 2.1) ** 0.62;
          return lerp(wide, Math.max(layout.neckW * 0.9, half * 0.92), smooth((y - ctx.yAt(0.72)) / (rows * 0.48)));
        },
        shift: (row) => (side ? -d * half * 0.26 * (1 - smooth(row / (rows * 0.6))) : 0),
      },
      (nx, row, x, y) => {
        const t = (y + 0.5 - ctx.top) / rows;
        const u = (x + 0.5 - cx) / half;
        if (!back) {
          const distance = side
            ? Math.hypot((u * d - 0.98) / 0.86, (t - 0.58) / 0.5)
            : Math.hypot(u / 0.95, (t - 0.6) / 0.52);
          if (distance < 1) return -1;
          if (distance < 1.12) return trim[RAMP.base];
          if (distance < 1.24) return ramp[RAMP.deep];
        }
        const fold = Math.abs(Math.sin(nx * 5 + t * 1.5)) < 0.1 && t > 0.3;
        return ramp[fold ? RAMP.shadow : tone(ctx.rendering, nx * 0.9, clamp(t - 0.7, -0.8, 0.3), x, y)];
      },
    );
  },

  beret(ctx) {
    const { cx, rows, half, reach, side, d, grid, ramp, trim, crownTop } = ctx;
    const lean = side ? -d : 1;
    const y = lerp(crownTop, ctx.yAt(0.16), 0.38);
    const ry = Math.max(2, (ctx.yAt(0.16) - crownTop) * 0.62 + rows * 0.05);
    ellipse(grid, cx + lean * half * 0.24, y, reach * 1.2, ry, (nx, ny, px, py) => ramp[tone(ctx.rendering, nx * 0.9, ny * 1.1, px, py)]);
    band(ctx, { y: ctx.yAt(0.1), rx: reach * 0.97, height: Math.max(1, Math.round(rows * 0.09)), ramp: ramp.map((_, i) => ramp[Math.max(0, i - 1)]), curve: 0.03 });
    const x = Math.round(cx + lean * half * 0.3);
    grid.rect(x, Math.round(y - ry) - Math.max(1, Math.round(rows * 0.06)), Math.max(1, ctx.unit), Math.max(1, Math.round(rows * 0.08)), ramp[RAMP.shadow]);
    if (!ctx.back) gem(grid, Math.round(cx - lean * half * 0.66), Math.round(ctx.yAt(0.11)), Math.max(1, ctx.unit * 2), trim);
  },

  cap(ctx) {
    const { cx, rows, half, reach, crownTop, side, back, d, grid, ramp, trim, unit } = ctx;
    const y1 = ctx.yAt(0.24);
    dome(ctx, { rx: reach + 0.5, y0: crownTop - 1, y1 });
    for (const u of side ? [-0.35] : [-0.5, 0.5])
      for (let y = Math.round(crownTop); y < y1; y++) onto(grid, Math.round(cx + u * half * (0.4 + 0.6 * ((y - crownTop) / (y1 - crownTop)))), y, ramp[RAMP.shadow]);
    grid.rect(cx - unit, Math.round(crownTop - 1) - unit, unit * 2, unit, trim[RAMP.base]);
    const h = Math.max(2, Math.round(rows * 0.12));
    if (side) {
      polygon(grid, [[cx + d * half * 0.45, y1 - h * 0.7], [cx + d * (reach + half * 0.86), y1 + h * 0.15], [cx + d * (reach + half * 0.8), y1 + h * 0.85], [cx + d * half * 0.3, y1 + h * 0.5]], (nx, ny) => trim[ny > 0.2 ? RAMP.shadow : RAMP.base]);
    } else if (!back) {
      const width = reach * 0.98;
      for (let x = Math.floor(cx - width); x < cx + width; x++) {
        const n = (x + 0.5 - cx) / width;
        const drop = Math.sqrt(Math.max(0, 1 - n * n));
        for (let i = 0; i < Math.max(1, Math.round(h * 1.35 * drop)); i++)
          grid.set(x, Math.round(y1 - rows * 0.03) + i, trim[i === 0 ? RAMP.deep : i > h * 0.9 * drop ? RAMP.shadow : tone(ctx.rendering, n * 0.8, -0.3)]);
      }
      const size = Math.max(1, Math.round(rows * 0.09));
      ellipse(grid, cx, lerp(crownTop, y1, 0.56), size, size, (nx, ny) => trim[ny < 0 ? RAMP.light : RAMP.base]);
    } else {
      // The adjuster gap at the back.
      ellipse(grid, cx, y1, half * 0.34, rows * 0.1, () => ramp[RAMP.outline]);
    }
  },

  sunhat(ctx) {
    const { cx, rows, reach, crownTop, side, back, d, grid, trim, unit, half } = ctx;
    const y1 = ctx.yAt(0.14);
    dome(ctx, { rx: reach * 0.92, y0: crownTop - rows * 0.08, y1: y1 + 1, power: 0.36 });
    for (let y = Math.round(crownTop - rows * 0.08); y < y1; y++)
      for (let x = Math.floor(cx - reach); x < cx + reach; x++) if ((x + y * 2) % 4 === 0) onto(grid, x, y, ctx.ramp[RAMP.shadow]);
    const h = Math.max(1, Math.round(rows * 0.13));
    band(ctx, { y: y1 - h - rows * 0.05, rx: reach * 0.92, height: h, ramp: trim, curve: 0.03 });
    brim(ctx, { y: y1 + rows * 0.05, rx: reach * 1.95, ry: Math.max(2, rows * 0.15), weave: true });
    const bow = side ? -d : back ? 0 : 1;
    const bx = cx + bow * reach * 0.86;
    const by = y1 - h * 0.5;
    const w = Math.max(2, half * 0.34);
    for (const s of [-1, 1]) polygon(grid, [[bx, by], [bx + s * w, by - w * 0.7], [bx + s * w, by + w * 0.5]], () => trim[s < 0 ? RAMP.light : RAMP.base]);
    if (back || bow) for (const s of [-1, 1]) polygon(grid, [[bx, by], [bx + s * w * 0.8 + bow * w * 0.5, by + rows * 0.42], [bx + s * w * 0.2 + bow * w * 0.5, by + rows * 0.42]], () => trim[RAMP.shadow]);
    grid.rect(Math.round(bx) - unit, Math.round(by) - unit, unit * 2, unit * 2, trim[RAMP.highlight]);
  },

  tiara(ctx) {
    const { cx, rows, half, outset, side, back, d, grid, ramp, trim, unit } = ctx;
    const rx = half * (side ? 0.95 : 0.78);
    for (let x = Math.floor(cx - rx); x < cx + rx; x++) {
      const n = (x + 0.5 - cx) / rx;
      const front = side ? clamp(n * d, -1, 1) : 1 - Math.abs(n);
      if (side && front < -0.2) continue;
      const y = Math.round(ctx.yAt(0.13 + n * n * 0.08) - outset * 0.3);
      grid.rect(x, y, 1, Math.max(1, unit), ramp[Math.abs(n) < 0.5 ? RAMP.highlight : RAMP.base]);
      if (back) continue;
      const peak = Math.round(rows * 0.3 * Math.max(0, side ? front : front ** 1.3) * (0.45 + 0.55 * Math.abs(Math.cos(n * Math.PI * 2.5))));
      for (let i = 1; i <= peak; i++) if (i === peak || (x + i) % 2 === 0 || Math.abs(n) < 0.12) grid.set(x, y - i, ramp[i === peak ? RAMP.specular : RAMP.light]);
    }
    if (!back) {
      const size = Math.max(2, unit * 2);
      gem(grid, Math.round(cx + (side ? d * half * 0.72 : -size / 2)), Math.round(ctx.yAt(0.1) - outset * 0.3) - unit, size, trim);
    }
  },

  veil(ctx) {
    const { cx, rows, half, reach, crownTop, side, back, d, grid, ramp, trim, unit, layout } = ctx;
    const start = crownTop - 1;
    const mid = ctx.yAt(0.4);
    const lower = Math.min(ctx.yAt(2.35), ctx.top + rows + layout.bodyH * 0.55);
    const wide = Math.max(reach + 1, layout.shoulderW * 0.5 + layout.arm.thickness * 0.4);
    sweep(
      grid,
      {
        cx, y: Math.round(start), rows: Math.round(lower - start),
        half: (row) => {
          const y = start + row + 0.5;
          if (y < mid) return (reach + 1) * Math.sqrt(Math.max(0, 1 - ((mid - y) / (mid - start)) ** 2));
          return lerp(reach + 1, wide * 1.18, smooth((y - mid) / (lower - mid)));
        },
        shift: (row) => (side ? -d * half * 0.55 * smooth((start + row - mid) / (rows * 0.9)) : 0),
      },
      (nx, row, x, y) => {
        const t = (y + 0.5 - ctx.top) / rows;
        const u = (x + 0.5 - cx) / half;
        if (!back) {
          if (side ? u * d > 0.05 - Math.max(0, t - 0.6) * 0.55 && t > 0.2 : Math.abs(u) < 0.8 + Math.max(0, t - 0.8) * 0.42 && t > 0.2 + u * u * 0.08) return -1;
        }
        // Sheer cloth: the hem dissolves into a lace pattern.
        const hem = (lower - y) / rows;
        if (hem < 0.14 && (x + y) % 2 === 0 && hem > 0.05) return -1;
        const fold = Math.abs(Math.sin(nx * (back ? 9 : 14))) < 0.24;
        return ramp[hem < 0.05 ? RAMP.highlight : fold ? RAMP.shadow : tone(ctx.rendering, nx * 0.7, -0.2, x, y)];
      },
    );
    band(ctx, { y: ctx.yAt(0.1) - ctx.outset * 0.3, rx: reach * 0.96, height: Math.max(1, unit * 2), ramp: trim, curve: 0.05 });
    if (!back) gem(grid, Math.round(cx + (side ? d * half * 0.6 : -unit)), Math.round(ctx.yAt(0.15) - ctx.outset * 0.3), unit * 2, ramp);
  },
};

export function drawHeadwear(layout, values, palette, style) {
  const draw = HATS[values.headwear];
  if (!draw) return null;
  const ctx = setup(layout, values, palette);
  draw(ctx);
  // Points and pompoms that would still leave the canvas are trimmed before the
  // outline runs, so the line closes over them.
  for (let y = 0; y < Math.min(ctx.grid.height, Math.floor(ctx.ceiling)); y++) ctx.grid.rect(0, y, ctx.grid.width, 1, -1);
  finishOutline(ctx.grid, palette, values, style);
  const part = trimPart(ctx.grid, ctx.frame.pivotX, ctx.frame.pivotY, headWorld(layout));
  return part.empty ? null : part;
}

const HEAD_ACCESSORIES = new Set(["glasses", "headphones", "earrings"]);

export function drawHeadAccessory(layout, values, palette, style) {
  const worn = new Set([values.accessory, values.accessory2].filter((entry) => HEAD_ACCESSORIES.has(entry)));
  if (!worn.size) return null;
  const ctx = setup(layout, values, palette);
  const { grid, cx, rows, half, outset, side, back, d, unit } = ctx;
  const color = palette.tones(values.accessoryColor);
  const metrics = faceMetrics(layout, values);
  if (worn.has("headphones")) {
    const rx = half + outset + unit;
    const midY = ctx.yAt(0.5);
    const ry = midY - (ctx.crownTop - unit);
    const thickness = Math.max(1.5, rows * 0.085);
    if (side) {
      for (let y = Math.round(ctx.crownTop - unit); y < midY; y++) grid.rect(Math.round(cx - thickness / 2), y, Math.round(thickness), 1, color[RAMP.base]);
    } else {
      for (let a = 0; a <= 180; a += 1) {
        const r = (a * Math.PI) / 180;
        for (let i = 0; i < thickness; i += 0.5)
          grid.set(cx + Math.cos(r) * (rx - i) - (Math.cos(r) > 0 ? 0.01 : 0), midY - Math.sin(r) * (ry - i), color[i < thickness * 0.4 ? RAMP.light : RAMP.shadow]);
      }
    }
    const dark = palette.fixed("ink");
    for (const s of side ? [0] : [-1, 1]) {
      const x = cx + s * (rx - half * 0.04);
      const wide = side ? half * 0.36 : half * 0.2;
      ellipse(grid, x, ctx.yAt(0.6), Math.max(1.2, wide), Math.max(1.6, rows * 0.19), (nx, ny) => (side && Math.hypot(nx, ny) < 0.45 ? dark : color[tone(ctx.rendering, nx, ny)]));
      if (!side) grid.rect(Math.round(x - s * wide) - (s > 0 ? 1 : 0), Math.round(ctx.yAt(0.5)), 1, Math.max(2, Math.round(rows * 0.2)), dark);
    }
  }
  if (worn.has("earrings")) {
    const y = ctx.yAt(0.78);
    const drop = Math.max(1, Math.round(rows * 0.07));
    for (const s of side ? [-d * 0.04] : [-1, 1]) {
      const x = Math.round(cx + s * (side ? half : half * 0.97)) - (s < 0 && !side ? unit : 0);
      grid.rect(x, Math.round(y), unit, drop, color[RAMP.base]);
      ellipse(grid, x + unit / 2, y + drop + unit, Math.max(0.9, rows * 0.05), Math.max(0.9, rows * 0.065), (nx, ny) => color[nx + ny < -0.1 ? RAMP.specular : RAMP.light]);
    }
  }
  if (worn.has("glasses") && !back && rows >= 7) {
    const frame = color[RAMP.outline];
    const rim = color[RAMP.base];
    const y0 = metrics.eyeTop - (rows > 14 ? 1 : 0);
    const y1 = metrics.eyeTop + metrics.eyeH;
    const heavy = rows >= 36 ? 2 : 1;
    for (const box of metrics.eyeBoxes) {
      const x0 = box.x - 1 - (rows > 30 ? 1 : 0);
      const x1 = box.x + box.w + (rows > 30 ? 1 : 0);
      for (let i = 0; i < heavy; i++) {
        for (let x = x0 + 1; x < x1; x++) {
          grid.set(x, y0 - i, rim);
          grid.set(x, y1 + i, frame);
        }
        for (let y = y0 + 1; y < y1; y++) {
          grid.set(x0 - i, y, rim);
          grid.set(x1 + i, y, frame);
        }
      }
      // A diagonal glint, kept off the pupil.
      if (box.w >= 5) {
        grid.set(x1 - 2, y0 + 1, palette.fixed("lens"));
        grid.set(x1 - 1, y0 + 2, palette.fixed("lens"));
      }
    }
    const bridgeY = metrics.eyeTop + Math.max(1, Math.round(metrics.eyeH * 0.3));
    if (side) {
      const box = metrics.eyeBoxes[0];
      const from = d > 0 ? cx - Math.round(half * 0.1) : box.x + box.w + 1;
      const to = d > 0 ? box.x - 2 : cx + Math.round(half * 0.1);
      for (let x = from; x <= to; x++) grid.set(x, bridgeY, rim);
    } else {
      const [left, right] = metrics.eyeBoxes;
      for (let x = left.x + left.w + 1; x < right.x - 1; x++) grid.set(x, bridgeY, rim);
    }
    // Glasses are line work already, so they skip the silhouette outline.
    if (worn.size === 1) {
      const part = trimPart(grid, ctx.frame.pivotX, ctx.frame.pivotY, headWorld(layout));
      return part.empty ? null : part;
    }
  }
  const lines = worn.has("glasses") && !back;
  finishOutline(grid, palette, values, style, {
    skip: lines ? (x, y) => y >= metrics.eyeTop - 3 && y <= metrics.eyeTop + metrics.eyeH + 3 && Math.abs(x + 0.5 - cx) < half * 0.86 : null,
  });
  const part = trimPart(grid, ctx.frame.pivotX, ctx.frame.pivotY, headWorld(layout));
  return part.empty ? null : part;
}
