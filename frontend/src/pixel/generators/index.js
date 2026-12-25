// Unified generator catalog, schema lookup, dispatch, batching and variation.
import { createRandom, normalizeSeed } from "./core/seed.js";
import { randomizeOne, randomizeValues } from "./core/parameters.js";
import { rollCharacterDesign, rollCharacterValues } from "../character-engine/variation.js";
import {
  maxBatchFor,
  normalizeConfig,
  validateGeneratorConfig,
} from "./core/validation.js";
import { defineGenerator } from "./core/generator.js";
import {
  BACKGROUND_TEMPLATES,
  backgroundDefaults,
  backgroundSchemaFor,
  generateBackground,
  generateBackgroundAsync,
  generateBackgroundLayer,
} from "./background/index.js";
import {
  OBJECT_TEMPLATES,
  generateObject,
  objectDefaults,
  objectSchemaFor,
} from "./objects/index.js";
import {
  CHARACTER_TEMPLATES,
  characterDefaults,
  characterSchemaFor,
  generateCharacter,
} from "./characters/index.js";
import { proportionPresetValues } from "./characters/proportions.js";
import {
  CREATURE_TEMPLATES,
  creatureDefaults,
  creatureSchemaFor,
  generateCreature,
} from "./characters/creature.js";
import {
  TILEMAP_TEMPLATES,
  generateTilemap,
  tilemapDefaults,
  tilemapSchemaFor,
} from "./tilemap/index.js";
import { EFFECT_SCHEMA, generateEffect, effectDefaults } from "./effects.js";
import { UI_SCHEMA, generateUiAsset, uiDefaults } from "./ui.js";
import { generateAssetPackResults, buildAssetPack } from "./assetPack.js";

export const GENERATOR_CATALOG = [
  {
    kind: "background",
    label: "Backgrounds",
    description: "Landscapes, environments, interiors, dungeons, cities and textures.",
    templates: BACKGROUND_TEMPLATES.map((template) => ({
      id: template.id,
      name: template.name,
      description: template.description,
    })),
  },
  {
    kind: "object",
    label: "Objects",
    description: "Modular props, buildings, furniture, weapons, food and technology.",
    templates: OBJECT_TEMPLATES.map((template) => ({
      id: template.id,
      name: template.name,
      description: template.description,
      category: template.category,
    })),
  },
  {
    kind: "character",
    label: "Characters",
    description: "Parametric humanoids with faces, hair, wardrobe, rigs and animation.",
    templates: CHARACTER_TEMPLATES.map((template) => ({
      id: template.id,
      name: template.name,
      description: template.description,
    })),
  },
  {
    kind: "creature",
    label: "Creatures",
    description: "Parametric quadrupeds, flyers, serpents and insects.",
    templates: CREATURE_TEMPLATES.map((template) => ({
      id: template.id,
      name: template.name,
      description: template.description,
    })),
  },
  {
    kind: "tilemap",
    label: "Tilemaps",
    description: "Autotile tilesets and procedural maps with connectivity validation.",
    templates: TILEMAP_TEMPLATES.map((template) => ({
      id: template.id,
      name: template.name,
      description: template.description,
    })),
  },
  {
    kind: "effect",
    label: "VFX",
    description: "Frame-based fire, water, smoke, magic and impact effects.",
    templates: EFFECT_SCHEMA[0].options.map((id) => ({
      id,
      name: id[0].toUpperCase() + id.slice(1),
      description: `${id} effect frames`,
    })),
  },
  {
    kind: "ui",
    label: "UI assets",
    description: "Buttons, panels, slots, bars, dialogs and icons.",
    templates: ["button", "panel", "frame", "slot", "bar", "dialog", "menu", "border", "icon"].map((id) => ({
      id,
      name: id[0].toUpperCase() + id.slice(1),
      description: `${id} pixel UI element`,
    })),
  },
];

export function generatorKindLabel(kind) {
  return GENERATOR_CATALOG.find((entry) => entry.kind === kind)?.label || kind;
}

export function templateIsCreature(kind, template) {
  return kind === "creature" || (kind === "character" && String(template).startsWith("creature-"));
}

export function isHumanTemplate(kind, template) {
  return kind === "character" && !templateIsCreature(kind, template);
}

// People are rolled as coherent designs; everything else is rolled per value.
function rollParams(config, schema, options) {
  const roll = isHumanTemplate(config.kind, config.template) ? rollCharacterDesign : randomizeValues;
  return roll(schema, config.params, options);
}

export function schemaFor(kind, template) {
  if (kind === "background") return backgroundSchemaFor(template);
  if (kind === "object") return objectSchemaFor(template);
  if (kind === "character") {
    if (templateIsCreature(kind, template)) return creatureSchemaFor(template);
    return characterSchemaFor(template);
  }
  if (kind === "creature") return creatureSchemaFor(template);
  if (kind === "tilemap") return tilemapSchemaFor(template);
  if (kind === "effect") return EFFECT_SCHEMA;
  if (kind === "ui") return UI_SCHEMA;
  throw new Error(`Unknown generator kind: ${kind}`);
}

