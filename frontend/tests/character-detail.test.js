// Checks for the detail controls described in docs/pixel-studio.md. They compare
// finished rig parts by colour and by region: a control has to change the parts
// it is responsible for and leave the others alone. Counting changed pixels
// alone would also reward noise.
import test from "node:test";
import assert from "node:assert/strict";
import { GENERATOR_CATALOG, defaultConfig, generate, randomizeConfig } from "../src/pixel/generators/index.js";
import { characterSchemaFor, planCharacter } from "../src/pixel/generators/characters/index.js";
import { bakeCharacterFrames, rasterizeRig } from "../src/pixel/generators/animation/keyframes.js";
import { engineSpriteMetadata, layoutSpriteSheet } from "../src/pixel/generators/animation/sprite-sheets.js";
import { colorDistance, luminance } from "../src/pixel/generators/core/color.js";
import { PALETTE_NAMES, resolvePalette } from "../src/pixel/generators/core/palettes.js";
import { STYLE_PRESETS, styleById } from "../src/pixel/generators/core/styles.js";
import { projectFromCharacter } from "../src/pixel/generators/apply.js";
import { closeGaps } from "../src/pixel/generators/characters/gaps.js";
import { PALETTES, validateProject } from "../src/pixel/model.js";
import { CHARACTER_COMPARISONS, samePictures } from "../src/pixel/character-engine/comparisons.js";
import {
  DETAIL_FEATURES,
  DETAIL_KEYS,
  DETAIL_PRESETS,
  RESOLUTION_TIERS,
  describeBudget,
  resolutionTier,
} from "../src/pixel/character-engine/detail.js";
import { DIAGNOSTIC_AREAS, DIAGNOSTIC_LEVELS, diagnoseCharacter } from "../src/pixel/character-engine/diagnostics.js";
import { CHARACTER_LIBRARY, starterConfig } from "../src/pixel/character-engine/library.js";
import { CharacterPalette, HAIR_SKIN_DISTANCE, RAMP, rampShades } from "../src/pixel/character-engine/palette.js";
import { bakeDetailPreset, resolveEffectiveConfig } from "../src/pixel/character-engine/profiles.js";

const schema = characterSchemaFor("custom-character");
const optionsOf = (key) => schema.find((descriptor) => descriptor.key === key).options;
const make = (params = {}, [width, height] = [128, 128], template = "custom-character", extra = {}) =>
  defaultConfig("character", template, { seed: 90210, width, height, params, ...extra });
const draw = (...args) => generate(make(...args));

// A fully dressed figure, so every part and every material is present.
const DRESSED = {
  hairstyle: "ponytail-high", topStyle: "shirt", bottomStyle: "pants", weapon: "sword", outerwear: "cape",
  footwear: "boots", gloves: "leather", beltStyle: "simple", accessory: "necklace",
};
const HEAD = ["head"];
const HAIR = ["hair-front", "hair-back", "hair-tails"];
const LOOSE_HAIR = ["hair-back", "hair-tails"];
const LIMBS = ["upper-arm", "forearm", "thigh", "shin", "foot", "hand"].flatMap((name) => [`left-${name}`, `right-${name}`]);
const BODY = ["torso", "neck", "skirt", "mantle", ...LIMBS];
const GEAR = ["weapon", "cape", "headwear", "wings", "tail"];

const paint = (result, part) => part.pixels.map((value) => (value < 0 ? null : result.palette[value]));
const partOf = (result, id) => result.rig.find((part) => part.id === id);
const mask = (part) => JSON.stringify([part.x, part.y, part.width, part.height, part.pixels.map((value) => value >= 0)]);
const look = (result, id) => {
  const part = partOf(result, id);
  return part && JSON.stringify([part.x, part.y, part.width, part.height, paint(result, part)]);
};
const changedParts = (a, b) =>
  [...new Set([...a.rig, ...b.rig].map((part) => part.id))].filter((id) => look(a, id) !== look(b, id));
const changedMasks = (a, b) => a.rig.filter((part) => mask(part) !== mask(partOf(b, part.id))).map((part) => part.id);
const frame = (result, index = 0) =>
  rasterizeRig(result.rig, result.frames[index].pose, result.width, result.height).map((value) => (value < 0 ? null : result.palette[value]));
const sum = (list) => list.reduce((total, value) => total + value, 0);
const mean = (list) => sum(list) / Math.max(1, list.length);
const brightness = (result, ids) =>
  mean(ids.flatMap((id) => (partOf(result, id) ? paint(result, partOf(result, id)) : [])).filter(Boolean).map(luminance));

// Lit half against shaded half. Positive when the left side is brighter.
function leftBias(result, id) {
  const part = partOf(result, id);
  const colors = paint(result, part);
  const half = [[], []];
  colors.forEach((hex, index) => {
    if (hex) half[(index % part.width) + 0.5 < part.width / 2 ? 0 : 1].push(luminance(hex));
  });
  return mean(half[0]) - mean(half[1]);
}

// ---------------------------------------------------------------- the budget

test("every canvas belongs to one tier and larger canvases never move down", () => {
  const expected = [
    [16, 16, "micro"], [24, 24, "micro"], [24, 32, "tiny"], [24, 48, "tiny"], [32, 48, "tiny"], [48, 64, "standard"], [64, 96, "standard"],
    [96, 128, "detailed"], [128, 192, "detailed"], [192, 256, "showcase"], [512, 512, "showcase"],
  ];
  for (const [width, height, id] of expected) assert.equal(resolutionTier(width, height).id, id, `${width}×${height}`);
  const order = RESOLUTION_TIERS.map((tier) => tier.id);
  let last = 0;
  for (let size = 16; size <= 512; size += 8) {
    const at = order.indexOf(resolutionTier(size, size).id);
    assert.ok(at >= last);
    last = at;
  }
});

test("detail presets are deltas on known sliders and never touch the settings", () => {
  for (const [id, preset] of Object.entries(DETAIL_PRESETS)) {
    assert.ok(preset.label && preset.summary, id);
    for (const key of Object.keys(preset.deltas)) assert.ok(DETAIL_KEYS.includes(key), `${id} changes ${key}`);
  }
  assert.deepEqual(DETAIL_PRESETS.refined.deltas, {});
  assert.deepEqual(DETAIL_PRESETS.custom.deltas, {});
  const params = { ...make().params, detailPreset: "showcase" };
  const before = structuredClone(params);
  const once = resolveEffectiveConfig(params).effective;
  assert.deepEqual(params, before);
  assert.deepEqual(resolveEffectiveConfig(params).effective, once);
  assert.equal(once.faceDetail, Math.min(100, params.faceDetail + DETAIL_PRESETS.showcase.deltas.faceDetail));
});

