// Parameter contract: what every character control does, where it is drawn and
// when it is available. The design panel uses it for hints and for disabling
// controls that cannot change anything, the quality report for resolution
// limits, and the tests to prove that no control is decorative.
import { groupedSchema } from "../generators/core/parameters.js";
import {
  ANIMATION_SCHEMA,
  CLOTHING_SCHEMA,
  FACE_SCHEMA,
  HAIR_SCHEMA,
  IDENTITY_SCHEMA,
} from "../generators/characters/identity.js";
import { PROPORTION_SCHEMA } from "../generators/characters/proportions.js";

// direct: painted as set. derived: feeds other values. behavior: playback or
// camera. metadata: recorded, never drawn.
export const PARAMETER_CLASSES = ["direct", "derived", "behavior", "metadata"];

const is = (key, ...values) => ({ key, is: values });
const not = (key, ...values) => ({ key, not: values });
const above = (key, value) => ({ key, above: value });
const any = (...rules) => ({ any: rules });

const HAS_HAIR = not("hairstyle", "none");
const HAS_TOP = not("topStyle", "none");
const FACE_VIEW = not("view", "back");
const EYES_OPEN = [FACE_VIEW, not("eyeStyle", "happy")];
const ANIMATED = not("animation", "none");
const OUTLINED = [is("outline", true), not("outlineStyle", "none")];
const BARE_LEGS = not("bottomStyle", "pants", "leggings", "harem-pants", "greaves");
const wears = (...pieces) => any(is("accessory", ...pieces), is("accessory2", ...pieces));

const ALL_VIEWS = ["front", "side", "back"];
const FACE_VIEWS = ["front", "side"];

const entry = (kind, owner, description, { requires = [], min = 16, affects = ALL_VIEWS, conflicts = [] } = {}) => ({
  class: kind, owner, description, requires, conflicts, minResolution: min, affects: [...affects, "rig", "export"],
});
const body = (text, options) => entry("direct", "proportions", text, options);
const face = (text, options = {}) => entry("direct", "face", text, { affects: FACE_VIEWS, ...options, requires: [FACE_VIEW, ...(options.requires || [])] });
const eyes = (text, options = {}) => entry("direct", "face", text, { affects: FACE_VIEWS, ...options, requires: [...EYES_OPEN, ...(options.requires || [])] });
const hair = (text, options = {}) => entry("direct", "hair", text, { ...options, requires: [HAS_HAIR, ...(options.requires || [])] });
const cloth = (text, options) => entry("direct", "clothing", text, options);
const gear = (text, options) => entry("direct", "gear", text, options);
const motion = (text, options = {}) => ({ ...entry("behavior", "animation", text, options), affects: ["animation", "export"] });
const limb = (text) => body(text, { min: 32 });

