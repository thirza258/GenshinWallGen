// Buildings: cottages, towers, castles, shops and modular walls.
import { Grid } from "../../core/pixels.js";
import { unionMasks } from "../geometry.js";
import {
  createComponent,
  materialComponent,
  shadowComponent,
} from "./common.js";

function rectMask(width, height, x, y, w, h, radius = 0) {
  const grid = new Grid(width, height, 0);
  if (radius) grid.roundedRect(x, y, w, h, radius, 1);
  else grid.rect(x, y, w, h, 1);
  return grid.mask((value) => value > 0);
}

function triangleMask(width, height, points) {
  const grid = new Grid(width, height, 0);
  grid.polygon(points, 1);
  return grid.mask((value) => value > 0);
}

function buildBuilding(ctx) {
  const W = ctx.width;
  const H = ctx.height;
  const ground = H - 1;
  const style = ctx.values.buildingStyle || "cottage";
  const floors = Math.max(1, Math.round(ctx.values.floors));
  const wallColor = ctx.values.wallColor;
  const roofColor = ctx.values.roofColor;
  const trimColor = paintColor(ctx, ctx.values.doorColor || "#78503e");
  const windowColor = ctx.values.windowGlow;
  const components = [];
  if (ctx.values.castShadow)
    components.push(shadowComponent(ctx, { radius: style === "tower" ? 0.24 : 0.36, order: 0 }));

  const wallWidth = Math.round(
    W * (style === "tower" ? 0.34 : style === "wall" ? 0.9 : style === "castle" ? 0.78 : 0.7),
  );
  const wallHeight = Math.round(
    H * (style === "tower" ? 0.68 : style === "wall" ? 0.24 : style === "castle" ? 0.58 : 0.55),
  );
  const wallX = Math.round((W - wallWidth) / 2);
  const wallY = ground - wallHeight;
  let wallMask = rectMask(W, H, wallX, wallY, wallWidth, wallHeight, style === "tower" ? 3 : 1);
  if (style === "castle") {
    const towerWidth = Math.round(W * 0.2);
    wallMask = unionMasks(
      wallMask,
      rectMask(W, H, wallX - towerWidth * 0.45, ground - wallHeight * 1.12, towerWidth, wallHeight * 1.12, 2),
      rectMask(W, H, wallX + wallWidth - towerWidth * 0.55, ground - wallHeight * 1.12, towerWidth, wallHeight * 1.12, 2),
    );
  }
  components.push(
    materialComponent(ctx, "walls", "Walls", wallMask, {
      order: 2,
      baseColor: wallColor,
      material: ctx.values.material === "wood" ? "stone" : ctx.values.material,
      allowOverlap: true,
    }),
  );

  // Roof, battlements or tower cap.
  if (style === "wall") {
    components.push(
      createComponent(
        ctx,
        "battlements",
        "Battlements",
        (paint) => {
          const step = Math.max(3, Math.round(W * 0.05));
          for (let x = wallX; x < wallX + wallWidth; x += step) {
            paint.grid.rect(x, wallY - Math.max(2, H * 0.06), Math.max(2, step - 2), Math.max(2, H * 0.07), paint.color(wallColor));
          }
          paint.grid.rect(wallX, wallY, wallWidth, 1, paint.color(roofColor));
        },
        { order: 3, color: wallColor, material: "stone", allowOverlap: true },
      ),
    );
  } else if (style === "tower") {
    const roofMask = triangleMask(W, H, [
      [wallX - W * 0.06, wallY],
      [wallX + wallWidth + W * 0.06, wallY],
      [W / 2, wallY - H * 0.28],
    ]);
    components.push(
      materialComponent(ctx, "roof", "Tower roof", roofMask, {
        order: 3,
        baseColor: roofColor,
        material: "stone",
        allowOverlap: true,
      }),
    );
  } else if (style === "castle") {
    components.push(
      createComponent(
        ctx,
        "crenellations",
        "Crenellations",
        (paint) => {
          for (let x = wallX; x < wallX + wallWidth; x += Math.max(3, W * 0.06))
            paint.grid.rect(x, wallY - 2, Math.max(2, W * 0.035), 3, paint.color(wallColor));
          for (const side of [-1, 1]) {
            const tx = side < 0 ? wallX - W * 0.09 : wallX + wallWidth - W * 0.09;
            paint.grid.triangle(
              tx,
              wallY - wallHeight * 0.12,
              tx + W * 0.18,
              wallY - wallHeight * 0.12,
              tx + W * 0.09,
              wallY - wallHeight * 0.34,
              paint.color(roofColor),
            );
          }
          paint.grid.rect(W / 2 - W * 0.06, wallY + wallHeight * 0.2, W * 0.12, wallHeight * 0.4, paint.color("#38323b"));
        },
        { order: 3, color: wallColor, material: "stone", allowOverlap: true },
      ),
    );
  } else {
    const roofHeight = Math.round(H * (0.16 + ctx.values.roofPitch / 500));
    const roofMask = triangleMask(W, H, [
      [wallX - Math.round(W * 0.05), wallY],
      [wallX + wallWidth + Math.round(W * 0.05), wallY],
      [Math.round(W / 2), Math.max(0, wallY - roofHeight)],
    ]);
    components.push(
      materialComponent(ctx, "roof", "Roof", roofMask, {
        order: 3,
        baseColor: roofColor,
        material: "ceramic",
        allowOverlap: true,
      }),
    );
    if (style === "shop") {
      components.push(
        createComponent(
          ctx,
          "awning",
          "Awning",
          (paint) => {
            const awningY = wallY + Math.round(wallHeight * 0.22);
            const count = 6;
            for (let i = 0; i < count; i++)
              paint.grid.rect(
                wallX - W * 0.04 + (i / count) * wallWidth * 1.08,
                awningY,
                Math.ceil(wallWidth * 1.08 / count),
                Math.max(2, H * 0.06),
                paint.color(i % 2 ? roofColor : "#fff0d7"),
              );
            paint.grid.rect(wallX - W * 0.04, awningY + Math.max(2, H * 0.06), wallWidth * 1.08, 1, paint.color("#78503e"));
          },
          { order: 4, color: roofColor, material: "fabric", allowOverlap: true },
        ),
      );
    }
  }

  // Chimney and smoke.
  if (ctx.values.chimney && style !== "wall") {
    components.push(
      createComponent(
        ctx,
        "chimney",
        "Chimney",
        (paint) => {
          const x = wallX + wallWidth * 0.72;
          const y = wallY - Math.round(H * 0.2);
          paint.grid.rect(x, y, Math.max(2, W * 0.07), Math.round(H * 0.24), paint.color(wallColor));
          paint.grid.rect(x - 1, y - 1, Math.max(4, W * 0.09), 2, paint.color(roofColor));
          if (ctx.values.weathering > 30) {
            const rng = ctx.rngFor("smoke");
            for (let i = 0; i < 5; i++)
              paint.grid.ellipse(
                x + W * 0.03 + rng.int(-2, 2) + i * W * 0.01,
                y - i * Math.max(2, H * 0.04),
                Math.max(1, W * 0.015) + i * 0.4,
                Math.max(1, H * 0.01) + i * 0.3,
                paint.color("#d6dae0"),
              );
          }
        },
        { order: 5, color: wallColor, material: "stone", allowOverlap: true },
      ),
    );
  }

  // Windows on each floor.
  const windowCount = style === "wall" ? 0 : style === "tower" ? 2 : 2 + floors;
  if (windowCount > 0) {
    components.push(
      createComponent(
        ctx,
        "windows",
        "Windows",
        (paint) => {
          const rng = ctx.rngFor("windows");
          const cols = style === "tower" ? 1 : Math.min(3, 1 + Math.ceil(wallWidth / (W * 0.22)));
          for (let i = 0; i < windowCount; i++) {
            const col = i % cols;
            const row = Math.floor(i / cols);
            const ww = Math.max(2, Math.round(wallWidth * (style === "tower" ? 0.28 : 0.14)));
            const wh = Math.max(2, Math.round(wallHeight * (style === "shop" ? 0.16 : 0.14)));
            const wx = wallX + ((col + 0.7) / (cols + 0.2)) * wallWidth;
            const wy = wallY + Math.round(wallHeight * 0.18) + row * Math.max(wh + 2, wallHeight / Math.max(2, floors + 1));
            if (wy + wh > ground - wallHeight * 0.18) continue;
            paint.grid.rect(wx - 1, wy - 1, ww + 2, wh + 2, paint.color(trimColor));
            const lit = rng.chance(0.72);
            paint.grid.rect(wx, wy, ww, wh, paint.color(lit ? windowColor : "#38445f"));
            paint.grid.rect(wx, wy, ww, 1, paint.color(lit ? "#fff0d7" : "#638fba"));
            paint.grid.rect(wx + Math.floor(ww / 2), wy, 1, wh, paint.color(trimColor));
            if (ctx.values.detail > 55)
              paint.grid.set(wx + 1, wy + wh - 1, paint.color(lit ? "#fffaf0" : "#aebccc"));
          }
        },
        { order: 6, color: windowColor, material: "glass", allowOverlap: true },
      ),
    );
  }

  // Door.
  if (style !== "wall") {
    components.push(
      createComponent(
        ctx,
        "door",
        "Door",
        (paint) => {
          const doorW = Math.max(3, Math.round(wallWidth * 0.16));
          const doorH = Math.max(4, Math.round(wallHeight * 0.28));
          const dx = W / 2 - doorW / 2;
          const dy = ground - doorH;
          paint.grid.roundedRect(dx - 1, dy - 1, doorW + 2, doorH + 1, 2, paint.color(trimColor));
          paint.grid.roundedRect(dx, dy, doorW, doorH, 2, paint.color(ctx.values.doorColor));
          paint.grid.rect(dx + doorW - 2, dy + doorH * 0.55, 1, 1, paint.color("#e1b568"));
          paint.grid.rect(dx + 1, dy + 1, 1, doorH - 2, paint.color("#a57c5b"));
        },
        { order: 7, color: ctx.values.doorColor, material: "wood", allowOverlap: true },
      ),
    );
  }

  // Signs, weathering, ivy.
  if (style === "shop") {
    components.push(
      createComponent(
        ctx,
        "sign",
        "Shop sign",
        (paint) => {
          const sx = wallX + wallWidth + Math.round(W * 0.02);
          const sy = wallY + Math.round(wallHeight * 0.16);
          paint.grid.rect(sx, sy, 1, Math.max(4, wallHeight * 0.28), paint.color(trimColor));
          paint.grid.rect(sx + 1, sy + 1, Math.max(5, W * 0.12), Math.max(4, H * 0.1), paint.color(trimColor));
          paint.grid.rect(sx + 2, sy + 2, Math.max(3, W * 0.1), Math.max(2, H * 0.085), paint.color(ctx.values.accentColor));
          paint.grid.set(sx + 3, sy + 3, paint.color("#fffaf0"));
        },
        { order: 8, color: trimColor, material: "wood", allowOverlap: true },
      ),
    );
  }
  if (ctx.values.weathering > 20) {
    components.push(
      createComponent(
        ctx,
        "weathering",
        "Weathering & ivy",
        (paint) => {
          const rng = ctx.rngFor("weathering");
          const ivy = paint.ramp("#53785b", 4);
          for (let i = 0; i < Math.round(ctx.values.weathering / 8); i++) {
            const x = rng.int(wallX, wallX + wallWidth);
            const y = rng.int(wallY + wallHeight * 0.3, ground - 2);
            paint.grid.set(x, y, rng.chance(0.6) ? ivy[2] : ivy[1]);
            if (rng.chance(0.4)) paint.grid.set(x + 1, y - 1, ivy[3]);
          }
          for (let i = 0; i < Math.round(ctx.values.weathering / 16); i++)
            paint.grid.line(
              rng.int(wallX, wallX + wallWidth),
              rng.int(wallY + 2, ground - 2),
              rng.int(wallX, wallX + wallWidth),
              rng.int(wallY + 2, ground - 2),
              paint.color("#5d6578"),
            );
        },
        { order: 9, color: "#53785b", material: "organic", allowOverlap: true },
      ),
    );
  }
  return components;
}