export function defaultsFor(kind, template) {
  if (kind === "background") return backgroundDefaults(template);
  if (kind === "object") return objectDefaults(template);
  if (kind === "character") {
    if (templateIsCreature(kind, template)) return creatureDefaults(template);
    return characterDefaults(template);
  }
  if (kind === "creature") return creatureDefaults(template);
  if (kind === "tilemap") return tilemapDefaults(template);
  if (kind === "effect") return effectDefaults(template);
  if (kind === "ui") return uiDefaults(template);
  throw new Error(`Unknown generator kind: ${kind}`);
}

export function defaultConfig(kind, template, options = {}) {
  const defaults = defaultsFor(kind, template);
  const isBackground = kind === "background";
  const isEffect = kind === "effect";
  const isHuman = isHumanTemplate(kind, template);
  // A proportion preset is a whole set of measurements. Naming one without
  // spelling them out must not leave the template's own proportions in place.
  const preset =
    isHuman && options.params?.proportionPreset
      ? proportionPresetValues(options.params.proportionPreset)
      : null;
  const width =
    options.width ??
    (isBackground ? 256 : isEffect ? 32 : kind === "ui" ? 64 : kind === "tilemap" ? 64 : isHuman ? 128 : 64);
  const height =
    options.height ??
    (isBackground ? Math.round((width * 9) / 16) : isEffect ? 32 : kind === "ui" ? 24 : isHuman ? 128 : 64);
  const configKind = kind === "creature" ? "character" : kind;
  return normalizeConfig(configKind, template, {
    seed: options.seed ?? 1,
    width,
    height,
    palette: options.palette || "Storybook",
    colorMode: options.colorMode || "indexed",
    style: options.style || "16-bit-rpg",
    transparent: !!options.transparent,
    background: options.background || "#000000",
    export: options.export || {},
    constraints: options.constraints || [],
    params: { ...defaults, ...(preset || {}), ...(options.params || {}) },
    locked: options.locked || [],
    variations: options.variations || {},
    variationStrength: options.variationStrength ?? 100,
    batch: options.batch ?? 1,
  });
}

// Settings from the preset store, a file, the library or the history, for the
// studio of one kind. Older ones lack the controls added since. The generators
// fill such gaps with defaults, so the interface has to show the same.
export function completeConfig(raw, kind) {
  const config = validateGeneratorConfig(raw);
  if (config.kind !== kind) throw new Error(`These settings are for the ${config.kind} generator. Open them in its studio.`);
  return { ...config, params: { ...defaultsFor(kind, config.template), ...config.params } };
}

export function generate(config, hooks = {}) {
  const kind = config.kind === "creature" ? "character" : config.kind;
  if (kind === "background") return generateBackground(config, hooks);
  if (kind === "object") return generateObject(config, hooks);
  if (kind === "character") {
    if (templateIsCreature(kind, config.template))
      return generateCreature(config, hooks);
    return generateCharacter(config, hooks);
  }
  if (kind === "tilemap") return generateTilemap(config, hooks);
  if (kind === "effect") return generateEffect(config, hooks);
  if (kind === "ui") return generateUiAsset(config, hooks);
  throw new Error(`No generator handles kind "${config.kind}".`);
}

export async function generateAsync(
  rawConfig,
  { onProgress = () => {}, isCancelled = () => false, scheduler = null } = {},
) {
  const config = validateGeneratorConfig(rawConfig);
  const kind = config.kind === "creature" ? "character" : config.kind;
  if (isCancelled()) {
    const error = new Error("Generation cancelled.");
    error.cancelled = true;
    throw error;
  }
  onProgress({ progress: 0.02, stage: "preparing" });
  let result;
  if (kind === "background") {
    result = await generateBackgroundAsync(config, {
      onProgress,
      isCancelled,
      scheduler,
    });
  } else {
    await (scheduler ? scheduler() : new Promise((resolve) => setTimeout(resolve, 0)));
    onProgress({ progress: 0.25, stage: "generating" });
    result = generate(config, {
      onStage: ({ stage, progress }) =>
        onProgress({ progress: 0.25 + progress * 0.65, stage }),
      isCancelled,
    });
    await (scheduler ? scheduler() : new Promise((resolve) => setTimeout(resolve, 0)));
  }
  if (isCancelled()) {
    const error = new Error("Generation cancelled.");
    error.cancelled = true;
    throw error;
  }
  onProgress({ progress: 0.98, stage: "finalizing" });
  return result;
}

export function randomizeConfig(config, options = {}) {
  const schema = schemaFor(config.kind, config.template);
  const rng = createRandom(
    options.seed ?? config.seed,
    `randomize:${config.kind}:${config.template}`,
  );
  const params = rollParams(config, schema, {
    locked: options.locked ?? config.locked,
    variations: options.variations ?? config.variations,
    strength: options.strength ?? config.variationStrength,
    rng,
  });
  return validateGeneratorConfig({
    ...config,
    seed: options.newSeed === false ? config.seed : rng.int(1, 4294967295),
    params,
  });
}

