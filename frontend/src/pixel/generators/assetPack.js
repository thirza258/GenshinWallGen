// Coordinated game-asset pack generation: one style, palette and seed family.
import { normalizeSeed } from "./core/seed.js";
import { normalizeConfig } from "./core/validation.js";
import { backgroundDefaults } from "./background/index.js";
import { objectDefaults } from "./objects/index.js";
import { characterDefaults } from "./characters/index.js";
import { creatureDefaults } from "./characters/creature.js";
import { tilemapDefaults } from "./tilemap/index.js";
import { effectDefaults } from "./effects.js";
import { uiDefaults } from "./ui.js";
import { generateBackground } from "./background/index.js";
import { generateObject } from "./objects/index.js";
import { generateCharacter } from "./characters/index.js";
import { generateCreature } from "./characters/creature.js";
import { generateTilemap } from "./tilemap/index.js";
import { generateEffect } from "./effects.js";
import { generateUiAsset } from "./ui.js";
import { paletteByName } from "./core/palettes.js";

export const EXPORT_TARGETS = ["generic", "godot", "unity"];

export const PACK_THEMES = {
  "fantasy-forest": {
    name: "Fantasy forest",
    genre: "Fantasy RPG",
    backgrounds: ["forest", "fantasy", "landscape"],
    tileTheme: "grass",
    objects: ["oak-tree", "pine-tree", "sakura-tree", "bush", "rock", "log", "mushroom", "flower-cluster", "treasure-chest", "potion", "crystal", "signpost"],
    characters: ["character-ranger", "character-healer", "character-adventurer"],
    creatures: ["creature-quadruped"],
    effects: ["magic", "healing", "fire"],
    ui: ["button", "panel", "slot", "bar"],
    palette: "Storybook",
  },
  "cozy-village": {
    name: "Cozy village",
    genre: "Cozy life sim",
    backgrounds: ["village", "interior", "landscape"],
    tileTheme: "floor",
    objects: ["cottage", "shop", "stone-wall", "table", "chair", "bed", "bookshelf", "floor-lamp", "painting", "candle", "flower-cluster", "drink"],
    characters: ["character-merchant", "character-villager", "character-student"],
    creatures: ["creature-quadruped"],
    effects: ["smoke", "healing", "water"],
    ui: ["button", "dialog", "slot", "bar"],
    palette: "Storybook",
  },
  dungeon: {
    name: "Dungeon",
    genre: "Dungeon crawler",
    backgrounds: ["dungeon", "seamless-texture", "castle"],
    tileTheme: "stone",
    objects: ["rock", "crystal", "treasure-chest", "candle", "sword", "shield", "stone-wall", "tower", "dead-tree", "potion"],
    characters: ["character-knight", "character-mage", "character-adventurer"],
    creatures: ["creature-serpent", "creature-insect"],
    effects: ["fire", "explosion", "impact", "magic"],
    ui: ["button", "panel", "slot", "bar", "frame"],
    palette: "PICO-8",
  },
  cyberpunk: {
    name: "Cyberpunk",
    genre: "Cyberpunk RPG",
    backgrounds: ["cyberpunk-city", "city", "seamless-texture"],
    tileTheme: "platform",
    objects: ["computer", "robot", "sci-fi-crate", "machine", "signpost", "crystal", "potion", "shield"],
    characters: ["character-noble", "character-merchant", "character-knight"],
    creatures: ["creature-insect"],
    effects: ["electricity", "explosion", "projectile"],
    ui: ["button", "panel", "bar", "frame"],
    palette: "PICO-8",
  },
  sakura: {
    name: "Sakura garden",
    genre: "Romantic slice of life",
    backgrounds: ["landscape", "village", "temple"],
    tileTheme: "grass",
    objects: ["sakura-tree", "flower-cluster", "stone-wall", "shop", "table", "chair", "drink", "dessert", "painting", "floor-lamp", "signpost"],
    characters: ["character-student", "character-healer", "character-noble"],
    creatures: ["creature-quadruped"],
    effects: ["healing", "water", "magic"],
    ui: ["button", "dialog", "panel", "bar"],
    palette: "Storybook",
  },
  space: {
    name: "Space station",
    genre: "Sci-fi adventure",
    backgrounds: ["space", "cyberpunk-city", "seamless-texture"],
    tileTheme: "platform",
    objects: ["computer", "robot", "sci-fi-crate", "machine", "crystal", "magic-orb", "shield", "sword"],
    characters: ["character-noble", "character-merchant", "character-knight"],
    creatures: ["creature-flying", "creature-insect"],
    effects: ["electricity", "projectile", "explosion", "impact"],
    ui: ["button", "panel", "frame", "bar"],
    palette: "PICO-8",
  },
  desert: {
    name: "Desert caravan",
    genre: "Adventure",
    backgrounds: ["desert", "landscape", "ocean"],
    tileTheme: "sand",
    objects: ["rock", "dead-tree", "log", "treasure-chest", "potion", "signpost", "staff", "shield", "fruit"],
    characters: ["character-adventurer", "character-merchant", "character-ranger"],
    creatures: ["creature-serpent", "creature-quadruped"],
    effects: ["fire", "wind", "impact"],
    ui: ["button", "dialog", "slot"],
    palette: "Storybook",
  },
  snow: {
    name: "Snowfield",
    genre: "Winter adventure",
    backgrounds: ["snowfield", "forest", "castle"],
    tileTheme: "snow",
    objects: ["pine-tree", "rock", "log", "treasure-chest", "candle", "shield", "cottage", "tower"],
    characters: ["character-ranger", "character-knight", "character-healer"],
    creatures: ["creature-quadruped", "creature-flying"],
    effects: ["ice", "wind", "healing"],
    ui: ["button", "panel", "slot", "bar"],
    palette: "Storybook",
  },
};