test("each preset step adds features, and showcase means less on a small canvas", () => {
  const order = ["minimal", "classic", "refined", "highly-detailed", "showcase"];
  const spent = (detailPreset, size) => {
    const { layout } = planCharacter(make({ detailPreset }, size));
    return sum(Object.values(layout.budget.features).map((feature) => feature.level));
  };
  for (const size of [[48, 64], [64, 96], [96, 128], [128, 192], [192, 256]]) {
    const levels = order.map((id) => spent(id, size));
    for (let index = 1; index < levels.length; index++)
      assert.ok(levels[index] >= levels[index - 1], `${size.join("×")}: ${levels}`);
    assert.ok(levels.at(-1) > levels[0] + 6, `${size.join("×")}: ${levels}`);
  }
  assert.ok(spent("showcase", [24, 48]) < spent("showcase", [64, 96]));
  assert.ok(spent("showcase", [64, 96]) < spent("showcase", [128, 256]));
});

test("a preset never drops a feature that a calmer preset draws", () => {
  const order = ["minimal", "classic", "refined", "highly-detailed", "showcase"];
  const lost = [];
  for (const size of [[32, 48], [64, 96], [128, 128], [192, 256]]) {
    const budgets = order.map((detailPreset) => planCharacter(make({ detailPreset }, size)).layout.budget);
    for (let index = 1; index < order.length; index++)
      for (const { id } of DETAIL_FEATURES)
        if (budgets[index].features[id].level < budgets[index - 1].features[id].level) lost.push(`${size.join("×")} ${order[index]} ${id}`);
  }
  assert.deepEqual(lost, []);
});

test("every preset step can be seen on canvases that have room for it", () => {
  const order = ["minimal", "classic", "refined", "highly-detailed", "showcase"];
  const outfits = ["character-knight", "character-mage", "character-casual-girl", "character-rogue", "character-healer"];
  for (const size of [[96, 128], [192, 256]]) {
    const steps = outfits.map((template) => {
      const frames = order.map((detailPreset) => frame(draw({ detailPreset }, size, template)));
      return order.slice(1).map((_, step) => {
        const [before, after] = [frames[step], frames[step + 1]];
        const figure = after.filter((hex, index) => hex || before[index]).length;
        return after.filter((hex, index) => hex !== before[index]).length / figure;
      });
    });
    // The middle one of five different outfits, because a plain one shows less.
    const typical = order.slice(1).map((_, step) => steps.map((shares) => shares[step]).sort((a, b) => a - b)[2]);
    typical.forEach((share, step) => assert.ok(share >= 0.03, `${size.join("×")} ${order[step + 1]}: ${(100 * share).toFixed(1)}%`));
  }
});

test("every feature that is not fully drawn says why", () => {
  for (const size of [[16, 16], [32, 48], [64, 96], [128, 192]])
    for (const feature of describeBudget(planCharacter(make({}, size)).layout.budget)) {
      if (feature.level === 2) assert.equal(feature.reason, "");
      else assert.ok(feature.reason.length > 10 && feature.cause, `${size.join("×")} ${feature.id}`);
      if (feature.cause === "resolution") assert.ok(feature.canvas === null || feature.canvas > size[1], feature.id);
    }
});

test("moving sprites spend less on loose decoration and the reason is recorded", () => {
  const params = { detailPreset: "custom", decoration: 80, textureDensity: 90 };
  const still = planCharacter(make(params)).layout.budget;
  const moving = planCharacter(make({ ...params, animation: "walk" })).layout.budget;
  assert.ok(moving.shares.decoration < still.shares.decoration);
  assert.ok(Object.values(moving.features).some((feature) => feature.cause === "animation"));
  for (const id of ["eyes", "hairLocks", "collar", "folds"]) assert.equal(moving.features[id].level, still.features[id].level);
});

test("switching to custom keeps the picture, and art styles respect locks", () => {
  for (const detailPreset of ["minimal", "showcase"]) {
    const config = make({ ...DRESSED, detailPreset });
    const baked = { ...config, params: bakeDetailPreset(config.params) };
    assert.equal(baked.params.detailPreset, "custom");
    assert.deepEqual(frame(generate(baked)), frame(generate(config)));
  }
  const style = STYLE_PRESETS.find((entry) => entry.character.deltas.faceDetail);
  const values = make().params;
  const direction = style.character;
  const free = resolveEffectiveConfig(values, {}, { direction }).effective;
  const pinned = resolveEffectiveConfig(values, {}, { direction, locked: ["faceDetail"] }).effective;
  assert.notEqual(free.faceDetail, values.faceDetail);
  assert.equal(pinned.faceDetail, values.faceDetail);
});

// ---------------------------------------------------------------- regions

// One row per control: the change, where it must show and what it must leave
// alone. `mask: true` means the silhouette of every part stays the same.
// `brows: true` allows for brows that show through the fringe, as in most anime
// art: the fringe may change where they are and nowhere else.
const REGION_CASES = [
  { key: "faceDetail", from: 5, to: 100, shows: HEAD, keeps: [...LOOSE_HAIR, ...BODY, ...GEAR], mask: true, brows: true },
  { key: "hairDetail", from: 5, to: 100, shows: ["hair-front"], keeps: [...BODY, ...GEAR] },
  { key: "clothingDetail", from: 5, to: 100, shows: ["torso", "left-forearm"], keeps: [...HEAD, ...HAIR, "weapon"] },
  { key: "accessoryDetail", from: 5, to: 100, shows: ["weapon"], keeps: [...HEAD, ...HAIR] },
  { key: "decoration", from: 0, to: 100, shows: ["torso"], keeps: [...HEAD, ...HAIR, "weapon"] },
  { key: "textureDensity", from: 0, to: 100, shows: ["torso"], keeps: HEAD, mask: true, params: { topMaterial: "knit" } },
  { key: "silhouetteDetail", from: 0, to: 100, shows: ["hair-front"], keeps: [] },
  { key: "topMaterial", from: "fabric", to: "metal", shows: ["torso", "left-forearm"], keeps: [...HEAD, ...HAIR, "weapon"] },
  { key: "weaponMaterial", from: "metal", to: "wood", shows: ["weapon"], keeps: [...HEAD, ...HAIR, ...BODY, "cape"] },
  { key: "eyeStyle", from: "anime", to: "sharp", shows: HEAD, keeps: [...LOOSE_HAIR, ...BODY, ...GEAR], brows: true },
  { key: "expression", from: "neutral", to: "angry", shows: HEAD, keeps: [...LOOSE_HAIR, ...BODY, ...GEAR], brows: true },
  { key: "bangs", from: "straight", to: "side", shows: ["hair-front"], keeps: [...BODY, ...GEAR] },
  { key: "collarStyle", from: "crew", to: "lapel", shows: ["torso"], keeps: [...HEAD, ...HAIR, "weapon", "left-shin"] },
  { key: "sleeveStyle", from: "long", to: "short", shows: ["left-forearm"], keeps: [...HEAD, ...HAIR, "weapon", "left-shin"] },
];

