// Holds the parameter contract to its promises. The studio tells people from
// which size a control shows ("Shows from 64px"): the control has to change the
// finished frames at the stated size and must not already do so one size below.
// And every control has a region: it must change that and leave the rest alone.
import test from "node:test";
import assert from "node:assert/strict";
import { defaultConfig, generate } from "../src/pixel/generators/index.js";
import { characterSchemaFor } from "../src/pixel/generators/characters/index.js";
import { rasterizeRig } from "../src/pixel/generators/animation/keyframes.js";
import { parameterContract } from "../src/pixel/character-engine/contract.js";

const schema = characterSchemaFor("custom-character");
const SIZES = [16, 24, 32, 48, 64, 96, 128];

// Three different figures. A control counts as visible when most of them change.
const FIGURES = [
  [90210, { genderPresentation: "feminine", bodyFrame: "average", topStyle: "shirt", bottomStyle: "pants", outerwear: "none", hairstyle: "long-straight", weapon: "none" }],
  [7, { genderPresentation: "masculine", bodyFrame: "athletic", topStyle: "tunic", bottomStyle: "pants", outerwear: "none", hairstyle: "short-layered", weapon: "none", skinTone: "#c08a62" }],
  [1234, { genderPresentation: "feminine", bodyFrame: "slim", topStyle: "blouse", bottomStyle: "pleated-skirt", outerwear: "none", hairstyle: "ponytail-high", weapon: "none", hairColor: "#d9b26a" }],
];
// Controls that need something to work on.
const CONTEXT = {
  accessoryDetail: { weapon: "sword", accessory: "bag", headwear: "hat" },
  ambientOcclusion: { outerwear: "cape", beltStyle: "simple" },
  decoration: { topStyle: "robe", outerwear: "cape" },
  textureDensity: { topMaterial: "knit" },
};
// Recorded, or a shortcut that fills in other values before generation.
const EXEMPT = new Set(["archetype", "proportionPreset"]);

const satisfy = (rule, params) => {
  if (rule.any) return satisfy(rule.any[0], params);
  const { options } = schema.find((descriptor) => descriptor.key === rule.key);
  if (rule.is && !rule.is.includes(params[rule.key])) params[rule.key] = rule.is[0];
  if (rule.not && rule.not.includes(params[rule.key])) params[rule.key] = options.find((option) => !rule.not.includes(option) && option !== "auto");
  if (rule.above !== undefined && !(params[rule.key] > rule.above)) params[rule.key] = 80;
  return undefined;
};

const valuesOf = (entry) =>
  entry.key === "shadowDirection" ? [45, 225]
  : entry.type === "range" ? [entry.range[0], entry.range[1]]
  : entry.type === "boolean" ? [true, false]
  : entry.type === "color" ? ["#20c040", "#c02080"]
  : entry.options.filter((option) => option !== "custom");

function changes(entry, size, [seed, figure]) {
  const make = (params) => defaultConfig("character", "custom-character", { seed, width: size, height: size, params });
  const params = { ...make({ ...figure, ...CONTEXT[entry.key] }).params };
  for (const rule of entry.requires) satisfy(rule, params);
  let first = null;
  for (const value of valuesOf(entry)) {
    const result = generate(make({ ...params, [entry.key]: value }));
    // Colours instead of palette indices, because each result compacts its palette.
    const seen = JSON.stringify(result.frames.map(({ pose, duration }) => [duration, rasterizeRig(result.rig, pose, size, size).map((index) => (index < 0 ? 0 : result.palette[index]))]));
    if (first === null) first = seen;
    else if (seen !== first) return true;
  }
  return false;
}
const shows = (entry, size) => FIGURES.filter((figure) => changes(entry, size, figure)).length >= 2;

test("the stated sizes are canvas sizes the studio offers", () => {
  for (const { key, minResolution } of parameterContract(schema)) assert.ok(SIZES.includes(minResolution), `${key}: ${minResolution}`);
});

