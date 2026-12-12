// Procedural tilesets: terrain themes, autotile variants and atlas packing.
import { Grid } from "../core/pixels.js";
import { createRandom } from "../core/seed.js";
import { makePaletteContext } from "../core/color.js";
import { resolvePalette } from "../core/palettes.js";

export const TILE_THEMES = {
  grass: { name: "Grass", colors: ["#4e7052", "#89aa75", "#b7cba2", "#354f45"], style: "grass" },
  dirt: { name: "Dirt", colors: ["#78503e", "#a57c5b", "#dc9b72", "#5b3a2e"], style: "speckle" },
  sand: { name: "Sand", colors: ["#c2b087", "#efd3a3", "#ffe9c7", "#a96c50"], style: "dots" },
  snow: { name: "Snow", colors: ["#c2ccd8", "#e8eee8", "#fffaf0", "#8b96a8"], style: "speckle" },
  stone: { name: "Stone", colors: ["#5d6578", "#8b96a8", "#aebccc", "#38445f"], style: "brick" },
  water: { name: "Water", colors: ["#46787d", "#6aa9b0", "#a5d5df", "#1d2b53"], style: "water" },
  lava: { name: "Lava", colors: ["#7e2553", "#ff004d", "#ffa300", "#ffec27"], style: "lava" },
  floor: { name: "Floor", colors: ["#78503e", "#a57c5b", "#dc9b72", "#4b332a"], style: "planks" },
  roof: { name: "Roof", colors: ["#714735", "#b86e4b", "#dc9b72", "#4b332a"], style: "shingles" },
  platform: { name: "Platform", colors: ["#5f574f", "#8b96a8", "#c2c3c7", "#38323b"], style: "platform" },
  void: { name: "Void", colors: ["#151222", "#22283f", "#3d4560", "#090d24"], style: "void" },
  decoration: { name: "Decoration", colors: ["#816594", "#b7a0c9", "#e1b568", "#644565"], style: "ornament" },
};

export const TILE_THEME_NAMES = Object.keys(TILE_THEMES);

function drawEdge(grid, x, y, size, edge, color) {
  if (edge === "top") grid.rect(x, y, size, 1, color);
  if (edge === "bottom") grid.rect(x, y + size - 1, size, 1, color);
  if (edge === "left") grid.rect(x, y, 1, size, color);
  if (edge === "right") grid.rect(x + size - 1, y, 1, size, color);
}

