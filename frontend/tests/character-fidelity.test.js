// Fidelity checks from docs/character-generator-prd.md. They compare finished,
// baked pixels: a control that only changes metadata or a hidden layer fails.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { defaultConfig, generate, randomizeConfig, randomizeParameter } from "../src/pixel/generators/index.js";
import { characterSchemaFor } from "../src/pixel/generators/characters/index.js";
import { HAIR_STYLE_DEFINITIONS } from "../src/pixel/generators/characters/hair-shape.js";
import { PROPORTION_PRESETS, proportionPresetValues } from "../src/pixel/generators/characters/proportions.js";
import { PALETTE_NAMES } from "../src/pixel/generators/core/palettes.js";
import { rasterizeRig } from "../src/pixel/generators/animation/keyframes.js";
import { projectFromCharacter } from "../src/pixel/generators/apply.js";
import { validateProject } from "../src/pixel/model.js";
import { CHARACTER_ARCHETYPES } from "../src/pixel/character-engine/archetypes.js";
import {
  PARAMETER_CLASSES,
  contractIssues,
  parameterContract,
  parameterStatus,
} from "../src/pixel/character-engine/contract.js";
import { characterDefinition, definitionToConfigParams } from "../src/pixel/character-engine/definition.js";
import { CHARACTER_LIBRARY, generateStarter } from "../src/pixel/character-engine/library.js";
import {
  ANATOMY_KEYS,
  BODY_FRAME_PROFILES,
  PRESENTATION_PROFILES,
  bakeCustomFrame,
  resolveEffectiveConfig,
} from "../src/pixel/character-engine/profiles.js";
import {
  CHARACTER_COMPONENT_GROUPS,
  CHARACTER_DESIGN_SECTIONS,
  componentForSection,
  componentKeys,
  randomizeCharacterComponent,
} from "../src/pixel/character-engine/variation.js";

const schema = characterSchemaFor("custom-character");
const make = (params = {}, size = 128, template = "custom-character", extra = {}) =>
  defaultConfig("character", template, { seed: 90210, width: size, height: size, params, ...extra });

// Colours instead of palette indices, because each result compacts its palette.
function frames(result) {
  return result.frames.map((frame) =>
    rasterizeRig(result.rig, frame.pose, result.width, result.height, { pixelSnap: true }).map((value) =>
      value < 0 ? null : result.palette[value],
    ),
  );
}

const draw = (params, size, template) => frames(generate(make(params, size, template)))[0];

function difference(a, b) {
  let count = 0;
  for (let index = 0; index < a.length; index++) if (a[index] !== b[index]) count++;
  return count;
}

const outlineDifference = (a, b) => a.reduce((count, value, index) => count + ((value === null) !== (b[index] === null) ? 1 : 0), 0);

test("the parameter contract describes every schema key exactly once", () => {
  assert.deepEqual(contractIssues(), []);
  const contract = parameterContract(schema);
  assert.equal(contract.length, schema.length);
  assert.equal(new Set(contract.map((entry) => entry.key)).size, schema.length);
  const keys = new Set(schema.map((descriptor) => descriptor.key));
  const ruleKeys = (rule) => (rule.any || rule.all || []).flatMap(ruleKeys).concat(rule.key || []);
  for (const entry of contract) {
    assert.ok(PARAMETER_CLASSES.includes(entry.class), entry.key);
    assert.ok(entry.description.length > 5, entry.key);
    assert.ok(entry.owner && entry.affects.length && entry.minResolution >= 16, entry.key);
    for (const key of [...entry.requires.flatMap(ruleKeys), ...entry.conflicts]) assert.ok(keys.has(key), `${entry.key} refers to ${key}`);
  }
});

const satisfy = (rule, params) => {
  if (rule.any) return satisfy(rule.any[0], params);
  const { options } = schema.find((descriptor) => descriptor.key === rule.key);
  if (rule.is && !rule.is.includes(params[rule.key])) params[rule.key] = rule.is[0];
  if (rule.not && rule.not.includes(params[rule.key]))
    params[rule.key] = options.find((option) => !rule.not.includes(option) && option !== "auto");
  if (rule.above !== undefined && !(params[rule.key] > rule.above)) params[rule.key] = 80;
  return undefined;
};

