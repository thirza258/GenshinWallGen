// Original starter-character library: 110 deterministic designs split across
// the production categories requested by the design brief. Each starter is a
// complete parameter document; generating it produces the artwork, rig,
// palette and default animation procedurally and locally.
import { colorDistance } from "../generators/core/color.js";
import { hashString } from "../generators/core/seed.js";
import { archetypeById } from "./archetypes.js";
import { HAIR_SKIN_DISTANCE } from "./palette.js";
import { proportionPresetValues } from "../generators/characters/proportions.js";
import { defaultConfig, generate } from "../generators/index.js";

const MALE_NAMES = ["Alaric", "Cedric", "Rowan", "Kael", "Theo", "Lucien", "Dante", "Orion", "Felix", "Silas", "Adrian", "Rook", "Elias", "Gareth", "Leon", "Casper", "Dorian", "Ren", "Atlas", "Hugo"];
const FEMALE_NAMES = ["Lyra", "Seraphine", "Elowen", "Mira", "Aria", "Celeste", "Nova", "Iris", "Freya", "Selene", "Yuna", "Liora", "Astrid", "Rosalie", "Kaia", "Ember", "Sora", "Mirelle", "Tessa", "Aurelia"];
const ANDROGYNOUS_NAMES = ["Ash", "Wren", "Sage", "River", "Ariel", "Onyx", "Quinn", "Sable", "Jun", "Vesper"];
const CHIBI_NAMES = ["Pip", "Momo", "Taro", "Bumble", "Nori", "Peanut", "Coco", "Sprout", "Fizz", "Button", "Mochi", "Sunny", "Poppy", "Pebble", "Biscuit"];
const FANTASY_NAMES = ["Eldrin", "Maelis", "Thorne", "Ysolde", "Bran", "Calista", "Sorin", "Nimue", "Fen", "Isolde", "Vale", "Aeliana", "Corvus", "Mirena", "Peregrin", "Lunaria", "Garrick", "Sylva", "Orin", "Thessaly"];
const MODERN_NAMES = ["Mika", "Kaito", "Rin", "Yuki", "Haru", "Aki", "Sena", "Riku", "Nao", "Hana", "Jules", "Marlow", "Kai", "Robin", "Alex"];
const SPECIAL_NAMES = ["Nyx", "Zephyr", "Astra", "Eclipse", "Vespera", "Cinder", "Halcyon", "Morrow", "Static", "Lumen"];

const MALE_ARCHETYPES = ["young-knight", "rogue", "prince", "casual-guy", "knight", "battle-mage", "ranger", "assassin", "male-student", "scientist", "engineer", "adventurer", "mage", "noble", "archer", "mature-warrior", "merchant", "villain", "priestess", "custom"];
const FEMALE_ARCHETYPES = ["female-knight", "female-mage", "idol", "female-student", "healer", "archer", "casual-girl", "female-adventurer", "noble", "priestess", "engineer", "scientist", "battle-mage", "student", "gothic", "magical-girl", "assassin", "ranger", "companion", "elf"];
const ANDROGYNOUS_ARCHETYPES = ["noble", "aristocrat", "gothic", "elf", "angel", "demon", "magical-boy", "mage", "assassin", "custom"];
const CHIBI_ARCHETYPES = ["child-adventurer", "companion", "student", "mage", "ranger", "healer", "knight", "idol", "elf", "beastfolk", "angel", "villain", "engineer", "merchant", "custom"];
const FANTASY_ARCHETYPES = ["mage", "knight", "ranger", "healer", "noble", "elf", "beastfolk", "priestess", "young-knight", "battle-mage", "monster", "boss", "villain", "angel", "demon", "adventurer", "assassin", "archer", "merchant", "engineer"];
const MODERN_ARCHETYPES = ["student", "male-student", "scientist", "engineer", "idol", "casual-guy", "casual-girl", "cyberpunk", "female-student", "rogue", "assassin", "companion", "magical-girl", "npc", "custom"];
const SPECIAL_ARCHETYPES = ["robot", "boss", "villain", "magical-girl", "magical-boy", "demon", "angel", "cyberpunk", "gothic", "custom"];

