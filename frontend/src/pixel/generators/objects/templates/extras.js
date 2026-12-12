// Tools, armor and vehicles complete the extended object taxonomy.
import {
  createComponent,
  materialComponent,
  createMask,
  shadowComponent,
} from "./common.js";

function buildTool(ctx) {
  const W = ctx.width;
  const H = ctx.height;
  const kind = ctx.values.toolStyle || "hammer";
  const metal = ctx.values.metalColor || "#c2c3c7";
  const wood = ctx.values.baseColor || "#78503e";
  const components = [];
  if (ctx.values.castShadow) components.push(shadowComponent(ctx, { radius: 0.24, order: 0 }));
  const cx = W / 2;
  const handleTop = H * 0.24;
  const handleBottom = H * 0.92;
  components.push(
    createComponent(
      ctx,
      "handle",
      "Handle",
      (paint) => {
        const ramp = paint.ramp(wood, 5);
        paint.grid.rect(cx - W * 0.035, handleTop, Math.max(2, W * 0.07), handleBottom - handleTop, ramp[2]);
        paint.grid.rect(cx - W * 0.035, handleTop, 1, handleBottom - handleTop, ramp[3]);
        paint.grid.rect(cx + W * 0.035 - 1, handleTop, 1, handleBottom - handleTop, ramp[1]);
        for (let i = 0; i < 5; i++)
          paint.grid.rect(cx - W * 0.02, handleTop + i * H * 0.1, W * 0.04, 1, ramp[i % 2 ? 1 : 3]);
      },
      { order: 2, color: wood, material: "wood", allowOverlap: true },
    ),
  );
  components.push(
    createComponent(
      ctx,
      "head",
      `${kind} head`,
      (paint) => {
        const ramp = paint.ramp(metal, 6);
        if (kind === "wrench") {
          paint.grid.roundedRect(cx - W * 0.22, H * 0.12, W * 0.44, H * 0.11, 2, ramp[2]);
          paint.grid.rect(cx - W * 0.14, H * 0.16, W * 0.28, H * 0.06, -1);
          paint.grid.rect(cx - W * 0.22, H * 0.12, W * 0.44, 1, ramp[5]);
          paint.grid.rect(cx - W * 0.22, H * 0.21, W * 0.44, 1, ramp[0]);
        } else if (kind === "pickaxe") {
          paint.grid.triangle(cx - W * 0.34, H * 0.18, cx + W * 0.34, H * 0.18, cx, H * 0.08, ramp[2]);
          paint.grid.line(cx - W * 0.3, H * 0.16, cx, H * 0.1, ramp[5]);
          paint.grid.line(cx + W * 0.3, H * 0.16, cx, H * 0.1, ramp[1]);
        } else if (kind === "shovel") {
          paint.grid.ellipse(cx, H * 0.2, W * 0.13, H * 0.12, ramp[2]);
          paint.grid.ellipse(cx - 1, H * 0.18, W * 0.07, H * 0.06, ramp[4]);
          paint.grid.rect(cx - W * 0.02, H * 0.28, W * 0.04, H * 0.1, ramp[1]);
        } else {
          paint.grid.roundedRect(cx - W * 0.27, H * 0.11, W * 0.54, H * 0.14, 2, ramp[2]);
          paint.grid.rect(cx - W * 0.27, H * 0.11, W * 0.54, 2, ramp[5]);
          paint.grid.rect(cx - W * 0.27, H * 0.24, W * 0.54, 1, ramp[0]);
          paint.grid.rect(cx - W * 0.05, H * 0.13, W * 0.1, H * 0.1, ramp[3]);
        }
      },
      { order: 3, color: metal, material: "metal", allowOverlap: true },
    ),
  );
  return components;
}