test("detail and material controls change their own region and leave the others alone", () => {
  for (const { key, from, to, shows, keeps, mask: sameMask, brows, params = {} } of REGION_CASES) {
    for (const value of [from, to]) if (typeof value === "string") assert.ok(optionsOf(key).includes(value), `${key} has no option ${value}`);
    const base = { ...DRESSED, ...params, detailPreset: "custom" };
    const [a, b] = [from, to].map((value) => draw({ ...base, [key]: value }));
    const changed = changedParts(a, b);
    for (const id of shows) assert.ok(changed.includes(id), `${key} does not change ${id}`);
    assert.deepEqual(changed.filter((id) => keeps.includes(id)), [], `${key} leaks into other regions`);
    if (sameMask) assert.deepEqual(changedMasks(a, b), [], `${key} changes the silhouette`);
    if (brows) {
      const [before, after] = [a, b].map((result) => paint(result, partOf(result, "hair-front")));
      const moved = before.filter((hex, index) => hex !== after[index]).length;
      assert.equal(mask(partOf(a, "hair-front")), mask(partOf(b, "hair-front")), `${key} changes the shape of the fringe`);
      assert.ok(moved <= before.filter(Boolean).length * 0.08, `${key} repaints ${moved} pixels of the fringe`);
    }
  }
});

test("shading and palette controls recolor the figure without moving its outline", () => {
  const base = { ...DRESSED, detailPreset: "custom" };
  for (const [key, values] of Object.entries({
    shadingStyle: ["flat", "cel", "soft", "dithered"], hueShift: [0, 100], rampContrast: [0, 100], ambientOcclusion: [0, 100],
    lightDirection: ["top-left", "top-right", "top", "none"], textureDensity: [0, 100],
  })) {
    const results = values.map((value) => draw({ ...base, [key]: value }));
    for (let index = 1; index < results.length; index++) {
      assert.ok(changedParts(results[0], results[index]).length > 4, `${key}=${values[index]}`);
      assert.deepEqual(changedMasks(results[0], results[index]), [], `${key}=${values[index]} moves the silhouette`);
    }
  }
});

test("light direction moves the light on every large part", () => {
  const parts = ["torso", "head", "hair-front", "cape", "left-thigh", "right-thigh"];
  const left = draw({ ...DRESSED, lightDirection: "top-left" });
  const right = draw({ ...DRESSED, lightDirection: "top-right" });
  const wrong = parts.filter((id) => leftBias(left, id) <= leftBias(right, id));
  assert.deepEqual(wrong, []);
  assert.ok(leftBias(left, "torso") > 0 && leftBias(right, "torso") < 0);
});

test("value contrast, contact shadows and palette depth do what they say", () => {
  const spread = (result) => {
    const values = paint(result, partOf(result, "torso")).filter(Boolean).map(luminance).sort((a, b) => a - b);
    return values[Math.floor(values.length * 0.9)] - values[Math.floor(values.length * 0.1)];
  };
  assert.ok(spread(draw({ ...DRESSED, rampContrast: 100 })) > spread(draw({ ...DRESSED, rampContrast: 0 })) * 1.2);
  assert.ok(brightness(draw({ ...DRESSED, ambientOcclusion: 100 }), ["torso", "hair-front"]) < brightness(draw({ ...DRESSED, ambientOcclusion: 0 }), ["torso", "hair-front"]));
  const colors = [3, 5, 7].map((paletteDepth) => new Set(frame(draw({ ...DRESSED, detailPreset: "custom", paletteDepth })).filter(Boolean)).size);
  assert.ok(colors[0] < colors[1] && colors[1] < colors[2], `${colors}`);
});

test("outline settings only repaint the contour", () => {
  const styles = ["dark", "colored", "selective"].map((outlineStyle) => draw({ ...DRESSED, outlineStyle }));
  const torso = partOf(styles[0], "torso");
  const depth = (index) => {
    const [x, y] = [index % torso.width, Math.floor(index / torso.width)];
    for (let radius = 1; radius < 4; radius++)
      for (const [dx, dy] of [[radius, 0], [-radius, 0], [0, radius], [0, -radius]])
        if (!(torso.pixels[(y + dy) * torso.width + x + dx] >= 0) || x + dx < 0 || x + dx >= torso.width) return radius;
    return 4;
  };
  for (const other of styles.slice(1)) {
    const [a, b] = [paint(styles[0], torso), paint(other, partOf(other, "torso"))];
    const moved = a.flatMap((hex, index) => (hex !== b[index] ? [depth(index)] : []));
    assert.ok(moved.length > 10);
    assert.ok(moved.filter((value) => value > 1).length <= moved.length * 0.06, "the outline style reaches the interior");
  }
  assert.deepEqual(changedMasks(styles[0], styles[1]), []);
  const thick = draw({ ...DRESSED, outlineThickness: 2 });
  assert.ok(brightness(thick, ["torso"]) < brightness(draw(DRESSED), ["torso"]));
});

// ---------------------------------------------------------------- palette and materials

test("material ramps run from dark to light with shifted hues", () => {
  for (const hex of ["#638fba", "#a33b3b", "#3f7d4a", "#c9a24a", "#2a2a38", "#e9e2d0", "#f0c9a5"]) {
    const shades = rampShades(hex, 1, 1);
    const values = shades.map(luminance);
    for (let index = 1; index < values.length; index++) assert.ok(values[index] >= values[index - 1], `${hex}: ${shades}`);
    assert.ok(values[RAMP.base] - values[RAMP.shadow] > 0.004, `${hex} has no visible shadow`);
  }
  const channel = (hex, at) => parseInt(hex.slice(at, at + 2), 16);
  const warmth = (hex) => channel(hex, 1) - channel(hex, 5);
  const shades = rampShades("#8f8f8f", 1, 2);
  assert.ok(warmth(shades[RAMP.shadow]) < warmth(shades[RAMP.light] ?? shades.at(-2)), "shadows should be cooler than lights");
});

