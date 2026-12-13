// Regenerate the representative character visual-regression fixtures.
// Usage: npm run fixtures:characters
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { defaultConfig, generate } from "../src/pixel/generators/index.js";
import { rasterizeRig } from "../src/pixel/generators/animation/keyframes.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const OUT_DIR = join(ROOT, "tests/fixtures/characters");
const JSON_PATH = join(ROOT, "tests/fixtures/character-visual.json");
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