export const PACK_THEME_NAMES = Object.keys(PACK_THEMES);

const slug = (text) =>
  String(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60) || "asset";

function configFor({ kind, template, seed, style, palette, size = 64, params = {}, exportTarget }) {
  const base = {
    kind,
    template,
    seed,
    palette,
    style,
    colorMode: "indexed",
    width: size,
    height: size,
    params,
    export: { target: exportTarget },
  };
  if (kind === "tilemap") {
    const defaults = tilemapDefaults(template);
    const tileSize = params.tileSize || defaults.tileSize;
    const width = defaults.tilesetOnly ? tileSize : defaults.mapWidth * tileSize;
    const height = defaults.tilesetOnly ? tileSize : defaults.mapHeight * tileSize;
    return normalizeConfig("tilemap", template, {
      ...base,
      width: Math.min(512, width),
      height: Math.min(512, height),
      params: { ...defaults, ...params },
    });
  }
  return normalizeConfig(kind, template, base);
}

export function buildAssetPack(config) {
  const themeId = PACK_THEMES[config.theme] ? config.theme : "fantasy-forest";
  const theme = PACK_THEMES[themeId];
  const style = config.style || "16-bit-rpg";
  const palette = config.palette || theme.palette;
  const masterSeed = normalizeSeed(config.seed, 1);
  const exportTarget = EXPORT_TARGETS.includes(config.exportTarget) ? config.exportTarget : "generic";
  const backgroundWidth = Math.max(64, Math.min(384, Number(config.backgroundWidth) || 256));
  const backgroundHeight = Math.round((backgroundWidth * 9) / 16);
  const assets = [];
  let cursor = 0;
  const nextSeed = () => normalizeSeed(masterSeed + 7919 * ++cursor, 1);
  const add = (asset) => {
    assets.push(asset);
    return asset;
  };

  const backgroundCount = Math.max(1, Math.min(5, Number(config.backgroundCount) || 3));
  for (let index = 0; index < backgroundCount; index++) {
    const template = theme.backgrounds[index % theme.backgrounds.length];
    const seed = nextSeed();
    add({
      id: `${themeId}-background-${index + 1}`,
      type: "background",
      kind: "background",
      name: `${theme.name} · ${template.replace(/-/g, " ")} ${index + 1}`,
      template,
      config: configFor({
        kind: "background",
        template,
        seed,
        theme: themeId,
        style,
        palette,
        size: backgroundWidth,
        params: {
          ...backgroundDefaults(template),
          ...(config.environmentOverrides || {}),
        },
        exportTarget,
      }),
      thumbnailWidth: backgroundWidth,
      thumbnailHeight: backgroundHeight,
    });
    const created = assets.at(-1);
    created.config.height = backgroundHeight;
    created.config.width = backgroundWidth;
  }

  if (config.includeTiles !== false) {
    const seed = nextSeed();
    const tileset = configFor({
      kind: "tilemap",
      template: "tileset",
      seed,
      theme: themeId,
      style,
      palette,
      params: { tilesetOnly: true, theme: theme.tileTheme, tileSize: config.tileSize || 16, rule: "47" },
      exportTarget,
    });
    add({
      id: `${themeId}-tileset`,
      type: "tileset",
      kind: "tilemap",
      name: `${theme.name} tileset`,
      template: "tileset",
      config: tileset,
    });
  }

  const objectCount = Math.max(1, Math.min(24, Number(config.objectCount) || 8));
  for (let index = 0; index < objectCount; index++) {
    const template = theme.objects[index % theme.objects.length];
    const seed = nextSeed();
    add({
      id: `${themeId}-object-${index + 1}-${slug(template)}`,
      type: "object",
      kind: "object",
      name: `${theme.name} · ${template.replace(/-/g, " ")}`,
      template,
      config: configFor({
        kind: "object",
        template,
        seed,
        theme: themeId,
        style,
        palette,
        size: config.objectSize || 64,
        params: objectDefaults(template),
        exportTarget,
      }),
    });
  }

  const characterCount = Math.max(1, Math.min(6, Number(config.characterCount) || 2));
  for (let index = 0; index < characterCount; index++) {
    const template = theme.characters[index % theme.characters.length];
    const seed = nextSeed();
    add({
      id: `${themeId}-character-${index + 1}`,
      type: "character",
      kind: "character",
      name: `${theme.name} · ${template.replace("character-", "")}`,
      template,
      config: configFor({
        kind: "character",
        template,
        seed,
        theme: themeId,
        style,
        palette,
        size: config.characterSize || 64,
        params: characterDefaults(template),
        exportTarget,
      }),
    });
  }

  if (config.includeCreatures !== false) {
    for (const template of theme.creatures || []) {
      const seed = nextSeed();
      add({
        id: `${themeId}-${template}`,
        type: "character",
        kind: "character",
        name: `${theme.name} · ${template.replace("creature-", "")}`,
        template,
        config: configFor({
          kind: "character",
          template,
          seed,
          theme: themeId,
          style,
          palette,
          size: config.characterSize || 64,
          params: creatureDefaults(template),
          exportTarget,
        }),
      });
    }
  }

  if (config.includeAnimations !== false && characterCount > 0) {
    const template = theme.characters[0];
    for (const animation of ["idle", "walk", "attack"]) {
      const seed = nextSeed();
      add({
        id: `${themeId}-animation-${animation}`,
        type: "animation",
        kind: "character",
        name: `${theme.name} · hero ${animation}`,
        template,
        config: configFor({
          kind: "character",
          template,
          seed,
          theme: themeId,
          style,
          palette,
          size: config.characterSize || 64,
          params: { ...characterDefaults(template), animation, fps: 12 },
          exportTarget,
        }),
      });
    }
  }

  if (config.includeEffects !== false)
    for (const effect of theme.effects) {
      const seed = nextSeed();
      add({
        id: `${themeId}-effect-${effect}`,
        type: "effect",
        kind: "effect",
        name: `${theme.name} · ${effect} VFX`,
        template: effect,
        config: configFor({
          kind: "effect",
          template: effect,
          seed,
          theme: themeId,
          style,
          palette,
          size: 32,
          params: effectDefaults(effect),
          exportTarget,
        }),
      });
    }

  if (config.includeUi !== false)
    for (const element of theme.ui) {
      const seed = nextSeed();
      add({
        id: `${themeId}-ui-${element}`,
        type: "ui",
        kind: "ui",
        name: `${theme.name} · ${element} UI`,
        template: element,
        config: configFor({
          kind: "ui",
          template: element,
          seed,
          theme: themeId,
          style,
          palette,
          size: 64,
          params: uiDefaults(element),
          exportTarget,
        }),
      });
    }

  const pack = {
    id: `pack-${themeId}-${masterSeed}`,
    version: 1,
    name: config.name || `${theme.name} pack`,
    theme: themeId,
    themeName: theme.name,
    genre: theme.genre,
    style,
    palette,
    paletteColors: paletteByName(palette),
    seed: masterSeed,
    exportTarget,
    assets,
    counts: {
      backgrounds: backgroundCount,
      objects: objectCount,
      characters: characterCount,
      tilesets: config.includeTiles !== false ? 1 : 0,
      effects: config.includeEffects !== false ? theme.effects.length : 0,
      ui: config.includeUi !== false ? theme.ui.length : 0,
    },
    naming: { prefix: themeId, target: exportTarget },
    createdAt: Date.now(),
  };
  pack.compatibility = checkPackStyle(pack);
  return pack;
}

