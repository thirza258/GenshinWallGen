// Parameter contract: what every character control does, where it is drawn and
// when it is available. The design panel uses it for hints and for disabling
// controls that cannot change anything, the quality report for resolution
// limits, and the tests to prove that no control is decorative.
import { groupedSchema } from "../generators/core/parameters.js";
import {
  ANIMATION_SCHEMA,
  CLOTHING_SCHEMA,
  DETAIL_SCHEMA,
  FACE_SCHEMA,
  HAIR_SCHEMA,
  IDENTITY_SCHEMA,
} from "../generators/characters/identity.js";
import { PROPORTION_SCHEMA } from "../generators/characters/proportions.js";
import { BOTTOM_SKIRTS, OUTER_COATS, TOP_RECIPES } from "../generators/characters/garment-recipes.js";

// direct: painted as set. derived: feeds other values. behavior: playback or
// camera. metadata: recorded, never drawn.
export const PARAMETER_CLASSES = ["direct", "derived", "behavior", "metadata"];

const is = (key, ...values) => ({ key, is: values });
const not = (key, ...values) => ({ key, not: values });
const above = (key, value) => ({ key, above: value });
const any = (...rules) => ({ any: rules });
const all = (...rules) => ({ all: rules });
// For conditions with a long list of choices: says in words what they share.
const worded = (text, rule) => ({ ...rule, text });

const HAS_HAIR = not("hairstyle", "none");
const HAS_TOP = not("topStyle", "none");
const FACE_VIEW = not("view", "back");
const EYES_OPEN = [FACE_VIEW, not("eyeStyle", "happy")];
const ANIMATED = not("animation", "none");
const OUTLINED = [is("outline", true), not("outlineStyle", "none")];
const SOCKS_SHOW = worded(
  "bare legs, open footwear, or harem pants with low shoes",
  any(
    not("bottomStyle", "pants", "leggings", "harem-pants", "greaves"),
    is("footwear", "none", "sandals"),
    all(is("bottomStyle", "harem-pants"), is("footwear", "shoes", "heels")),
  ),
);
// Facial hair is drawn from the same strands, so it answers without a hairstyle.
const HAS_STRANDS = worded("a hairstyle or facial hair", any(HAS_HAIR, not("facialHair", "none")));
// The iris color also paints the jewel of fantasy folk and of a large chest bow.
const IRIS_SHOWS = worded(
  "open eyes, or a jewel in their color",
  any(not("eyeStyle", "happy"), is("species", "fantasy"), is("topStyle", ...Object.keys(TOP_RECIPES).filter((id) => TOP_RECIPES[id].front?.includes("big-bow")))),
);
const cutWithSkirt = (recipes) => Object.keys(recipes).filter((id) => recipes[id].skirt);
const HANGS = worded(
  "a skirt, a dress, a robe, or a top or coat with a long hem",
  any(is("bottomStyle", ...Object.keys(BOTTOM_SKIRTS)), is("topStyle", ...cutWithSkirt(TOP_RECIPES)), is("outerwear", ...cutWithSkirt(OUTER_COATS))),
);
const wears = (...pieces) => any(is("accessory", ...pieces), is("accessory2", ...pieces));

const ALL_VIEWS = ["front", "side", "back"];
const FACE_VIEWS = ["front", "side"];

const entry = (kind, owner, description, { requires = [], affects = ALL_VIEWS, conflicts = [] } = {}) => ({
  class: kind, owner, description, requires, conflicts, minResolution: 16, affects: [...affects, "rig", "export"],
});
const body = (text, options) => entry("direct", "proportions", text, options);
const face = (text, options = {}) => entry("direct", "face", text, { affects: FACE_VIEWS, ...options, requires: [FACE_VIEW, ...(options.requires || [])] });
// The outline of the head also shows from behind, where the hair leaves it free.
const contour = (text) => entry("direct", "face", `${text} From behind it shows where the hair leaves the head free.`);
// Hair and headwear are cut the same way for every view, so they move from behind too.
const clearance = (text) => entry("direct", "face", `${text} Hair and headwear keep clear of the eyes, which can also reshape them from behind.`);
const eyes = (text, options = {}) => entry("direct", "face", text, { affects: FACE_VIEWS, ...options, requires: [...EYES_OPEN, ...(options.requires || [])] });
const hair = (text, options = {}) => entry("direct", "hair", text, { ...options, requires: [HAS_HAIR, ...(options.requires || [])] });
const cloth = (text, options) => entry("direct", "clothing", text, options);
const gear = (text, options) => entry("direct", "gear", text, options);
const motion = (text, options = {}) => ({ ...entry("behavior", "animation", text, options), affects: ["animation", "export"] });
const detail = (text, options) => entry("derived", "detail", text, options);
const render = (text, options) => entry("direct", "shading", text, options);

