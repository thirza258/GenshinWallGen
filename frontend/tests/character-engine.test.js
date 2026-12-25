import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  defaultConfig,
  generate,
} from "../src/pixel/generators/index.js";
import {
  CHARACTER_TEMPLATES,
  characterSchemaFor,
} from "../src/pixel/generators/characters/index.js";
import { CHARACTER_ARCHETYPES } from "../src/pixel/character-engine/archetypes.js";
import { PROPORTION_PRESETS } from "../src/pixel/generators/characters/proportions.js";
import { faceMetrics } from "../src/pixel/generators/characters/head-geometry.js";
import {
  HAIR_STYLE_DEFINITIONS,
  resolvedHairStyle,
} from "../src/pixel/generators/characters/hair-shape.js";
import {
  CHARACTER_COMPONENT_GROUPS,
  randomizeCharacterComponent,
} from "../src/pixel/character-engine/variation.js";
import { evaluateCharacterQuality } from "../src/pixel/character-engine/quality.js";
import {
  CHARACTER_LIBRARY,
  CHARACTER_LIBRARY_COUNTS,
  generateStarter,
  starterConfig,
} from "../src/pixel/character-engine/library.js";
import {
  CHARACTER_DEFINITION_VERSION,
  characterDefinition,
  definitionToConfigParams,
} from "../src/pixel/character-engine/definition.js";
import {
  applyCharacterTraitsToConfig,
  extractCharacterTraits,
} from "../src/pixel/character-engine/reference.js";
import { pixelizeReference } from "../src/pixel/generators/reference.js";
import { rasterizeRig } from "../src/pixel/generators/animation/keyframes.js";
import { crossover, createIndividual, mutate } from "../src/pixel/generators/core/genetic.js";
import { createRandom } from "../src/pixel/generators/core/seed.js";
import {
  bakePuppetToSprite,
  projectFromCharacter,
} from "../src/pixel/generators/apply.js";
import { validateProject } from "../src/pixel/model.js";

const make = (template = "custom-character", extra = {}) =>
  defaultConfig("character", template, {
    seed: 204812,
    width: 64,
    height: 64,
    palette: "Storybook",
    style: "16-bit-rpg",
    ...extra,
  });

const bake = (result) =>
  rasterizeRig(result.rig, result.frames[0].pose, result.width, result.height, {
    pixelSnap: true,
  });

