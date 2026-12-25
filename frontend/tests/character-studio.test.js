// Checks for everything around the renderer: loading, locking, exporting and
// rolling settings, what the studio says about a design, and how poses are
// fitted into the canvas. Each test stands for a promise in docs/pixel-studio.md.
import test from "node:test";
import assert from "node:assert/strict";
import { GENERATOR_CATALOG, completeConfig, defaultConfig, defaultsFor, generate, isHumanTemplate, randomizeConfig } from "../src/pixel/generators/index.js";
import { characterSchemaFor, fullFormHeights, planCharacter } from "../src/pixel/generators/characters/index.js";
import { layerFoldedArms } from "../src/pixel/generators/characters/rig.js";
import { weaponStance } from "../src/pixel/generators/characters/weapons.js";
import { buildCharacterFrames, rasterizeRig } from "../src/pixel/generators/animation/keyframes.js";
import { colorDistance } from "../src/pixel/generators/core/color.js";
import { STYLE_PRESETS } from "../src/pixel/generators/core/styles.js";
import { configCacheKey } from "../src/pixel/generators/core/validation.js";
import { boneTransforms } from "../src/pixel/model.js";
import { parameterStatus } from "../src/pixel/character-engine/contract.js";
import { characterDefinition } from "../src/pixel/character-engine/definition.js";
import { DETAIL_KEYS, DETAIL_PRESETS, describeBudget, detailResolution } from "../src/pixel/character-engine/detail.js";
import { diagnoseCharacter } from "../src/pixel/character-engine/diagnostics.js";
import { configFromDefinition } from "../src/pixel/character-engine/import.js";
import { clearCharacterComponentCache } from "../src/pixel/character-engine/memo.js";
import { HAIR_SKIN_DISTANCE } from "../src/pixel/character-engine/palette.js";
import { bakeDetailPreset, resolveEffectiveConfig } from "../src/pixel/character-engine/profiles.js";
import { randomizeCharacterComponent } from "../src/pixel/character-engine/variation.js";
import { GenerationClient } from "../src/pixel/workers/generationClient.js";

const schema = characterSchemaFor("custom-character");
const optionsOf = (key) => schema.find((descriptor) => descriptor.key === key).options;
const TEMPLATES = GENERATOR_CATALOG.find(({ kind }) => kind === "character").templates.map(({ id }) => id);
const make = (params = {}, [width, height] = [96, 128], template = "custom-character", extra = {}) =>
  defaultConfig("character", template, { seed: 90210, width, height, params, ...extra });
const picture = (result, index = 0) =>
  rasterizeRig(result.rig, result.frames[index].pose, result.width, result.height).map((value) => (value < 0 ? null : result.palette[value]));
const difference = (a, b) => a.filter((hex, index) => hex !== b[index]).length;
const sameAs = (config) => picture(generate(config));

// ---------------------------------------------------------------- loading and locking

test("settings are completed for their own studio and refused by another", () => {
  // Saved before the detail controls existed.
  const old = make({}, [64, 96], "character-knight");
  for (const key of DETAIL_KEYS) delete old.params[key];
  const loaded = completeConfig(JSON.parse(JSON.stringify(old)), "character");
  assert.deepEqual(Object.keys(defaultsFor("character", old.template)).filter((key) => loaded.params[key] === undefined), []);
  for (const detailPreset of Object.keys(DETAIL_PRESETS)) {
    const params = { ...loaded.params, detailPreset };
    assert.deepEqual(sameAs({ ...loaded, params: bakeDetailPreset(params) }), sameAs({ ...loaded, params }), detailPreset);
  }
  const other = GENERATOR_CATALOG.find(({ kind }) => !["character", "creature"].includes(kind));
  assert.throws(() => completeConfig(defaultConfig(other.kind, other.templates[0].id), "character"), new RegExp(other.kind));
  // Creatures have a catalog entry of their own and share the character studio.
  for (const { id } of GENERATOR_CATALOG.find(({ kind }) => kind === "creature").templates) {
    const saved = defaultConfig("creature", id, { seed: 4 });
    const opened = completeConfig(JSON.parse(JSON.stringify(saved)), "character");
    assert.equal(opened.kind, "character");
    assert.deepEqual(generate(opened).rig, generate(saved).rig, id);
  }
});

