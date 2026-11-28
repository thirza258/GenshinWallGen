import {
  APP_VERSION,
  RENDERER_VERSION,
  SCHEMA_VERSION,
} from "./constants.js";
import {
  EffectLayerSchema,
  ImageLayerSchema,
  LayerSchema,
  ProjectMetadataSchema,
  ShapeLayerSchema,
  TemplateSchema,
  TextLayerSchema,
  WallpaperProjectSchema,
  WidgetLayerSchema,
  createId,
  type AssetRecord,
  type CanvasConfig,
  type EffectLayer,
  type ImageLayer,
  type Layer,
  type ProjectAssetRef,
  type ShapeLayer,
  type TextLayer,
  type WallpaperProject,
  type WallpaperTemplate,
  type WidgetLayer,
} from "./schema.js";

export type TemplateInput = Parameters<typeof TemplateSchema.parse>[0];

export function makeTextLayer(input: Partial<TextLayer> & { name: string }): TextLayer {
  return TextLayerSchema.parse({ type: "text", ...input });
}

export function makeImageLayer(input: Partial<ImageLayer> & { name: string; assetId: string }): ImageLayer {
  return ImageLayerSchema.parse({ type: "image", ...input });
}

export function makeShapeLayer(input: Partial<ShapeLayer> & { name: string }): ShapeLayer {
  return ShapeLayerSchema.parse({ type: "shape", ...input });
}

export function makeWidgetLayer(input: Partial<WidgetLayer> & { name: string }): WidgetLayer {
  return WidgetLayerSchema.parse({ type: "widget", ...input });
}

export function makeEffectLayer(input: Partial<EffectLayer> & { name: string }): EffectLayer {
  return EffectLayerSchema.parse({ type: "effect", ...input });
}

export function parseLayer(input: unknown): Layer {
  return LayerSchema.parse(input);
}

export function gradient(angle: number, stops: Array<[number, string]>) {
  return {
    type: "linear" as const,
    angle,
    stops: stops.map(([offset, color]) => ({ offset, color })),
  };
}

export function assetRef(
  id: string,
  name: string,
  category = "character",
  hash = "",
  filename?: string,
): ProjectAssetRef {
  return { id, name, category, hash, ...(filename ? { filename } : {}) };
}

export interface CreateProjectOptions {
  name?: string;
  width?: number;
  height?: number;
  background?: string;
  metadata?: Partial<WallpaperProject["metadata"]>;
  assets?: ProjectAssetRef[];
}

export function createProject(options: CreateProjectOptions = {}): WallpaperProject {
  const now = new Date().toISOString();
  return WallpaperProjectSchema.parse({
    schemaVersion: SCHEMA_VERSION,
    id: createId("project"),
    name: options.name ?? "Untitled Wallpaper",
    createdAt: now,
    updatedAt: now,
    canvas: {
      width: options.width ?? 1920,
      height: options.height ?? 1080,
      background: options.background ?? "#0b0e14",
      colorProfile: "srgb",
    },
    layers: [],
    assets: options.assets ?? [],
    metadata: ProjectMetadataSchema.parse({
      name: options.name ?? "Untitled Wallpaper",
      ...options.metadata,
    }),
    app: { version: APP_VERSION, rendererVersion: RENDERER_VERSION },
    animation: null,
  });
}

export function createBackgroundLayers(
  width: number,
  height: number,
  colors: [string, string, string?],
): Layer[] {
  const layers: Layer[] = [
    makeShapeLayer({
      name: "Background gradient",
      x: 0,
      y: 0,
      width,
      height,
      shape: "rect",
      fill: gradient(140, [
        [0, colors[0]],
        [0.55, colors[1]],
        [1, colors[2] ?? colors[1]],
      ]),
    }),
  ];
  return layers;
}

export function instantiateTemplate(
  template: WallpaperTemplate,
  options: { name?: string; width?: number; height?: number } = {},
): WallpaperProject {
  const targetWidth = options.width ?? template.canvas.width;
  const targetHeight = options.height ?? template.canvas.height;
  const sx = targetWidth / template.canvas.width;
  const sy = targetHeight / template.canvas.height;
  const fontScale = Math.min(sx, sy);
  const now = new Date().toISOString();

  const layers = template.layers.map((layer) => {
    const cloned = JSON.parse(JSON.stringify(layer)) as Layer;
    cloned.id = createId("layer");
    cloned.x = Math.round(cloned.x * sx);
    cloned.y = Math.round(cloned.y * sy);
    cloned.width = Math.max(1, Math.round(cloned.width * sx));
    cloned.height = Math.max(1, Math.round(cloned.height * sy));
    if (cloned.type === "text") {
      cloned.fontSize = Math.max(1, Math.round(cloned.fontSize * fontScale));
      cloned.letterSpacing = Math.round(cloned.letterSpacing * fontScale);
    }
    if (cloned.type === "widget") {
      cloned.fontSize = Math.max(6, Math.round(cloned.fontSize * fontScale));
    }
    if (cloned.type === "shape") {
      cloned.strokeWidth = Math.round(cloned.strokeWidth * fontScale);
      cloned.radius = Math.round(cloned.radius * fontScale);
    }
    if (cloned.type === "image") {
      cloned.cornerRadius = Math.round(cloned.cornerRadius * fontScale);
      cloned.borderWidth = Math.round(cloned.borderWidth * fontScale);
    }
    cloned.effects.shadow.blur = Math.round(cloned.effects.shadow.blur * fontScale);
    cloned.effects.shadow.offsetX = Math.round(cloned.effects.shadow.offsetX * fontScale);
    cloned.effects.shadow.offsetY = Math.round(cloned.effects.shadow.offsetY * fontScale);
    cloned.effects.glow.blur = Math.round(cloned.effects.glow.blur * fontScale);
    cloned.effects.blur.radius = Math.round(cloned.effects.blur.radius * fontScale);
    return cloned;
  });

  const name = options.name ?? template.name;
  return WallpaperProjectSchema.parse({
    schemaVersion: SCHEMA_VERSION,
    id: createId("project"),
    name,
    createdAt: now,
    updatedAt: now,
    canvas: {
      width: targetWidth,
      height: targetHeight,
      background: template.canvas.background,
      colorProfile: "srgb",
    },
    layers,
    assets: template.assets,
    metadata: {
      name,
      templateId: template.id,
      description: template.description,
      tags: [template.category],
      favorite: false,
    },
    app: { version: APP_VERSION, rendererVersion: RENDERER_VERSION },
    animation: null,
  });
}

