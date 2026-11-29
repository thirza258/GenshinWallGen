import { z } from "zod";
import { CHARACTERS, getCharacter, getCharacterByAssetId } from "./characters.js";
import type { CharacterProfile } from "./schema.js";
import {
  BUILTIN_TEMPLATES,
  getTemplate,
} from "./templates.js";
import {
  type TextLayer,
  type WallpaperProject,
  type WidgetLayer,
  WallpaperProjectSchema,
} from "./schema.js";
import {
  assetRef,
  instantiateTemplate,
  makeImageLayer,
  makeTextLayer,
  makeWidgetLayer,
} from "./factories.js";
import { applySmartLayout, type HorizontalSide } from "./layout.js";

const HorizontalSideSchema = z.enum(["left", "center", "right"]);
const VerticalSideSchema = z.enum(["top", "middle", "bottom"]);

export const DesignLayoutSchema = z.object({
  characterSide: HorizontalSideSchema.default("right"),
  characterVertical: VerticalSideSchema.default("bottom"),
  characterScale: z.number().min(0.3).max(1.2).default(0.92),
  textSide: HorizontalSideSchema.optional(),
  textVertical: VerticalSideSchema.default("middle"),
  textWidth: z.number().min(0.18).max(0.8).default(0.42),
  safeArea: z.number().min(0).max(0.35).default(0.05),
});

export type DesignLayout = z.infer<typeof DesignLayoutSchema>;

export const DesignWidgetSchema = z.enum([
  "clock",
  "date",
  "character",
  "element",
  "weapon",
  "resin",
  "progress",
  "custom",
]);

export const DesignPlanSchema = z.object({
  action: z.literal("create_wallpaper").default("create_wallpaper"),
  name: z.string().trim().min(1).max(120).optional(),
  templateId: z.string().optional(),
  characterId: z.string().optional(),
  canvas: z
    .object({
      width: z.number().int().min(64).max(16384).optional(),
      height: z.number().int().min(64).max(16384).optional(),
    })
    .optional(),
  background: z.string().optional(),
  palette: z
    .object({
      accent: z.string().optional(),
      deep: z.string().optional(),
      light: z.string().optional(),
    })
    .optional(),
  title: z.string().max(120).optional(),
  subtitle: z.string().max(200).optional(),
  label: z.string().max(120).optional(),
  quote: z.string().max(400).optional(),
  widgets: z.array(DesignWidgetSchema).max(6).default([]),
  layout: DesignLayoutSchema.prefault({}),
  explanation: z.string().max(600).optional(),
});

export type DesignPlan = z.infer<typeof DesignPlanSchema>;

export interface BuildDesignOptions {
  width?: number;
  height?: number;
  characterId?: string;
  templateId?: string;
}

function numeric(value: unknown, fallback: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(Number(value) || fallback)));
}

export function applyCharacterToProject(project: WallpaperProject, character: CharacterProfile): WallpaperProject {
  let replaced = false;
  const layers = project.layers.map((layer) => {
    if (layer.type === "image" && getCharacterByAssetId(layer.assetId)) {
      replaced = true;
      return { ...layer, assetId: character.assetId, name: `${character.name} artwork` };
    }
    if (layer.type === "widget" && layer.kind === "character") {
      return { ...layer, config: { ...layer.config, characterId: character.id } };
    }
    return layer;
  });
  if (!replaced) {
    const height = Math.round(project.canvas.height * 0.92);
    const width = Math.round(height * (1024 / 1536));
    layers.push(
      makeImageLayer({
        name: `${character.name} artwork`,
        assetId: character.assetId,
        x: project.canvas.width - width - Math.round(project.canvas.width * 0.06),
        y: project.canvas.height - height + Math.round(project.canvas.height * 0.02),
        width,
        height,
        fit: "contain",
      }),
    );
  }
  const assets = project.assets.some((ref) => ref.id === character.assetId)
    ? project.assets
    : [...project.assets, assetRef(character.assetId, character.name, "characters", "", `${character.id}.svg`)];
  return WallpaperProjectSchema.parse({
    ...project,
    layers,
    assets,
    metadata: { ...project.metadata, characterId: character.id },
    updatedAt: new Date().toISOString(),
  });
}

