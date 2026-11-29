import { getCharacter } from "./characters.js";
import { BUILTIN_TEMPLATES, getTemplate } from "./templates.js";
import { WallpaperProjectSchema, type CharacterProfile, type WallpaperProject } from "./schema.js";
import { DesignPlanSchema, buildProjectFromDesignPlan, type BuildDesignOptions, type DesignLayout } from "./design.js";

export type BatchFormat = "png" | "jpeg" | "webp";

export interface BatchResolution {
  width: number;
  height: number;
  label?: string;
}

export interface BatchOptions {
  templateId?: string;
  characterIds?: string[];
  resolutions: BatchResolution[];
  layout?: Partial<DesignLayout>;
}

export interface BatchVariant {
  id: string;
  name: string;
  slug: string;
  templateId: string;
  characterId?: string;
  characterName?: string;
  width: number;
  height: number;
}

export interface BatchProject {
  variant: BatchVariant;
  project: WallpaperProject;
}

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^\w\s-]/g, "")
      .trim()
      .replace(/[\s_]+/g, "-")
      .replace(/-+/g, "-")
      .slice(0, 80) || "wallpaper"
  );
}

function templateFor(id: string | undefined) {
  if (id) {
    const template = getTemplate(id);
    if (!template) throw new Error(`Unknown template "${id}".`);
    return template;
  }
  return BUILTIN_TEMPLATES[0];
}

/**
 * Expand a template × characters × resolutions matrix into deterministic
 * batch variants. Duplicate combinations are removed so a batch never
 * silently renders the same output twice.
 */
export function expandBatch(options: BatchOptions): BatchVariant[] {
  const template = templateFor(options.templateId);
  if (options.resolutions.length === 0) throw new Error("At least one resolution is required.");
  const characters: Array<CharacterProfile | undefined> = options.characterIds?.length
    ? options.characterIds.map((id) => {
        const character = getCharacter(id);
        if (!character) throw new Error(`Unknown character "${id}".`);
        return character;
      })
    : [undefined];
  const variants: BatchVariant[] = [];
  const seen = new Set<string>();
  for (const character of characters) {
    for (const resolution of options.resolutions) {
      const width = Math.max(64, Math.round(resolution.width));
      const height = Math.max(64, Math.round(resolution.height));
      const characterSlug = character?.id ?? "template";
      const slug = `${slugify(characterSlug)}-${width}x${height}`;
      if (seen.has(slug)) continue;
      seen.add(slug);
      variants.push({
        id: `${template.id}-${characterSlug}-${width}x${height}`,
        name: `${character?.name ?? template.name} ${width}×${height}`,
        slug,
        templateId: template.id,
        characterId: character?.id,
        characterName: character?.name,
        width,
        height,
      });
    }
  }
  return variants;
}

/** Build one schema-valid project per batch variant using the shared design and layout engines. */
export function buildBatchProjects(options: BatchOptions): BatchProject[] {
  return expandBatch(options).map((variant) => {
    const character = variant.characterId ? getCharacter(variant.characterId) : undefined;
    const plan = DesignPlanSchema.parse({
      action: "create_wallpaper",
      name: variant.name,
      templateId: variant.templateId,
      characterId: variant.characterId,
      canvas: { width: variant.width, height: variant.height },
      title: character?.name,
      subtitle: character ? `${character.element} · ${character.weapon}` : undefined,
      label: character ? `${character.region} · ${character.element} · ${character.weapon}` : undefined,
      quote: character?.title,
      layout: options.layout ?? {},
    });
    const buildOptions: BuildDesignOptions = {
      width: variant.width,
      height: variant.height,
      templateId: variant.templateId,
      characterId: variant.characterId,
    };
    return {
      variant,
      project: WallpaperProjectSchema.parse(buildProjectFromDesignPlan(plan, buildOptions)),
    };
  });
}

export function batchFilename(variant: BatchVariant, format: BatchFormat): string {
  return `${variant.slug}.${format === "jpeg" ? "jpg" : format}`;
}

export function parseBatchResolution(value: string): BatchResolution {
  const match = /^\s*(\d{2,5})\s*[x×]\s*(\d{2,5})\s*$/i.exec(value);
  if (!match) throw new Error(`Invalid resolution "${value}". Use WIDTHxHEIGHT, for example 3440x1440.`);
  return { width: Number(match[1]), height: Number(match[2]) };
}