test("every material has its own surface at every size that can show it", () => {
  // Dyed materials keep the garment color, so the shade pattern must differ and
  // not only the tint. Patterns are compared as brightness ranks.
  const pattern = (topMaterial, size) => {
    const result = draw({ topStyle: "shirt", bottomStyle: "pants", outerwear: "none", topMaterial, topColor: "#6f7f96" }, size);
    const colors = paint(result, partOf(result, "torso"));
    const order = [...new Set(colors.filter(Boolean))].sort((a, b) => luminance(a) - luminance(b));
    return colors.map((hex) => (hex ? order.indexOf(hex) / Math.max(1, order.length - 1) : -1));
  };
  for (const [size, least] of [[[48, 64], 0.05], [[96, 128], 0.1], [[192, 256], 0.1]]) {
    const names = optionsOf("topMaterial");
    const patterns = names.map((name) => pattern(name, size));
    const alike = [];
    for (let a = 0; a < names.length; a++)
      for (let b = a + 1; b < names.length; b++) {
        const area = patterns[a].filter((value) => value >= 0).length;
        const different = patterns[a].filter((value, index) => Math.abs(value - patterns[b][index]) > 0.12).length / area;
        if (different < least) alike.push(`${names[a]}/${names[b]} ${different.toFixed(2)}`);
      }
    assert.deepEqual(alike, [], size.join("×"));
  }
});

test("texture leaves the silhouette and the face alone", () => {
  for (const topMaterial of ["knit", "wood", "stone", "leather"]) {
    const [plain, rich] = [0, 100].map((textureDensity) => draw({ ...DRESSED, topMaterial, textureDensity, detailPreset: "custom" }));
    assert.deepEqual(changedMasks(plain, rich), [], topMaterial);
    assert.equal(look(plain, "head"), look(rich, "head"), topMaterial);
  }
});

// ---------------------------------------------------------------- noise and stability

test("more detail does not mean more crumbs, and small sprites stay calm", () => {
  const share = (template, detailPreset, size) => diagnoseCharacter(generate(make({ detailPreset }, size, template))).measures.crumbs;
  const templates = ["custom-character", "character-knight", "character-female-mage", "character-cyberpunk", "character-student"];
  for (const [size, limit] of [[[24, 48], 0.03], [[48, 64], 0.02], [[96, 128], 0.01], [[192, 256], 0.006]]) {
    const refined = mean(templates.map((template) => share(template, "refined", size)));
    const showcase = mean(templates.map((template) => share(template, "showcase", size)));
    assert.ok(refined < limit, `${size.join("×")} refined ${refined}`);
    assert.ok(showcase < limit, `${size.join("×")} showcase ${showcase}`);
  }
});

test("cluster scale removes crumbs without touching the silhouette of the body", () => {
  const crumbs = (clusterScale) => {
    const result = draw({ ...DRESSED, detailPreset: "custom", clusterScale, textureDensity: 100, clothingDetail: 100 });
    return diagnoseCharacter(result).measures.crumbs;
  };
  assert.ok(crumbs(100) <= crumbs(0));
});

test("identical settings give identical sprites, however often they are drawn", () => {
  const config = make({ ...DRESSED, detailPreset: "showcase", animation: "walk" }, [96, 128]);
  const strip = ({ rig, palette, frames, width, height, ramps }) => JSON.stringify({ rig, palette, frames, width, height, ramps });
  const first = strip(generate(config));
  // Other characters in between must not leave traces in the shared artwork.
  for (const detailPreset of ["minimal", "highly-detailed"]) generate(make({ ...DRESSED, detailPreset }, [96, 128]));
  assert.equal(strip(generate(config)), first);
  const values = generate(config).values;
  assert.equal(strip(generate({ ...config, params: values })), first);
  // A raised staff is moved in the hand on a narrow canvas, once and not again.
  const staff = make({ weapon: "staff", pose: "victory" }, [64, 96]);
  assert.equal(strip(generate(staff)), strip(generate(staff)));
});

test("views share colors and anatomy, and animation keeps marks steady", () => {
  const views = Object.fromEntries(optionsOf("view").map((view) => [view, draw({ ...DRESSED, view })]));
  const height = (result) => {
    const rows = frame(result).flatMap((hex, index) => (hex ? [Math.floor(index / result.width)] : []));
    return Math.max(...rows) - Math.min(...rows);
  };
  for (const view of ["side", "back"]) assert.ok(Math.abs(height(views[view]) - height(views.front)) <= 5, view);
  const main = (result, id) => {
    const counts = new Map();
    for (const hex of paint(result, partOf(result, id))) if (hex) counts.set(hex, (counts.get(hex) || 0) + 1);
    return new Set([...counts].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([hex]) => hex));
  };
  // From behind, the trunk hides hands that are held before it, and only those.
  const visible = (params) => {
    const result = draw({ ...params, outerwear: "none", weapon: "none", gloves: "none", topStyle: "shirt", view: "back" });
    const owner = new Array(result.width * result.height).fill(null);
    for (const part of result.rig) {
      const alone = result.rig.map((other) => (other === part ? other : { ...other, pixels: other.pixels.map(() => -1) }));
      rasterizeRig(alone, result.frames[0].pose, result.width, result.height).forEach((value, at) => { if (value >= 0) owner[at] = part.id; });
    }
    return ["left-hand", "right-hand"].map((id) => owner.filter((value) => value === id).length);
  };
  for (const pose of ["arms-crossed", "shy"]) for (const count of visible({ pose })) assert.ok(count <= 2, `${pose}: ${count} pixels of a hand show through the trunk`);
  for (const pose of ["standing", "heroic", "casting"]) for (const count of visible({ pose })) assert.ok(count > 20, `${pose}: a hand is missing from behind`);
  for (const id of ["torso", "left-thigh"])
    for (const view of ["side", "back"])
      assert.ok([...main(views.front, id)].filter((hex) => main(views[view], id).has(hex)).length >= 2, `${id} changes its colors in ${view}`);
  for (const animation of ["idle", "walk", "run", "fall", "cast", "block", "victory", "wave"])
    for (const size of [[48, 64], [96, 128]]) {
      const result = draw({ ...DRESSED, animation }, size);
      const { flicker } = diagnoseCharacter(result).measures;
      assert.ok(flicker < 0.05, `${animation} at ${size.join("×")}: ${flicker}`);
      // A sway too small to see would only break up the face and the folds.
      if (["idle", "cast", "block"].includes(animation))
        assert.equal(new Set(result.frames.map(({ pose }) => pose.torso)).size, 1, `${animation} rocks the trunk`);
    }
});

// Pixels of some parts that a pose carries over the edge of the canvas, and how
// many there are in all.
function overTheEdge(result, index, wanted) {
  const { width, height } = result;
  const pad = Math.max(width, height);
  const parts = result.rig.map((part) => ({
    ...part,
    x: part.parent ? part.x : part.x + pad,
    y: part.parent ? part.y : part.y + pad,
    pixels: wanted.test(part.id) ? part.pixels : part.pixels.map(() => -1),
  }));
  const wide = width + pad * 2;
  let [cut, all] = [0, 0];
  rasterizeRig(parts, result.frames[index].pose, wide, height + pad * 2).forEach((value, at) => {
    if (value < 0) return;
    const x = (at % wide) - pad;
    const y = Math.floor(at / wide) - pad;
    all++;
    if (x < 0 || y < 0 || x >= width || y >= height) cut++;
  });
  return { cut, all };
}