const CONTRACT = {
  genderPresentation: entry("derived", "profiles", "Biases shoulders, waist, hips, limbs, jaw, eyes and brows. Hair, clothing and colors never change.", { requires: [above("presentationStrength", 0)] }),
  presentationStrength: entry("derived", "profiles", "How strongly the presentation profile applies. 0 leaves every slider exactly as set.", { requires: [not("genderPresentation", "neutral")] }),
  bodyFrame: entry("derived", "profiles", "Overall build on top of the anatomy sliders. Custom keeps the current shape and turns automatic anatomy changes off."),
  ageCategory: entry("derived", "profiles", "Overall size, head share and facial proportions."),
  species: entry("derived", "profiles", "Adds ears, horns, fangs or a halo and shifts the face."),
  skinTone: entry("direct", "palette", "Base skin color. Shadows and highlights are derived from it."),
  archetype: entry("metadata", "archetypes", "Which starting point the design came from. Choosing another one loads its defaults."),
  artStyle: entry("derived", "profiles", "Stylisation: head share, eye size and amount of detail."),
  outlineStyle: entry("direct", "shading", "How the contour is colored: dark, tinted by the material, or only on the shaded side. Auto follows the art style.", { requires: [is("outline", true)] }),
  outlineThickness: entry("direct", "shading", "Contour width in pixels.", { requires: OUTLINED }),
  detailLevel: entry("direct", "shading", "Amount of folds, strands, trim and small highlights."),
  detailPreset: detail("How the pixel budget is spent, from an iconic silhouette to the most a canvas can carry. Shifts the detail sliders; Custom leaves them as they are."),
  faceDetail: detail("Eye construction, brows, nose, lips and facial planes. From behind only the shading of bare skin changes."),
  hairDetail: detail("Separate locks, strand groups, shaded tips and grouped highlights.", { requires: [HAS_STRANDS] }),
  clothingDetail: detail("Construction first: collars, cuffs and fasteners, then folds, seams and stitching."),
  accessoryDetail: detail("Segments, highlights and fittings on weapons, bags, hats and armor."),
  decoration: detail("Trim, embroidery, motifs and extra effect particles."),
  textureDensity: detail("Surface pattern of the chosen materials, such as stitches, grain and facets."),
  silhouetteDetail: detail("How often cuffs, hems, tips and layers may break the contour. Low values smooth it."),
  shadingStyle: render("Flat, hard cel bands, soft bands or dithered transitions. Auto follows the art style.", { requires: [not("lightDirection", "none")] }),
  paletteDepth: render("Number of colors each material may use, and with it the number of shadow and highlight bands."),
  hueShift: render("How far shadows drift towards violet and lights towards yellow."),
  rampContrast: render("Distance in brightness between shadow, base and light."),
  ambientOcclusion: render("Shadow where parts touch: under bangs, collars, belts and armor edges."),
  clusterScale: render("Smallest patch of a shade that is kept. Higher values fold crumbs back into the shade next to them."),
  lightDirection: entry("direct", "shading", "Where the light comes from. None switches to flat colors."),
  view: entry("behavior", "rig", "Draws the character from the front, side or back."),
  facing: entry("behavior", "rig", "Direction the character looks in a side view.", { requires: [is("view", "side")] }),
  outline: entry("direct", "shading", "Turns the contour on or off."),

  proportionPreset: entry("derived", "proportions", "Fills in a complete set of measurements. Editing any of them switches to custom."),
  headBodyRatio: body("How many heads tall the figure is. Lower is more chibi."),
  headWidth: body("Width of the skull."),
  headHeight: body("Height of the skull and face."),
  height: body("Overall size inside the canvas."),
  neckLength: body("Distance between chin and collar."),
  neckWidth: body("Thickness of the neck."),
  shoulderWidth: body("Distance between the shoulder joints."),
  shoulderSlope: body("How steeply the shoulders fall away from the neck."),
  chestWidth: body("Width and depth of the ribcage."),
  waistWidth: body("Width at the narrowest point of the torso."),
  hipWidth: body("Width of the pelvis and spacing of the legs."),
  torsoLength: body("Share of the body taken by the torso."),
  armLength: body("Length of both arms."),
  armThickness: body("Thickness of both arms."),
  legLength: body("Share of the body taken by the legs."),
  legThickness: body("Thickness of both legs."),
  handSize: body("Size of both hands."),
  footSize: body("Size of both feet and their footwear."),
  muscle: body("Muscle definition and limb contour."),
  softness: body("Rounds the contour between waist, hips and limbs."),
  headSize: body("Fine adjustment of the head without changing the body."),
  limbProportion: body("Moves the elbows and knees up or down."),
  stanceWidth: body("How far apart the feet stand.", { affects: ["front", "back"], requires: [not("view", "side")] }),
  leftArmLength: body("Length of the left arm only."),
  rightArmLength: body("Length of the right arm only."),
  leftArmThickness: body("Thickness of the left arm only."),
  rightArmThickness: body("Thickness of the right arm only."),
  leftLegLength: body("Length of the left leg only. The longer leg carries the figure, the shorter one ends higher."),
  rightLegLength: body("Length of the right leg only. The longer leg carries the figure, the shorter one ends higher."),
  leftLegThickness: body("Thickness of the left leg only."),
  rightLegThickness: body("Thickness of the right leg only."),

  faceShape: contour("Overall contour of the face."),
  jawWidth: contour("Width of the jaw."),
  chinLength: contour("Length and point of the chin."),
  cheeks: contour("Fullness of the cheeks."),
  eyeStyle: face("Eye construction: lids, iris and lashes together."),
  eyeShape: eyes("Tilt and curve of the lids."),
  eyeSize: clearance("Size of the eyes."),
  eyeSpacing: clearance("Distance between the eyes."),
  eyeTilt: face("Raises or lowers the outer corners."),
  irisSize: eyes("Share of the eye filled by the iris."),
  irisColor: face("Eye color.", { requires: [IRIS_SHOWS] }),
  irisShape: eyes("Pattern inside the iris."),
  pupilSize: eyes("Size of the pupil."),
  heterochromia: eyes("Gives the right eye its own color."),
  heterochromiaColor: eyes("Color of the right eye.", { requires: [is("heterochromia", true)] }),
  scleraTint: eyes("Color of the white of the eye."),
  eyelashLength: face("Length of the lashes."),
  eyelashDensity: face("Weight of the upper lash line."),
  eyeHighlightCount: eyes("Number of catchlights."),
  eyeHighlightPosition: eyes("Where the main catchlight sits."),
  eyeHighlightColor: eyes("Color of the catchlights."),
  glowingEyes: eyes("Brightens the iris and adds a glow around the eye."),
  animalPupil: eyes("Pupil form, including slit pupils."),
  eyebrowShape: face("Form of the eyebrows."),
  eyebrowThickness: face("Weight of the eyebrows."),
  eyebrowPosition: face("Height of the eyebrows."),
  noseStyle: face("How the nose is suggested."),
  noseWidth: face("Width of the nose.", { requires: [not("noseStyle", "none")] }),
  noseLength: face("Length of the nose.", { requires: [not("noseStyle", "none")] }),
  noseBridge: face("Definition of the nose bridge.", { requires: [not("noseStyle", "none")] }),
  mouthWidth: face("Width of the mouth."),
  mouthPosition: face("Height of the mouth."),
  lipStyle: face("Fullness of the lips."),
  lipColor: face("Color of the lips and mouth."),
  mouthStyle: face("Mouth form, combined with the expression."),
  expression: face("Brows, lids, mouth and extras such as tears together."),
  earSize: entry("direct", "face", "Size of the ears.", { conflicts: ["hairstyle", "headwear"] }),
  earShape: entry("direct", "face", "Form of the ears.", { conflicts: ["hairstyle", "headwear"] }),
  asymmetry: face("Small differences between both halves of the face."),
  freckles: face("Freckles across cheeks and nose."),
  moles: face("Beauty marks."),
  scars: face("Scars across the face."),
  makeup: face("Eyeshadow and stronger lips."),
  eyeshadowColor: face("Color of the eyeshadow.", { requires: [above("makeup", 0)] }),
  blush: face("Color on the cheeks."),
  facialMarkings: face("Painted or natural face markings."),
  markingColor: face("Color of the face markings.", { requires: [above("facialMarkings", 0)] }),

  hairstyle: entry("direct", "hair", "Cut and silhouette of the hair."),
  hairLength: hair("Length within the chosen style."),
  hairVolume: hair("How far the hair stands off the head."),
  hairThickness: hair("Weight and number of the locks."),
  hairColor: entry("direct", "hair", "Base hair color, also used for eyebrows and facial hair."),
  hairHighlight: hair("Color of the lit strands."),
  hairGradient: hair("Blends into the tip color towards the ends."),
  hairTipColor: hair("Color of the ends.", { requires: [is("hairGradient", true)] }),
  hairTexture: hair("Contour and strand pattern."),
  hairShine: hair("Width and brightness of the shine band."),
  bangs: hair("Shape of the fringe. Auto follows the hairstyle.", { affects: FACE_VIEWS, requires: [FACE_VIEW] }),
  bangsCoverEyes: hair("Lets the fringe fall over the eyes.", { affects: FACE_VIEWS, requires: [FACE_VIEW, not("bangs", "none")] }),
  sideHair: hair("Locks that frame the face."),
  sideLockLength: hair("Length of the face-framing locks.", { requires: [is("sideHair", true)] }),
  backHair: hair("Hair behind the head and shoulders."),
  ahoge: hair("A single loose strand on top."),
  hairAccessory: hair("Ornament worn in the hair."),
  hairAccessoryColor: hair("Color of the hair ornament.", { requires: [not("hairAccessory", "none")] }),
  facialHair: face("Beard, moustache or stubble in the hair color."),

  topStyle: cloth("Main garment, including one-piece outfits."),
  topColor: cloth("Color of the main garment.", { requires: [HAS_TOP] }),
  topPattern: cloth("Print on the main garment.", { requires: [HAS_TOP] }),
  fit: cloth("How far the garment stands off the body.", { requires: [HAS_TOP] }),
  topMaterial: cloth("Surface: folds, sheen and color response. On fabric, armor stays metal, and sweaters and cardigans stay knit.", { requires: [HAS_TOP] }),
  collarStyle: cloth("Neckline. Auto follows the garment.", { requires: [HAS_TOP] }),
  sleeveStyle: cloth("Sleeve length and form. Auto follows the garment.", { requires: [HAS_TOP] }),
  bottomStyle: cloth("Trousers, skirt or leg armor.", { conflicts: ["topStyle"] }),
  bottomColor: cloth("Color of the lower garment.", { requires: [not("bottomStyle", "none")], conflicts: ["topStyle"] }),
  bottomPattern: cloth("Print on the lower garment.", { requires: [not("bottomStyle", "none")], conflicts: ["topStyle"] }),
  skirtLength: cloth("Length of skirts, dresses and robes, and of tops and coats with a long hem.", { requires: [HANGS] }),
  outerwear: cloth("Layer worn over the outfit."),
  outerColor: cloth("Color of the outer layer.", { requires: [not("outerwear", "none")] }),
  scarf: cloth("Cloth worn around the neck."),
  scarfColor: cloth("Color of the scarf.", { requires: [not("scarf", "none")] }),
  beltStyle: cloth("Belt or sash. Auto follows the garment."),
  chestArmor: cloth("Armour over the chest."),
  shoulderArmor: cloth("Pauldrons."),
  legArmor: cloth("Armour over the legs."),
  footwear: cloth("Boots, shoes, sandals or bare feet."),
  shoeColor: cloth("Color of the footwear.", { requires: [not("footwear", "none")] }),
  gloves: cloth("Gloves or gauntlets."),
  gloveColor: cloth("Color of the gloves.", { requires: [not("gloves", "none")] }),
  socks: cloth("Socks or stockings, visible below short or open garments.", { requires: [SOCKS_SHOW], conflicts: ["footwear", "bottomStyle"] }),
  sockColor: cloth("Color of the socks.", { requires: [not("socks", "none"), SOCKS_SHOW], conflicts: ["footwear", "bottomStyle"] }),
  accentColor: cloth("Trim, buttons, piping and lining across the outfit."),

  headwear: gear("Hat, helmet, crown or veil."),
  headwearColor: gear("Color of the headwear.", { requires: [not("headwear", "none")] }),
  accessory: gear("First accessory."),
  accessory2: gear("Second accessory, worn together with the first."),
  accessoryColor: gear("Color of both accessories.", { requires: [wears("glasses", "necklace", "bag", "headphones", "belt", "earrings", "brooch", "armband", "shoulder-pad", "satchel")] }),
  weapon: gear("Held item. It also sets how the arm is carried."),
  weaponColor: gear("Main color of the held item.", { requires: [not("weapon", "none")] }),
  weaponMaterial: gear("Surface of the held item: polished or rough metal, wood, stone, crystal or glass.", { requires: [not("weapon", "none", "tome")] }),
  wings: gear("Wings on the back."),
  tail: gear("Tail at the hips."),
  tailColor: gear("Color of the tail.", { requires: [not("tail", "none")] }),
  wingColor: gear("Color of the wings.", { requires: [not("wings", "none")] }),
  aura: gear("Magical effect around the figure."),
  auraColor: gear("Color of the aura.", { requires: [not("aura", "none")] }),

  shadowDirection: entry("direct", "shading", "Direction in which shadows fall across the body.", { requires: [not("lightDirection", "none")] }),
  animation: motion("Clip generated for the rig. None makes a single posed frame."),
  emoteStyle: motion("Gesture used by the emote clip.", { requires: [is("animation", "emote")] }),
  pose: entry("behavior", "animation", "Static stance, used while no animation is selected.", { requires: [is("animation", "none")] }),
  fps: motion("Playback speed.", { requires: [ANIMATED] }),
  loop: motion("Repeats the clip without a seam. Off holds the final pose.", { requires: [ANIMATED] }),
  interpolation: motion("Adds in-between frames for smoother motion.", { requires: [ANIMATED] }),
  frameCount: motion("Number of frames. 0 uses the clip's own length.", { requires: [ANIMATED] }),
  secondaryMotion: motion("Lets hair, capes, wings and tails trail behind.", { requires: [ANIMATED] }),
};