test("only human figures are planned as characters", () => {
  for (const { kind, templates } of GENERATOR_CATALOG)
    for (const { id } of templates)
      if (isHumanTemplate(kind, id)) assert.ok(planCharacter(defaultConfig(kind, id)).layout, id);
      else assert.ok(kind !== "character", `${id} is a character and has no plan`);
  const creature = GENERATOR_CATALOG.find(({ kind }) => kind === "creature").templates.find(({ id }) => !isHumanTemplate("creature", id));
  assert.ok(creature, "the catalog has no creature to test with");
  assert.throws(() => planCharacter(defaultConfig("creature", creature.id)));
});

test("custom keeps the picture with every style, any slider and locked sliders", () => {
  const spread = (key, turn) => (turn * 37 + DETAIL_KEYS.indexOf(key) * 53) % 101;
  for (const { id, character } of STYLE_PRESETS)
    for (const detailPreset of Object.keys(DETAIL_PRESETS))
      for (const locked of [[], ["faceDetail", "textureDensity"]])
        for (let turn = 0; turn < 4; turn++) {
          const params = { ...make().params, detailPreset };
          for (const { key, type, min, max } of schema)
            if (DETAIL_KEYS.includes(key) && type === "range") params[key] = Math.round(min + ((max - min) * spread(key, turn)) / 100);
          const context = { direction: character, locked };
          const before = resolveEffectiveConfig(params, {}, context).effective;
          const after = resolveEffectiveConfig(bakeDetailPreset(params, { locked }), {}, context).effective;
          assert.deepEqual({ ...after, detailPreset }, before, `${id} ${detailPreset} ${locked}`);
        }
  const locked = ["faceDetail", "clothingDetail"];
  const config = make({ detailPreset: "showcase" }, [96, 128], "character-mage", { locked, style: "anime" });
  assert.deepEqual(sameAs({ ...config, params: bakeDetailPreset(config.params, { locked }) }), sameAs(config));
});

test("a character definition rebuilds locks, own palettes, color mode and tiny canvases", () => {
  const colors = ["#101820", "#f4d8b8", "#b5533c", "#3d7ab5", "#e8e2d0", "#5a3a2a", "#8fae5d", "#d9a441"];
  const cases = {
    locks: make({ detailPreset: "showcase" }, [96, 128], "character-knight", { locked: ["faceDetail", "topColor"], style: "cute-chibi" }),
    custom: { ...make({}, [64, 96]), palette: "Custom", customPalette: colors },
    reference: { ...make({}, [64, 96]), referencePalette: colors },
    grayscale: make({}, [64, 96], "character-rogue", { colorMode: "grayscale" }),
    tiny: make({}, [8, 8]),
    wide: make({ animation: "walk", view: "side" }, [96, 64], "character-healer", { palette: "PICO-8", style: "retro-rpg" }),
  };
  const unrelated = make({}, [32, 32], "character-boss", { palette: "GameBoy", style: "cozy" });
  for (const [name, config] of Object.entries(cases)) {
    const result = generate(config);
    const rebuilt = configFromDefinition(JSON.parse(JSON.stringify(characterDefinition(result))), unrelated);
    assert.deepEqual([rebuilt.width, rebuilt.height, rebuilt.locked], [config.width, config.height, config.locked], name);
    const again = generate(rebuilt);
    assert.equal(again.frames.length, result.frames.length, name);
    result.frames.forEach((_, index) => assert.deepEqual(picture(again, index), picture(result, index), `${name}, frame ${index}`));
  }
});

test("previews are cached by everything that changes a picture", () => {
  const base = make();
  const variants = [
    base,
    { ...base, seed: base.seed + 1 },
    { ...base, width: 64 },
    { ...base, style: "cozy" },
    { ...base, palette: "PICO-8" },
    { ...base, colorMode: "grayscale" },
    { ...base, locked: ["topColor"] },
    { ...base, componentSeeds: { hair: 7 } },
    { ...base, customPalette: ["#000000", "#ffffff"] },
    { ...base, referencePalette: ["#000000", "#ffffff"] },
    { ...base, params: { ...base.params, faceDetail: 1 } },
  ];
  assert.equal(new Set(variants.map(configCacheKey)).size, variants.length);
});

