// A deterministic, typed node graph for custom procedural pixel-art pipelines.
// Nodes operate on indexed grids, masks, palettes and plain parameters.
import { Grid } from "../core/pixels.js";
import { normalizeSeed } from "../core/seed.js";
import { makePaletteContext, nearestIndex, hexToRgb } from "../core/color.js";
import { quantizeWithDither } from "../core/dither.js";
import { paletteByName } from "../core/palettes.js";
import {
  GRADIENT_PRESETS,
  normalizeStops,
  renderGradient,
} from "../background/gradients.js";
import {
  PATTERN_PRESETS,
  renderPattern,
} from "../background/patterns.js";
import { fbm2D } from "../background/noise.js";
import { warpGrid } from "../background/distortion.js";
import { shapeMask } from "../objects/silhouettes.js";
import { generateTileset } from "../tilemap/tilesets.js";

export const PORT_TYPES = ["number", "color", "palette", "image", "mask", "any"];
export const MAX_NODES = 120;
export const MAX_EDGES = 300;

const imagePort = (name = "image") => ({ name, type: "image", required: true });
const palettePort = () => ({ name: "palette", type: "palette", required: false });
const numberPort = (name = "seed", required = false) => ({ name, type: "number", required });

const node = (definition) => ({
  version: 1,
  inputs: [],
  outputs: [{ name: "out", type: "image" }],
  params: [],
  ...definition,
});

const RANGE = (key, label, min, max, step, def) => ({ key, label, type: "range", min, max, step, default: def });
const SELECT = (key, label, options, def) => ({ key, label, type: "select", options, default: def });
const COLOR = (key, label, def) => ({ key, label, type: "color", default: def });

function paletteFrom(inputs, ctx) {
  return inputs.palette?.colors || inputs.palette || paletteByName(ctx.paletteName || "Storybook");
}

function imageOutput(grid) {
  // "out" is the default output port; "image" is a friendly alias used by
  // image-processing nodes.
  return { image: grid, out: grid };
}