test("every available control changes the finished pixels", () => {
  // A plain outfit keeps skin, hair and limbs visible.
  const plain = {
    genderPresentation: "feminine", bodyFrame: "average", topStyle: "shirt", bottomStyle: "pants",
    outerwear: "none", hairstyle: "long-straight", weapon: "none",
  };
  // Recorded, or a shortcut that fills in other values before generation.
  const exempt = new Set(["archetype", "proportionPreset"]);
  const dead = [];
  for (const entry of parameterContract(schema)) {
    if (exempt.has(entry.key)) continue;
    const params = { ...make(plain).params };
    for (const rule of entry.requires) satisfy(rule, params);
    assert.ok(parameterStatus(entry.key, params).active, `${entry.key} should be available`);
    const values =
      entry.key === "shadowDirection" ? [45, 225]
      : entry.type === "range" ? [entry.range[0], entry.range[1]]
      : entry.type === "boolean" ? [true, false]
      : entry.type === "color" ? ["#20c040", "#c02080"]
      : entry.options.filter((option) => option !== "custom");
    const shots = values.map((value) => {
      const result = generate(make({ ...params, [entry.key]: value }));
      return JSON.stringify([frames(result), result.frames.map((frame) => frame.duration)]);
    });
    if (new Set(shots).size < 2) dead.push(entry.key);
  }
  assert.deepEqual(dead, []);
});

test("resolving profiles is pure, idempotent and strength 0 changes nothing", () => {
  const params = Object.freeze({ ...make({ genderPresentation: "feminine", presentationStrength: 80 }).params });
  const first = resolveEffectiveConfig(params);
  assert.deepEqual(resolveEffectiveConfig(params), first);
  const config = make({ genderPresentation: "masculine", bodyFrame: "muscular" });
  const result = generate(config);
  assert.equal(result.values.shoulderWidth, config.params.shoulderWidth);
  assert.notEqual(result.effective.shoulderWidth, result.values.shoulderWidth);
  // Generating from the stored values again must not add the profile twice.
  const again = generate({ ...config, params: result.values });
  assert.equal(difference(frames(result)[0], frames(again)[0]), 0);
  for (const size of [64, 128]) {
    const neutral = draw({ genderPresentation: "neutral", presentationStrength: 100 }, size);
    for (const name of Object.keys(PRESENTATION_PROFILES))
      assert.equal(difference(neutral, draw({ genderPresentation: name, presentationStrength: 0 }, size)), 0, `${name} at ${size}`);
  }
});

test("presentation strength grows steadily from 0 to 100", () => {
  for (const name of ["feminine", "masculine", "androgynous", "nonbinary"]) {
    const at = (presentationStrength) => resolveEffectiveConfig(make({ genderPresentation: name, presentationStrength }).params).effective;
    const zero = at(0);
    const distance = [0, 25, 50, 75, 100].map((strength) => {
      const values = at(strength);
      return ANATOMY_KEYS.reduce((sum, key) => sum + Math.abs(values[key] - zero[key]), 0);
    });
    assert.equal(distance[0], 0, name);
    for (let index = 1; index < distance.length; index++) assert.ok(distance[index] > distance[index - 1], `${name} ${distance}`);
    const base = draw({ genderPresentation: name, presentationStrength: 0 });
    const half = difference(base, draw({ genderPresentation: name, presentationStrength: 50 }));
    const full = difference(base, draw({ genderPresentation: name, presentationStrength: 100 }));
    assert.ok(half > 0 && full > 150, `${name}: ${half} and ${full}`);
  }
});