// The smallest canvas height on which a control shows on most figures, measured
// by the test "every control shows from the size it promises". Whatever is not
// listed works on every size.
const SHOWS_FROM = {
  24: [
    "hairDetail", "shoulderWidth", "shoulderSlope", "waistWidth", "hipWidth", "limbProportion", "leftLegLength", "rightLegLength",
    "hairVolume", "backHair", "legArmor", "accessoryColor",
  ],
  32: [
    "genderPresentation", "clothingDetail", "chestWidth", "armThickness", "muscle", "softness", "socks", "accentColor",
  ],
  48: [
    "faceDetail", "accessoryDetail", "decoration", "headHeight", "neckWidth", "legThickness", "handSize", "footSize", "headSize",
    "stanceWidth", "leftLegThickness", "rightLegThickness", "cheeks", "eyeShape", "eyeTilt", "irisSize", "scleraTint",
    "animalPupil", "eyebrowShape", "eyebrowThickness", "eyebrowPosition", "lipStyle", "lipColor", "mouthStyle", "moles", "scars",
    "makeup", "eyeshadowColor", "facialMarkings", "markingColor", "hairHighlight", "hairShine", "sockColor",
  ],
  64: [
    "textureDensity", "ambientOcclusion", "eyeSpacing", "irisShape", "pupilSize", "eyelashLength", "eyeHighlightPosition",
    "eyeHighlightColor", "noseStyle", "noseLength", "mouthWidth", "freckles", "blush", "secondaryMotion",
  ],
  96: [
    "eyelashDensity", "eyeHighlightCount", "noseWidth", "noseBridge", "mouthPosition", "earSize",
  ],
};
for (const [size, keys] of Object.entries(SHOWS_FROM)) for (const key of keys) CONTRACT[key].minResolution = Number(size);

const SCHEMA = [
  ...IDENTITY_SCHEMA, ...DETAIL_SCHEMA, ...PROPORTION_SCHEMA, ...FACE_SCHEMA, ...HAIR_SCHEMA, ...CLOTHING_SCHEMA, ...ANIMATION_SCHEMA,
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
  if (rule.all) return rule.all.every((entry) => holds(entry, values));
  const value = values[rule.key];
  if (rule.is) return rule.is.includes(value);
  if (rule.not) return !rule.not.includes(value);
  return Number(value) > rule.above;
}

const pretty = (value) => (value === true ? "on" : value === false ? "off" : `“${String(value).replaceAll("-", " ")}”`);

function explain(rule) {
  if (rule.text) return rule.text;
  if (rule.any) return rule.any.map(explain).filter((text, index, list) => list.indexOf(text) === index).join(" or ");
  if (rule.all) return rule.all.map(explain).join(" and ");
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
