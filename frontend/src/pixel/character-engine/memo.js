// Small bounded memo caches for character components whose output is a pure
// function of the layout, palette, style and a stable parameter subset.
// Component rolls can then reuse unchanged head/hair artwork while the changed
// section is redrawn.
const caches = new Map();

export function memoCharacterComponent(namespace, key, build, limit = 64) {
  const id = `${namespace}:${JSON.stringify(key)}`;
  if (caches.has(id)) return caches.get(id);
  const value = build();
  if (caches.size >= limit) {
    const oldest = caches.keys().next().value;
    if (oldest !== undefined) caches.delete(oldest);
  }
  caches.set(id, value);
  return value;
}

export function clearCharacterComponentCache() {
  caches.clear();
}

export function characterComponentCacheSize() {
  return caches.size;
}

export function pickValues(values, keys) {
  return keys.map((key) => [key, values[key]]);
}