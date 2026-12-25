// Component-level character randomization. Each design section maps to a
// stable group of parameters, and existing parameter locks are always honored.
import { createRandom } from "../generators/core/seed.js";
import { coerceValue } from "../generators/core/parameters.js";
import { adjustHsl, colorDistance, mix } from "../generators/core/color.js";
import { PROPORTION_PRESETS } from "../generators/characters/proportions.js";
import { HAIR_SKIN_DISTANCE } from "./palette.js";

export const CHARACTER_COMPONENT_GROUPS = {
  identity: ["genderPresentation", "presentationStrength", "bodyFrame", "ageCategory", "species", "skinTone"],
  anatomy: [
    "proportionPreset", "headBodyRatio", "headWidth", "headHeight", "height", "neckLength", "neckWidth",
    "shoulderWidth", "shoulderSlope", "chestWidth", "waistWidth", "hipWidth", "torsoLength",
    "armLength", "armThickness", "legLength", "legThickness", "handSize", "footSize", "muscle", "softness",
    "headSize", "stanceWidth", "limbProportion", "leftArmLength", "rightArmLength", "leftArmThickness", "rightArmThickness",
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
    "headwear", "headwearColor", "accessory", "accessory2", "accessoryColor", "weapon", "weaponColor", "weaponMaterial",
    "wings", "tail", "tailColor", "wingColor", "aura", "auraColor",
  ],
  colors: [
    "skinTone", "hairColor", "hairHighlight", "hairTipColor", "irisColor", "heterochromiaColor",
    "scleraTint", "lipColor", "eyeshadowColor", "markingColor", "topColor", "bottomColor", "outerColor",
    "shoeColor", "gloveColor", "sockColor", "accessoryColor", "headwearColor", "weaponColor", "tailColor",
    "wingColor", "auraColor", "accentColor", "scarfColor", "hairAccessoryColor",
  ],
  style: [
    "artStyle", "outlineStyle", "outlineThickness", "detailLevel", "lightDirection", "shadowDirection", "outline",
    "detailPreset", "faceDetail", "hairDetail", "clothingDetail", "accessoryDetail", "decoration", "textureDensity",
    "silhouetteDetail", "shadingStyle", "paletteDepth", "hueShift", "rampContrast", "ambientOcclusion", "clusterScale",
  ],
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
  { id: "style", label: "Style & detail", icon: "✧", groups: ["Style", "Detail", "Rendering"] },
  { id: "pose", label: "Pose", icon: "◮", groups: ["Pose"], keys: ["view", "facing", "pose"] },
  { id: "animation", label: "Animation", icon: "▶", groups: ["Animation"] },
];

export function parametersForComponent(schema, component) {
  const keys = new Set(CHARACTER_COMPONENT_GROUPS[component] || []);
  if (!keys.size) return schema;
  return schema.filter((descriptor) => keys.has(descriptor.key));
}

// Sections of the design panel that are drawn from more than one group, or
// whose id differs from the group name.
const SECTION_COMPONENTS = {
  clothing: ["outfit"],
  "face-and-eyes": ["face", "eyes"],
};

export function componentKeys(component) {
  const groups = SECTION_COMPONENTS[component] || [component];
  if (!groups.every((group) => CHARACTER_COMPONENT_GROUPS[group])) return null;
  return groups.flatMap((group) => CHARACTER_COMPONENT_GROUPS[group]);
}

// Uniform randomness makes every character a pile of rare features: half would
// glow, half would have odd eyes and nearly all would carry scars. These tables
// describe how often a trait should appear in an unlocked roll.
const CHANCE = {
  heterochromia: 0.08, glowingEyes: 0.06, bangsCoverEyes: 0.07, hairGradient: 0.3, ahoge: 0.22,
  sideHair: 0.86, backHair: 0.92, outline: 0.97, loop: 0.95, secondaryMotion: 0.92,
};

