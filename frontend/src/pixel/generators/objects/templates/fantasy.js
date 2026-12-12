// Fantasy props and weapons.
import {
  createComponent,
  createMask,
  materialComponent,
  shadowComponent,
  drawSphericalComponent,
} from "./common.js";

function buildCrystal(ctx) {
  const W = ctx.width;
  const H = ctx.height;
  const ground = H - 1;
  const color = ctx.values.gemColor || ctx.values.baseColor;
  const components = [];
  if (ctx.values.castShadow) components.push(shadowComponent(ctx, { radius: 0.26, order: 0 }));
  const baseMask = createMask(ctx, {
    shape: "blob",
    cx: W / 2,
    cy: ground - H * 0.08,
    rx: W * 0.32,
    ry: H * 0.1,
    jitter: 0.12,
    lobes: 7,
    seed: ctx.seed,
  });
  components.push(
    materialComponent(ctx, "base", "Rock base", baseMask, {
      order: 1,
      material: "stone",
      baseColor: "#5d6578",
      allowOverlap: true,
    }),
  );
  components.push(
    createComponent(
      ctx,
      "crystals",
      "Crystal cluster",
      (paint) => {
        const rng = ctx.rngFor("crystals");
        const ramp = paint.ramp(color, 6);
        const count = Math.max(2, Math.round(ctx.values.partCount));
        for (let i = 0; i < count; i++) {
          const x = W / 2 + ((i - (count - 1) / 2) * W * 0.15) + rng.float(-W * 0.03, W * 0.03);
          const height = H * (0.28 + rng.float(0, 0.32));
          const width = Math.max(2, W * rng.float(0.06, 0.11));
          const y = ground - H * 0.12 - rng.float(0, H * 0.04);
          paint.grid.triangle(x - width, y, x + width, y, x + rng.float(-1, 1), y - height, ramp[2]);
          paint.grid.triangle(x - width * 0.4, y, x, y, x, y - height * 0.88, ramp[4]);
          paint.grid.polygon(
            [
              [x - width, y],
              [x - width * 0.2, y - height * 0.6],
              [x, y - height],
              [x, y],
            ],
            ramp[1],
          );
          paint.grid.set(x, y - height, paint.color("#fffaf0"));
          if (ctx.values.emissionIntensity > 0) {
            for (let s = 0; s < 3; s++)
              paint.grid.set(
                x + rng.int(-width, width),
                y - rng.int(0, height),
                paint.color(ctx.values.emissionColor),
              );
          }
        }
      },
      { order: 2, color, material: "crystal", allowOverlap: true },
    ),
  );
  return components;
}

function buildChest(ctx) {
  const W = ctx.width;
  const H = ctx.height;
  const ground = H - 1;
  const open = !!ctx.values.open;
  const width = Math.round(W * 0.62);
  const height = Math.round(H * 0.38);
  const x = Math.round((W - width) / 2);
  const y = ground - height;
  const bodyMask = createMask(ctx, {
    shape: "rect",
    x,
    y: y + Math.round(height * 0.24),
    width,
    height: Math.round(height * 0.76),
    radius: 2,
  });
  const lidMask = createMask(ctx, {
    shape: "ellipse",
    cx: W / 2,
    cy: open ? y - height * 0.08 : y + height * 0.24,
    rx: width / 2,
    ry: height * 0.26,
  });
  const components = [];
  if (ctx.values.castShadow) components.push(shadowComponent(ctx, { radius: 0.3, order: 0 }));
  components.push(
    materialComponent(ctx, "body", "Chest body", bodyMask, {
      order: 2,
      material: "wood",
      baseColor: "#78503e",
      allowOverlap: true,
    }),
  );
  components.push(
    materialComponent(ctx, "lid", open ? "Open lid" : "Lid", lidMask, {
      order: open ? 1 : 4,
      material: "wood",
      baseColor: "#a57c5b",
      allowOverlap: true,
    }),
  );
  components.push(
    createComponent(
      ctx,
      "fittings",
      "Metal bands & lock",
      (paint) => {
        const metal = paint.ramp("#e1b568", 5);
        paint.grid.rect(x, y + height * 0.24, width, 2, metal[2]);
        paint.grid.rect(x, y + height * 0.24, width, 1, metal[4]);
        for (const bx of [x + width * 0.16, x + width * 0.78])
          paint.grid.rect(bx, y + height * 0.18, Math.max(1, W * 0.022), height * 0.82, metal[1]);
        paint.grid.rect(W / 2 - 2, y + height * 0.28, 5, Math.max(3, height * 0.2), metal[2]);
        paint.grid.rect(W / 2 - 1, y + height * 0.34, 2, 2, paint.color("#38323b"));
        paint.grid.rect(x, y + height * 0.9, width, 1, metal[1]);
      },
      { order: 3, color: "#e1b568", material: "metal", allowOverlap: true },
    ),
  );
  if (open) {
    components.push(
      createComponent(
        ctx,
        "treasure-glow",
        "Treasure glow",
        (paint) => {
          const rng = ctx.rngFor("treasure");
          for (let i = 0; i < Math.round(ctx.values.itemCount) * 5; i++)
            paint.grid.set(
              x + rng.int(Math.round(width * 0.15), Math.round(width * 0.85)),
              y + rng.int(Math.round(height * 0.3), Math.round(height * 0.68)),
              paint.color(rng.chance(0.5) ? "#ffec27" : "#e1b568"),
            );
        },
        { order: 5, color: "#ffec27", material: "energy", allowOverlap: true },
      ),
    );
  }
  return components;
}

