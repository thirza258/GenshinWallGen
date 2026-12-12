// Procedural creature rigs: quadruped, flying, serpent and insect anatomies.
import { Grid } from "../core/pixels.js";
import { makePaletteContext } from "../core/color.js";
import { normalizeValues } from "../core/parameters.js";
import { resolvePalette } from "../core/palettes.js";
import { createRandom } from "../core/seed.js";
import { outlineColorFor, styleById } from "../core/styles.js";

export const CREATURE_SCHEMA = [
  { key: "creatureType", label: "Creature anatomy", type: "select", options: ["quadruped", "flying", "serpent", "insect"], default: "quadruped", group: "Creature", tier: "basic" },
  { key: "bodyLength", label: "Body length", type: "range", min: 20, max: 100, step: 1, default: 58, group: "Creature", tier: "basic" },
  { key: "bodyHeight", label: "Body height", type: "range", min: 10, max: 90, step: 1, default: 36, group: "Creature", tier: "basic" },
  { key: "headSize", label: "Head size", type: "range", min: 10, max: 90, step: 1, default: 38, group: "Creature", tier: "basic" },
  { key: "neckLength", label: "Neck length", type: "range", min: 0, max: 100, step: 1, default: 22, group: "Creature", tier: "advanced" },
  { key: "legLength", label: "Leg length", type: "range", min: 0, max: 100, step: 1, default: 38, group: "Creature", tier: "basic" },
  { key: "tailLength", label: "Tail length", type: "range", min: 0, max: 100, step: 1, default: 52, group: "Creature", tier: "basic" },
  { key: "wingSpan", label: "Wing span", type: "range", min: 0, max: 100, step: 1, default: 55, group: "Creature", tier: "basic" },
  { key: "hornStyle", label: "Horns", type: "select", options: ["none", "small", "curved", "crown"], default: "none", group: "Details", tier: "basic" },
  { key: "eyeCount", label: "Eye count", type: "select", options: [1, 2, 4], default: 2, group: "Details", tier: "basic" },
  { key: "pattern", label: "Pattern", type: "select", options: ["none", "spots", "stripes", "scales"], default: "spots", group: "Details", tier: "basic" },
  { key: "primaryColor", label: "Primary color", type: "color", default: "#53785b", group: "Color", tier: "basic" },
  { key: "secondaryColor", label: "Secondary color", type: "color", default: "#354f45", group: "Color", tier: "basic" },
  { key: "bellyColor", label: "Belly color", type: "color", default: "#b7cba2", group: "Color", tier: "advanced" },
  { key: "eyeColor", label: "Eye color", type: "color", default: "#ffec27", group: "Color", tier: "advanced" },
  { key: "animation", label: "Animation", type: "select", options: ["none", "idle", "walk", "fly"], default: "idle", group: "Animation", tier: "basic" },
  { key: "fps", label: "Frames per second", type: "select", options: [8, 12, 24], default: 8, group: "Animation", tier: "advanced" },
];

export const CREATURE_TEMPLATES = [
  {
    id: "creature-quadruped",
    name: "Quadruped",
    description: "A grounded four-legged creature with a tail and optional horns.",
    defaults: { creatureType: "quadruped", primaryColor: "#53785b", animation: "walk" },
  },
  {
    id: "creature-flying",
    name: "Flying creature",
    description: "A winged creature with a long tail and a flapping flight cycle.",
    defaults: { creatureType: "flying", primaryColor: "#816594", secondaryColor: "#644565", bellyColor: "#b7a0c9", wingSpan: 78, animation: "fly", eyeColor: "#ffec27" },
  },
  {
    id: "creature-serpent",
    name: "Serpent",
    description: "A legless creature that glides on a segmented undulating body.",
    defaults: { creatureType: "serpent", primaryColor: "#46787d", secondaryColor: "#354f45", bellyColor: "#a5d5df", tailLength: 86, animation: "idle" },
  },
  {
    id: "creature-insect",
    name: "Insect",
    description: "A six-legged creature with two pairs of translucent wings.",
    defaults: { creatureType: "insect", primaryColor: "#b86e4b", secondaryColor: "#714735", bellyColor: "#efd3a3", wingSpan: 62, animation: "walk" },
  },
];

