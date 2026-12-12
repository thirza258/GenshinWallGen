// Furniture templates with editable component layers.
import {
  createComponent,
  shadowComponent,
} from "./common.js";

function buildFurniture(ctx) {
  const W = ctx.width;
  const H = ctx.height;
  const ground = H - 1;
  const style = ctx.values.furnitureStyle || "table";
  const base = ctx.values.baseColor;
  const accent = ctx.values.accentColor;
  const components = [];
  if (ctx.values.castShadow)
    components.push(shadowComponent(ctx, { radius: style === "bookshelf" ? 0.3 : 0.34, order: 0 }));

  if (style === "table") {
    const topY = Math.round(H * 0.42);
    const width = Math.round(W * 0.72);
    const height = Math.max(2, Math.round(H * 0.09));
    const x = Math.round((W - width) / 2);
    components.push(
      createComponent(
        ctx,
        "tabletop",
        "Tabletop",
        (paint) => {
          const ramp = paint.ramp(base, 5);
          paint.grid.rect(x, topY, width, height, ramp[2]);
          paint.grid.rect(x, topY, width, 1, ramp[4]);
          paint.grid.rect(x, topY + height - 1, width, 1, ramp[1]);
          for (let i = 0; i < Math.round(ctx.values.detail / 16); i++)
            paint.grid.line(x + 2, topY + 2 + (i % Math.max(1, height - 3)), x + width - 3, topY + 2 + (i % Math.max(1, height - 3)), ramp[i % 2 ? 3 : 1]);
          for (const legX of [x + 2, x + width - 3]) {
            paint.grid.rect(legX, topY + height, Math.max(2, W * 0.025), Math.round(H * 0.28), ramp[1]);
            paint.grid.rect(legX, topY + height, 1, Math.round(H * 0.28), ramp[3]);
          }
          if (ctx.values.itemCount > 0) {
            const rng = ctx.rngFor("table-items");
            for (let i = 0; i < Math.round(ctx.values.itemCount); i++) {
              const ix = x + width * (0.2 + rng.float(0, 0.6));
              const iy = topY - Math.max(2, H * 0.06);
              paint.grid.ellipse(ix, iy + 1, Math.max(2, W * 0.025), Math.max(1, H * 0.02), paint.color(accent));
              paint.grid.rect(ix - 1, iy - 2, 2, 3, paint.color("#fff0d7"));
              paint.grid.set(ix, iy - 3, paint.color("#df8da3"));
            }
          }
        },
        { order: 2, color: base, material: "wood", allowOverlap: true },
      ),
    );
  } else if (style === "chair") {
    const seatY = Math.round(H * 0.58);
    const seatW = Math.round(W * 0.5);
    const seatH = Math.max(2, Math.round(H * 0.09));
    const x = Math.round(W * 0.25);
    components.push(
      createComponent(
        ctx,
        "chair",
        "Chair frame",
        (paint) => {
          const ramp = paint.ramp(base, 5);
          paint.grid.rect(x, seatY, seatW, seatH, ramp[2]);
          paint.grid.rect(x, seatY, seatW, 1, ramp[4]);
          paint.grid.rect(x + 1, seatY - Math.round(H * 0.24), Math.max(2, W * 0.045), Math.round(H * 0.25), ramp[1]);
          paint.grid.rect(x + seatW - 3, seatY - Math.round(H * 0.2), Math.max(2, W * 0.04), Math.round(H * 0.21), ramp[1]);
          for (const legX of [x + 2, x + seatW - 4]) {
            paint.grid.rect(legX, seatY + seatH, Math.max(1, W * 0.02), Math.round(H * 0.22), ramp[2]);
            paint.grid.rect(legX, seatY + seatH, 1, Math.round(H * 0.22), ramp[0]);
          }
          paint.grid.rect(x + 2, seatY - Math.round(H * 0.15), seatW - 4, Math.max(2, H * 0.03), ramp[3]);
        },
        { order: 2, color: base, material: "wood", allowOverlap: true },
      ),
    );
    if (ctx.values.ornate) {
      components.push(
        createComponent(
          ctx,
          "cushion",
          "Cushion",
          (paint) => {
            paint.grid.roundedRect(x + 2, seatY - 1, seatW - 4, Math.max(2, seatH), 1, paint.color(accent));
            paint.grid.rect(x + 3, seatY - 1, seatW - 6, 1, paint.color("#fffaf0"));
          },
          { order: 3, color: accent, material: "fabric", allowOverlap: true },
        ),
      );
    }
  } else if (style === "bed") {
    const bedY = Math.round(H * 0.46);
    const bedW = Math.round(W * 0.78);
    const bedH = Math.round(H * 0.32);
    const x = Math.round((W - bedW) / 2);
    components.push(
      createComponent(
        ctx,
        "frame",
        "Bed frame",
        (paint) => {
          const ramp = paint.ramp(base, 5);
          paint.grid.rect(x, bedY, bedW, bedH, ramp[2]);
          paint.grid.rect(x, bedY, bedW, 2, ramp[4]);
          paint.grid.rect(x, bedY + bedH - 2, bedW, 2, ramp[1]);
          paint.grid.rect(x, bedY, Math.max(2, W * 0.035), bedH, ramp[0]);
          paint.grid.rect(x + bedW - Math.max(2, W * 0.035), bedY, Math.max(2, W * 0.035), bedH, ramp[0]);
          paint.grid.rect(x, bedY - Math.round(H * 0.06), bedW, Math.round(H * 0.06), ramp[1]);
        },
        { order: 2, color: base, material: "wood", allowOverlap: true },
      ),
    );
    components.push(
      createComponent(
        ctx,
        "linen",
        "Mattress & linen",
        (paint) => {
          const linen = paint.ramp(accent, 4);
          paint.grid.roundedRect(x + 3, bedY - Math.round(H * 0.05), bedW - 6, Math.round(H * 0.1), 2, linen[3]);
          paint.grid.roundedRect(x + Math.round(bedW * 0.35), bedY - Math.round(H * 0.04), Math.round(bedW * 0.6), Math.round(H * 0.2), 2, paint.color("#fff0d7"));
          paint.grid.rect(x + Math.round(bedW * 0.2), bedY - Math.round(H * 0.035), Math.round(bedW * 0.2), Math.round(H * 0.07), paint.color("#fffaf0"));
          paint.grid.rect(x + Math.round(bedW * 0.38), bedY - 1, Math.round(bedW * 0.56), Math.round(H * 0.06), linen[2]);
        },
        { order: 3, color: accent, material: "fabric", allowOverlap: true },
      ),
    );
  } else if (style === "bookshelf") {
    const shelfX = Math.round(W * 0.18);
    const shelfW = Math.round(W * 0.64);
    const shelfY = Math.round(H * 0.12);
    const shelfH = Math.round(H * 0.78);
    components.push(
      createComponent(
        ctx,
        "shelf",
        "Bookcase",
        (paint) => {
          const ramp = paint.ramp(base, 5);
          paint.grid.rect(shelfX, shelfY, shelfW, shelfH, ramp[1]);
          paint.grid.rect(shelfX + 1, shelfY + 1, shelfW - 2, shelfH - 2, ramp[0]);
          paint.grid.rect(shelfX, shelfY, 1, shelfH, ramp[3]);
          paint.grid.rect(shelfX + shelfW - 1, shelfY, 1, shelfH, ramp[3]);
          const rows = Math.max(2, Math.round(H / 12));
          for (let row = 0; row < rows; row++) {
            const rowY = shelfY + 2 + (row / rows) * (shelfH - 4);
            paint.grid.rect(shelfX + 1, rowY + (shelfH / rows) - 2, shelfW - 2, 1, ramp[3]);
          }
        },
        { order: 2, color: base, material: "wood", allowOverlap: true },
      ),
    );
    components.push(
      createComponent(
        ctx,
        "books",
        "Books",
        (paint) => {
          const rng = ctx.rngFor("books");
          const rows = Math.max(2, Math.round(H / 12));
          const palette = ["#b95162", "#53785b", "#e1b568", "#638fba", "#816594", "#b86e4b"];
          for (let row = 0; row < rows; row++) {
            const rowY = shelfY + 2 + ((row + 1) / rows) * (shelfH - 4);
            let cursor = shelfX + 2;
            while (cursor < shelfX + shelfW - 2) {
              const bw = rng.int(1, Math.max(2, Math.round(W * 0.022)));
              const bh = rng.int(3, Math.max(4, Math.round(H * 0.09)));
              if (cursor + bw > shelfX + shelfW - 2) break;
              paint.grid.rect(cursor, rowY - bh, bw, bh, paint.color(rng.pick(palette)));
              paint.grid.set(cursor, rowY - bh, paint.color("#fff0d7"));
              cursor += bw + (rng.chance(0.25) ? 1 : 0);
            }
          }
        },
        { order: 3, color: "#b95162", material: "paper", allowOverlap: true },
      ),
    );
  } else if (style === "lamp") {
    const cx = W / 2;
    const baseY = ground - 1;
    const lampTop = Math.round(H * 0.22);
    components.push(
      createComponent(
        ctx,
        "stand",
        "Lamp stand",
        (paint) => {
          const ramp = paint.ramp(base, 5);
          paint.grid.rect(cx - Math.max(2, W * 0.04), baseY - 2, Math.max(4, W * 0.08), 2, ramp[1]);
          paint.grid.rect(cx, lampTop, 1, baseY - lampTop, ramp[2]);
          paint.grid.rect(cx, lampTop, 1, baseY - lampTop, ramp[3]);
          paint.grid.rect(cx - Math.max(3, W * 0.09), lampTop - Math.round(H * 0.12), Math.max(6, W * 0.18), Math.round(H * 0.14), paint.color(ctx.values.accentColor));
          paint.grid.rect(cx - Math.max(2, W * 0.07), lampTop - Math.round(H * 0.11), Math.max(4, W * 0.14), Math.round(H * 0.12), paint.color("#fff0d7"));
        },
        { order: 2, color: base, material: "metal", allowOverlap: true },
      ),
    );
    components.push(
      createComponent(
        ctx,
        "glow",
        "Lamp glow",
        (paint) => {
          const rng = ctx.rngFor("glow");
          for (let i = 0; i < 12; i++) {
            const x = cx + rng.int(-W * 0.14, W * 0.14);
            const y = lampTop + rng.int(-H * 0.1, H * 0.02);
            paint.grid.set(x, y, paint.color(rng.chance(0.5) ? "#e1b568" : "#fff0d7"));
          }
        },
        { order: 3, color: "#e1b568", material: "energy", allowOverlap: true },
      ),
    );
  }
  return components;
}