export const NODE_DEFINITIONS = {
  seed: node({
    label: "Master seed",
    category: "Input",
    inputs: [],
    outputs: [{ name: "seed", type: "number" }],
    params: [{ key: "seed", label: "Seed", type: "number", min: 0, max: 4294967295, step: 1, default: 1 }],
    evaluate: (_inputs, params, ctx) => ({
      seed: normalizeSeed(params.seed, ctx.seed),
    }),
  }),
  number: node({
    label: "Number",
    category: "Input",
    inputs: [],
    outputs: [{ name: "value", type: "number" }],
    params: [RANGE("value", "Value", -1000, 1000, 1, 1)],
    evaluate: (_inputs, params) => ({ value: Number(params.value) || 0 }),
  }),
  color: node({
    label: "Color",
    category: "Input",
    inputs: [],
    outputs: [{ name: "color", type: "color" }],
    params: [COLOR("color", "Color", "#89aa75")],
    evaluate: (_inputs, params) => ({ color: params.color }),
  }),
  palette: node({
    label: "Palette",
    category: "Input",
    inputs: [],
    outputs: [{ name: "palette", type: "palette" }],
    params: [
      SELECT("paletteName", "Palette preset", ["Storybook", "PICO-8", "GameBoy", "NES 54"], "Storybook"),
      { key: "colors", label: "Custom colors (comma separated)", type: "text", default: "" },
    ],
    evaluate: (_inputs, params, ctx) => {
      const custom = String(params.colors || "")
        .split(",")
        .map((entry) => entry.trim())
        .filter((entry) => /^#[0-9a-f]{6}$/i.test(entry));
      const colors = custom.length ? custom : paletteByName(params.paletteName || ctx.paletteName);
      return { palette: { colors } };
    },
  }),
  noise: node({
    label: "Noise",
    category: "Generation",
    inputs: [palettePort(), numberPort("seed")],
    params: [
      SELECT("noiseType", "Noise type", ["perlin", "simplex", "value", "worley", "white"], "perlin"),
      RANGE("frequency", "Frequency", 1, 1000, 1, 8),
      RANGE("octaves", "Octaves", 1, 8, 1, 4),
      RANGE("persistence", "Persistence", 0, 1, 0.05, 0.5),
      RANGE("lacunarity", "Lacunarity", 1, 4, 0.1, 2),
      RANGE("contrast", "Contrast", 0, 2, 0.05, 1),
      RANGE("brightness", "Brightness", 0, 2, 0.05, 1),
      COLOR("baseColor", "Base color", "#53785b"),
      RANGE("warp", "Domain warp", 0, 100, 1, 0),
    ],
    evaluate: (inputs, params, ctx) => {
      const palette = paletteFrom(inputs, ctx);
      const context = makePaletteContext(palette);
      const seed = inputs.seed ?? normalizeSeed(ctx.seed);
      const { width, height } = { width: ctx.width, height: ctx.height };
      const grid = new Grid(width, height, -1);
      const ramp = context.ramp(params.baseColor, 6);
      for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
          const value = fbm2D(params.noiseType, x, y, {
            seed,
            frequency: params.frequency,
            octaves: params.octaves,
            persistence: params.persistence,
            lacunarity: params.lacunarity,
            contrast: params.contrast,
            brightness: params.brightness,
            warp: params.warp,
          });
          const level = Math.min(ramp.length - 1, Math.floor(value * ramp.length));
          grid.set(x, y, ramp[level]);
        }
      return imageOutput(grid);
    },
  }),
  gradient: node({
    label: "Gradient",
    category: "Generation",
    inputs: [palettePort()],
    params: [
      SELECT("preset", "Gradient preset", GRADIENT_PRESETS.map((entry) => entry.id), "clear-day"),
      SELECT("type", "Type", ["linear", "radial", "conic", "diamond", "mesh"], "linear"),
      RANGE("angle", "Angle", 0, 360, 1, 90),
      RANGE("ditherAmount", "Dither amount", 0, 1, 0.05, 0.5),
    ],
    evaluate: (inputs, params, ctx) => {
      const palette = paletteFrom(inputs, ctx);
      const grid = new Grid(ctx.width, ctx.height, -1);
      const preset = GRADIENT_PRESETS.find((entry) => entry.id === params.preset) || GRADIENT_PRESETS[0];
      renderGradient(grid, makePaletteContext(palette), {
        type: params.type,
        stops: normalizeStops(preset.stops),
        angle: params.angle,
        dither: true,
        ditherAmount: params.ditherAmount,
        seed: ctx.seed,
      });
      return imageOutput(grid);
    },
  }),
  pattern: node({
    label: "Pattern",
    category: "Generation",
    inputs: [palettePort()],
    params: [
      SELECT("preset", "Pattern preset", PATTERN_PRESETS.map((entry) => entry.id), "brick-wall"),
      RANGE("rotation", "Rotation", 0, 360, 1, 0),
    ],
    evaluate: (inputs, params, ctx) => {
      const palette = paletteFrom(inputs, ctx);
      const recipe = PATTERN_PRESETS.find((entry) => entry.id === params.preset) || PATTERN_PRESETS[0];
      const grid = new Grid(ctx.width, ctx.height, -1);
      renderPattern(grid, makePaletteContext(palette), {
        ...recipe,
        rotation: params.rotation,
        seed: ctx.seed,
      });
      return imageOutput(grid);
    },
  }),
  shape: node({
    label: "Shape",
    category: "Generation",
    inputs: [palettePort()],
    outputs: [{ name: "out", type: "image" }, { name: "mask", type: "mask" }],
    params: [
      SELECT("shape", "Shape", ["ellipse", "rect", "triangle", "blob", "canopy", "capsule"], "blob"),
      RANGE("sizeX", "Size X (%)", 5, 100, 1, 60),
      RANGE("sizeY", "Size Y (%)", 5, 100, 1, 60),
      RANGE("jitter", "Silhouette jitter", 0, 100, 1, 18),
      COLOR("color", "Fill color", "#89aa75"),
      { key: "outline", label: "Outline", type: "boolean", default: true },
    ],
    evaluate: (inputs, params, ctx) => {
      const palette = paletteFrom(inputs, ctx);
      const context = makePaletteContext(palette);
      const width = ctx.width;
      const height = ctx.height;
      const descriptor =
        params.shape === "rect"
          ? {
              shape: "rect",
              x: width * (0.5 - params.sizeX / 200),
              y: height * (0.5 - params.sizeY / 200),
              width: width * (params.sizeX / 100),
              height: height * (params.sizeY / 100),
            }
          : params.shape === "triangle"
            ? {
                shape: "triangle",
                x1: width / 2,
                y1: height * (0.5 - params.sizeY / 200),
                x2: width * (0.5 - params.sizeX / 200),
                y2: height * (0.5 + params.sizeY / 200),
                x3: width * (0.5 + params.sizeX / 200),
                y3: height * (0.5 + params.sizeY / 200),
              }
            : params.shape === "capsule"
              ? {
                  shape: "capsule",
                  x1: width / 2,
                  y1: height * 0.2,
                  x2: width / 2,
                  y2: height * 0.8,
                  thickness: width * (params.sizeX / 100) * 0.5,
                }
              : params.shape === "canopy"
                ? {
                    shape: "canopy",
                    cx: width / 2,
                    cy: height / 2,
                    rx: width * (params.sizeX / 200),
                    ry: height * (params.sizeY / 200),
                    seed: ctx.seed,
                  }
                : params.shape === "ellipse"
                  ? { shape: "ellipse", cx: width / 2, cy: height / 2, rx: width * (params.sizeX / 200), ry: height * (params.sizeY / 200) }
                  : {
                      shape: "blob",
                      cx: width / 2,
                      cy: height / 2,
                      rx: width * (params.sizeX / 200),
                      ry: height * (params.sizeY / 200),
                      jitter: params.jitter / 100,
                      seed: ctx.seed,
                    };
      const mask = shapeMask(width, height, descriptor);
      const grid = new Grid(width, height, -1);
      const index = context.nearest(params.color);
      for (let i = 0; i < mask.length; i++) if (mask[i]) grid.pixels[i] = index;
      if (params.outline) grid.outline(context.nearest("#38323b"));
      return {
        image: grid,
        out: grid,
        mask: { mask: grid.mask(), width, height },
      };
    },
  }),
  distort: node({
    label: "Distort",
    category: "Process",
    inputs: [imagePort()],
    params: [
      SELECT("type", "Warp type", ["ripple", "twirl", "pinch", "bulge", "displacement"], "twirl"),
      RANGE("strength", "Strength", 0, 100, 1, 30),
      RANGE("frequency", "Frequency", 1, 32, 1, 8),
      SELECT("edge", "Edge behavior", ["clamp", "wrap", "transparent"], "clamp"),
    ],
    evaluate: (inputs, params, ctx) => {
      const grid = warpGrid(inputs.image, {
        ...params,
        seed: ctx.seed,
      });
      return imageOutput(grid);
    },
  }),
  threshold: node({
    label: "Threshold",
    category: "Process",
    inputs: [imagePort()],
    outputs: [{ name: "mask", type: "mask" }],
    params: [RANGE("level", "Threshold level", 0, 1, 0.01, 0.5)],
    evaluate: (inputs, params) => {
      const grid = inputs.image;
      const mask = new Uint8Array(grid.pixels.length);
      const max = Math.max(1, ...Array.from(grid.pixels));
      for (let i = 0; i < grid.pixels.length; i++) {
        const value = grid.pixels[i];
        if (value < 0) continue;
        mask[i] = value / max >= params.level ? 1 : 0;
      }
      return { mask: { mask, width: grid.width, height: grid.height } };
    },
  }),
  dither: node({
    label: "Dither",
    category: "Process",
    inputs: [imagePort(), palettePort()],
    params: [
      SELECT("algorithm", "Dither algorithm", ["none", "ordered", "floyd-steinberg", "atkinson", "jarvis", "burkes", "sierra", "blue-noise"], "ordered"),
      RANGE("strength", "Strength", 0, 1, 0.05, 0.7),
    ],
    evaluate: (inputs, params, ctx) => {
      const palette = paletteFrom(inputs, ctx);
      const source = inputs.image;
      const context = makePaletteContext(palette);
      const rgb = new Float32Array(source.pixels.length * 3);
      for (let i = 0; i < source.pixels.length; i++) {
        const hex = source.pixels[i] >= 0 ? context.color(source.pixels[i]) : "#000000";
        const [r, g, b] = hexToRgb(hex);
        rgb[i * 3] = r;
        rgb[i * 3 + 1] = g;
        rgb[i * 3 + 2] = b;
      }
      const alpha = new Uint8Array(source.pixels.length);
      for (let i = 0; i < source.pixels.length; i++) alpha[i] = source.pixels[i] >= 0 ? 1 : 0;
      const pixels = quantizeWithDither(rgb, source.width, source.height, palette, {
        algorithm: params.algorithm,
        strength: params.strength,
        alpha,
        alphaThreshold: 0.5,
        seed: ctx.seed,
      });
      return imageOutput(Grid.from(source.width, source.height, pixels));
    },
  }),
  outline: node({
    label: "Outline",
    category: "Process",
    inputs: [imagePort()],
    params: [COLOR("color", "Outline color", "#151222"), SELECT("thickness", "Style", ["1px", "2px"], "1px")],
    evaluate: (inputs, params, ctx) => {
      const palette = paletteFrom(inputs, ctx);
      const context = makePaletteContext(palette);
      const grid = inputs.image.clone();
      grid.outline(context.nearest(params.color));
      if (params.thickness === "2px") grid.outline(context.nearest(params.color));
      return imageOutput(grid);
    },
  }),
  transform: node({
    label: "Transform",
    category: "Process",
    inputs: [imagePort()],
    params: [
      RANGE("rotation", "Rotation", 0, 360, 1, 0),
      RANGE("scale", "Scale", 0.1, 2, 0.05, 1),
      { key: "flipX", label: "Flip X", type: "boolean", default: false },
      { key: "flipY", label: "Flip Y", type: "boolean", default: false },
      RANGE("offsetX", "Offset X", -100, 100, 1, 0),
      RANGE("offsetY", "Offset Y", -100, 100, 1, 0),
    ],
    evaluate: (inputs, params) => {
      const source = inputs.image;
      let grid = source.clone();
      if (params.flipX) grid.flipX();
      if (params.flipY) grid.flipY();
      if (params.rotation) grid = grid.rotate(params.rotation);
      if (Math.abs(params.scale - 1) > 0.01) {
        const width = Math.max(1, Math.round(grid.width * params.scale));
        const height = Math.max(1, Math.round(grid.height * params.scale));
        grid = grid.scale(width, height);
      }
      if (params.offsetX || params.offsetY) {
        const shifted = new Grid(grid.width, grid.height, -1);
        shifted.blit(grid, Math.round(params.offsetX / 100 * grid.width), Math.round(params.offsetY / 100 * grid.height));
        grid = shifted;
      }
      return imageOutput(grid);
    },
  }),
  blend: node({
    label: "Blend",
    category: "Process",
    inputs: [imagePort("a"), { name: "b", type: "image", required: true }],
    params: [
      SELECT("mode", "Blend mode", ["over", "add", "multiply"], "over"),
      RANGE("opacity", "Opacity", 0, 100, 1, 100),
    ],
    evaluate: (inputs, params) => {
      const a = inputs.a.clone();
      const b = inputs.b;
      const opacity = params.opacity / 100;
      for (let i = 0; i < a.pixels.length; i++) {
        const value = b.pixels[i];
        if (value < 0) continue;
        if (params.mode === "over") {
          if (i % 2 === 0 || opacity >= 1) a.pixels[i] = value;
        } else if (params.mode === "add") a.pixels[i] = Math.max(a.pixels[i], value);
        else if (a.pixels[i] >= 0) a.pixels[i] = Math.round((a.pixels[i] + value) / 2);
      }
      return imageOutput(a);
    },
  }),
  layer: node({
    label: "Layer & offset",
    category: "Process",
    inputs: [imagePort("a"), { name: "b", type: "image", required: true }],
    params: [RANGE("offsetX", "X offset", -128, 128, 1, 0), RANGE("offsetY", "Y offset", -128, 128, 1, 0)],
    evaluate: (inputs, params) => {
      const a = inputs.a.clone();
      a.blit(inputs.b, Math.round(params.offsetX), Math.round(params.offsetY));
      return imageOutput(a);
    },
  }),
  maskCombine: node({
    label: "Mask combine",
    category: "Mask",
    inputs: [
      { name: "a", type: "mask", required: true },
      { name: "b", type: "mask", required: true },
    ],
    outputs: [{ name: "mask", type: "mask" }],
    params: [SELECT("op", "Operation", ["union", "subtract", "intersect"], "union")],
    evaluate: (inputs, params) => {
      const a = inputs.a;
      const b = inputs.b;
      const mask = new Uint8Array(a.mask.length);
      for (let i = 0; i < mask.length; i++) {
        if (params.op === "subtract") mask[i] = a.mask[i] && !b.mask[i] ? 1 : 0;
        else if (params.op === "intersect") mask[i] = a.mask[i] && b.mask[i] ? 1 : 0;
        else mask[i] = a.mask[i] || b.mask[i] ? 1 : 0;
      }
      return { mask: { mask, width: a.width, height: a.height } };
    },
  }),
  maskApply: node({
    label: "Apply mask",
    category: "Mask",
    inputs: [imagePort(), { name: "mask", type: "mask", required: true }],
    params: [{ key: "invert", label: "Invert mask", type: "boolean", default: false }],
    evaluate: (inputs, params, ctx) => {
      const grid = inputs.image.clone();
      const mask = inputs.mask;
      for (let i = 0; i < grid.pixels.length; i++) {
        const inside = !!mask.mask[i];
        if (params.invert ? inside : !inside) grid.pixels[i] = -1;
      }
      void ctx;
      return imageOutput(grid);
    },
  }),
  invert: node({
    label: "Invert colors",
    category: "Process",
    inputs: [imagePort(), palettePort()],
    params: [],
    evaluate: (inputs, ctx) => {
      const palette = paletteFrom(inputs, ctx);
      const context = makePaletteContext(palette);
      const grid = inputs.image.clone();
      for (let i = 0; i < grid.pixels.length; i++) {
        if (grid.pixels[i] < 0) continue;
        const [r, g, b] = hexToRgb(context.color(grid.pixels[i]));
        grid.pixels[i] = nearestIndex([255 - r, 255 - g, 255 - b], context.rgb);
      }
      return imageOutput(grid);
    },
  }),
  tileset: node({
    label: "Tileset",
    category: "Generation",
    outputs: [{ name: "atlas", type: "image" }, { name: "tiles", type: "any" }],
    params: [
      SELECT("theme", "Theme", ["grass", "stone", "water", "sand", "snow", "floor", "roof", "lava"], "stone"),
      RANGE("tileSize", "Tile size", 4, 32, 1, 16),
      SELECT("rule", "Rule", ["16", "47", "wang"], "47"),
    ],
    evaluate: (_inputs, params, ctx) => {
      const result = generateTileset({
        theme: params.theme,
        tileSize: params.tileSize,
        rule: params.rule,
        palette: ctx.paletteName || "Storybook",
        seed: ctx.seed,
        colorMode: ctx.colorMode,
        engineVersion: 1,
      });
      const grid = Grid.from(result.atlas.width, result.atlas.height, result.atlas.pixels);
      return { atlas: grid, tiles: result };
    },
  }),
  output: node({
    label: "Image output",
    category: "Output",
    inputs: [imagePort()],
    outputs: [{ name: "image", type: "image" }],
    params: [{ key: "name", label: "Output name", type: "text", default: "output" }],
    evaluate: (inputs, params) => ({ image: inputs.image, outputName: params.name || "output" }),
  }),
};

