// Generator configuration validation and resource budgets.
import { normalizeSeed } from "./seed.js";

export const ENGINE_VERSION = 1;
export const MAX_GENERATED_PIXELS = 8_388_608;
export const MAX_BATCH = 100;
export const MAX_BATCH_BYTES = 96 * 1024 * 1024;
export const MAX_CONFIG_BYTES = 256 * 1024;
export const KINDS = [
  "background",
  "object",
  "character",
  "pack",
  "reference",
  "tilemap",
  "tileset",
  "map",
  "effect",
  "ui",
];
export const COLOR_MODES = ["rgb", "grayscale", "indexed"];
export const EXPORT_FORMATS = ["png", "webp", "jpg", "avif"];
const DANGEROUS = new Set(["__proto__", "constructor", "prototype"]);
const LAYER_ESTIMATE = {
  background: 7,
  object: 8,
  character: 32,
  pack: 16,
  reference: 4,
  tilemap: 8,
  tileset: 8,
  map: 8,
  effect: 16,
  ui: 8,
};

export class GeneratorValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = "GeneratorValidationError";
  }
}

function fail(message) {
  throw new GeneratorValidationError(message);
}

export function sanitizeJson(value, depth = 0) {
  if (depth > 8) fail("Generator configuration is nested too deeply.");
  if (value === null || typeof value === "boolean") return value;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) fail("Generator configuration contains an invalid number.");
    return value;
  }
  if (typeof value === "string") {
    if (value.length > 5000) fail("A generator text value is too long.");
    return value;
  }
  if (Array.isArray(value)) {
    if (value.length > 4096) fail("A generator list is too long.");
    return value.map((entry) => sanitizeJson(entry, depth + 1));
  }
  if (typeof value === "object") {
    const result = {};
    const keys = Object.keys(value);
    if (keys.length > 512) fail("Generator configuration has too many fields.");
    for (const key of keys) {
      if (DANGEROUS.has(key) || key.length > 200)
        fail("Generator configuration contains an unsafe field.");
      result[key] = sanitizeJson(value[key], depth + 1);
    }
    return result;
  }
  fail("Generator configuration contains an unsupported value.");
}

const hex = (value, fallback = "#000000") =>
  /^#[0-9a-f]{6}$/i.test(String(value)) ? String(value).toLowerCase() : fallback;

export function estimateVariantBytes(kind, width, height) {
  return width * height * (LAYER_ESTIMATE[kind] || 8) * 2;
}

export function maxBatchFor(kind, width, height) {
  const perVariant = estimateVariantBytes(kind, width, height);
  return Math.max(1, Math.min(MAX_BATCH, Math.floor(MAX_BATCH_BYTES / Math.max(1, perVariant))));
}

export function assertBudget(kind, width, height, batch = 1) {
  if (width < 8 || height < 8 || width > 512 || height > 512)
    fail("Generation size must be between 8 × 8 and 512 × 512 pixels.");
  const pixels = width * height * (LAYER_ESTIMATE[kind] || 8);
  if (pixels > MAX_GENERATED_PIXELS)
    fail("This generation exceeds the pixel budget. Choose a smaller size.");
  const count = Math.max(1, Math.min(MAX_BATCH, Math.floor(batch)));
  if (estimateVariantBytes(kind, width, height) * count > MAX_BATCH_BYTES)
    fail("This batch exceeds the memory budget. Reduce the batch size or canvas.");
}

export function normalizeConfig(kind, template, raw = {}) {
  if (!KINDS.includes(kind)) fail("Unknown generator kind.");
  if (typeof template !== "string" || !template.trim())
    fail("Choose a generator template.");
  const source = raw && typeof raw === "object" ? raw : {};
  const width = Math.round(Number(source.width ?? raw.width ?? 128));
  const height = Math.round(Number(source.height ?? raw.height ?? 128));
  assertBudget(kind, width, height, source.batch ?? 1);
  const seed = normalizeSeed(source.seed, 1);
  const params = sanitizeJson(source.params || {});
  const locked = Array.isArray(source.locked)
    ? [...new Set(source.locked.filter((entry) => typeof entry === "string" && entry.length <= 120))].slice(0, 200)
    : [];
  const variations = {};
  if (source.variations && typeof source.variations === "object") {
    for (const [key, value] of Object.entries(source.variations)) {
      if (!value || typeof value !== "object") continue;
      const min = Number(value.min);
      const max = Number(value.max);
      if (Number.isFinite(min) && Number.isFinite(max))
        variations[key] = { min: Math.min(min, max), max: Math.max(min, max) };
    }
  }
  const config = {
    kind,
    template: template.slice(0, 120),
    engineVersion: ENGINE_VERSION,
    version: ENGINE_VERSION,
    seed,
    width,
    height,
    palette: typeof source.palette === "string" ? source.palette.slice(0, 60) : "Storybook",
    colorMode: COLOR_MODES.includes(source.colorMode) ? source.colorMode : "indexed",
    style: typeof source.style === "string" ? source.style.slice(0, 60) : "16-bit-rpg",
    transparent: !!source.transparent,
    background: hex(source.background, "#000000"),
    density: Math.max(0, Math.min(100, Number(source.density ?? 55))),
    detail: Math.max(0, Math.min(100, Number(source.detail ?? 60))),
    variationStrength: Math.max(
      0,
      Math.min(100, Number(source.variationStrength ?? 100)),
    ),
    batch: Math.max(1, Math.min(MAX_BATCH, Math.round(Number(source.batch ?? 1)))),
    params,
    locked,
    variations,
    componentSeeds:
      source.componentSeeds && typeof source.componentSeeds === "object"
        ? sanitizeJson(source.componentSeeds)
        : {},
    constraints: Array.isArray(source.constraints)
      ? sanitizeJson(source.constraints).slice(0, 32)
      : [],
    export: source.export && typeof source.export === "object" ? sanitizeJson(source.export) : {},
    customPalette: Array.isArray(source.customPalette)
      ? source.customPalette
          .filter((color) => /^#[0-9a-f]{6}$/i.test(String(color)))
          .slice(0, 256)
          .map((color) => color.toLowerCase())
      : undefined,
    referencePalette: Array.isArray(source.referencePalette)
      ? source.referencePalette
          .filter((color) => /^#[0-9a-f]{6}$/i.test(String(color)))
          .slice(0, 256)
          .map((color) => color.toLowerCase())
      : undefined,
  };
  for (const key of Object.keys(config))
    if (config[key] === undefined) delete config[key];
  const encoded = JSON.stringify(config);
  if (encoded.length > MAX_CONFIG_BYTES)
    fail("This generator configuration is too large to save.");
  assertBudget(config.kind, config.width, config.height, config.batch);
  return config;
}

export function validateGeneratorConfig(config) {
  return normalizeConfig(config?.kind, config?.template, config);
}

export function configCacheKey(config) {
  return JSON.stringify({
    kind: config.kind,
    template: config.template,
    engineVersion: config.engineVersion,
    seed: config.seed,
    width: config.width,
    height: config.height,
    palette: config.palette,
    colorMode: config.colorMode,
    style: config.style,
    transparent: config.transparent,
    background: config.background,
    density: config.density,
    detail: config.detail,
    params: config.params,
    locked: config.locked,
    componentSeeds: config.componentSeeds,
    customPalette: config.customPalette,
    referencePalette: config.referencePalette,
  });
}