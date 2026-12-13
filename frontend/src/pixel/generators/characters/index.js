// Character generator entry point.
import { makePaletteContext } from "../core/color.js";
import { normalizeValues } from "../core/parameters.js";
import { resolvePalette } from "../core/palettes.js";
import { createRandom } from "../core/seed.js";
import { styleById } from "../core/styles.js";
import { constraintsForKind, evaluateConstraints, normalizeConstraints } from "../core/constraints.js";
import { buildCharacterFrames } from "../animation/keyframes.js";
import { CHARACTER_ARCHETYPES, archetypeById } from "../../character-engine/archetypes.js";
import { characterDefinition } from "../../character-engine/definition.js";
import { evaluateCharacterQuality } from "../../character-engine/quality.js";
import {
  ANIMATION_SCHEMA,
  ARCHETYPE_DEFAULTS,
  CLOTHING_SCHEMA,
  FACE_SCHEMA,
  HAIR_SCHEMA,
  IDENTITY_SCHEMA,
} from "./identity.js";
import { PROPORTION_SCHEMA, bodyLayout } from "./proportions.js";
import { buildCharacterRig } from "./rig.js";

export const CHARACTER_VERSION = 2;

export const CHARACTER_TEMPLATES = [
  {
    id: "custom-character",
    name: "Custom character",
    description: "A neutral start for building any humanoid from scratch.",
    defaults: { archetype: "custom" },
  },
  ...CHARACTER_ARCHETYPES.map((archetype) => ({
    id: `character-${archetype.id}`,
    name: archetype.name,
    description: archetype.description,
    category: archetype.category,
    tags: archetype.tags,
    presentation: archetype.presentation,
    defaults: { ...ARCHETYPE_DEFAULTS[archetype.id], archetype: archetype.id },
  })),
];

export const CHARACTER_TEMPLATE_BY_ID = Object.fromEntries(
  CHARACTER_TEMPLATES.map((template) => [template.id, template]),
);

export function characterTemplate(id) {
  const template = CHARACTER_TEMPLATE_BY_ID[id];
  if (!template) throw new Error(`Unknown character template: ${id}`);
  return template;
}

export function characterSchemaFor(id) {
  const template = characterTemplate(id);
  const defaults = template.defaults || {};
  const schema = [
    ...IDENTITY_SCHEMA,
    ...PROPORTION_SCHEMA,
    ...FACE_SCHEMA,
    ...HAIR_SCHEMA,
    ...CLOTHING_SCHEMA,
    ...ANIMATION_SCHEMA,
  ];
  return schema.map((descriptor) =>
    defaults[descriptor.key] !== undefined
      ? { ...descriptor, default: defaults[descriptor.key] }
      : descriptor,
  );
}

export function characterDefaults(id) {
  return normalizeValues(characterSchemaFor(id), {});
}

const clampValue = (value, min, max) => Math.max(min, Math.min(max, value));

function nudge(value, amount, min = 0, max = 100) {
  return clampValue(Number(value) + amount, min, max);
}

