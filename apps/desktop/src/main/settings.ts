import type { Settings } from "../shared/types.js";

export const DEFAULT_SETTINGS: Settings = {
  general: {
    language: "en",
    theme: "dark",
    autosaveSeconds: 30,
    defaultExportFormat: "png",
    defaultQuality: 0.92,
  },
  rendering: {
    cacheEnabled: true,
    cacheMaxMb: 2048,
    maxUndoStates: 100,
  },
  wallpaper: {
    defaultTarget: "all",
    minimizeToTray: true,
    startMinimized: false,
    launchAtLogin: false,
    rotation: {
      enabled: false,
      paused: false,
      intervalMinutes: 30,
      mode: "random",
      collection: "favorites",
    },
  },
  ai: {
    provider: "openrouter",
    baseUrl: "https://openrouter.ai/api/v1",
    model: "openrouter/free",
    hasKey: false,
  },
  privacy: {
    telemetry: false,
    crashReports: false,
    cloudFeatures: false,
  },
  storage: {
    root: "",
  },
};

export const PROVIDER_DEFAULT_URLS: Record<Settings["ai"]["provider"], string> = {
  openai: "https://api.openai.com/v1",
  openrouter: "https://openrouter.ai/api/v1",
  gemini: "https://generativelanguage.googleapis.com/v1beta",
  ollama: "http://127.0.0.1:11434",
  custom: "",
};

export const PROVIDER_DEFAULT_MODELS: Record<Settings["ai"]["provider"], string> = {
  openai: "gpt-4o-mini",
  openrouter: "openrouter/free",
  gemini: "gemini-2.0-flash",
  ollama: "llama3.2",
  custom: "",
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function deepMerge<T>(base: T, patch: unknown): T {
  if (!isPlainObject(base) || !isPlainObject(patch)) {
    return (patch === undefined ? base : (patch as T));
  }
  const result: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue;
    const current = result[key];
    if (isPlainObject(current) && isPlainObject(value)) {
      result[key] = deepMerge(current, value);
    } else {
      result[key] = value;
    }
  }
  return result as T;
}

export function normalizeSettings(input: unknown): Settings {
  const merged = deepMerge(DEFAULT_SETTINGS, input ?? {});
  merged.general.autosaveSeconds = Math.min(600, Math.max(10, Math.round(Number(merged.general.autosaveSeconds) || 30)));
  merged.general.defaultQuality = Math.min(1, Math.max(0.3, Number(merged.general.defaultQuality) || 0.92));
  merged.rendering.cacheMaxMb = Math.min(51200, Math.max(128, Math.round(Number(merged.rendering.cacheMaxMb) || 2048)));
  merged.rendering.maxUndoStates = Math.min(500, Math.max(20, Math.round(Number(merged.rendering.maxUndoStates) || 100)));
  merged.rendering.cacheEnabled = Boolean(merged.rendering.cacheEnabled);
  merged.wallpaper.rotation.intervalMinutes = Math.min(1440, Math.max(1, Math.round(Number(merged.wallpaper.rotation.intervalMinutes) || 30)));
  merged.wallpaper.rotation.enabled = Boolean(merged.wallpaper.rotation.enabled);
  merged.wallpaper.rotation.paused = Boolean(merged.wallpaper.rotation.paused);
  merged.wallpaper.minimizeToTray = Boolean(merged.wallpaper.minimizeToTray);
  merged.wallpaper.startMinimized = Boolean(merged.wallpaper.startMinimized);
  merged.wallpaper.launchAtLogin = Boolean(merged.wallpaper.launchAtLogin);
  merged.privacy.telemetry = Boolean(merged.privacy.telemetry);
  merged.privacy.crashReports = Boolean(merged.privacy.crashReports);
  merged.privacy.cloudFeatures = Boolean(merged.privacy.cloudFeatures);
  merged.ai.hasKey = Boolean(merged.ai.hasKey);
  if (!["primary", "all"].includes(merged.wallpaper.defaultTarget)) merged.wallpaper.defaultTarget = "all";
  if (!["dark", "light", "system"].includes(merged.general.theme)) merged.general.theme = "dark";
  if (!["png", "jpeg", "webp"].includes(merged.general.defaultExportFormat)) merged.general.defaultExportFormat = "png";
  if (!["en", "id", "ja", "zh"].includes(merged.general.language)) merged.general.language = "en";
  if (!["openai", "openrouter", "gemini", "ollama", "custom"].includes(merged.ai.provider)) merged.ai.provider = "openrouter";
  const configuredModel = typeof merged.ai.model === "string" ? merged.ai.model.trim() : "";
  if (merged.ai.provider === "openrouter" && ["", "gpt-4o-mini", "openai/gpt-4o-mini"].includes(configuredModel)) {
    // Migrate previous OpenRouter defaults to the free router.
    merged.ai.model = "openrouter/free";
  }
  if (!["sequential", "random"].includes(merged.wallpaper.rotation.mode)) merged.wallpaper.rotation.mode = "random";
  if (!["all", "favorites"].includes(merged.wallpaper.rotation.collection)) merged.wallpaper.rotation.collection = "favorites";
  return merged;
}