const NONE_SHARE = {
  headwear: 0.6, accessory: 0.34, accessory2: 0.62, weapon: 0.45, wings: 0.9, tail: 0.9, aura: 0.74,
  facialHair: 0.8, topPattern: 0.66, bottomPattern: 0.76, outerwear: 0.42, scarf: 0.64, chestArmor: 0.86,
  shoulderArmor: 0.8, legArmor: 0.86, gloves: 0.6, socks: 0.5, hairAccessory: 0.56, bottomStyle: 0.02,
  topStyle: 0.02, hairstyle: 0.02, footwear: 0.03, noseStyle: 0.05, animalPupil: 0.05, outlineStyle: 0.03,
  lightDirection: 0.03, beltStyle: 0.12, collarStyle: 0.06, bangs: 0.08,
};

const FAVOURED = {
  species: { human: 16 }, view: { front: 4 }, eyeHighlightPosition: { "top-left": 4 }, irisShape: { round: 7 },
  animalPupil: { round: 7 }, collarStyle: { auto: 6 }, beltStyle: { auto: 4 }, sleeveStyle: { auto: 6 },
  bangs: { auto: 5 }, topMaterial: { fabric: 6, wood: 0.3, stone: 0.3, glass: 0.3 }, outlineStyle: { auto: 4, colored: 2, selective: 2 },
  detailPreset: { refined: 4, "highly-detailed": 2, classic: 2 }, shadingStyle: { auto: 5, cel: 2 }, weaponMaterial: { auto: 8 },
  pose: { standing: 9, relaxed: 4, "hand-on-hip": 3, heroic: 2, sitting: 0.4, running: 0.3, jumping: 0.4, kneeling: 0.4, walking: 0.6, attacking: 0.6 },
  earShape: { round: 7 },
  lightDirection: { "top-left": 4 }, ageCategory: { "young-adult": 5, teen: 2 }, expression: { neutral: 3, happy: 2 },
};

// Never the outcome of a roll: "custom" turns profiles off instead of picking one.
const SKIPPED_OPTIONS = { bodyFrame: ["custom"], proportionPreset: ["custom"], detailPreset: ["custom"] };
const RARE_MARKS = { freckles: 0.24, moles: 0.2, scars: 0.14, makeup: 0.26, facialMarkings: 0.12 };
const CENTRED = new Set([
  "leftArmLength", "rightArmLength", "leftArmThickness", "rightArmThickness", "leftLegLength",
  "rightLegLength", "leftLegThickness", "rightLegThickness", "limbProportion", "eyeSpacing", "mouthPosition",
  "eyebrowPosition", "earSize", "noseWidth", "noseLength",
]);

// Rendering sliders roll around the value a style is balanced for. Far away
// from it a sprite only looks broken, not different.
const RENDER_CENTRES = {
  detailLevel: 68, faceDetail: 50, hairDetail: 50, clothingDetail: 50, accessoryDetail: 50, decoration: 40,
  textureDensity: 50, silhouetteDetail: 50, hueShift: 50, rampContrast: 50, ambientOcclusion: 55, clusterScale: 35,
};

const SKIN_TONES = [
  "#ffe3cf", "#f7d2b5", "#f0c9a5", "#e6b48c", "#dda47b", "#cc8f64", "#b97a50", "#a1643f", "#855032", "#6b3f2a", "#54301f",
];
const FANTASY_SKIN = {
  orc: ["#7d9a56", "#66854c", "#8a9a72"], "demon-like": ["#c0625d", "#8a5a8c", "#d8a0a0"],
  "dragon-like": ["#7fa38a", "#c98d62", "#8296a8"], fantasy: ["#a9bfd8", "#c4b1dc", "#a5cdb8"],
};
const HAIR_COLORS = [
  "#241f2b", "#3a2a26", "#5a3a2c", "#7b4b30", "#a3673b", "#c98f4e", "#e6bf6c", "#f3e2b3", "#d9dbe4", "#9a9aa6",
  "#a63d33", "#d3614a", "#e58aa8", "#c26bb0", "#7e5bb0", "#4a5fa8", "#4b9cc4", "#49a894", "#5f9654",
];
const IRIS_COLORS = [
  "#5c86b8", "#4aa0c8", "#4f9a72", "#7da447", "#8a5a34", "#5e3d2c", "#b8862f", "#d99a2b", "#c4504a", "#8e62b8",
  "#c26bb0", "#6b7488",
];
const LIP_COLORS = ["#b95162", "#a4414f", "#c9716b", "#8e3f4a", "#d07f86", "#7c4038"];
const METALS = ["#e1b568", "#c2c3c7", "#d08f5a", "#b9c7d6", "#8b8f9c", "#e8d28a"];
const LEATHERS = ["#5b3a2e", "#3a2b2b", "#7a4f33", "#2f3242", "#8a6a4a", "#d9cdb8"];