export function renderTile(tileSize, mask, themeId, palette, seed = 1, rule = "47") {
  const theme = TILE_THEMES[themeId] || TILE_THEMES.grass;
  const grid = new Grid(tileSize, tileSize, -1);
  const rng = createRandom(seed, `${themeId}:${mask}:${rule}`);
  const colors = theme.colors.map((hex) => palette.nearest(hex));
  const [base, mid, light, dark] = colors;
  grid.fill(base);
  // Base texture.
  const style = theme.style;
  if (style === "grass") {
    for (let i = 0; i < tileSize * 1.4; i++) {
      const x = rng.int(0, tileSize - 1);
      const y = rng.int(1, tileSize - 1);
      grid.set(x, y, rng.chance(0.6) ? mid : light);
      if (rng.chance(0.25)) grid.set(x, y - 1, mid);
    }
  } else if (style === "speckle" || style === "dots") {
    for (let i = 0; i < tileSize * 1.2; i++) {
      grid.set(rng.int(0, tileSize - 1), rng.int(0, tileSize - 1), rng.chance(0.5) ? mid : light);
    }
  } else if (style === "brick") {
    const rowHeight = Math.max(2, Math.floor(tileSize / 4));
    for (let y = 0; y < tileSize; y += rowHeight) {
      grid.rect(0, y, tileSize, 1, dark);
      const offset = Math.floor(y / rowHeight) % 2 ? Math.floor(tileSize / 2) : 0;
      for (let x = offset; x < tileSize; x += Math.max(3, Math.floor(tileSize / 2)))
        grid.rect(x, y, 1, rowHeight, dark);
      for (let x = 0; x < tileSize; x++)
        if ((x + y) % 7 === 0) grid.set(x, y + 1, mid);
    }
  } else if (style === "water") {
    for (let y = 0; y < tileSize; y++)
      for (let x = 0; x < tileSize; x++) {
        const value = Math.sin((x + y * 0.7) / 2) * 0.5 + 0.5;
        if (value > 0.7) grid.set(x, y, light);
        else if (value > 0.5) grid.set(x, y, mid);
      }
    grid.rect(0, 0, tileSize, 1, light);
  } else if (style === "lava") {
    for (let y = 0; y < tileSize; y++)
      for (let x = 0; x < tileSize; x++) {
        const value = Math.sin(x * 0.8 + Math.cos(y * 0.6) * 2) * 0.5 + 0.5;
        grid.set(x, y, value > 0.72 ? light : value > 0.42 ? mid : base);
      }
  } else if (style === "planks") {
    for (let y = 0; y < tileSize; y += Math.max(2, Math.floor(tileSize / 3))) {
      grid.rect(0, y, tileSize, 1, dark);
      grid.rect(0, y + 1, tileSize, 1, mid);
    }
    for (let x = 2; x < tileSize; x += Math.max(3, Math.floor(tileSize / 2))) grid.rect(x, 0, 1, tileSize, dark);
  } else if (style === "shingles") {
    for (let y = 0; y < tileSize; y += 2)
      for (let x = (y % 4 ? 2 : 0); x < tileSize; x += 4)
        grid.rect(x, y, 3, 1, mid);
  } else if (style === "platform") {
    grid.rect(0, 0, tileSize, 1, light);
    grid.rect(0, 1, tileSize, 1, mid);
    for (let x = 2; x < tileSize; x += 4) grid.rect(x, 2, 1, tileSize - 2, dark);
  } else if (style === "ornament") {
    grid.ellipse(tileSize / 2, tileSize / 2, tileSize * 0.24, tileSize * 0.24, mid);
    grid.ellipse(tileSize / 2, tileSize / 2, tileSize * 0.1, tileSize * 0.1, light);
  }
  // Autotile edges. Bits: N=1 E=2 S=4 W=8.
  if (!(mask & 1)) drawEdge(grid, 0, 0, tileSize, "top", dark);
  if (!(mask & 2)) drawEdge(grid, 0, 0, tileSize, "right", dark);
  if (!(mask & 4)) drawEdge(grid, 0, 0, tileSize, "bottom", dark);
  if (!(mask & 8)) drawEdge(grid, 0, 0, tileSize, "left", dark);
  if (rule === "47") {
    if ((mask & 3) === 3 && !(mask & 16)) grid.set(tileSize - 1, 0, dark);
    if ((mask & 6) === 6 && !(mask & 32)) grid.set(tileSize - 1, tileSize - 1, dark);
    if ((mask & 12) === 12 && !(mask & 64)) grid.set(0, tileSize - 1, dark);
    if ((mask & 9) === 9 && !(mask & 128)) grid.set(0, 0, dark);
  }
  return grid;
}

export function variantMasks(rule = "47") {
  if (rule === "16" || rule === "wang") return Array.from({ length: 16 }, (_, index) => index);
  return Array.from({ length: 256 }, (_, mask) => mask).filter(
    (mask) =>
      (!(mask & 16) || (mask & 3) === 3) &&
      (!(mask & 32) || (mask & 6) === 6) &&
      (!(mask & 64) || (mask & 12) === 12) &&
      (!(mask & 128) || (mask & 9) === 9),
  );
}

