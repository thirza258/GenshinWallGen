// Character generator entry point.
import { normalizeValues } from "../core/parameters.js";
import { resolvePalette } from "../core/palettes.js";
import { createRandom } from "../core/seed.js";
import { styleById } from "../core/styles.js";
import { constraintsForKind, evaluateConstraints, normalizeConstraints } from "../core/constraints.js";
import { buildCharacterFrames, rasterizeRig } from "../animation/keyframes.js";
import { CHARACTER_ARCHETYPES, archetypeById } from "../../character-engine/archetypes.js";
import { characterDefinition } from "../../character-engine/definition.js";
import { characterPalette, compactPalette, registerCharacterColors } from "../../character-engine/palette.js";
import { AGE_PROFILES, resolveEffectiveConfig } from "../../character-engine/profiles.js";
import { evaluateCharacterQuality } from "../../character-engine/quality.js";
import { weaponStance } from "./gear.js";
import { resolvedHairStyle } from "./hair.js";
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
// Bumped when the same parameters are drawn differently. Saved projects keep
// their own pixels, so an older revision only matters when regenerating.
export const CHARACTER_REVISION = 3;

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

const HEADWEAR_ROOM = { hat: 0.95, sunhat: 0.44, crown: 0.46, helmet: 0.46, hood: 0.24, cap: 0.26, beret: 0.3, tiara: 0.24, veil: 0.22 };
const HAIR_ROOM = { afro: 0.42, bun: 0.42, spiky: 0.32, ornamental: 0.36, ahoge: 0.32, "ponytail-high": 0.34 };
const SPECIES_ROOM = { "cat-like": 0.34, "fox-like": 0.4, "wolf-like": 0.36, beastfolk: 0.36, "dragon-like": 0.4, "demon-like": 0.42, angelic: 0.36 };

// Space above the skull, in head heights, that the current design needs.
export function headroomFor(values) {
  const species = SPECIES_ROOM[values.species] || 0;
  const hair = HAIR_ROOM[resolvedHairStyle(values).id] || 0.12;
  // Small pieces sit inside the hairstyle, so a bun can still be the tallest part.
  if (["crown", "tiara"].includes(values.headwear)) return Math.max(HEADWEAR_ROOM[values.headwear], hair, species);
  if (values.headwear && values.headwear !== "none") return Math.max(HEADWEAR_ROOM[values.headwear] || 0, species);
  return Math.max(hair, values.ahoge ? 0.3 : 0, species) + (Number(values.hairVolume ?? 50) - 50) / 500;
}

// Poses only rotate parts. Bent legs would leave the figure floating, so a
// static pose is lowered until its lowest pixel stands on the ground line.
function groundPose(rig, pose, values, layout) {
  const torso = rig.find((part) => part.id === "torso");
  if (!torso || values.pose === "jumping") return;
  const support = rig.filter((part) => !["weapon", "aura", "wings", "cape", "tail", "hair-back", "hair-tails"].includes(part.id));
  const pixels = rasterizeRig(support, pose, layout.width, layout.height);
  let bottom = -1;
  for (let index = pixels.length - 1; index >= 0 && bottom < 0; index--)
    if (pixels[index] >= 0) bottom = Math.floor(index / layout.width);
  if (bottom >= 0) torso.y += Math.max(0, layout.groundY - bottom);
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
  // `values` stays exactly what the user chose. Profiles only ever produce the
  // separate effective set, so regenerating cannot stack their deltas.
  const values = normalizeValues(schema, config.params);
  const { effective, sources } = resolveEffectiveConfig(values);
  const style = styleById(config.style);
  const palette = characterPalette(resolvePalette(config, style), config, style);
  registerCharacterColors(palette, effective);
  const rng = createRandom(config.seed, "character");
  hooks.onStage?.({ stage: "proportions", progress: 0.12 });
  checkCancelled();
  const layout = bodyLayout(effective, config.width, config.height, {
    ageScale: AGE_PROFILES[values.ageCategory]?.scale ?? 1,
    headroom: headroomFor(effective),
  });
  layout.renderStyle = { shading: style.shading, dither: style.dither, detail: style.detail, outline: style.outline };
  hooks.onStage?.({ stage: "rig", progress: 0.35 });
  checkCancelled();
  const drawn = buildCharacterRig(layout, effective, palette, style, rng.fork("design"));
  const skinColors = [...new Set(palette.tones(effective.skinTone).map((index) => palette.hexes[index]))];
  const { hexes, parts: rig } = compactPalette(palette, drawn);
  if (!rig.length) throw new Error("This character generated an empty rig.");
  hooks.onStage?.({ stage: "face & wardrobe", progress: 0.68 });
  checkCancelled();
  hooks.onStage?.({ stage: "animation", progress: 0.84 });
  const stance = weaponStance(effective, layout);
  const frames = buildCharacterFrames(rig, {
    ...values,
    seed: config.seed,
    weaponStance: Object.keys(stance).length ? stance : null,
  });
  if (values.animation === "none") groundPose(rig, frames[0].pose, values, layout);
  checkCancelled();
  const issues = [];
  const constraintReport = evaluateConstraints(
    {
      width: config.width,
      height: config.height,
      palette: hexes,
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
    characterRevision: CHARACTER_REVISION,
    engineVersion: config.engineVersion,
    width: config.width,
    height: config.height,
    palette: hexes,
    paletteName: config.palette,
    seed: config.seed,
    config,
    values,
    effective,
    valueSources: sources,
    skinColors,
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