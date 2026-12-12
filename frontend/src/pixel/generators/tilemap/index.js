// Tilemap Studio: tileset generation and procedural map generation.
import { normalizeValues } from "../core/parameters.js";
import { resolvePalette } from "../core/palettes.js";
import {
  MAP_ALGORITHMS,
  generateMap,
  validateMap,
} from "./maps.js";
import {
  TILE_THEME_NAMES,
  generateTileset,
  renderMapToGrid,
} from "./tilesets.js";

export const TILEMAP_TEMPLATES = [
  {
    id: "dungeon-map",
    name: "Dungeon map",
    description: "Rooms, corridors and a connected spawn route for a dungeon crawl.",
    defaults: { algorithm: "room-corridor", theme: "stone", roomCount: 8 },
  },
  {
    id: "cave-map",
    name: "Cave map",
    description: "Organic cellular-automata caverns with a repaired walkable network.",
    defaults: { algorithm: "cellular", theme: "stone", density: 0.46 },
  },
  {
    id: "forest-map",
    name: "Forest map",
    description: "Open terrain with grass, water and rough ground.",
    defaults: { algorithm: "perlin", theme: "grass", density: 0.55 },
  },
  {
    id: "village-map",
    name: "Village map",
    description: "A graph of clearings joined by paths across grass.",
    defaults: { algorithm: "graph", theme: "grass" },
  },
  {
    id: "cave-wfc",
    name: "WFC cave",
    description: "Wave Function Collapse wall-and-floor layout with deterministic seeds.",
    defaults: { algorithm: "wfc", theme: "stone" },
  },
  {
    id: "tileset",
    name: "Autotile tileset",
    description: "A 16-, 47- or Wang-variant terrain atlas ready for a game engine.",
    defaults: { tilesetOnly: true, theme: "grass", rule: "47" },
  },
];

export const TILEMAP_TEMPLATE_BY_ID = Object.fromEntries(
  TILEMAP_TEMPLATES.map((template) => [template.id, template]),
);

export const TILEMAP_SCHEMA = [
  { key: "algorithm", label: "Map algorithm", type: "select", options: MAP_ALGORITHMS, default: "room-corridor", group: "Map", tier: "basic" },
  { key: "mapWidth", label: "Map width (cells)", type: "range", min: 8, max: 96, step: 1, default: 40, group: "Map", tier: "basic" },
  { key: "mapHeight", label: "Map height (cells)", type: "range", min: 8, max: 96, step: 1, default: 30, group: "Map", tier: "basic" },
  { key: "density", label: "Terrain density", type: "range", min: 0.1, max: 0.8, step: 0.01, default: 0.46, group: "Map", tier: "advanced" },
  { key: "iterations", label: "Cellular iterations", type: "range", min: 1, max: 8, step: 1, default: 4, group: "Map", tier: "advanced" },
  { key: "roomCount", label: "Room count", type: "range", min: 2, max: 24, step: 1, default: 8, group: "Map", tier: "advanced" },
  { key: "minRoomSize", label: "Minimum room size", type: "range", min: 3, max: 16, step: 1, default: 7, group: "Map", tier: "advanced" },
  { key: "repair", label: "Repair disconnected areas", type: "boolean", default: true, group: "Map", tier: "advanced" },
  { key: "theme", label: "Terrain theme", type: "select", options: TILE_THEME_NAMES, default: "grass", group: "Tiles", tier: "basic" },
  { key: "tileSize", label: "Tile size", type: "range", min: 4, max: 32, step: 1, default: 12, group: "Tiles", tier: "basic" },
  { key: "rule", label: "Autotile rule", type: "select", options: ["16", "47", "wang"], default: "47", group: "Tiles", tier: "advanced" },
  { key: "tilesetOnly", label: "Generate tileset only", type: "boolean", default: false, group: "Tiles", tier: "advanced" },
  { key: "showGrid", label: "Show cell grid in preview", type: "boolean", default: false, group: "Preview", tier: "advanced" },
];

export function tilemapSchemaFor(id) {
  const template = TILEMAP_TEMPLATE_BY_ID[id];
  if (!template) throw new Error(`Unknown tilemap template: ${id}`);
  return TILEMAP_SCHEMA.map((descriptor) =>
    template.defaults?.[descriptor.key] !== undefined
      ? { ...descriptor, default: template.defaults[descriptor.key] }
      : descriptor,
  );
}

export function tilemapDefaults(id) {
  return normalizeValues(tilemapSchemaFor(id), {});
}

export function generateTilemap(config) {
  const template = TILEMAP_TEMPLATE_BY_ID[config.template];
  if (!template) throw new Error(`Unknown tilemap template: ${config.template}`);
  const values = normalizeValues(tilemapSchemaFor(config.template), config.params);
  if (values.tilesetOnly || config.template === "tileset") {
    const tileset = generateTileset({
      theme: values.theme,
      tileSize: values.tileSize,
      rule: values.rule,
      palette: config.palette,
      colorMode: config.colorMode,
      seed: config.seed,
      engineVersion: config.engineVersion,
    });
    return {
      ...tileset,
      kind: "tileset",
      template: config.template,
      config,
      values,
      width: tileset.atlas.width,
      height: tileset.atlas.height,
    };
  }
  const map = generateMap({
    width: values.mapWidth,
    height: values.mapHeight,
    algorithm: values.algorithm,
    density: values.density,
    iterations: values.iterations,
    roomCount: values.roomCount,
    minRoomSize: values.minRoomSize,
    repair: values.repair,
    seed: config.seed,
  });
  const validation = validateMap(map);
  const paletteHexes = resolvePalette(config, null);
  const grid = renderMapToGrid(map.map, map.width, map.height, {
    tileSize: values.tileSize,
    palette: paletteHexes,
    theme: values.theme,
    seed: config.seed,
  });
  return {
    kind: "map",
    template: config.template,
    templateVersion: 1,
    engineVersion: config.engineVersion,
    width: grid.width,
    height: grid.height,
    palette: paletteHexes,
    paletteName: config.palette,
    seed: config.seed,
    config,
    values,
    map,
    validation,
    pixels: grid.toArray(),
    layers: [
      {
        key: "map",
        name: "Tile map",
        ratio: 1,
        opacity: 1,
        blend: "source-over",
        pixels: grid.toArray(),
      },
    ],
    notes: [
      `${map.width} × ${map.height} cells`,
      `${map.stats.floor} walkable cells`,
      validation.valid ? "Valid connected map" : "Map has validation issues",
    ],
  };
}

export { generateMap, validateMap, renderMapToGrid, TILE_THEME_NAMES };