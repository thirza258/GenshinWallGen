// Background generator registry, shared schema and deterministic layer runner.
import { Grid } from "../core/pixels.js";
import { Paint } from "../core/paint.js";
import { makePaletteContext } from "../core/color.js";
import { normalizeValues } from "../core/parameters.js";
import { resolvePalette } from "../core/palettes.js";
import { createRandom } from "../core/seed.js";
import { styleById } from "../core/styles.js";
import { ATMOSPHERE, SKY_STOPS, drawSky } from "./terrain.js";
import { GRADIENT_PRESETS } from "./gradients.js";
import { warpGrid } from "./distortion.js";
import {
  forestPlan,
  landscapePlan,
  seamlessPlan,
} from "./landscapes.js";
import {
  cityPlan,
  dungeonPlan,
  fantasyPlan,
  interiorPlan,
  villagePlan,
} from "./environments.js";
import {
  castlePlan,
  desertPlan,
  islandPlan,
  oceanPlan,
  snowfieldPlan,
  spacePlan,
  templePlan,
} from "./special.js";
import { applyGrain, atmosphereFor, combineLayers } from "./composition.js";

export const BACKGROUND_VERSION = 1;

const RANGE = (key, label, min, max, step, def, group = "Composition", tier = "advanced", unit = "") => ({
  key,
  label,
  type: "range",
  min,
  max,
  step,
  default: def,
  group,
  tier,
  unit,
});
const SELECT = (key, label, options, def, group = "Composition", tier = "advanced") => ({
  key,
  label,
  type: "select",
  options,
  default: def,
  group,
  tier,
});
const COLOR = (key, label, def, group = "Light & color", tier = "advanced") => ({
  key,
  label,
  type: "color",
  default: def,
  group,
  tier,
});

