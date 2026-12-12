// Shared schema, paint helpers and material plumbing for object templates.
import { Paint } from "../../core/paint.js";
import { Grid } from "../../core/pixels.js";
import { outlineColorFor } from "../../core/styles.js";
import { component } from "../assembly.js";
import { paintMaterial } from "../materials.js";
import { deformMask, shapeMask } from "../silhouettes.js";

export const COMMON_OBJECT_SCHEMA = [
  { key: "complexity", label: "Shape complexity", type: "range", min: 0, max: 100, step: 1, default: 60, group: "Shape", tier: "basic" },
  { key: "detail", label: "Detail level", type: "range", min: 0, max: 100, step: 1, default: 60, group: "Shape", tier: "basic" },
  { key: "silhouetteJitter", label: "Silhouette jitter", type: "range", min: 0, max: 100, step: 1, default: 18, group: "Shape", tier: "advanced" },
  { key: "edgeRoughness", label: "Edge roughness", type: "range", min: 0, max: 100, step: 1, default: 15, group: "Shape", tier: "advanced" },
  { key: "bevel", label: "Bevel highlight & shadow", type: "boolean", default: true, group: "Shape", tier: "advanced" },
  { key: "taper", label: "Taper", type: "range", min: -50, max: 50, step: 1, default: 0, group: "Shape", tier: "advanced" },
  { key: "bulge", label: "Bulge", type: "range", min: -50, max: 50, step: 1, default: 0, group: "Shape", tier: "advanced" },
  { key: "twist", label: "Twist", type: "range", min: -50, max: 50, step: 1, default: 0, group: "Shape", tier: "advanced" },
  { key: "bend", label: "Bend", type: "range", min: -50, max: 50, step: 1, default: 0, group: "Shape", tier: "advanced" },
  { key: "thickness", label: "Thickness", type: "range", min: -3, max: 4, step: 1, default: 0, group: "Shape", tier: "advanced" },
  { key: "symmetry", label: "Symmetry", type: "select", options: ["none", "bilateral", "radial"], default: "none", group: "Shape", tier: "advanced" },
  { key: "partCount", label: "Part count", type: "range", min: 1, max: 12, step: 1, default: 5, group: "Shape", tier: "advanced" },
  { key: "perspective", label: "Perspective", type: "select", options: ["front", "side", "top-down", "three-quarter"], default: "front", group: "Shape", tier: "advanced" },
  { key: "material", label: "Material", type: "select", options: ["wood", "stone", "metal", "iron", "gold", "glass", "fabric", "leather", "crystal", "organic", "grass", "water", "ice", "bone", "paper", "ceramic", "food", "energy"], default: "wood", group: "Material", tier: "basic" },
  { key: "baseColor", label: "Base color", type: "color", default: "#a57c5b", group: "Material", tier: "basic" },
  { key: "roughness", label: "Roughness", type: "range", min: 0, max: 1, step: 0.05, default: 0.6, group: "Material", tier: "advanced" },
  { key: "metalness", label: "Metalness", type: "range", min: 0, max: 1, step: 0.05, default: 0.1, group: "Material", tier: "advanced" },
  { key: "textureScale", label: "Texture scale", type: "range", min: 1, max: 10, step: 1, default: 2, group: "Material", tier: "advanced" },
  { key: "bump", label: "Bump highlights", type: "range", min: 0, max: 2, step: 0.1, default: 1, group: "Material", tier: "advanced" },
  { key: "emissionColor", label: "Emission color", type: "color", default: "#ffec27", group: "Material", tier: "advanced" },
  { key: "emissionIntensity", label: "Emission", type: "range", min: 0, max: 100, step: 1, default: 0, group: "Material", tier: "advanced" },
  { key: "opacity", label: "Opacity", type: "range", min: 0, max: 100, step: 1, default: 100, group: "Material", tier: "advanced" },
  { key: "hueVariation", label: "Hue variation", type: "range", min: 0, max: 1, step: 0.05, default: 0, group: "Material", tier: "expert" },
  { key: "saturationVariation", label: "Saturation variation", type: "range", min: 0, max: 1, step: 0.05, default: 0, group: "Material", tier: "expert" },
  { key: "valueVariation", label: "Value variation", type: "range", min: 0, max: 1, step: 0.05, default: 0, group: "Material", tier: "expert" },
  { key: "castShadow", label: "Cast ground shadow", type: "boolean", default: true, group: "Placement", tier: "advanced" },
  { key: "shadowDirection", label: "Shadow direction", type: "range", min: 0, max: 360, step: 1, default: 135, group: "Placement", tier: "advanced" },
  { key: "rotation", label: "Rotation", type: "range", min: 0, max: 360, step: 1, default: 0, group: "Placement", tier: "advanced" },
  { key: "scale", label: "Scale", type: "range", min: 0.25, max: 2, step: 0.05, default: 1, group: "Placement", tier: "advanced" },
  { key: "flipX", label: "Flip horizontally", type: "boolean", default: false, group: "Placement", tier: "advanced" },
  { key: "flipY", label: "Flip vertically", type: "boolean", default: false, group: "Placement", tier: "advanced" },
  { key: "offsetX", label: "Offset X (%)", type: "range", min: -50, max: 50, step: 1, default: 0, group: "Placement", tier: "advanced" },
  { key: "offsetY", label: "Offset Y (%)", type: "range", min: -50, max: 50, step: 1, default: 0, group: "Placement", tier: "advanced" },
  { key: "pivot", label: "Pivot", type: "select", options: ["bottom", "center", "custom"], default: "bottom", group: "Placement", tier: "expert" },
  { key: "snapGrid", label: "Snap to grid", type: "boolean", default: false, group: "Placement", tier: "expert" },
  { key: "snapGround", label: "Snap to ground", type: "boolean", default: true, group: "Placement", tier: "expert" },
  { key: "harmony", label: "Palette harmony", type: "select", options: ["analogous", "complementary", "triadic", "monochromatic", "split"], default: "analogous", group: "Palette", tier: "expert" },
  { key: "colorCount", label: "Palette size", type: "range", min: 4, max: 64, step: 1, default: 24, group: "Palette", tier: "expert" },
  { key: "accentColor", label: "Accent color", type: "color", default: "#e1b568", group: "Palette", tier: "expert" },
];

