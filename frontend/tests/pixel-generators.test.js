import test from "node:test";
import assert from "node:assert/strict";
import {
  createRandom,
  normalizeSeed,
} from "../src/pixel/generators/core/seed.js";
import {
  bayer,
  makePaletteContext,
  nearestIndex,
} from "../src/pixel/generators/core/color.js";
import {
  fbm2D,
  noise2D,
  noiseField,
  ridge2D,
} from "../src/pixel/generators/background/noise.js";
import {
  GRADIENT_PRESETS,
  normalizeStops,
  renderGradient,
  addStop,
  removeStop,
} from "../src/pixel/generators/background/gradients.js";
import {
  PATTERN_PRESETS,
  renderPattern,
  samplePattern,
} from "../src/pixel/generators/background/patterns.js";
import { warpGrid } from "../src/pixel/generators/background/distortion.js";
import { Grid } from "../src/pixel/generators/core/pixels.js";
import {
  evaluateConstraints,
  normalizeConstraints,
  constraintsForKind,
} from "../src/pixel/generators/core/constraints.js";
import {
  extractPalette,
  dedupePalette,
} from "../src/pixel/generators/core/paletteExtraction.js";
import { pixelizeReference } from "../src/pixel/generators/reference.js";
import {
  crossover,
  createIndividual,
  mutate,
} from "../src/pixel/generators/core/genetic.js";
import { GenerationHistory } from "../src/pixel/generators/core/history.js";
import {
  layoutSpriteSheet,
  engineSpriteMetadata,
  trimBounds,
} from "../src/pixel/generators/animation/sprite-sheets.js";
import {
  createExampleGraph,
  edge,
  executeGraph,
  parseGraph,
  serializeGraph,
  validateGraph,
} from "../src/pixel/generators/nodegraph/engine.js";
import {
  generateMap,
  validateMap,
  MAP_ALGORITHMS,
} from "../src/pixel/generators/tilemap/maps.js";
import {
  defaultConfig,
  generate,
  generateBatch,
  generateAsync,
  randomizeConfig,
  schemaFor,
} from "../src/pixel/generators/index.js";
import {
  buildAssetPack,
  checkPackStyle,
} from "../src/pixel/generators/assetPack.js";

const palette = [
  "#151222",
  "#38445f",
  "#638fba",
  "#a5d5df",
  "#efd3a3",
  "#fffaf0",
  "#89aa75",
  "#53785b",
  "#b95162",
  "#df8da3",
  "#e1b568",
  "#816594",
];

test("seeded random streams are reproducible and independent", () => {
  const a = createRandom(1234, "sky");
  const b = createRandom(1234, "sky");
  const c = createRandom(1234, "foliage");
  const left = Array.from({ length: 8 }, () => a.next());
  const right = Array.from({ length: 8 }, () => b.next());
  const other = Array.from({ length: 8 }, () => c.next());
  assert.deepEqual(left, right);
  assert.notDeepEqual(left, other);
  assert.equal(normalizeSeed("hello"), normalizeSeed("hello"));
  assert.notEqual(normalizeSeed("hello"), normalizeSeed("world"));
  assert.ok(left.every((value) => value >= 0 && value < 1));
});

test("noise is deterministic, bounded and periodically seamless", () => {
  for (const type of ["perlin", "simplex", "value", "worley", "white"]) {
    const first = noise2D(type, 3.25, 7.5, { seed: 9 });
    const second = noise2D(type, 3.25, 7.5, { seed: 9 });
    assert.equal(first, second, type);
    assert.ok(first >= 0 && first <= 1.0000001, type);
  }
  const a = fbm2D("value", 4, 9, { seed: 2, frequency: 4, octaves: 3, periodX: 32, periodY: 32 });
  const b = fbm2D("value", 36, 9, { seed: 2, frequency: 4, octaves: 3, periodX: 32, periodY: 32 });
  assert.ok(Math.abs(a - b) < 1e-9);
  const field = noiseField(16, 8, { type: "perlin", frequency: 2, seamless: true, seed: 3 });
  assert.equal(field.length, 128);
  assert.ok(Array.from(field).every((value) => value >= 0 && value <= 1));
  assert.ok(ridge2D("value", 1, 2, { seed: 3 }) >= 0);
});