export function generateTileset(config) {
  const paletteHexes = resolvePalette(config, null);
  const palette = makePaletteContext(paletteHexes, {
    grayscaleMode: config.colorMode === "grayscale",
  });
  const theme = config.theme || "grass";
  const tileSize = Math.max(4, Math.min(64, Number(config.tileSize) || 16));
  const rule = ["16", "47", "wang"].includes(config.rule) ? config.rule : "47";
  const masks = variantMasks(rule);
  const tiles = masks.map((mask, index) => ({
    id: index,
    mask,
    grid: renderTile(tileSize, mask, theme, palette, config.seed + index, rule),
  }));
  const columns = Math.ceil(Math.sqrt(tiles.length));
  const rows = Math.ceil(tiles.length / columns);
  const atlas = new Grid(columns * tileSize, rows * tileSize, -1);
  tiles.forEach((tile, index) => {
    const x = (index % columns) * tileSize;
    const y = Math.floor(index / columns) * tileSize;
    atlas.blit(tile.grid, x, y);
  });
  return {
    kind: "tileset",
    theme,
    tileSize,
    rule,
    palette: palette.hexes,
    paletteName: config.palette,
    seed: config.seed,
    tiles: tiles.map((tile) => ({
      id: tile.id,
      mask: tile.mask,
      pixels: tile.grid.toArray(),
      width: tileSize,
      height: tileSize,
    })),
    atlas: {
      pixels: atlas.toArray(),
      width: atlas.width,
      height: atlas.height,
      columns,
      rows,
      tileSize,
    },
    tilesetTexture: true,
    engineVersion: config.engineVersion,
    template: "tileset",
    templateVersion: 1,
    width: tileSize,
    height: tileSize,
    config,
  };
}

export function autotileMask(map, width, height, x, y, rule = "47", solid = (value) => value !== 0) {
  const has = (dx, dy) => {
    const nx = x + dx;
    const ny = y + dy;
    return nx >= 0 && ny >= 0 && nx < width && ny < height && solid(map[ny * width + nx]);
  };
  let mask =
    (has(0, -1) ? 1 : 0) |
    (has(1, 0) ? 2 : 0) |
    (has(0, 1) ? 4 : 0) |
    (has(-1, 0) ? 8 : 0);
  if (rule === "47") {
    if ((mask & 3) === 3 && has(1, -1)) mask |= 16;
    if ((mask & 6) === 6 && has(1, 1)) mask |= 32;
    if ((mask & 12) === 12 && has(-1, 1)) mask |= 64;
    if ((mask & 9) === 9 && has(-1, -1)) mask |= 128;
  }
  return mask;
}

export function renderMapToGrid(map, width, height, options = {}) {
  const {
    tileSize = 12,
    palette = null,
    theme = "grass",
    seed = 1,
    style = null,
  } = options;
  const paletteHexes = palette || resolvePalette({ palette: "Storybook" }, style);
  const context = makePaletteContext(paletteHexes, {});
  const grid = new Grid(width * tileSize, height * tileSize, -1);
  const rng = createRandom(seed, "map-render");
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const value = map[y * width + x];
      if (value === 0) continue;
      const terrain =
        value === 2
          ? "water"
          : value === 3
            ? "stone"
            : value === 4
              ? "snow"
              : theme;
      const tile = renderTile(tileSize, 15, terrain, context, seed + x * 17 + y * 31);
      grid.blit(tile, x * tileSize, y * tileSize);
      if (value === 1 && rng.chance(0.06)) {
        const px = x * tileSize + rng.int(2, tileSize - 3);
        const py = y * tileSize + rng.int(2, tileSize - 3);
        grid.set(px, py, context.nearest("#53785b"));
        grid.set(px, py - 1, context.nearest("#89aa75"));
      }
    }
  // Exposed wall edges.
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      if (map[y * width + x] !== 0) continue;
      const neighbor =
        (x > 0 && map[y * width + x - 1]) ||
        (x < width - 1 && map[y * width + x + 1]) ||
        (y > 0 && map[(y - 1) * width + x]) ||
        (y < height - 1 && map[(y + 1) * width + x]);
      if (!neighbor) continue;
      const color = context.nearest("#38445f");
      const edge = tileSize / 8;
      if (x > 0 && map[y * width + x - 1])
        grid.rect(x * tileSize, y * tileSize, Math.max(1, edge), tileSize, color);
      if (x < width - 1 && map[y * width + x + 1])
        grid.rect((x + 1) * tileSize - Math.max(1, edge), y * tileSize, Math.max(1, edge), tileSize, color);
      if (y > 0 && map[(y - 1) * width + x])
        grid.rect(x * tileSize, y * tileSize, tileSize, Math.max(1, edge), color);
      if (y < height - 1 && map[(y + 1) * width + x])
        grid.rect(x * tileSize, (y + 1) * tileSize - Math.max(1, edge), tileSize, Math.max(1, edge), color);
    }
  return grid;
}