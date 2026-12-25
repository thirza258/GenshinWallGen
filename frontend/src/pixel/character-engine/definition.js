// Versioned, portable character definition. This is the human-readable design
// document stored alongside generated projects; the editable rig and frames
// remain the source of truth for rendering.
import { archetypeById } from "./archetypes.js";
import { ANATOMY_KEYS } from "./profiles.js";
import { resolvedHairStyle } from "../generators/characters/hair-shape.js";

export const CHARACTER_DEFINITION_VERSION = 2;

export function characterDefinition(result, { name = null } = {}) {
  if (!result || !["character", "creature"].includes(result.kind) || result.creature)
    throw new Error("A human character result is required.");
  const values = result.values || {};
  const effective = result.effective || values;
  const layout = result.layout || {};
  const template = archetypeById(values.archetype);
  return {
    version: CHARACTER_DEFINITION_VERSION,
    revision: result.characterRevision || 2,
    id: `character_${result.seed}_${values.archetype || "custom"}`,
    name: name || template.name || "Original character",
    seed: result.seed,
    template: result.template,
    identity: {
      presentation: values.genderPresentation,
      archetype: values.archetype,
      ageAppearance: values.ageCategory,
      species: values.species,
    },
    anatomy: {
      proportion: values.proportionPreset,
      headBodyRatio: Number(values.headBodyRatio),
      bodyBuild: values.bodyFrame,
      height: Number(values.height),
      headRatio: Number((layout.headRatioActual || 0).toFixed(3)),
      shoulderWidth: Number(values.shoulderWidth),
      armLength: Number(values.armLength),
      legLength: Number(values.legLength),
    },
    face: {
      eyeStyle: values.eyeStyle,
      eyeShape: values.eyeShape,
      eyeColor: values.irisColor,
      irisShape: values.irisShape,
      expression: values.expression,
      faceShape: values.faceShape,
    },
    hair: {
      style: resolvedHairStyle(values).id,
      category: resolvedHairStyle(values).definition.category,
      color: values.hairColor,
      highlight: values.hairHighlight,
      bangs: values.bangs,
      accessory: values.hairAccessory,
    },
    outfit: {
      category: values.topStyle,
      upper: values.topStyle,
      lower: values.bottomStyle,
      outerwear: values.outerwear,
      footwear: values.footwear,
      collar: values.collarStyle,
      sleeves: values.sleeveStyle,
      material: values.topMaterial,
      colors: {
        top: values.topColor,
        bottom: values.bottomColor,
        outer: values.outerColor,
        accent: values.accentColor,
        shoes: values.shoeColor,
      },
    },
    accessories: {
      headwear: values.headwear,
      primary: values.accessory,
      secondary: values.accessory2,
      weapon: values.weapon,
      wings: values.wings,
      tail: values.tail,
      aura: values.aura,
    },
    rendering: {
      resolution: result.width,
      height: result.height,
      // The art style belongs to the generator settings, not to the parameters.
      artDirection: result.style,
      tier: layout.budget?.tier,
      detailPreset: values.detailPreset,
      shading: values.shadingStyle,
      paletteDepth: values.paletteDepth,
      style: values.artStyle,
      outline: values.outlineStyle,
      outlineThickness: values.outlineThickness,
      lightDirection: values.lightDirection,
      detailLevel: values.detailLevel,
      view: values.view,
    },
    animation: {
      preset: values.animation,
      pose: values.pose,
      fps: values.fps,
      interpolation: values.interpolation,
    },
    palette: result.paletteName || "Custom",
    colorMode: result.config?.colorMode,
    // Only designs with a palette of their own carry its colors.
    ...(result.config?.customPalette?.length ? { customPalette: [...result.config.customPalette] } : {}),
    ...(result.config?.referencePalette?.length ? { referencePalette: [...result.config.referencePalette] } : {}),
    // Presets and styles leave locked sliders and colors alone, so the locks
    // belong to the picture.
    locked: [...(result.config?.locked || [])],
    quality: result.quality || null,
    // The raw choices rebuild the character exactly. The effective anatomy is
    // informative only: feeding it back in would apply the profiles twice.
    params: { ...values },
    effective: Object.fromEntries(
      [...ANATOMY_KEYS, "headBodyRatio"].filter((key) => effective[key] !== undefined).map((key) => [key, Math.round(Number(effective[key]) * 10) / 10]),
    ),
  };
}

export function definitionToConfigParams(definition) {
  if (!definition || definition.version !== CHARACTER_DEFINITION_VERSION)
    throw new Error("Unsupported character definition version.");
  if (definition.params && typeof definition.params === "object") return { ...definition.params };
  // Definitions exported before revision 3 only carried this summary.
  return {
    ...(definition.identity?.presentation ? { genderPresentation: definition.identity.presentation } : {}),
    ...(definition.identity?.archetype ? { archetype: definition.identity.archetype } : {}),
    ...(definition.identity?.ageAppearance ? { ageCategory: definition.identity.ageAppearance } : {}),
    ...(definition.identity?.species ? { species: definition.identity.species } : {}),
    ...(definition.anatomy?.bodyBuild ? { bodyFrame: definition.anatomy.bodyBuild } : {}),
    ...(definition.anatomy?.proportion ? { proportionPreset: definition.anatomy.proportion } : {}),
    ...(definition.anatomy?.headBodyRatio ? { headBodyRatio: definition.anatomy.headBodyRatio } : {}),
    ...(definition.face?.eyeStyle ? { eyeStyle: definition.face.eyeStyle } : {}),
    ...(definition.face?.eyeShape ? { eyeShape: definition.face.eyeShape } : {}),
    ...(definition.face?.eyeColor ? { irisColor: definition.face.eyeColor } : {}),
    ...(definition.face?.expression ? { expression: definition.face.expression } : {}),
    ...(definition.hair?.style ? { hairstyle: definition.hair.style } : {}),
    ...(definition.hair?.color ? { hairColor: definition.hair.color } : {}),
    ...(definition.hair?.highlight ? { hairHighlight: definition.hair.highlight } : {}),
    ...(definition.hair?.bangs ? { bangs: definition.hair.bangs } : {}),
    ...(definition.outfit?.upper ? { topStyle: definition.outfit.upper } : {}),
    ...(definition.outfit?.lower ? { bottomStyle: definition.outfit.lower } : {}),
    ...(definition.outfit?.outerwear ? { outerwear: definition.outfit.outerwear } : {}),
    ...(definition.outfit?.footwear ? { footwear: definition.outfit.footwear } : {}),
    ...(definition.rendering?.style ? { artStyle: definition.rendering.style } : {}),
    ...(definition.rendering?.outline ? { outlineStyle: definition.rendering.outline } : {}),
    ...(definition.rendering?.view ? { view: definition.rendering.view } : {}),
    ...(definition.animation?.preset ? { animation: definition.animation.preset } : {}),
  };
}