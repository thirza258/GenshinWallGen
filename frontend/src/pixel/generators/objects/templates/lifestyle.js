// Food and decorative object templates.
import {
  createComponent,
  shadowComponent,
} from "./common.js";

function buildFood(ctx) {
  const W = ctx.width;
  const H = ctx.height;
  const ground = H - 1;
  const kind = ctx.values.foodStyle || "fruit";
  const base = ctx.values.baseColor;
  const accent = ctx.values.accentColor;
  const components = [];
  if (ctx.values.castShadow) components.push(shadowComponent(ctx, { radius: 0.22, order: 0 }));

  if (kind === "fruit") {
    const cx = W / 2;
    const cy = H * 0.58;
    const r = Math.min(W, H) * 0.3;
    components.push(
      createComponent(
        ctx,
        "fruit",
        "Fruit",
        (paint) => {
          const ramp = paint.ramp(base, 5);
          paint.grid.ellipse(cx, cy, r, r * 0.92, ramp[2]);
          paint.grid.ellipse(cx - r * 0.18, cy - r * 0.15, r * 0.7, r * 0.62, ramp[3]);
          paint.grid.ellipse(cx - r * 0.35, cy - r * 0.35, r * 0.25, r * 0.18, ramp[4]);
          paint.grid.ellipse(cx + r * 0.2, cy + r * 0.3, r * 0.4, r * 0.16, ramp[1]);
          paint.grid.line(cx, cy - r * 0.9, cx + 1, cy - r * 1.25, paint.color("#53785b"));
          paint.grid.ellipse(cx + r * 0.25, cy - r * 1.1, r * 0.28, r * 0.13, paint.color("#89aa75"));
        },
        { order: 2, color: base, material: "food", allowOverlap: true },
      ),
    );
  } else if (kind === "meal") {
    const cx = W / 2;
    const plateY = H * 0.7;
    components.push(
      createComponent(
        ctx,
        "plate",
        "Plate & meal",
        (paint) => {
          const plate = paint.ramp("#fff0d7", 4);
          paint.grid.ellipse(cx, plateY, W * 0.42, H * 0.16, plate[1]);
          paint.grid.ellipse(cx, plateY - 1, W * 0.38, H * 0.13, plate[3]);
          paint.grid.ellipse(cx - W * 0.08, plateY - H * 0.08, W * 0.2, H * 0.08, paint.color("#fffaf0"));
          paint.grid.ellipse(cx + W * 0.08, plateY - H * 0.1, W * 0.18, H * 0.07, paint.color(accent));
          paint.grid.ellipse(cx, plateY - H * 0.14, W * 0.12, H * 0.06, paint.color(base));
          const rng = ctx.rngFor("meal");
          for (let i = 0; i < 5; i++)
            paint.grid.set(cx + rng.int(-W * 0.22, W * 0.22), plateY - H * 0.1 + rng.int(-2, 2), paint.color(rng.chance(0.5) ? "#53785b" : "#e1b568"));
        },
        { order: 2, color: "#fff0d7", material: "ceramic", allowOverlap: true },
      ),
    );
  } else if (kind === "dessert") {
    const cakeW = W * 0.5;
    const cakeH = H * 0.36;
    const x = (W - cakeW) / 2;
    const y = ground - cakeH;
    components.push(
      createComponent(
        ctx,
        "cake",
        "Cake",
        (paint) => {
          const sponge = paint.ramp(base, 4);
          const cream = paint.ramp("#fff0d7", 4);
          paint.grid.rect(x, y, cakeW, cakeH, sponge[2]);
          paint.grid.rect(x, y + cakeH * 0.32, cakeW, cakeH * 0.18, cream[3]);
          paint.grid.rect(x, y, cakeW, cakeH * 0.2, paint.color(accent));
          paint.grid.rect(x, y, 1, cakeH, sponge[1]);
          paint.grid.rect(x + cakeW - 1, y, 1, cakeH, sponge[1]);
          paint.grid.ellipse(W / 2, y, cakeW * 0.12, H * 0.05, paint.color("#b95162"));
          paint.grid.line(W / 2, y, W / 2 + 1, y - H * 0.05, paint.color("#53785b"));
          paint.grid.set(W / 2 + 1, y - H * 0.05, paint.color("#ffec27"));
        },
        { order: 2, color: base, material: "food", allowOverlap: true },
      ),
    );
  } else {
    const glassW = W * 0.38;
    const glassH = H * 0.55;
    const x = (W - glassW) / 2;
    const y = ground - glassH;
    components.push(
      createComponent(
        ctx,
        "glass",
        "Drink & glass",
        (paint) => {
          const glass = paint.ramp("#d8edf0", 3);
          const liquid = paint.ramp(accent, 4);
          paint.grid.rect(x, y, glassW, glassH, glass[1]);
          paint.grid.rect(x + 1, y + 1, glassW - 2, glassH - 3, liquid[2]);
          paint.grid.rect(x + 1, y + 1, glassW - 2, H * 0.05, glass[2]);
          paint.grid.rect(x + 2, y + 2, 1, glassH - 5, paint.color("#fffaf0"));
          paint.grid.rect(x, y, glassW, 1, paint.color("#fffaf0"));
          paint.grid.rect(x + glassW * 0.65, y - H * 0.1, Math.max(1, W * 0.02), H * 0.22, paint.color("#df8da3"));
          const rng = ctx.rngFor("drink");
          for (let i = 0; i < 4; i++)
            paint.grid.set(x + rng.int(2, Math.max(3, glassW - 2)), y + rng.int(4, Math.max(5, glassH - 4)), paint.color("#fffaf0"));
        },
        { order: 2, color: accent, material: "glass", allowOverlap: true },
      ),
    );
  }
  return components;
}