test("gradient stops, dithering and color fields stay inside the palette", () => {
  const context = makePaletteContext(palette);
  const grid = new Grid(64, 32, -1);
  renderGradient(grid, context, {
    type: "linear",
    stops: GRADIENT_PRESETS[1].stops,
    angle: 90,
    dither: true,
    ditherAmount: 0.8,
    seed: 4,
  });
  assert.ok(Array.from(grid.pixels).every((value) => value >= 0 && value < palette.length));
  const floyd = new Grid(32, 16, -1);
  renderGradient(floyd, context, {
    type: "radial",
    stops: GRADIENT_PRESETS[0].stops,
    ditherAlgorithm: "floyd-steinberg",
    seed: 2,
  });
  assert.ok(Array.from(floyd.pixels).every((value) => value >= 0 && value < palette.length));
  const stops = normalizeStops(GRADIENT_PRESETS[0].stops);
  const added = addStop(stops, { position: 0.3, color: "#ffffff", opacity: 100 });
  assert.ok(added.length >= stops.length);
  assert.ok(removeStop(added, 1).length >= 2);
  assert.ok(bayer(0, 0) < bayer(1, 0) && bayer(7, 7) < 0.5);
  assert.equal(nearestIndex([255, 255, 255], context.rgb), 5);
});

test("patterns tile exactly for grid-based recipes and remain deterministic", () => {
  const one = samplePattern("grid", 3, 5, {
    cellSize: 8,
    spacing: 0,
    strokeWidth: 1,
    rotation: 0,
    seed: 1,
  });
  const two = samplePattern("grid", 35, 5, {
    cellSize: 8,
    spacing: 0,
    strokeWidth: 1,
    rotation: 0,
    seed: 1,
  });
  assert.deepEqual(one, two);
  for (const preset of PATTERN_PRESETS) {
    const first = new Grid(32, 32, -1);
    const second = new Grid(32, 32, -1);
    const context = makePaletteContext(palette);
    renderPattern(first, context, { ...preset, seed: 7 });
    renderPattern(second, context, { ...preset, seed: 7 });
    assert.deepEqual(first.pixels, second.pixels, preset.id);
    assert.ok(Array.from(first.pixels).every((value) => value >= -1 && value < palette.length));
  }
});

test("distortion preserves dimensions, indices and edge behavior", () => {
  const source = new Grid(24, 18, -1);
  for (let y = 2; y < 16; y++)
    for (let x = 2; x < 22; x++) source.set(x, y, (x + y) % palette.length);
  for (const type of ["ripple", "twirl", "pinch", "bulge", "spiral", "perspective", "domain-warp", "horizontal"]) {
    const warped = warpGrid(source, {
      type,
      strength: 55,
      frequency: 6,
      edge: "wrap",
      seed: 3,
      radius: 0.8,
      iterations: 2,
    });
    assert.equal(warped.width, 24);
    assert.equal(warped.height, 18);
    assert.ok(Array.from(warped.pixels).every((value) => value >= -1 && value < palette.length), type);
  }
});

test("constraint engine reports collisions and accepts configured assemblies", () => {
  const collisionComponents = [
    { key: "a", name: "A", bounds: { x: 0, y: 0, width: 10, height: 10 } },
    { key: "b", name: "B", bounds: { x: 2, y: 2, width: 10, height: 10 } },
  ];
  const components = [
    { key: "a", name: "A", bounds: { x: 0, y: 0, width: 10, height: 10 } },
    { key: "b", name: "B", parent: "a", bounds: { x: 2, y: 2, width: 10, height: 10 } },
  ];
  const collision = evaluateConstraints(
    { components: collisionComponents, width: 32, height: 32, palette },
    normalizeConstraints([{ type: "collision", severity: "error", maxOverlap: 0.2 }]),
  );
  assert.equal(collision.passed, false);
  const attached = evaluateConstraints(
    { components, width: 32, height: 32, palette },
    normalizeConstraints([{ type: "attachment", severity: "error", tolerance: 2 }]),
  );
  assert.equal(attached.passed, true);
  const rig = [
    { id: "torso", name: "Torso", parent: null, x: 16, y: 16, width: 8, height: 8, pivotX: 4, pivotY: 1, pixels: [0] },
    { id: "head", name: "Head", parent: "missing", x: 4, y: 0, width: 8, height: 8, pivotX: 4, pivotY: 7, pixels: [0] },
  ];
  const broken = evaluateConstraints(
    { rig, width: 32, height: 32, palette },
    constraintsForKind("character"),
  );
  assert.equal(broken.passed, false);
});