export const NODE_CATEGORIES = ["Input", "Generation", "Process", "Mask", "Output"];

export function createNode(type, overrides = {}) {
  const definition = NODE_DEFINITIONS[type];
  if (!definition) throw new Error(`Unknown node type: ${type}`);
  const params = Object.fromEntries(
    definition.params.map((descriptor) => [descriptor.key, descriptor.default]),
  );
  return {
    id: overrides.id || `node-${Math.random().toString(36).slice(2, 9)}`,
    type,
    x: overrides.x ?? 40,
    y: overrides.y ?? 40,
    params: { ...params, ...(overrides.params || {}) },
    disabled: !!overrides.disabled,
    seedOverride: overrides.seedOverride ?? null,
    label: overrides.label || definition.label,
  };
}

export function createExampleGraph() {
  const seed = createNode("seed", { id: "seed", x: 40, y: 40 });
  const palette = createNode("palette", { id: "palette", x: 40, y: 150 });
  const noise = createNode("noise", { id: "terrain", x: 260, y: 40 });
  const shape = createNode("shape", { id: "mask-shape", x: 260, y: 210 });
  const maskApply = createNode("maskApply", { id: "mask", x: 490, y: 120 });
  const gradient = createNode("gradient", { id: "sky", x: 260, y: 380 });
  const layer = createNode("layer", { id: "compose", x: 720, y: 200 });
  const output = createNode("output", { id: "output", x: 950, y: 200 });
  const edges = [
    edge("seed", "seed", "terrain", "seed"),
    edge("terrain", "out", "mask", "image"),
    edge("mask-shape", "mask", "mask", "mask"),
    edge("mask", "out", "compose", "a"),
    edge("sky", "out", "compose", "b"),
    edge("compose", "out", "output", "image"),
    edge("palette", "palette", "terrain", "palette"),
    edge("palette", "palette", "sky", "palette"),
    edge("palette", "palette", "mask-shape", "palette"),
  ];
  return { nodes: [seed, palette, noise, shape, maskApply, gradient, layer, output], edges };
}

