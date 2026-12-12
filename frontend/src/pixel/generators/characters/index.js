// Character generator entry point.
import { makePaletteContext } from "../core/color.js";
import { normalizeValues } from "../core/parameters.js";
import { resolvePalette } from "../core/palettes.js";
import { createRandom } from "../core/seed.js";
import { styleById } from "../core/styles.js";
import { constraintsForKind, evaluateConstraints, normalizeConstraints } from "../core/constraints.js";
import { buildCharacterFrames } from "../animation/keyframes.js";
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

export const CHARACTER_VERSION = 1;

export const CHARACTER_TEMPLATES = [
  {
    id: "custom-character",
    name: "Custom character",
    description: "A neutral start for building any humanoid from scratch.",
    defaults: { archetype: "villager" },
  },
  ...Object.entries(ARCHETYPE_DEFAULTS).map(([archetype, defaults]) => ({
    id: `character-${archetype}`,
    name: archetype[0].toUpperCase() + archetype.slice(1),
    description: `A ${archetype} starting point — every body, face, hair and outfit control stays editable.`,
    defaults: { ...defaults, archetype },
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

function applyBodyFrame(values) {
  const result = { ...values };
  const frame = values.bodyFrame;
  if (frame === "stocky") {
    result.shoulderWidth = Math.min(100, result.shoulderWidth + 6);
    result.chestWidth = Math.min(100, result.chestWidth + 10);
    result.waistWidth = Math.min(100, result.waistWidth + 8);
    result.hipWidth = Math.min(100, result.hipWidth + 8);
    result.legThickness = Math.min(100, result.legThickness + 10);
    result.softness = Math.min(100, result.softness + 12);
  } else if (frame === "slim") {
    result.shoulderWidth = Math.max(0, result.shoulderWidth - 7);
    result.chestWidth = Math.max(0, result.chestWidth - 8);
    result.waistWidth = Math.max(0, result.waistWidth - 7);
    result.hipWidth = Math.max(0, result.hipWidth - 6);
    result.legThickness = Math.max(0, result.legThickness - 8);
  } else if (frame === "athletic") {
    result.shoulderWidth = Math.min(100, result.shoulderWidth + 8);
    result.chestWidth = Math.min(100, result.chestWidth + 6);
    result.waistWidth = Math.max(0, result.waistWidth - 5);
    result.muscle = Math.min(100, result.muscle + 12);
    result.legThickness = Math.min(100, result.legThickness + 5);
  }
  if (values.ageCategory === "child") {
    result.headSize = Math.min(100, result.headSize + 18);
    result.height = Math.max(0, result.height - 20);
    result.eyeSize = Math.min(100, result.eyeSize + 12);
  } else if (values.ageCategory === "elder") {
    result.height = Math.max(0, result.height - 6);
    result.eyeSize = Math.max(0, result.eyeSize - 8);
  }
  if (values.species === "elf" && values.earShape === "round") result.earShape = "pointed";
  if (values.species === "orc" && values.faceShape === "oval") result.jawWidth = Math.max(65, values.jawWidth);
  if (values.artStyle === "chibi") {
    result.headSize = Math.min(100, result.headSize + 16);
    result.eyeSize = Math.min(100, result.eyeSize + 12);
  } else if (values.artStyle === "anime") {
    result.eyeSize = Math.min(100, result.eyeSize + 10);
    result.eyeShape = "almond";
  } else if (values.artStyle === "retro") {
    result.eyeSize = Math.max(0, result.eyeSize - 8);
    result.eyeShape = "round";
  }
  return result;
}

export function generateCharacter(config, hooks = {}) {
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
  const layout = bodyLayout(values, config.width, config.height, {
    age: values.ageCategory,
  });
  hooks.onStage?.({ stage: "rig", progress: 0.35 });
  const rig = buildCharacterRig(layout, values, palette, style, rng.fork("face"));
  if (!rig.length) throw new Error("This character generated an empty rig.");
  hooks.onStage?.({ stage: "face & wardrobe", progress: 0.68 });
  hooks.onStage?.({ stage: "animation", progress: 0.84 });
  const frames = buildCharacterFrames(rig, {
    ...values,
    seed: config.seed,
  });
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
  return {
    kind: "character",
    template: template.id,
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
      "Clothing follows body anchors",
    ],
  };
}