test("presentations and body frames have their own outline at 64 and 128", () => {
  for (const size of [64, 128]) {
    const compare = (key, names, extra) => {
      const shots = names.map((name) => draw({ ...extra, [key]: name }, size));
      for (let a = 0; a < shots.length; a++)
        for (let b = a + 1; b < shots.length; b++) {
          const changed = outlineDifference(shots[a], shots[b]);
          assert.ok(changed >= size / 8, `${names[a]} and ${names[b]} differ by ${changed} outline pixels at ${size}`);
        }
    };
    compare("genderPresentation", Object.keys(PRESENTATION_PROFILES), { presentationStrength: 100, bodyFrame: "average" });
    compare("bodyFrame", Object.keys(BODY_FRAME_PROFILES).filter((name) => name !== "custom"), { genderPresentation: "neutral" });
  }
});

test("profiles never touch hair, clothing or colours", () => {
  const protectedKeys = [...CHARACTER_COMPONENT_GROUPS.hair, ...CHARACTER_COMPONENT_GROUPS.outfit, ...CHARACTER_COMPONENT_GROUPS.colors, "accessory", "weapon"];
  for (const genderPresentation of Object.keys(PRESENTATION_PROFILES))
    for (const bodyFrame of Object.keys(BODY_FRAME_PROFILES)) {
      const { params } = make({ genderPresentation, bodyFrame, presentationStrength: 100 });
      const { effective } = resolveEffectiveConfig(params);
      for (const key of protectedKeys) assert.equal(effective[key], params[key], `${genderPresentation}/${bodyFrame} ${key}`);
    }
});

test("switching to a custom frame keeps the visible body", () => {
  for (const bodyFrame of ["slim", "stocky", "muscular"]) {
    const { params } = make({ bodyFrame, genderPresentation: "masculine", presentationStrength: 90 });
    const custom = bakeCustomFrame(params);
    const before = resolveEffectiveConfig(params).effective;
    const after = resolveEffectiveConfig(custom).effective;
    assert.equal(custom.bodyFrame, "custom");
    for (const key of ANATOMY_KEYS) assert.ok(Math.abs(before[key] - after[key]) <= 0.5, `${bodyFrame} ${key}`);
    const changed = outlineDifference(draw(params), draw(custom));
    assert.ok(changed <= 60, `${bodyFrame} moved ${changed} outline pixels`);
  }
});

test("naming a proportion preset applies all of its measurements", () => {
  for (const name of Object.keys(PROPORTION_PRESETS)) {
    const { params } = make({ proportionPreset: name });
    for (const [key, value] of Object.entries(proportionPresetValues(name))) assert.equal(params[key], value, `${name} ${key}`);
    assert.ok(!("label" in params));
  }
  assert.equal(make({ proportionPreset: "chibi", headBodyRatio: 3 }).params.headBodyRatio, 3);
});

function assertDistinct(key, options, minimum, extra = {}, size = 128) {
  const shots = options.map((option) => draw({ ...extra, [key]: option }, size));
  for (let a = 0; a < shots.length; a++)
    for (let b = a + 1; b < shots.length; b++) {
      const changed = difference(shots[a], shots[b]);
      assert.ok(changed >= minimum, `${key} ${options[a]} and ${options[b]} differ by only ${changed} pixels`);
    }
}

test("hairstyles, garments and other big choices are not aliases of each other", () => {
  const optionsOf = (key) => schema.find((descriptor) => descriptor.key === key).options;
  assertDistinct("hairstyle", Object.keys(HAIR_STYLE_DEFINITIONS), 24, { hairLength: 60 });
  assertDistinct("topStyle", optionsOf("topStyle"), 24);
  assertDistinct("bottomStyle", optionsOf("bottomStyle"), 24, { topStyle: "shirt" });
  assertDistinct("outerwear", optionsOf("outerwear"), 40);
  assertDistinct("weapon", optionsOf("weapon"), 24);
  assertDistinct("headwear", optionsOf("headwear"), 20);
  assertDistinct("pose", optionsOf("pose"), 24);
});

test("archetypes and starters are all different characters", () => {
  const unique = (shots, label) => {
    for (let a = 0; a < shots.length; a++)
      for (let b = a + 1; b < shots.length; b++)
        assert.ok(difference(shots[a].pixels, shots[b].pixels) > 100, `${label}: ${shots[a].id} and ${shots[b].id}`);
  };
  unique(CHARACTER_ARCHETYPES.map(({ id }) => ({ id, pixels: draw({}, 64, `character-${id}`) })), "archetype");
  unique(CHARACTER_LIBRARY.map((entry) => ({ id: entry.id, pixels: frames(generateStarter(entry, { width: 64, height: 64 }))[0] })), "starter");
});