function buildPotion(ctx) {
  const W = ctx.width;
  const H = ctx.height;
  const ground = H - 1;
  const liquid = ctx.values.accentColor;
  const bottleMask = createMask(ctx, {
    shape: "polygon",
    points: [
      [W * 0.4, H * 0.2],
      [W * 0.6, H * 0.2],
      [W * 0.6, H * 0.36],
      [W * 0.78, H * 0.62],
      [W * 0.72, ground],
      [W * 0.28, ground],
      [W * 0.22, H * 0.62],
      [W * 0.4, H * 0.36],
    ],
  });
  const components = [];
  if (ctx.values.castShadow) components.push(shadowComponent(ctx, { radius: 0.2, order: 0 }));
  components.push(
    materialComponent(ctx, "bottle", "Glass bottle", bottleMask, {
      order: 2,
      material: "glass",
      baseColor: "#d8edf0",
      opacity: 82,
      allowOverlap: true,
    }),
  );
  components.push(
    createComponent(
      ctx,
      "liquid",
      "Liquid",
      (paint) => {
        const ramp = paint.ramp(liquid, 5);
        const top = H * 0.52;
        paint.grid.ellipse(W / 2, top + H * 0.16, W * 0.2, H * 0.2, ramp[2]);
        paint.grid.rect(W * 0.3, top, W * 0.4, H * 0.46, ramp[2]);
        paint.grid.ellipse(W / 2, top, W * 0.2, H * 0.05, ramp[3]);
        paint.grid.ellipse(W / 2, H * 0.88, W * 0.18, H * 0.04, ramp[1]);
        const rng = ctx.rngFor("potion-bubbles");
        for (let i = 0; i < 5; i++)
          paint.grid.set(W / 2 + rng.int(-W * 0.1, W * 0.1), H * 0.6 + rng.int(0, H * 0.25), paint.color("#fffaf0"));
        paint.grid.applyMask(bottleMask, "intersect");
      },
      { order: 3, color: liquid, material: "glass", allowOverlap: true },
    ),
  );
  components.push(
    createComponent(
      ctx,
      "cork",
      "Cork & label",
      (paint) => {
        paint.grid.rect(W / 2 - W * 0.07, H * 0.14, W * 0.14, H * 0.08, paint.color("#a57c5b"));
        paint.grid.rect(W / 2 - W * 0.07, H * 0.15, W * 0.03, H * 0.06, paint.color("#dc9b72"));
        paint.grid.rect(W / 2 - W * 0.13, H * 0.66, W * 0.26, H * 0.12, paint.color("#fff0d7"));
        paint.grid.rect(W / 2 - W * 0.1, H * 0.68, W * 0.2, 1, paint.color("#df8da3"));
        paint.grid.set(W / 2, H * 0.71, paint.color(liquid));
      },
      { order: 4, color: "#a57c5b", material: "paper", allowOverlap: true },
    ),
  );
  return components;
}