export function edge(fromNode, fromPort, toNode, toPort) {
  return { from: { node: fromNode, port: fromPort }, to: { node: toNode, port: toPort } };
}

export function validateGraph(graph) {
  const issues = [];
  if (!graph || !Array.isArray(graph.nodes) || !Array.isArray(graph.edges)) {
    return { valid: false, issues: [{ level: "error", message: "The graph is malformed." }] };
  }
  if (graph.nodes.length > MAX_NODES)
    issues.push({ level: "error", message: `Graphs may contain at most ${MAX_NODES} nodes.` });
  if (graph.edges.length > MAX_EDGES)
    issues.push({ level: "error", message: `Graphs may contain at most ${MAX_EDGES} connections.` });
  const ids = new Set();
  for (const entry of graph.nodes) {
    if (!entry?.id || ids.has(entry.id))
      issues.push({ level: "error", message: "Node ids must be unique." });
    ids.add(entry.id);
    if (!NODE_DEFINITIONS[entry.type])
      issues.push({ level: "error", message: `Unknown node type "${entry.type}".` });
  }
  for (const connection of graph.edges) {
    if (!ids.has(connection.from?.node) || !ids.has(connection.to?.node))
      issues.push({ level: "error", message: "A connection references a missing node." });
    const target = graph.nodes.find((entry) => entry.id === connection.to?.node);
    const source = graph.nodes.find((entry) => entry.id === connection.from?.node);
    if (target && NODE_DEFINITIONS[target.type]) {
      const inputs = NODE_DEFINITIONS[target.type].inputs;
      const input = inputs.find((entry) => entry.name === connection.to.port);
      if (!input)
        issues.push({ level: "error", message: `"${target.type}" has no "${connection.to.port}" input.` });
      const output =
        source && NODE_DEFINITIONS[source.type]
          ? NODE_DEFINITIONS[source.type].outputs.find(
              (entry) => entry.name === connection.from.port,
            )
          : null;
      if (!output)
        issues.push({
          level: "error",
          message: `"${source?.type || "missing"}" has no "${connection.from.port}" output.`,
        });
      else if (
        input &&
        input.type !== "any" &&
        output.type !== "any" &&
        input.type !== output.type
      )
        issues.push({
          level: "error",
          message: `Cannot connect ${output.type} "${connection.from.port}" to ${input.type} "${connection.to.port}".`,
        });
    }
    if (connection.from?.node === connection.to?.node)
      issues.push({ level: "warning", message: "A node is connected to itself." });
  }
  const cycle = findCycle(graph);
  if (cycle.length)
    issues.push({
      level: "error",
      message: `Cycle detected: ${cycle.join(" → ")}.`,
    });
  return {
    valid: !issues.some((issue) => issue.level === "error"),
    issues,
  };
}

