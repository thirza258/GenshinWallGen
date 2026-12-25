// Regenerate the representative character visual-regression fixtures.
// Usage: npm run fixtures:characters
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { defaultConfig, generate } from "../src/pixel/generators/index.js";
import { rasterizeRig } from "../src/pixel/generators/animation/keyframes.js";
import { characterSchemaFor } from "../src/pixel/generators/characters/index.js";
import { STYLE_PRESETS } from "../src/pixel/generators/core/styles.js";
import { CHARACTER_ARCHETYPES } from "../src/pixel/character-engine/archetypes.js";
import { DETAIL_PRESETS } from "../src/pixel/character-engine/detail.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const OUT_DIR = join(ROOT, "tests/fixtures/characters");
const JSON_PATH = join(ROOT, "tests/fixtures/character-visual.json");
const MATRIX_PATH = join(ROOT, "tests/fixtures/character-matrix.json");
const MATRIX_SEED = 90210;
mkdirSync(OUT_DIR, { recursive: true });

const CASES = [
  { name: "knight-128", template: "character-knight", seed: 204812, width: 128, height: 128 },
  { name: "mage-128", template: "character-female-mage", seed: 204813, width: 128, height: 128 },
  { name: "student-64", template: "character-student", seed: 204814, width: 64, height: 64 },
  { name: "companion-128", template: "character-companion", seed: 204815, width: 128, height: 128 },
  { name: "chibi-64", template: "character-child-adventurer", seed: 204816, width: 64, height: 64 },
  { name: "cyberpunk-128", template: "character-cyberpunk", seed: 204817, width: 128, height: 128 },
  { name: "student-side-128", template: "character-student", seed: 204818, width: 128, height: 128, params: { view: "side" } },
  { name: "student-back-128", template: "character-student", seed: 204819, width: 128, height: 128, params: { view: "back" } },
];

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let index = 0; index < buffer.length; index++) {
    let value = (crc ^ buffer[index]) & 0xff;
    for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    crc = value ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const content = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(content));
  return Buffer.concat([length, content, crc]);
}

function writePng(path, pixels, width, height, palette) {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 3 + 1)] = 0;
    for (let x = 0; x < width; x++) {
      const value = pixels[y * width + x];
      const hex = value >= 0 ? palette[value] || "#ff00ff" : "#f5f3e9";
      const offset = y * (width * 3 + 1) + 1 + x * 3;
      raw[offset] = parseInt(hex.slice(1, 3), 16);
      raw[offset + 1] = parseInt(hex.slice(3, 5), 16);
      raw[offset + 2] = parseInt(hex.slice(5, 7), 16);
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 2;
  writeFileSync(path, Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]));
}