const hashPixels = (pixels) => {
  let hash = 0x811c9dc5;
  for (const value of pixels) {
    hash ^= value + 1;
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
};

test("every archetype generates a valid character at 64 and 128", () => {
  assert.ok(CHARACTER_ARCHETYPES.length >= 40);
  for (const archetype of CHARACTER_ARCHETYPES) {
    for (const size of [64, 128]) {
      const result = generate(make(`character-${archetype.id}`, { width: size, height: size }));
      assert.equal(result.templateVersion, 2, archetype.id);
      assert.ok(result.quality.passed, `${archetype.id}: ${result.quality.errors.join(", ")}`);
      assert.ok(result.rig.length >= 16 && result.rig.length <= 32, archetype.id);
      assert.ok(result.rig.some((part) => part.id === "neck"), archetype.id);
      const project = projectFromCharacter(result);
      assert.doesNotThrow(() => validateProject(project), archetype.id);
      assert.equal(project.generator.characterVersion, 2);
      assert.equal(project.generator.character?.version, CHARACTER_DEFINITION_VERSION);
    }
  }
});

test("100 characters across presentations and archetypes remain coherent", () => {
  const presentations = ["feminine", "masculine", "androgynous", "neutral", "nonbinary"];
  for (let index = 0; index < 100; index++) {
    const template = CHARACTER_TEMPLATES[index % CHARACTER_TEMPLATES.length];
    const result = generate(
      make(template.id, {
        seed: 7000 + index,
        width: 48,
        height: 48,
        params: {
          genderPresentation: presentations[index % presentations.length],
          expression: ["neutral", "happy", "confident", "determined", "sad"][index % 5],
        },
      }),
    );
    assert.ok(result.quality.passed, `${template.id} #${index}`);
    assert.ok(result.quality.overall >= 55, `${template.id} #${index} score ${result.quality.overall}`);
    assert.ok(result.rig.every((part) => part.pixels.every((value) => value >= -1 && value < result.palette.length)));
  }
});

test("presentation creates meaningful silhouette differences without restricting options", () => {
  const base = { genderPresentation: "neutral", presentationStrength: 100, bodyFrame: "average", headWidth: 55, headHeight: 52 };
  const feminine = generate(make("custom-character", { params: { ...base, genderPresentation: "feminine" } }));
  const masculine = generate(make("custom-character", { params: { ...base, genderPresentation: "masculine" } }));
  const androgynous = generate(make("custom-character", { params: { ...base, genderPresentation: "androgynous" } }));
  assert.ok(masculine.layout.shoulderW > feminine.layout.shoulderW);
  assert.ok(feminine.layout.hipW > masculine.layout.hipW);
  assert.ok(Math.abs(androgynous.layout.shoulderW - masculine.layout.shoulderW) > 0.01);
  for (const result of [feminine, masculine, androgynous]) assert.ok(result.quality.passed);
  // Presentation is only a bias: explicit anatomy values still win.
  const explicit = generate(make("custom-character", {
    params: { ...base, genderPresentation: "feminine", bodyFrame: "custom", shoulderWidth: 100, hipWidth: 5 },
  }));
  assert.ok(explicit.layout.shoulderW > explicit.layout.hipW);
});

test("anatomy presets create coherent, configurable head-to-body ratios", () => {
  const chibi = generate(make("custom-character", {
    params: { proportionPreset: "chibi", headBodyRatio: 2.7, headWidth: 64 },
  }));
  const tall = generate(make("custom-character", {
    params: { proportionPreset: "tall-anime", headBodyRatio: 7.6, headWidth: 48 },
  }));
  assert.ok(chibi.layout.bodyHeads < tall.layout.bodyHeads);
  assert.ok(chibi.layout.headH > tall.layout.headH);
  assert.ok(chibi.layout.headRatioActual > tall.layout.headRatioActual);
  for (const [name, preset] of Object.entries(PROPORTION_PRESETS)) {
    const result = generate(make("custom-character", {
      params: { ...preset, proportionPreset: name, headBodyRatio: preset.headBodyRatio },
    }));
    assert.ok(result.quality.passed, name);
    assert.ok(Math.abs(result.layout.bodyHeads - preset.headBodyRatio) < 0.001, name);
  }
  const wide = generate(make("custom-character", {
    params: { shoulderWidth: 95, hipWidth: 95, headWidth: 50 },
  }));
  const narrow = generate(make("custom-character", {
    params: { shoulderWidth: 5, hipWidth: 5, headWidth: 50 },
  }));
  assert.ok(wide.rig.find((part) => part.id === "torso").width > narrow.rig.find((part) => part.id === "torso").width);
});

test("every anime eye style and expression stays inside the face", () => {
  const eyeStyles = ["anime", "large", "round", "narrow", "sharp", "droopy", "happy", "sleepy", "hunter", "soft"];
  const expressions = ["neutral", "happy", "sad", "angry", "surprised", "embarrassed", "confident", "sleepy", "tired", "determined", "crying", "smug"];
  const hashes = new Set();
  for (const eyeStyle of eyeStyles) {
    for (const expression of expressions) {
      const result = generate(make("custom-character", {
        params: { eyeStyle, expression, eyeSize: 82, irisSize: 65 },
      }));
      const metrics = faceMetrics(result.layout, result.values);
      assert.ok(metrics.eyeXs[0] > 0 && metrics.eyeXs[1] < metrics.width - 1, `${eyeStyle}/${expression}`);
      assert.ok(metrics.eyeY > metrics.top && metrics.eyeY < metrics.top + metrics.rows, `${eyeStyle}/${expression}`);
      assert.ok(metrics.eyeW >= 1 && metrics.eyeH >= 1, `${eyeStyle}/${expression}`);
      const head = result.rig.find((part) => part.id === "head");
      assert.ok(head.pixels.every((value) => value >= -1 && value < result.palette.length));
      hashes.add(hashPixels(head.pixels));
    }
  }
  assert.ok(hashes.size > 30, "eye styles and expressions should produce distinct faces");
  const hetero = generate(make("custom-character", {
    params: { heterochromia: true, irisColor: "#5c86b8", heterochromiaColor: "#d94f85" },
  }));
  assert.ok(hetero.quality.passed);
});

test("all hairstyle categories produce distinct valid silhouettes", () => {
  const hashes = new Set();
  for (const style of Object.keys(HAIR_STYLE_DEFINITIONS)) {
    const result = generate(make("custom-character", {
      params: { hairstyle: style, hairLength: 72, hairVolume: 62 },
    }));
    assert.ok(result.quality.passed, style);
    assert.equal(resolvedHairStyle(result.values).id, style);
    const hair = result.rig.filter((part) => part.id.startsWith("hair-"));
    if (style !== "none") assert.ok(hair.length >= 1, style);
    hashes.add(hashPixels(hair.flatMap((part) => part.pixels)));
  }
  assert.ok(hashes.size >= Object.keys(HAIR_STYLE_DEFINITIONS).length - 2);
  const bald = generate(make("custom-character", {
    params: { hairstyle: "none", facialHair: "none", headwear: "none" },
  }));
  assert.equal(bald.rig.filter((part) => part.id.startsWith("hair-")).length, 0);
  assert.ok(bald.quality.passed);
});

test("clothing families and layered garment components remain valid", () => {
  const tops = ["shirt", "sailor-uniform", "sweater", "dress", "armor", "robe", "hoodie", "coat", "overalls", "jacket", "tunic", "vest", "blazer", "tracksuit", "yukata", "suit", "cardigan", "blouse", "tank-top", "corset", "tabard", "haori", "military", "gothic", "sci-fi", "magical", "adventurer-jacket", "layered-dress", "none"];
  const bottoms = ["pants", "skirt", "pleated-skirt", "layered-skirt", "shorts", "leggings", "harem-pants", "greaves", "none"];
  const outers = ["none", "cape", "cloak", "jacket", "coat", "shawl", "mantle", "haori"];
  const collars = ["crew", "v-neck", "lapel", "sailor", "high", "turtleneck", "open", "none"];
  tops.forEach((topStyle, index) => {
    const result = generate(make("custom-character", {
      params: {
        topStyle,
        bottomStyle: bottoms[index % bottoms.length],
        outerwear: outers[index % outers.length],
        collarStyle: collars[index % collars.length],
        sleeveStyle: ["auto", "short", "long", "puff", "bell", "rolled"][index % 6],
        fit: ["fitted", "regular", "loose", "oversized"][index % 4],
        chestArmor: index % 3 === 0 ? "plate" : "none",
        shoulderArmor: index % 4 === 0 ? "light" : "none",
        legArmor: index % 5 === 0 ? "greaves" : "none",
      },
    }));
    assert.ok(result.quality.passed, topStyle);
    assert.doesNotThrow(() => validateProject(projectFromCharacter(result)), topStyle);
  });
  for (const bottomStyle of bottoms) {
    const result = generate(make("custom-character", { params: { topStyle: "shirt", bottomStyle } }));
    assert.ok(result.quality.passed, bottomStyle);
  }
});

test("all accessories, weapons and auras attach at valid anchors", () => {
  const accessories = ["none", "glasses", "necklace", "bag", "headphones", "belt", "earrings", "brooch", "armband", "shoulder-pad", "satchel"];
  const headwear = ["none", "hat", "helmet", "crown", "hood", "beret", "cap", "sunhat", "tiara", "veil"];
  const weapons = ["none", "sword", "dagger", "staff", "wand", "bow", "shield", "spear", "axe", "tome", "orb"];
  const auras = ["none", "sparkles", "flames", "holy", "dark", "petals", "electric"];
  for (const accessory of accessories) {
    const result = generate(make("custom-character", {
      params: { accessory, accessory2: "earrings", headwear: "hat", weapon: "sword", aura: "sparkles" },
    }));
    assert.ok(result.quality.passed, accessory);
    for (const part of result.rig) {
      if (part.id === "accessory") assert.equal(part.parent, "head");
      if (part.id === "weapon") assert.ok(part.parent.endsWith("-hand"));
      if (part.id === "aura") assert.equal(part.parent, "torso");
    }
  }
  for (let index = 0; index < Math.max(headwear.length, weapons.length, auras.length); index++) {
    const result = generate(make("custom-character", {
      params: {
        headwear: headwear[index % headwear.length],
        weapon: weapons[index % weapons.length],
        aura: auras[index % auras.length],
        wings: index % 3 === 0 ? "feather" : "none",
        tail: index % 4 === 0 ? "fox" : "none",
      },
    }));
    assert.ok(result.quality.passed, `accessory set ${index}`);
    assert.ok(result.rig.length <= 32);
  }
});

test("same seed reproduces exactly and different seeds change the design", () => {
  const config = make("character-female-mage", {
    params: { animation: "idle", hairstyle: "long-wavy", topStyle: "magical" },
  });
  const a = generate(config);
  const b = generate(config);
  assert.deepEqual(a.rig.map((part) => part.pixels), b.rig.map((part) => part.pixels));
  assert.deepEqual(a.frames, b.frames);
  assert.deepEqual(a.quality, b.quality);
  const c = generate({ ...config, seed: config.seed + 1 });
  assert.notDeepEqual(a.rig.map((part) => part.pixels), c.rig.map((part) => part.pixels));
});

test("component regeneration preserves locks and unrelated sections", () => {
  const base = make("character-student", {
    params: { topStyle: "sailor-uniform", hairstyle: "twintails-long", expression: "happy" },
    locked: ["hairstyle", "topStyle"],
  });
  const schema = characterSchemaFor(base.template);
  for (const [component, keys] of Object.entries(CHARACTER_COMPONENT_GROUPS)) {
    if (!keys.length) continue;
    const next = randomizeCharacterComponent(base, schema, component, {
      strength: 100,
    });
    assert.equal(next.seed, base.seed);
    for (const lock of base.locked) assert.equal(next.params[lock], base.params[lock], `${component} locked ${lock}`);
    if (component === "hair") {
      assert.equal(next.params.expression, base.params.expression);
      assert.equal(next.params.topColor, base.params.topColor);
    }
  }
  const complete = randomizeCharacterComponent(base, schema, "complete");
  assert.notEqual(complete.seed, base.seed);
  for (const lock of base.locked) assert.equal(complete.params[lock], base.params[lock]);
});

test("quality reports structural failures without pretending to be objective", () => {
  const result = generate(make("character-knight"));
  assert.equal(result.quality.heuristic, true);
  assert.equal(result.quality.passed, true);
  assert.equal(result.quality.metrics.length, 7);
  assert.ok(result.quality.metrics.every((metric) => metric.score >= 0 && metric.score <= 100));
  const broken = {
    ...result,
    rig: result.rig.filter((part) => part.id !== "head"),
  };
  const report = evaluateCharacterQuality(broken);
  assert.equal(report.passed, false);
  assert.ok(report.errors.some((error) => /head/.test(error)));
});

test("the starter library contains exactly 110 distinct categorized designs", () => {
  assert.equal(CHARACTER_LIBRARY.length, 110);
  assert.deepEqual(CHARACTER_LIBRARY_COUNTS, {
    male: 20,
    female: 20,
    androgynous: 10,
    chibi: 15,
    fantasy: 20,
    modern: 15,
    special: 10,
  });
  assert.equal(new Set(CHARACTER_LIBRARY.map((entry) => entry.id)).size, 110);
  assert.equal(new Set(CHARACTER_LIBRARY.map((entry) => entry.name)).size, 110);
  for (const entry of CHARACTER_LIBRARY) {
    const config = starterConfig(entry, { width: 32, height: 32 });
    assert.equal(config.template, `character-${entry.archetype}`);
    assert.equal(config.seed, entry.seed);
    assert.ok(config.params.hairstyle);
    assert.ok(config.params.topStyle);
    assert.ok(config.palette);
    const result = generateStarter(entry, { width: 32, height: 32 });
    assert.ok(result.quality.passed, entry.id);
    assert.ok(result.definition);
    assert.doesNotThrow(() => validateProject(projectFromCharacter(result)), entry.id);
  }
});

test("versioned character definitions round-trip design controls", () => {
  const result = generate(make("character-battle-mage", { width: 128, height: 128 }));
  const definition = characterDefinition(result);
  assert.equal(definition.version, CHARACTER_DEFINITION_VERSION);
  assert.equal(definition.seed, result.seed);
  assert.ok(definition.identity.presentation);
  assert.ok(definition.anatomy.headBodyRatio >= 2 && definition.anatomy.headBodyRatio <= 8);
  assert.ok(definition.face.eyeStyle);
  assert.ok(definition.hair.style);
  assert.ok(definition.outfit.upper);
  assert.ok(definition.rendering.resolution === 128);
  assert.ok(definition.quality.metrics.length === 7);
  const params = definitionToConfigParams(definition);
  assert.equal(params.hairstyle, definition.hair.style);
  assert.equal(params.topStyle, definition.outfit.upper);
  assert.equal(params.eyeStyle, definition.face.eyeStyle);
  const roundTrip = generate(make(`character-${definition.identity.archetype}`, {
    width: 128,
    height: 128,
    params,
  }));
  assert.ok(roundTrip.quality.passed);
  const project = projectFromCharacter(result);
  const jsonRoundTrip = JSON.parse(JSON.stringify(project));
  assert.doesNotThrow(() => validateProject(jsonRoundTrip));
  assert.equal(jsonRoundTrip.generator.character.version, CHARACTER_DEFINITION_VERSION);
  assert.equal(jsonRoundTrip.generator.quality.overall, result.quality.overall);
});

test("reference extraction creates editable, original character parameters", () => {
  const width = 40;
  const height = 64;
  const rgba = new Uint8ClampedArray(width * height * 4);
  const put = (x, y, color) => {
    const index = (y * width + x) * 4;
    rgba[index] = color[0];
    rgba[index + 1] = color[1];
    rgba[index + 2] = color[2];
    rgba[index + 3] = 255;
  };
  for (let i = 0; i < width * height; i++) {
    const index = i * 4;
    rgba[index] = 248;
    rgba[index + 1] = 248;
    rgba[index + 2] = 248;
    rgba[index + 3] = 255;
  }
  // Hair and head.
  for (let y = 8; y < 18; y++)
    for (let x = 12; x < 28; x++)
      put(x, y, y < 12 ? [120, 55, 40] : [226, 172, 130]);
  // Blue outfit with widening skirt.
  for (let y = 18; y < 42; y++) {
    const half = 7 + Math.floor((y - 18) * 0.35);
    for (let x = 20 - half; x <= 20 + half; x++) put(x, y, [60, 100, 170]);
  }
  // Legs/boots.
  for (let y = 42; y < 56; y++)
    for (let x = 14; x < 26; x++) put(x, y, [45, 45, 60]);
  const reference = pixelizeReference({
    rgba,
    width,
    height,
    outWidth: 24,
    outHeight: 38,
    paletteSize: 12,
    backgroundRemoval: true,
    dither: "ordered",
    layers: true,
  });
  const extraction = extractCharacterTraits(reference);
  assert.ok(extraction.traits);
  assert.ok(["feminine", "masculine", "androgynous"].includes(extraction.traits.presentation));
  assert.ok(extraction.traits.hairstyle);
  assert.match(extraction.traits.hairColor, /^#[0-9a-f]{6}$/);
  assert.ok(extraction.traits.palette.length >= 2);
  const first = extractCharacterTraits(reference);
  assert.deepEqual(extraction.traits, first.traits);
  const config = applyCharacterTraitsToConfig(make("custom-character"), extraction);
  assert.equal(config.referencePalette.length, extraction.traits.palette.length);
  const generated = generate({ ...config, params: { ...config.params, view: "front" } });
  assert.ok(generated.quality.passed);
});

test("animation presets keep one rig and support emotes, hurt and sharing", () => {
  for (const animation of ["idle", "walk", "run", "jump", "fall", "land", "attack", "cast", "dodge", "hurt", "victory", "defeat", "wave", "emote"]) {
    const result = generate(make("character-companion", {
      params: { animation, fps: 12, secondaryMotion: true },
    }));
    assert.ok(result.frames.length >= 3, animation);
    assert.ok(result.frames.every((frame) => frame.tag === (animation === "hurt" ? "hurt" : animation)), animation);
    const ids = new Set(result.rig.map((part) => part.id));
    for (const frame of result.frames)
      for (const key of Object.keys(frame.pose)) assert.ok(ids.has(key), `${animation}/${key}`);
    assert.ok(result.frames.some((frame) => Object.values(frame.pose).some((value) => value !== 0)), animation);
    const project = projectFromCharacter(result);
    assert.doesNotThrow(() => validateProject(project), animation);
    if (["idle", "walk", "attack"].includes(animation)) {
      const baked = bakePuppetToSprite(project);
      assert.equal(baked.mode, "sprite");
      assert.doesNotThrow(() => validateProject(baked));
    }
  }
  const emote = generate(make("character-idol", {
    params: { animation: "emote", emoteStyle: "dance", secondaryMotion: false },
  }));
  assert.ok(emote.frames.length >= 4);
});

test("render detail scales with native resolution instead of upscaling", () => {
  const results = [16, 32, 48, 64, 96, 128, 256].map((size) =>
    generate(make("character-battle-mage", { width: size, height: size })),
  );
  for (const result of results) {
    assert.equal(result.width, result.height);
    assert.ok(result.quality.passed, `${result.width}`);
  }
  const pixels = results.map((result) => {
    const baked = bake(result);
    return baked.filter((value) => value >= 0).length;
  });
  for (let index = 1; index < pixels.length; index++)
    assert.ok(pixels[index] > pixels[index - 1], `detail should grow at ${results[index].width}`);
  const smallStyle = results[0].values.eyeStyle;
  const largeStyle = results.at(-1).values.eyeStyle;
  assert.equal(smallStyle, largeStyle);
  const smallFace = faceMetrics(results[0].layout, results[0].values);
  const largeFace = faceMetrics(results.at(-1).layout, results.at(-1).values);
  assert.ok(largeFace.eyeW > smallFace.eyeW, "larger canvases should render larger, more detailed eyes");
  assert.ok(largeFace.eyeH >= smallFace.eyeH);
});

test("front, side and back views are real generated variations", () => {
  const hashes = new Set();
  for (const view of ["front", "side", "back"]) {
    const result = generate(make("character-female-knight", {
      params: { view, hairstyle: "ponytail-high" },
    }));
    assert.ok(result.quality.passed, view);
    assert.equal(result.values.view, view);
    hashes.add(hashPixels(bake(result)));
  }
  assert.equal(hashes.size, 3);
});

test("512px fully accessorized characters stay within editor limits", () => {
  const result = generate(make("character-angel", {
    width: 512,
    height: 512,
    params: {
      hairstyle: "long-flowing",
      hairLength: 100,
      topStyle: "robe",
      bottomStyle: "layered-skirt",
      outerwear: "cloak",
      wings: "feather",
      tail: "fox",
      aura: "holy",
      weapon: "staff",
      headwear: "tiara",
      accessory: "necklace",
      accessory2: "earrings",
    },
  }));
  assert.equal(result.width, 512);
  assert.ok(result.quality.passed, result.quality.errors.join(", "));
  assert.ok(result.rig.length <= 32);
  for (const part of result.rig) {
    assert.ok(part.width <= 256 && part.height <= 256, `${part.id}: ${part.width}x${part.height}`);
  }
  assert.doesNotThrow(() => validateProject(projectFromCharacter(result)));
});

test("genetic variation works on character designs and preserves locks", () => {
  const schema = characterSchemaFor("character-knight");
  const left = createIndividual(make("character-knight", { seed: 3, params: { hairstyle: "spiky", topStyle: "armor" } }));
  const right = createIndividual(make("character-female-mage", { seed: 4, params: { hairstyle: "long-wavy", topStyle: "robe" } }));
  const child = crossover(left, right, schema, createRandom(9, "character-genetic"), { rate: 0.7 });
  assert.equal(child.config.template, left.config.template);
  const mutated = mutate(child, schema, createRandom(10, "character-mutate"), {
    rate: 1,
    strength: 25,
    locked: ["skinTone", "topColor"],
  });
  assert.equal(mutated.config.params.skinTone, child.config.params.skinTone);
  assert.equal(mutated.config.params.topColor, child.config.params.topColor);
  assert.ok(generate(mutated.config).quality.passed);
});

test("representative characters match their visual-regression fixtures", () => {
  const fixture = JSON.parse(
    readFileSync(new URL("./fixtures/character-visual.json", import.meta.url), "utf8"),
  );
  assert.equal(fixture.fixtures.length, 8);
  for (const entry of fixture.fixtures) {
    const config = defaultConfig("character", entry.template, {
      seed: entry.seed,
      width: entry.width,
      height: entry.height,
      palette: "Storybook",
      style: "16-bit-rpg",
      params: entry.params || {},
    });
    const result = generate(config);
    const pixels = bake(result);
    assert.equal(hashPixels(pixels).toString(16).padStart(8, "0"), entry.hash, entry.name);
    assert.equal(pixels.filter((value) => value >= 0).length, entry.opaquePixels, entry.name);
    assert.equal(new Set(pixels.filter((value) => value >= 0)).size, entry.colorsUsed, entry.name);
    assert.ok(result.quality.passed, entry.name);
  }
});