// Garments that belong together. A roll usually stays inside one wardrobe.
const WARDROBES = {
  casual: {
    topStyle: ["hoodie", "sweater", "t-shirt", "shirt", "jacket", "cardigan", "tank-top", "overalls", "tracksuit"],
    bottomStyle: ["pants", "shorts", "skirt", "leggings", "pants"], outerwear: ["none", "none", "jacket", "coat"],
    footwear: ["shoes", "boots", "sandals"], scarf: ["none", "none", "long-scarf"], gloves: ["none", "fingerless"],
    topMaterial: ["fabric", "knit"], weapon: ["none"], headwear: ["none", "none", "cap", "beret"], armour: false,
  },
  formal: {
    topStyle: ["suit", "blazer", "vest", "blouse", "military", "shirt"], bottomStyle: ["pants", "pants", "skirt"],
    outerwear: ["none", "coat", "none"], footwear: ["shoes", "heels", "boots"], scarf: ["none", "neckerchief"],
    gloves: ["none", "silk", "leather"], topMaterial: ["fabric", "silk"], weapon: ["none", "none", "sword"],
    headwear: ["none", "none", "hat"], armour: false,
  },
  adventurer: {
    topStyle: ["adventurer-jacket", "tunic", "tabard", "vest", "shirt", "corset"], bottomStyle: ["pants", "shorts", "leggings", "harem-pants"],
    outerwear: ["cape", "cloak", "none", "mantle", "shawl"], footwear: ["boots", "boots", "sandals"],
    scarf: ["none", "neckerchief", "long-scarf"], gloves: ["leather", "fingerless", "none"], topMaterial: ["fabric", "leather"],
    weapon: ["sword", "bow", "dagger", "spear", "axe"], headwear: ["none", "none", "hood", "hat"], armour: "light",
  },
  armoured: {
    topStyle: ["armor", "tabard", "tunic"], bottomStyle: ["greaves", "pants", "leggings"], outerwear: ["cape", "none", "mantle"],
    footwear: ["greaves", "boots"], scarf: ["none"], gloves: ["gauntlets", "metal"], topMaterial: ["metal", "iron", "gold"],
    weapon: ["sword", "shield", "spear", "axe"], headwear: ["none", "none", "helmet", "crown"], armour: "heavy",
  },
  arcane: {
    topStyle: ["robe", "magical", "gothic", "layered-dress", "dress", "blouse"], bottomStyle: ["layered-skirt", "skirt", "leggings", "pleated-skirt"],
    outerwear: ["cloak", "none", "shawl", "mantle", "cape"], footwear: ["boots", "heels", "shoes"], scarf: ["none", "none", "shawl"],
    gloves: ["none", "silk"], topMaterial: ["silk", "fabric"], weapon: ["staff", "wand", "tome", "orb"],
    headwear: ["none", "none", "hat", "tiara", "veil"], armour: false,
  },
  traditional: {
    topStyle: ["yukata", "haori", "tunic", "robe"], bottomStyle: ["harem-pants", "skirt", "pants"], outerwear: ["none", "haori", "none"],
    footwear: ["sandals", "shoes"], scarf: ["none"], gloves: ["none"], topMaterial: ["fabric", "silk"], weapon: ["none", "sword", "spear"],
    headwear: ["none", "none", "sunhat"], armour: false,
  },
  future: {
    topStyle: ["sci-fi", "tracksuit", "jacket", "tank-top"], bottomStyle: ["leggings", "pants", "greaves"], outerwear: ["none", "jacket", "coat"],
    footwear: ["boots", "greaves"], scarf: ["none"], gloves: ["fingerless", "gauntlets", "none"], topMaterial: ["fabric", "leather", "ice"],
    weapon: ["none", "orb", "dagger"], headwear: ["none", "none", "helmet"], armour: "light",
  },
};