test("the main rendering controls are visible without opening advanced settings", () => {
  const main = [
    "detailPreset", "shadingStyle", "paletteDepth", "textureDensity", "outlineStyle", "lightDirection",
    "faceDetail", "hairDetail", "clothingDetail",
  ];
  for (const key of main) assert.equal(schema.find((descriptor) => descriptor.key === key)?.tier, "basic", key);
});

test("the figures and contexts of this file use options that exist", () => {
  for (const values of [...FIGURES.map(([, figure]) => figure), ...Object.values(CONTEXT)])
    for (const [key, value] of Object.entries(values)) {
      const descriptor = schema.find((entry) => entry.key === key);
      assert.ok(descriptor, key);
      if (descriptor.options) assert.ok(descriptor.options.includes(value), `${key}: ${value}`);
    }
});

// Split into parts, so a wrong size names the group it belongs to.
const groups = Object.groupBy(parameterContract(schema).filter(({ key }) => !EXEMPT.has(key)), ({ group }) => group);
for (const [group, entries] of Object.entries(groups))
  test(`every control shows from the size it promises: ${group}`, () => {
    const wrong = [];
    for (const entry of entries) {
      const at = SIZES.indexOf(entry.minResolution);
      if (!shows(entry, SIZES[at])) wrong.push(`${entry.key} promises ${SIZES[at]}px and shows nothing there`);
      else if (at && shows(entry, SIZES[at - 1])) wrong.push(`${entry.key} promises ${SIZES[at]}px and already shows at ${SIZES[at - 1]}px`);
    }
    assert.deepEqual(wrong, []);
  });

// ---------------------------------------------------------------- regions

const HAIR = ["hair-front", "hair-back", "hair-tails"];
const limbs = (...names) => names.flatMap((name) => [`left-${name}`, `right-${name}`]);
const ARMS = limbs("upper-arm", "forearm", "hand");
const LEGS = limbs("thigh", "shin", "foot");
const TRUNK = ["torso", "neck", "skirt", "mantle", "cape"];
const GEAR = ["weapon", "headwear", "wings", "tail", "aura", "accessory", "bag"];
const EVERYTHING = ["head", ...HAIR, ...TRUNK, ...ARMS, ...LEGS, ...GEAR];

// `shows`: at least one of these parts has to change. `keeps`: none of these
// may. Parts in neither list touch the region: hair shades the face, a wide
// collar covers the neck.
const REGIONS = {
  face: { shows: ["head", "hair-front"], keeps: [...TRUNK, ...ARMS, ...LEGS, ...GEAR] },
  hair: { shows: HAIR, keeps: [...TRUNK, ...ARMS, ...LEGS, ...GEAR] },
  clothing: { shows: [...TRUNK, ...ARMS, ...LEGS], keeps: ["head", ...HAIR, "weapon"] },
  gear: { shows: [...GEAR, "torso"], keeps: ["head", ...HAIR, ...LEGS, ...limbs("hand")] },
  arms: { shows: ARMS, keeps: ["head", ...HAIR, ...LEGS] },
  legs: { shows: LEGS, keeps: ["head", ...HAIR, ...ARMS] },
  build: { shows: [...TRUNK, ...ARMS, ...LEGS], keeps: ["head", "hair-front"] },
  headShape: { shows: ["head"], keeps: [...ARMS, ...LEGS] },
  skin: { shows: ["head", "neck"], keeps: [...HAIR, ...LEGS, "weapon", "cape"] },
  figure: { shows: EVERYTHING, keeps: [] },
};
const REGION_OF_GROUP = { face: "face", hair: "hair", clothing: "clothing", gear: "gear", profiles: "figure", shading: "figure", rig: "figure" };
const REGION_OF = {
  ...Object.fromEntries(["armLength", "armThickness", "leftArmLength", "rightArmLength", "leftArmThickness", "rightArmThickness", "handSize"].map((key) => [key, "arms"])),
  ...Object.fromEntries(["legThickness", "leftLegLength", "rightLegLength", "leftLegThickness", "rightLegThickness", "footSize", "stanceWidth"].map((key) => [key, "legs"])),
  ...Object.fromEntries(["neckLength", "neckWidth", "shoulderWidth", "shoulderSlope", "chestWidth", "waistWidth", "hipWidth", "torsoLength", "legLength", "limbProportion", "muscle", "softness"].map((key) => [key, "build"])),
  headWidth: "headShape",
  ...Object.fromEntries(["height", "headBodyRatio", "headSize", "headHeight", "detailPreset", "silhouetteDetail"].map((key) => [key, "figure"])),
  skinTone: "skin", faceDetail: "face", hairDetail: "hair", clothingDetail: "clothing", accessoryDetail: "gear", decoration: "clothing", textureDensity: "clothing",
};
// Parts a single control may change beside its region, each for a reason.
const REACHES = {
  accentColor: ["weapon", "hair-front"], // ribbons in the hair and on the grip
  headwear: ["head", ...HAIR, ...LEGS, ...limbs("hand")], // hair lies flat under a hat, and a tall one takes height from the figure
};
const MOTION = new Set(["pose", ...parameterContract(schema).filter(({ owner }) => owner === "animation").map(({ key }) => key)]);