function buildOrb(ctx) {
  const W = ctx.width;
  const H = ctx.height;
  const color = ctx.values.gemColor || ctx.values.accentColor;
  const components = [];
  if (ctx.values.castShadow) components.push(shadowComponent(ctx, { radius: 0.24, order: 0 }));
  const pedestal = createMask(ctx, {
    shape: "rect",
    x: W * 0.32,
    y: H * 0.62,
    width: W * 0.36,
    height: H * 0.34,
    radius: 2,
  });
  components.push(
    materialComponent(ctx, "pedestal", "Pedestal", pedestal, {
      order: 1,
      material: "stone",
      baseColor: "#5d6578",
      allowOverlap: true,
    }),
  );
  components.push(
    createComponent(
      ctx,
      "orb",
      "Orb",
      (paint) => {
        drawSphericalComponent(paint, W / 2, H * 0.42, W * 0.22, H * 0.22, color, { material: "glass" });
        const rng = ctx.rngFor("orb");
        for (let i = 0; i < 8; i++)
          paint.grid.set(
            W / 2 + rng.int(-W * 0.16, W * 0.16),
            H * 0.42 + rng.int(-H * 0.16, H * 0.16),
            paint.color(i % 2 ? "#fffaf0" : ctx.values.emissionColor),
          );
        paint.grid.ellipseOutline(W / 2, H * 0.42, W * 0.22, H * 0.22, paint.color(ctx.values.accentColor));
      },
      { order: 2, color, material: "crystal", allowOverlap: true },
    ),
  );
  return components;
}

function buildSword(ctx) {
  const W = ctx.width;
  const H = ctx.height;
  const cx = W / 2;
  const bladeColor = ctx.values.metalColor || ctx.values.baseColor;
  const components = [];
  components.push(
    createComponent(
      ctx,
      "blade",
      "Blade",
      (paint) => {
        const ramp = paint.ramp(bladeColor, 6);
        const tip = H * 0.06;
        const guardY = H * 0.72;
        paint.grid.triangle(cx - W * 0.08, guardY, cx + W * 0.08, guardY, cx, tip, ramp[2]);
        paint.grid.triangle(cx - W * 0.08, guardY, cx, guardY, cx, tip, ramp[1]);
        paint.grid.line(cx - 1, tip + 2, cx - 1, guardY - 2, ramp[4]);
        paint.grid.line(cx + 1, tip + 3, cx + 1, guardY - 2, ramp[0]);
        paint.grid.set(cx, tip, paint.color("#fffaf0"));
      },
      { order: 2, color: bladeColor, material: "metal", allowOverlap: true },
    ),
  );
  components.push(
    createComponent(
      ctx,
      "hilt",
      "Guard, grip & gem",
      (paint) => {
        const metal = paint.ramp(ctx.values.accentColor, 5);
        const wood = paint.ramp("#4b332a", 4);
        paint.grid.rect(cx - W * 0.2, H * 0.72, W * 0.4, Math.max(2, H * 0.035), metal[2]);
        paint.grid.rect(cx - W * 0.2, H * 0.72, W * 0.4, 1, metal[4]);
        paint.grid.rect(cx - W * 0.035, H * 0.755, W * 0.07, H * 0.14, wood[2]);
        for (let i = 0; i < 4; i++)
          paint.grid.rect(cx - W * 0.03, H * 0.77 + i * H * 0.03, W * 0.06, 1, wood[1]);
        paint.grid.ellipse(cx, H * 0.9, W * 0.05, H * 0.035, metal[2]);
        paint.grid.set(cx, H * 0.72, paint.color(ctx.values.gemColor));
      },
      { order: 3, color: ctx.values.accentColor, material: "metal", allowOverlap: true },
    ),
  );
  return components;
}

function buildBow(ctx) {
  const W = ctx.width;
  const H = ctx.height;
  const cx = W / 2;
  const components = [];
  components.push(
    createComponent(
      ctx,
      "limb",
      "Bow limb",
      (paint) => {
        const ramp = paint.ramp(ctx.values.baseColor, 5);
        const top = H * 0.08;
        const bottom = H * 0.92;
        for (let y = top; y <= bottom; y++) {
          const t = (y - top) / (bottom - top);
          const bend = Math.sin(t * Math.PI) * W * 0.22;
          paint.grid.rect(cx - bend, y, Math.max(1, W * 0.035), 1, ramp[2]);
          paint.grid.set(cx - bend, y, ramp[3]);
          paint.grid.set(cx - bend + Math.max(1, W * 0.03), y, ramp[1]);
        }
        paint.grid.rect(cx - W * 0.02, H * 0.44, W * 0.06, H * 0.12, paint.color(ctx.values.accentColor));
        paint.grid.line(cx, top, cx, bottom, paint.color("#d6dae0"));
        paint.grid.line(cx + 1, H * 0.3, cx + 1, H * 0.7, paint.color("#aebccc"));
        if (ctx.values.itemCount > 0) {
          paint.grid.line(cx + W * 0.02, H * 0.5, cx + W * 0.3, H * 0.5, paint.color("#78503e"));
          paint.grid.triangle(cx + W * 0.3, H * 0.47, cx + W * 0.3, H * 0.53, cx + W * 0.38, H * 0.5, paint.color("#c2c3c7"));
        }
      },
      { order: 2, color: ctx.values.baseColor, material: "wood", allowOverlap: true },
    ),
  );
  return components;
}