export const COMMON_BACKGROUND_SCHEMA = [
  RANGE("horizon", "Horizon height", 0.2, 0.85, 0.01, 0.56, "Composition", "basic"),
  RANGE("mountainHeight", "Mountain height", 0, 100, 1, 55, "Terrain", "basic"),
  RANGE("roughness", "Terrain roughness", 0, 100, 1, 48, "Terrain", "advanced"),
  RANGE("density", "Overall density", 0, 100, 1, 58, "Composition", "basic"),
  RANGE("detail", "Detail level", 0, 100, 1, 62, "Composition", "basic"),
  RANGE("vegetation", "Vegetation", 0, 100, 1, 48, "Terrain", "basic"),
  RANGE("treeDensity", "Tree density", 0, 100, 1, 45, "Terrain", "advanced"),
  RANGE("buildingDensity", "Building density", 0, 100, 1, 45, "Terrain", "advanced"),
  RANGE("rocks", "Rocks", 0, 40, 1, 8, "Details", "advanced"),
  RANGE("bushes", "Bushes", 0, 40, 1, 10, "Details", "advanced"),
  RANGE("flowers", "Flowers", 0, 60, 1, 18, "Details", "advanced"),
  RANGE("mushrooms", "Mushrooms", 0, 20, 1, 3, "Details", "expert"),
  RANGE("islands", "Floating islands", 1, 10, 1, 3, "Details", "advanced"),
  RANGE("crystals", "Crystals", 0, 20, 1, 5, "Details", "advanced"),
  RANGE("torches", "Torches", 0, 12, 1, 3, "Details", "advanced"),
  RANGE("vines", "Hanging vines", 0, 20, 1, 4, "Details", "expert"),
  RANGE("waterLevel", "Water level", 0, 100, 1, 30, "Terrain", "advanced"),
  RANGE("clouds", "Clouds", 0, 100, 1, 45, "Sky", "basic"),
  RANGE("starDensity", "Star density", 0, 100, 1, 45, "Sky", "advanced"),
  RANGE("sunX", "Sun X", 0, 1, 0.01, 0.74, "Sky", "expert"),
  RANGE("sunY", "Sun Y", 0, 1, 0.01, 0.22, "Sky", "expert"),
  RANGE("celestialSize", "Sun / moon size", 2, 18, 1, 6, "Sky", "advanced"),
  SELECT("celestial", "Sun & moon", ["auto", "sun", "moon", "none"], "auto", "Sky", "advanced"),
  SELECT("timeOfDay", "Time of day", ["dawn", "day", "dusk", "night", "storm", "magic"], "day", "Light & color", "basic"),
  SELECT("skyPreset", "Sky gradient", ["auto", "day", "sunset", "night", "magic", "golden", "custom"], "auto", "Light & color", "basic"),
  { key: "skyStops", label: "Custom sky stops", type: "stops", default: [], group: "Light & color", tier: "expert" },
  SELECT("weather", "Weather", ["clear", "rain", "snow", "petals", "fireflies", "dust"], "clear", "Light & color", "basic"),
  RANGE("fog", "Atmospheric fog", 0, 100, 1, 30, "Light & color", "basic"),
  RANGE("vignette", "Vignette", 0, 100, 1, 18, "Light & color", "advanced"),
  { key: "lightRays", label: "God rays", type: "range", min: 0, max: 8, step: 1, default: 0, group: "Light & color", tier: "advanced" },
  { key: "snowCaps", label: "Snow caps", type: "boolean", default: true, group: "Terrain", tier: "advanced" },
  { key: "fence", label: "Fence", type: "boolean", default: false, group: "Details", tier: "advanced" },
  { key: "birds", label: "Birds", type: "range", min: 0, max: 20, step: 1, default: 4, group: "Sky", tier: "expert" },
  { key: "fillBackground", label: "Fill transparent sky with background", type: "boolean", default: false, group: "Output", tier: "advanced" },
  { key: "seamless", label: "Seamless tiling", type: "boolean", default: false, group: "Output", tier: "basic" },
  { key: "layerGrain", label: "Layer grain", type: "range", min: 0, max: 100, step: 1, default: 0, group: "Output", tier: "expert" },
  SELECT("noiseType", "Noise type", ["perlin", "simplex", "value", "worley", "white"], "perlin", "Noise & texture", "advanced"),
  SELECT("noiseMode", "Noise composition", ["fbm", "ridged", "turbulence", "hybrid", "billow"], "fbm", "Noise & texture", "advanced"),
  RANGE("warpStrength", "Domain warp", 0, 50, 1, 0, "Noise & texture", "expert"),
  RANGE("warpScale", "Domain warp scale", 0.25, 4, 0.05, 1, "Noise & texture", "expert"),
  RANGE("offsetX", "Noise offset X", -500, 500, 1, 0, "Noise & texture", "expert"),
  RANGE("offsetY", "Noise offset Y", -500, 500, 1, 0, "Noise & texture", "expert"),
  SELECT("ditherAlgorithm", "Dithering algorithm", ["none", "ordered", "floyd-steinberg", "atkinson", "jarvis", "burkes", "sierra", "blue-noise"], "ordered", "Noise & texture", "advanced"),
  SELECT("distortionType", "Distortion type", ["ripple", "twirl", "pinch", "bulge", "spiral", "perspective", "horizontal", "vertical", "domain-warp"], "twirl", "Distortion", "advanced"),
  RANGE("distortionStrength", "Distortion strength", 0, 100, 1, 0, "Distortion", "advanced"),
  RANGE("distortionFrequency", "Distortion frequency", 1, 32, 1, 8, "Distortion", "advanced"),
  RANGE("distortionRadius", "Distortion radius", 0.05, 1, 0.05, 1, "Distortion", "expert"),
  SELECT("distortionFalloff", "Distortion falloff", ["smooth", "linear", "none"], "smooth", "Distortion", "expert"),
  RANGE("distortionIterations", "Distortion passes", 1, 4, 1, 1, "Distortion", "expert"),
  RANGE("distortionCenterX", "Distortion center X", 0, 1, 0.01, 0.5, "Distortion", "expert"),
  RANGE("distortionCenterY", "Distortion center Y", 0, 1, 0.01, 0.5, "Distortion", "expert"),
  SELECT("skyGradientType", "Sky gradient type", ["linear", "radial", "conic", "diamond", "mesh"], "linear", "Sky", "advanced"),
  RANGE("skyGradientAngle", "Sky gradient angle", 0, 360, 1, 90, "Sky", "advanced"),
  RANGE("skyGradientCenterX", "Sky gradient center X", 0, 1, 0.01, 0.5, "Sky", "expert"),
  RANGE("skyGradientCenterY", "Sky gradient center Y", 0, 1, 0.01, 0.5, "Sky", "expert"),
  SELECT("skyGradientSpread", "Sky gradient spread", ["clamp", "repeat", "reflect"], "clamp", "Sky", "expert"),
  RANGE("noiseFrequency", "Noise frequency", 1, 1000, 1, 8, "Noise & texture", "advanced"),
  RANGE("octaves", "Noise octaves", 1, 8, 1, 4, "Noise & texture", "advanced"),
  RANGE("persistence", "Persistence", 0, 1, 0.05, 0.5, "Noise & texture", "expert"),
  RANGE("lacunarity", "Lacunarity", 1, 4, 0.1, 2, "Noise & texture", "expert"),
  RANGE("contrast", "Noise contrast", 0, 2, 0.05, 1, "Noise & texture", "expert"),
  RANGE("brightness", "Noise brightness", 0, 2, 0.05, 1, "Noise & texture", "expert"),
  RANGE("grain", "Sky grain", 0, 100, 1, 0, "Noise & texture", "expert"),
  { key: "dither", label: "Ordered dithering", type: "boolean", default: true, group: "Noise & texture", tier: "advanced" },
  SELECT("patternPreset", "Texture preset", ["grass-field", "brick-wall", "stone-wall", "water", "clouds", "stars", "runes", "sci-fi-panels", "floor-tiles", "foliage"], "grass-field", "Texture", "basic"),
  SELECT("patternType", "Texture pattern", ["preset", "grid", "checker", "dots", "stripes", "crosshatch", "waves", "blobs", "geometric", "hex", "cellular", "topographic", "brick", "panels", "runes", "foliage", "stars", "stone", "water", "grass", "scatter", "ornamental"], "preset", "Texture", "advanced"),
  RANGE("cellSize", "Cell size", 2, 32, 1, 8, "Texture", "advanced"),
  RANGE("spacing", "Spacing", 0, 16, 1, 2, "Texture", "advanced"),
  RANGE("strokeWidth", "Stroke width", 1, 8, 1, 1, "Texture", "advanced"),
  RANGE("positionJitter", "Position jitter", 0, 100, 1, 0, "Texture", "expert"),
  RANGE("sizeJitter", "Size jitter", 0, 100, 1, 0, "Texture", "expert"),
  RANGE("warp", "Pattern warp", 0, 100, 1, 0, "Texture", "expert"),
  RANGE("patternRotation", "Pattern rotation", 0, 360, 1, 0, "Texture", "advanced"),
  COLOR("textureBase", "Texture background", "#4e7052", "Texture", "advanced"),
  COLOR("textureColor", "Texture color", "#53785b", "Texture", "advanced"),
  COLOR("textureAccent", "Texture accent", "#354f45", "Texture", "advanced"),
  COLOR("textureHighlight", "Texture highlight", "#89aa75", "Texture", "advanced"),
  { key: "noiseTexture", label: "Add noise texture", type: "boolean", default: true, group: "Texture", tier: "advanced" },
  SELECT("roomStyle", "Room style", ["cafe", "library", "bedroom", "living"], "cafe", "Interior", "basic"),
  SELECT("caveFeature", "Cave feature", ["water", "lava", "crystals", "plain"], "crystals", "Dungeon", "basic"),
  COLOR("windowGlow", "Window glow", "#e1b568", "Light & color", "advanced"),
];