const CONTRACT = {
  genderPresentation: entry("derived", "profiles", "Biases shoulders, waist, hips, limbs, jaw, eyes and brows. Hair, clothing and colours never change.", { requires: [above("presentationStrength", 0)], min: 16 }),
  presentationStrength: entry("derived", "profiles", "How strongly the presentation profile applies. 0 leaves every slider exactly as set.", { requires: [not("genderPresentation", "neutral")], min: 24 }),
  bodyFrame: entry("derived", "profiles", "Overall build on top of the anatomy sliders. Custom keeps the current shape and turns automatic anatomy changes off.", { min: 16 }),
  ageCategory: entry("derived", "profiles", "Overall size, head share and facial proportions."),
  species: entry("derived", "profiles", "Adds ears, horns, fangs or a halo and shifts the face."),
  skinTone: entry("direct", "palette", "Base skin colour. Shadows and highlights are derived from it."),
  archetype: entry("metadata", "archetypes", "Which starting point the design came from. Choosing another one loads its defaults."),
  artStyle: entry("derived", "profiles", "Stylisation: head share, eye size and amount of detail."),
  outlineStyle: entry("direct", "shading", "How the contour is coloured: dark, tinted by the material, or only on the shaded side.", { requires: [is("outline", true)] }),
  outlineThickness: entry("direct", "shading", "Contour width in pixels.", { requires: OUTLINED, min: 16 }),
  detailLevel: entry("direct", "shading", "Amount of folds, strands, trim and small highlights.", { min: 16 }),
  lightDirection: entry("direct", "shading", "Where the light comes from. None switches to flat colours."),
  view: entry("behavior", "rig", "Draws the character from the front, side or back."),
  facing: entry("behavior", "rig", "Direction the character looks in a side view.", { requires: [is("view", "side")] }),
  outline: entry("direct", "shading", "Turns the contour on or off."),

  proportionPreset: entry("derived", "proportions", "Fills in a complete set of measurements. Editing any of them switches to custom."),
  headBodyRatio: body("How many heads tall the figure is. Lower is more chibi."),
  headWidth: body("Width of the skull.", { min: 32 }),
  headHeight: body("Height of the skull and face.", { min: 24 }),
  height: body("Overall size inside the canvas."),
  neckLength: body("Distance between chin and collar.", { min: 16 }),
  neckWidth: body("Thickness of the neck.", { min: 32 }),
  shoulderWidth: body("Distance between the shoulder joints.", { min: 24 }),
  shoulderSlope: body("How steeply the shoulders fall away from the neck.", { min: 24 }),
  chestWidth: body("Width and depth of the ribcage.", { min: 32 }),
  waistWidth: body("Width at the narrowest point of the torso.", { min: 48 }),
  hipWidth: body("Width of the pelvis and spacing of the legs.", { min: 24 }),
  torsoLength: body("Share of the body taken by the torso.", { min: 16 }),
  armLength: body("Length of both arms.", { min: 16 }),
  armThickness: body("Thickness of both arms.", { min: 32 }),
  legLength: body("Share of the body taken by the legs.", { min: 16 }),
  legThickness: body("Thickness of both legs.", { min: 24 }),
  handSize: body("Size of both hands.", { min: 48 }),
  footSize: body("Size of both feet and their footwear.", { min: 32 }),
  muscle: body("Muscle definition and limb contour.", { min: 24 }),
  softness: body("Rounds the contour between waist, hips and limbs.", { min: 64 }),
  headSize: body("Fine adjustment of the head without changing the body.", { min: 24 }),
  limbProportion: body("Moves the elbows and knees up or down.", { min: 24 }),
  stanceWidth: body("How far apart the feet stand.", { min: 32, affects: ["front", "back"], requires: [not("view", "side")] }),
  leftArmLength: limb("Length of the left arm only."),
  rightArmLength: limb("Length of the right arm only."),
  leftArmThickness: limb("Thickness of the left arm only."),
  rightArmThickness: limb("Thickness of the right arm only."),
  leftLegLength: limb("Length of the left leg only."),
  rightLegLength: limb("Length of the right leg only."),
  leftLegThickness: limb("Thickness of the left leg only."),
  rightLegThickness: limb("Thickness of the right leg only."),

  faceShape: face("Overall contour of the face.", { min: 48 }),
  jawWidth: face("Width of the jaw.", { min: 48 }),
  chinLength: face("Length and point of the chin.", { min: 32 }),
  cheeks: face("Fullness of the cheeks.", { min: 96 }),
  eyeStyle: face("Eye construction: lids, iris and lashes together.", { min: 32 }),
  eyeShape: eyes("Tilt and curve of the lids.", { min: 32 }),
  eyeSize: face("Size of the eyes.", { min: 32 }),
  eyeSpacing: face("Distance between the eyes.", { min: 64 }),
  eyeTilt: face("Raises or lowers the outer corners.", { min: 48 }),
  irisSize: eyes("Share of the eye filled by the iris.", { min: 48 }),
  irisColor: eyes("Eye colour.", { min: 32 }),
  irisShape: eyes("Pattern inside the iris.", { min: 64 }),
  pupilSize: eyes("Size of the pupil.", { min: 64 }),
  heterochromia: eyes("Gives the right eye its own colour.", { min: 32 }),
  heterochromiaColor: eyes("Colour of the right eye.", { requires: [is("heterochromia", true)], min: 32 }),
  scleraTint: eyes("Colour of the white of the eye.", { min: 128 }),
  eyelashLength: face("Length of the lashes.", { min: 96 }),
  eyelashDensity: face("Weight of the upper lash line.", { min: 96 }),
  eyeHighlightCount: eyes("Number of catchlights.", { min: 96 }),
  eyeHighlightPosition: eyes("Where the main catchlight sits.", { min: 64 }),
  eyeHighlightColor: eyes("Colour of the catchlights.", { min: 64 }),
  glowingEyes: eyes("Brightens the iris and adds a glow around the eye.", { min: 32 }),
  animalPupil: eyes("Pupil form, including slit pupils.", { min: 32 }),
  eyebrowShape: face("Form of the eyebrows.", { min: 48 }),
  eyebrowThickness: face("Weight of the eyebrows.", { min: 64 }),
  eyebrowPosition: face("Height of the eyebrows.", { min: 48 }),
  noseStyle: face("How the nose is suggested.", { min: 48 }),
  noseWidth: face("Width of the nose.", { requires: [not("noseStyle", "none")], min: 64 }),
  noseLength: face("Length of the nose.", { requires: [not("noseStyle", "none")], min: 64 }),
  noseBridge: face("Definition of the nose bridge.", { requires: [not("noseStyle", "none")], min: 96 }),
  mouthWidth: face("Width of the mouth.", { min: 64 }),
  mouthPosition: face("Height of the mouth.", { min: 96 }),
  lipStyle: face("Fullness of the lips.", { min: 48 }),
  lipColor: face("Colour of the lips and mouth.", { min: 48 }),
  mouthStyle: face("Mouth form, combined with the expression.", { min: 48 }),
  expression: face("Brows, lids, mouth and extras such as tears together.", { min: 32 }),
  earSize: entry("direct", "face", "Size of the ears.", { min: 96, conflicts: ["hairstyle", "headwear"] }),
  earShape: entry("direct", "face", "Form of the ears.", { min: 32, conflicts: ["hairstyle", "headwear"] }),
  asymmetry: face("Small differences between both halves of the face.", { min: 32 }),
  freckles: face("Freckles across cheeks and nose.", { min: 48 }),
  moles: face("Beauty marks.", { min: 48 }),
  scars: face("Scars across the face.", { min: 48 }),
  makeup: face("Eyeshadow and stronger lips.", { min: 64 }),
  eyeshadowColor: face("Colour of the eyeshadow.", { requires: [above("makeup", 0)], min: 64 }),
  blush: face("Colour on the cheeks.", { min: 48 }),
  facialMarkings: face("Painted or natural face markings.", { min: 48 }),
  markingColor: face("Colour of the face markings.", { requires: [above("facialMarkings", 0)], min: 48 }),

  hairstyle: entry("direct", "hair", "Cut and silhouette of the hair."),
  hairLength: hair("Length within the chosen style."),
  hairVolume: hair("How far the hair stands off the head.", { min: 48 }),
  hairThickness: hair("Weight and number of the locks.", { min: 32 }),
  hairColor: entry("direct", "hair", "Base hair colour, also used for eyebrows and facial hair."),
  hairHighlight: hair("Colour of the lit strands.", { min: 16 }),
  hairGradient: hair("Blends into the tip colour towards the ends.", { min: 16 }),
  hairTipColor: hair("Colour of the ends.", { requires: [is("hairGradient", true)], min: 16 }),
  hairTexture: hair("Contour and strand pattern.", { min: 16 }),
  hairShine: hair("Width and brightness of the shine band.", { min: 16 }),
  bangs: hair("Shape of the fringe. Auto follows the hairstyle.", { affects: FACE_VIEWS, requires: [FACE_VIEW], min: 16 }),
  bangsCoverEyes: hair("Lets the fringe fall over the eyes.", { affects: FACE_VIEWS, requires: [FACE_VIEW, not("bangs", "none")], min: 32 }),
  sideHair: hair("Locks that frame the face.", { min: 16 }),
  sideLockLength: hair("Length of the face-framing locks.", { requires: [is("sideHair", true)], min: 16 }),
  backHair: hair("Hair behind the head and shoulders.", { min: 96 }),
  ahoge: hair("A single loose strand on top.", { min: 16 }),
  hairAccessory: hair("Ornament worn in the hair.", { min: 16 }),
  hairAccessoryColor: hair("Colour of the hair ornament.", { requires: [not("hairAccessory", "none")], min: 16 }),
  facialHair: face("Beard, moustache or stubble in the hair colour.", { min: 16 }),

  topStyle: cloth("Main garment, including one-piece outfits."),
  topColor: cloth("Colour of the main garment.", { requires: [HAS_TOP] }),
  topPattern: cloth("Print on the main garment.", { requires: [HAS_TOP], min: 16 }),
  fit: cloth("How far the garment stands off the body.", { requires: [HAS_TOP], min: 16 }),
  topMaterial: cloth("Surface: folds, sheen and colour response.", { requires: [HAS_TOP], min: 16 }),
  collarStyle: cloth("Neckline. Auto follows the garment.", { requires: [HAS_TOP], min: 24 }),
  sleeveStyle: cloth("Sleeve length and form. Auto follows the garment.", { requires: [HAS_TOP], min: 16 }),
  bottomStyle: cloth("Trousers, skirt or leg armour.", { conflicts: ["topStyle"] }),
  bottomColor: cloth("Colour of the lower garment.", { requires: [not("bottomStyle", "none")], conflicts: ["topStyle"] }),
  bottomPattern: cloth("Print on the lower garment.", { requires: [not("bottomStyle", "none")], conflicts: ["topStyle"], min: 16 }),
  skirtLength: cloth("Length of skirts, dresses and robes.", { requires: [any(is("bottomStyle", "skirt", "pleated-skirt", "layered-skirt"), is("topStyle", "dress", "layered-dress", "robe", "magical", "gothic"))], min: 16 }),
  outerwear: cloth("Layer worn over the outfit."),
  outerColor: cloth("Colour of the outer layer.", { requires: [not("outerwear", "none")] }),
  scarf: cloth("Cloth worn around the neck.", { min: 16 }),
  scarfColor: cloth("Colour of the scarf.", { requires: [not("scarf", "none")], min: 24 }),
  beltStyle: cloth("Belt or sash. Auto follows the garment.", { min: 24 }),
  chestArmor: cloth("Armour over the chest.", { min: 24 }),
  shoulderArmor: cloth("Pauldrons.", { min: 16 }),
  legArmor: cloth("Armour over the legs.", { min: 16 }),
  footwear: cloth("Boots, shoes, sandals or bare feet.", { min: 16 }),
  shoeColor: cloth("Colour of the footwear.", { requires: [not("footwear", "none")], min: 16 }),
  gloves: cloth("Gloves or gauntlets.", { min: 16 }),
  gloveColor: cloth("Colour of the gloves.", { requires: [not("gloves", "none")], min: 16 }),
  socks: cloth("Socks or stockings, visible below short or open garments.", { requires: [BARE_LEGS], min: 64, conflicts: ["footwear", "bottomStyle"] }),
  sockColor: cloth("Colour of the socks.", { requires: [not("socks", "none"), BARE_LEGS], conflicts: ["footwear", "bottomStyle"], min: 64 }),
  accentColor: cloth("Trim, buttons, piping and lining across the outfit.", { min: 24 }),

  headwear: gear("Hat, helmet, crown or veil."),
  headwearColor: gear("Colour of the headwear.", { requires: [not("headwear", "none")] }),
  accessory: gear("First accessory.", { min: 16 }),
  accessory2: gear("Second accessory, worn together with the first.", { min: 16 }),
  accessoryColor: gear("Colour of both accessories.", { requires: [wears("glasses", "necklace", "bag", "headphones", "belt", "earrings", "brooch", "armband", "shoulder-pad", "satchel")], min: 48 }),
  weapon: gear("Held item. It also sets how the arm is carried."),
  weaponColor: gear("Main colour of the held item.", { requires: [not("weapon", "none")], min: 24 }),
  wings: gear("Wings on the back."),
  tail: gear("Tail at the hips."),
  tailColor: gear("Colour of the tail.", { requires: [not("tail", "none")] }),
  wingColor: gear("Colour of the wings.", { requires: [not("wings", "none")] }),
  aura: gear("Magical effect around the figure."),
  auraColor: gear("Colour of the aura.", { requires: [not("aura", "none")] }),

  shadowDirection: entry("direct", "shading", "Direction in which shadows fall across the body.", { requires: [not("lightDirection", "none")] }),
  animation: motion("Clip generated for the rig. None makes a single posed frame."),
  emoteStyle: motion("Gesture used by the emote clip.", { requires: [is("animation", "emote")] }),
  pose: entry("behavior", "animation", "Static stance, used while no animation is selected.", { requires: [is("animation", "none")] }),
  fps: motion("Playback speed.", { requires: [ANIMATED] }),
  loop: motion("Repeats the clip without a seam. Off holds the final pose.", { requires: [ANIMATED] }),
  interpolation: motion("Adds in-between frames for smoother motion.", { requires: [ANIMATED] }),
  frameCount: motion("Number of frames. 0 uses the clip's own length.", { requires: [ANIMATED] }),
  secondaryMotion: motion("Lets hair, capes, wings and tails trail behind.", { min: 64, requires: [ANIMATED] }),
};