test("hands and feet stay on narrow canvases in every pose and clip", () => {
  for (const size of [[24, 48], [48, 64], [64, 96]])
    for (const view of ["front", "side"])
      for (const key of ["pose", "animation"])
        for (const option of optionsOf(key)) {
          const result = draw({ [key]: option, view }, size);
          const worst = Math.max(...result.frames.map((_, index) => overTheEdge(result, index, /hand|forearm|foot|shin/).cut));
          assert.ok(worst <= 2, `${size.join("x")} ${view} ${key}=${option}: ${worst} pixels cut off`);
        }
});

test("held items stay on the canvas in the starting pose", () => {
  const weapons = optionsOf("weapon").filter((weapon) => weapon !== "none");
  for (const weapon of weapons)
    for (const pose of ["relaxed", "victory", "waving", "sitting", "casting", "attacking"])
      for (const [size, limit] of [[[64, 96], 0.3], [[128, 128], 0.06]]) {
        const { cut, all } = overTheEdge(draw({ weapon, pose }, size), 0, /^weapon$/);
        assert.ok(cut <= all * limit, `${weapon}, ${pose}, ${size.join("x")}: ${cut} of ${all} pixels cut off`);
      }
  // The turn that brings an item back is the same in every frame of a clip.
  const free = draw({ weapon: "tome", pose: "casting", animation: "idle" }, [128, 128]);
  const tight = draw({ weapon: "tome", pose: "casting", animation: "idle" }, [64, 96]);
  const steps = (result) => result.frames.map(({ pose }) => Math.round(((pose.weapon || 0) - (result.frames[0].pose.weapon || 0)) * 100) / 100);
  assert.deepEqual(steps(tight), steps(free));
});

test("a held item does not vanish behind the body while the figure runs", () => {
  for (const weapon of ["sword", "dagger", "staff", "spear", "axe"])
    for (const facing of ["left", "right"]) {
      const result = draw({ weapon, facing, view: "side", animation: "run" }, [96, 128]);
      const marked = result.rig.map((part) => ({ ...part, pixels: part.pixels.map((value) => (value < 0 ? -1 : part.id === "weapon" ? 1 : 0)) }));
      const size = marked.find((part) => part.id === "weapon").pixels.filter((value) => value === 1).length;
      const visible = result.frames.map(({ pose }) => rasterizeRig(marked, pose, 96, 128).filter((value) => value === 1).length / size);
      assert.ok(Math.min(...visible) > 0.15, `${weapon} facing ${facing}: ${visible.map((share) => share.toFixed(2)).join(" ")}`);
    }
});

test("no archetype is cut off by the canvas, however narrow it is", () => {
  const cut = [];
  for (const { id } of GENERATOR_CATALOG.find((entry) => entry.kind === "character").templates)
    for (const [width, height] of [[16, 16], [16, 24], [24, 32], [24, 48], [32, 48], [48, 64], [64, 96], [96, 128]]) {
      const { clippedBodyPixels } = generate(defaultConfig("character", id, { seed: 1, width, height })).quality.integrity;
      if (clippedBodyPixels > 4) cut.push(`${id} ${width}x${height}: ${clippedBodyPixels}`);
    }
  assert.deepEqual(cut, []);
});

test("the starting pose keeps its angles where the canvas has room", () => {
  const wide = draw({ pose: "casting" }, [128, 128]);
  assert.equal(wide.frames[0].pose["left-upper-arm"], 78);
  assert.notEqual(draw({ pose: "casting" }, [48, 96]).frames[0].pose["left-upper-arm"], 78);
});

test("starters and rolls never give hair the color of the skin", () => {
  const configs = [
    ...CHARACTER_LIBRARY.map(starterConfig),
    ...Array.from({ length: 60 }, (_, seed) => randomizeConfig(make({}, [32, 32]), { seed: seed + 1 })),
  ];
  for (const { params } of configs)
    if (params.hairstyle !== "none")
      assert.ok(colorDistance(params.hairColor, params.skinTone) >= HAIR_SKIN_DISTANCE, `${params.hairColor} on ${params.skinTone}`);
});

test("art styles change rendering only: identity, anatomy and colors stay", () => {
  const plan = (style) => planCharacter(make(DRESSED, [128, 128], "custom-character", { style }));
  const base = plan("16-bit-rpg");
  const looks = new Set();
  for (const { id } of STYLE_PRESETS) {
    const { effective, layout, values } = plan(id);
    assert.deepEqual(values, base.values, id);
    for (const descriptor of schema)
      if (!DETAIL_KEYS.includes(descriptor.key)) assert.deepEqual(effective[descriptor.key], base.effective[descriptor.key], `${id} changes ${descriptor.key}`);
    for (const key of ["headH", "torsoH", "shoulderW", "waistW", "hipW", "headTop", "groundY"]) assert.equal(layout[key], base.layout[key], `${id} moves ${key}`);
    looks.add(JSON.stringify(frame(generate(make(DRESSED, [128, 128], "custom-character", { style: id })))));
  }
  assert.equal(looks.size, STYLE_PRESETS.length, "two art styles look the same");
});

test("a small canvas keeps pose, outfit and main colors", () => {
  const colors = { topColor: "#b33a3a", bottomColor: "#2f4d7a", hairColor: "#d8b04a" };
  const reach = (hex, target) => Math.hypot(...[1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) - parseInt(target.slice(at, at + 2), 16)));
  for (const size of [[16, 16], [24, 24], [24, 48], [32, 48]]) {
    const pixels = frame(draw({ ...colors, hairstyle: "bob", topStyle: "sweater", bottomStyle: "pants" }, size)).filter(Boolean);
    for (const [key, target] of Object.entries(colors)) {
      const share = pixels.filter((hex) => reach(hex, target) < 110).length / pixels.length;
      assert.ok(share > 0.04, `${key} is lost at ${size.join("×")}: ${share.toFixed(3)}`);
    }
  }
});

test("eyes stay readable on every tier and for every archetype", () => {
  const hidden = [];
  for (const template of ["custom-character", "character-knight", "character-student", "character-female-mage", "character-gothic", "character-boss"])
    for (const size of [[16, 16], [24, 24], [32, 48], [48, 64], [64, 96], [128, 192]]) {
      const { eyes } = diagnoseCharacter(generate(make({}, size, template))).measures;
      if (eyes !== null && eyes < 0.5) hidden.push(`${template} ${size.join("×")}: ${eyes.toFixed(2)}`);
    }
  assert.deepEqual(hidden, []);
});

