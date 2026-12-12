import test from "node:test";
import assert from "node:assert/strict";
import {
  createProject,
  validateProject,
  boneTransforms,
} from "../src/pixel/model.js";
import {
  defaultConfig,
  generate,
  randomizeComponentSeed,
} from "../src/pixel/generators/index.js";
import {
  applyResultToProject,
  bakePuppetToSprite,
  extractLayerAsProject,
  projectFromCharacter,
  projectFromFrames,
  projectFromGeneration,
  projectFromNodeImage,
  projectFromObject,
  projectFromReference,
  projectFromTileset,
  regenerateGeneratorLayer,
} from "../src/pixel/generators/apply.js";
import { pixelizeReference } from "../src/pixel/generators/reference.js";
import { Grid } from "../src/pixel/generators/core/pixels.js";
import { generateBackgroundLayer } from "../src/pixel/generators/background/index.js";
import { CHARACTER_TEMPLATES } from "../src/pixel/generators/characters/index.js";

const make = (kind, template, extra = {}) =>
  defaultConfig(kind, template, {
    seed: 31,
    width: 64,
    height: kind === "background" ? 36 : 64,
    palette: "Storybook",
    ...extra,
  });

test("every generation domain converts into a valid editable project", () => {
  const cases = [
    ["background", "forest"],
    ["object", "oak-tree"],
    ["character", "character-mage"],
    ["character", "character-knight"],
    ["effect", "magic"],
    ["ui", "panel"],
  ];
  for (const [kind, template] of cases) {
    const result = generate(make(kind, template));
    const project = projectFromGeneration(result, { name: template });
    assert.doesNotThrow(() => validateProject(project), template);
    assert.ok(project.generator, template);
    assert.equal(project.generator.template, result.template);
    assert.ok(project.layers.length >= 1);
  }
  const tileset = generate(make("tilemap", "tileset"));
  const tilesetProject = projectFromTileset(tileset);
  assert.doesNotThrow(() => validateProject(tilesetProject));
  const map = generate(make("tilemap", "dungeon-map"));
  const mapProject = projectFromGeneration(map, { scaleToProject: true });
  assert.doesNotThrow(() => validateProject(mapProject));
  assert.ok(mapProject.width <= 512 && mapProject.height <= 512);
});

test("generated backgrounds become multi-layer parallax projects and regenerate one layer", () => {
  const config = make("background", "landscape");
  const result = generate(config);
  const project = projectFromGeneration(result);
  assert.equal(project.mode, "background");
  assert.equal(project.layers.length, result.layers.length);
  assert.deepEqual(
    project.layers.map((layer) => layer.ratio),
    result.layers.map((layer) => layer.ratio),
  );
  const farLayer = project.layers.find(
    (layer) => project.generator.targets.layers[layer.id] === "far",
  );
  assert.ok(farLayer);
  const regenerated = generateBackgroundLayer(config, "far");
  const source = project.frames[0].cels[farLayer.id];
  assert.deepEqual(source.pixels, regenerated.pixels);
  const changed = regenerateGeneratorLayer(project, farLayer.id, {
    layers: [{ ...regenerated, pixels: regenerated.pixels.map((value) => value === -1 ? 0 : value) }],
  });
  assert.ok(changed);
  assert.ok(project.frames[0].cels[farLayer.id].pixels.some((value) => value >= 0));
});

test("objects stay modular when opened and rerolling a component does not move the base seed", () => {
  const config = make("object", "oak-tree", { width: 48, height: 48 });
  const result = generate(config);
  const project = projectFromObject(result);
  assert.equal(project.mode, "sprite");
  assert.equal(project.layers.length, Math.min(16, result.layers.length));
  assert.ok(project.layers.every((layer) => layer.name.length > 0));
  const key = result.layers.find((layer) => layer.key.startsWith("foliage"))?.key;
  assert.ok(key);
  const next = randomizeComponentSeed(config, key);
  assert.equal(next.seed, config.seed);
  assert.notEqual(next.componentSeeds[key], undefined);
  const rerolled = generate(next);
  const beforeLayer = result.layers.find((layer) => layer.key === key);
  const afterLayer = rerolled.layers.find((layer) => layer.key === key);
  assert.notDeepEqual(afterLayer.pixels, beforeLayer.pixels);
  assert.doesNotThrow(() => validateProject(projectFromObject(rerolled)));
});

