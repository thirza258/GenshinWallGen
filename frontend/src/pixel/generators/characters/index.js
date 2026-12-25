// Character generator entry point.
import { normalizeValues } from "../core/parameters.js";
import { resolvePalette } from "../core/palettes.js";
import { createRandom } from "../core/seed.js";
import { styleById } from "../core/styles.js";
import { constraintsForKind, evaluateConstraints, normalizeConstraints } from "../core/constraints.js";
import { fitHeld, fitLimbs } from "../animation/fit.js";
import { buildCharacterFrames, rasterizeRig } from "../animation/keyframes.js";
import { presetPose } from "../animation/poses.js";
import { CHARACTER_ARCHETYPES, archetypeById } from "../../character-engine/archetypes.js";
import { characterDefinition } from "../../character-engine/definition.js";
import { computeDetailBudget } from "../../character-engine/detail.js";
import { characterPalette, compactPalette, registerCharacterColors } from "../../character-engine/palette.js";
import { AGE_PROFILES, resolveEffectiveConfig } from "../../character-engine/profiles.js";
import { evaluateCharacterQuality } from "../../character-engine/quality.js";
import { closeGaps } from "./gaps.js";
import { weaponStance } from "./weapons.js";
import { resolvedHairStyle } from "./hair-shape.js";
import {
  ANIMATION_SCHEMA,
  ARCHETYPE_DEFAULTS,
  CLOTHING_SCHEMA,
  DETAIL_SCHEMA,
  FACE_SCHEMA,
  HAIR_SCHEMA,
  IDENTITY_SCHEMA,
} from "./identity.js";
import { PROPORTION_SCHEMA, bodyLayout } from "./proportions.js";
import { buildCharacterRig, layerFoldedArms } from "./rig.js";

export const CHARACTER_VERSION = 2;
// Bumped when the same parameters are drawn differently. Saved projects keep
// their own pixels, so an older revision only matters when regenerating.
export const CHARACTER_REVISION = 4;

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
    ...DETAIL_SCHEMA,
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
  if (values.hairstyle === "none") return Math.max(hair, species);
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

// The lowest row for whatever hangs from the figure. Bent legs reach less deep
// than straight ones, and a static pose is lowered by the difference, so capes,
// long hair and tails have to end that much higher. Only the legs count, which
// is why this is known before anything is drawn.
function hangingFloor(layout, values) {
  if (values.animation !== "none" || values.pose === "jumping") return layout.groundY;
  const legs = ["left", "right"];
  const pose = presetPose(legs.flatMap((side) => ["thigh", "shin", "foot"].map((name) => ({ id: `${side}-${name}` }))), values.pose, values);
  const depth = (length, angle) => length * Math.cos((angle * Math.PI) / 180);
  const lowest = legs.map((side) => {
    const leg = layout.leg[side];
    const thigh = pose[`${side}-thigh`] || 0;
    const knee = depth(leg.thighLen, thigh);
    return Math.max(knee + leg.thickness / 2, knee + depth(leg.shinLen, thigh + (pose[`${side}-shin`] || 0)) + layout.leg.footH);
  });
  return Math.min(layout.groundY, Math.ceil(layout.hipY + Math.max(...lowest)));
}

// Everything that is decided before a pixel is drawn: the settings with their
// profiles applied, the anatomy and the pixel budget. Cheap enough to run while
// a slider moves, so the interface explains the same plan the renderer follows.
export function planCharacter(config) {
  const template = characterTemplate(config.template);
  // `values` stays exactly what the user chose. Profiles only ever produce the
  // separate effective set, so regenerating cannot stack their deltas.
  const values = normalizeValues(characterSchemaFor(config.template), config.params);
  const style = styleById(config.style);
  const { effective, sources } = resolveEffectiveConfig(values, {}, { direction: style.character, locked: config.locked });
  const layout = bodyLayout(effective, config.width, config.height, {
    ageScale: AGE_PROFILES[values.ageCategory]?.scale ?? 1,
    headroom: headroomFor(effective),
  });
  layout.floorY = hangingFloor(layout, effective);
  // Both live on the layout, so memoised head and hair artwork is keyed by them.
  layout.renderStyle = {
    outline: style.character.outline,
    shading: style.character.shading,
    face: style.character.face,
    gloss: style.character.gloss,
    dither: style.dither,
  };
  layout.budget = computeDetailBudget(effective, layout, { direction: style.character, animated: values.animation !== "none" });
  return { template, style, values, effective, sources, layout };
}

const CANVAS_HEIGHTS = [16, 24, 32, 48, 64, 96, 128, 192, 256, 320, 384, 512];

// The canvas height from which each feature keeps its full form, with the same
// settings and a canvas of the same shape. Planned for every height instead of
// estimated: small figures get a larger head, so sizes do not grow evenly with
// the canvas. Features that never reach it are missing.
export function fullFormHeights(config) {
  const ratio = config.width / config.height;
  const reached = {};
  let steady = null;
  for (const height of [...CANVAS_HEIGHTS].reverse()) {
    const width = Math.max(8, Math.min(512, Math.round(height * ratio)));
    const { features } = planCharacter({ ...config, width, height }).layout.budget;
    steady = (steady || Object.keys(features)).filter((id) => features[id].level === 2);
    for (const id of steady) reached[id] = height;
  }
  return reached;
}

export function generateCharacter(config, hooks = {}) {
  const checkCancelled = () => {
    if (!hooks.isCancelled?.()) return;
    const error = new Error("Generation cancelled.");
    error.cancelled = true;
    throw error;
  };
  checkCancelled();
  hooks.onStage?.({ stage: "proportions", progress: 0.12 });
  const { template, style, values, effective, sources, layout } = planCharacter(config);
  const palette = characterPalette(resolvePalette(config, style), config, style, effective);
  registerCharacterColors(palette, effective);
  const rng = createRandom(config.seed, "character");
  hooks.onStage?.({ stage: "rig", progress: 0.35 });
  checkCancelled();
  const drawn = buildCharacterRig(layout, effective, palette, style, rng.fork("design"));
  const skinColors = [...new Set(palette.tones(effective.skinTone).map((index) => palette.hexes[index]))];
  const { hexes, parts, ramps } = compactPalette(palette, drawn);
  if (!parts.length) throw new Error("This character generated an empty rig.");
  hooks.onStage?.({ stage: "face & wardrobe", progress: 0.68 });
  checkCancelled();
  hooks.onStage?.({ stage: "animation", progress: 0.84 });
  const stance = weaponStance(effective, layout);
  const frames = buildCharacterFrames(parts, {
    ...values,
    seed: config.seed,
    weaponStance: Object.keys(stance).length ? stance : null,
  });
  fitLimbs(parts, frames, layout);
  if (values.animation === "none") groundPose(parts, frames[0].pose, values, layout);
  fitHeld(parts, frames, layout, { shaft: ["staff", "spear"].includes(values.weapon) });
  // Last, because it goes by where the hands end up.
  const rig = values.view === "back" ? layerFoldedArms(parts, frames, layout) : parts;
  closeGaps(rig, frames, hexes, layout);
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
    ramps,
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