const SCHEMA = [
  ...IDENTITY_SCHEMA, ...PROPORTION_SCHEMA, ...FACE_SCHEMA, ...HAIR_SCHEMA, ...CLOTHING_SCHEMA, ...ANIMATION_SCHEMA,
];
const LABELS = Object.fromEntries(SCHEMA.map((descriptor) => [descriptor.key, descriptor.label]));

// The full contract, one entry per schema key, in schema order.
export function parameterContract(schema = SCHEMA) {
  return schema.map((descriptor) => ({
    key: descriptor.key,
    label: descriptor.label,
    group: descriptor.group,
    tier: descriptor.tier || "basic",
    type: descriptor.type,
    default: descriptor.default,
    ...(descriptor.options ? { options: descriptor.options } : {}),
    ...(descriptor.aliases ? { aliases: descriptor.aliases } : {}),
    ...(descriptor.min !== undefined ? { range: [descriptor.min, descriptor.max, descriptor.step || 1] } : {}),
    ...(CONTRACT[descriptor.key] || {}),
  }));
}

export function parameterInfo(key) {
  return CONTRACT[key] || null;
}

// Schema keys without a contract, contract keys without a schema, duplicates.
export function contractIssues(values = null, schema = SCHEMA) {
  const seen = new Set();
  const issues = [];
  for (const { key } of schema) {
    if (seen.has(key)) issues.push(`duplicate ${key}`);
    seen.add(key);
    if (!CONTRACT[key]) issues.push(`undocumented ${key}`);
  }
  for (const key of Object.keys(CONTRACT)) if (!seen.has(key)) issues.push(`unknown ${key}`);
  if (values) for (const key of seen) if (values[key] === undefined) issues.push(`missing value ${key}`);
  return issues;
}