export function topologicalOrder(graph) {
  const incoming = new Map(graph.nodes.map((entry) => [entry.id, 0]));
  const adjacency = new Map(graph.nodes.map((entry) => [entry.id, []]));
  for (const connection of graph.edges) {
    if (!adjacency.has(connection.from?.node) || !incoming.has(connection.to?.node)) continue;
    adjacency.get(connection.from.node).push(connection.to.node);
    incoming.set(connection.to.node, (incoming.get(connection.to.node) || 0) + 1);
  }
  const queue = graph.nodes.filter((entry) => incoming.get(entry.id) === 0).map((entry) => entry.id);
  const order = [];
  while (queue.length) {
    const id = queue.shift();
    order.push(id);
    for (const next of adjacency.get(id) || []) {
      incoming.set(next, incoming.get(next) - 1);
      if (incoming.get(next) === 0) queue.push(next);
    }
  }
  if (order.length !== graph.nodes.length) {
    const cycle = findCycle(graph);
    throw new Error(`The node graph contains a cycle${cycle.length ? `: ${cycle.join(" → ")}` : "."}`);
  }
  return order;
}

export function findCycle(graph) {
  const state = new Map();
  const stack = [];
  const adjacency = new Map(graph.nodes.map((entry) => [entry.id, []]));
  for (const connection of graph.edges)
    if (adjacency.has(connection.from?.node))
      adjacency.get(connection.from.node).push(connection.to?.node);
  const visit = (id) => {
    const status = state.get(id) || 0;
    if (status === 1) {
      const index = stack.indexOf(id);
      return stack.slice(index).concat(id);
    }
    if (status === 2) return [];
    state.set(id, 1);
    stack.push(id);
    for (const next of adjacency.get(id) || []) {
      const cycle = visit(next);
      if (cycle.length) return cycle;
    }
    stack.pop();
    state.set(id, 2);
    return [];
  };
  for (const entry of graph.nodes) {
    const cycle = visit(entry.id);
    if (cycle.length) return cycle;
  }
  return [];
}