const COMMON_KEYS = new Set(COMMON_BACKGROUND_SCHEMA.map((entry) => entry.key));
void COMMON_KEYS;

function mergeSchema(template) {
  const merged = new Map(COMMON_BACKGROUND_SCHEMA.map((entry) => [entry.key, entry]));
  for (const entry of template.params || [])
    merged.set(entry.key, { ...(merged.get(entry.key) || {}), ...entry });
  return Array.from(merged.values());
}

export const BACKGROUND_TEMPLATES = [
  {
    id: "landscape",
    name: "Landscape",
    description: "Mountains, hills, water and layered atmospheric depth.",
    defaults: { timeOfDay: "day", mountainHeight: 60, vegetation: 45 },
    plan: landscapePlan,
  },
  {
    id: "forest",
    name: "Forest",
    description: "A deep layered forest with a winding path and undergrowth.",
    defaults: { timeOfDay: "dusk", treeDensity: 70, vegetation: 80, fog: 42, mushrooms: 6, weather: "fireflies" },
    plan: forestPlan,
  },
  {
    id: "village",
    name: "Village",
    description: "Cottages, warm windows, lamps and a cobblestone lane.",
    defaults: { timeOfDay: "dusk", buildingDensity: 60, vegetation: 45, fence: true, weather: "fireflies", windowGlow: "#e1b568" },
    plan: villagePlan,
  },
  {
    id: "city",
    name: "City",
    description: "A neon skyline, glowing windows and a rain-slick street.",
    defaults: { timeOfDay: "night", buildingDensity: 75, vegetation: 20, weather: "rain", vignette: 30, windowGlow: "#e1b568" },
    plan: cityPlan,
  },
  {
    id: "interior",
    name: "Interior",
    description: "A cosy room with furniture, wallpaper, a window and a rug.",
    defaults: { timeOfDay: "dusk", roomStyle: "cafe", fog: 0, clouds: 0, celestial: "none", vegetation: 0, weather: "dust", vignette: 22 },
    plan: interiorPlan,
  },
  {
    id: "dungeon",
    name: "Dungeon",
    description: "Cave depths, crystals, hazards and torch-lit stone.",
    defaults: { timeOfDay: "night", caveFeature: "crystals", crystals: 10, torches: 4, rocks: 12, vegetation: 0, fog: 55, vignette: 40, weather: "fireflies" },
    plan: dungeonPlan,
  },
  {
    id: "fantasy",
    name: "Fantasy",
    description: "Floating islands, waterfalls, magic skies and distant castles.",
    defaults: { timeOfDay: "magic", islands: 3, crystals: 6, treeDensity: 55, starDensity: 70, weather: "petals", fog: 25 },
    plan: fantasyPlan,
  },
  {
    id: "desert",
    name: "Desert",
    description: "Sun-warmed dunes, cacti, dry rocks and dusty air.",
    defaults: { timeOfDay: "day", mountainHeight: 32, vegetation: 28, rocks: 14, waterLevel: 0, clouds: 12, weather: "dust", fog: 22 },
    plan: desertPlan,
  },
  {
    id: "snowfield",
    name: "Snowfield",
    description: "Pale snow, pines and crisp mountains under a cold sky.",
    defaults: { timeOfDay: "day", mountainHeight: 72, treeDensity: 62, vegetation: 40, weather: "snow", fog: 28, clouds: 35 },
    plan: snowfieldPlan,
  },
  {
    id: "ocean",
    name: "Ocean",
    description: "An open horizon, rolling waves and a small sailboat.",
    defaults: { timeOfDay: "day", waterLevel: 90, vegetation: 25, islands: 2, clouds: 42, weather: "clear" },
    plan: oceanPlan,
  },
  {
    id: "island",
    name: "Island",
    description: "A tropical shore with palms, rocks and turquoise water.",
    defaults: { timeOfDay: "day", islands: 3, treeDensity: 55, rocks: 10, waterLevel: 80, flowers: 22, weather: "clear" },
    plan: islandPlan,
  },
  {
    id: "castle",
    name: "Castle",
    description: "A fortified castle above a courtyard with banners and lamps.",
    defaults: { timeOfDay: "dusk", buildingDensity: 55, vegetation: 42, torches: 4, weather: "clear", fog: 24 },
    plan: castlePlan,
  },
  {
    id: "temple",
    name: "Temple",
    description: "A ceremonial temple garden with lanterns and a stone path.",
    defaults: { timeOfDay: "dawn", treeDensity: 55, flowers: 30, torches: 4, weather: "petals" },
    plan: templePlan,
  },
  {
    id: "space",
    name: "Space",
    description: "A star field, nebula clouds, a ringed planet and drifting asteroids.",
    defaults: { timeOfDay: "night", celestial: "moon", starDensity: 100, clouds: 0, vegetation: 0, weather: "clear", vignette: 0 },
    plan: spacePlan,
  },
  {
    id: "medieval-city",
    name: "Medieval city",
    description: "A dense old-town skyline with timber roofs and glowing windows.",
    defaults: { timeOfDay: "dusk", buildingDensity: 85, vegetation: 20, windowGlow: "#e1b568", weather: "fireflies" },
    plan: cityPlan,
  },
  {
    id: "modern-city",
    name: "Modern city",
    description: "Glass towers, lit windows and a clean daytime street.",
    defaults: { timeOfDay: "day", buildingDensity: 80, vegetation: 25, windowGlow: "#a5d5df", weather: "clear", vignette: 12 },
    plan: cityPlan,
  },
  {
    id: "cyberpunk-city",
    name: "Cyberpunk city",
    description: "Neon signs, rain-slick streets and a towering night skyline.",
    defaults: { timeOfDay: "night", buildingDensity: 90, vegetation: 10, windowGlow: "#ff77a8", weather: "rain", vignette: 38 },
    plan: cityPlan,
  },
  {
    id: "seamless-texture",
    name: "Seamless texture",
    description: "A game-ready tileable texture with a repeatable second detail layer.",
    defaults: { patternPreset: "grass-field", seamless: true, clouds: 0, celestial: "none", weather: "clear", fog: 0, vignette: 0, vegetation: 0 },
    plan: seamlessPlan,
    kind: "texture",
  },
];