function buildArmor(ctx) {
  const W = ctx.width;
  const H = ctx.height;
  const kind = ctx.values.armorStyle || "helmet";
  const metal = ctx.values.metalColor || "#aebccc";
  const accent = ctx.values.accentColor || "#e1b568";
  const components = [];
  if (ctx.values.castShadow) components.push(shadowComponent(ctx, { radius: 0.24, order: 0 }));
  if (kind === "helmet") {
    components.push(
      materialComponent(
        ctx,
        "helmet",
        "Helmet",
        createMask(ctx, {
          shape: "ellipse",
          cx: W / 2,
          cy: H * 0.48,
          rx: W * 0.3,
          ry: H * 0.28,
        }),
        { order: 2, material: "metal", baseColor: metal, allowOverlap: true },
      ),
    );
    components.push(
      createComponent(
        ctx,
        "visor",
        "Visor & crest",
        (paint) => {
          paint.grid.rect(W * 0.24, H * 0.5, W * 0.52, H * 0.08, paint.color("#1d2b53"));
          paint.grid.rect(W * 0.26, H * 0.51, W * 0.48, 1, paint.color("#a5d5df"));
          paint.grid.triangle(W * 0.4, H * 0.2, W * 0.6, H * 0.2, W * 0.5, H * 0.05, paint.color(accent));
          paint.grid.rect(W * 0.485, H * 0.2, W * 0.03, H * 0.24, paint.color(accent));
        },
        { order: 3, color: accent, material: "metal", allowOverlap: true },
      ),
    );
  } else if (kind === "chestplate") {
    components.push(
      materialComponent(
        ctx,
        "chest",
        "Chestplate",
        createMask(ctx, {
          shape: "polygon",
          points: [
            [W * 0.24, H * 0.18],
            [W * 0.76, H * 0.18],
            [W * 0.68, H * 0.86],
            [W * 0.32, H * 0.86],
          ],
        }),
        { order: 2, material: "metal", baseColor: metal, allowOverlap: true },
      ),
    );
    components.push(
      createComponent(
        ctx,
        "trim",
        "Trim & emblem",
        (paint) => {
          paint.grid.rect(W * 0.34, H * 0.3, W * 0.32, 2, paint.color(accent));
          paint.grid.triangle(W * 0.44, H * 0.42, W * 0.56, H * 0.42, W * 0.5, H * 0.3, paint.color(accent));
          paint.grid.line(W * 0.3, H * 0.72, W * 0.7, H * 0.72, paint.color(accent));
        },
        { order: 3, color: accent, material: "metal", allowOverlap: true },
      ),
    );
  } else if (kind === "gauntlet") {
    components.push(
      materialComponent(
        ctx,
        "gauntlet",
        "Gauntlet",
        createMask(ctx, {
          shape: "capsule",
          x1: W / 2,
          y1: H * 0.22,
          x2: W / 2,
          y2: H * 0.78,
          thickness: W * 0.34,
        }),
        { order: 2, material: "metal", baseColor: metal, allowOverlap: true },
      ),
    );
    components.push(
      createComponent(
        ctx,
        "knuckles",
        "Knuckles",
        (paint) => {
          for (let i = 0; i < 4; i++)
            paint.grid.rect(W * 0.36 + i * W * 0.07, H * 0.66, W * 0.05, H * 0.09, paint.color(accent));
          paint.grid.rect(W * 0.36, H * 0.3, W * 0.28, 2, paint.color(accent));
        },
        { order: 3, color: accent, material: "metal", allowOverlap: true },
      ),
    );
  } else {
    components.push(
      materialComponent(
        ctx,
        "boots",
        "Boots",
        createMask(ctx, {
          shape: "polygon",
          points: [
            [W * 0.26, H * 0.3],
            [W * 0.46, H * 0.3],
            [W * 0.48, H * 0.78],
            [W * 0.7, H * 0.78],
            [W * 0.72, H * 0.9],
            [W * 0.24, H * 0.9],
          ],
        }),
        { order: 2, material: "metal", baseColor: metal, allowOverlap: true },
      ),
    );
    components.push(
      createComponent(
        ctx,
        "straps",
        "Straps",
        (paint) => {
          paint.grid.rect(W * 0.28, H * 0.48, W * 0.2, 2, paint.color(accent));
          paint.grid.rect(W * 0.28, H * 0.62, W * 0.2, 2, paint.color(accent));
        },
        { order: 3, color: accent, material: "leather", allowOverlap: true },
      ),
    );
  }
  return components;
}