test("characters keep their rig, animation tags and editable clothing after conversion", () => {
  const config = make("character", "character-adventurer", {
    params: {
      animation: "walk",
      fps: 12,
      hairstyle: "long",
      topStyle: "coat",
      bottomStyle: "pants",
      footwear: "boots",
      accessory: "bag",
    },
  });
  const result = generate(config);
  assert.ok(result.rig.length <= 32);
  assert.ok(result.rig.length >= 12);
  assert.ok(result.frames.length >= 4);
  assert.ok(result.frames.every((frame) => frame.tag === "walk"));
  const project = projectFromCharacter(result);
  assert.equal(project.mode, "puppet");
  assert.equal(project.rig.length, result.rig.length);
  assert.deepEqual(
    project.rig.map((part) => part.id),
    result.rig.map((part) => part.id),
  );
  assert.doesNotThrow(() => validateProject(project));
  const transforms = boneTransforms(project, project.frames[0].pose);
  for (const part of project.rig) assert.ok(transforms[part.id]);
  const baked = bakePuppetToSprite(project);
  assert.equal(baked.mode, "sprite");
  assert.equal(baked.layers.length, 1);
  assert.ok(baked.frames.length >= project.frames.length);
  assert.doesNotThrow(() => validateProject(baked));
});

test("every character archetype and accessory combination opens as a valid project", () => {
  for (const template of CHARACTER_TEMPLATES) {
    const result = generate(
      make("character", template.id, { width: 48, height: 48 }),
    );
    assert.doesNotThrow(
      () => validateProject(projectFromCharacter(result)),
      template.id,
    );
  }
  const combinations = [
    {
      accessory: "earrings",
      weapon: "shield",
      gloves: "leather",
      socks: "long",
      topStyle: "overalls",
    },
    {
      accessory: "headphones",
      weapon: "shield",
      gloves: "metal",
      socks: "short",
      species: "dragon-like",
      tail: "dragon",
      headwear: "cap",
    },
    {
      accessory: "glasses",
      weapon: "staff",
      species: "cat-like",
      tail: "cat",
      expression: "embarrassed",
      glowingEyes: true,
      skinTone: "#dc9b72",
    },
  ];
  for (const params of combinations) {
    const result = generate(
      make("character", "custom-character", { width: 48, height: 48, params }),
    );
    assert.doesNotThrow(() => validateProject(projectFromCharacter(result)));
    assert.ok(result.rig.length <= 32);
  }
});

test("changing body proportions redraws the rig and keeps clothing attached", () => {
  const narrow = generate(
    make("character", "custom-character", {
      params: {
        shoulderWidth: 10,
        hipWidth: 10,
        topStyle: "sweater",
        bottomStyle: "pants",
      },
    }),
  );
  const broad = generate(
    make("character", "custom-character", {
      params: {
        shoulderWidth: 95,
        hipWidth: 95,
        topStyle: "sweater",
        bottomStyle: "pants",
      },
    }),
  );
  const narrowTorso = narrow.rig.find((part) => part.id === "torso");
  const broadTorso = broad.rig.find((part) => part.id === "torso");
  assert.ok(broadTorso.width > narrowTorso.width);
  const narrowArm = boneTransforms(
    { rig: narrow.rig, pixelSnap: true },
    narrow.frames[0].pose,
  )["left-upper-arm"];
  const broadArm = boneTransforms(
    { rig: broad.rig, pixelSnap: true },
    broad.frames[0].pose,
  )["left-upper-arm"];
  assert.ok(broadArm.x !== narrowArm.x || broadArm.y !== narrowArm.y);
  assert.doesNotThrow(() => validateProject(projectFromCharacter(broad)));
});

test("creatures animate with legs, tail and wings while remaining within rig limits", () => {
  const flying = generate(make("character", "creature-flying"));
  assert.equal(flying.creature, true);
  assert.ok(flying.rig.some((part) => part.id === "wing-left"));
  assert.ok(flying.rig.some((part) => part.id === "tail-1"));
  assert.ok(flying.frames.length >= 4);
  const project = projectFromCharacter(flying);
  assert.doesNotThrow(() => validateProject(project));
  assert.equal(project.mode, "puppet");
  const serpent = generate(make("character", "creature-serpent"));
  assert.equal(serpent.rig.filter((part) => part.id.startsWith("leg-")).length, 0);
  assert.doesNotThrow(() => validateProject(projectFromCharacter(serpent)));
});

test("reference conversion opens as a layered project with the extracted palette preserved", () => {
  const width = 24;
  const height = 24;
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const inside = i % 7 !== 0;
    rgba[i * 4] = inside ? 200 : 255;
    rgba[i * 4 + 1] = inside ? 80 : 255;
    rgba[i * 4 + 2] = inside ? 60 : 255;
    rgba[i * 4 + 3] = 255;
  }
  const result = pixelizeReference({
    rgba,
    width,
    height,
    outWidth: 16,
    outHeight: 16,
    paletteSize: 5,
    layers: true,
  });
  const project = projectFromReference(result);
  assert.deepEqual(project.palette, result.palette);
  assert.equal(project.layers.length, 3);
  assert.doesNotThrow(() => validateProject(project));
});

