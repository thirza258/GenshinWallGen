export const APP_NAME = "GenshinWallGen";
export const APP_VERSION = "0.1.0";
export const SCHEMA_VERSION = 1;
export const RENDERER_VERSION = "gwg-canvas-1";

export const BLEND_MODES = [
  "source-over",
  "multiply",
  "screen",
  "overlay",
  "darken",
  "lighten",
  "color-dodge",
  "color-burn",
  "hard-light",
  "soft-light",
  "difference",
  "exclusion",
  "hue",
  "saturation",
  "color",
  "luminosity",
] as const;

export const ELEMENTS = [
  "Pyro",
  "Hydro",
  "Cryo",
  "Electro",
  "Dendro",
  "Anemo",
  "Geo",
] as const;

export const WEAPONS = ["Sword", "Claymore", "Polearm", "Bow", "Catalyst"] as const;

export const ELEMENT_COLORS: Record<(typeof ELEMENTS)[number], string> = {
  Pyro: "#ff7a4d",
  Hydro: "#4cc9f0",
  Cryo: "#9be7ff",
  Electro: "#b388ff",
  Dendro: "#8bd450",
  Anemo: "#74e0c4",
  Geo: "#f2c14e",
};

export const ELEMENT_GLYPHS: Record<(typeof ELEMENTS)[number], string> = {
  Pyro: "◆",
  Hydro: "●",
  Cryo: "❄",
  Electro: "ϟ",
  Dendro: "✿",
  Anemo: "≈",
  Geo: "◈",
};

export interface ResolutionPreset {
  id: string;
  label: string;
  width: number;
  height: number;
  category: "desktop" | "ultrawide" | "mobile" | "multi" | "8k";
}

export const RESOLUTION_PRESETS: ResolutionPreset[] = [
  { id: "fhd", label: "1920 × 1080", width: 1920, height: 1080, category: "desktop" },
  { id: "qhd", label: "2560 × 1440", width: 2560, height: 1440, category: "desktop" },
  { id: "uhd", label: "3840 × 2160", width: 3840, height: 2160, category: "desktop" },
  { id: "dual-fhd", label: "3840 × 1080", width: 3840, height: 1080, category: "multi" },
  { id: "dual-wqhd", label: "5120 × 1440", width: 5120, height: 1440, category: "multi" },
  { id: "uw-fhd", label: "2560 × 1080", width: 2560, height: 1080, category: "ultrawide" },
  { id: "uw-qhd", label: "3440 × 1440", width: 3440, height: 1440, category: "ultrawide" },
  { id: "suw", label: "5120 × 1440", width: 5120, height: 1440, category: "ultrawide" },
  { id: "mobile", label: "1080 × 1920", width: 1080, height: 1920, category: "mobile" },
  { id: "8k", label: "7680 × 4320", width: 7680, height: 4320, category: "8k" },
];

export const FONT_FAMILIES = [
  { id: "Inter", label: "Inter", stack: '"Inter", "Noto Sans SC", system-ui, sans-serif' },
  { id: "Cinzel", label: "Cinzel", stack: '"Cinzel", Georgia, serif' },
  { id: "Noto Sans SC", label: "Noto Sans SC", stack: '"Noto Sans SC", "Inter", sans-serif' },
] as const;

export const DEFAULT_FONT_STACK =
  '"Inter", "Noto Sans SC", system-ui, -apple-system, BlinkMacSystemFont, sans-serif';

export const DISPLAY_FONT_STACK = '"Cinzel", "Noto Sans SC", Georgia, serif';

export const EXPORT_FORMATS = ["png", "jpeg", "webp"] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

export const TEMPLATE_CATEGORIES = [
  "Minimal",
  "Character Focus",
  "Dark",
  "Light",
  "Cinematic",
  "Anime",
  "UI",
  "AMOLED",
  "Dual Monitor",
  "Ultrawide",
  "Mobile",
  "4K",
  "8K",
] as const;

export const MAX_UNDO_STATES = 100;