function buildVehicle(ctx) {
  const W = ctx.width;
  const H = ctx.height;
  const kind = ctx.values.vehicleStyle || "cart";
  const wood = ctx.values.baseColor || "#78503e";
  const accent = ctx.values.accentColor || "#e1b568";
  const components = [];
  if (ctx.values.castShadow) components.push(shadowComponent(ctx, { radius: 0.34, order: 0 }));
  if (kind === "boat") {
    components.push(
      materialComponent(
        ctx,
        "hull",
        "Hull",
        createMask(ctx, {
          shape: "polygon",
          points: [
            [W * 0.12, H * 0.58],
            [W * 0.88, H * 0.58],
            [W * 0.76, H * 0.84],
            [W * 0.26, H * 0.84],
          ],
        }),
        { order: 2, material: "wood", baseColor: wood, allowOverlap: true },
      ),
    );
    components.push(
      createComponent(
        ctx,
        "sail",
        "Mast & sail",
        (paint) => {
          paint.grid.rect(W * 0.49, H * 0.24, W * 0.02, H * 0.36, paint.color(wood));
          paint.grid.triangle(W * 0.51, H * 0.26, W * 0.7, H * 0.52, W * 0.51, H * 0.54, paint.color("#fff0d7"));
          paint.grid.triangle(W * 0.48, H * 0.3, W * 0.34, H * 0.52, W * 0.48, H * 0.54, paint.color(accent));
        },
        { order: 3, color: accent, material: "fabric", allowOverlap: true },
      ),
    );
  } else if (kind === "airship") {
    components.push(
      createComponent(
        ctx,
        "balloon",
        "Balloon",
        (paint) => {
          paint.grid.ellipse(W * 0.5, H * 0.32, W * 0.34, H * 0.25, paint.color(accent));
          paint.grid.ellipse(W * 0.5, H * 0.32, W * 0.28, H * 0.2, paint.color("#fff0d7"));
          for (let i = 0; i < 4; i++)
            paint.grid.line(W * 0.32 + i * W * 0.12, H * 0.12, W * 0.32 + i * W * 0.12, H * 0.5, paint.color(accent));
        },
        { order: 2, color: accent, material: "fabric", allowOverlap: true },
      ),
    );
    components.push(
      createComponent(
        ctx,
        "gondola",
        "Gondola",
        (paint) => {
          paint.grid.line(W * 0.36, H * 0.5, W * 0.34, H * 0.66, paint.color(wood));
          paint.grid.line(W * 0.64, H * 0.5, W * 0.66, H * 0.66, paint.color(wood));
          paint.grid.rect(W * 0.28, H * 0.64, W * 0.44, H * 0.18, paint.color(wood));
          paint.grid.rect(W * 0.3, H * 0.66, W * 0.4, H * 0.1, paint.color(accent));
          paint.grid.ellipse(W * 0.3, H * 0.84, W * 0.06, H * 0.05, paint.color("#38323b"));
          paint.grid.ellipse(W * 0.7, H * 0.84, W * 0.06, H * 0.05, paint.color("#38323b"));
        },
        { order: 3, color: wood, material: "wood", allowOverlap: true },
      ),
    );
  } else {
    components.push(
      materialComponent(
        ctx,
        "body",
        "Cart body",
        createMask(ctx, {
          shape: "rect",
          x: W * 0.2,
          y: H * 0.42,
          width: W * 0.6,
          height: H * 0.32,
          radius: 2,
        }),
        { order: 2, material: "wood", baseColor: wood, allowOverlap: true },
      ),
    );
    components.push(
      createComponent(
        ctx,
        "wheels",
        "Wheels & cargo",
        (paint) => {
          for (const x of [W * 0.3, W * 0.7]) {
            paint.grid.ellipse(x, H * 0.82, W * 0.11, H * 0.09, paint.color("#38323b"));
            paint.grid.ellipse(x, H * 0.82, W * 0.07, H * 0.06, paint.color(wood));
            paint.grid.ellipse(x, H * 0.82, W * 0.02, H * 0.02, paint.color(accent));
          }
          paint.grid.rect(W * 0.26, H * 0.3, W * 0.48, H * 0.12, paint.color(accent));
          paint.grid.line(W * 0.3, H * 0.36, W * 0.7, H * 0.36, paint.color(wood));
        },
        { order: 3, color: accent, material: "wood", allowOverlap: true },
      ),
    );
  }
  return components;
}

