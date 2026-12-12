// Procedural pixel VFX: fire, water, smoke, explosions, magic, electricity,
// ice, wind, healing, impacts and projectile trails.
import { Grid } from "./core/pixels.js";
import { makePaletteContext } from "./core/color.js";
import { createRandom } from "./core/seed.js";
import { paletteByName } from "./core/palettes.js";

export const EFFECT_TYPES = [
  "fire",
  "water",
  "smoke",
  "explosion",
  "magic",
  "electricity",
  "ice",
  "wind",
  "healing",
  "impact",
  "projectile",
];

export const EFFECT_SCHEMA = [
  { key: "effectType", label: "Effect", type: "select", options: EFFECT_TYPES, default: "fire", group: "Effect", tier: "basic" },
  { key: "particleCount", label: "Particle count", type: "range", min: 4, max: 120, step: 1, default: 32, group: "Effect", tier: "basic" },
  { key: "frames", label: "Frames", type: "range", min: 2, max: 16, step: 1, default: 6, group: "Effect", tier: "basic" },
  { key: "fps", label: "FPS", type: "select", options: [8, 12, 24], default: 12, group: "Effect", tier: "basic" },
  { key: "size", label: "Particle size", type: "range", min: 1, max: 6, step: 1, default: 2, group: "Effect", tier: "advanced" },
  { key: "speed", label: "Motion speed", type: "range", min: 0, max: 100, step: 1, default: 50, group: "Effect", tier: "advanced" },
  { key: "spread", label: "Spread", type: "range", min: 0, max: 100, step: 1, default: 50, group: "Effect", tier: "advanced" },
  { key: "direction", label: "Direction", type: "range", min: 0, max: 360, step: 1, default: 270, group: "Effect", tier: "advanced" },
  { key: "primaryColor", label: "Primary color", type: "color", default: "#ffa300", group: "Color", tier: "basic" },
  { key: "secondaryColor", label: "Secondary color", type: "color", default: "#ffec27", group: "Color", tier: "basic" },
  { key: "accentColor", label: "Accent color", type: "color", default: "#b95162", group: "Color", tier: "advanced" },
  { key: "loop", label: "Loop", type: "boolean", default: true, group: "Effect", tier: "advanced" },
];

const EFFECT_DEFAULTS = {
  fire: { primaryColor: "#ff004d", secondaryColor: "#ffa300", accentColor: "#ffec27", direction: 270, speed: 62, particleCount: 42 },
  water: { primaryColor: "#1d2b53", secondaryColor: "#29adff", accentColor: "#a5d5df", direction: 270, speed: 55 },
  smoke: { primaryColor: "#5f574f", secondaryColor: "#aebccc", accentColor: "#d6dae0", direction: 270, speed: 30 },
  explosion: { primaryColor: "#ff004d", secondaryColor: "#ffa300", accentColor: "#ffec27", direction: 0, speed: 82, particleCount: 60 },
  magic: { primaryColor: "#816594", secondaryColor: "#ff77a8", accentColor: "#fffaf0", direction: 270, speed: 38 },
  electricity: { primaryColor: "#29adff", secondaryColor: "#fffaf0", accentColor: "#ffec27", direction: 90, speed: 20 },
  ice: { primaryColor: "#29adff", secondaryColor: "#a5d5df", accentColor: "#fffaf0", direction: 90, speed: 28 },
  wind: { primaryColor: "#b7cba2", secondaryColor: "#fffaf0", accentColor: "#a5d5df", direction: 0, speed: 72 },
  healing: { primaryColor: "#00e436", secondaryColor: "#b7cba2", accentColor: "#fffaf0", direction: 270, speed: 24 },
  impact: { primaryColor: "#fff0d7", secondaryColor: "#e1b568", accentColor: "#b95162", direction: 0, speed: 90, particleCount: 44 },
  projectile: { primaryColor: "#29adff", secondaryColor: "#a5d5df", accentColor: "#fffaf0", direction: 0, speed: 70 },
};