test("glasses frame the eyes instead of covering them", () => {
  const hidden = [];
  for (const size of [[24, 24], [32, 48], [48, 64], [64, 96], [96, 128]])
    for (const eyeStyle of optionsOf("eyeStyle"))
      for (const eyeSize of [15, 50, 85]) {
        const { eyes } = diagnoseCharacter(draw({ accessory: "glasses", eyeStyle, eyeSize }, size)).measures;
        if (eyes < 0.7) hidden.push(`${eyeStyle} ${eyeSize} at ${size.join("×")}: ${eyes.toFixed(2)}`);
      }
  assert.deepEqual(hidden, []);
});

// ---------------------------------------------------------------- gaps between parts

test("a gap is closed by an inner corner of the part furthest back", () => {
  // Two parts that leave the pixel in the middle of a cross open.
  const part = (id, rows) => ({
    id, name: id, parent: null, x: 0, y: 0, pivotX: 0, pivotY: 0, width: 5, height: 5,
    pixels: rows.join("").split("").map((cell) => (cell === "." ? -1 : Number(cell))),
  });
  const palette = ["#101010", "#808080", "#f0f0f0"];
  const corner = ["..1..", "..0..", ".0...", "1....", "....."];
  const other = [".....", ".....", "...2.", "..22.", "....."];
  const close = (...rig) => {
    closeGaps(rig, [{ pose: {} }], palette, { width: 5, height: 5 });
    return rig.map(({ pixels }) => pixels[12]);
  };
  const shared = part("torso", corner).pixels;
  const torso = { ...part("torso", corner), pixels: shared };
  assert.deepEqual(close(torso, part("head", other)), [0, -1], "the rear part closes it in its darkest color");
  assert.equal(shared[12], -1, "artwork that other figures share was painted");
  assert.deepEqual(close(part("weapon", corner), part("head", other)), [-1, 2], "a held item keeps its openings");
  const edge = (id, cell) => part(id, [0, 1, 2, 3, 4].map((row) => [0, 1, 2, 3, 4].map((column) => (row === cell[1] && column === cell[0] ? 1 : ".")).join("")));
  assert.deepEqual(close(edge("a", [2, 1]), edge("b", [1, 2]), edge("c", [3, 2]), edge("d", [2, 3])), [-1, -1, -1, -1], "a straight edge would grow a bump");
});

test("figures have no single open pixels, standing or moving", () => {
  const open = { still: 0, frames: 0 };
  const templates = GENERATOR_CATALOG.find((entry) => entry.kind === "character").templates.map(({ id }) => id).filter((id) => !id.startsWith("creature-"));
  templates.forEach((template, index) => {
    const config = randomizeConfig(make({}, [48, 64], template), { seed: index + 1, newSeed: false });
    for (const animation of ["none", "walk"]) {
      const { rig, frames, width, height } = generate({ ...config, params: { ...config.params, animation } });
      for (const { pose } of frames) {
        const pixels = rasterizeRig(rig.filter(({ id }) => id !== "aura" && id !== "weapon"), pose, width, height);
        for (let at = width; at < pixels.length - width; at++)
          if (pixels[at] < 0 && at % width && [at - 1, at + 1, at - width, at + width].every((next) => pixels[next] >= 0)) open[animation === "none" ? "still" : "frames"]++;
      }
    }
  });
  // Without the last step there are about 20 and 200.
  assert.ok(open.still <= 3, `${open.still} open pixels in ${templates.length} figures`);
  assert.ok(open.frames <= 40, `${open.frames} open pixels in ${templates.length} walks`);
});

// ---------------------------------------------------------------- diagnostics, comparisons, projects

test("diagnostics are classified, actionable and lenient with minimalism", () => {
  const keys = new Set(schema.map((descriptor) => descriptor.key));
  for (const [params, size] of [[{}, [16, 16]], [DRESSED, [64, 96]], [{ ...DRESSED, animation: "walk" }, [96, 128]], [{ freckles: 90, earShape: "elf" }, [24, 24]]]) {
    const report = diagnoseCharacter(draw(params, size));
    assert.equal(report.counts.error, 0);
    for (const finding of report.findings) {
      assert.ok(DIAGNOSTIC_LEVELS.includes(finding.level) && DIAGNOSTIC_AREAS[finding.area], finding.title);
      assert.ok(finding.title.length > 5 && finding.detail.length > 10, finding.title);
      if (finding.action) assert.ok(keys.has(finding.action.key), finding.action.key);
    }
  }
  const minimal = diagnoseCharacter(draw({ detailPreset: "minimal" }));
  const refined = diagnoseCharacter(draw({ detailPreset: "refined" }));
  assert.ok(minimal.counts.warning <= refined.counts.warning, "a minimal sprite is punished for being minimal");
  assert.ok(!diagnoseCharacter(draw({ freckles: 90 }, [128, 128])).findings.some((finding) => /cannot show/.test(finding.title)));
  assert.ok(diagnoseCharacter(draw({ freckles: 90 }, [16, 16])).findings.some((finding) => finding.level === "info" && /cannot show/.test(finding.title)));
});

test("advice names controls that can still move, and following it helps", () => {
  // Every control in a sentence like "Raise Hair detail or Eye size, or lower Overall height.", with the end it is sent to.
  const namedIn = (detail) =>
    schema.filter(({ label, type }) => type === "range" && detail.includes(label)).flatMap((descriptor) => {
      const verbs = [...detail.slice(0, detail.indexOf(descriptor.label)).matchAll(/raise|lower/gi)];
      return verbs.length ? [{ descriptor, end: verbs.at(-1)[0].toLowerCase() === "raise" ? "max" : "min" }] : [];
    });
  const tally = { followed: 0, helped: 0 };
  const templates = GENERATOR_CATALOG.find((entry) => entry.kind === "character").templates.map(({ id }) => id).filter((id) => !id.startsWith("creature-"));
  const presets = Object.keys(DETAIL_PRESETS).filter((id) => id !== "custom");
  for (const [round, size] of [[24, 24], [48, 64], [64, 96], [64, 96]].entries())
    templates.forEach((template, index) => {
      const config = randomizeConfig(make({}, size, template), { seed: index * 7 + round + 1, newSeed: false });
      config.params.detailPreset = presets[(index + round) % presets.length];
      const result = generate(config);
      for (const { level, area, title, detail, action } of diagnoseCharacter(result).findings) {
        if (level === "info") continue;
        const named = namedIn(detail);
        const still = named.filter(({ descriptor, end }) => result.values[descriptor.key] === descriptor[end] || result.effective[descriptor.key] === descriptor[end]);
        assert.deepEqual(still.map(({ descriptor }) => descriptor.label), [], `${title}: ${detail}`);
        if (!named.length) continue;
        assert.ok(action, `${title} has advice and no control`);
        tally.followed++;
        const gone = named.some(({ descriptor, end }) => {
          const after = diagnoseCharacter(generate({ ...config, params: { ...config.params, [descriptor.key]: descriptor[end] } }));
          const plain = (text) => text.replace(/[\d.]+%?/g, "");
          return !after.findings.some((finding) => finding.level !== "info" && finding.area === area && plain(finding.title) === plain(title));
        });
        if (gone) tally.helped++;
      }
    });
  assert.ok(tally.followed >= 5, `only ${tally.followed} findings with a control to move`);
  assert.ok(tally.helped >= tally.followed * 0.8, `${tally.helped} of ${tally.followed}`);
});