function resolveTemplate(plan: DesignPlan, options: BuildDesignOptions, character?: CharacterProfile) {
  const requestedId = plan.templateId ?? options.templateId;
  if (requestedId) {
    const template = getTemplate(requestedId);
    if (!template) throw new Error(`Unknown template "${requestedId}".`);
    return template;
  }
  const byCharacter: Record<string, string> = {
    furina: "aurora-furina",
    raiden: "eternal-euthymia",
    nahida: "akasha-wisdom",
    arlecchino: "noir-balemoon",
    neuvillette: "neuvillette-minimal",
    lyney: "cinematic-lyney",
    "yae-miko": "sakura-reverie",
  };
  const preferred = character ? byCharacter[character.id] : undefined;
  return BUILTIN_TEMPLATES.find((template) => template.id === preferred) ?? BUILTIN_TEMPLATES[0];
}

function ensureTextLayers(project: WallpaperProject, plan: DesignPlan): TextLayer[] {
  const texts = project.layers
    .filter((layer): layer is TextLayer => layer.type === "text")
    .sort((a, b) => b.fontSize - a.fontSize);
  const width = Math.round(project.canvas.width * 0.42);
  const height = project.canvas.height;
  if (texts.length === 0) {
    const margin = Math.round(project.canvas.width * 0.06);
    const created: TextLayer[] = [
      makeTextLayer({
        name: "Title",
        content: plan.title ?? plan.name ?? "Wallpaper",
        x: margin,
        y: Math.round(height * 0.42),
        width,
        height: Math.round(height * 0.16),
        fontFamily: "Cinzel",
        fontSize: Math.round(height * 0.075),
        fontWeight: 600,
        color: "#ffffff",
        letterSpacing: 2,
        lineHeight: 1.05,
      }),
    ];
    if (plan.subtitle) {
      created.push(
        makeTextLayer({
          name: "Subtitle",
          content: plan.subtitle,
          x: margin,
          y: Math.round(height * 0.6),
          width,
          height: Math.round(height * 0.05),
          fontFamily: "Inter",
          fontSize: Math.round(height * 0.026),
          fontWeight: 500,
          uppercase: true,
          letterSpacing: 3,
          color: "#ffffff",
        }),
      );
    }
    if (plan.quote) {
      created.push(
        makeTextLayer({
          name: "Quote",
          content: plan.quote,
          x: margin,
          y: Math.round(height * 0.68),
          width,
          height: Math.round(height * 0.1),
          fontFamily: "Inter",
          fontSize: Math.round(height * 0.026),
          fontWeight: 400,
          italic: true,
          lineHeight: 1.45,
          color: "rgba(255,255,255,0.85)",
        }),
      );
    }
    project.layers.push(...created);
    return created;
  }
  return texts;
}

function applyCopy(project: WallpaperProject, plan: DesignPlan): void {
  const texts = ensureTextLayers(project, plan).sort((a, b) => b.fontSize - a.fontSize);
  const title = texts[0];
  const quote = texts.find((layer) => layer.italic && layer.id !== title?.id);
  const remaining = texts
    .filter((layer) => layer.id !== title?.id && layer.id !== quote?.id && !layer.italic)
    .sort((a, b) => a.y - b.y);
  const titleCenter = title ? title.y + title.height / 2 : 0;
  const above = remaining.filter((layer) => layer.y + layer.height / 2 < titleCenter).sort((a, b) => b.y - a.y);
  const below = remaining.filter((layer) => layer.y + layer.height / 2 >= titleCenter);
  const label = above[0] ?? (below.length > 1 ? below[1] : undefined);
  const subtitle = below[0] ?? above[0];
  if (title && plan.title) title.content = plan.title;
  if (subtitle && plan.subtitle) subtitle.content = plan.subtitle;
  if (label && plan.label) label.content = plan.label;
  if (quote && plan.quote) quote.content = plan.quote;
}