function paintColor(ctx, hex) {
  return ctx.palette.hexes[ctx.palette.nearest(hex)] || hex;
}

export const BUILDING_TEMPLATES = [
  {
    id: "cottage",
    name: "Cottage",
    category: "buildings",
    description: "A warm plaster cottage with a pitched roof and glowing windows.",
    defaults: { buildingStyle: "cottage", wallColor: "#efd3a3", roofColor: "#b95162", doorColor: "#78503e", windowGlow: "#e1b568", material: "ceramic", partCount: 6 },
    params: [
      { key: "buildingStyle", label: "Building style", type: "select", options: ["cottage", "tower", "castle", "shop", "wall"], default: "cottage", group: "Building", tier: "basic" },
      { key: "floors", label: "Floors", type: "range", min: 1, max: 5, step: 1, default: 2, group: "Building", tier: "basic" },
      { key: "wallColor", label: "Wall color", type: "color", default: "#efd3a3", group: "Building", tier: "basic" },
      { key: "roofColor", label: "Roof color", type: "color", default: "#b95162", group: "Building", tier: "basic" },
      { key: "doorColor", label: "Door color", type: "color", default: "#78503e", group: "Building", tier: "advanced" },
      { key: "windowGlow", label: "Window glow", type: "color", default: "#e1b568", group: "Building", tier: "advanced" },
      { key: "roofPitch", label: "Roof pitch", type: "range", min: 10, max: 100, step: 1, default: 45, group: "Building", tier: "advanced" },
      { key: "chimney", label: "Chimney", type: "boolean", default: true, group: "Building", tier: "advanced" },
      { key: "weathering", label: "Weathering", type: "range", min: 0, max: 100, step: 1, default: 30, group: "Building", tier: "advanced" },
    ],
    build: buildBuilding,
  },
  {
    id: "tower",
    name: "Tower",
    category: "buildings",
    description: "A tall stone tower with a conical cap and narrow windows.",
    defaults: { buildingStyle: "tower", wallColor: "#aebccc", roofColor: "#816594", doorColor: "#5d6578", windowGlow: "#e1b568", material: "stone", floors: 3, partCount: 6 },
    params: BUILDING_PARAMS(),
    build: buildBuilding,
  },
  {
    id: "castle",
    name: "Castle",
    category: "buildings",
    description: "A fortified central keep with two towers and crenellations.",
    defaults: { buildingStyle: "castle", wallColor: "#aebccc", roofColor: "#38445f", doorColor: "#5d6578", windowGlow: "#e1b568", material: "stone", floors: 2, partCount: 8 },
    params: BUILDING_PARAMS(),
    build: buildBuilding,
  },
  {
    id: "shop",
    name: "Shop",
    category: "buildings",
    description: "A storefront with a striped awning and a hanging sign.",
    defaults: { buildingStyle: "shop", wallColor: "#fff0d7", roofColor: "#df8da3", doorColor: "#78503e", windowGlow: "#f6d0ae", accentColor: "#e1b568", material: "ceramic", partCount: 7 },
    params: BUILDING_PARAMS(),
    build: buildBuilding,
  },
  {
    id: "stone-wall",
    name: "Stone wall",
    category: "buildings",
    description: "A low battlemented wall for paths, gardens and fortifications.",
    defaults: { buildingStyle: "wall", wallColor: "#aebccc", roofColor: "#5d6578", doorColor: "#5d6578", windowGlow: "#a5d5df", material: "stone", partCount: 3 },
    params: BUILDING_PARAMS(),
    build: buildBuilding,
  },
];

function BUILDING_PARAMS() {
  return [
    { key: "buildingStyle", label: "Building style", type: "select", options: ["cottage", "tower", "castle", "shop", "wall"], default: "cottage", group: "Building", tier: "basic" },
    { key: "floors", label: "Floors", type: "range", min: 1, max: 5, step: 1, default: 2, group: "Building", tier: "basic" },
    { key: "wallColor", label: "Wall color", type: "color", default: "#efd3a3", group: "Building", tier: "basic" },
    { key: "roofColor", label: "Roof color", type: "color", default: "#b95162", group: "Building", tier: "basic" },
    { key: "doorColor", label: "Door color", type: "color", default: "#78503e", group: "Building", tier: "advanced" },
    { key: "windowGlow", label: "Window glow", type: "color", default: "#e1b568", group: "Building", tier: "advanced" },
    { key: "roofPitch", label: "Roof pitch", type: "range", min: 10, max: 100, step: 1, default: 45, group: "Building", tier: "advanced" },
    { key: "chimney", label: "Chimney", type: "boolean", default: true, group: "Building", tier: "advanced" },
    { key: "weathering", label: "Weathering", type: "range", min: 0, max: 100, step: 1, default: 30, group: "Building", tier: "advanced" },
  ];
}