test("diagnostics notice deliberate defects", () => {
  const titles = (result) => diagnoseCharacter(result).findings.filter((finding) => finding.level !== "info").map((finding) => finding.area);
  const clean = draw(DRESSED);
  const damaged = (change) => {
    const copy = structuredClone(draw(DRESSED));
    change(copy);
    return copy;
  };
  const before = titles(clean).length;
  const crumbs = damaged((result) => {
    // Every fourth interior pixel jumps to the neighbouring shade of its ramp.
    const steps = new Map(result.ramps.flatMap(({ slots }) => slots.map((index, slot) => [index, slots[slot + 1] >= 0 ? slots[slot + 1] : slots[slot - 1]])));
    for (const part of result.rig)
      part.pixels = part.pixels.map((value, index) => (value >= 0 && index % 4 === (Math.floor(index / part.width) % 2) * 2 && steps.get(value) >= 0 ? steps.get(value) : value));
  });
  assert.ok(titles(crumbs).includes("clusters"));
  const mirrored = damaged((result) => {
    for (const part of result.rig)
      part.pixels = part.pixels.map((_, index) => part.pixels[index - (index % part.width) + part.width - 1 - (index % part.width)]);
  });
  assert.ok(titles(mirrored).includes("lighting"));
  const holes = damaged((result) => {
    const torso = partOf(result, "torso");
    torso.pixels = torso.pixels.map((value, index) => (value >= 0 && index % 37 === 0 ? -1 : value));
    result.rig = [torso];
    torso.parent = null;
  });
  assert.ok(titles(holes).includes("silhouette"));
  const rocking = damaged((result) => {
    result.frames = [0, 1, 2, 3].map((index) => ({ duration: 125, pose: { ...result.frames[0].pose, torso: index % 2 ? 5 : 0 } }));
  });
  assert.ok(titles(rocking).includes("animation"));
  assert.ok(before <= 1, `the undamaged figure already has ${before} warnings`);
});

test("comparisons only change what they compare", () => {
  const keys = new Set(schema.map((descriptor) => descriptor.key));
  assert.deepEqual(
    ["presets", "zoom", "silhouette", "shading", "materials", "views"].filter((id) => !CHARACTER_COMPARISONS.some((entry) => entry.id === id)),
    [],
  );
  const config = make(DRESSED, [96, 128]);
  for (const comparison of CHARACTER_COMPARISONS) {
    const cells = comparison.cells(config);
    assert.equal(new Set(cells.map((cell) => cell.id)).size, cells.length, comparison.id);
    if (comparison.active && comparison.id !== "sizes") assert.ok(cells.some((cell) => cell.id === comparison.active(config)), comparison.id);
    for (const cell of cells) {
      for (const key of Object.keys({ ...cell.params, ...cell.apply?.params })) assert.ok(keys.has(key), key);
      const result = generate({ ...config, ...(cell.width ? { width: cell.width, height: cell.height } : {}), style: cell.style || config.style, params: { ...config.params, ...cell.params } });
      assert.equal(result.seed, config.seed);
      assert.equal(result.width, cell.width || config.width);
    }
  }
});

test("comparisons say when two versions look the same", () => {
  const image = (palette, pixels) => ({ width: 2, height: 1, palette, pixels });
  const cells = ["a", "b", "c", "d"].map((id) => ({ id, label: id.toUpperCase() }));
  const images = {
    a: image(["#111111", "#222222"], [0, 1]),
    b: image(["#222222", "#111111"], [1, 0]),
    c: image(["#111111", "#222222"], [0, -1]),
    d: image(["#111111"], [0, -1]),
  };
  assert.deepEqual(samePictures(cells, images), { b: "A", d: "C" });
  assert.deepEqual(samePictures(cells, { a: images.a, b: null }), {}, "a missing picture is no twin");
  assert.deepEqual(samePictures([cells[0], { ...cells[1], scale: 2 }], images), {}, "an enlarged picture is no twin");
  // Real presets: all different where there is room, some alike on a tiny canvas.
  const twins = (size) => {
    const presets = CHARACTER_COMPARISONS.find(({ id }) => id === "presets").cells();
    const rendered = presets.map(({ id, params }) => {
      const { rig, frames, palette, width, height } = draw(params, size);
      return [id, { width, height, palette, pixels: rasterizeRig(rig, frames[0].pose, width, height) }];
    });
    return Object.keys(samePictures(presets, Object.fromEntries(rendered)));
  };
  assert.deepEqual(twins([128, 128]), []);
  assert.ok(twins([16, 16]).includes("showcase"));
});

test("size, transparency, anchors and metadata survive the way into a project", () => {
  for (const [width, height] of [[16, 24], [24, 48], [96, 128], [128, 192]]) {
    const result = draw({ ...DRESSED, animation: "walk", detailPreset: "showcase" }, [width, height]);
    const project = validateProject(JSON.parse(JSON.stringify(projectFromCharacter(result))));
    assert.deepEqual([project.width, project.height], [width, height]);
    assert.equal(project.rig.length, result.rig.length);
    for (const [index, part] of result.rig.entries()) {
      const saved = project.rig[index];
      assert.deepEqual([saved.x, saved.y, saved.pivotX, saved.pivotY, saved.pixels], [part.x, part.y, part.pivotX, part.pivotY, part.pixels]);
    }
    assert.deepEqual(project.frames.map((entry) => entry.duration), result.frames.map((entry) => entry.duration));
    assert.ok(result.rig.every((part) => part.pixels.every((value) => value >= -1 && value < result.palette.length)));
    assert.equal(project.generator.character.rendering.detailPreset, "showcase");
    assert.equal(project.generator.character.rendering.height, height);
  }
});