// ---------------------------------------------------------------- colors

test("artwork does not depend on what was drawn before it", () => {
  // Head and hair are kept for reuse. In a strict palette clothes can share
  // shades with them, which changes how the hair and the face are cleaned up.
  // Each case once got the drawing that belongs to the other clothes.
  const cases = [
    ["GameBoy", [128, 128], { skinTone: "#7fa38a", hairstyle: "ponytail-low", hairColor: "#7e5bb0", hairHighlight: "#b49ed2" }, { topColor: "#76791f" }],
    ["NES 54", [64, 64], { skinTone: "#a9bfd8", hairGradient: true, hairTipColor: "#f3e2b3", shoeColor: "#d9cdb8" }, { shoeColor: "#8a6a4a" }],
    ["NES 54", [64, 64], { hairColor: "#d3614a", hairHighlight: "#eaac9f", hairGradient: true, hairTexture: "curly", bangs: "none", topColor: "#845830" }, { topColor: "#d4a57a" }],
    ["NES 54", [96, 128], { ageCategory: "child", headBodyRatio: 2.8, headSize: 66, chinLength: 84, eyeStyle: "large", eyeShape: "downturned", aura: "electric", auraColor: "#a573e8" }, { auraColor: "#e88373" }],
    ["PICO-8", [64, 64], { skinTone: "#a9bfd8", hairstyle: "bob", hairGradient: true, hairTipColor: "#f3e2b3", shoeColor: "#d9cdb8", accentColor: "#8b8f9c" }, { shoeColor: "#8a6a4a" }],
    ["Storybook", [96, 128], { hairColor: "#8a5636", topColor: "#8a5635" }, { topColor: "#33548f" }],
  ];
  for (const [palette, size, params, change] of cases) {
    const dressed = (extra) => make({ ...params, ...extra }, size, "custom-character", { palette, seed: 77 });
    clearCharacterComponentCache();
    const alone = sameAs(dressed());
    clearCharacterComponentCache();
    generate(dressed(change));
    assert.deepEqual(sameAs(dressed()), alone, `${palette} ${JSON.stringify(params)}`);
  }
});

test("a locked color is painted exactly in every art style", () => {
  const colors = { skinTone: "#d9a27c", hairColor: "#7a4fb0", topColor: "#3d7ab5" };
  const drawn = (style, locked) => new Set(sameAs(make({ ...colors, hairstyle: "bob", topStyle: "shirt" }, [96, 128], "custom-character", { style, locked })));
  let moved = 0;
  for (const { id } of STYLE_PRESETS) {
    const free = drawn(id, []);
    const pinned = drawn(id, Object.keys(colors));
    for (const [key, hex] of Object.entries(colors)) {
      assert.ok(pinned.has(hex), `${id} repaints the locked ${key}`);
      if (!free.has(hex)) moved++;
    }
  }
  assert.ok(moved, "no style changes a color, so the lock proves nothing");
});

test("grayscale mode leaves no color, whatever the palette", () => {
  for (const palette of ["Storybook", "PICO-8", "GameBoy"])
    for (const template of ["custom-character", "character-mage"]) {
      const used = new Set(sameAs(make({}, [64, 96], template, { palette, colorMode: "grayscale" })).filter(Boolean));
      assert.ok(used.size > 3, palette);
      for (const hex of used) assert.ok(hex.slice(1, 3) === hex.slice(3, 5) && hex.slice(3, 5) === hex.slice(5, 7), `${palette} paints ${hex}`);
    }
});