test("every design section can be rolled, repeatedly, without leaving its section", () => {
  const base = make({}, 64, "character-adventurer", { locked: ["topColor", "hairstyle", "eyeSize"] });
  const adventurer = characterSchemaFor("character-adventurer");
  for (const { id } of CHARACTER_DESIGN_SECTIONS) {
    const component = componentForSection(id);
    const allowed = new Set(componentKeys(component));
    assert.ok(allowed.size, id);
    const rolls = [1, 2, 3].map((seed) => randomizeCharacterComponent(base, adventurer, component, { seed, strength: 100 }));
    for (const roll of rolls) {
      assert.equal(roll.seed, base.seed);
      for (const { key } of adventurer) {
        if (!allowed.has(key) || base.locked.includes(key))
          assert.deepEqual(roll.params[key], base.params[key], `${id} changed ${key}`);
      }
      assert.ok(generate({ ...roll, params: roll.params }).quality.passed, id);
    }
    assert.ok(new Set(rolls.map((roll) => JSON.stringify(roll.params))).size > 1, `${id} always rolls the same`);
  }
  // Without an explicit seed the next roll follows from the current design.
  const once = randomizeCharacterComponent(base, adventurer, "hair");
  const twice = randomizeCharacterComponent(once, adventurer, "hair");
  assert.notDeepEqual(once.params, base.params);
  assert.notDeepEqual(twice.params, once.params);
});

test("variation strength limits how far a roll travels", () => {
  const base = make({}, 64);
  const distance = (strength) =>
    [1, 2, 3, 4, 5].reduce((sum, seed) => {
      const { params } = randomizeCharacterComponent(base, schema, "anatomy", { seed, strength });
      return sum + ANATOMY_KEYS.reduce((total, key) => total + Math.abs(params[key] - base.params[key]), 0);
    }, 0);
  assert.equal(distance(0), 0);
  assert.ok(distance(30) < distance(100));
});

test("a complete roll keeps locks and output settings and gets a new master seed", () => {
  const base = make({ view: "side", animation: "walk", artStyle: "retro" }, 64, "character-knight", { locked: ["hairColor", "weapon"] });
  const seen = new Set();
  let config = base;
  for (let index = 0; index < 12; index++) {
    config = randomizeConfig(config);
    for (const key of ["hairColor", "weapon", "view", "animation", "artStyle", "archetype"]) assert.equal(config.params[key], base.params[key], key);
    assert.notEqual(config.seed, base.seed);
    assert.ok(generate(config).quality.passed);
    seen.add(JSON.stringify(config.params));
  }
  assert.equal(seen.size, 12);
  for (const key of ["topStyle", "hairColor", "eyeSize", "heterochromia"])
    assert.notEqual(randomizeParameter(make(), key, { seed: 5 }).params[key], make().params[key], key);
});

test("definitions rebuild the same character and old ones still import", () => {
  const source = generate(randomizeConfig(make({}, 128, "character-rogue")));
  const definition = JSON.parse(JSON.stringify(characterDefinition(source)));
  const rebuilt = generate(
    defaultConfig("character", definition.template, { seed: definition.seed, width: 128, height: 128, params: definitionToConfigParams(definition) }),
  );
  assert.equal(difference(frames(source)[0], frames(rebuilt)[0]), 0);
  // The shape exported before the raw parameters were included.
  const legacy = { ...definition };
  for (const key of ["params", "effective", "revision"]) delete legacy[key];
  const params = definitionToConfigParams(legacy);
  assert.equal(params.hairstyle, definition.hair.style);
  assert.equal(params.bodyFrame, definition.anatomy.bodyBuild);
  assert.ok(generate(make(params)).quality.passed);
  // Saved settings from earlier versions name every value and have no "auto".
  const saved = make({ collarStyle: "crew", beltStyle: "none", bangs: "side", headBodyRatio: 5.7 });
  delete saved.params.stanceWidth;
  assert.ok(generate(saved).quality.passed);
});