const MALE_OUTFITS = ["adventurer-jacket", "jacket", "coat", "tunic", "armor", "shirt", "military", "blazer", "hoodie", "tracksuit", "suit", "vest", "overalls", "sci-fi", "cardigan", "gothic", "tank-top", "robe", "tabard", "custom"];
const FEMALE_OUTFITS = ["sailor-uniform", "blouse", "dress", "robe", "magical", "cardigan", "gothic", "jacket", "tunic", "layered-dress", "coat", "armor", "blazer", "sweater", "adventurer-jacket", "haori", "yukata", "sci-fi", "corset", "custom"];
const ANDROGYNOUS_OUTFITS = ["gothic", "suit", "robe", "jacket", "tunic", "armor", "magical", "military", "vest", "custom"];
const CHIBI_OUTFITS = ["tunic", "overalls", "dress", "hoodie", "sailor-uniform", "robe", "armor", "adventurer-jacket", "cardigan", "magical", "shirt", "coat", "yukata", "jacket", "custom"];
const FANTASY_OUTFITS = ["robe", "armor", "tunic", "adventurer-jacket", "coat", "jacket", "magical", "tabard", "gothic", "haori", "yukata", "military", "dress", "suit", "corset", "blazer", "sailor-uniform", "overalls", "vest", "custom"];
const MODERN_OUTFITS = ["hoodie", "jacket", "shirt", "sailor-uniform", "blazer", "cardigan", "tank-top", "tracksuit", "sci-fi", "blouse", "suit", "coat", "vest", "sweater", "custom"];
const SPECIAL_OUTFITS = ["armor", "gothic", "robe", "sci-fi", "magical", "suit", "jacket", "tabard", "corset", "custom"];

const HAIRSTYLES = ["short-layered", "side-swept", "textured", "wolf-cut", "medium-layered", "bob", "long-straight", "long-wavy", "ponytail-high", "twintails-long", "braids", "undercut", "curly", "ringlets", "ahoge", "asymmetrical", "bun", "spiky", "buzz", "ornamental"];
const BANGS = ["straight", "side", "middle", "curtain", "hime", "messy", "wispy"];
const HAIR_COLORS = ["#2f2b36", "#4b332a", "#6b4a37", "#a96c50", "#d4b06a", "#e5dcc8", "#d5869b", "#7a5c8f", "#4f6c8a", "#5d8c65", "#b74f4f", "#b8b4c6"];
const SKIN_TONES = ["#f6d9bd", "#f0c9a5", "#dda47b", "#b87f5c", "#94603f", "#6e442e"];
const EYE_COLORS = ["#5c86b8", "#5d8c65", "#8e6cc0", "#b56f9e", "#c9a24b", "#4b9fc2", "#d94f85", "#7c7c8a", "#b381e6", "#4fc2a6"];
const OUTFIT_COLORS = ["#5d7c95", "#53785b", "#75608f", "#a57c5b", "#8e3f52", "#3b4d7a", "#c5d0dc", "#d8a3b3", "#2b2232", "#f4ead7", "#46658f", "#5b3a2e"];
const BOTTOM_COLORS = ["#38445f", "#2c3548", "#4b332a", "#5b3a2e", "#17161f", "#5d6578", "#4d5d7a", "#40352d", "#31274a", "#4f5870"];
const ACCENTS = ["#d4a94f", "#c9584d", "#5f80b4", "#89aa75", "#b95162", "#64d6e8", "#f0d17b", "#aebccc", "#f2a7bd", "#e1b568"];
const METAL_COLORS = ["#aebccc", "#c5d0dc", "#8d9aab", "#5d6578", "#b9a15c", "#6f7f92"];
const ACCESSORIES = ["none", "necklace", "bag", "belt", "glasses", "earrings", "brooch", "headphones", "armband", "satchel", "none"];
const HEADWEAR = ["none", "none", "none", "cap", "beret", "hood", "hat", "crown", "tiara", "headband"];