function buildDecoration(ctx) {
  const W = ctx.width;
  const H = ctx.height;
  const ground = H - 1;
  const kind = ctx.values.decorationStyle || "painting";
  const base = ctx.values.baseColor;
  const accent = ctx.values.accentColor;
  const components = [];
  if (ctx.values.castShadow) components.push(shadowComponent(ctx, { radius: 0.22, order: 0 }));

  if (kind === "painting") {
    const frameW = W * 0.7;
    const frameH = H * 0.6;
    const x = (W - frameW) / 2;
    const y = H * 0.16;
    components.push(
      createComponent(
        ctx,
        "frame",
        "Frame & painting",
        (paint) => {
          paint.grid.rect(x, y, frameW, frameH, paint.color(base));
          paint.grid.rect(x + 2, y + 2, frameW - 4, frameH - 4, paint.color("#a5d5df"));
          paint.grid.rect(x + 3, y + frameH * 0.58, frameW - 6, frameH * 0.4, paint.color("#53785b"));
          paint.grid.triangle(x - 1, y + frameH * 0.62, x + frameW * 0.62, y + frameH * 0.15, x + frameW * 0.3, y + frameH * 0.62, paint.color("#816594"));
          paint.grid.ellipse(x + frameW * 0.72, y + frameH * 0.28, frameW * 0.1, frameH * 0.1, paint.color("#fff0d7"));
          paint.grid.ellipse(x + frameW * 0.4, y + frameH * 0.76, frameW * 0.12, frameH * 0.05, paint.color("#89aa75"));
          paint.grid.outlineRect(x, y, frameW, frameH, paint.color("#714735"));
        },
        { order: 2, color: base, material: "wood", allowOverlap: true },
      ),
    );
  } else if (kind === "sign") {
    const postH = H * 0.5;
    const boardW = W * 0.64;
    const boardH = H * 0.28;
    const x = (W - boardW) / 2;
    const y = ground - postH;
    components.push(
      createComponent(
        ctx,
        "sign",
        "Signpost",
        (paint) => {
          paint.grid.rect(W / 2, y, Math.max(1, W * 0.03), postH, paint.color(base));
          paint.grid.rect(x, y, boardW, boardH, paint.color(accent));
          paint.grid.outlineRect(x, y, boardW, boardH, paint.color(base));
          paint.grid.rect(x + 3, y + boardH * 0.35, boardW - 6, 1, paint.color("#fff0d7"));
          paint.grid.rect(x + 3, y + boardH * 0.6, boardW * 0.6, 1, paint.color("#fff0d7"));
          paint.grid.triangle(x + boardW - 8, y + 2, x + boardW - 2, y + boardH / 2, x + boardW - 8, y + boardH - 2, paint.color(base));
        },
        { order: 2, color: base, material: "wood", allowOverlap: true },
      ),
    );
  } else if (kind === "ornament") {
    const cx = W / 2;
    const cy = H * 0.46;
    components.push(
      createComponent(
        ctx,
        "ornament",
        "Ornament",
        (paint) => {
          const count = Math.max(4, Math.round(ctx.values.partCount));
          const color = paint.ramp(accent, 5);
          for (let i = 0; i < count; i++) {
            const angle = (i / count) * Math.PI * 2;
            paint.grid.ellipse(
              cx + Math.cos(angle) * W * 0.16,
              cy + Math.sin(angle) * H * 0.16,
              W * 0.12,
              H * 0.1,
              color[2],
            );
          }
          paint.grid.ellipse(cx, cy, W * 0.14, H * 0.14, paint.color(base));
          paint.grid.ellipse(cx - 1, cy - 1, W * 0.09, H * 0.09, color[3]);
          paint.grid.set(cx, cy, paint.color("#fffaf0"));
          paint.grid.line(cx, cy - H * 0.3, cx, cy - H * 0.16, paint.color(base));
        },
        { order: 2, color: accent, material: "metal", allowOverlap: true },
      ),
    );
  } else {
    const cx = W / 2;
    const waxH = H * 0.42;
    components.push(
      createComponent(
        ctx,
        "candle",
        "Candle",
        (paint) => {
          paint.grid.rect(cx - W * 0.1, ground - waxH, W * 0.2, waxH, paint.color(base));
          paint.grid.rect(cx - W * 0.1, ground - waxH, 2, waxH, paint.color("#fff0d7"));
          paint.grid.rect(cx - W * 0.12, ground - 2, W * 0.24, 2, paint.color("#5f574f"));
          paint.grid.line(cx, ground - waxH, cx, ground - waxH - H * 0.05, paint.color("#38323b"));
          paint.grid.ellipse(cx, ground - waxH - H * 0.08, W * 0.05, H * 0.07, paint.color("#ffec27"));
          paint.grid.ellipse(cx, ground - waxH - H * 0.075, W * 0.025, H * 0.04, paint.color("#fff0d7"));
          const rng = ctx.rngFor("candle-glow");
          for (let i = 0; i < 6; i++)
            paint.grid.set(cx + rng.int(-W * 0.16, W * 0.16), ground - waxH - rng.int(0, H * 0.2), paint.color("#e1b568"));
        },
        { order: 2, color: base, material: "ceramic", allowOverlap: true },
      ),
    );
  }
  return components;
}