function ensureWidgets(project: WallpaperProject, plan: DesignPlan, character?: CharacterProfile): void {
  if (plan.widgets.length === 0) return;
  const existing = new Set(
    project.layers.filter((layer): layer is WidgetLayer => layer.type === "widget").map((layer) => layer.kind),
  );
  const accent = plan.palette?.accent ?? character?.colors.accent ?? "#4cc9f0";
  for (const kind of plan.widgets) {
    if (existing.has(kind)) continue;
    project.layers.push(
      makeWidgetLayer({
        name: kind[0]!.toUpperCase() + kind.slice(1),
        kind,
        x: Math.round(project.canvas.width * 0.06),
        y: Math.round(project.canvas.height * 0.8),
        width: Math.round(project.canvas.width * 0.26),
        height: Math.round(project.canvas.height * 0.09),
        fontFamily: "Inter",
        fontSize: Math.round(project.canvas.height * 0.035),
        fontWeight: 600,
        color: "#ffffff",
        accent,
        showPanel: true,
        panelColor: "rgba(8,12,22,0.58)",
        config: { characterId: character?.id ?? "furina" },
      }),
    );
    existing.add(kind);
  }
}

/**
 * Turn a validated, high-level design plan into a complete WallpaperProject.
 * Coordinates and layer stacking are produced by the layout engine, never by
 * the AI provider.
 */
export function buildProjectFromDesignPlan(input: unknown, options: BuildDesignOptions = {}): WallpaperProject {
  const plan = DesignPlanSchema.parse(input);
  const characterId = plan.characterId ?? options.characterId;
  const character = characterId ? getCharacter(characterId) : undefined;
  if (characterId && !character) throw new Error(`Unknown character "${characterId}".`);
  const template = resolveTemplate(plan, options, character);
  const width = numeric(plan.canvas?.width ?? options.width, template.canvas.width, 64, 16384);
  const height = numeric(plan.canvas?.height ?? options.height, template.canvas.height, 64, 16384);
  const name = plan.name?.trim() || `${character?.name ?? template.name} Wallpaper`;

  let project = instantiateTemplate(template, { width, height, name });
  if (character) project = applyCharacterToProject(project, character);

  if (plan.background) project.canvas.background = plan.background;
  if (plan.palette?.accent) {
    project.layers = project.layers.map((layer) =>
      layer.type === "widget" ? { ...layer, accent: plan.palette!.accent! } : layer,
    );
  }

  applyCopy(project, plan);
  ensureWidgets(project, plan, character);
  project = applySmartLayout(project, {
    safeArea: plan.layout.safeArea,
    character: {
      side: plan.layout.characterSide,
      vertical: plan.layout.characterVertical,
      scale: plan.layout.characterScale,
    },
    text: {
      side: plan.layout.textSide ?? (plan.layout.characterSide === "right" ? "left" : "right"),
      vertical: plan.layout.textVertical,
      width: plan.layout.textWidth,
    },
    widget:
      plan.widgets.length > 0
        ? {
            side: plan.layout.characterSide === "right" ? "left" : "right",
            vertical: "bottom",
            width: 0.24,
            height: 0.085,
            gap: 0.012,
          }
        : undefined,
  });

  return WallpaperProjectSchema.parse({
    ...project,
    name,
    metadata: {
      ...project.metadata,
      name,
      characterId: character?.id,
      templateId: template.id,
      description: plan.explanation ?? project.metadata.description,
      tags: [...new Set([...project.metadata.tags, "design-plan"])],
    },
    updatedAt: new Date().toISOString(),
  });
}

const TEMPLATE_KEYWORDS: Array<[RegExp, string]> = [
  [/minimal|clean|simple/, "neuvillette-minimal"],
  [/dark|noir|black|amoled/, "noir-balemoon"],
  [/cinematic|movie|dramatic/, "cinematic-lyney"],
  [/anime|sakura|pink/, "sakura-reverie"],
  [/ui|desktop|widget|clock/, "desktop-command-center"],
  [/ultrawide|21:9|panorama/, "ultrawide-horizon"],
  [/mobile|phone|portrait|vertical/, "mobile-focalors"],
  [/dual|two monitors/, "dual-monitor-duality"],
];

