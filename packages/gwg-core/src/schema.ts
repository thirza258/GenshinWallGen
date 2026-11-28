import { z } from "zod";
import {
  APP_VERSION,
  BLEND_MODES,
  ELEMENTS,
  RENDERER_VERSION,
  SCHEMA_VERSION,
  TEMPLATE_CATEGORIES,
  WEAPONS,
} from "./constants.js";

const isoDate = z
  .string()
  .default(() => new Date().toISOString());

export const createId = (prefix: string): string => {
  const cryptoObj = globalThis.crypto;
  if (cryptoObj && "randomUUID" in cryptoObj) {
    return `${prefix}-${cryptoObj.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
};

export const GradientStopSchema = z.object({
  offset: z.number().min(0).max(1),
  color: z.string().min(1),
});

export const GradientSchema = z.object({
  type: z.enum(["linear", "radial"]).default("linear"),
  angle: z.number().default(135),
  stops: z
    .array(GradientStopSchema)
    .min(2)
    .default([
      { offset: 0, color: "#4cc9f0" },
      { offset: 1, color: "#1b2a5e" },
    ]),
});

export type Gradient = z.infer<typeof GradientSchema>;

export const ShadowEffectSchema = z.object({
  enabled: z.boolean().default(false),
  color: z.string().default("rgba(0,0,0,0.55)"),
  blur: z.number().min(0).max(4000).default(24),
  offsetX: z.number().min(-4000).max(4000).default(0),
  offsetY: z.number().min(-4000).max(4000).default(12),
});

export const GlowEffectSchema = z.object({
  enabled: z.boolean().default(false),
  color: z.string().default("rgba(76,201,240,0.65)"),
  blur: z.number().min(0).max(4000).default(32),
});

export const BlurEffectSchema = z.object({
  enabled: z.boolean().default(false),
  radius: z.number().min(0).max(2000).default(8),
});

export const LayerEffectsSchema = z.object({
  shadow: ShadowEffectSchema.prefault({}),
  glow: GlowEffectSchema.prefault({}),
  blur: BlurEffectSchema.prefault({}),
});

export type LayerEffects = z.infer<typeof LayerEffectsSchema>;

const baseLayerFields = {
  id: z.string().default(() => createId("layer")),
  name: z.string().default("Layer"),
  x: z.number().default(0),
  y: z.number().default(0),
  width: z.number().positive().default(600),
  height: z.number().positive().default(300),
  rotation: z.number().min(-3600).max(3600).default(0),
  opacity: z.number().min(0).max(1).default(1),
  visible: z.boolean().default(true),
  locked: z.boolean().default(false),
  blendMode: z.enum(BLEND_MODES).default("source-over"),
  effects: LayerEffectsSchema.prefault({}),
};

const ImageFiltersSchema = z.object({
  brightness: z.number().min(0).max(3).default(1),
  contrast: z.number().min(0).max(3).default(1),
  saturation: z.number().min(0).max(3).default(1),
  grayscale: z.number().min(0).max(1).default(0),
  sepia: z.number().min(0).max(1).default(0),
  hueRotate: z.number().min(-360).max(360).default(0),
});

export const ImageLayerSchema = z.object({
  ...baseLayerFields,
  type: z.literal("image"),
  assetId: z.string().min(1),
  fit: z.enum(["cover", "contain", "stretch"]).default("cover"),
  focalX: z.number().min(0).max(1).default(0.5),
  focalY: z.number().min(0).max(1).default(0.5),
  cornerRadius: z.number().min(0).default(0),
  borderColor: z.string().default("transparent"),
  borderWidth: z.number().min(0).default(0),
  filters: ImageFiltersSchema.prefault({}),
});

export const TextLayerSchema = z.object({
  ...baseLayerFields,
  type: z.literal("text"),
  content: z.string().default("Your text"),
  fontFamily: z.string().default("Inter"),
  fontSize: z.number().min(1).max(2000).default(64),
  fontWeight: z.number().min(100).max(900).default(600),
  italic: z.boolean().default(false),
  color: z.string().default("#ffffff"),
  fill: z.union([z.string(), GradientSchema]).optional(),
  align: z.enum(["left", "center", "right"]).default("left"),
  valign: z.enum(["top", "middle", "bottom"]).default("top"),
  lineHeight: z.number().min(0.5).max(4).default(1.2),
  letterSpacing: z.number().min(-20).max(200).default(0),
  uppercase: z.boolean().default(false),
});

export const ShapeLayerSchema = z.object({
  ...baseLayerFields,
  type: z.literal("shape"),
  shape: z.enum(["rect", "ellipse", "line", "polygon", "star"]).default("rect"),
  fill: z.union([z.string(), GradientSchema]).default("#ffffff"),
  stroke: z.string().default("transparent"),
  strokeWidth: z.number().min(0).default(0),
  radius: z.number().min(0).default(0),
  sides: z.number().int().min(3).max(24).default(6),
});

export const WidgetLayerSchema = z.object({
  ...baseLayerFields,
  type: z.literal("widget"),
  kind: z
    .enum(["clock", "date", "character", "element", "weapon", "resin", "progress", "custom"])
    .default("clock"),
  fontFamily: z.string().default("Inter"),
  fontSize: z.number().min(6).max(600).default(42),
  fontWeight: z.number().min(100).max(900).default(600),
  color: z.string().default("#ffffff"),
  accent: z.string().default("#4cc9f0"),
  align: z.enum(["left", "center", "right"]).default("left"),
  showPanel: z.boolean().default(true),
  panelColor: z.string().default("rgba(8,12,22,0.58)"),
  config: z.record(z.string(), z.unknown()).default({}),
});

export const EffectLayerSchema = z.object({
  ...baseLayerFields,
  type: z.literal("effect"),
  effect: z.enum(["vignette", "noise", "grain", "glow"]).default("vignette"),
  color: z.string().default("#000000"),
  intensity: z.number().min(0).max(1).default(0.5),
  seed: z.number().int().default(1337),
});

export const LayerSchema = z.discriminatedUnion("type", [
  ImageLayerSchema,
  TextLayerSchema,
  ShapeLayerSchema,
  WidgetLayerSchema,
  EffectLayerSchema,
]);

export type ImageLayer = z.infer<typeof ImageLayerSchema>;
export type TextLayer = z.infer<typeof TextLayerSchema>;
export type ShapeLayer = z.infer<typeof ShapeLayerSchema>;
export type WidgetLayer = z.infer<typeof WidgetLayerSchema>;
export type EffectLayer = z.infer<typeof EffectLayerSchema>;
export type Layer = z.infer<typeof LayerSchema>;
export type LayerType = Layer["type"];

export const CanvasConfigSchema = z.object({
  width: z.number().int().min(64).max(16384).default(1920),
  height: z.number().int().min(64).max(16384).default(1080),
  background: z.string().default("#0b0e14"),
  colorProfile: z.enum(["srgb", "display-p3"]).default("srgb"),
});

export type CanvasConfig = z.infer<typeof CanvasConfigSchema>;

export const ProjectAssetRefSchema = z.object({
  id: z.string().min(1),
  name: z.string().default("Asset"),
  category: z.string().default("user"),
  hash: z.string().default(""),
  filename: z.string().optional(),
});

export type ProjectAssetRef = z.infer<typeof ProjectAssetRefSchema>;

export const ProjectMetadataSchema = z.object({
  name: z.string().default("Untitled Wallpaper"),
  author: z.string().default(""),
  description: z.string().default(""),
  templateId: z.string().optional(),
  tags: z.array(z.string()).default([]),
  favorite: z.boolean().default(false),
  characterId: z.string().optional(),
});

export const ProjectAppInfoSchema = z.object({
  version: z.string().default(APP_VERSION),
  rendererVersion: z.string().default(RENDERER_VERSION),
});

export const WallpaperProjectSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION).default(SCHEMA_VERSION),
  id: z.string().default(() => createId("project")),
  name: z.string().default("Untitled Wallpaper"),
  createdAt: isoDate,
  updatedAt: isoDate,
  canvas: CanvasConfigSchema.prefault({}),
  layers: z.array(LayerSchema).default([]),
  assets: z.array(ProjectAssetRefSchema).default([]),
  metadata: ProjectMetadataSchema.prefault({}),
  app: ProjectAppInfoSchema.prefault({}),
  animation: z.unknown().nullable().default(null),
});

export type WallpaperProject = z.infer<typeof WallpaperProjectSchema>;

export const CharacterProfileSchema = z.object({
  id: z.string(),
  name: z.string(),
  title: z.string().default(""),
  element: z.enum(ELEMENTS),
  weapon: z.enum(WEAPONS),
  rarity: z.union([z.literal(4), z.literal(5)]),
  region: z.string(),
  version: z.string(),
  assetId: z.string(),
  colors: z.object({
    accent: z.string(),
    deep: z.string(),
    light: z.string(),
  }),
  placeholder: z.boolean().default(true),
});

export type CharacterProfile = z.infer<typeof CharacterProfileSchema>;

export const AssetRecordSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: z.string().default("user"),
  source: z.enum(["local", "builtin", "generated", "imported"]).default("local"),
  path: z.string(),
  hash: z.string().default(""),
  width: z.number().int().default(0),
  height: z.number().int().default(0),
  mime: z.string().default("image/png"),
  size: z.number().int().default(0),
  createdAt: isoDate,
  characterId: z.string().optional(),
  favorite: z.boolean().default(false),
});

export type AssetRecord = z.infer<typeof AssetRecordSchema>;

export const TemplateSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().default(""),
  category: z.enum(TEMPLATE_CATEGORIES).default("Minimal"),
  canvas: CanvasConfigSchema,
  layers: z.array(LayerSchema),
  assets: z.array(ProjectAssetRefSchema).default([]),
  accent: z.string().default("#4cc9f0"),
  thumbnailColors: z.tuple([z.string(), z.string()]).default(["#0b0e14", "#4cc9f0"]),
  builtin: z.boolean().default(false),
  version: z.number().int().default(1),
});

export type WallpaperTemplate = z.infer<typeof TemplateSchema>;

export const MonitorInfoSchema = z.object({
  id: z.number(),
  label: z.string(),
  width: z.number(),
  height: z.number(),
  scaleFactor: z.number(),
  primary: z.boolean(),
  rotation: z.number().default(0),
  bounds: z.object({
    x: z.number(),
    y: z.number(),
    width: z.number(),
    height: z.number(),
  }),
});

export type MonitorInfo = z.infer<typeof MonitorInfoSchema>;

export const RenderRequestSchema = z.object({
  width: z.number().int().min(64).max(16384).optional(),
  height: z.number().int().min(64).max(16384).optional(),
  format: z.enum(["png", "jpeg", "webp"]).default("png"),
  quality: z.number().min(0.1).max(1).default(0.92),
});

export type RenderRequest = z.infer<typeof RenderRequestSchema>;