export function applyBodyFrame(values) {
  const result = { ...values };
  const frame = values.bodyFrame || "average";
  const custom = frame === "custom";
  if (!custom) {
    if (frame === "stocky") {
      result.shoulderWidth = nudge(result.shoulderWidth, 5);
      result.chestWidth = nudge(result.chestWidth, 9);
      result.waistWidth = nudge(result.waistWidth, 8);
      result.hipWidth = nudge(result.hipWidth, 7);
      result.legThickness = nudge(result.legThickness, 9);
      result.armThickness = nudge(result.armThickness, 5);
      result.softness = nudge(result.softness, 12);
    } else if (frame === "slim") {
      result.shoulderWidth = nudge(result.shoulderWidth, -6);
      result.chestWidth = nudge(result.chestWidth, -7);
      result.waistWidth = nudge(result.waistWidth, -6);
      result.hipWidth = nudge(result.hipWidth, -5);
      result.legThickness = nudge(result.legThickness, -7);
      result.armThickness = nudge(result.armThickness, -5);
    } else if (frame === "athletic") {
      result.shoulderWidth = nudge(result.shoulderWidth, 7);
      result.chestWidth = nudge(result.chestWidth, 6);
      result.waistWidth = nudge(result.waistWidth, -5);
      result.hipWidth = nudge(result.hipWidth, -1);
      result.muscle = nudge(result.muscle, 13);
      result.legThickness = nudge(result.legThickness, 5);
      result.armThickness = nudge(result.armThickness, 5);
    } else if (frame === "muscular") {
      result.shoulderWidth = nudge(result.shoulderWidth, 10);
      result.chestWidth = nudge(result.chestWidth, 9);
      result.waistWidth = nudge(result.waistWidth, -2);
      result.hipWidth = nudge(result.hipWidth, 1);
      result.muscle = nudge(result.muscle, 22);
      result.armThickness = nudge(result.armThickness, 10);
      result.legThickness = nudge(result.legThickness, 9);
    }
    // Presentation shapes the silhouette gently. It never locks a design into
    // a stereotype: the values remain ordinary, editable sliders.
    const strength = Number(values.presentationStrength ?? 55) / 100;
    const presentation = values.genderPresentation || "neutral";
    if (presentation === "feminine") {
      result.shoulderWidth = nudge(result.shoulderWidth, -4 * strength);
      result.chestWidth = nudge(result.chestWidth, -2 * strength);
      result.waistWidth = nudge(result.waistWidth, -3 * strength);
      result.hipWidth = nudge(result.hipWidth, 4 * strength);
      result.jawWidth = nudge(result.jawWidth, -4 * strength);
      result.eyeSize = nudge(result.eyeSize, 4 * strength);
      result.cheeks = nudge(result.cheeks, 3 * strength);
    } else if (presentation === "masculine") {
      result.shoulderWidth = nudge(result.shoulderWidth, 5 * strength);
      result.chestWidth = nudge(result.chestWidth, 3 * strength);
      result.waistWidth = nudge(result.waistWidth, 1 * strength);
      result.hipWidth = nudge(result.hipWidth, -3 * strength);
      result.jawWidth = nudge(result.jawWidth, 5 * strength);
      result.eyeSize = nudge(result.eyeSize, -2 * strength);
      result.cheeks = nudge(result.cheeks, -2 * strength);
    } else if (presentation === "androgynous" || presentation === "nonbinary") {
      result.shoulderWidth = nudge(result.shoulderWidth, 1.5 * strength);
      result.hipWidth = nudge(result.hipWidth, 1.5 * strength);
      result.jawWidth = nudge(result.jawWidth, 0.5 * strength);
    }
  }
  if (frame !== "custom" && values.ageCategory === "child") {
    result.headBodyRatio = clampValue(Number(result.headBodyRatio) - 1.8, 2, 8);
    result.height = nudge(result.height, -18);
    result.eyeSize = nudge(result.eyeSize, 12);
    result.headWidth = nudge(result.headWidth, 6);
  } else if (frame !== "custom" && values.ageCategory === "teen") {
    result.headBodyRatio = clampValue(Number(result.headBodyRatio) - 0.4, 2, 8);
  } else if (values.ageCategory === "elder") {
    result.height = nudge(result.height, -6);
    result.eyeSize = nudge(result.eyeSize, -7);
    result.eyelashLength = nudge(result.eyelashLength, -8);
  }
  if (values.species === "elf" && values.earShape === "round") result.earShape = "pointed";
  if (values.species === "beastfolk" && values.earShape === "round") result.earShape = "pointed";
  if (values.species === "orc" && values.faceShape === "oval") result.jawWidth = Math.max(65, values.jawWidth);
  if (["cat-like", "fox-like", "wolf-like", "beastfolk"].includes(values.species) && values.eyeStyle === "anime")
    result.eyeStyle = "hunter";
  if (["dragon-like", "demon-like"].includes(values.species)) {
    result.eyeStyle = values.eyeStyle === "soft" ? "sharp" : result.eyeStyle;
    if (values.jawWidth < 54) result.jawWidth = 54;
  }
  if (values.artStyle === "chibi") {
    result.headBodyRatio = clampValue(Number(result.headBodyRatio) - 1.3, 2, 8);
    result.headWidth = nudge(result.headWidth, 10);
    result.headHeight = nudge(result.headHeight, 8);
    result.eyeSize = nudge(result.eyeSize, 12);
    result.eyeStyle = "large";
    result.neckLength = nudge(result.neckLength, -12);
  } else if (values.artStyle === "anime" || values.artStyle === "modern-anime") {
    result.eyeSize = nudge(result.eyeSize, values.artStyle === "modern-anime" ? 7 : 4);
    result.eyeShape = "almond";
    result.headBodyRatio = clampValue(Number(result.headBodyRatio), 2, 8);
  } else if (values.artStyle === "soft-anime") {
    result.eyeSize = nudge(result.eyeSize, 5);
    result.eyeStyle = "soft";
    result.cheeks = nudge(result.cheeks, 3);
  } else if (values.artStyle === "retro") {
    result.eyeSize = nudge(result.eyeSize, -8);
    result.eyeStyle = "round";
    result.eyeShape = "round";
  } else if (values.artStyle === "classic-rpg") {
    result.eyeSize = nudge(result.eyeSize, -4);
    result.headBodyRatio = clampValue(Number(result.headBodyRatio) - 0.3, 2, 8);
  } else if (values.artStyle === "high-detail") {
    result.detailLevel = nudge(result.detailLevel, 22);
    result.eyeHighlightCount = clampValue(Number(result.eyeHighlightCount) + 1, 1, 4);
  }
  return result;
}