export const FURNITURE_TEMPLATES = [
  {
    id: "table",
    name: "Table",
    category: "furniture",
    description: "A simple wooden table with a few little objects on top.",
    defaults: { furnitureStyle: "table", baseColor: "#78503e", accentColor: "#df8da3", material: "wood", itemCount: 2, partCount: 2 },
    params: FURNITURE_PARAMS(),
    build: buildFurniture,
  },
  {
    id: "chair",
    name: "Chair",
    category: "furniture",
    description: "A cosy wooden chair with an optional cushion.",
    defaults: { furnitureStyle: "chair", baseColor: "#78503e", accentColor: "#df8da3", material: "wood", ornate: true, partCount: 2 },
    params: FURNITURE_PARAMS(),
    build: buildFurniture,
  },
  {
    id: "bed",
    name: "Bed",
    category: "furniture",
    description: "A framed bed with a thick mattress and folded linen.",
    defaults: { furnitureStyle: "bed", baseColor: "#78503e", accentColor: "#816594", material: "wood", partCount: 2 },
    params: FURNITURE_PARAMS(),
    build: buildFurniture,
  },
  {
    id: "bookshelf",
    name: "Bookshelf",
    category: "furniture",
    description: "A tall case packed with colourful books.",
    defaults: { furnitureStyle: "bookshelf", baseColor: "#714735", accentColor: "#e1b568", material: "wood", partCount: 2 },
    params: FURNITURE_PARAMS(),
    build: buildFurniture,
  },
  {
    id: "floor-lamp",
    name: "Floor lamp",
    category: "furniture",
    description: "A slender lamp with a warm, emissive shade.",
    defaults: { furnitureStyle: "lamp", baseColor: "#5f574f", accentColor: "#e1b568", material: "metal", castShadow: false, partCount: 2 },
    params: FURNITURE_PARAMS(),
    build: buildFurniture,
  },
];

function FURNITURE_PARAMS() {
  return [
    { key: "furnitureStyle", label: "Furniture type", type: "select", options: ["table", "chair", "bed", "bookshelf", "lamp"], default: "table", group: "Furniture", tier: "basic" },
    { key: "accentColor", label: "Accent / fabric", type: "color", default: "#df8da3", group: "Furniture", tier: "basic" },
    { key: "itemCount", label: "Table objects", type: "range", min: 0, max: 6, step: 1, default: 2, group: "Furniture", tier: "advanced" },
    { key: "ornate", label: "Add cushion", type: "boolean", default: true, group: "Furniture", tier: "advanced" },
  ];
}