export function checkPackStyle(pack) {
  const issues = [];
  const styles = new Set(pack.assets.map((asset) => asset.config.style));
  const palettes = new Set(pack.assets.map((asset) => asset.config.palette));
  if (styles.size > 1)
    issues.push({ level: "error", message: "Assets use more than one style preset." });
  if (palettes.size > 1)
    issues.push({ level: "warning", message: "Assets use more than one palette." });
  const targets = new Set(pack.assets.map((asset) => asset.config.export?.target));
  if (targets.size > 1)
    issues.push({ level: "warning", message: "Assets target different export pipelines." });
  return { valid: !issues.some((issue) => issue.level === "error"), issues, styles: [...styles], palettes: [...palettes] };
}

export function generateAsset(asset, hooks = {}) {
  const config = asset.config;
  if (config.kind === "background") return generateBackground(config, hooks);
  if (config.kind === "object") return generateObject(config, hooks);
  if (config.kind === "character") {
    if (config.template.startsWith("creature-")) return generateCreature(config, hooks);
    return generateCharacter(config, hooks);
  }
  if (config.kind === "tilemap") return generateTilemap(config, hooks);
  if (config.kind === "effect") return generateEffect(config, hooks);
  if (config.kind === "ui") return generateUiAsset(config, hooks);
  throw new Error(`Unknown pack asset kind: ${config.kind}`);
}

export async function generateAssetPackResults(pack, { onProgress = () => {}, isCancelled = () => false } = {}) {
  const results = [];
  for (let index = 0; index < pack.assets.length; index++) {
    if (isCancelled()) throw new Error("Asset pack generation cancelled.");
    onProgress({ progress: index / pack.assets.length, asset: pack.assets[index], index });
    const result = generateAsset(pack.assets[index]);
    results.push({
      assetId: pack.assets[index].id,
      type: pack.assets[index].type,
      name: pack.assets[index].name,
      config: pack.assets[index].config,
      result,
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  onProgress({ progress: 1, done: true });
  return { ...pack, results, compatibility: checkPackStyle(pack) };
}

export function packAssetConfigs(pack) {
  return pack.assets.map((asset) => ({
    asset_id: asset.id,
    asset_type: asset.type,
    generator: asset.template,
    generator_version: 1,
    seed: asset.config.seed,
    style_id: pack.style,
    palette_id: pack.palette,
    parameters: asset.config.params,
    components: [],
    layers: [],
    export_metadata: asset.config.export,
  }));
}