export function objectSchema(template) {
  const extra = template.params || [];
  const overrides = template.defaults || {};
  // Template parameters override same-key common parameters (label, group,
  // tier and defaults) without producing duplicate controls.
  const merged = new Map(
    COMMON_OBJECT_SCHEMA.map((descriptor) => [descriptor.key, descriptor]),
  );
  for (const descriptor of extra)
    merged.set(descriptor.key, {
      ...(merged.get(descriptor.key) || {}),
      ...descriptor,
    });
  return Array.from(merged.values()).map((descriptor) =>
    overrides[descriptor.key] !== undefined
      ? { ...descriptor, default: overrides[descriptor.key] }
      : descriptor,
  );
}

export function objectContext(config, paletteContext, style) {
  const width = config.width;
  const height = config.height;
  const values = config.values;
  const rng = config.rng;
  const streams = new Map();
  const componentSeeds = config.componentSeeds || {};
  const componentRng = (key) => {
    if (!streams.has(key)) {
      const override = componentSeeds[key] ?? componentSeeds[key.split(":")[0]];
      streams.set(
        key,
        override
          ? config.rng.fork(`override:${key}:${override}`)
          : rng.fork(`component:${key}`),
      );
    }
    return streams.get(key);
  };
  return {
    config,
    values,
    width,
    height,
    palette: paletteContext,
    style,
    seed: config.seed,
    rng,
    rngFor: componentRng,
    // Design scale keeps 16 px props readable and 256 px props detailed.
    unit: Math.max(1, Math.min(width, height) / 64),
  };
}

export function createComponent(ctx, key, name, draw, options = {}) {
  const grid = new Grid(ctx.width, ctx.height, -1);
  const paint = new Paint(grid, ctx.palette, {
    rng: ctx.rngFor(key),
    tint: options.tint || null,
    tintAmount: options.tintAmount || 0,
  });
  draw(paint, ctx, grid);
  return component({
    key,
    name,
    grid,
    parent: options.parent || null,
    order: options.order ?? 0,
    color: options.color || ctx.values.baseColor,
    material: options.material || ctx.values.material,
    allowOverlap: options.allowOverlap ?? true,
    visible: options.visible !== false,
    locked: !!options.locked,
  });
}

export function createMask(ctx, descriptor, deformOptions = {}) {
  const base = shapeMask(ctx.width, ctx.height, descriptor, ctx.rng);
  return deformMask(base, ctx.width, ctx.height, {
    taper: (ctx.values.taper || 0) / 100,
    bulge: (ctx.values.bulge || 0) / 100,
    twist: (ctx.values.twist || 0) / 100,
    bend: (ctx.values.bend || 0) / 100,
    thickness: ctx.values.thickness || 0,
    symmetry: ctx.values.symmetry || "none",
    roughness: (ctx.values.edgeRoughness || 0) / 100,
    jitter: (ctx.values.silhouetteJitter || 0) / 100,
    seed: ctx.seed,
    ...deformOptions,
  });
}