export function generateCharacter(config, hooks = {}) {
  const checkCancelled = () => {
    if (!hooks.isCancelled?.()) return;
    const error = new Error("Generation cancelled.");
    error.cancelled = true;
    throw error;
  };
  checkCancelled();
  const template = characterTemplate(config.template);
  const schema = characterSchemaFor(config.template);
  let values = normalizeValues(schema, config.params);
  values = applyBodyFrame(values);
  const style = styleById(config.style);
  const paletteHexes = resolvePalette(config, style);
  const palette = makePaletteContext(paletteHexes, {
    grayscaleMode: config.colorMode === "grayscale",
    rgbMode: config.colorMode === "rgb",
  });
  const rng = createRandom(config.seed, "character");
  hooks.onStage?.({ stage: "proportions", progress: 0.12 });
  checkCancelled();
  const layout = bodyLayout(values, config.width, config.height, {
    age: values.ageCategory,
  });
  hooks.onStage?.({ stage: "rig", progress: 0.35 });
  checkCancelled();
  const rig = buildCharacterRig(layout, values, palette, style, rng.fork("face"));
  if (!rig.length) throw new Error("This character generated an empty rig.");
  hooks.onStage?.({ stage: "face & wardrobe", progress: 0.68 });
  checkCancelled();
  hooks.onStage?.({ stage: "animation", progress: 0.84 });
  const frames = buildCharacterFrames(rig, {
    ...values,
    seed: config.seed,
  });
  checkCancelled();
  const issues = [];
  const constraintReport = evaluateConstraints(
    {
      width: config.width,
      height: config.height,
      palette: palette.hexes,
      rig,
      pixels: rig.flatMap((part) => part.pixels),
    },
    normalizeConstraints(
      config.constraints?.length ? config.constraints : constraintsForKind("character"),
    ),
    {
      proportions: [
        { name: "Head-to-body ratio", value: layout.headH / Math.max(1, layout.targetH) },
        { name: "Leg-to-torso ratio", value: layout.leg.thighLen / Math.max(1, layout.torsoH) },
        { name: "Arm-to-body ratio", value: layout.arm.length / Math.max(1, layout.targetH) },
      ],
    },
  );
  for (const issue of constraintReport.issues)
    if (issue.severity === "error") issues.push(issue.message);
  if (rig.length > 32) issues.push("The rig exceeds the 32-part editor limit.");
  for (const part of rig) {
    if (part.parent && !rig.some((entry) => entry.id === part.parent))
      issues.push(`${part.name} references a missing parent.`);
  }
  hooks.onStage?.({ stage: "finalize", progress: 0.96 });
  const result = {
    kind: "character",
    template: template.id,
    templateName: template.name,
    templateVersion: CHARACTER_VERSION,
    engineVersion: config.engineVersion,
    width: config.width,
    height: config.height,
    palette: palette.hexes,
    paletteName: config.palette,
    seed: config.seed,
    config,
    values,
    style: style.id,
    layout,
    rig,
    frames,
    issues,
    constraintReport,
    animation: values.animation,
    archetype: values.archetype,
    expression: values.expression,
    notes: [
      `${rig.length} editable rig parts`,
      `${frames.length} ${frames.length === 1 ? "keyframe" : "keyframes"}`,
      "Anatomy drives clothing, hair and animation",
    ],
  };
  result.quality = evaluateCharacterQuality(result);
  if (!result.quality.passed)
    for (const error of result.quality.errors)
      if (!result.issues.includes(error)) result.issues.push(error);
  result.definition = characterDefinition(result, {
    name: template.name || archetypeById(values.archetype).name,
  });
  return result;
}