const PLAN = [
  { category: "male", label: "Male", presentation: "masculine", names: MALE_NAMES, archetypes: MALE_ARCHETYPES, outfits: MALE_OUTFITS, palette: "Storybook", style: "16-bit-rpg" },
  { category: "female", label: "Female", presentation: "feminine", names: FEMALE_NAMES, archetypes: FEMALE_ARCHETYPES, outfits: FEMALE_OUTFITS, palette: "Storybook", style: "anime" },
  { category: "androgynous", label: "Androgynous", presentation: "androgynous", names: ANDROGYNOUS_NAMES, archetypes: ANDROGYNOUS_ARCHETYPES, outfits: ANDROGYNOUS_OUTFITS, palette: "Storybook", style: "high-detail" },
  { category: "chibi", label: "Chibi", presentation: "neutral", names: CHIBI_NAMES, archetypes: CHIBI_ARCHETYPES, outfits: CHIBI_OUTFITS, palette: "PICO-8", style: "anime", chibi: true },
  { category: "fantasy", label: "Fantasy", presentation: "neutral", names: FANTASY_NAMES, archetypes: FANTASY_ARCHETYPES, outfits: FANTASY_OUTFITS, palette: "Storybook", style: "16-bit-rpg" },
  { category: "modern", label: "Modern", presentation: "neutral", names: MODERN_NAMES, archetypes: MODERN_ARCHETYPES, outfits: MODERN_OUTFITS, palette: "Storybook", style: "anime" },
  { category: "special", label: "Special", presentation: "neutral", names: SPECIAL_NAMES, archetypes: SPECIAL_ARCHETYPES, outfits: SPECIAL_OUTFITS, palette: "Storybook", style: "high-detail" },
];

const slug = (value) =>
  value.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

// A preset is a full set of measurements. Storing only its name would leave
// the archetype's own proportions in place.
function applyProportions(params, name) {
  Object.assign(params, proportionPresetValues(name), { proportionPreset: name });
}