function holds(rule, values) {
  if (rule.any) return rule.any.some((entry) => holds(entry, values));
  const value = values[rule.key];
  if (rule.is) return rule.is.includes(value);
  if (rule.not) return !rule.not.includes(value);
  return Number(value) > rule.above;
}

const pretty = (value) => (value === true ? "on" : value === false ? "off" : `“${String(value).replaceAll("-", " ")}”`);

function explain(rule) {
  if (rule.any) return rule.any.map(explain).filter((text, index, list) => list.indexOf(text) === index).join(" or ");
  const label = LABELS[rule.key] || rule.key;
  if (rule.is) return rule.is.length > 3 ? `${label} set` : `${label} ${rule.is.map(pretty).join(" or ")}`;
  if (rule.not) return `${label} other than ${rule.not.map(pretty).join(" or ")}`;
  return `${label} above ${rule.above}`;
}

// Whether a control can change the current design, and if not, why.
export function parameterStatus(key, values, resolution = Infinity) {
  const info = CONTRACT[key];
  if (!info) return { active: true, limited: false, reason: "" };
  const blocked = info.requires.find((rule) => !holds(rule, values));
  if (blocked) return { active: false, limited: false, reason: `Needs ${explain(blocked)}` };
  if (resolution < info.minResolution)
    return { active: true, limited: true, reason: `Shows from ${info.minResolution}px` };
  return { active: true, limited: false, reason: "" };
}

const OFF = new Set(["none", "auto", false, 0]);

// Details that were switched on but cannot be seen at this resolution.
export function limitedParameters(values, resolution) {
  return SCHEMA.filter(({ key, default: fallback, type }) => {
    const value = values[key];
    if (OFF.has(value) || value === fallback || type === "color") return false;
    if (type === "range" && !["freckles", "moles", "scars", "makeup", "facialMarkings"].includes(key)) return false;
    return parameterStatus(key, values, resolution).limited;
  }).map(({ key, label }) => ({ key, label, minResolution: CONTRACT[key].minResolution }));
}

export function contractByGroup(tier = "expert") {
  return groupedSchema(SCHEMA, tier).map((group) => ({
    name: group.name,
    parameters: group.parameters.map((descriptor) => ({ ...descriptor, ...CONTRACT[descriptor.key] })),
  }));
}