export const LIFESTYLE_TEMPLATES = [
  {
    id: "fruit",
    name: "Fruit",
    category: "food",
    description: "A round fruit with a stem and leaf, ready for a picnic.",
    defaults: { foodStyle: "fruit", baseColor: "#b95162", accentColor: "#e1b568", material: "food", partCount: 1, castShadow: true },
    params: FOOD_PARAMS(),
    build: buildFood,
  },
  {
    id: "meal",
    name: "Meal",
    category: "food",
    description: "A plated meal with rice, vegetables and garnish.",
    defaults: { foodStyle: "meal", baseColor: "#e1b568", accentColor: "#b95162", material: "food", partCount: 1, castShadow: true },
    params: FOOD_PARAMS(),
    build: buildFood,
  },
  {
    id: "dessert",
    name: "Dessert",
    category: "food",
    description: "A layered slice of cake with cream and a cherry.",
    defaults: { foodStyle: "dessert", baseColor: "#a96c50", accentColor: "#df8da3", material: "food", partCount: 1, castShadow: true },
    params: FOOD_PARAMS(),
    build: buildFood,
  },
  {
    id: "drink",
    name: "Drink",
    category: "food",
    description: "A glass of something bright with a straw and bubbles.",
    defaults: { foodStyle: "drink", baseColor: "#d8edf0", accentColor: "#df8da3", material: "glass", partCount: 1, castShadow: true },
    params: FOOD_PARAMS(),
    build: buildFood,
  },
  {
    id: "painting",
    name: "Painting",
    category: "decorations",
    description: "A framed little landscape for an interior wall.",
    defaults: { decorationStyle: "painting", baseColor: "#714735", accentColor: "#e1b568", material: "wood", partCount: 2, castShadow: false },
    params: DECORATION_PARAMS(),
    build: buildDecoration,
  },
  {
    id: "signpost",
    name: "Signpost",
    category: "decorations",
    description: "A wooden sign with a painted arrow.",
    defaults: { decorationStyle: "sign", baseColor: "#78503e", accentColor: "#efd3a3", material: "wood", partCount: 2, castShadow: true },
    params: DECORATION_PARAMS(),
    build: buildDecoration,
  },
  {
    id: "ornament",
    name: "Ornament",
    category: "decorations",
    description: "A festive star-flower ornament for walls and trees.",
    defaults: { decorationStyle: "ornament", baseColor: "#e1b568", accentColor: "#b95162", material: "metal", partCount: 5, castShadow: false },
    params: DECORATION_PARAMS(),
    build: buildDecoration,
  },
  {
    id: "candle",
    name: "Candle",
    category: "decorations",
    description: "A wax candle with a warm flame and floating sparks.",
    defaults: { decorationStyle: "candle", baseColor: "#fff0d7", accentColor: "#e1b568", material: "ceramic", partCount: 1, castShadow: true },
    params: DECORATION_PARAMS(),
    build: buildDecoration,
  },
];

function FOOD_PARAMS() {
  return [
    { key: "foodStyle", label: "Food type", type: "select", options: ["fruit", "meal", "dessert", "drink"], default: "fruit", group: "Food", tier: "basic" },
    { key: "accentColor", label: "Accent color", type: "color", default: "#e1b568", group: "Food", tier: "basic" },
  ];
}

function DECORATION_PARAMS() {
  return [
    { key: "decorationStyle", label: "Decoration type", type: "select", options: ["painting", "sign", "ornament", "candle"], default: "painting", group: "Decoration", tier: "basic" },
    { key: "accentColor", label: "Accent color", type: "color", default: "#e1b568", group: "Decoration", tier: "basic" },
    { key: "partCount", label: "Ornament points", type: "range", min: 3, max: 10, step: 1, default: 5, group: "Decoration", tier: "advanced" },
  ];
}