function hashPixels(pixels) {
  let hash = 0x811c9dc5;
  for (const value of pixels) {
    hash ^= value + 1;
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

const fixtures = [];
for (const entry of CASES) {
  const config = defaultConfig("character", entry.template, {
    seed: entry.seed,
    width: entry.width,
    height: entry.height,
    palette: "Storybook",
    style: "16-bit-rpg",
    params: entry.params || {},
  });
  const result = generate(config);
  const pixels = rasterizeRig(result.rig, result.frames[0].pose, result.width, result.height, {
    pixelSnap: true,
  });
  writePng(join(OUT_DIR, `${entry.name}.png`), pixels, result.width, result.height, result.palette);
  fixtures.push({
    name: entry.name,
    template: entry.template,
    seed: entry.seed,
    width: entry.width,
    height: entry.height,
    params: entry.params || {},
    hash: hashPixels(pixels),
    opaquePixels: pixels.filter((value) => value >= 0).length,
    colorsUsed: new Set(pixels.filter((value) => value >= 0)).size,
    quality: result.quality.overall,
  });
}

writeFileSync(
  JSON_PATH,
  `${JSON.stringify({ note: "Regenerate with npm run fixtures:characters after intentional visual changes.", fixtures }, null, 2)}\n`,
);
console.log(`Wrote ${fixtures.length} character fixtures to ${JSON_PATH}`);

// The matrix holds one entry per archetype and paired cases for every large
// design choice. Hashes catch unintended changes; the sheets are for people,
// who should look at them before committing a new set.
const PLAIN = { topStyle: "shirt", bottomStyle: "pants", hairstyle: "short-layered" };
const vary = (group, key, values, params = PLAIN, size = 128) =>
  values.map((value) => ({
    group, name: `${key}=${value}@${size}`, template: "custom-character", size, params: { ...params, [key]: value },
  }));
const optionsOf = (key) =>
  characterSchemaFor("custom-character").find((descriptor) => descriptor.key === key);
const listed = (key) =>
  optionsOf(key).options.filter((option) => option !== "custom" && !optionsOf(key).aliases?.[option]);

const MATRIX = [
  ...CHARACTER_ARCHETYPES.map(({ id }) => ({ group: "archetypes", name: id, template: `character-${id}`, size: 64, params: {} })),
  ...[64, 128].flatMap((size) => [
    ...vary("profiles", "genderPresentation", listed("genderPresentation"), { ...PLAIN, presentationStrength: 100 }, size),
    ...vary("profiles", "bodyFrame", listed("bodyFrame"), PLAIN, size),
  ]),
  ...vary("profiles", "presentationStrength", [0, 25, 50, 75, 100], { ...PLAIN, genderPresentation: "feminine" }),
  ...vary("profiles", "ageCategory", listed("ageCategory")),
  ...vary("profiles", "proportionPreset", listed("proportionPreset")),
  ...vary("face", "faceShape", listed("faceShape"), { ...PLAIN, hairstyle: "buzz" }),
  ...vary("face", "eyeStyle", listed("eyeStyle")),
  ...vary("face", "expression", listed("expression")),
  ...vary("hair", "hairstyle", listed("hairstyle"), { ...PLAIN, hairLength: 60 }),
  ...vary("clothing", "topStyle", listed("topStyle")),
  ...vary("clothing", "bottomStyle", listed("bottomStyle")),
  ...vary("clothing", "outerwear", listed("outerwear")),
  ...["front", "side", "back"].flatMap((view) =>
    [32, 64, 128].map((size) => ({
      group: "views", name: `adventurer-${view}@${size}`, template: "character-adventurer", size, params: { view },
    }))),
  // Every tier with three builds and outfits.
  ...["character-female-adventurer", "character-knight", "character-child-adventurer"].flatMap((template) =>
    [[16, 16], [24, 24], [24, 48], [32, 48], [48, 64], [64, 96], [96, 128], [128, 192], [192, 256]].map(([width, height]) => ({
      group: "tiers", name: `${template.replace("character-", "")}@${width}x${height}`, template, width, height, params: {},
    }))),
  ...[[24, 48], [64, 96], [128, 192]].flatMap(([width, height]) =>
    Object.keys(DETAIL_PRESETS).filter((id) => id !== "custom").map((detailPreset) => ({
      group: "presets", name: `${detailPreset}@${width}x${height}`, template: "character-battle-mage", width, height, params: { detailPreset },
    }))),
  ...STYLE_PRESETS.map(({ id }) => ({
    group: "styles", name: `style=${id}@96x128`, template: "character-adventurer", width: 96, height: 128, style: id, params: {},
  })),
  ...[[48, 64], [96, 128]].flatMap(([width, height]) =>
    listed("topMaterial").map((topMaterial) => ({
      group: "materials", name: `topMaterial=${topMaterial}@${width}x${height}`, template: "custom-character", width, height,
      params: { ...PLAIN, topMaterial },
    }))),
  ...listed("weaponMaterial").map((weaponMaterial) => ({
    group: "materials", name: `weaponMaterial=${weaponMaterial}@96x128`, template: "custom-character", width: 96, height: 128,
    params: { ...PLAIN, weapon: "axe", weaponMaterial },
  })),
  ...vary("hair", "hairTexture", listed("hairTexture"), { ...PLAIN, hairstyle: "medium-layered" }),
  ...["front", "side"].flatMap((view) =>
    [[48, 64], [96, 128]].flatMap(([width, height]) =>
      [0, 1, 2, 3].map((frame) => ({
        group: "frames", name: `walk-${view}-${frame}@${width}x${height}`, template: "character-female-student", width, height, frame,
        params: { animation: "walk", view },
      })))),
];

const groups = new Map();
const matrix = MATRIX.map((entry) => {
  const { group, template, size, width = size, height = size, style = "16-bit-rpg", frame = 0, params } = entry;
  const result = generate(defaultConfig("character", template, {
    seed: MATRIX_SEED, width, height, palette: "Storybook", style, params,
  }));
  const pixels = rasterizeRig(result.rig, result.frames[frame].pose, width, height, { pixelSnap: true });
  if (!groups.has(group)) groups.set(group, []);
  groups.get(group).push({ pixels, palette: result.palette, width, height });
  return { ...entry, hash: hashPixels(pixels) };
});
writeFileSync(
  MATRIX_PATH,
  `{"note":"Regenerate with npm run fixtures:characters after intentional visual changes.","seed":${MATRIX_SEED},"cases":[\n${matrix.map((entry) => JSON.stringify(entry)).join(",\n")}\n]}\n`,
);

function writeSheet(path, items, columns = 12) {
  const cellWidth = Math.max(...items.map((item) => item.width));
  const cellHeight = Math.max(...items.map((item) => item.height));
  const width = cellWidth * columns;
  const height = cellHeight * Math.ceil(items.length / columns);
  const palette = [];
  const lookup = new Map();
  const pixels = new Array(width * height).fill(-1);
  items.forEach((item, index) => {
    const left = (index % columns) * cellWidth + Math.floor((cellWidth - item.width) / 2);
    const top = Math.floor(index / columns) * cellHeight + cellHeight - item.height;
    item.pixels.forEach((value, offset) => {
      if (value < 0) return;
      const hex = item.palette[value];
      if (!lookup.has(hex)) lookup.set(hex, palette.push(hex) - 1);
      pixels[(top + Math.floor(offset / item.width)) * width + left + (offset % item.width)] = lookup.get(hex);
    });
  });
  writePng(path, pixels, width, height, palette);
}
// Groups with one row per size or build read best in rows of that length.
const COLUMNS = { tiers: 9, presets: 5, materials: 11, frames: 4 };
for (const [group, items] of groups) writeSheet(join(OUT_DIR, `sheet-${group}.png`), items, COLUMNS[group]);
console.log(`Wrote ${matrix.length} matrix cases and ${groups.size} contact sheets`);