test("palette extraction supports frequency, median cut, k-means and ramps", () => {
  const rgba = new Uint8ClampedArray(16 * 16 * 4);
  const colors = [
    [220, 40, 60],
    [40, 180, 80],
    [40, 80, 220],
    [240, 230, 180],
  ];
  for (let i = 0; i < 256; i++) {
    const color = colors[i % colors.length];
    rgba[i * 4] = color[0];
    rgba[i * 4 + 1] = color[1];
    rgba[i * 4 + 2] = color[2];
    rgba[i * 4 + 3] = 255;
  }
  for (const method of ["median-cut", "kmeans", "frequency", "ramp"]) {
    const result = extractPalette(rgba, 16, 16, { count: 4, method });
    assert.ok(result.length >= 2 && result.length <= 4, method);
    assert.ok(result.every((color) => /^#[0-9a-f]{6}$/.test(color)));
  }
  assert.equal(dedupePalette(["#000000", "#000000", "#ffffff"]).length, 2);
});

test("reference conversion produces a palette, regions, silhouette and editable layers", () => {
  const width = 32;
  const height = 32;
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const index = (y * width + x) * 4;
      const inside = x > 8 && x < 24 && y > 6 && y < 26;
      rgba[index] = inside ? 190 : 250;
      rgba[index + 1] = inside ? 60 : 250;
      rgba[index + 2] = inside ? 60 : 250;
      rgba[index + 3] = 255;
    }
  const result = pixelizeReference({
    rgba,
    width,
    height,
    outWidth: 16,
    outHeight: 16,
    paletteSize: 6,
    backgroundRemoval: true,
    dither: "ordered",
    layers: true,
  });
  assert.equal(result.width, 16);
  assert.equal(result.height, 16);
  assert.ok(result.palette.length >= 2);
  assert.ok(result.pixels.every((value) => value >= -1 && value < result.palette.length));
  assert.ok(result.regions.length >= 1);
  assert.equal(result.layers.length, 3);
  assert.ok(result.silhouette.some(Boolean));
});

test("genetic variation preserves locks and creates structured children", () => {
  const schema = schemaFor("object", "oak-tree");
  const a = createIndividual(
    defaultConfig("object", "oak-tree", { seed: 3, width: 32, height: 32 }),
  );
  const b = createIndividual(
    defaultConfig("object", "oak-tree", { seed: 4, width: 32, height: 32 }),
  );
  const rng = createRandom(9, "genetic");
  const child = crossover(a, b, schema, rng, { rate: 0.7 });
  assert.equal(child.config.kind, "object");
  assert.equal(child.config.template, "oak-tree");
  const mutated = mutate(child, schema, rng, {
    rate: 1,
    strength: 25,
    locked: ["baseColor", "material"],
  });
  assert.equal(mutated.config.params.baseColor, child.config.params.baseColor);
  assert.equal(mutated.config.params.material, child.config.params.material);
});

test("generation history branches, compares and duplicates configurations", () => {
  const history = new GenerationHistory(8);
  const first = history.push({
    generator: "oak-tree",
    parameters: { leafDensity: 30 },
    seed: 11,
  });
  const second = history.push({
    generator: "oak-tree",
    parameters: { leafDensity: 70 },
    seed: 12,
  });
  assert.equal(history.current().id, second.id);
  assert.equal(history.undo().id, first.id);
  const comparison = history.compare(first.id, second.id);
  assert.ok(comparison.differences.some((entry) => entry.key === "leafDensity"));
  const copy = history.duplicate(second.id, { seed: 99 });
  assert.equal(copy.parentId, second.id);
  const restored = GenerationHistory.fromJSON(history.toJSON());
  assert.equal(restored.entries.length, history.entries.length);
});

test("sprite-sheet layout trims, pads, extrudes and emits engine metadata", () => {
  const pixels = new Array(16 * 16).fill(-1);
  for (let y = 4; y < 12; y++)
    for (let x = 5; x < 11; x++) pixels[y * 16 + x] = 2;
  const bounds = trimBounds(pixels, 16, 16);
  assert.deepEqual(
    { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height },
    { x: 5, y: 4, width: 6, height: 8 },
  );
  const frames = Array.from({ length: 4 }, (_, index) => ({
    index,
    width: 16,
    height: 16,
    bounds: { ...bounds, sourceWidth: 16, sourceHeight: 16 },
    duration: 100,
    tag: index < 2 ? "idle" : "walk",
    events: [],
  }));
  const sheet = layoutSpriteSheet(frames, {
    layout: "grid",
    padding: 1,
    extrude: 1,
    trim: true,
  });
  assert.equal(sheet.placements.length, 4);
  assert.ok(sheet.placements.every((entry) => entry.spriteWidth === 6));
  assert.ok(sheet.width > 12 && sheet.height > 8);
  const metadata = engineSpriteMetadata(sheet, frames, {
    engine: "godot",
    image: "sprites.png",
    scale: 2,
  });
  assert.equal(metadata.frames.length, 4);
  assert.equal(metadata.animations.length, 2);
  assert.equal(metadata.animations[0].name, "idle");
  const unity = engineSpriteMetadata(sheet, frames, { engine: "unity" });
  assert.ok(unity.frames[0].sourceSize.w === 16);
});

test("node graph executes the example, caches deterministically and rejects cycles", () => {
  const graph = createExampleGraph();
  const first = executeGraph(graph, {
    width: 48,
    height: 32,
    seed: 12,
    paletteName: "Storybook",
  });
  const second = executeGraph(graph, {
    width: 48,
    height: 32,
    seed: 12,
    paletteName: "Storybook",
  });
  assert.ok(first.images.length >= 1);
  assert.deepEqual(
    first.images[0].image.pixels,
    second.images[0].image.pixels,
  );
  const serialized = serializeGraph(graph);
  const parsed = parseGraph(JSON.stringify(serialized));
  assert.equal(parsed.nodes.length, graph.nodes.length);
  const cyclic = {
    nodes: graph.nodes,
    edges: [
      ...graph.edges,
      edge("output", "image", "terrain", "image"),
    ],
  };
  const validation = validateGraph(cyclic);
  assert.equal(validation.valid, false);
  assert.ok(validation.issues.some((issue) => /Cycle/.test(issue.message)));
});

test("every map algorithm is deterministic and produces a connected layout", () => {
  for (const algorithm of MAP_ALGORITHMS) {
    const config = {
      width: 24,
      height: 18,
      algorithm,
      seed: 5,
      density: 0.46,
      iterations: 4,
      roomCount: 6,
      minRoomSize: 5,
      repair: true,
    };
    const first = generateMap(config);
    const second = generateMap(config);
    assert.deepEqual(first.map, second.map, algorithm);
    const validation = validateMap(first);
    assert.equal(validation.valid, true, algorithm);
    assert.ok(first.spawn, algorithm);
  }
});

test("batch generation returns deterministic variants and respects locked values", async () => {
  const base = defaultConfig("object", "oak-tree", {
    seed: 21,
    width: 32,
    height: 32,
  });
  const locked = ["baseColor", "material"];
  const variants = await generateBatch(
    {
      ...base,
      batch: 3,
      variationStrength: 55,
      locked,
      variations: { trunkHeight: { min: 20, max: 60 } },
    },
    { count: 3, isCancelled: () => false },
  );
  assert.equal(variants.length, 3);
  assert.equal(new Set(variants.map((entry) => entry.seed)).size, 3);
  for (const variant of variants) {
    assert.equal(variant.config.params.baseColor, base.params.baseColor);
    assert.equal(variant.config.params.material, base.params.material);
    assert.ok(variant.result.layers.length > 0);
  }
});

test("asset packs are style-consistent, complete and retain per-asset configs", () => {
  const pack = buildAssetPack({
    theme: "fantasy-forest",
    style: "16-bit-rpg",
    palette: "Storybook",
    seed: 77,
    backgroundCount: 2,
    objectCount: 4,
    characterCount: 1,
    exportTarget: "godot",
  });
  assert.ok(pack.assets.length >= 10);
  assert.ok(pack.assets.some((asset) => asset.type === "background"));
  assert.ok(pack.assets.some((asset) => asset.type === "object"));
  assert.ok(pack.assets.some((asset) => asset.type === "tileset"));
  assert.ok(pack.assets.some((asset) => asset.type === "animation"));
  assert.equal(checkPackStyle(pack).valid, true);
  assert.ok(pack.assets.every((asset) => asset.config.palette === "Storybook"));
  assert.ok(pack.assets.every((asset) => asset.config.style === "16-bit-rpg"));
});

test("randomization preserves locks and configuration validation rejects bad input", () => {
  const base = defaultConfig("object", "oak-tree", { seed: 2, width: 32, height: 32 });
  const before = base.params.leafColor;
  const next = randomizeConfig(
    { ...base, locked: ["leafColor"], variationStrength: 100 },
    { seed: 9 },
  );
  assert.equal(next.params.leafColor, before);
  assert.throws(() => defaultConfig("background", "not-real"), /Unknown background template/);
  assert.throws(
    () => defaultConfig("object", "oak-tree", { width: 9000, height: 32 }),
    /budget|8 × 8/,
  );
});

test("async generation reports progress and can be cancelled before work", async () => {
  const config = defaultConfig("effect", "fire", { seed: 5, width: 24, height: 24 });
  const progress = [];
  const result = await generateAsync(config, {
    onProgress: (event) => progress.push(event.progress),
    isCancelled: () => false,
  });
  assert.equal(result.kind, "effect");
  assert.ok(progress.length >= 2);
  await assert.rejects(
    () =>
      generateAsync(config, {
        onProgress: () => {},
        isCancelled: () => true,
      }),
    (error) => error.cancelled === true,
  );
});

test("generation is deterministic across independent runs", () => {
  const config = defaultConfig("background", "forest", {
    seed: 123,
    width: 64,
    height: 36,
    palette: "Storybook",
  });
  const first = generate(config);
  const second = generate(config);
  assert.deepEqual(first.palette, second.palette);
  assert.equal(first.layers.length, second.layers.length);
  for (let index = 0; index < first.layers.length; index++)
    assert.deepEqual(first.layers[index].pixels, second.layers[index].pixels);
  const other = generate({ ...config, seed: 124 });
  assert.notDeepEqual(first.layers[0].pixels, other.layers[0].pixels);
});