test("saved projects reopen with their own pixels and record the revision", () => {
  const result = generate(make({}, 64, "character-boss"));
  const project = projectFromCharacter(result);
  const reopened = validateProject(JSON.parse(JSON.stringify(project)));
  assert.deepEqual(reopened.rig, project.rig);
  assert.equal(reopened.generator.characterRevision, 4);
  assert.deepEqual(reopened.generator.character.params, result.values);
});

test("the quality report covers contract, clipping and resolution limits", () => {
  const { quality } = generate(make({}, 128, "character-student"));
  assert.equal(quality.integrity.schemaComplete, true);
  assert.equal(quality.integrity.clippedBodyPixels, 0);
  const tiny = generate(make({ freckles: 90, accessory: "earrings" }, 24));
  assert.ok(tiny.quality.integrity.limitedParameters.includes("freckles"));
  assert.ok(tiny.quality.warnings.some((warning) => /too small to show/.test(warning)));
});

test("bodies stay inside the canvas for every pose, view and preset", () => {
  const poses = schema.find((descriptor) => descriptor.key === "pose").options;
  const clipped = [];
  for (const proportionPreset of Object.keys(PROPORTION_PRESETS))
    for (const view of ["front", "side", "back"])
      for (const pose of poses) {
        const { quality } = generate(make({ proportionPreset, view, pose, bodyFrame: "muscular" }, 64));
        if (quality.integrity.clippedBodyPixels > 4) clipped.push(`${proportionPreset}/${view}/${pose}: ${quality.integrity.clippedBodyPixels}`);
      }
  assert.deepEqual(clipped, []);
});

test("smooth motion adds in-between frames and an unlooped clip holds its end", () => {
  const stepped = generate(make({ animation: "walk", interpolation: "stepped" }, 48)).frames;
  const smooth = generate(make({ animation: "walk", interpolation: "smooth" }, 48)).frames;
  const once = generate(make({ animation: "walk", interpolation: "smooth", loop: false }, 48)).frames;
  assert.equal(smooth.length, stepped.length * 2);
  assert.equal(once.length, stepped.length * 2 - 1);
  assert.ok(once.at(-1).duration > once[0].duration);
});

test("archetypes and paired design choices match their matrix fixtures", () => {
  const { seed, cases } = JSON.parse(readFileSync(new URL("./fixtures/character-matrix.json", import.meta.url), "utf8"));
  const covered = new Set(cases.filter((entry) => entry.group === "archetypes").map((entry) => entry.name));
  for (const { id } of CHARACTER_ARCHETYPES) assert.ok(covered.has(id), `${id} has no fixture`);
  const changed = [];
  for (const { name, template, size, width = size, height = size, style = "16-bit-rpg", frame = 0, params, hash } of cases) {
    const result = generate(defaultConfig("character", template, { seed, width, height, palette: "Storybook", style, params }));
    let value = 0x811c9dc5;
    for (const pixel of rasterizeRig(result.rig, result.frames[frame].pose, width, height, { pixelSnap: true }))
      value = Math.imul(value ^ (pixel + 1), 0x01000193);
    if ((value >>> 0).toString(16).padStart(8, "0") !== hash) changed.push(name);
  }
  assert.deepEqual(changed, []);
});

test("the quality report judges large and small canvases by the same scale", () => {
  for (const size of [32, 64, 128, 256]) {
    const { quality } = generate(defaultConfig("character", "custom-character", { seed: 1, width: size, height: size }));
    const metric = Object.fromEntries(quality.metrics.map((entry) => [entry.key, entry.score]));
    assert.ok(metric.pixel >= 90, `pixel quality ${metric.pixel} at ${size}px`);
    assert.ok(metric.silhouette >= 80, `silhouette ${metric.silhouette} at ${size}px`);
  }
});

test("palette names are unique", () => {
  assert.equal(new Set(PALETTE_NAMES).size, PALETTE_NAMES.length);
});