export const EXTRA_TEMPLATES = [
  {
    id: "hammer",
    name: "Hammer",
    category: "tools",
    description: "A workshop hammer with a wooden handle and metal head.",
    defaults: { toolStyle: "hammer", baseColor: "#78503e", metalColor: "#aebccc", material: "wood", partCount: 2, castShadow: true },
    params: TOOL_PARAMS(),
    build: buildTool,
  },
  {
    id: "wrench",
    name: "Wrench",
    category: "tools",
    description: "An adjustable wrench for machinery and repair scenes.",
    defaults: { toolStyle: "wrench", baseColor: "#5f574f", metalColor: "#c2c3c7", material: "metal", partCount: 2 },
    params: TOOL_PARAMS(),
    build: buildTool,
  },
  {
    id: "pickaxe",
    name: "Pickaxe",
    category: "tools",
    description: "A mining pick for caves, mountains and crafting games.",
    defaults: { toolStyle: "pickaxe", baseColor: "#714735", metalColor: "#8b96a8", material: "wood", partCount: 2 },
    params: TOOL_PARAMS(),
    build: buildTool,
  },
  {
    id: "shovel",
    name: "Shovel",
    category: "tools",
    description: "A sturdy shovel for farms, beaches and dig sites.",
    defaults: { toolStyle: "shovel", baseColor: "#78503e", metalColor: "#aebccc", material: "wood", partCount: 2 },
    params: TOOL_PARAMS(),
    build: buildTool,
  },
  {
    id: "helmet",
    name: "Helmet",
    category: "armor",
    description: "A plated helmet with a visor and crest.",
    defaults: { armorStyle: "helmet", metalColor: "#aebccc", accentColor: "#b95162", material: "metal", partCount: 2 },
    params: ARMOR_PARAMS(),
    build: buildArmor,
  },
  {
    id: "chestplate",
    name: "Chestplate",
    category: "armor",
    description: "A reinforced chestpiece for modular armor sets.",
    defaults: { armorStyle: "chestplate", metalColor: "#aebccc", accentColor: "#e1b568", material: "metal", partCount: 2 },
    params: ARMOR_PARAMS(),
    build: buildArmor,
  },
  {
    id: "gauntlet",
    name: "Gauntlet",
    category: "armor",
    description: "An armored glove with bright knuckle plates.",
    defaults: { armorStyle: "gauntlet", metalColor: "#8b96a8", accentColor: "#e1b568", material: "metal", partCount: 2 },
    params: ARMOR_PARAMS(),
    build: buildArmor,
  },
  {
    id: "armored-boots",
    name: "Armored boots",
    category: "armor",
    description: "Heavy boots with leather straps for adventurers.",
    defaults: { armorStyle: "boots", metalColor: "#8b96a8", accentColor: "#78503e", material: "metal", partCount: 2 },
    params: ARMOR_PARAMS(),
    build: buildArmor,
  },
  {
    id: "cart",
    name: "Cart",
    category: "vehicles",
    description: "A wooden hand cart with spoked wheels and cargo.",
    defaults: { vehicleStyle: "cart", baseColor: "#78503e", accentColor: "#e1b568", material: "wood", partCount: 2, castShadow: true },
    params: VEHICLE_PARAMS(),
    build: buildVehicle,
  },
  {
    id: "boat",
    name: "Boat",
    category: "vehicles",
    description: "A small sailboat for coastal and island scenes.",
    defaults: { vehicleStyle: "boat", baseColor: "#714735", accentColor: "#fff0d7", material: "wood", partCount: 2 },
    params: VEHICLE_PARAMS(),
    build: buildVehicle,
  },
  {
    id: "airship",
    name: "Airship",
    category: "vehicles",
    description: "A fantasy airship with a striped balloon and gondola.",
    defaults: { vehicleStyle: "airship", baseColor: "#714735", accentColor: "#b95162", material: "wood", partCount: 2 },
    params: VEHICLE_PARAMS(),
    build: buildVehicle,
  },
];

function TOOL_PARAMS() {
  return [
    { key: "toolStyle", label: "Tool type", type: "select", options: ["hammer", "wrench", "pickaxe", "shovel"], default: "hammer", group: "Tool", tier: "basic" },
    { key: "metalColor", label: "Metal color", type: "color", default: "#aebccc", group: "Tool", tier: "basic" },
  ];
}

function ARMOR_PARAMS() {
  return [
    { key: "armorStyle", label: "Armor piece", type: "select", options: ["helmet", "chestplate", "gauntlet", "boots"], default: "helmet", group: "Armor", tier: "basic" },
    { key: "metalColor", label: "Metal color", type: "color", default: "#aebccc", group: "Armor", tier: "basic" },
    { key: "accentColor", label: "Trim color", type: "color", default: "#e1b568", group: "Armor", tier: "basic" },
  ];
}

function VEHICLE_PARAMS() {
  return [
    { key: "vehicleStyle", label: "Vehicle type", type: "select", options: ["cart", "boat", "airship"], default: "cart", group: "Vehicle", tier: "basic" },
    { key: "accentColor", label: "Accent color", type: "color", default: "#e1b568", group: "Vehicle", tier: "basic" },
  ];
}