test("rolls that keep the skin or the hair still tell them apart", () => {
  const rolls = {
    hair: (config, seed) => randomizeCharacterComponent(config, schema, "hair", { seed, strength: 100 }),
    face: (config, seed) => randomizeCharacterComponent(config, schema, "face-and-eyes", { seed, strength: 100 }),
    colors: (config, seed) => randomizeCharacterComponent(config, schema, "colors", { seed, strength: 100 }),
    "colors, skin locked": (config, seed) => randomizeCharacterComponent({ ...config, locked: ["skinTone"] }, schema, "colors", { seed, strength: 100 }),
    "colors, hair locked": (config, seed) => randomizeCharacterComponent({ ...config, locked: ["hairColor"] }, schema, "colors", { seed, strength: 100 }),
    "everything, skin locked": (config, seed) => randomizeConfig({ ...config, locked: ["skinTone"] }, { seed }),
    "everything, hair locked": (config, seed) => randomizeConfig({ ...config, locked: ["hairColor"] }, { seed }),
  };
  for (const [name, roll] of Object.entries(rolls))
    for (const template of TEMPLATES)
      for (let seed = 1; seed <= 8; seed++) {
        const { hairColor, skinTone } = roll(make({}, [64, 96], template), seed).params;
        assert.ok(colorDistance(hairColor, skinTone) >= HAIR_SKIN_DISTANCE, `${name}: ${hairColor} on ${skinTone} (${template})`);
      }
});

// ---------------------------------------------------------------- what the studio says

test("a control that is switched off changes nothing", () => {
  const wrong = [];
  TEMPLATES.forEach((template, index) => {
    const base = make({}, [48, 64], template, { seed: index + 1 });
    const config = index % 2 ? randomizeConfig(base, { seed: index * 13, newSeed: false }) : base;
    config.params.view = ["front", "side", "back"][index % 3];
    const before = sameAs(config);
    const allowed = Math.ceil(before.filter(Boolean).length * 0.004);
    for (const { key, type, options, min, max } of schema) {
      const { active } = parameterStatus(key, config.params, detailResolution(48, 64));
      if (active) continue;
      const now = config.params[key];
      const value = type === "range" ? (now > (min + max) / 2 ? min : max) : type === "boolean" ? !now : type === "color" ? "#ff00aa" : options.findLast((option) => option !== now);
      const pixels = difference(sameAs({ ...config, params: { ...config.params, [key]: value } }), before);
      if (pixels > allowed) wrong.push(`${template} ${config.params.view} ${key} ${now} to ${value}: ${pixels} pixels`);
    }
  });
  assert.deepEqual(wrong, []);
});

test("the length slider is on for exactly the garments that have a hem to move", () => {
  const plain = { topStyle: "shirt", bottomStyle: "pants", outerwear: "none", footwear: "shoes" };
  for (const key of ["topStyle", "bottomStyle", "outerwear"])
    for (const option of optionsOf(key)) {
      const params = { ...plain, [key]: option };
      const [short, long] = [0, 100].map((skirtLength) => sameAs(make({ ...params, skirtLength }, [64, 96])));
      assert.equal(parameterStatus("skirtLength", make(params).params, 96).active, difference(short, long) > 0, `${key}: ${option}`);
    }
});

test("the size named for a feature is one where it has its full form", () => {
  for (const [template, size] of [["custom-character", [48, 64]], ["character-knight", [24, 48]], ["character-child-adventurer", [64, 64]], ["character-healer", [96, 128]]]) {
    const config = make({}, size, template);
    const heights = fullFormHeights(config);
    const budget = planCharacter(config).layout.budget;
    for (const [id, height] of Object.entries(heights)) {
      const width = Math.max(8, Math.min(512, Math.round((height * size[0]) / size[1])));
      assert.equal(planCharacter({ ...config, width, height }).layout.budget.features[id].level, 2, `${template}: ${id} at ${width}×${height}`);
    }
    const named = describeBudget(budget, heights).filter(({ cause, canvas }) => cause === "resolution" && canvas);
    assert.ok(named.length, template);
    for (const { id, canvas } of named) assert.equal(canvas, heights[id], id);
  }
});

test("remarks of the quality check reach the diagnostics", () => {
  const cases = [
    [make({ hairstyle: "none", facialHair: "none" }, [64, 96]), /no hair/],
    [make({ genderPresentation: "masculine", presentationStrength: 5 }, [32, 48]), /Presentation/],
  ];
  for (const [config, title] of cases) assert.ok(diagnoseCharacter(generate(config)).findings.some((finding) => title.test(finding.title)), String(title));
});