function pickWeighted(descriptor, rng) {
  const { key } = descriptor;
  const skipped = [...(SKIPPED_OPTIONS[key] || []), ...Object.keys(descriptor.aliases || {})];
  const options = (descriptor.options || []).filter((option) => !skipped.includes(option));
  const rest = options.filter((option) => option !== "none");
  if (!rest.length) return descriptor.default;
  if (options.includes("none") && rng.chance(NONE_SHARE[key] ?? 1 / options.length)) return "none";
  const weights = rest.map((option) => FAVOURED[key]?.[option] || 1);
  let roll = rng.float(0, weights.reduce((sum, weight) => sum + weight, 0));
  for (let index = 0; index < rest.length; index++) {
    roll -= weights[index];
    if (roll <= 0) return rest[index];
  }
  return rest.at(-1);
}

function rollRange(descriptor, rng, range) {
  const low = range ? Number(range.min) : descriptor.min ?? 0;
  const high = range ? Number(range.max) : descriptor.max ?? 1;
  // A range the user configured is a promise, so it is sampled evenly.
  if (range) return rng.float(low, high);
  const { key } = descriptor;
  if (key in RARE_MARKS) return rng.chance(RARE_MARKS[key]) ? rng.float(25, 90) : 0;
  if (key === "asymmetry") return rng.float(0, 22);
  if (key === "outlineThickness") return rng.chance(0.85) ? low : high;
  if (key === "paletteDepth") return rng.pick([4, 5, 6, 6, 7]);
  if (key in RENDER_CENTRES) return RENDER_CENTRES[key] + (rng.float(-1, 1) + rng.float(-1, 1)) * 15;
  if (key === "presentationStrength") return rng.float(40, 100);
  if (CENTRED.has(key)) return 50 + (rng.float(-1, 1) + rng.float(-1, 1)) * 9;
  if (key === "eyeTilt") return (rng.float(-1, 1) + rng.float(-1, 1)) * 16;
  // The mean of two draws keeps extremes possible without making them common.
  return (rng.float(low, high) + rng.float(low, high)) / 2;
}

// Clothing colours come from one scheme: a main hue, a quieter partner, a
// contrasting layer and a metallic or bright accent.
function clothingScheme(rng) {
  const hue = rng.float(0, 360);
  // Greens and cyans look neon at a saturation that suits reds and blues.
  const tint = (offset, saturation, lightness) => {
    const angle = (hue + offset + 720) % 360;
    return hslHex(angle, saturation * (angle > 65 && angle < 195 ? 0.62 : 1), lightness);
  };
  const turn = rng.pick([24, -24, 150, 180, 210]);
  const dark = rng.chance(0.4);
  const main = tint(0, rng.float(0.28, 0.62), dark ? rng.float(0.24, 0.36) : rng.float(0.42, 0.68));
  const partner = rng.chance(0.5)
    ? tint(turn / 3, rng.float(0.08, 0.26), dark ? rng.float(0.5, 0.74) : rng.float(0.2, 0.34))
    : rng.pick(["#38445f", "#4a4440", "#2f3242", "#6b4a37", "#e8dfcf", "#55585f"]);
  const layer = tint(turn, rng.float(0.34, 0.62), dark ? rng.float(0.36, 0.52) : rng.float(0.26, 0.42));
  const accent = rng.chance(0.55) ? rng.pick(METALS) : tint(turn + 30, 0.66, 0.6);
  return {
    topColor: main, bottomColor: partner, outerColor: layer, scarfColor: tint(turn + 15, 0.55, 0.5), accentColor: accent,
    shoeColor: rng.pick(LEATHERS), gloveColor: rng.pick([...LEATHERS, partner]), sockColor: rng.pick(["#fff0d7", "#f4f1ea", partner, "#2f3242"]),
    accessoryColor: rng.pick(METALS), headwearColor: rng.chance(0.5) ? layer : main, weaponColor: rng.pick(METALS),
    hairAccessoryColor: rng.chance(0.5) ? accent : layer, auraColor: tint(turn, 0.72, 0.68), wingColor: rng.pick(["#fffaf0", "#e4e9f2", "#3a3346", layer]),
    markingColor: tint(turn, 0.45, 0.46), eyeshadowColor: tint(turn + 40, 0.36, 0.68),
  };
}