export const CREATURE_TEMPLATE_BY_ID = Object.fromEntries(
  CREATURE_TEMPLATES.map((template) => [template.id, template]),
);

export function creatureSchemaFor(id) {
  const template = CREATURE_TEMPLATE_BY_ID[id];
  if (!template) throw new Error(`Unknown creature template: ${id}`);
  return CREATURE_SCHEMA.map((descriptor) =>
    template.defaults?.[descriptor.key] !== undefined
      ? { ...descriptor, default: template.defaults[descriptor.key] }
      : descriptor,
  );
}

export function creatureDefaults(id) {
  return normalizeValues(creatureSchemaFor(id), {});
}

function addPart(parts, { id, name, parent, x, y, width, height, pivotX, pivotY, grid, z }) {
  parts.push({
    id,
    name,
    parent: parent || null,
    x,
    y,
    width,
    height,
    pivotX,
    pivotY,
    pixels: Array.from(grid.pixels),
    z,
  });
}

export function generateCreature(config, hooks = {}) {
  const template = CREATURE_TEMPLATE_BY_ID[config.template];
  if (!template) throw new Error(`Unknown creature template: ${config.template}`);
  const schema = creatureSchemaFor(config.template);
  const values = normalizeValues(schema, config.params);
  const style = styleById(config.style);
  const paletteHexes = resolvePalette(config, style);
  const palette = makePaletteContext(paletteHexes, {
    grayscaleMode: config.colorMode === "grayscale",
    rgbMode: config.colorMode === "rgb",
  });
  const rng = createRandom(config.seed, "creature");
  const W = config.width;
  const H = config.height;
  const ground = H - 1;
  hooks.onStage?.({ stage: "anatomy", progress: 0.2 });
  const type = values.creatureType;
  const legCount = type === "insect" ? 6 : type === "flying" ? 2 : type === "serpent" ? 0 : 4;
  const legLen = type === "flying" ? H * 0.12 : Math.max(2, H * (0.05 + (values.legLength / 100) * 0.28));
  const bodyW = W * (0.22 + (values.bodyLength / 100) * 0.42);
  const bodyH = H * (0.1 + (values.bodyHeight / 100) * 0.22);
  const bodyX = W / 2;
  const bodyY = ground - legLen - bodyH / 2;
  const primary = palette.ramp(values.primaryColor, 6);
  const secondary = palette.ramp(values.secondaryColor, 5);
  const belly = palette.ramp(values.bellyColor, 5);
  const outline = style.outline === "none" ? -1 : outlineColorFor(style, palette, values.primaryColor);
  const parts = [];

  const body = new Grid(Math.round(bodyW) + 4, Math.round(bodyH) + 4, -1);
  const bcx = body.width / 2;
  const bcy = body.height / 2;
  body.ellipse(bcx, bcy, bodyW / 2, bodyH / 2, primary[2]);
  body.ellipse(bcx - bodyW * 0.05, bcy - bodyH * 0.12, bodyW * 0.4, bodyH * 0.34, primary[3]);
  body.ellipse(bcx, bcy + bodyH * 0.2, bodyW * 0.34, bodyH * 0.18, belly[2]);
  if (values.pattern === "spots") {
    for (let i = 0; i < Math.round(bodyW * 0.18); i++) {
      const x = bcx + rng.float(-bodyW * 0.35, bodyW * 0.35);
      const y = bcy - bodyH * 0.15 + rng.float(-bodyH * 0.2, bodyH * 0.2);
      body.ellipse(x, y, 1.2, 1, secondary[2]);
    }
  } else if (values.pattern === "stripes") {
    for (let i = -2; i <= 2; i++)
      body.line(bcx + i * bodyW * 0.13, bcy - bodyH * 0.35, bcx + i * bodyW * 0.13, bcy + bodyH * 0.12, secondary[2]);
  } else if (values.pattern === "scales") {
    for (let y = 0; y < body.height; y += 2)
      for (let x = (y % 4 ? 1 : 0); x < body.width; x += 3)
        if (body.get(x, y) >= 0) body.set(x, y, secondary[2]);
  }
  if (outline >= 0) body.outline(outline);
  addPart(parts, {
    id: "body",
    name: "Body",
    parent: null,
    x: bodyX,
    y: bodyY,
    width: body.width,
    height: body.height,
    pivotX: bcx,
    pivotY: bcy,
    grid: body,
    z: 10,
  });

  // Head at the front of the body.
  const headSize = H * (0.08 + (values.headSize / 100) * 0.16);
  const headW = headSize * (type === "serpent" ? 0.9 : 1.15);
  const headH = headSize;
  const head = new Grid(Math.round(headW) + 4, Math.round(headH) + 4, -1);
  head.ellipse(head.width * 0.6, head.height / 2, headW / 2, headH / 2, primary[2]);
  head.ellipse(head.width * 0.45, head.height * 0.44, headW * 0.34, headH * 0.3, primary[3]);
  head.ellipse(head.width * 0.82, head.height * 0.62, headW * 0.18, headH * 0.16, belly[2]);
  const eyeColor = palette.nearest(values.eyeColor);
  const eyePositions =
    values.eyeCount === 1
      ? [[0.52, 0.44]]
      : values.eyeCount === 4
        ? [[0.45, 0.4], [0.62, 0.4], [0.48, 0.6], [0.66, 0.6]]
        : [[0.5, 0.42], [0.7, 0.42]];
  for (const [ex, ey] of eyePositions) {
    head.ellipse(head.width * ex, head.height * ey, 1.2, 1.2, eyeColor);
    head.set(head.width * ex, head.height * ey, palette.nearest("#151222"));
    head.set(head.width * ex - 0.5, head.height * ey - 0.5, palette.nearest("#fffaf0"));
  }
  if (values.hornStyle !== "none") {
    const hornColor = palette.nearest("#fff0d7");
    const count = values.hornStyle === "crown" ? 3 : 2;
    for (let i = 0; i < count; i++) {
      const hx = head.width * (0.35 + i * 0.2);
      const len = values.hornStyle === "curved" ? headH * 0.45 : values.hornStyle === "crown" ? headH * 0.25 : headH * 0.18;
      head.triangle(hx - 1, head.height * 0.22, hx + 1, head.height * 0.22, hx + (i % 2 ? 1 : -1), head.height * 0.22 - len, hornColor);
    }
  }
  if (outline >= 0) head.outline(outline);
  const neckLen = H * (values.neckLength / 100) * 0.2;
  const headWorld = { x: bodyX + bodyW * (type === "serpent" ? 0.45 : 0.38), y: bodyY - bodyH * 0.18 - neckLen };
  addPart(parts, {
    id: "head",
    name: "Head",
    parent: "body",
    x: bcx + (headWorld.x - bodyX),
    y: bcy + (headWorld.y - bodyY),
    width: head.width,
    height: head.height,
    pivotX: 2,
    pivotY: head.height / 2,
    grid: head,
    z: 20,
  });

  // Tail chain. Segment 1 attaches to the body; later segments attach to the
  // previous segment's tip so the chain stays connected while it rotates.
  let tailParent = "body";
  let tailParentEntry = parts.find((part) => part.id === "body");
  let tailParentWorld = { x: bodyX, y: bodyY };
  let tailWorld = { x: bodyX - bodyW * 0.4, y: bodyY - bodyH * 0.05 };
  const tailSegments = values.tailLength > 0 ? (values.tailLength > 55 ? 3 : 2) : 0;
  for (let i = 0; i < tailSegments; i++) {
    const length = H * 0.05 + (values.tailLength / 100) * H * 0.06;
    const thickness = Math.max(1, bodyH * (0.28 - i * 0.06));
    const grid = new Grid(Math.round(length) + 3, Math.round(thickness) + 4, -1);
    const cy = grid.height / 2;
    grid.fill(-1);
    for (let row = 0; row < Math.round(thickness); row++) {
      const t = row / Math.max(1, Math.round(thickness) - 1);
      const width = Math.max(1, Math.round(length * (0.45 + Math.abs(t - 0.5) * 0.6)));
      grid.rect(1, row + 1, width, 1, row === 0 ? primary[3] : row === Math.round(thickness) - 1 ? primary[1] : primary[2]);
    }
    if (outline >= 0) grid.outline(outline);
    const id = `tail-${i + 1}`;
    addPart(parts, {
      id,
      name: `Tail ${i + 1}`,
      parent: tailParent,
      x: tailParentEntry.pivotX + (tailWorld.x - tailParentWorld.x),
      y: tailParentEntry.pivotY + (tailWorld.y - tailParentWorld.y),
      width: grid.width,
      height: grid.height,
      pivotX: 2,
      pivotY: cy,
      grid,
      z: 4 - i,
    });
    tailParentEntry = parts.at(-1);
    tailParentWorld = { x: tailWorld.x, y: tailWorld.y };
    tailWorld = { x: tailWorld.x + grid.width - 2, y: tailWorld.y };
    tailParent = id;
  }

  // Legs.
  const legPositions = {
    quadruped: [
      [-0.26, 0.24],
      [0.26, 0.24],
      [-0.26, -0.16],
      [0.26, -0.16],
    ],
    flying: [
      [-0.12, 0.3],
      [0.12, 0.3],
    ],
    insect: [
      [-0.28, 0.28],
      [0, 0.28],
      [0.28, 0.28],
      [-0.28, -0.12],
      [0, -0.12],
      [0.28, -0.12],
    ],
    serpent: [],
  }[type];
  legPositions.forEach(([dx, dy], index) => {
    const legs = legCount;
    const id = `leg-${index + 1}`;
    const width = Math.max(3, Math.round(bodyH * 0.24 + 2));
    const height = Math.max(3, Math.round(legLen + 2));
    const grid = new Grid(width, height, -1);
    const cx = width / 2;
    for (let y = 1; y < height - 1; y++) {
      const half = Math.max(1, width * 0.28 - (y / height) * 0.4);
      grid.rect(cx - half, y, half * 2, 1, primary[2]);
      grid.set(cx - half, y, primary[1]);
    }
    grid.ellipse(cx + width * 0.1, height - 1.5, width * 0.35, 1.2, secondary[2]);
    if (outline >= 0) grid.outline(outline);
    const parent = "body";
    const world = { x: bodyX + dx * bodyW, y: bodyY + bodyH * 0.35 };
    const parentEntry = parts.find((part) => part.id === parent);
    addPart(parts, {
      id,
      name: `Leg ${index + 1}`,
      parent,
      x: parentEntry.pivotX + (world.x - bodyX),
      y: parentEntry.pivotY + (world.y - bodyY),
      width: grid.width,
      height: grid.height,
      pivotX: cx,
      pivotY: 1,
      grid,
      z: 1,
    });
    void dy;
    void legs;
  });

  // Wings.
  if (type === "flying" || type === "insect") {
    const wingSpan = W * (0.08 + (values.wingSpan / 100) * 0.26);
    for (const side of [-1, 1]) {
      const grid = new Grid(Math.round(wingSpan) + 3, Math.round(bodyH * 1.5) + 3, -1);
      const cx = side < 0 ? grid.width - 2 : 2;
      const color = type === "insect" ? palette.ramp("#d8edf0", 4) : primary;
      grid.triangle(cx, 2, cx + side * -wingSpan, 2, cx + side * -wingSpan * 0.7, grid.height * 0.7, color[2]);
      grid.line(cx, 2, cx + side * -wingSpan * 0.8, grid.height * 0.6, color[3]);
      grid.line(cx, 2, cx + side * -wingSpan * 0.4, grid.height * 0.3, color[1]);
      if (type === "insect") grid.rect(0, 0, 1, 1, -1);
      if (outline >= 0 && type !== "insect") grid.outline(outline);
      const parentEntry = parts.find((part) => part.id === "body");
      addPart(parts, {
        id: `wing-${side < 0 ? "left" : "right"}`,
        name: `${side < 0 ? "Left" : "Right"} wing`,
        parent: "body",
        x: parentEntry.pivotX + (bodyX - bodyX),
        y: parentEntry.pivotY + (bodyY - bodyH * 0.2 - bodyY),
        width: grid.width,
        height: grid.height,
        pivotX: side < 0 ? grid.width - 2 : 2,
        pivotY: 2,
        grid,
        z: 12,
      });
    }
  }

  hooks.onStage?.({ stage: "animation", progress: 0.78 });
  const animation = values.animation || "idle";
  const fps = [8, 12, 24].includes(Number(values.fps)) ? Number(values.fps) : 8;
  const duration = Math.round(1000 / fps);
  const frameCount = animation === "none" ? 1 : animation === "fly" ? 6 : animation === "walk" ? 6 : 4;
  const frames = Array.from({ length: frameCount }, (_, index) => {
    const phase = (index / frameCount) * Math.PI * 2;
    const pose = {};
    if (animation === "walk") {
      for (let i = 0; i < legCount; i++) {
        const isLeft = i % 2 === 0;
        pose[`leg-${i + 1}`] = Math.sin(phase + (isLeft ? 0 : Math.PI)) * 22;
      }
      pose.body = Math.sin(phase * 2) * 1.5;
      pose.head = Math.sin(phase + 0.7) * 2;
      if (tailSegments) for (let i = 1; i <= tailSegments; i++) pose[`tail-${i}`] = Math.sin(phase + i * 0.7) * 6;
    } else if (animation === "fly") {
      pose["wing-left"] = Math.sin(phase) * 45;
      pose["wing-right"] = -Math.sin(phase) * 45;
      pose.body = Math.sin(phase) * 2;
      pose.head = Math.sin(phase + 0.4) * 1.5;
      if (tailSegments) for (let i = 1; i <= tailSegments; i++) pose[`tail-${i}`] = Math.sin(phase + i * 0.6) * 8;
      pose["leg-1"] = 25;
      pose["leg-2"] = 25;
    } else if (animation === "idle") {
      pose.body = Math.sin(phase) * 1.2;
      pose.head = Math.sin(phase + 0.5) * 1.2;
      if (tailSegments) for (let i = 1; i <= tailSegments; i++) pose[`tail-${i}`] = Math.sin(phase + i * 0.5) * 4;
      if (type === "flying") {
        pose["wing-left"] = Math.sin(phase) * 8;
        pose["wing-right"] = -Math.sin(phase) * 8;
      }
    }
    const filtered = {};
    for (const part of parts) filtered[part.id] = Math.round((pose[part.id] || 0) * 10) / 10;
    return {
      duration,
      tag: animation === "none" ? "idle" : animation,
      pose: filtered,
      events: animation === "walk" && index === 0 ? [{ frame: 0, event: "footstep" }] : [],
      loop: true,
    };
  });

  hooks.onStage?.({ stage: "finalize", progress: 0.96 });
  return {
    kind: "character",
    template: template.id,
    creature: true,
    templateVersion: 1,
    engineVersion: config.engineVersion,
    width: W,
    height: H,
    palette: palette.hexes,
    paletteName: config.palette,
    seed: config.seed,
    config,
    values,
    style: style.id,
    rig: parts.sort((a, b) => a.z - b.z),
    frames,
    issues: [],
    animation,
    notes: [`${parts.length} creature parts`, `${frames.length} keyframes`],
  };
}