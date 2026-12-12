// Deterministic seeded random streams shared by every generator.
// Subsystems fork named streams so changing foliage never reshuffles the sky.
export const UINT32 = 0xffffffff;

export function hashString(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function normalizeSeed(seed, fallback = 1) {
  if (typeof seed === "number" && Number.isFinite(seed))
    return Math.floor(Math.abs(seed)) % 4294967296;
  if (typeof seed === "string" && seed.trim())
    return hashString(seed.trim());
  return normalizeSeed(fallback, 1);
}

function mulberry32(state) {
  let value = state >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Random {
  constructor(seed = 1, label = "") {
    this.seed = normalizeSeed(seed);
    this.label = String(label || "");
    this.stream = hashString(`${this.seed}:${this.label}`);
    this.next = mulberry32(this.stream);
  }

  fork(label) {
    return new Random(this.stream, `${this.label}/${label}`);
  }

  float(min = 0, max = 1) {
    return min + this.next() * (max - min);
  }

  int(min, max) {
    const low = Math.ceil(Math.min(min, max));
    const high = Math.floor(Math.max(min, max));
    return low + Math.floor(this.next() * (high - low + 1));
  }

  chance(probability) {
    return this.next() < probability;
  }

  pick(values) {
    return values[Math.floor(this.next() * values.length)];
  }

  weighted(entries) {
    const total = entries.reduce((sum, entry) => sum + entry.weight, 0);
    let cursor = this.next() * total;
    for (const entry of entries) {
      cursor -= entry.weight;
      if (cursor <= 0) return entry.value;
    }
    return entries.at(-1)?.value;
  }

  shuffle(values) {
    const result = [...values];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }

  normal(mean = 0, deviation = 1) {
    const u = Math.max(this.next(), 1e-9);
    const v = this.next();
    return mean + Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v) * deviation;
  }
}

export function createRandom(seed, label = "root") {
  return new Random(seed, label);
}

export function seedLabel(seed, label) {
  return hashString(`${normalizeSeed(seed)}:${label}`);
}