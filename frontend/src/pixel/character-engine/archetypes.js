// Anime character archetypes. Archetypes are starting points, never gender
// restrictions: every value can be overridden in the Character Design Studio.
//
// Each entry combines metadata for the library/UI with complete generator
// defaults. Keep the ids stable: saved presets and templates reference them.

import { proportionPresetValues } from "../generators/characters/proportions.js";

const base = {
  genderPresentation: "neutral",
  bodyFrame: "average",
  neckWidth: 44,
  ageCategory: "young-adult",
  species: "human",
  skinTone: "#f0c9a5",
  artStyle: "anime",
  eyeStyle: "anime",
  eyeShape: "almond",
  eyeSize: 66,
  irisSize: 58,
  irisColor: "#5c86b8",
  expression: "neutral",
  faceShape: "oval",
  jawWidth: 48,
  chinLength: 48,
  cheeks: 55,
  eyebrowShape: "soft",
  hairstyle: "short-layered",
  hairLength: 42,
  hairVolume: 52,
  hairThickness: 50,
  hairColor: "#6b4a37",
  hairHighlight: "#a37754",
  hairTexture: "straight",
  bangs: "auto",
  sideHair: true,
  backHair: true,
  topStyle: "shirt",
  topColor: "#638fba",
  topMaterial: "fabric",
  bottomStyle: "pants",
  bottomColor: "#38445f",
  footwear: "boots",
  shoeColor: "#5b3a2e",
  outerwear: "none",
  outerColor: "#b95162",
  gloves: "none",
  socks: "none",
  headwear: "none",
  headwearColor: "#816594",
  accessory: "none",
  accessory2: "none",
  accessoryColor: "#e1b568",
  weapon: "none",
  wings: "none",
  tail: "none",
  aura: "none",
  lightDirection: "top-left",
  outlineStyle: "colored",
  outlineThickness: 1,
  detailLevel: 68,
  pose: "standing",
  animation: "none",
  fps: 8,
  interpolation: "stepped",
  view: "front",
};

// Build, proportions and stance carry most of a silhouette. Without them every
// archetype was the same mannequin in different clothes.
const STAGING = {
  adventurer: { bodyFrame: "athletic" },
  mage: { bodyFrame: "slim" },
  knight: { proportionPreset: "standard-anime" },
  student: { pose: "shy" },
  merchant: { pose: "hand-on-hip" },
  ranger: { proportionPreset: "standard-anime", bodyFrame: "athletic" },
  healer: { pose: "shy", bodyFrame: "slim" },
  noble: { proportionPreset: "standard-anime", bodyFrame: "slim", pose: "hand-on-hip" },
  villager: { pose: "relaxed" },
  archer: { proportionPreset: "standard-anime", bodyFrame: "slim" },
  assassin: { proportionPreset: "standard-anime", bodyFrame: "slim", pose: "guard" },
  scientist: { proportionPreset: "standard-anime", bodyFrame: "slim", pose: "arms-crossed" },
  engineer: { pose: "hand-on-hip" },
  monster: { pose: "heroic" },
  boss: { proportionPreset: "tall-anime", bodyFrame: "muscular" },
  companion: { proportionPreset: "super-deformed", pose: "waving" },
  npc: { bodyFrame: "stocky", pose: "relaxed" },
  "battle-mage": { pose: "casting" },
  "male-student": { proportionPreset: "standard-anime", pose: "relaxed" },
  rogue: { bodyFrame: "slim", pose: "guard" },
  prince: { proportionPreset: "tall-anime", pose: "hand-on-hip" },
  "casual-guy": { pose: "relaxed" },
  "female-knight": { proportionPreset: "standard-anime" },
  "female-student": { pose: "shy" },
  idol: { pose: "waving" },
  "female-adventurer": { bodyFrame: "athletic", pose: "hand-on-hip" },
  "casual-girl": { pose: "waving" },
  "child-adventurer": { pose: "heroic" },
  aristocrat: { proportionPreset: "tall-anime", bodyFrame: "slim", pose: "hand-on-hip" },
  gothic: { proportionPreset: "standard-anime", bodyFrame: "slim", pose: "arms-crossed" },
  cyberpunk: { proportionPreset: "standard-anime", pose: "hand-on-hip" },
  "magical-girl": { pose: "victory" },
  "magical-boy": { pose: "casting" },
  villain: { proportionPreset: "tall-anime", pose: "arms-crossed" },
  priestess: { proportionPreset: "standard-anime", pose: "shy" },
  demon: { proportionPreset: "standard-anime", bodyFrame: "athletic", pose: "heroic" },
  angel: { proportionPreset: "standard-anime", pose: "casting" },
  elf: { proportionPreset: "tall-anime", bodyFrame: "slim" },
  beastfolk: { proportionPreset: "super-deformed", bodyFrame: "athletic", pose: "guard" },
};

