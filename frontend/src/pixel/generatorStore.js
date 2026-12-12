// Durable local storage for generated assets, presets, graph workflows and collections.
import { normalizeSeed } from "./generators/core/seed.js";

const DB_NAME = "wallcraft-pixel-generator";
const DB_VERSION = 1;
const STORES = ["assets", "collections", "presets", "graphs"];
const memory = { assets: new Map(), collections: new Map(), presets: new Map(), graphs: new Map() };
let databasePromise = null;
let lastError = null;

const newId = () => {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  if (globalThis.crypto?.getRandomValues) {
    const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  }
  return `gen-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
};

function openDatabase() {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  if (!databasePromise)
    databasePromise = new Promise((resolve) => {
      let request;
      try {
        request = indexedDB.open(DB_NAME, DB_VERSION);
      } catch (error) {
        lastError = error;
        resolve(null);
        return;
      }
      request.onupgradeneeded = () => {
        for (const store of STORES)
          if (!request.result.objectStoreNames.contains(store))
            request.result.createObjectStore(store, { keyPath: "id" });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        lastError = request.error;
        resolve(null);
      };
      request.onblocked = () => resolve(null);
    });
  return databasePromise;
}

function memoryStore(name) {
  return memory[name];
}

async function put(name, value) {
  const db = await openDatabase();
  if (!db) {
    memoryStore(name).set(value.id, structuredClone(value));
    return value;
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(name, "readwrite");
    tx.objectStore(name).put(value);
    tx.oncomplete = () => resolve(value);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("Saving was interrupted."));
  });
}

async function remove(name, id) {
  const db = await openDatabase();
  if (!db) {
    memoryStore(name).delete(id);
    return;
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(name, "readwrite");
    tx.objectStore(name).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function getAll(name) {
  const db = await openDatabase();
  if (!db) return [...memoryStore(name).values()].map((value) => structuredClone(value));
  return new Promise((resolve, reject) => {
    const request = db.transaction(name).objectStore(name).getAll();
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
  });
}

async function get(name, id) {
  const db = await openDatabase();
  if (!db) {
    const value = memoryStore(name).get(id);
    return value ? structuredClone(value) : null;
  }
  return new Promise((resolve, reject) => {
    const request = db.transaction(name).objectStore(name).get(id);
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error);
  });
}

export function generatorStorageStatus() {
  return {
    persistent: databasePromise !== null && lastError === null,
    error: lastError?.message || null,
  };
}

function normalizeTags(tags) {
  return [...new Set((Array.isArray(tags) ? tags : String(tags || "").split(",")).map((tag) => String(tag).trim().slice(0, 40)).filter(Boolean))].slice(0, 32);
}

export async function saveGeneratedAsset(asset) {
  const now = Date.now();
  const existing = asset.id ? await get("assets", asset.id) : null;
  const record = {
    id: asset.id || newId(),
    name: String(asset.name || "Generated asset").slice(0, 120),
    kind: asset.kind || "object",
    generator: asset.generator || asset.config?.template || "generator",
    generatorVersion: asset.generatorVersion || 1,
    seed: normalizeSeed(asset.seed ?? asset.config?.seed, 1),
    style: asset.style || asset.config?.style || null,
    palette: asset.palette || asset.config?.palette || null,
    config: structuredClone(asset.config || {}),
    tags: normalizeTags(asset.tags),
    description: String(asset.description || "").slice(0, 500),
    favorite: !!asset.favorite,
    collectionIds: Array.isArray(asset.collectionIds) ? asset.collectionIds.filter((id) => typeof id === "string").slice(0, 24) : [],
    thumbnail: typeof asset.thumbnail === "string" && asset.thumbnail.startsWith("data:image/") ? asset.thumbnail.slice(0, 400_000) : null,
    createdAt: existing?.createdAt || asset.createdAt || now,
    updatedAt: now,
    versions: existing?.versions ? [...existing.versions].slice(-20) : [],
    generationHistory: Array.isArray(asset.generationHistory) ? asset.generationHistory.slice(-40) : existing?.generationHistory || [],
  };
  if (existing) {
    record.versions.push({
      savedAt: now,
      config: structuredClone(existing.config),
      label: "Previous version",
    });
  }
  return put("assets", record);
}

export async function listGeneratedAssets(filters = {}) {
  const assets = await getAll("assets");
  const query = String(filters.query || "").trim().toLowerCase();
  return assets
    .filter(
      (asset) =>
        (!filters.kind || asset.kind === filters.kind) &&
        (!filters.favorite || asset.favorite) &&
        (!filters.collectionId || asset.collectionIds?.includes(filters.collectionId)) &&
        (!query ||
          `${asset.name} ${asset.description} ${(asset.tags || []).join(" ")} ${asset.kind} ${asset.generator}`
            .toLowerCase()
            .includes(query)),
    )
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getGeneratedAsset(id) {
  return get("assets", id);
}

export async function updateGeneratedAsset(id, patch) {
  const existing = await get("assets", id);
  if (!existing) throw new Error("This generated asset no longer exists.");
  const record = {
    ...existing,
    ...structuredClone(patch),
    id,
    updatedAt: Date.now(),
    tags: patch.tags !== undefined ? normalizeTags(patch.tags) : existing.tags,
  };
  return put("assets", record);
}

export async function deleteGeneratedAsset(id) {
  return remove("assets", id);
}

export async function duplicateGeneratedAsset(id, name = null) {
  const existing = await get("assets", id);
  if (!existing) throw new Error("This generated asset no longer exists.");
  const copy = {
    ...structuredClone(existing),
    id: newId(),
    name: name || `${existing.name} copy`,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    versions: [],
    collectionIds: [],
  };
  return put("assets", copy);
}

export async function addAssetVersion(id, config, label = "New variation") {
  const existing = await get("assets", id);
  if (!existing) throw new Error("This generated asset no longer exists.");
  const versions = [
    ...(existing.versions || []).slice(-19),
    { savedAt: existing.updatedAt, config: structuredClone(existing.config), label },
  ];
  return put("assets", {
    ...existing,
    config: structuredClone(config),
    versions,
    updatedAt: Date.now(),
  });
}

export async function restoreAssetVersion(id, index) {
  const existing = await get("assets", id);
  if (!existing) throw new Error("This generated asset no longer exists.");
  const version = existing.versions?.[index];
  if (!version) throw new Error("That version is no longer available.");
  await addAssetVersion(id, version.config, "Restore previous version");
  return updateGeneratedAsset(id, { config: version.config });
}

export async function createCollection(name, description = "") {
  const record = {
    id: newId(),
    name: String(name || "New collection").slice(0, 120),
    description: String(description).slice(0, 500),
    assetIds: [],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  return put("collections", record);
}

export async function listCollections() {
  return (await getAll("collections")).sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function updateCollection(id, patch) {
  const existing = await get("collections", id);
  if (!existing) throw new Error("This collection no longer exists.");
  return put("collections", {
    ...existing,
    ...structuredClone(patch),
    id,
    updatedAt: Date.now(),
  });
}

export async function deleteCollection(id) {
  const assets = await getAll("assets");
  for (const asset of assets)
    if (asset.collectionIds?.includes(id))
      await put("assets", {
        ...asset,
        collectionIds: asset.collectionIds.filter((entry) => entry !== id),
      });
  return remove("collections", id);
}

export async function setAssetCollections(assetId, collectionIds) {
  const asset = await get("assets", assetId);
  if (!asset) throw new Error("This generated asset no longer exists.");
  return put("assets", {
    ...asset,
    collectionIds: [...new Set(collectionIds)].filter((id) => typeof id === "string").slice(0, 24),
    updatedAt: Date.now(),
  });
}

export async function savePreset(preset) {
  const record = {
    id: preset.id || newId(),
    name: String(preset.name || "Untitled preset").slice(0, 120),
    kind: preset.kind || "object",
    template: preset.template || "",
    config: structuredClone(preset.config || {}),
    favorite: !!preset.favorite,
    createdAt: preset.createdAt || Date.now(),
    updatedAt: Date.now(),
  };
  return put("presets", record);
}

export async function listPresets(kind = null) {
  return (await getAll("presets"))
    .filter((preset) => !kind || preset.kind === kind)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function deletePreset(id) {
  return remove("presets", id);
}

export async function saveGraph(graph, name = "Untitled graph") {
  const record = {
    id: graph.id || newId(),
    name: String(name).slice(0, 120),
    graph: structuredClone(graph),
    createdAt: graph.createdAt || Date.now(),
    updatedAt: Date.now(),
  };
  return put("graphs", record);
}

export async function listGraphs() {
  return (await getAll("graphs")).sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function deleteGraph(id) {
  return remove("graphs", id);
}

export function exportGeneratorConfig(config, name = "preset") {
  return JSON.stringify(
    {
      app: "Pixel Studio Generator Preset",
      version: 1,
      name,
      exportedAt: new Date().toISOString(),
      config,
    },
    null,
    2,
  );
}

export function importGeneratorConfig(text) {
  const parsed = typeof text === "string" ? JSON.parse(text) : text;
  if (!parsed?.config || typeof parsed.config !== "object")
    throw new Error("This file does not contain a generator preset.");
  return { name: parsed.name || "Imported preset", config: parsed.config };
}

export function exportCollection(collection, assets) {
  return JSON.stringify(
    {
      app: "Pixel Studio Collection",
      version: 1,
      collection,
      assets: assets.map((asset) => ({
        id: asset.id,
        name: asset.name,
        kind: asset.kind,
        config: asset.config,
        tags: asset.tags,
        description: asset.description,
      })),
    },
    null,
    2,
  );
}