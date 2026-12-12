// Parameter schemas, locks, variation ranges and deterministic randomization.
import { adjustHsl, rotateHue } from "./color.js";

export const TIERS = ["basic", "advanced", "expert"];

export function schemaDefaults(schema) {
  return Object.fromEntries(
    schema.map((descriptor) => [
      descriptor.key,
      descriptor.type === "color"
        ? descriptor.default || "#888888"
        : descriptor.type === "boolean"
          ? !!descriptor.default
          : descriptor.default,
    ]),
  );
}

export function coerceValue(descriptor, value) {
  if (value === undefined || value === null) return descriptor.default;
  switch (descriptor.type) {
    case "range":
    case "number": {
      const number = Number(value);
      if (!Number.isFinite(number)) return descriptor.default;
      const min = descriptor.min ?? -Infinity;
      const max = descriptor.max ?? Infinity;
      return Math.max(min, Math.min(max, number));
    }
    case "boolean":
      return typeof value === "boolean" ? value : !!value;
    case "select":
      return descriptor.options?.includes(value) ? value : descriptor.default;
    case "color":
      return /^#[0-9a-f]{6}$/i.test(String(value))
        ? String(value).toLowerCase()
        : descriptor.default;
    default:
      return value;
  }
}

export function normalizeValues(schema, values) {
  const source = values && typeof values === "object" ? values : {};
  const result = {};
  for (const descriptor of schema) {
    result[descriptor.key] = coerceValue(
      descriptor,
      source[descriptor.key] !== undefined
        ? source[descriptor.key]
        : descriptor.default,
    );
  }
  return result;
}

export function validateValues(schema, values) {
  const errors = [];
  const normalized = {};
  for (const descriptor of schema) {
    const value = values?.[descriptor.key];
    if (value === undefined) {
      normalized[descriptor.key] = descriptor.default;
      continue;
    }
    if (descriptor.type === "range" || descriptor.type === "number") {
      if (!Number.isFinite(Number(value)))
        errors.push(`${descriptor.label} must be a number.`);
      else if (
        Number(value) < (descriptor.min ?? -Infinity) ||
        Number(value) > (descriptor.max ?? Infinity)
      )
        errors.push(`${descriptor.label} is outside its allowed range.`);
    }
    if (descriptor.type === "select" && !descriptor.options?.includes(value))
      errors.push(`${descriptor.label} has an unknown option.`);
    normalized[descriptor.key] = coerceValue(descriptor, value);
  }
  return { values: normalized, errors };
}

function randomColor(descriptor, rng, current) {
  if (descriptor.options?.length) return rng.pick(descriptor.options);
  const base = descriptor.default || current || "#888888";
  return adjustHsl(rotateHue(base, rng.float(-45, 45)), {
    saturation: rng.float(0.7, 1.15),
    lightness: rng.float(0.75, 1.2),
  });
}

export function randomizeValues(
  schema,
  current,
  {
    locked = [],
    variations = {},
    strength = 100,
    rng,
    only = null,
  } = {},
) {
  const result = { ...current };
  const lockSet = new Set(locked);
  const amount = Math.max(0, Math.min(100, strength)) / 100;
  for (const descriptor of schema) {
    if (lockSet.has(descriptor.key)) continue;
    if (only && descriptor.key !== only) continue;
    const before = current?.[descriptor.key];
    let next;
    if (descriptor.type === "range" || descriptor.type === "number") {
      const range = variations[descriptor.key];
      const low = range ? Number(range.min) : descriptor.min ?? 0;
      const high = range ? Number(range.max) : descriptor.max ?? 1;
      const within = rng.float(low, high);
      const base = Number.isFinite(Number(before))
        ? Number(before)
        : descriptor.default;
      const step = descriptor.step || 1;
      const blended = base + (within - base) * amount;
      next = Math.round(blended / step) * step;
    } else if (descriptor.type === "select") {
      if (amount === 0) next = before;
      else next = rng.pick(descriptor.options || [descriptor.default]);
    } else if (descriptor.type === "boolean") {
      next = amount === 0 ? before : rng.chance(amount);
    } else if (descriptor.type === "color") {
      next = amount === 0 ? before : randomColor(descriptor, rng, before);
    } else next = before;
    result[descriptor.key] = coerceValue(descriptor, next);
  }
  return result;
}

export function randomizeOne(schema, current, key, rng, options = {}) {
  const descriptor = schema.find((entry) => entry.key === key);
  if (!descriptor) return current;
  return randomizeValues(schema, current, {
    ...options,
    rng,
    only: key,
    locked: [],
  });
}

export function groupedSchema(schema, tier = "expert") {
  const allowed = TIERS.slice(0, TIERS.indexOf(tier) + 1);
  const groups = [];
  for (const descriptor of schema) {
    if (!allowed.includes(descriptor.tier || "basic")) continue;
    const group = descriptor.group || "Settings";
    let bucket = groups.find((entry) => entry.name === group);
    if (!bucket) {
      bucket = { name: group, parameters: [] };
      groups.push(bucket);
    }
    bucket.parameters.push(descriptor);
  }
  return groups;
}

export function describeValue(descriptor, value) {
  if (descriptor.type === "range" || descriptor.type === "number") {
    const decimals = descriptor.step && descriptor.step < 1 ? 2 : 0;
    return `${Number(value).toFixed(decimals)}${descriptor.unit || ""}`;
  }
  if (descriptor.type === "boolean") return value ? "On" : "Off";
  return value;
}

export function variationDefaults(schema) {
  return Object.fromEntries(
    schema.map((descriptor) => [
      descriptor.key,
      {
        min: descriptor.min ?? 0,
        max: descriptor.max ?? 100,
      },
    ]),
  );
}

export function mergeSchemaDefaults(schema, config) {
  return {
    ...schemaDefaults(schema),
    ...normalizeValues(schema, config?.params || config),
  };
}