test("applying a generated scene adds editable layers and respects the layer budget", () => {
  const base = createProject({ width: 64, height: 36, mode: "sprite" });
  base.layers[0].name = "Artwork";
  const scene = generate(make("background", "village", { width: 64, height: 36 }));
  const applied = applyResultToProject(base, scene);
  assert.equal(applied.layers.length, scene.layers.length);
  assert.equal(base.layers.at(-1).name, "Artwork");
  assert.doesNotThrow(() => validateProject(base));
  const object = generate(make("object", "treasure-chest", { width: 32, height: 32 }));
  const before = base.layers.length;
  applyResultToProject(base, object);
  assert.ok(base.layers.length > before);
  assert.doesNotThrow(() => validateProject(base));
});

test("applying a character replaces the rig and poses while preserving layer artwork", () => {
  const base = createProject({ mode: "sprite", width: 64, height: 64 });
  const artwork = base.frames[0].cels[base.layers[0].id];
  artwork.pixels[0] = 3;
  const character = generate(make("character", "character-knight"));
  applyResultToProject(base, character);
  assert.equal(base.mode, "puppet");
  assert.equal(base.rig.length, character.rig.length);
  assert.equal(base.frames[0].cels[base.layers[0].id].pixels[0], 3);
  assert.deepEqual(
    Object.keys(base.frames[0].pose).length,
    Object.keys(character.frames[0].pose).length,
  );
  assert.doesNotThrow(() => validateProject(base));
});

test("maps and tilesets apply to existing projects, scaling when necessary", () => {
  const base = createProject({ width: 128, height: 128 });
  const map = generate(make("tilemap", "cave-map"));
  applyResultToProject(base, map);
  assert.doesNotThrow(() => validateProject(base));
  const tileset = generate(make("tilemap", "tileset"));
  const base2 = createProject({ width: 96, height: 96 });
  applyResultToProject(base2, tileset);
  assert.doesNotThrow(() => validateProject(base2));
});

test("effects and UI states convert to sprite timelines", () => {
  const effect = generate(make("effect", "explosion", { width: 32, height: 32 }));
  const effectProject = projectFromFrames(effect);
  assert.equal(effectProject.frames.length, effect.frames.length);
  assert.doesNotThrow(() => validateProject(effectProject));
  const ui = generate(make("ui", "button"));
  const uiProject = projectFromFrames(ui);
  assert.equal(uiProject.frames.length, ui.frames.length);
  assert.ok(uiProject.frames.every((frame) => frame.tag));
  assert.doesNotThrow(() => validateProject(uiProject));
});

test("node graph images and extracted layers open as valid projected sprites", () => {
  const grid = new Grid(24, 24, -1);
  for (let y = 4; y < 20; y++)
    for (let x = 4; x < 20; x++) grid.set(x, y, 2 + ((x + y) % 6));
  const project = projectFromNodeImage(grid, ["#151222", "#38445f", "#638fba", "#a5d5df", "#efd3a3", "#fffaf0", "#89aa75", "#53785b"]);
  assert.equal(project.mode, "sprite");
  assert.equal(project.layers.length, 1);
  assert.doesNotThrow(() => validateProject(project));
  const original = createProject({ width: 24, height: 24 });
  original.frames[0].cels[original.layers[0].id].pixels[0] = 4;
  const extracted = extractLayerAsProject(original, original.layers[0].id, {
    name: "Extracted",
  });
  assert.doesNotThrow(() => validateProject(extracted));
});

test("import validation accepts generator metadata but rejects unsafe shapes", () => {
  const scene = generate(make("background", "landscape"));
  const project = projectFromBackgroundProject(scene);
  const roundTrip = validateProject(JSON.parse(JSON.stringify(project)));
  assert.equal(roundTrip.generator.kind, "background");
  const broken = JSON.parse(JSON.stringify(project));
  broken.generator.config = JSON.parse('{"evil":{"__proto__":{"polluted":true}}}');
  assert.throws(() => validateProject(broken));
  const missing = JSON.parse(JSON.stringify(project));
  missing.generator.kind = "unknown-generator";
  assert.throws(() => validateProject(missing));
});

function projectFromBackgroundProject(result) {
  return projectFromGeneration(result, { name: "metadata test" });
}