/**
 * Local, deterministic design planner used when OpenRouter is unavailable.
 * Mirrors the same plan shape the AI provider returns.
 */
export function planFromPrompt(prompt: string, options: BuildDesignOptions = {}): DesignPlan {
  const lower = prompt.toLowerCase();
  const resolution = /(\d{3,5})\s*[x×]\s*(\d{3,5})/.exec(prompt);
  const width = numeric(resolution?.[1] ?? options.width, 1920, 64, 16384);
  const height = numeric(resolution?.[2] ?? options.height, 1080, 64, 16384);
  const character =
    (options.characterId ? getCharacter(options.characterId) : undefined) ??
    CHARACTERS.find((entry) => lower.includes(entry.name.toLowerCase()) || lower.includes(entry.id.replace(/-/g, " ")));

  let templateId = options.templateId;
  if (!templateId) {
    for (const [pattern, id] of TEMPLATE_KEYWORDS) {
      if (pattern.test(lower)) {
        templateId = id;
        break;
      }
    }
  }
  if (!templateId) {
    const byCharacter: Record<string, string> = {
      furina: "aurora-furina",
      raiden: "eternal-euthymia",
      nahida: "akasha-wisdom",
      arlecchino: "noir-balemoon",
      neuvillette: "neuvillette-minimal",
      "yae-miko": "sakura-reverie",
      lyney: "cinematic-lyney",
    };
    templateId = (character && byCharacter[character.id]) || "neuvillette-minimal";
  }

  const characterOnLeft = /(character|art|portrait|she|he|they)[^.]{0,40}\b(left)\b|\bleft\b[^.]{0,30}(character|art)|\bleft\b/.test(lower);
  const textOnLeft = /(leave|keep)[^.]{0,30}\bleft\b[^.]{0,30}(empty|space|text)|(text|title)[^.]{0,30}\bleft\b/.test(lower);
  const textOnRight = /(text|title)[^.]{0,30}\bright\b/.test(lower);
  const characterSide: HorizontalSide = textOnLeft ? "right" : textOnRight ? "left" : characterOnLeft ? "left" : "right";
  const textSide: HorizontalSide = characterSide === "right" ? "left" : "right";

  const widgets: DesignPlan["widgets"] = [];
  if (/\bclock|time\b/.test(lower)) widgets.push("clock");
  if (/\bdate|calendar\b/.test(lower)) widgets.push("date");
  if (/\bresin\b/.test(lower)) widgets.push("resin");
  if (/\bprogress|goal\b/.test(lower)) widgets.push("progress");
  if (/\bcharacter card|name card\b/.test(lower)) widgets.push("character");

  const quoted = /["“']([^"”']{2,80})["”']/.exec(prompt)?.[1];
  const name = character ? `${character.name} ${width >= 3000 ? "4K" : width > height ? "Desktop" : "Wallpaper"}` : "New Wallpaper";
  const title = quoted ?? character?.name ?? "TRAVELER";
  return DesignPlanSchema.parse({
    action: "create_wallpaper",
    name,
    templateId,
    characterId: character?.id,
    canvas: { width, height },
    title,
    subtitle: character ? `${character.element} · ${character.weapon}` : undefined,
    label: character ? `${character.region} · ${character.element} · ${character.weapon}` : undefined,
    quote: quoted ? undefined : (character?.title ?? undefined),
    widgets,
    palette: character
      ? { accent: character.colors.accent, deep: character.colors.deep, light: character.colors.light }
      : { accent: "#4cc9f0" },
    layout: {
      characterSide,
      characterVertical: "bottom",
      characterScale: 0.92,
      textSide,
      textVertical: "middle",
      textWidth: 0.42,
      safeArea: 0.05,
    },
    explanation: `Local plan: ${character?.name ?? "wallpaper"} composed with ${templateId}, ${characterSide} character and ${textSide} text at ${width}×${height}.`,
  });
}