test("no figure is told that its light is wrong", () => {
  const blamed = [];
  for (const template of TEMPLATES)
    for (const [params, size] of [[{}, [64, 96]], [{ view: "side" }, [32, 48]], [{ lightDirection: "top-right", detailPreset: "showcase" }, [96, 128]]])
      for (const { area, level, title } of diagnoseCharacter(generate(make(params, size, template))).findings)
        if (area === "lighting" && level !== "info") blamed.push(`${template} ${JSON.stringify(params)}: ${title}`);
  assert.deepEqual(blamed, []);
  // The check still has to notice light from the wrong side, even on tiny figures.
  const missed = TEMPLATES.slice(0, 20).filter((template) => {
    const result = structuredClone(generate(make({}, [32, 48], template)));
    for (const part of result.rig) part.pixels = part.pixels.map((_, at) => part.pixels[at - 2 * (at % part.width) + part.width - 1]);
    return !diagnoseCharacter(result).findings.some(({ area, level }) => area === "lighting" && level !== "info");
  });
  assert.ok(missed.length <= 1, missed.join());
});

test("legs of different length count the same on either side", () => {
  const anatomy = (params) => generate(make(params, [64, 96])).quality.metrics.find(({ key }) => key === "anatomy").score;
  for (const length of [0, 15, 100]) assert.equal(anatomy({ leftLegLength: length }), anatomy({ rightLegLength: length }));
});

test("diagnostics can run as a job and give the same report", async () => {
  const result = generate(make({ animation: "walk" }, [48, 64], "character-rogue"));
  // What a worker receives: a copy without functions.
  const copy = structuredClone(result);
  const client = new GenerationClient();
  client.enabled = false;
  assert.deepEqual(await client.run({ type: "diagnose", result: copy }), diagnoseCharacter(result));
});

// ---------------------------------------------------------------- poses on narrow canvases

const CLIPS = optionsOf("animation").filter((animation) => animation !== "none");
const ENDS = ["left-hand", "right-hand", "left-foot", "right-foot"];

// Pixels of a figure outside its canvas, by part.
function outside({ rig, frames, width, height }) {
  const pad = Math.max(width, height);
  const wide = width + 2 * pad;
  const moved = rig.map((part, id) => ({ ...part, ...(part.parent ? {} : { x: part.x + pad, y: part.y + pad }), pixels: part.pixels.map((value) => (value < 0 ? -1 : id)) }));
  const lost = {};
  rasterizeRig(moved, frames[0].pose, wide, height + 2 * pad).forEach((id, index) => {
    const x = (index % wide) - pad;
    const y = Math.floor(index / wide) - pad;
    if (id >= 0 && (x < 0 || y < 0 || x >= width || y >= height)) lost[rig[id].id] = (lost[rig[id].id] || 0) + 1;
  });
  return lost;
}

test("hair, capes and tails end inside the canvas", () => {
  const cut = [];
  const check = (label, params, size) => {
    for (const [id, count] of Object.entries(outside(generate(make(params, size)))))
      if (/^hair|^(cape|tail|accessory|headwear)$/.test(id) && count > 3) cut.push(`${label} ${size.join("×")}: ${count} pixels of ${id}`);
  };
  for (const size of [[32, 48], [64, 96]])
    for (const view of ["front", "side", "back"]) {
      // Broad hair on a head that nearly fills the canvas.
      for (const hairstyle of optionsOf("hairstyle"))
        for (const headBodyRatio of [2, 3.4]) check(`${hairstyle} ${view}`, { hairstyle, view, headBodyRatio, headWidth: 100, hairVolume: 100, hairThickness: 100, hairLength: 100, accessory: "headphones" }, size);
      // A figure that sits or kneels is lower than the one its clothes were cut for.
      for (const pose of ["standing", "sitting", "kneeling"])
        for (const worn of [{ outerwear: "cape" }, { outerwear: "cloak" }, { tail: "cat" }, { tail: "fox" }, { tail: "dragon" }, { hairstyle: "long-flowing", hairLength: 100 }, { hairstyle: "twintails-long", hairLength: 100 }])
          for (const headBodyRatio of [2.4, 6]) check(`${Object.values(worn)[0]} ${pose} ${view}`, { ...worn, pose, view, headBodyRatio }, size);
    }
  // Broad hips leave next to no room beside them. From the front the tail would
  // then be hidden behind the arm, so it may touch the edge there.
  for (const view of ["side", "back"])
    for (const tail of ["cat", "fox", "dragon"])
      for (const headBodyRatio of [5, 7]) check(`${tail} tail, broad hips, ${view}`, { tail, view, headBodyRatio, hipWidth: 100 }, [24, 48]);
  assert.deepEqual(cut, []);
});