const DRESSED = {
  genderPresentation: "feminine", bodyFrame: "average", hairstyle: "ponytail-high", topStyle: "shirt", bottomStyle: "pants",
  weapon: "sword", outerwear: "cape", footwear: "boots", gloves: "leather", beltStyle: "simple", accessory: "necklace",
};

// Where a neighbor moves, a part may close a single open pixel between the two.
// That corner is painted in one drawing and open in the other.
function closesGaps(a, b) {
  if (!a || !b || a.width !== b.width || a.colors.length !== b.colors.length) return false;
  const changed = a.colors.flatMap((color, index) => (color === b.colors[index] ? [] : [index]));
  return changed.length <= 2 && changed.every((index) => !a.colors[index] || !b.colors[index]);
}

// The parts whose pixels differ between any two values of a control, and those
// among them that differ by more than a closed gap. A part may move along with
// the one it hangs on, so its place is not compared.
function repainted(entry) {
  const make = (params) => defaultConfig("character", "custom-character", { seed: 90210, width: 96, height: 96, params });
  const params = { ...make({ ...DRESSED, ...CONTEXT[entry.key] }).params };
  for (const rule of entry.requires) satisfy(rule, params);
  const shots = valuesOf(entry).map((value) => {
    const { rig, palette } = generate(make({ ...params, [entry.key]: value }));
    return new Map(rig.map((part) => [part.id, { width: part.width, colors: part.pixels.map((index) => (index < 0 ? 0 : palette[index])) }]));
  });
  const changed = EVERYTHING.filter((id) => new Set(shots.map((shot) => JSON.stringify(shot.get(id)))).size > 1);
  return { changed, redrawn: changed.filter((id) => shots.some((shot) => shot.get(id) !== shots[0].get(id) && !closesGaps(shot.get(id), shots[0].get(id)))) };
}

for (const [group, entries] of Object.entries(Object.groupBy(parameterContract(schema).filter(({ key }) => !EXEMPT.has(key) && !MOTION.has(key)), ({ owner }) => owner)))
  test(`every control changes its own region and leaves the others alone: ${group}`, () => {
    const wrong = [];
    for (const entry of entries) {
      const region = REGIONS[REGION_OF[entry.key] || REGION_OF_GROUP[group]];
      assert.ok(region, `${entry.key} has no region`);
      const { changed, redrawn } = repainted(entry);
      if (!region.shows.some((id) => changed.includes(id))) wrong.push(`${entry.key} does not change its region`);
      const leaks = redrawn.filter((id) => region.keeps.includes(id) && !(REACHES[entry.key] || []).includes(id));
      if (leaks.length) wrong.push(`${entry.key} also changes ${leaks.join(", ")}`);
    }
    assert.deepEqual(wrong, []);
  });