// One gold tint for every aura turned dark magic into campfires.
const AURA_COLORS = {
  sparkles: "#f2d27a", holy: "#f0d488", petals: "#f0a0bc", flames: "#f08a3c", electric: "#6fd0f0", dark: "#7a4fae",
};

// The presentation shown in the library is also the generated default, and the
// proportion preset contributes its complete set of measurements.
const define = (id, name, presentation, category, tags, description, details) => {
  const defaults = { ...STAGING[id], ...details };
  const proportions = proportionPresetValues(defaults.proportionPreset || "anime-rpg");
  return {
    id,
    name,
    presentation,
    category,
    tags: ["anime", "original", ...tags],
    description,
    defaults: {
      ...base,
      proportionPreset: "anime-rpg",
      ...proportions,
      genderPresentation: presentation,
      ...(AURA_COLORS[defaults.aura] ? { auraColor: AURA_COLORS[defaults.aura] } : {}),
      ...defaults,
      archetype: id,
    },
  };
};

export const CHARACTER_ARCHETYPES = [
  define("adventurer", "Adventurer", "neutral", "fantasy", ["rpg", "traveler"], "A practical traveler in a layered tunic, scarf and road-worn boots.", {
    topStyle: "adventurer-jacket", topColor: "#53785b", bottomStyle: "pants", bottomColor: "#6b4a37",
    outerwear: "cape", outerColor: "#b95162", accessory: "belt", scarf: "neckerchief", scarfColor: "#c9584d",
    hairstyle: "short-layered", hairColor: "#6b4a37", skinTone: "#dda47b", eyeSize: 66, weapon: "sword",
  }),
  define("mage", "Mage", "neutral", "fantasy", ["magic", "scholar"], "A robe-wearing spellcaster with a tall hat and luminous accents.", {
    topStyle: "robe", topColor: "#75608f", topMaterial: "silk", bottomStyle: "none", footwear: "shoes",
    headwear: "hat", headwearColor: "#554066", accessory: "necklace", hairstyle: "long-wavy", hairColor: "#d6d3dc",
    hairHighlight: "#f4f0ff", irisColor: "#8e6cc0", eyeSize: 68, weapon: "staff", aura: "sparkles", outerwear: "cloak", outerColor: "#463b63",
  }),
  define("knight", "Knight", "masculine", "fantasy", ["armor", "warrior"], "Polished plate, a blue cape and a sword built for front-line combat.", {
    bodyFrame: "athletic", topStyle: "armor", topColor: "#aebccc", topMaterial: "metal", bottomStyle: "pants",
    bottomColor: "#5d6578", footwear: "greaves", shoeColor: "#8d9aab", outerwear: "cape", outerColor: "#5f80b4",
    weapon: "sword", shoulderArmor: "heavy", chestArmor: "plate", legArmor: "greaves", hairstyle: "short-layered",
    hairColor: "#38323b", skinTone: "#b87f5c", shoulderWidth: 64, armThickness: 52, muscle: 58, eyeStyle: "sharp", eyeSize: 58,
  }),
  define("student", "Student", "feminine", "modern", ["school", "uniform"], "A crisp sailor uniform with a pleated skirt and neat bob.", {
    topStyle: "sailor-uniform", topColor: "#f7f2e7", bottomStyle: "pleated-skirt", bottomColor: "#38445f",
    footwear: "shoes", shoeColor: "#4a3540", collarStyle: "sailor", scarf: "neckerchief", scarfColor: "#b95162",
    hairstyle: "bob", hairColor: "#4b332a", hairHighlight: "#8b624a", eyeSize: 70, socks: "long", sockColor: "#f7f2e7",
    accessory: "bag", accessoryColor: "#6b4a37",
  }),
  define("merchant", "Merchant", "neutral", "fantasy", ["shop", "traveler"], "A warm coat, ledger satchel and sensible boots for market day.", {
    bodyFrame: "stocky", topStyle: "coat", topColor: "#a57c5b", bottomStyle: "pants", bottomColor: "#5b3a2e",
    footwear: "boots", headwear: "beret", headwearColor: "#6b4a37", accessory: "bag", hairstyle: "bun",
    hairColor: "#38323b", skinTone: "#dda47b", ageCategory: "adult", eyeSize: 58,
  }),
  define("ranger", "Ranger", "neutral", "fantasy", ["archer", "forest"], "A hooded woodland scout with a bow and a weatherproof cloak.", {
    topStyle: "tunic", topColor: "#354f45", bottomStyle: "pants", bottomColor: "#4b332a", footwear: "boots",
    outerwear: "cloak", outerColor: "#53785b", accessory: "belt", weapon: "bow", hairstyle: "ponytail-high",
    hairColor: "#6b4a37", skinTone: "#dda47b", species: "elf", earShape: "pointed", eyeStyle: "sharp", eyeSize: 62,
    headwear: "hood", headwearColor: "#354f45",
  }),
  define("healer", "Healer", "feminine", "fantasy", ["magic", "support"], "Ivory robes, a braided crown and a gentle green glow.", {
    topStyle: "robe", topColor: "#f4ead7", topMaterial: "silk", bottomStyle: "none", footwear: "sandals",
    accessory: "necklace", accessoryColor: "#d4a94f", hairstyle: "braids", hairColor: "#b77b4c",
    hairHighlight: "#e5b77f", scarf: "shawl", scarfColor: "#cfe0c3", aura: "holy", eyeSize: 68, blush: 34,
    irisColor: "#5d8c65",
  }),
  define("noble", "Noble", "androgynous", "fantasy", ["royal", "elegant"], "A plush violet coat, gold crown and immaculate cravat.", {
    topStyle: "suit", topColor: "#75608f", topPattern: "plaid", bottomStyle: "pants", bottomColor: "#38445f",
    footwear: "shoes", outerwear: "cape", outerColor: "#8e3f52", headwear: "crown", headwearColor: "#d4a94f",
    accessory: "brooch", accessoryColor: "#d4a94f", hairstyle: "long-straight", hairColor: "#2f2b36",
    eyeShape: "sharp", eyeStyle: "sharp", expression: "confident", collarStyle: "lapel", scarf: "neckerchief",
  }),
  define("villager", "Villager", "neutral", "fantasy", ["rpg", "cozy"], "Simple homespun clothes and a friendly, grounded silhouette.", {
    topStyle: "shirt", topColor: "#dcc39a", bottomStyle: "pants", bottomColor: "#6b4a37", footwear: "boots",
    hairstyle: "short-layered", hairColor: "#6b4a37", skinTone: "#dda47b", bodyFrame: "average", eyeSize: 58,
  }),
  define("archer", "Archer", "feminine", "fantasy", ["ranger", "bow"], "A focused forest archer with pointed ears and a fitted coat.", {
    topStyle: "jacket", topColor: "#41634d", bottomStyle: "pants", bottomColor: "#4b332a", footwear: "boots",
    outerwear: "cloak", outerColor: "#53785b", accessory: "belt", weapon: "bow", hairstyle: "ponytail-side",
    hairColor: "#b77b4c", hairHighlight: "#e5b77f", species: "elf", earShape: "pointed", irisColor: "#5d8c65", eyeStyle: "sharp",
  }),
  define("assassin", "Assassin", "androgynous", "fantasy", ["rogue", "stealth"], "A dark fitted coat, hood and twin blades that catch the light.", {
    topStyle: "gothic", topColor: "#252536", bottomStyle: "leggings", bottomColor: "#17161f", footwear: "boots",
    shoeColor: "#17161f", headwear: "hood", headwearColor: "#252536", accessory: "belt", weapon: "dagger",
    hairstyle: "undercut", hairColor: "#24202b", skinTone: "#b87f5c", eyeShape: "sharp", eyeStyle: "hunter",
    expression: "determined", collarStyle: "high", aura: "dark",
  }),
  define("scientist", "Scientist", "neutral", "modern", ["lab", "smart"], "A long white coat over a neat shirt, with analytical eyes.", {
    topStyle: "coat", topColor: "#f4f1e8", bottomStyle: "pants", bottomColor: "#38445f", footwear: "shoes",
    accessory: "glasses", accessoryColor: "#8d9aab", hairstyle: "bun", hairColor: "#6b6460",
    irisColor: "#4b9fc2", collarStyle: "shirt", expression: "confident",
  }),
  define("engineer", "Engineer", "feminine", "modern", ["builder", "tools"], "Work overalls, rolled sleeves and a tool satchel.", {
    topStyle: "overalls", topColor: "#53785b", bottomStyle: "pants", bottomColor: "#38445f", footwear: "boots",
    headwear: "cap", headwearColor: "#b95162", gloves: "fingerless", gloveColor: "#6b4a37", accessory: "bag",
    hairstyle: "side-swept", hairColor: "#38323b", skinTone: "#dda47b", sleeveStyle: "rolled",
  }),
  define("robot", "Automaton", "neutral", "special", ["sci-fi", "construct"], "A beautiful machine with porcelain panels and glowing eyes.", {
    topStyle: "sci-fi", topColor: "#b8c3cc", topMaterial: "metal", bottomStyle: "pants", bottomColor: "#5d6578",
    footwear: "greaves", shoeColor: "#8995a3", hairstyle: "none", skinTone: "#b8c3cc", irisColor: "#64d6e8",
    glowingEyes: true, animalPupil: "none", shoulderWidth: 58, chestArmor: "plate", aura: "electric", eyeStyle: "sharp",
  }),
  define("monster", "Monster", "masculine", "fantasy", ["beast", "villain"], "A broad, horned brawler with forest-green skin and a dragon tail.", {
    genderPresentation: "masculine", topStyle: "none", bottomStyle: "pants", bottomColor: "#4b332a", footwear: "none",
    species: "orc", skinTone: "#5d7d57", hairstyle: "spiky", hairColor: "#17161f", expression: "angry",
    faceShape: "square", jawWidth: 72, earShape: "pointed", tail: "dragon", tailColor: "#5d7d57", muscle: 74,
    bodyFrame: "muscular", shoulderWidth: 70, eyeStyle: "sharp", eyeSize: 54,
  }),
  define("boss", "Boss", "androgynous", "special", ["villain", "dragon"], "A towering dragon-blooded commander in blackened plate.", {
    topStyle: "armor", topColor: "#38323b", topMaterial: "metal", bottomStyle: "pants", bottomColor: "#17161f",
    footwear: "greaves", outerwear: "cape", outerColor: "#8e3f52", headwear: "crown", headwearColor: "#d4a94f",
    weapon: "sword", species: "dragon-like", skinTone: "#b87f5c", hairstyle: "long-flowing", hairColor: "#17161f",
    eyeshadowColor: "#8e3f52", makeup: 38, shoulderWidth: 70, muscle: 66, expression: "determined",
    shoulderArmor: "spiked", chestArmor: "plate", aura: "dark", eyeStyle: "hunter",
  }),
  define("companion", "Companion", "feminine", "special", ["cat", "cheerful"], "A bright cat-eared friend with twin tails and headphones.", {
    topStyle: "hoodie", topColor: "#75608f", bottomStyle: "shorts", bottomColor: "#38445f", footwear: "shoes",
    accessory: "headphones", accessoryColor: "#d4a94f", hairstyle: "twintails-short", hairColor: "#d5869b",
    hairHighlight: "#f0b8c6", species: "cat-like", tail: "cat", tailColor: "#d5869b", eyeSize: 72,
    irisColor: "#8e6cc0", expression: "happy",
  }),
  define("npc", "Villager NPC", "neutral", "modern", ["background", "cozy"], "A friendly face for towns, shops and side quests.", {
    topStyle: "shirt", topColor: "#dcc39a", bottomStyle: "pants", bottomColor: "#6b4a37", footwear: "shoes",
    hairstyle: "medium-layered", hairColor: "#b77b4c", skinTone: "#dda47b", eyeSize: 58,
  }),
  define("young-knight", "Young Knight", "masculine", "fantasy", ["knight", "youth"], "A lighter knight silhouette with polished training armor.", {
    bodyFrame: "athletic", ageCategory: "teen", topStyle: "armor", topColor: "#c5d0dc", topMaterial: "metal",
    bottomStyle: "pants", bottomColor: "#4f5870", footwear: "greaves", shoulderArmor: "light", chestArmor: "plate",
    outerwear: "cape", outerColor: "#6f93c5", hairstyle: "medium-layered", hairColor: "#7b5538",
    headBodyRatio: 4.8, eyeStyle: "anime", expression: "determined", weapon: "sword",
  }),
  define("battle-mage", "Battle Mage", "feminine", "fantasy", ["magic", "combat"], "A tailored battle robe with armored accents and a floating tome.", {
    bodyFrame: "athletic", topStyle: "magical", topColor: "#5f4a82", bottomStyle: "layered-skirt",
    bottomColor: "#31274a", footwear: "boots", outerwear: "mantle", outerColor: "#3d2f55", weapon: "tome",
    hairLength: 62, hairstyle: "long-wavy", hairColor: "#d8d2e4", hairHighlight: "#faf6ff",
    accessory: "necklace", irisColor: "#b381e6", aura: "sparkles", eyeStyle: "sharp",
  }),
  define("male-student", "Male Student", "masculine", "modern", ["school", "uniform"], "A relaxed school uniform with a loose blazer and messenger bag.", {
    topStyle: "blazer", topColor: "#38445f", bottomStyle: "pants", bottomColor: "#2c3548", footwear: "shoes",
    accessory: "bag", accessoryColor: "#6b4a37", hairstyle: "short-layered", hairColor: "#38323b",
    collarStyle: "shirt", expression: "neutral", eyeStyle: "anime",
  }),
  define("rogue", "Rogue", "masculine", "fantasy", ["stealth", "knife"], "A sharp-eyed duelist in a cropped leather coat.", {
    topStyle: "jacket", topColor: "#5b3a2e", topMaterial: "leather", bottomStyle: "pants", bottomColor: "#2f2724",
    footwear: "boots", accessory: "belt", weapon: "dagger", hairstyle: "wolf-cut", hairColor: "#b77b4c",
    skinTone: "#b87f5c", eyeStyle: "hunter", expression: "confident",
  }),
  define("prince", "Prince", "masculine", "fantasy", ["royal", "elegant"], "A formal royal coat with crisp lines and a small circlet.", {
    topStyle: "military", topColor: "#3b4d7a", bottomStyle: "pants", bottomColor: "#f4f1e8", footwear: "boots",
    outerwear: "cape", outerColor: "#8e3f52", headwear: "crown", headwearColor: "#d4a94f",
    hairstyle: "side-swept", hairColor: "#d4b06a", hairHighlight: "#f4de9d", expression: "confident",
    eyeStyle: "sharp", collarStyle: "high",
  }),
  define("casual-guy", "Casual Guy", "masculine", "modern", ["casual", "street"], "A soft hoodie, jeans and an easy-going stance.", {
    topStyle: "hoodie", topColor: "#5c7c95", bottomStyle: "pants", bottomColor: "#3a4456", footwear: "shoes",
    hairstyle: "textured", hairColor: "#4b332a", expression: "neutral", eyeStyle: "anime",
  }),
  define("female-mage", "Arcane Witch", "feminine", "fantasy", ["magic", "witch"], "A star-patterned robe, wide hat and sleek long hair.", {
    topStyle: "magical", topColor: "#5b3d76", bottomStyle: "layered-skirt", bottomColor: "#31274a",
    footwear: "boots", headwear: "hat", headwearColor: "#3d2f55", accessory: "necklace", weapon: "wand",
    hairstyle: "long-straight", hairColor: "#2f2b36", hairHighlight: "#6a5b7c", irisColor: "#e1b568",
    aura: "sparkles", eyeStyle: "anime", makeup: 28,
  }),
  define("female-knight", "Knight Captain", "feminine", "fantasy", ["armor", "commander"], "Fitted silver armor with a high collar and a commanding stance.", {
    bodyFrame: "athletic", topStyle: "armor", topColor: "#c5d0dc", topMaterial: "metal", bottomStyle: "pants",
    bottomColor: "#5d6578", footwear: "greaves", outerwear: "cape", outerColor: "#46658f", weapon: "spear",
    shoulderArmor: "light", chestArmor: "plate", hairstyle: "ponytail-high", hairColor: "#b77b4c",
    expression: "determined", eyeStyle: "sharp", eyeSize: 64,
  }),
  define("female-student", "Schoolgirl", "feminine", "modern", ["school", "uniform"], "A sailor uniform with a long skirt, ribbon and satchel.", {
    topStyle: "sailor-uniform", topColor: "#f7f2e7", bottomStyle: "pleated-skirt", bottomColor: "#4d5d7a",
    footwear: "shoes", collarStyle: "sailor", scarf: "neckerchief", scarfColor: "#c9584d", socks: "long",
    hairstyle: "twintails-long", hairColor: "#4b332a", hairHighlight: "#8b624a",
    hairAccessory: "ribbon", hairAccessoryColor: "#c9584d", accessory: "bag", eyeSize: 72,
  }),
  define("idol", "Idol", "feminine", "modern", ["stage", "pop"], "A stage-ready outfit with bright trim and bouncy twin tails.", {
    topStyle: "magical", topColor: "#f2a7bd", bottomStyle: "pleated-skirt", bottomColor: "#f4f1e8",
    footwear: "heels", shoeColor: "#f2a7bd", accessory: "earrings", accessoryColor: "#d4a94f",
    hairstyle: "twintails-curled", hairColor: "#e3a65c", hairHighlight: "#f7d699", irisColor: "#d94f85",
    expression: "happy", aura: "petals", makeup: 38, hairAccessory: "ribbon", hairAccessoryColor: "#f4f1e8",
  }),
  define("female-adventurer", "Trailblazer", "feminine", "fantasy", ["rpg", "traveler"], "A light travel coat, shorts and a satchel full of maps.", {
    topStyle: "adventurer-jacket", topColor: "#c58a52", bottomStyle: "shorts", bottomColor: "#5b3a2e",
    footwear: "boots", scarf: "neckerchief", scarfColor: "#5f80b4", accessory: "bag", hairstyle: "side-swept",
    hairColor: "#6b4a37", hairHighlight: "#a37754", eyeStyle: "anime", eyeSize: 68,
  }),
  define("casual-girl", "Casual Girl", "feminine", "modern", ["casual", "street"], "A soft cardigan, pleated skirt and comfortable shoes.", {
    topStyle: "cardigan", topColor: "#d8a3b3", bottomStyle: "pleated-skirt", bottomColor: "#4d5d7a",
    footwear: "shoes", hairstyle: "medium-layered", hairColor: "#4b332a", hairHighlight: "#8b624a",
    expression: "happy", eyeSize: 68,
  }),
  define("child-adventurer", "Little Adventurer", "neutral", "chibi", ["chibi", "kid"], "An oversized hat, tiny boots and a very brave face.", {
    ageCategory: "child", artStyle: "chibi", proportionPreset: "chibi",
    topStyle: "tunic", topColor: "#5d8c65", bottomStyle: "shorts", bottomColor: "#6b4a37", footwear: "boots",
    headwear: "sunhat", headwearColor: "#d9c48f", hairstyle: "ahoge", hairColor: "#b77b4c",
    expression: "happy", eyeSize: 82, cheeks: 72,
  }),
  define("mature-warrior", "Veteran Warrior", "masculine", "fantasy", ["warrior", "veteran"], "Broad shoulders, scarred armor and a calm, watchful gaze.", {
    ageCategory: "adult", bodyFrame: "muscular", topStyle: "armor", topColor: "#8d7a68", topMaterial: "metal",
    bottomStyle: "pants", bottomColor: "#40352d", footwear: "greaves", weapon: "axe", shoulderArmor: "heavy",
    chestArmor: "plate", outerwear: "cloak", outerColor: "#5d4332", hairstyle: "undercut", hairColor: "#77706b",
    facialHair: "beard", scars: 30, expression: "determined", eyeStyle: "sharp",
    shoulderWidth: 68, muscle: 66,
  }),
  define("aristocrat", "Aristocrat", "androgynous", "fantasy", ["royal", "elegant"], "A long embroidered coat, lace collar and refined silhouette.", {
    topStyle: "gothic", topColor: "#4a2f4f", bottomStyle: "pants", bottomColor: "#2a2130", footwear: "boots",
    outerwear: "cape", outerColor: "#7a3151", accessory: "brooch", accessoryColor: "#d4a94f",
    hairstyle: "long-flowing", hairColor: "#d8d2e4", hairHighlight: "#faf6ff", eyeStyle: "sharp",
    expression: "confident", makeup: 22, collarStyle: "high",
  }),
  define("gothic", "Gothic Noble", "androgynous", "special", ["gothic", "dark"], "Layered black lace, silver trim and a moody, elegant presence.", {
    topStyle: "gothic", topColor: "#2b2232", bottomStyle: "layered-skirt", bottomColor: "#1b1620",
    footwear: "boots", outerwear: "mantle", outerColor: "#4a2f4f", accessory: "necklace", accessoryColor: "#aebccc",
    hairstyle: "asymmetrical", hairColor: "#1b1620", hairHighlight: "#5b3d76", makeup: 42,
    eyeshadowColor: "#75608f", expression: "confident", eyeStyle: "sharp", aura: "dark",
  }),
  define("cyberpunk", "Cyber Runner", "neutral", "modern", ["cyberpunk", "sci-fi"], "A neon-trimmed jacket and augmented eyes in a rain-soaked city.", {
    topStyle: "sci-fi", topColor: "#252536", bottomStyle: "leggings", bottomColor: "#17161f",
    footwear: "boots", outerwear: "jacket", outerColor: "#243b4a", accessory: "headphones", accessoryColor: "#30d6d6",
    hairstyle: "undercut", hairColor: "#30d6d6", hairHighlight: "#8ff6ef", irisColor: "#ff4f9a",
    glowingEyes: true, eyeStyle: "hunter", aura: "electric", expression: "confident",
  }),
  define("magical-girl", "Magical Girl", "feminine", "special", ["magic", "transform"], "A ribboned magical outfit with a sparkling aura and bright eyes.", {
    topStyle: "magical", topColor: "#f2a7bd", bottomStyle: "pleated-skirt", bottomColor: "#f4f1e8",
    footwear: "boots", shoeColor: "#f2a7bd", hairAccessory: "tiara", hairAccessoryColor: "#f4de9d",
    accessory: "brooch", accessoryColor: "#f4de9d", hairstyle: "twintails-long", hairColor: "#f0c76a",
    hairHighlight: "#fff3c4", irisColor: "#d94f85", aura: "petals", weapon: "wand", expression: "determined",
  }),
  define("magical-boy", "Magical Boy", "masculine", "special", ["magic", "transform"], "A tailored magic coat with a luminous sigil and confident poise.", {
    topStyle: "magical", topColor: "#46658f", bottomStyle: "pants", bottomColor: "#f4f1e8",
    footwear: "boots", outerwear: "mantle", outerColor: "#2f4160", accessory: "brooch", accessoryColor: "#f4de9d",
    hairstyle: "side-swept", hairColor: "#4b332a", irisColor: "#64d6e8", aura: "holy", weapon: "orb",
    expression: "determined",
  }),
  define("villain", "Villain", "androgynous", "special", ["dark", "antagonist"], "A sharp silhouette, cold eyes and a cape that refuses to behave.", {
    topStyle: "gothic", topColor: "#2b2232", bottomStyle: "pants", bottomColor: "#17161f", footwear: "boots",
    outerwear: "cape", outerColor: "#6d1f36", headwear: "crown", headwearColor: "#aebccc",
    hairstyle: "long-straight", hairColor: "#d8d2e4", hairHighlight: "#faf6ff", expression: "confident",
    eyeStyle: "hunter", aura: "dark", makeup: 34, cheeks: 34, jawWidth: 58,
  }),
  define("priestess", "Priestess", "feminine", "fantasy", ["holy", "support"], "Layered ceremonial robes, a veil and a quiet golden glow.", {
    topStyle: "robe", topColor: "#f4ead7", topMaterial: "silk", bottomStyle: "none", footwear: "sandals",
    headwear: "tiara", headwearColor: "#d4a94f", accessory: "necklace", accessoryColor: "#d4a94f",
    hairstyle: "long-flowing", hairColor: "#d8d2e4", hairHighlight: "#faf6ff", aura: "holy",
    expression: "neutral", eyeStyle: "soft", eyeSize: 66, scarf: "shawl", scarfColor: "#f4f1e8",
  }),
  define("demon", "Demon", "neutral", "special", ["demon", "horned"], "Dark horns, glowing eyes and a red-lined coat.", {
    species: "demon-like", skinTone: "#d8a3a3", topStyle: "gothic", topColor: "#2b2232", bottomStyle: "pants",
    bottomColor: "#17161f", footwear: "boots", outerwear: "cape", outerColor: "#6d1f36", tail: "dragon",
    tailColor: "#6d1f36", irisColor: "#ff4f9a", glowingEyes: true, hairstyle: "long-flowing",
    hairColor: "#2b2232", expression: "confident", eyeStyle: "hunter", aura: "flames",
  }),
  define("angel", "Angel", "neutral", "special", ["divine", "winged"], "Soft white robes, feather wings and a halo of light.", {
    topStyle: "robe", topColor: "#f7f4ec", topMaterial: "silk", bottomStyle: "none", footwear: "sandals",
    wings: "feather", wingColor: "#f7f4ec", aura: "holy", hairstyle: "long-wavy", hairColor: "#f0c76a",
    hairHighlight: "#fff3c4", accessory: "necklace", accessoryColor: "#f4de9d", expression: "neutral",
    eyeStyle: "soft", eyeSize: 68,
  }),
  define("elf", "Elf", "androgynous", "fantasy", ["elf", "forest"], "An elegant forest dweller with pointed ears and moss-green robes.", {
    species: "elf", earShape: "pointed", topStyle: "tunic", topColor: "#5d8c65", bottomStyle: "pants",
    bottomColor: "#4b332a", footwear: "boots", outerwear: "cloak", outerColor: "#354f45",
    hairstyle: "long-straight", hairColor: "#e5dcc8", hairHighlight: "#faf6e4", irisColor: "#5d8c65",
    expression: "neutral", eyeStyle: "sharp",
  }),
  define("beastfolk", "Beastfolk", "neutral", "fantasy", ["beast", "ears"], "Warm fur tones, expressive animal ears and a curling tail.", {
    species: "fox-like", topStyle: "adventurer-jacket", topColor: "#b77b4c", bottomStyle: "shorts",
    bottomColor: "#5b3a2e", footwear: "boots", tail: "fox", tailColor: "#b77b4c", hairstyle: "textured",
    hairColor: "#b77b4c", hairHighlight: "#e5b77f", accessory: "belt", expression: "happy", eyeStyle: "anime",
  }),
  define("custom", "Custom Character", "neutral", "custom", ["custom"], "A neutral starting point with every design control unlocked.", {}),
];

export const ARCHETYPE_BY_ID = Object.fromEntries(
  CHARACTER_ARCHETYPES.map((archetype) => [archetype.id, archetype]),
);

export const ARCHETYPE_DEFAULTS = Object.fromEntries(
  CHARACTER_ARCHETYPES.map((archetype) => [archetype.id, archetype.defaults]),
);

export function archetypeById(id) {
  return ARCHETYPE_BY_ID[id] || ARCHETYPE_BY_ID.custom;
}

export const ARCHETYPE_IDS = CHARACTER_ARCHETYPES.map((archetype) => archetype.id);