export function executeGraph(graph, context = {}) {
  const validation = validateGraph(graph);
  if (!validation.valid) throw new Error(validation.issues.find((issue) => issue.level === "error")?.message || "Invalid node graph.");
  const order = topologicalOrder(graph);
  const nodeMap = new Map(graph.nodes.map((entry) => [entry.id, entry]));
  const incoming = new Map(graph.nodes.map((entry) => [entry.id, []]));
  for (const connection of graph.edges) {
    if (!incoming.has(connection.to.node)) continue;
    incoming.get(connection.to.node).push(connection);
  }
  const outputs = new Map();
  const errors = [];
  const ctx = {
    width: context.width || 128,
    height: context.height || 128,
    seed: normalizeSeed(context.seed ?? 1),
    paletteName: context.paletteName || "Storybook",
    colorMode: context.colorMode || "indexed",
    style: context.style || null,
    cache: context.cache || new Map(),
  };
  for (const id of order) {
    const entry = nodeMap.get(id);
    const definition = NODE_DEFINITIONS[entry.type];
    if (!definition) continue;
    if (entry.disabled) {
      const passthrough = incoming
        .get(id)
        .map((connection) => outputs.get(connection.from.node)?.[connection.from.port])
        .find((value) => value !== undefined);
      outputs.set(id, passthrough !== undefined ? { out: passthrough, image: passthrough } : {});
      continue;
    }
    const inputs = {};
    let missing = false;
    for (const input of definition.inputs) {
      const connection = incoming.get(id).find((candidate) => candidate.to.port === input.name);
      if (connection) {
        const value = outputs.get(connection.from.node)?.[connection.from.port];
        if (value !== undefined) inputs[input.name] = value;
      }
      if (inputs[input.name] === undefined && input.required) missing = true;
    }
    if (missing) {
      errors.push({ node: id, message: `"${entry.label || entry.type}" is missing a required input.` });
      outputs.set(id, {});
      continue;
    }
    const seed = entry.seedOverride ?? ctx.seed;
    const nodeContext = { ...ctx, seed: normalizeSeed(seed, ctx.seed) };
    const cacheKey = `${id}:${JSON.stringify(entry.params)}:${seed}:${ctx.width}:${ctx.height}:${ctx.paletteName}:${entry.type}`;
    try {
      if (ctx.cache.has(cacheKey)) {
        outputs.set(id, ctx.cache.get(cacheKey));
        continue;
      }
      const result = definition.evaluate(inputs, entry.params, nodeContext);
      outputs.set(id, result || {});
      ctx.cache.set(cacheKey, result || {});
      context.onProgress?.({ node: id, type: entry.type });
    } catch (error) {
      errors.push({ node: id, message: error.message });
      outputs.set(id, {});
    }
  }
  const outputNodes = graph.nodes.filter((entry) => entry.type === "output");
  return {
    order,
    outputs,
    errors,
    images: outputNodes
      .map((entry) => ({
        node: entry.id,
        name: outputs.get(entry.id)?.outputName || entry.params.name || entry.id,
        image: outputs.get(entry.id)?.image || null,
      }))
      .filter((entry) => entry.image),
    valid: errors.length === 0,
  };
}