function buildStaff(ctx) {
  const W = ctx.width;
  const H = ctx.height;
  const cx = W / 2;
  const component = createComponent(
    ctx,
    "staff",
    "Staff & crystal",
    (paint) => {
      const wood = paint.ramp(ctx.values.baseColor, 5);
      const crystal = paint.ramp(ctx.values.gemColor || ctx.values.accentColor, 5);
      paint.grid.rect(cx - 1, H * 0.15, Math.max(1, W * 0.035), H * 0.82, wood[2]);
      paint.grid.rect(cx - 1, H * 0.15, 1, H * 0.82, wood[3]);
      for (let i = 0; i < 5; i++) {
        const y = H * 0.3 + i * H * 0.12;
        paint.grid.rect(cx - W * 0.04, y, W * 0.08, 1, wood[1]);
      }
      paint.grid.ellipse(cx, H * 0.14, W * 0.12, H * 0.1, paint.color("#4b3a63"));
      paint.grid.triangle(cx - W * 0.07, H * 0.14, cx + W * 0.07, H * 0.14, cx, H * 0.01, crystal[2]);
      paint.grid.triangle(cx - W * 0.03, H * 0.13, cx + W * 0.01, H * 0.13, cx, H * 0.02, crystal[4]);
      paint.grid.set(cx, H * 0.01, paint.color("#fffaf0"));
      for (let i = 0; i < 5; i++)
        paint.grid.set(cx + (i % 2 ? 1 : -1) * W * 0.1, H * 0.12 + i * 2, paint.color(ctx.values.emissionColor));
    },
    { order: 2, color: ctx.values.baseColor, material: "wood", allowOverlap: true },
  );
  return [component];
}

function buildShield(ctx) {
  const W = ctx.width;
  const H = ctx.height;
  const mask = createMask(ctx, {
    shape: "polygon",
    points: [
      [W * 0.24, H * 0.12],
      [W * 0.76, H * 0.12],
      [W * 0.74, H * 0.58],
      [W * 0.5, H * 0.94],
      [W * 0.26, H * 0.58],
    ],
  });
  const components = [];
  if (ctx.values.castShadow) components.push(shadowComponent(ctx, { radius: 0.24, order: 0 }));
  components.push(
    materialComponent(ctx, "shield", "Shield", mask, {
      order: 2,
      material: ctx.values.material === "wood" ? "wood" : "metal",
      baseColor: ctx.values.baseColor,
      allowOverlap: true,
    }),
  );
  components.push(
    createComponent(
      ctx,
      "emblem",
      "Rim & emblem",
      (paint) => {
        const metal = paint.ramp(ctx.values.accentColor, 5);
        const cx = W / 2;
        const cy = H * 0.45;
        for (let y = 0; y < H; y++)
          for (let x = 0; x < W; x++) {
            const index = y * W + x;
            if (!mask[index]) continue;
            const edge =
              x === 0 || y === 0 || x === W - 1 || y === H - 1 ||
              !mask[index - 1] || !mask[index + 1] ||
              !mask[index - W] || !mask[index + W];
            if (edge) paint.grid.set(x, y, metal[1]);
          }
        paint.grid.ellipse(cx, cy, W * 0.16, H * 0.14, metal[1]);
        paint.grid.ellipse(cx, cy, W * 0.12, H * 0.1, metal[2]);
        paint.grid.triangle(cx - W * 0.06, cy + H * 0.04, cx + W * 0.06, cy + H * 0.04, cx, cy - H * 0.08, paint.color(ctx.values.gemColor));
      },
      { order: 3, color: ctx.values.accentColor, material: "metal", allowOverlap: true },
    ),
  );
  return components;
}