test("hair that has room keeps its full swing", () => {
  // The limit is the canvas and nothing else: on a wide canvas the same head has the same hair.
  const artwork = (size) => generate(make({ hairstyle: "twintails-curled", hairVolume: 60, headBodyRatio: 4 }, size)).rig.filter(({ id }) => id.startsWith("hair")).map(({ id, width, height }) => [id, width, height]);
  assert.deepEqual(artwork([128, 128]), artwork([256, 128]));
  const span = (size) => artwork(size).find(([id]) => id === "hair-tails")[1];
  assert.ok(span([40, 128]) < span([128, 128]), "a narrow canvas changes nothing");
});

test("a strand on top of tall hair does not lose its middle", () => {
  for (const hairstyle of ["wolf-cut", "curly", "afro", "undercut", "ahoge"])
    for (const size of [[48, 64], [96, 128]]) {
      const { findings } = diagnoseCharacter(generate(make({ hairstyle, ahoge: true, hairVolume: 90, height: 100, headBodyRatio: 2.4 }, size)));
      assert.deepEqual(findings.filter(({ title }) => /loose/.test(title)), [], `${hairstyle} ${size.join("×")}`);
    }
});

test("limbs that are kept on the canvas do not jump between frames", () => {
  const jumping = [];
  let clips = 0;
  for (const [width, height] of [[24, 48], [48, 64], [64, 96]])
    for (const template of ["custom-character", "character-knight", "character-mage", "character-angel", "character-child-adventurer", "character-boss"])
      for (const view of ["front", "side"])
        for (const animation of CLIPS) {
          const result = generate(make({ animation, view }, [width, height], template));
          const stance = weaponStance(result.effective, result.layout);
          const own = buildCharacterFrames(result.rig, { ...result.values, seed: result.seed, weaponStance: Object.keys(stance).length ? stance : null });
          const joints = (frames) => frames.map(({ pose }) => boneTransforms({ rig: result.rig, pixelSnap: false }, pose));
          const [planned, shown] = [joints(own), joints(result.frames)];
          const step = (list, index, id) => Math.hypot(list[index + 1][id].x - list[index][id].x, list[index + 1][id].y - list[index][id].y);
          clips++;
          // How much farther a hand or foot travels between two frames than the clip asks for.
          const extra = Math.max(...ENDS.flatMap((id) => shown.slice(1).map((_, index) => step(shown, index, id) - step(planned, index, id))));
          if (extra > height * 0.1) jumping.push(`${width}×${height} ${template} ${view} ${animation}: ${extra.toFixed(1)}`);
        }
  assert.ok(jumping.length <= clips * 0.01, `${jumping.length} of ${clips} clips jump\n${jumping.join("\n")}`);
});

test("from behind, the order of the parts fits the pose that is shown", () => {
  const hidden = (rig) => rig.slice(0, rig.findIndex(({ id }) => id === "torso")).map(({ id }) => id).filter((id) => /-(forearm|hand)$/.test(id)).sort();
  for (const size of [[24, 48], [48, 64], [96, 128]])
    for (const template of ["custom-character", "character-knight", "character-mage"])
      for (const params of [...optionsOf("pose").map((pose) => ({ pose })), ...CLIPS.map((animation) => ({ animation }))]) {
        const { rig, frames, layout } = generate(make({ ...params, view: "back" }, size, template));
        const arms = [...rig].sort((a, b) => /-(forearm|hand)$/.test(a.id) - /-(forearm|hand)$/.test(b.id));
        assert.deepEqual(hidden(rig), hidden(layerFoldedArms(arms, frames, layout)), `${size.join("×")} ${template} ${JSON.stringify(params)}`);
      }
});
