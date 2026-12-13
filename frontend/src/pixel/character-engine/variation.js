// Component-level character randomization. Each design section maps to a
// stable group of parameters, and existing parameter locks are always honored.
import { createRandom } from "../generators/core/seed.js";
import { randomizeValues } from "../generators/core/parameters.js";

export const CHARACTER_COMPONENT_GROUPS = {
  identity: ["archetype", "genderPresentation", "presentationStrength", "bodyFrame", "ageCategory", "species", "skinTone"],
  anatomy: [
    "proportionPreset", "headBodyRatio", "headWidth", "headHeight", "height", "neckLength", "neckWidth",
    "shoulderWidth", "shoulderSlope", "chestWidth", "waistWidth", "hipWidth", "torsoLength",
    "armLength", "armThickness", "legLength", "legThickness", "handSize", "footSize", "muscle", "softness",
    "limbProportion", "leftArmLength", "rightArmLength", "leftArmThickness", "rightArmThickness",
    "leftLegLength", "rightLegLength", "leftLegThickness", "rightLegThickness",
  ],
  face: [
    "faceShape", "jawWidth", "chinLength", "cheeks", "eyebrowShape", "eyebrowThickness", "eyebrowPosition",
    "noseStyle", "noseWidth", "noseLength", "noseBridge", "mouthWidth", "mouthPosition", "lipStyle", "lipColor",
    "mouthStyle", "expression", "earSize", "earShape", "asymmetry", "freckles", "moles", "scars", "makeup",
    "eyeshadowColor", "blush", "facialMarkings", "markingColor",
  ],
  eyes: [
    "eyeStyle", "eyeShape", "eyeSize", "eyeSpacing", "eyeTilt", "irisSize", "irisColor", "irisShape",
    "pupilSize", "heterochromia", "heterochromiaColor", "scleraTint", "eyelashLength", "eyelashDensity",
    "eyeHighlightCount", "eyeHighlightPosition", "eyeHighlightColor", "glowingEyes", "animalPupil",
  ],
  hair: [
    "hairstyle", "hairLength", "hairVolume", "hairThickness", "hairColor", "hairHighlight", "hairGradient",
    "hairTipColor", "hairTexture", "hairShine", "bangs", "bangsCoverEyes", "sideHair", "sideLockLength",
    "backHair", "ahoge", "hairAccessory", "hairAccessoryColor", "facialHair",
  ],
  outfit: [
    "topStyle", "topColor", "topPattern", "fit", "topMaterial", "collarStyle", "sleeveStyle", "bottomStyle",
    "bottomColor", "bottomPattern", "skirtLength", "outerwear", "outerColor", "scarf", "scarfColor",
    "beltStyle", "chestArmor", "shoulderArmor", "legArmor", "footwear", "shoeColor", "gloves", "gloveColor",
    "socks", "sockColor", "accentColor",
  ],
  accessories: [
    "headwear", "headwearColor", "accessory", "accessory2", "accessoryColor", "weapon", "weaponColor",
    "wings", "tail", "tailColor", "wingColor", "aura", "auraColor",
  ],
  colors: [
    "skinTone", "hairColor", "hairHighlight", "hairTipColor", "irisColor", "heterochromiaColor",
    "scleraTint", "lipColor", "eyeshadowColor", "markingColor", "topColor", "bottomColor", "outerColor",
    "shoeColor", "gloveColor", "sockColor", "accessoryColor", "headwearColor", "weaponColor", "tailColor",
    "wingColor", "auraColor", "accentColor", "scarfColor", "hairAccessoryColor",
  ],
  style: ["artStyle", "outlineStyle", "outlineThickness", "detailLevel", "lightDirection", "outline"],
  pose: ["view", "facing", "pose"],
  animation: ["animation", "emoteStyle", "fps", "loop", "interpolation", "frameCount", "secondaryMotion"],
};

export const CHARACTER_DESIGN_SECTIONS = [
  { id: "identity", label: "Identity", icon: "✦", groups: ["Identity"] },
  { id: "anatomy", label: "Anatomy", icon: "◒", groups: ["Proportions", "Left / right"] },
  { id: "face", label: "Face", icon: "◉", groups: ["Face", "Eyes", "Brows & nose", "Mouth", "Details"] },
  { id: "hair", label: "Hair", icon: "≈", groups: ["Hair"] },
  { id: "clothing", label: "Clothing", icon: "◈", groups: ["Wardrobe"] },
  { id: "accessories", label: "Accessories", icon: "◇", groups: ["Accessories"] },
  { id: "colors", label: "Colors", icon: "◑", groups: [], onlyColors: true },
  { id: "style", label: "Style", icon: "✧", groups: ["Style"] },
  { id: "pose", label: "Pose", icon: "◮", groups: ["Pose"], keys: ["view", "facing", "pose"] },
  { id: "animation", label: "Animation", icon: "▶", groups: ["Animation"] },
];

export function parametersForComponent(schema, component) {
  const keys = new Set(CHARACTER_COMPONENT_GROUPS[component] || []);
  if (!keys.size) return schema;
  return schema.filter((descriptor) => keys.has(descriptor.key));
}

export function randomizeCharacterComponent(config, schema, component, { seed = null, strength = null } = {}) {
  if (!schema?.length) throw new Error("The character schema is not available.");
  const group = CHARACTER_COMPONENT_GROUPS[component];
  if (!group && component !== "complete") throw new Error(`Unknown character component "${component}".`);
  const locked = new Set(config.locked || []);
  const rng = createRandom(
    seed ?? config.seed,
    `character-component:${component}:${config.seed}`,
  );
  if (component === "complete") {
    const nextSeed = seed ?? Math.floor(rng.next() * 4294967295);
    return {
      ...config,
      seed: nextSeed,
      params: randomizeValues(schema, config.params, {
        locked: config.locked || [],
        variations: config.variations || {},
        strength: strength ?? config.variationStrength ?? 100,
        rng: createRandom(nextSeed, "character-complete"),
      }),
    };
  }
  const keys = new Set(group);
  let params = { ...config.params };
  for (const descriptor of schema) {
    if (!keys.has(descriptor.key)) continue;
    if (locked.has(descriptor.key)) continue;
    params = randomizeValues(schema, params, {
      locked: [],
      variations: config.variations || {},
      strength: strength ?? config.variationStrength ?? 100,
      rng,
      only: descriptor.key,
    });
  }
  // Presets are descriptive labels. A component roll becomes custom so the
  // changed proportions are not silently overwritten by the preset name.
  if (component === "anatomy" && !locked.has("proportionPreset") && params.proportionPreset)
    params.proportionPreset = "custom";
  return { ...config, params };
}

export function componentForSection(section) {
  if (!section) return null;
  if (["identity", "anatomy", "face", "hair", "clothing", "accessories", "colors", "style", "pose", "animation"].includes(section))
    return section;
  return null;
}