export const FANTASY_TEMPLATES = [
  {
    id: "crystal",
    name: "Crystal",
    category: "fantasy",
    description: "A cluster of glowing crystal shards on a rock base.",
    defaults: { baseColor: "#29adff", accentColor: "#a5d5df", gemColor: "#29adff", emissionColor: "#a5d5df", emissionIntensity: 30, material: "crystal", partCount: 4, castShadow: true },
    params: [
      { key: "gemColor", label: "Crystal color", type: "color", default: "#29adff", group: "Crystal", tier: "basic" },
      { key: "partCount", label: "Shard count", type: "range", min: 1, max: 8, step: 1, default: 4, group: "Crystal", tier: "basic" },
      { key: "emissionColor", label: "Glow color", type: "color", default: "#a5d5df", group: "Crystal", tier: "advanced" },
      { key: "emissionIntensity", label: "Glow strength", type: "range", min: 0, max: 100, step: 1, default: 30, group: "Crystal", tier: "advanced" },
    ],
    build: buildCrystal,
  },
  {
    id: "treasure-chest",
    name: "Treasure chest",
    category: "fantasy",
    description: "A banded wooden chest, optionally open with golden treasure.",
    defaults: { baseColor: "#78503e", accentColor: "#e1b568", material: "wood", itemCount: 3, partCount: 4 },
    params: [
      { key: "open", label: "Open lid", type: "boolean", default: false, group: "Chest", tier: "basic" },
      { key: "itemCount", label: "Treasure amount", type: "range", min: 0, max: 6, step: 1, default: 3, group: "Chest", tier: "advanced" },
      { key: "accentColor", label: "Metal color", type: "color", default: "#e1b568", group: "Chest", tier: "basic" },
    ],
    build: buildChest,
  },
  {
    id: "potion",
    name: "Potion",
    category: "fantasy",
    description: "A corked glass potion with a bright liquid and label.",
    defaults: { baseColor: "#d8edf0", accentColor: "#816594", material: "glass", partCount: 3, castShadow: true },
    params: [
      { key: "accentColor", label: "Liquid color", type: "color", default: "#816594", group: "Potion", tier: "basic" },
    ],
    build: buildPotion,
  },
  {
    id: "magic-orb",
    name: "Magic orb",
    category: "fantasy",
    description: "A luminous orb above a carved stone pedestal.",
    defaults: { baseColor: "#38445f", accentColor: "#e1b568", gemColor: "#29adff", emissionColor: "#a5d5df", emissionIntensity: 50, material: "crystal", partCount: 2 },
    params: [
      { key: "gemColor", label: "Orb color", type: "color", default: "#29adff", group: "Orb", tier: "basic" },
      { key: "emissionColor", label: "Glow color", type: "color", default: "#a5d5df", group: "Orb", tier: "advanced" },
    ],
    build: buildOrb,
  },
  {
    id: "sword",
    name: "Sword",
    category: "weapons",
    description: "A balanced sword with a metal blade, guard and gem.",
    defaults: { baseColor: "#c2c3c7", accentColor: "#e1b568", gemColor: "#b95162", material: "metal", partCount: 2 },
    params: WEAPON_PARAMS(),
    build: buildSword,
  },
  {
    id: "bow",
    name: "Bow",
    category: "weapons",
    description: "A curved wooden bow with a taut string and optional arrow.",
    defaults: { baseColor: "#78503e", accentColor: "#e1b568", material: "wood", itemCount: 1, partCount: 2 },
    params: WEAPON_PARAMS(),
    build: buildBow,
  },
  {
    id: "staff",
    name: "Staff",
    category: "weapons",
    description: "A runed staff crowned with a glowing crystal.",
    defaults: { baseColor: "#714735", accentColor: "#816594", gemColor: "#29adff", emissionColor: "#a5d5df", emissionIntensity: 45, material: "wood", partCount: 2 },
    params: WEAPON_PARAMS(),
    build: buildStaff,
  },
  {
    id: "shield",
    name: "Shield",
    category: "weapons",
    description: "A heraldic shield with a metal rim and gem emblem.",
    defaults: { baseColor: "#aebccc", accentColor: "#e1b568", gemColor: "#b95162", material: "metal", partCount: 2 },
    params: WEAPON_PARAMS(),
    build: buildShield,
  },
];

function WEAPON_PARAMS() {
  return [
    { key: "accentColor", label: "Guard / trim color", type: "color", default: "#e1b568", group: "Weapon", tier: "basic" },
    { key: "gemColor", label: "Gem color", type: "color", default: "#b95162", group: "Weapon", tier: "basic" },
    { key: "itemCount", label: "Extra detail", type: "range", min: 0, max: 4, step: 1, default: 1, group: "Weapon", tier: "advanced" },
    { key: "emissionColor", label: "Magic glow", type: "color", default: "#a5d5df", group: "Weapon", tier: "advanced" },
    { key: "emissionIntensity", label: "Glow strength", type: "range", min: 0, max: 100, step: 1, default: 20, group: "Weapon", tier: "advanced" },
  ];
}