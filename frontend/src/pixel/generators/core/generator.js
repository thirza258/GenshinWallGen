// Shared generator interface, cancellation and context helpers.
import { createRandom } from "./seed.js";
import { normalizeConfig } from "./validation.js";

export const GENERATOR_INTERFACE_VERSION = 1;
export const GENERATORS = new Map();

export class GenerationCancelled extends Error {
  constructor() {
    super("Generation cancelled.");
    this.name = "GenerationCancelled";
    this.cancelled = true;
  }
}

export function throwIfCancelled(signal) {
  if (!signal) return;
  if (signal.aborted || signal.cancelled) throw new GenerationCancelled();
}

export function defineGenerator(definition) {
  const id = definition?.id;
  if (typeof id !== "string" || !id.trim())
    throw new Error("A generator definition needs a stable id.");
  const generator = {
    version: GENERATOR_INTERFACE_VERSION,
    ...definition,
    id,
    validate:
      definition.validate ||
      ((params = {}) => {
        try {
          return { valid: true, config: normalizeConfig(definition.kind, definition.template || id, params) };
        } catch (error) {
          return { valid: false, error: error.message };
        }
      }),
  };
  GENERATORS.set(id, generator);
  return generator;
}

export function getGenerator(id) {
  return GENERATORS.get(id) || null;
}

export function createGenerationContext({
  seed = 1,
  width = 128,
  height = 128,
  palette = [],
  style = null,
  signal = null,
  onProgress = () => {},
  version = GENERATOR_INTERFACE_VERSION,
  limits = {},
} = {}) {
  return {
    seed,
    rng: createRandom(seed, "context"),
    width,
    height,
    palette,
    style,
    signal,
    version,
    limits: {
      maxPixels: 8_388_608,
      maxBatch: 100,
      ...limits,
    },
    progress: (value, stage = "") => {
      throwIfCancelled(signal);
      onProgress({ progress: Math.max(0, Math.min(1, value)), stage });
    },
    cancelled: () => {
      throwIfCancelled(signal);
      return false;
    },
  };
}

export function withCancellation(promise, signal) {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(new GenerationCancelled());
  return new Promise((resolve, reject) => {
    const abort = () => reject(new GenerationCancelled());
    signal.addEventListener("abort", abort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", abort);
        resolve(value);
      },
      (error) => {
        signal.removeEventListener("abort", abort);
        reject(error);
      },
    );
  });
}

export function validateGeneratorDefinition(definition) {
  if (!definition?.id) throw new Error("Generator id is required.");
  if (typeof definition.generate !== "function")
    throw new Error("Generator generate() is required.");
  const params = definition.defaultParameters?.() || {};
  const validation = definition.validate(params);
  if (!validation.valid) throw new Error(validation.error || "Default parameters are invalid.");
  return true;
}