export function projectToTemplate(
  project: WallpaperProject,
  options: { name?: string; category?: WallpaperTemplate["category"]; description?: string } = {},
): WallpaperTemplate {
  return TemplateSchema.parse({
    id: createId("template"),
    name: options.name ?? project.name,
    description: options.description ?? project.metadata.description,
    category: options.category ?? "Minimal",
    canvas: project.canvas,
    layers: project.layers,
    assets: project.assets,
    accent: "#4cc9f0",
    thumbnailColors: ["#0b0e14", "#4cc9f0"],
    builtin: false,
    version: 1,
  });
}

export function assetRefFromRecord(asset: AssetRecord): ProjectAssetRef {
  return {
    id: asset.id,
    name: asset.name,
    category: asset.category,
    hash: asset.hash,
    filename: asset.path.split("/").pop(),
  };
}

export function collectAssetIds(project: Pick<WallpaperProject, "layers">): string[] {
  return [...new Set(project.layers.filter((layer): layer is ImageLayer => layer.type === "image").map((layer) => layer.assetId))];
}

export function updateProjectTimestamp(project: WallpaperProject): WallpaperProject {
  return { ...project, updatedAt: new Date().toISOString() };
}

/** Scale a project to a new canvas size while preserving the visual composition. */
export function resizeProjectCanvas(
  project: WallpaperProject,
  width: number,
  height: number,
  options: { mode?: "fit" | "stretch" | "cover" } = {},
): WallpaperProject {
  const sx = width / project.canvas.width;
  const sy = height / project.canvas.height;
  const mode = options.mode ?? "stretch";
  const factor = mode === "fit" ? Math.min(sx, sy) : mode === "cover" ? Math.max(sx, sy) : null;
  const fx = factor ?? sx;
  const fy = factor ?? sy;
  const fontScale = Math.min(fx, fy);
  const offsetX = mode === "cover" ? 0 : (width - project.canvas.width * fx) / 2;
  const offsetY = mode === "cover" ? 0 : (height - project.canvas.height * fy) / 2;

  const layers = project.layers.map((layer) => {
    const cloned = JSON.parse(JSON.stringify(layer)) as Layer;
    cloned.x = Math.round(cloned.x * fx + offsetX);
    cloned.y = Math.round(cloned.y * fy + offsetY);
    cloned.width = Math.max(1, Math.round(cloned.width * fx));
    cloned.height = Math.max(1, Math.round(cloned.height * fy));
    if (cloned.type === "text") {
      cloned.fontSize = Math.max(1, Math.round(cloned.fontSize * fontScale));
      cloned.letterSpacing = Math.round(cloned.letterSpacing * fontScale);
    }
    if (cloned.type === "widget") {
      cloned.fontSize = Math.max(6, Math.round(cloned.fontSize * fontScale));
    }
    if (cloned.type === "shape") {
      cloned.strokeWidth = Math.round(cloned.strokeWidth * fontScale);
      cloned.radius = Math.round(cloned.radius * fontScale);
    }
    if (cloned.type === "image") {
      cloned.cornerRadius = Math.round(cloned.cornerRadius * fontScale);
      cloned.borderWidth = Math.round(cloned.borderWidth * fontScale);
    }
    cloned.effects.shadow.blur = Math.round(cloned.effects.shadow.blur * fontScale);
    cloned.effects.shadow.offsetX = Math.round(cloned.effects.shadow.offsetX * fontScale);
    cloned.effects.shadow.offsetY = Math.round(cloned.effects.shadow.offsetY * fontScale);
    cloned.effects.glow.blur = Math.round(cloned.effects.glow.blur * fontScale);
    cloned.effects.blur.radius = Math.round(cloned.effects.blur.radius * fontScale);
    return cloned;
  });

  return WallpaperProjectSchema.parse({
    ...project,
    canvas: { ...project.canvas, width, height },
    layers,
    updatedAt: new Date().toISOString(),
  });
}

export function cloneProject(project: WallpaperProject, name?: string): WallpaperProject {
  const now = new Date().toISOString();
  const cloned = JSON.parse(JSON.stringify(project)) as WallpaperProject;
  return WallpaperProjectSchema.parse({
    ...cloned,
    id: createId("project"),
    name: name ?? `${project.name} Copy`,
    createdAt: now,
    updatedAt: now,
    metadata: { ...cloned.metadata, name: name ?? `${project.name} Copy` },
    layers: cloned.layers.map((layer) => ({ ...layer, id: createId("layer") })),
  });
}

export type { CanvasConfig };