function hslHex(h, s, l) {
  const channel = (n) => {
    const k = (n + h / 30) % 12;
    const value = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(Math.max(0, Math.min(1, value)) * 255).toString(16).padStart(2, "0");
  };
  return `#${channel(0)}${channel(8)}${channel(4)}`;
}

// `now` is the present color, `keeps` tells whether it stays and `travels` where
// a rolled one ends up, because a weak roll only moves part of the way. Hair is
// chosen against the skin it will sit on; when only the skin is rolled, it is
// the other way round. Every case uses up the same random numbers.
function rolledColors(rng, species, { now, keeps, travels }) {
  const apart = (options, key, other) => {
    const clear = options.filter((color) => colorDistance(travels(key, color), other) >= HAIR_SKIN_DISTANCE);
    return clear.length ? clear : options;
  };
  const besideHair = (options) => (keeps("hairColor") && !keeps("skinTone") ? apart(options, "skinTone", now("hairColor")) : options);
  const fantasy = FANTASY_SKIN[species];
  const skinTone = rng.pick(besideHair(fantasy && rng.chance(0.7) ? fantasy : SKIN_TONES));
  const hair = rng.pick(apart(HAIR_COLORS, "hairColor", keeps("skinTone") ? now("skinTone") : travels("skinTone", skinTone)));
  return {
    ...clothingScheme(rng),
    skinTone,
    hairColor: hair,
    hairHighlight: adjustHsl(hair, { saturation: 1.05, lightness: 1.38 }),
    hairTipColor: rng.chance(0.5) ? rng.pick(HAIR_COLORS) : adjustHsl(hair, { saturation: 1.2, lightness: 1.55 }),
    tailColor: hair,
    irisColor: rng.pick(IRIS_COLORS),
    heterochromiaColor: rng.pick(IRIS_COLORS),
    lipColor: rng.pick(LIP_COLORS),
    scleraTint: rng.pick(["#fffaf0", "#fffaf0", "#f2f5fa", "#fbeee2"]),
    eyeHighlightColor: "#fffaf0",
  };
}

function rolledWardrobe(schema, rng) {
  const name = rng.pick(Object.keys(WARDROBES));
  const { armour, ...pools } = WARDROBES[name];
  const byKey = Object.fromEntries(schema.map((descriptor) => [descriptor.key, descriptor]));
  const values = {};
  for (const [key, pool] of Object.entries(pools)) {
    const valid = pool.filter((option) => byKey[key]?.options?.includes(option));
    if (valid.length) values[key] = rng.pick(valid);
  }
  for (const key of ["chestArmor", "shoulderArmor", "legArmor"]) if (!armour) values[key] = "none";
  if (armour === "heavy") {
    values.shoulderArmor = rng.pick(["light", "heavy", "spiked"]);
    values.legArmor = rng.pick(["none", "greaves", "plates"]);
  }
  return values;
}

function rolledAnatomy(schema, rng) {
  const name = rng.pick(["chibi", "super-deformed", "anime-rpg", "anime-rpg", "standard-anime", "standard-anime", "tall-anime"]);
  const values = { proportionPreset: name };
  for (const { key, min, max } of schema) {
    const base = PROPORTION_PRESETS[name][key];
    if (!Number.isFinite(base)) continue;
    const reach = (max - min) * (key === "headBodyRatio" ? 0.06 : 0.17);
    values[key] = base + (rng.float(-1, 1) + rng.float(-1, 1)) * reach;
  }
  return values;
}