export const BACKGROUND_TEMPLATE_BY_ID = Object.fromEntries(
  BACKGROUND_TEMPLATES.map((template) => [template.id, template]),
);

export function backgroundTemplate(id) {
  const template = BACKGROUND_TEMPLATE_BY_ID[id];
  if (!template) throw new Error(`Unknown background template: ${id}`);
  return template;
}

export function backgroundSchemaFor(id) {
  const template = backgroundTemplate(id);
  const merged = mergeSchema(template);
  return merged.map((entry) =>
    template.defaults?.[entry.key] !== undefined
      ? { ...entry, default: template.defaults[entry.key] }
      : entry,
  );
}

export function backgroundDefaults(id) {
  return normalizeValues(backgroundSchemaFor(id), {});
}

function applySkyPreset(values) {
  if (values.skyPreset === "custom" && values.skyStops?.length) return values.skyStops;
  const preset = GRADIENT_PRESETS.find((entry) => entry.id === values.skyPreset);
  if (preset) return preset.stops;
  if (values.skyPreset === "day") return SKY_STOPS.day;
  if (values.skyPreset === "night") return SKY_STOPS.night;
  if (values.skyPreset === "magic") return SKY_STOPS.magic;
  if (values.skyPreset === "sunset") return SKY_STOPS.dusk;
  if (values.skyPreset === "golden") return GRADIENT_PRESETS.find((entry) => entry.id === "golden")?.stops || [];
  return [];
}