export function materialComponent(ctx, key, name, mask, options = {}) {
  const outline = outlineColorFor(
    ctx.style,
    ctx.palette,
    options.baseColor || ctx.values.baseColor,
  );
  const { grid } = paintMaterial(mask, ctx.width, ctx.height, ctx.palette, {
    baseColor: options.baseColor || ctx.values.baseColor,
    material: options.material || ctx.values.material,
    roughness: options.roughness ?? ctx.values.roughness,
    metalness: options.metalness ?? ctx.values.metalness,
    textureScale: ctx.values.textureScale,
    bump: ctx.values.bump,
    emission: ctx.values.emissionIntensity > 0 ? ctx.values.emissionColor : null,
    emissionIntensity: ctx.values.emissionIntensity,
    opacity: options.opacity ?? ctx.values.opacity,
    hueVariation: ctx.values.hueVariation,
    saturationVariation: ctx.values.saturationVariation,
    valueVariation: ctx.values.valueVariation,
    seed: ctx.seed + key.length * 17,
    style: ctx.style,
    lightAngle: 360 - (ctx.values.shadowDirection || 135),
    outline,
    bevel: ctx.values.bevel,
    ...options,
  });
  return component({
    key,
    name,
    grid,
    parent: options.parent || null,
    order: options.order ?? 0,
    color: options.baseColor || ctx.values.baseColor,
    material: options.material || ctx.values.material,
    allowOverlap: options.allowOverlap ?? false,
    visible: true,
    locked: !!options.locked,
  });
}

export function shadowComponent(ctx, options = {}) {
  const { key = "shadow", name = "Shadow", order = -1, radius = 0.3, opacity = 0.35 } = options;
  return createComponent(
    ctx,
    key,
    name,
    (paint) => {
      const cx = ctx.width / 2;
      const cy = ctx.height - 1;
      const rx = ctx.width * radius;
      const ry = Math.max(1, ctx.height * 0.045);
      for (let y = 0; y < ctx.height; y++)
        for (let x = 0; x < ctx.width; x++) {
          const nx = (x - cx) / rx;
          const ny = (y - cy) / ry;
          if (nx * nx + ny * ny <= 1) {
            if ((x + y) % 3 !== 0 && (x * 2 + y) % 5 !== 0)
              paint.grid.set(x, y, paint.color("#22283f"));
          }
        }
      void opacity;
    },
    { order, allowOverlap: true, color: "#22283f", material: "fabric" },
  );
}

export function rampPaint(paint, hex, amount) {
  return paint.palette.color(paint.ramp(hex, 5)[Math.max(0, Math.min(4, Math.round(amount * 4)))]);
}

export function drawSphericalComponent(paint, cx, cy, rx, ry, baseColor, options = {}) {
  const { highlight = true, material = "organic" } = options;
  const ramp = paint.ramp(baseColor, 5);
  paint.grid.ellipse(cx, cy, rx, ry, ramp[2]);
  paint.grid.ellipse(cx - rx * 0.12, cy - ry * 0.14, rx * 0.84, ry * 0.78, ramp[3]);
  if (highlight) paint.grid.ellipse(cx - rx * 0.32, cy - ry * 0.34, rx * 0.24, ry * 0.18, ramp[4]);
  paint.grid.ellipse(cx + rx * 0.18, cy + ry * 0.28, rx * 0.5, ry * 0.22, ramp[1]);
  void material;
}

export function drawTaperedColumn(paint, x, topY, bottomY, topWidth, bottomWidth, baseColor) {
  const ramp = paint.ramp(baseColor, 5);
  for (let y = Math.floor(topY); y <= bottomY; y++) {
    const t = (y - topY) / Math.max(1, bottomY - topY);
    const width = topWidth + (bottomWidth - topWidth) * t;
    paint.grid.rect(x - width / 2, y, width, 1, ramp[2]);
    paint.grid.rect(x - width / 2, y, 1, 1, ramp[3]);
    paint.grid.rect(x + width / 2 - 1, y, 1, 1, ramp[1]);
  }
}

export const OBJECT_CATEGORIES = [
  { id: "nature", name: "Nature", description: "Trees, plants, rocks and mushrooms." },
  { id: "buildings", name: "Buildings", description: "Houses, towers, castles, shops and walls." },
  { id: "furniture", name: "Furniture", description: "Tables, chairs, beds, shelves and lamps." },
  { id: "fantasy", name: "Fantasy props", description: "Crystals, chests, potions and magic objects." },
  { id: "weapons", name: "Weapons", description: "Swords, bows, staffs and shields." },
  { id: "food", name: "Food", description: "Fruit, meals, desserts and drinks." },
  { id: "technology", name: "Technology", description: "Computers, robots, crates and machinery." },
  { id: "tools", name: "Tools", description: "Hammers, wrenches, pickaxes and shovels." },
  { id: "armor", name: "Armor", description: "Helmets, chestplates, gauntlets and boots." },
  { id: "vehicles", name: "Vehicles", description: "Carts, boats and fantasy airships." },
  { id: "decorations", name: "Decorations", description: "Paintings, signs, ornaments and candles." },
  { id: "terrain", name: "Terrain props", description: "Grass, stones, logs and plants." },
  { id: "custom", name: "Custom", description: "A user-defined modular object." },
];