export function serializeGraph(graph) {
  const validation = validateGraph(graph);
  if (!validation.valid)
    throw new Error(validation.issues.find((issue) => issue.level === "error")?.message || "Cannot save an invalid graph.");
  return {
    version: 1,
    app: "Pixel Studio Node Graph",
    nodes: graph.nodes.map((entry) => ({
      id: entry.id,
      type: entry.type,
      label: entry.label,
      x: Math.round(entry.x),
      y: Math.round(entry.y),
      params: entry.params,
      disabled: !!entry.disabled,
      seedOverride: entry.seedOverride,
    })),
    edges: graph.edges.map((connection) => ({
      from: { ...connection.from },
      to: { ...connection.to },
    })),
  };
}

export function parseGraph(value) {
  const parsed = typeof value === "string" ? JSON.parse(value) : value;
  const graph = {
    nodes: (parsed.nodes || []).map((entry) => {
      if (!NODE_DEFINITIONS[entry.type]) throw new Error(`Unknown node type "${entry.type}".`);
      return {
        id: String(entry.id),
        type: entry.type,
        label: String(entry.label || NODE_DEFINITIONS[entry.type].label),
        x: Number(entry.x) || 0,
        y: Number(entry.y) || 0,
        params: entry.params && typeof entry.params === "object" ? entry.params : {},
        disabled: !!entry.disabled,
        seedOverride: entry.seedOverride === null || entry.seedOverride === undefined ? null : Number(entry.seedOverride),
      };
    }),
    edges: (parsed.edges || []).map((connection) => ({
      from: { node: String(connection.from?.node), port: String(connection.from?.port) },
      to: { node: String(connection.to?.node), port: String(connection.to?.port) },
    })),
  };
  const validation = validateGraph(graph);
  if (!validation.valid)
    throw new Error(validation.issues.find((issue) => issue.level === "error")?.message || "Invalid node graph.");
  return graph;
}

export function nodePreviewPalette(graph, context) {
  const paletteNode = graph.nodes.find((entry) => entry.type === "palette");
  if (!paletteNode) return paletteByName(context.paletteName || "Storybook");
  const result = executeGraph(
    {
      ...graph,
      nodes: graph.nodes.filter((entry) => entry.id === paletteNode.id),
      edges: [],
    },
    context,
  );
  return result.outputs.get(paletteNode.id)?.palette?.colors || paletteByName(context.paletteName);
}