export function planBackground(config) {
  const template = backgroundTemplate(config.template);
  const schema = backgroundSchemaFor(config.template);
  const values = normalizeValues(schema, config.params);
  const style = styleById(config.style);
  const paletteHexes = resolvePalette(config, style);
  const palette = makePaletteContext(paletteHexes, {
    grayscaleMode: config.colorMode === "grayscale",
    rgbMode: config.colorMode === "rgb",
  });
  const rng = createRandom(config.seed, "background");
  values.background = config.background || values.background || "#000000";
  const presetStops = applySkyPreset(values);
  if (presetStops.length) values.skyStops = presetStops;
  // Style presets nudge the art direction without overriding explicit values.
  const styleDefaults = style.background || {};
  for (const key of ["density", "detail"]) {
    if (styleDefaults[key] !== undefined)
      values[key] = Math.round((values[key] + styleDefaults[key]) / 2);
  }
  const streams = new Map();
  const rngFor = (key) => {
    if (!streams.has(key)) streams.set(key, rng.fork(key));
    return streams.get(key);
  };
  const shared = {
    config,
    values,
    palette,
    style,
    width: config.width,
    height: config.height,
    seed: config.seed,
    rngFor,
  };
  const plan = template.plan(shared);
  return {
    template,
    style,
    palette,
    values,
    shared,
    layers: plan.map((layer) => ({
      ...layer,
      seed: rngFor(`layer:${layer.key}`).stream,
    })),
  };
}