// Rolls the given parameters. `strength` is how far the design may travel:
// sliders and colours move that share of the way towards the rolled value and
// choices change with that probability.
export function rollCharacterValues(schema, current, { keys = null, locked = [], variations = {}, strength = 100, rng }) {
  const amount = Math.max(0, Math.min(100, Number(strength))) / 100;
  const result = { ...current };
  if (!amount) return result;
  const blocked = new Set(locked);
  const allowed = keys ? new Set(keys) : null;
  const wants = (key) => (!allowed || allowed.has(key)) && !blocked.has(key);
  // Every stream is independent, so locking one parameter never changes what
  // the others roll.
  const theme = rng.fork("theme");
  const wardrobe = theme.chance(0.82) ? rolledWardrobe(schema, rng.fork("wardrobe")) : {};
  const anatomy = rolledAnatomy(schema, rng.fork("anatomy"));
  const speciesDescriptor = schema.find((descriptor) => descriptor.key === "species");
  const species = speciesDescriptor && wants("species") ? pickWeighted(speciesDescriptor, rng.fork("value:species")) : current.species;
  const now = (key) => current[key] ?? schema.find((descriptor) => descriptor.key === key).default;
  const colors = rolledColors(rng.fork("colors"), species, {
    now,
    keeps: (key) => !wants(key),
    travels: (key, color) => mix(now(key), color, amount),
  });
  const planned = { ...wardrobe, ...anatomy, species };
  for (const descriptor of schema) {
    const { key, type } = descriptor;
    if (!wants(key) || key === "archetype") continue;
    const local = rng.fork(`value:${key}`);
    const before = current[key] ?? descriptor.default;
    let next = before;
    if (type === "range" || type === "number") {
      const target = variations[key] || !Number.isFinite(planned[key]) ? rollRange(descriptor, local, variations[key]) : planned[key];
      const step = descriptor.step || 1;
      next = Math.round((Number(before) + (target - Number(before)) * amount) / step) * step;
      next = Math.round(next * 1000) / 1000;
    } else if (type === "select") {
      if (local.chance(amount)) next = planned[key] ?? pickWeighted(descriptor, local);
    } else if (type === "boolean") {
      if (local.chance(amount)) next = local.chance(CHANCE[key] ?? 0.5);
    } else if (type === "color") {
      next = mix(before, colors[key] || descriptor.default, amount);
    }
    result[key] = coerceValue(descriptor, next);
  }
  return result;
}

// Playback, camera and rendering choices describe the output, not the person.
// A complete character roll leaves them alone.
const OUTPUT_KEYS = new Set([
  ...CHARACTER_COMPONENT_GROUPS.style, ...CHARACTER_COMPONENT_GROUPS.animation, "view", "facing", "archetype",
]);

export function rollCharacterDesign(schema, current, options) {
  const params = rollCharacterValues(schema, current, {
    ...options,
    keys: schema.map((descriptor) => descriptor.key).filter((key) => !OUTPUT_KEYS.has(key)),
  });
  return labelAnatomy(current, params, options.locked);
}

function labelAnatomy(before, params, locked = []) {
  const changed = CHARACTER_COMPONENT_GROUPS.anatomy.some((key) => key !== "proportionPreset" && before[key] !== params[key]);
  // Presets are descriptive labels. A component roll becomes custom so the
  // changed proportions are not silently overwritten by the preset name.
  if (changed && !locked.includes("proportionPreset") && params.proportionPreset) params.proportionPreset = "custom";
  return params;
}

function hashText(text) {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index++) hash = Math.imul(hash ^ text.charCodeAt(index), 0x01000193);
  return hash >>> 0;
}

export function randomizeCharacterComponent(config, schema, component, { seed = null, strength = null } = {}) {
  if (!schema?.length) throw new Error("The character schema is not available.");
  const keys = componentKeys(component);
  if (!keys && component !== "complete") throw new Error(`Unknown character component "${component}".`);
  // Without an explicit seed the roll depends on the current design, so asking
  // again moves on instead of returning the same answer.
  const rng = createRandom(
    seed ?? hashText(JSON.stringify(config.params)),
    `character-component:${component}:${config.seed}`,
  );
  const options = {
    locked: config.locked || [],
    variations: config.variations || {},
    strength: strength ?? config.variationStrength ?? 100,
  };
  if (component === "complete") {
    const nextSeed = rng.int(1, 4294967295);
    return {
      ...config,
      seed: nextSeed === config.seed ? nextSeed - 1 || 2 : nextSeed,
      params: rollCharacterDesign(schema, config.params, { ...options, rng: createRandom(nextSeed, "character-complete") }),
    };
  }
  const params = rollCharacterValues(schema, config.params, { ...options, keys, rng });
  return {
    ...config,
    params: component === "anatomy" ? labelAnatomy(config.params, params, options.locked) : params,
  };
}

export function componentForSection(section) {
  if (!section) return null;
  if (section === "face") return "face-and-eyes";
  return componentKeys(section) ? section : null;
}