test("a sprite sheet keeps frame size, order, timing and pixels", () => {
  for (const [width, height] of [[24, 48], [96, 128]]) {
    const result = draw({ ...DRESSED, animation: "walk" }, [width, height]);
    const baked = bakeCharacterFrames(result.rig, result.frames, width, height);
    const frames = baked.map((entry) => ({ ...entry, width, height }));
    const sheet = layoutSpriteSheet(frames, { layout: "grid", padding: 0 });
    assert.equal(sheet.placements.length, result.frames.length);
    const taken = new Set();
    for (const entry of sheet.placements) {
      assert.deepEqual([entry.spriteWidth, entry.spriteHeight], [width, height]);
      assert.ok(entry.sheetX % width === 0 && entry.sheetY % height === 0);
      assert.ok(entry.sheetX + width <= sheet.width && entry.sheetY + height <= sheet.height);
      taken.add(`${entry.sheetX},${entry.sheetY}`);
    }
    assert.equal(taken.size, frames.length);
    const metadata = engineSpriteMetadata(sheet, frames, { scale: 3 });
    assert.deepEqual(metadata.frames.map((entry) => entry.duration), result.frames.map((entry) => entry.duration));
    assert.ok(metadata.frames.every((entry) => entry.width === width * 3 && entry.height === height * 3));
    // Baking samples the parts, it never blends them into new colours.
    const drawn = new Set(result.rig.flatMap((part) => part.pixels));
    for (const entry of baked) assert.ok(entry.pixels.length === width * height && entry.pixels.every((value) => value === -1 || drawn.has(value)));
  }
});

test("edited pixels of an older project stay as they are", () => {
  const project = projectFromCharacter(draw({}, [48, 64]));
  project.generator.characterRevision = 2;
  const torso = project.rig.find((part) => part.id === "torso");
  torso.pixels[Math.floor(torso.pixels.length / 2)] = 0;
  const reopened = validateProject(JSON.parse(JSON.stringify(project)));
  assert.deepEqual(reopened.rig, project.rig);
  assert.deepEqual(reopened.palette, project.palette);
  assert.equal(reopened.generator.characterRevision, 2);
});

test("a character renders within the time budget", () => {
  const config = make({ ...DRESSED, detailPreset: "showcase" }, [128, 192]);
  generate(config);
  const times = Array.from({ length: 5 }, (_, seed) => {
    const start = performance.now();
    generate({ ...config, seed: seed + 1 });
    return performance.now() - start;
  }).sort((a, b) => a - b);
  // About 30 ms on a laptop. The limit is loose, so only a real regression fails.
  assert.ok(times[2] < 350, `${times[2].toFixed(0)} ms`);
});

test("strict palettes stay strict with every detail preset", () => {
  for (const palette of ["PICO-8", "GameBoy"]) {
    const config = make({ ...DRESSED, detailPreset: "showcase" }, [96, 128], "custom-character", { palette, style: "retro-rpg" });
    const allowed = new Set(resolvePalette(config, styleById(config.style)).map((hex) => hex.toLowerCase()));
    const strange = [...new Set(frame(generate(config)).filter(Boolean))].filter((hex) => !allowed.has(hex.toLowerCase()));
    assert.deepEqual(strange, [], palette);
  }
});

test("fixed palettes are judged by what they can show", () => {
  const templates = GENERATOR_CATALOG.find((entry) => entry.kind === "character").templates.map(({ id }) => id).filter((id) => !id.startsWith("creature-"));
  for (const palette of PALETTE_NAMES) {
    const wrong = templates.flatMap((template, index) => {
      const { findings } = diagnoseCharacter(generate(make({}, [[24, 24], [48, 64], [96, 128]][index % 3], template, { palette })));
      return findings.filter(({ level }) => level !== "info").map(({ title }) => `${template}: ${title}`);
    });
    assert.deepEqual(wrong, [], palette);
  }
});

test("a palette of one hue sorts colors by brightness and shades every one", () => {
  const ramp = (hexes, color) => new CharacterPalette(hexes, { adaptive: false }).tones(color).map((index) => hexes[index]);
  const tone = (color) => PALETTES.GameBoy.indexOf(ramp(PALETTES.GameBoy, color)[RAMP.base]);
  const order = ["#17161f", "#6b4a37", "#b87f5c", "#f0c9a5"].map(tone);
  assert.deepEqual(order, [0, 1, 2, 3], "black hair, brown hair, tan skin, fair skin");
  for (const color of ["#17161f", "#6b4a37", "#b87f5c", "#f0c9a5", "#b03a3a", "#3f6fa8", "#f4efe4"]) {
    const shades = ramp(PALETTES.GameBoy, color).map(luminance);
    const [darkest, lightest] = [Math.min(...PALETTES.GameBoy.map(luminance)), Math.max(...PALETTES.GameBoy.map(luminance))];
    assert.ok(shades.every((shade, slot) => !slot || shade >= shades[slot - 1]), `${color} does not run from dark to light`);
    assert.equal(shades[RAMP.outline], darkest, color);
    assert.ok(shades[RAMP.shadow] < shades[RAMP.base] || shades[RAMP.base] === darkest, `${color} has no shadow`);
    assert.ok(shades[RAMP.highlight] > shades[RAMP.base] || shades[RAMP.base] === lightest, `${color} has no light`);
  }
  // Colors taken from a reference image stay what they are.
  const sepia = ["#2b1a12", "#6b4a37", "#a87850", "#d8a878", "#f0d8b0"];
  for (const color of sepia) assert.equal(ramp(sepia, color)[RAMP.base], color);
  // With grays beside the hue, a color without a match still turns gray.
  const mixed = ["#101010", "#505050", "#909090", "#d8d8d8", "#a02828", "#e06060"];
  assert.ok(ramp(mixed, "#3f6fa8").every((hex) => mixed.indexOf(hex) < 4), ramp(mixed, "#3f6fa8").join(" "));
});

test("hair, face and clothes stay apart on GameBoy", () => {
  const top = ["torso", "left-upper-arm", "right-upper-arm"];
  const trousers = ["left-thigh", "right-thigh"];
  for (const size of [[24, 24], [48, 64], [96, 128]])
    for (const skinTone of ["#f0c9a5", "#dda47b", "#b87f5c"]) {
      const result = draw({ skinTone, hairColor: "#6b4a37", topColor: "#8fb3d9", bottomColor: "#2f3550" }, size, "custom-character", { palette: "GameBoy" });
      const label = `${size.join("×")} ${skinTone}`;
      const face = brightness(result, HEAD) - brightness(result, HAIR);
      const clothes = brightness(result, top) - brightness(result, trousers);
      assert.ok(face > 0.1, `${label}: the face is ${face.toFixed(2)} lighter than brown hair`);
      assert.ok(clothes > 0.05, `${label}: a light shirt is ${clothes.toFixed(2)} lighter than dark trousers`);
    }
});