export function randomizeParameter(config, key, options = {}) {
  const schema = schemaFor(config.kind, config.template);
  const rng = createRandom(
    options.seed ?? config.seed,
    `parameter:${config.kind}:${config.template}:${key}`,
  );
  const rollOptions = {
    variations: config.variations,
    strength: options.strength ?? 100,
  };
  let params = config.params;
  // A single roll that lands on the current value looks like a dead button.
  for (let attempt = 0; attempt < 8 && params[key] === config.params[key]; attempt++) {
    const stream = attempt ? rng.fork(`attempt:${attempt}`) : rng;
    params = isHumanTemplate(config.kind, config.template)
      ? rollCharacterValues(schema, config.params, { ...rollOptions, keys: [key], rng: stream })
      : randomizeOne(schema, config.params, key, stream, rollOptions);
  }
  return validateGeneratorConfig({ ...config, params });
}

export function randomizeComponentSeed(config, key, seed = null) {
  const next = normalizeSeed(
    seed ?? (config.seed + (config.componentSeeds?.[key] || 0) + 104729),
    1,
  );
  return validateGeneratorConfig({
    ...config,
    componentSeeds: { ...(config.componentSeeds || {}), [key]: next },
  });
}

export function regenerateLayer(config, key) {
  if (config.kind !== "background")
    throw new Error("Only background layers can be regenerated independently.");
  return generateBackgroundLayer(config, key);
}

export function batchLimit(kind, width, height) {
  return maxBatchFor(kind === "creature" ? "character" : kind, width, height);
}

export async function generateBatch(
  baseConfig,
  { count = 4, onProgress = () => {}, isCancelled = () => false, scheduler = null } = {},
) {
  const config = validateGeneratorConfig(baseConfig);
  const limit = batchLimit(config.kind, config.width, config.height);
  const total = Math.max(1, Math.min(limit, Math.round(count)));
  const variants = [];
  for (let index = 0; index < total; index++) {
    if (isCancelled()) {
      const error = new Error("Batch generation cancelled.");
      error.cancelled = true;
      throw error;
    }
    const rng = createRandom(config.seed, `batch-variant:${index}`);
    const schema = schemaFor(config.kind, config.template);
    const params =
      config.variationStrength > 0
        ? rollParams(config, schema, {
            locked: config.locked,
            variations: config.variations,
            strength: config.variationStrength,
            rng,
          })
        : config.params;
    const seed = normalizeSeed(rng.int(1, 4294967295), 1);
    const variantConfig = validateGeneratorConfig({
      ...config,
      seed,
      params,
      batch: 1,
      componentSeeds: {},
    });
    onProgress({
      progress: index / total,
      stage: `variant:${index + 1}`,
      variant: index,
    });
    const result = await generateAsync(variantConfig, {
      onProgress: ({ progress }) =>
        onProgress({
          progress: (index + progress) / total,
          stage: `variant:${index + 1}`,
          variant: index,
        }),
      isCancelled,
      scheduler,
    });
    variants.push({
      index,
      seed,
      config: variantConfig,
      result,
    });
  }
  onProgress({ progress: 1, stage: "complete" });
  return variants;
}

export function configFromAssetPack(themeConfig) {
  const pack = buildAssetPack(themeConfig);
  return pack;
}

export async function generatePack(packConfig, options = {}) {
  const pack = buildAssetPack(packConfig);
  return generateAssetPackResults(pack, options);
}

// Register the built-in generators behind the shared GeneratorDefinition
// interface. UI calls can use the richer helpers above directly.
export const BUILT_IN_GENERATORS = [
  defineGenerator({
    id: "background-generator",
    kind: "background",
    template: "landscape",
    generate: (params, context) =>
      generateAsync(normalizeConfig("background", params.template || "landscape", params), {
        onProgress: context?.progress || (() => {}),
        isCancelled: context?.cancelled || (() => false),
      }),
  }),
  defineGenerator({
    id: "object-generator",
    kind: "object",
    template: "oak-tree",
    generate: (params, context) =>
      generateAsync(normalizeConfig("object", params.template || "oak-tree", params), {
        onProgress: context?.progress || (() => {}),
        isCancelled: context?.cancelled || (() => false),
      }),
  }),
  defineGenerator({
    id: "character-generator",
    kind: "character",
    template: "custom-character",
    generate: (params, context) =>
      generateAsync(normalizeConfig("character", params.template || "custom-character", params), {
        onProgress: context?.progress || (() => {}),
        isCancelled: context?.cancelled || (() => false),
      }),
  }),
  defineGenerator({
    id: "tilemap-generator",
    kind: "tilemap",
    template: "dungeon-map",
    generate: (params) =>
      generateTilemap(normalizeConfig("tilemap", params.template || "dungeon-map", params)),
  }),
  defineGenerator({
    id: "effect-generator",
    kind: "effect",
    template: "fire",
    generate: (params) =>
      generateEffect(normalizeConfig("effect", params.template || "fire", params)),
  }),
  defineGenerator({
    id: "ui-generator",
    kind: "ui",
    template: "button",
    generate: (params) =>
      generateUiAsset(normalizeConfig("ui", params.template || "button", params)),
  }),
];

export { validateGeneratorConfig, normalizeConfig };