export function renderBackgroundLayer(plan, layer, hooks = {}) {
  const grid = new Grid(plan.shared.width, plan.shared.height, -1);
  const atmosphere = atmosphereFor(plan.values.timeOfDay, layer.ratio || 0);
  const paint = new Paint(grid, plan.palette, {
    rng: plan.shared.rngFor(`paint:${layer.key}`),
    tint: layer.tint || atmosphere.tint,
    tintAmount: layer.tintAmount ?? Math.min(0.24, atmosphere.amount * (layer.fog ?? 0.2)),
  });
  layer.draw(paint, plan.shared);
  let outputGrid = grid;
  if (plan.values.distortionStrength > 0 && layer.key !== "fx")
    outputGrid = warpGrid(grid, {
      type: plan.values.distortionType || "twirl",
      strength: plan.values.distortionStrength,
      frequency: plan.values.distortionFrequency,
      edge: "clamp",
      seed: plan.shared.seed,
      radius: plan.values.distortionRadius ?? 1,
      falloff: plan.values.distortionFalloff || "smooth",
      iterations: plan.values.distortionIterations || 1,
      centerX: plan.values.distortionCenterX ?? 0.5,
      centerY: plan.values.distortionCenterY ?? 0.5,
    });
  if (plan.values.layerGrain > 0)
    applyGrain(outputGrid, plan.palette, {
      amount: plan.values.layerGrain / 1200,
      seed: plan.shared.seed + layer.seed,
    });
  hooks.onLayer?.(layer.key);
  return {
    key: layer.key,
    name: layer.name,
    ratio: layer.ratio,
    opacity: layer.opacity ?? 1,
    blend: layer.blend || "source-over",
    pixels: Array.from(outputGrid.pixels),
    bounds: outputGrid.bounds(),
    seed: layer.seed,
  };
}

function backgroundResult(plan, layers, config) {
  const composite = combineLayers(layers);
  return {
    kind: "background",
    template: plan.template.id,
    templateVersion: BACKGROUND_VERSION,
    engineVersion: config.engineVersion,
    width: config.width,
    height: config.height,
    palette: plan.palette.hexes,
    paletteName: config.palette,
    seed: config.seed,
    config,
    values: plan.values,
    style: plan.style.id,
    layers,
    composite: Array.from(composite),
    layerConfigs: Object.fromEntries(
      plan.layers.map((layer) => [
        layer.key,
        { key: layer.key, seed: layer.seed, name: layer.name, ratio: layer.ratio },
      ]),
    ),
    notes: [
      "Editable parallax layers",
      plan.values.seamless ? "Seamless tiling" : null,
      config.transparent ? "Transparent background" : null,
    ].filter(Boolean),
  };
}

export function generateBackground(config, hooks = {}) {
  const plan = planBackground(config);
  const layers = [];
  plan.layers.forEach((layer, index) => {
    hooks.onStage?.({ stage: `layer:${layer.key}`, progress: index / plan.layers.length });
    layers.push(renderBackgroundLayer(plan, layer, hooks));
  });
  hooks.onStage?.({ stage: "composite", progress: 0.95 });
  return backgroundResult(plan, layers, config);
}

// Layer-at-a-time async runner used by the worker so cancellation can be
// observed between expensive layers.
export async function generateBackgroundAsync(
  config,
  { onProgress = () => {}, isCancelled = () => false, scheduler = null } = {},
) {
  const plan = planBackground(config);
  const layers = [];
  for (let index = 0; index < plan.layers.length; index++) {
    if (isCancelled()) {
      const error = new Error("Generation cancelled.");
      error.cancelled = true;
      throw error;
    }
    onProgress({ progress: index / plan.layers.length, stage: `layer:${plan.layers[index].key}` });
    layers.push(renderBackgroundLayer(plan, plan.layers[index]));
    if (scheduler) await scheduler();
    else await new Promise((resolve) => setTimeout(resolve, 0));
  }
  if (isCancelled()) {
    const error = new Error("Generation cancelled.");
    error.cancelled = true;
    throw error;
  }
  onProgress({ progress: 0.95, stage: "composite" });
  return backgroundResult(plan, layers, config);
}

// Regenerate exactly one layer with the same configuration and seed.
export function generateBackgroundLayer(config, key, hooks = {}) {
  const plan = planBackground(config);
  const layer = plan.layers.find((entry) => entry.key === key);
  if (!layer) throw new Error(`This scene has no "${key}" layer.`);
  return renderBackgroundLayer(plan, layer, hooks);
}

export { ATMOSPHERE, drawSky };