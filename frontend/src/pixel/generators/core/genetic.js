// Structured genetic variation: crossover and mutation operate on generator
// parameters, never on flattened pixels.
import { coerceValue } from "./parameters.js";

export function createIndividual(config, overrides = {}) {
  return {
    id: config.id || `ind-${Math.random().toString(36).slice(2, 8)}`,
    config: structuredClone(config),
    fitness: 0,
    ...overrides,
  };
}

function numericDescriptor(schema, key) {
  return schema.find((descriptor) => descriptor.key === key && ["range", "number"].includes(descriptor.type));
}

export function crossover(a, b, schema, rng, { rate = 0.5, blend = 0.3 } = {}) {
  const paramsA = a.config?.params || {};
  const paramsB = b.config?.params || {};
  const child = structuredClone(a.config);
  const params = { ...paramsA };
  for (const descriptor of schema) {
    if (!rng.chance(rate)) continue;
    const descriptorA = numericDescriptor(schema, descriptor.key);
    if (descriptorA && rng.chance(blend)) {
      const left = Number(paramsA[descriptor.key]);
      const right = Number(paramsB[descriptor.key]);
      if (Number.isFinite(left) && Number.isFinite(right)) {
        const value = left + (right - left) * rng.float(0.25, 0.75);
        params[descriptor.key] = coerceValue(descriptor, value);
        continue;
      }
    }
    params[descriptor.key] =
      paramsB[descriptor.key] !== undefined
        ? structuredClone(paramsB[descriptor.key])
        : paramsA[descriptor.key];
  }
  child.params = params;
  child.seed = rng.int(1, 4294967295);
  child.id = `ind-${rng.int(100000, 999999)}`;
  return createIndividual(child);
}

export function mutate(individual, schema, rng, { rate = 0.25, strength = 35, locked = [] } = {}) {
  const lockSet = new Set(locked);
  const child = structuredClone(individual.config);
  const params = { ...(child.params || {}) };
  for (const descriptor of schema) {
    if (lockSet.has(descriptor.key) || !rng.chance(rate)) continue;
    if (descriptor.type === "range" || descriptor.type === "number") {
      const range = (descriptor.max ?? 1) - (descriptor.min ?? 0);
      const delta = rng.normal(0, range * (strength / 100) * 0.12);
      params[descriptor.key] = coerceValue(
        descriptor,
        Number(params[descriptor.key] ?? descriptor.default) + delta,
      );
    } else if (descriptor.type === "select" && descriptor.options?.length) {
      params[descriptor.key] = rng.pick(descriptor.options);
    } else if (descriptor.type === "boolean") {
      params[descriptor.key] = rng.chance(0.5);
    }
  }
  child.params = params;
  child.seed = rng.int(1, 4294967295);
  child.id = `ind-${rng.int(100000, 999999)}`;
  return createIndividual(child);
}

export function rankPopulation(population, fitnessFn) {
  return population
    .map((individual) => ({
      ...individual,
      fitness: Math.max(0, Math.min(1, Number(fitnessFn(individual)) || 0)),
    }))
    .sort((a, b) => b.fitness - a.fitness);
}

export function tournamentSelect(population, rng, size = 3) {
  const contenders = Array.from({ length: size }, () => rng.pick(population));
  return contenders.sort((a, b) => b.fitness - a.fitness)[0];
}

export function nextGeneration(
  population,
  schema,
  {
    size = population.length,
    crossoverRate = 0.6,
    mutationRate = 0.28,
    mutationStrength = 30,
    locked = [],
    rng,
  } = {},
) {
  if (!population.length) return [];
  const ranked = [...population].sort((a, b) => b.fitness - a.fitness);
  const elites = Math.max(1, Math.round(size * 0.1));
  const next = ranked.slice(0, elites).map((entry) => ({ ...entry, elite: true }));
  while (next.length < size) {
    const a = tournamentSelect(ranked, rng);
    const b = tournamentSelect(ranked, rng);
    const child =
      rng.chance(crossoverRate)
        ? crossover(a, b, schema, rng)
        : structuredClone(rng.pick(ranked));
    next.push(mutate(child, schema, rng, { rate: mutationRate, strength: mutationStrength, locked }));
  }
  return next.slice(0, size);
}

export function fitnessFromSelection(population, selectedIndices) {
  const selected = new Set(selectedIndices);
  return population.map((individual, index) => ({
    ...individual,
    fitness: selected.has(index) ? 1 : 0.1,
  }));
}

export function evolve(
  population,
  schema,
  {
    generations = 3,
    size = population.length,
    selection = [0, 1],
    crossoverRate = 0.6,
    mutationRate = 0.28,
    mutationStrength = 30,
    locked = [],
    rng,
  } = {},
) {
  let current = fitnessFromSelection(population, selection);
  const history = [current];
  for (let generation = 0; generation < generations; generation++) {
    current = nextGeneration(current, schema, {
      size,
      crossoverRate,
      mutationRate,
      mutationStrength,
      locked,
      rng,
    });
    history.push(current);
  }
  return { population: current, history };
}