function particleLayers(paint, options, frame, frameCount, rng) {
  const {
    effectType,
    particleCount,
    size,
    speed,
    spread,
    direction,
    primaryColor,
    secondaryColor,
    accentColor,
  } = options;
  const W = paint.grid.width;
  const H = paint.grid.height;
  const palette = paint.palette;
  const primary = palette.nearest(primaryColor);
  const secondary = palette.nearest(secondaryColor);
  const accent = palette.nearest(accentColor);
  const phase = frame / frameCount;
  const distance = speed / 100;
  const directionRadians = (direction * Math.PI) / 180;
  const halfSpread = (spread / 100) * Math.PI;
  const center = { x: W / 2, y: effectType === "projectile" ? H * 0.5 : H * 0.72 };
  const count = particleCount;
  if (effectType === "fire" || effectType === "smoke" || effectType === "magic") {
    for (let i = 0; i < count; i++) {
      const life = ((i / count + phase) % 1);
      const angle = directionRadians + rng.float(-0.5, 0.5) * halfSpread;
      const travel = life * H * (effectType === "smoke" ? 0.5 : 0.7) * distance;
      const x = center.x + Math.cos(angle) * travel * 0.4 + rng.float(-W * 0.15, W * 0.15);
      const y = center.y - Math.sin(angle) * travel * 0.4 - life * H * 0.55;
      const radius = Math.max(1, Math.round(size * (1 - life * 0.6)));
      const color = life > 0.66 ? secondary : life < 0.22 ? accent : primary;
      paint.grid.ellipse(x, y, radius, radius, color);
      if (life > 0.45 && rng.chance(0.35)) paint.grid.set(x - 1, y + 1, color);
    }
  } else if (effectType === "explosion" || effectType === "impact") {
    const radius = Math.min(W, H) * 0.42 * phase;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + rng.float(-0.2, 0.2);
      const distanceRing = radius * rng.float(0.35, 1);
      const x = center.x + Math.cos(angle) * distanceRing * 1.6;
      const y = center.y + Math.sin(angle) * distanceRing;
      const color = i % 3 === 0 ? accent : i % 2 ? secondary : primary;
      const radiusDot = Math.max(1, size - Math.floor(phase * 4));
      paint.grid.ellipse(x, y, radiusDot, radiusDot, color);
    }
  } else if (effectType === "water" || effectType === "ice") {
    for (let i = 0; i < count; i++) {
      const angle = directionRadians + rng.float(-0.8, 0.8) * halfSpread;
      const life = ((i / count + phase) % 1);
      const travel = life * H * 0.5 * distance;
      const x = center.x + Math.cos(angle) * travel + rng.float(-W * 0.1, W * 0.1);
      const y = center.y - Math.sin(angle) * travel;
      const color = i % 3 === 0 ? accent : i % 2 ? secondary : primary;
      if (effectType === "ice") {
        paint.grid.triangle(x - 1, y + 1, x + 1, y + 1, x, y - Math.max(1, size), color);
      } else {
        paint.grid.ellipse(x, y, Math.max(1, size * 0.6), Math.max(1, size), color);
      }
    }
  } else if (effectType === "electricity") {
    for (let bolt = 0; bolt < Math.max(2, Math.round(count / 8)); bolt++) {
      let x = center.x + rng.float(-W * 0.3, W * 0.3);
      let y = H * 0.15;
      for (let step = 0; step < H * 0.7; step += 2) {
        x += rng.int(-2, 2);
        y += 2;
        paint.grid.rect(x, y, 1, 2, step % 6 < 3 ? secondary : primary);
        if (rng.chance(0.2)) paint.grid.set(x + rng.int(-2, 2), y, accent);
      }
    }
  } else if (effectType === "wind") {
    for (let i = 0; i < count; i++) {
      const y = rng.int(Math.round(H * 0.15), Math.round(H * 0.8));
      const x = ((i / count + phase) % 1) * W;
      const length = rng.int(3, Math.max(4, Math.round(W * 0.15)));
      for (let step = 0; step < length; step++)
        paint.grid.set(x + step, y + Math.sin((x + step) / 4) * 1.5, step % 4 ? primary : secondary);
    }
  } else if (effectType === "healing") {
    for (let i = 0; i < count; i++) {
      const life = ((i / count + phase) % 1);
      const x = center.x + rng.float(-W * 0.3, W * 0.3);
      const y = H * 0.85 - life * H * 0.65;
      paint.grid.rect(Math.round(x), Math.round(y), 1, 3, primary);
      paint.grid.rect(Math.round(x) - 1, Math.round(y) + 1, 3, 1, secondary);
      if (rng.chance(0.3)) paint.grid.set(Math.round(x), Math.round(y) - 1, accent);
    }
  } else {
    const x = ((phase * 1.4) % 1) * W;
    const y = H * 0.5 + Math.sin(phase * Math.PI * 2) * H * 0.1;
    for (let i = 0; i < 10; i++)
      paint.grid.ellipse(x - i * 2, y + rng.float(-1, 1), Math.max(1, size - i * 0.2), Math.max(1, size - i * 0.2), i < 3 ? accent : i < 7 ? secondary : primary);
  }
}

export function generateEffect(config, hooks = {}) {
  const values = {
    ...Object.fromEntries(EFFECT_SCHEMA.map((descriptor) => [descriptor.key, descriptor.default])),
    ...Object.fromEntries(
      Object.entries(EFFECT_DEFAULTS[config.template] || {}).map(([key, value]) => [key, value]),
    ),
    ...(config.params || {}),
  };
  const palette = makePaletteContext(paletteByName(config.palette || "PICO-8"), {
    grayscaleMode: config.colorMode === "grayscale",
  });
  const rng = createRandom(config.seed, `effect:${values.effectType}`);
  const frames = [];
  const frameCount = Math.max(2, Math.min(16, Number(values.frames) || 6));
  const fps = [8, 12, 24].includes(Number(values.fps)) ? Number(values.fps) : 12;
  for (let frame = 0; frame < frameCount; frame++) {
    const grid = new Grid(config.width, config.height, -1);
    const paint = { grid, palette };
    particleLayers(paint, { ...values, effectType: values.effectType }, frame, frameCount, rng);
    frames.push({
      pixels: grid.toArray(),
      duration: Math.round(1000 / fps),
      tag: values.loop ? values.effectType : "once",
      events: [],
      loop: values.loop,
    });
    hooks.onStage?.({ stage: `frame:${frame}`, progress: (frame + 1) / frameCount });
  }
  return {
    kind: "effect",
    template: config.template || values.effectType,
    templateVersion: 1,
    engineVersion: config.engineVersion,
    width: config.width,
    height: config.height,
    palette: palette.hexes,
    paletteName: config.palette,
    seed: config.seed,
    config,
    values,
    frames,
    layers: [{ key: "effect", name: `${values.effectType} effect`, pixels: new Array(config.width * config.height).fill(-1) }],
    notes: [`${frames.length} frames`, `${values.effectType} effect`],
  };
}

export function effectDefaults(template) {
  return {
    ...Object.fromEntries(EFFECT_SCHEMA.map((descriptor) => [descriptor.key, descriptor.default])),
    ...(EFFECT_DEFAULTS[template] || {}),
    effectType: template,
  };
}