function makeStarter(plan, name, index) {
  const archetype = plan.archetypes[index % plan.archetypes.length] || "custom";
  const archetypeDefaults = archetypeById(archetype).defaults;
  const seed = hashString(`${plan.category}:${name}:${archetype}`);
  const other = (seed >>> 5) % 997;
  const skinTone = SKIN_TONES[(seed + index * 2) % SKIN_TONES.length];
  // Hair that would vanish against the skin takes the next swatch instead.
  let hair = (seed >>> 4) % HAIR_COLORS.length;
  while (colorDistance(HAIR_COLORS[hair], skinTone) < HAIR_SKIN_DISTANCE) hair = (hair + 1) % HAIR_COLORS.length;
  const params = {
    archetype,
    genderPresentation: plan.presentation,
    // A varied but coordinated palette: hue variation comes from the curated
    // swatches, while the archetype keeps its clothing and silhouette.
    skinTone,
    irisColor: EYE_COLORS[(seed >>> 3) % EYE_COLORS.length],
    accentColor: ACCENTS[(seed >>> 6) % ACCENTS.length],
    accessoryColor: ACCENTS[(seed >>> 9) % ACCENTS.length],
    hairColor: HAIR_COLORS[hair],
    hairHighlight: HAIR_COLORS[(seed >>> 8) % HAIR_COLORS.length],
    topColor: (archetypeDefaults.topMaterial === "metal" || ["armor", "tabard"].includes(archetypeDefaults.topStyle))
      ? METAL_COLORS[(seed >>> 10) % METAL_COLORS.length]
      : OUTFIT_COLORS[(seed >>> 7) % OUTFIT_COLORS.length],
    bottomColor: BOTTOM_COLORS[(seed >>> 12) % BOTTOM_COLORS.length],
    outerColor: OUTFIT_COLORS[(seed >>> 16) % OUTFIT_COLORS.length],
  };
  if (index % 3 === 0)
    params.hairstyle = HAIRSTYLES[(seed >>> 2) % HAIRSTYLES.length];
  if (index % 4 === 1) {
    params.bangs = BANGS[other % BANGS.length];
  }
  if (index % 7 === 4)
    params.topPattern = ["none", "stripes", "plaid", "dots", "checks"][(seed >>> 15) % 5];
  if (index % 5 === 2) {
    params.topStyle = plan.outfits[index % plan.outfits.length];
  }
  if (index % 6 === 3) {
    params.bottomStyle = ["pants", "skirt", "pleated-skirt", "shorts", "leggings"][(seed >>> 10) % 5];
  }
  if (index % 4 === 2) {
    params.outerwear = ["none", "cape", "cloak", "jacket", "shawl", "mantle"][(seed >>> 14) % 6];
  }
  if (index % 5 === 4)
    params.accessory = ACCESSORIES[(seed >>> 18) % ACCESSORIES.length];
  if (index % 7 === 5)
    params.headwear = HEADWEAR[(seed >>> 20) % HEADWEAR.length];
  if (index % 5 === 1)
    params.hairAccessory = ["none", "ribbon", "hairpin", "flower", "tiara", "ornament"][(seed >>> 22) % 6];
  params.hairAccessoryColor = ACCENTS[(seed >>> 24) % ACCENTS.length];
  if (index % 6 === 0)
    params.weapon = ["none", "sword", "staff", "bow", "shield", "spear", "dagger", "tome", "orb"][(seed >>> 26) % 9];
  if (index % 4 === 3)
    params.topMaterial = ["fabric", "leather", "silk", "knit"][(seed >>> 28) % 4];
  params.eyeStyle = ["anime", "large", "soft", "sharp", "hunter"][(seed >>> 1) % 5];
  params.expression = ["neutral", "happy", "confident", "determined", "sleepy"][(seed >>> 11) % 5];
  if (index % 3 === 2)
    params.pose = ["standing", "relaxed", "hand-on-hip", "heroic", "guard", "waving"][(seed >>> 19) % 6];
  if (index % 3 === 1)
    params.bodyFrame = ["average", "slim", "athletic", "stocky", "muscular"][(seed >>> 13) % 5];
  if (plan.chibi) {
    params.artStyle = "chibi";
    applyProportions(params, "chibi");
    params.headBodyRatio = 2.4 + (index % 4) * 0.15;
    params.ageCategory = index % 3 === 0 ? "child" : "teen";
    params.eyeSize = 76 + (index % 3) * 4;
  } else if (index % 6 === 0) {
    applyProportions(params, ["tall-anime", "standard-anime", "super-deformed"][(seed >>> 21) % 3]);
  }
  const id = `starter-${plan.category}-${String(index + 1).padStart(2, "0")}-${slug(name)}`;
  return {
    id,
    name,
    category: plan.category,
    categoryLabel: plan.label,
    archetype,
    presentation: params.genderPresentation || archetypeDefaults.genderPresentation,
    description: `${name} is an original ${plan.label.toLowerCase()} starter design built around the ${archetype} archetype. Every anatomy, face, hair, outfit and color value stays editable.`,
    tags: ["anime", "original", plan.category, archetype, params.hairstyle || archetypeDefaults.hairstyle, params.topStyle || archetypeDefaults.topStyle],
    seed: hashString(id),
    palette: plan.palette,
    style: plan.style,
    params,
  };
}
export const CHARACTER_LIBRARY = PLAN.flatMap((plan) =>
  plan.names.map((name, index) => makeStarter(plan, name, index)),
);

export const CHARACTER_LIBRARY_CATEGORIES = [
  { id: "all", label: "All starters" },
  ...PLAN.map((plan) => ({ id: plan.category, label: plan.label })),
];

export const CHARACTER_LIBRARY_COUNTS = Object.fromEntries(
  PLAN.map((plan) => [plan.category, plan.names.length]),
);

export function libraryEntryById(id) {
  return CHARACTER_LIBRARY.find((entry) => entry.id === id) || null;
}

export function filterCharacterLibrary({ category = "all", query = "" } = {}) {
  const words = query
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .split(/\s+/)
    .filter(Boolean);
  return CHARACTER_LIBRARY.filter((entry) => {
    if (category !== "all" && entry.category !== category) return false;
    const text = `${entry.name} ${entry.description} ${entry.tags.join(" ")} ${entry.archetype}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

export function starterConfig(entry, options = {}) {
  if (!entry) throw new Error("Choose a starter character.");
  return defaultConfig("character", `character-${entry.archetype}`, {
    seed: options.seed ?? entry.seed,
    width: options.width ?? 128,
    height: options.height ?? 128,
    palette: options.palette ?? entry.palette,
    style: options.style ?? entry.style,
    colorMode: options.colorMode ?? "indexed",
    params: { ...entry.params, ...(options.params || {}) },
  });
}

export function generateStarter(entry, options = {}) {
  return generate(starterConfig(entry, options));
}