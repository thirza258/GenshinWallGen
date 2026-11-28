#!/usr/bin/env node
/**
 * Generates the built-in, original artwork used by GenshinWallGen Desktop.
 * Character portraits are deliberately abstract placeholders, not official art.
 * Run `npm run build:core` before this script.
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createCanvas, GlobalFonts, loadImage } from "@napi-rs/canvas";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const assetsDir = path.join(root, "assets");
const fontsDir = path.join(assetsDir, "fonts");

const core = await import(path.join(root, "packages/gwg-core/dist/index.js"));
const {
  CHARACTERS,
  BUILTIN_TEMPLATES,
  instantiateTemplate,
  renderProjectToCanvas,
  exportProjectBundle,
  sha256Hex,
  ELEMENT_COLORS,
  getElementGlyph,
} = core;

const esc = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

function elementGlyphSvg(element, x, y, size, color) {
  const s = size;
  const half = s / 2;
  const stroke = Math.max(3, s * 0.055);
  const paths = {
    Hydro: `<path d="M ${x} ${y - half} C ${x + half * 0.9} ${y - half * 0.1}, ${x + half * 0.75} ${y + half * 0.55}, ${x} ${y + half} C ${x - half * 0.75} ${y + half * 0.55}, ${x - half * 0.9} ${y - half * 0.1}, ${x} ${y - half} Z" fill="${color}" opacity=".9"/><path d="M ${x} ${y - half * 0.55} C ${x + half * 0.35} ${y - half * 0.05}, ${x + half * 0.25} ${y + half * 0.2}, ${x} ${y + half * 0.55} C ${x - half * 0.25} ${y + half * 0.2}, ${x - half * 0.35} ${y - half * 0.05}, ${x} ${y - half * 0.55} Z" fill="#ffffff" opacity=".5"/>`,
    Pyro: `<path d="M ${x} ${y - half} C ${x + half * 0.8} ${y - half * 0.15}, ${x + half * 0.55} ${y + half * 0.45}, ${x} ${y + half} C ${x - half * 0.55} ${y + half * 0.45}, ${x - half * 0.8} ${y - half * 0.15}, ${x} ${y - half} Z" fill="${color}"/><path d="M ${x} ${y - half * 0.2} C ${x + half * 0.3} ${y + half * 0.15}, ${x + half * 0.15} ${y + half * 0.5}, ${x} ${y + half * 0.65} C ${x - half * 0.15} ${y + half * 0.5}, ${x - half * 0.3} ${y + half * 0.15}, ${x} ${y - half * 0.2} Z" fill="#fff2d8" opacity=".85"/>`,
    Cryo: `<g stroke="${color}" stroke-width="${stroke}" stroke-linecap="round"><line x1="${x}" y1="${y - half}" x2="${x}" y2="${y + half}"/><line x1="${x - half * 0.87}" y1="${y - half * 0.5}" x2="${x + half * 0.87}" y2="${y + half * 0.5}"/><line x1="${x - half * 0.87}" y1="${y + half * 0.5}" x2="${x + half * 0.87}" y2="${y - half * 0.5}"/><path d="M ${x - half * 0.35} ${y - half * 0.65} L ${x} ${y - half} L ${x + half * 0.35} ${y - half * 0.65}"/><path d="M ${x - half * 0.35} ${y + half * 0.65} L ${x} ${y + half} L ${x + half * 0.35} ${y + half * 0.65}"/></g>`,
    Electro: `<path d="M ${x + half * 0.25} ${y - half} L ${x - half * 0.5} ${y + half * 0.1} L ${x - half * 0.02} ${y + half * 0.1} L ${x - half * 0.25} ${y + half} L ${x + half * 0.55} ${y - half * 0.15} L ${x + half * 0.05} ${y - half * 0.15} Z" fill="${color}"/>`,
    Dendro: `<path d="M ${x - half * 0.75} ${y + half * 0.55} C ${x - half * 0.7} ${y - half * 0.7}, ${x + half * 0.35} ${y - half * 0.85}, ${x + half * 0.75} ${y - half * 0.75} C ${x + half * 0.8} ${y + half * 0.25}, ${x - half * 0.1} ${y + half * 0.85}, ${x - half * 0.75} ${y + half * 0.55} Z" fill="${color}"/><path d="M ${x - half * 0.55} ${y + half * 0.4} C ${x - half * 0.15} ${y + half * 0.05}, ${x + half * 0.3} ${y - half * 0.25}, ${x + half * 0.62} ${y - half * 0.55}" stroke="#ffffff" stroke-width="${stroke}" stroke-linecap="round" opacity=".55" fill="none"/>`,
    Anemo: `<path d="M ${x - half * 0.8} ${y + half * 0.25} C ${x - half * 0.9} ${y - half * 0.5}, ${x - half * 0.1} ${y - half * 0.85}, ${x + half * 0.25} ${y - half * 0.5} C ${x + half * 0.55} ${y - half * 0.2}, ${x + half * 0.1} ${y + half * 0.1}, ${x - half * 0.2} ${y - half * 0.02} C ${x - half * 0.45} ${y - half * 0.1}, ${x - half * 0.35} ${y + half * 0.45}, ${x + half * 0.1} ${y + half * 0.55} C ${x + half * 0.55} ${y + half * 0.65}, ${x + half * 0.85} ${y + half * 0.3}, ${x + half * 0.7} ${y - half * 0.1}" stroke="${color}" stroke-width="${stroke}" fill="none" stroke-linecap="round"/>`,
    Geo: `<path d="M ${x} ${y - half} L ${x + half * 0.87} ${y - half * 0.5} L ${x + half * 0.87} ${y + half * 0.5} L ${x} ${y + half} L ${x - half * 0.87} ${y + half * 0.5} L ${x - half * 0.87} ${y - half * 0.5} Z" fill="none" stroke="${color}" stroke-width="${stroke}"/><path d="M ${x} ${y - half * 0.45} L ${x + half * 0.45} ${y} L ${x} ${y + half * 0.45} L ${x - half * 0.45} ${y} Z" fill="${color}" opacity=".85"/>`,
  };
  return paths[element] ?? paths.Geo;
}

function characterSvg(character, index) {
  const { colors } = character;
  const accent = colors.accent;
  const light = colors.light;
  const deep = colors.deep;
  const variant = index % 3;
  const seed = [...character.id].reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
  const particles = Array.from({ length: 16 }, (_, i) => {
    const angle = ((i * 137.5 + seed) % 360) * (Math.PI / 180);
    const radius = 280 + ((i * 73 + seed) % 190);
    const cx = 512 + Math.cos(angle) * radius;
    const cy = 600 + Math.sin(angle) * radius * 1.15;
    const r = 2 + ((i * 7 + seed) % 7);
    return `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r}" fill="${i % 3 === 0 ? light : accent}" opacity="${(0.18 + (i % 5) * 0.1).toFixed(2)}"/>`;
  }).join("");

  const hair =
    variant === 0
      ? `<path d="M 512 250 C 640 250 720 350 714 500 C 710 640 760 760 820 900 C 740 850 700 800 670 730 C 676 850 700 980 742 1080 C 650 1020 590 900 570 780 C 560 700 560 620 550 560 C 540 620 520 700 500 780 C 460 920 380 1030 280 1100 C 330 980 360 860 360 740 C 330 800 290 850 220 900 C 290 760 320 650 320 510 C 320 350 400 250 512 250 Z" fill="url(#hair)" opacity=".92"/>`
      : variant === 1
        ? `<path d="M 512 250 C 640 250 716 348 712 490 C 710 570 700 640 680 700 C 670 620 660 560 630 510 C 600 640 570 700 540 740 C 540 650 530 590 512 550 C 494 590 484 650 484 740 C 450 700 420 640 394 510 C 364 560 354 620 344 700 C 324 640 314 570 312 490 C 308 348 384 250 512 250 Z" fill="url(#hair)" opacity=".95"/>`
        : `<path d="M 512 250 C 632 250 714 344 710 490 C 708 600 730 700 780 800 C 700 790 650 760 620 700 C 610 810 620 930 650 1040 C 570 960 530 850 520 720 C 512 640 500 580 480 540 C 460 620 440 720 400 820 C 360 920 300 1010 230 1080 C 300 960 330 850 330 720 C 300 780 260 820 200 850 C 280 730 312 620 312 500 C 310 350 392 250 512 250 Z" fill="url(#hair)" opacity=".92"/>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1536" viewBox="0 0 1024 1536">
  <defs>
    <radialGradient id="aura" cx="50%" cy="38%" r="55%">
      <stop offset="0" stop-color="${accent}" stop-opacity=".42"/>
      <stop offset=".45" stop-color="${accent}" stop-opacity=".14"/>
      <stop offset="1" stop-color="${accent}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="body" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${deep}"/>
      <stop offset=".45" stop-color="#080b12"/>
      <stop offset="1" stop-color="${deep}"/>
    </linearGradient>
    <linearGradient id="hair" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${deep}"/>
      <stop offset=".5" stop-color="${accent}" stop-opacity=".55"/>
      <stop offset="1" stop-color="${deep}"/>
    </linearGradient>
    <linearGradient id="rim" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${light}"/>
      <stop offset=".35" stop-color="${accent}"/>
      <stop offset=".7" stop-color="${accent}" stop-opacity=".2"/>
      <stop offset="1" stop-color="${light}" stop-opacity=".15"/>
    </linearGradient>
    <filter id="blur"><feGaussianBlur stdDeviation="48"/></filter>
    <filter id="soft"><feGaussianBlur stdDeviation="14"/></filter>
  </defs>
  <g>
    <circle cx="512" cy="600" r="500" fill="url(#aura)" filter="url(#blur)"/>
    <circle cx="512" cy="500" r="300" fill="none" stroke="${accent}" stroke-opacity=".2" stroke-width="2" stroke-dasharray="3 16"/>
    <circle cx="512" cy="500" r="360" fill="none" stroke="${light}" stroke-opacity=".1" stroke-width="1"/>
    ${particles}
    <path d="M 210 1090 C 240 830 360 720 512 720 C 664 720 784 830 814 1090 L 900 1536 L 124 1536 Z" fill="url(#body)" stroke="url(#rim)" stroke-width="3"/>
    <path d="M 512 720 C 470 820 450 950 452 1100 C 454 1270 470 1410 512 1536 C 554 1410 570 1270 572 1100 C 574 950 554 820 512 720 Z" fill="${deep}" opacity=".65"/>
    <path d="M 300 980 C 390 1010 440 1050 470 1120" fill="none" stroke="${accent}" stroke-opacity=".35" stroke-width="2"/>
    <path d="M 724 980 C 634 1010 584 1050 554 1120" fill="none" stroke="${accent}" stroke-opacity=".35" stroke-width="2"/>
    <ellipse cx="512" cy="492" rx="132" ry="164" fill="url(#body)" stroke="url(#rim)" stroke-width="3"/>
    ${hair}
    <path d="M 430 700 C 470 735 554 735 594 700 C 570 770 454 770 430 700 Z" fill="${deep}" stroke="${accent}" stroke-opacity=".35" stroke-width="2"/>
    <circle cx="512" cy="1080" r="88" fill="none" stroke="${accent}" stroke-opacity=".38" stroke-width="2"/>
    <circle cx="512" cy="1080" r="66" fill="${accent}" opacity=".08"/>
    ${elementGlyphSvg(character.element, 512, 1080, 70, accent)}
    <path d="M 512 130 C 560 190 560 260 512 320 C 464 260 464 190 512 130 Z" fill="${accent}" opacity=".18" filter="url(#soft)"/>
    <text x="512" y="1440" text-anchor="middle" font-family="Inter, sans-serif" font-size="38" font-weight="600" letter-spacing="14" fill="${light}" fill-opacity=".26">${esc(character.name.toUpperCase())}</text>
    <text x="512" y="1478" text-anchor="middle" font-family="Inter, sans-serif" font-size="15" font-weight="500" letter-spacing="6" fill="${accent}" fill-opacity=".4">${esc(character.region.toUpperCase())} · ${esc(character.element.toUpperCase())}</text>
  </g>
</svg>`;
}

const BACKGROUNDS = [
  { id: "abyssal-tide", name: "Abyssal Tide", colors: ["#020814", "#06324f", "#0b6f8a"], angle: 135 },
  { id: "golden-hour", name: "Golden Hour", colors: ["#1a0f05", "#6b3d14", "#e0a74e"], angle: 110 },
  { id: "sakura-mist", name: "Sakura Mist", colors: ["#1a0a14", "#5e2346", "#e08bb6"], angle: 155 },
  { id: "verdant-hush", name: "Verdant Hush", colors: ["#041008", "#14452a", "#7fbf6a"], angle: 130 },
  { id: "electro-storm", name: "Electro Storm", colors: ["#080512", "#2c1650", "#8b63d8"], angle: 145 },
  { id: "frostfall", name: "Frostfall", colors: ["#06131c", "#1c4b63", "#9fd8e8"], angle: 160 },
  { id: "ember-dusk", name: "Ember Dusk", colors: ["#0e0504", "#4a1510", "#c75a3d"], angle: 120 },
  { id: "celestial-map", name: "Celestial Map", colors: ["#040711", "#12203e", "#6b7fc7"], angle: 140 },
  { id: "jade-terrace", name: "Jade Terrace", colors: ["#03100c", "#124a3c", "#6bc7a4"], angle: 115 },
  { id: "void-bloom", name: "Void Bloom", colors: ["#050208", "#2a0e3a", "#a45bd8"], angle: 150 },
];

function backgroundSvg(bg, index) {
  const [a, b, c] = bg.colors;
  const blobs = Array.from({ length: 5 }, (_, i) => {
    const cx = 200 + ((i * 587 + index * 191) % 2160);
    const cy = 120 + ((i * 431 + index * 263) % 1200);
    const rx = 320 + ((i * 137 + index * 89) % 520);
    const ry = 240 + ((i * 211 + index * 47) % 380);
    const color = i % 2 === 0 ? c : b;
    return `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${color}" opacity="${(0.14 + (i % 3) * 0.07).toFixed(2)}" filter="url(#blob)"/>`;
  }).join("");
  const stars = Array.from({ length: 70 }, (_, i) => {
    const x = (i * 467 + index * 233) % 2560;
    const y = (i * 293 + index * 149) % 1440;
    const r = i % 11 === 0 ? 2.2 : 0.9;
    return `<circle cx="${x}" cy="${y}" r="${r}" fill="#ffffff" opacity="${(0.08 + (i % 5) * 0.045).toFixed(2)}"/>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="2560" height="1440" viewBox="0 0 2560 1440">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1" gradientTransform="rotate(${bg.angle - 90} .5 .5)">
      <stop offset="0" stop-color="${a}"/>
      <stop offset=".55" stop-color="${b}"/>
      <stop offset="1" stop-color="${a}"/>
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="30%" r="65%">
      <stop offset="0" stop-color="${c}" stop-opacity=".34"/>
      <stop offset="1" stop-color="${c}" stop-opacity="0"/>
    </radialGradient>
    <filter id="blob"><feGaussianBlur stdDeviation="90"/></filter>
    <filter id="grain">
      <feTurbulence type="fractalNoise" baseFrequency=".75" numOctaves="2" stitchTiles="stitch"/>
      <feColorMatrix type="saturate" values="0"/>
      <feComponentTransfer><feFuncA type="linear" slope=".06"/></feComponentTransfer>
    </filter>
  </defs>
  <rect width="2560" height="1440" fill="url(#bg)"/>
  ${blobs}
  <rect width="2560" height="1440" fill="url(#glow)"/>
  <g stroke="${c}" stroke-opacity=".1" fill="none">
    <circle cx="1840" cy="330" r="380" stroke-width="1"/>
    <circle cx="1840" cy="330" r="460" stroke-width="1" stroke-dasharray="2 14"/>
    <path d="M 0 1120 C 500 980 880 1180 1320 1040 S 2200 980 2560 1120" stroke-width="2"/>
    <path d="M 0 1200 C 540 1060 900 1260 1400 1120 S 2240 1060 2560 1200" stroke-width="1"/>
  </g>
  ${stars}
  <rect width="2560" height="1440" filter="url(#grain)" opacity=".7"/>
</svg>`;
}

function iconSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#070b14"/>
      <stop offset=".55" stop-color="#0e1b2b"/>
      <stop offset="1" stop-color="#071019"/>
    </linearGradient>
    <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#f6dfa0"/>
      <stop offset=".5" stop-color="#d7ae5c"/>
      <stop offset="1" stop-color="#8c6427"/>
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="38%" r="55%">
      <stop offset="0" stop-color="#7fd4ff" stop-opacity=".45"/>
      <stop offset="1" stop-color="#7fd4ff" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="512" height="512" rx="116" fill="url(#bg)"/>
  <circle cx="256" cy="232" r="186" fill="url(#glow)"/>
  <circle cx="256" cy="256" r="174" fill="none" stroke="url(#gold)" stroke-width="2" opacity=".7"/>
  <circle cx="256" cy="256" r="148" fill="none" stroke="#7fd4ff" stroke-width="1" stroke-opacity=".25" stroke-dasharray="3 13"/>
  <path d="M 256 96 L 286 206 L 396 236 L 286 266 L 256 376 L 226 266 L 116 236 L 226 206 Z" fill="none" stroke="url(#gold)" stroke-width="3" opacity=".85"/>
  <path d="M 256 146 L 270 224 L 348 238 L 270 252 L 256 330 L 242 252 L 164 238 L 242 224 Z" fill="url(#gold)" opacity=".16"/>
  <circle cx="256" cy="238" r="10" fill="#f6dfa0"/>
  <path d="M 150 380 C 200 350 312 350 362 380" fill="none" stroke="#7fd4ff" stroke-opacity=".5" stroke-width="2"/>
  <text x="256" y="430" text-anchor="middle" font-family="Cinzel, Georgia, serif" font-size="34" font-weight="600" letter-spacing="8" fill="#e9dcc0" fill-opacity=".85">GWG</text>
</svg>`;
}

async function main() {
  await mkdir(path.join(assetsDir, "characters"), { recursive: true });
  await mkdir(path.join(assetsDir, "backgrounds"), { recursive: true });
  await mkdir(path.join(assetsDir, "template-previews"), { recursive: true });
  await mkdir(path.join(assetsDir, "icons"), { recursive: true });
  await mkdir(path.join(root, "samples"), { recursive: true });

  GlobalFonts.registerFromPath(path.join(fontsDir, "Inter.ttf"), "Inter");
  GlobalFonts.registerFromPath(path.join(fontsDir, "Cinzel.ttf"), "Cinzel");
  GlobalFonts.registerFromPath(path.join(fontsDir, "NotoSansSC.ttf"), "Noto Sans SC");

  const manifest = {
    version: 1,
    generatedAt: new Date().toISOString(),
    note: "Character portraits are original abstract placeholders, not official Genshin Impact artwork.",
    characters: [],
    backgrounds: [],
    fonts: [
      { family: "Inter", path: "fonts/Inter.ttf", weights: "100-900" },
      { family: "Cinzel", path: "fonts/Cinzel.ttf", weights: "400-900" },
      { family: "Noto Sans SC", path: "fonts/NotoSansSC.ttf", weights: "100-900" },
    ],
    templatePreviews: {},
    icons: {
      app: "icons/icon.png",
      app256: "icons/icon-256.png",
      tray: "icons/tray.png",
      tray2x: "icons/tray@2x.png",
      source: "icons/icon.svg",
    },
  };

  for (let index = 0; index < CHARACTERS.length; index += 1) {
    const character = CHARACTERS[index];
    const filename = `${character.id}.svg`;
    await writeFile(path.join(assetsDir, "characters", filename), characterSvg(character, index), "utf8");
    manifest.characters.push({
      assetId: character.assetId,
      characterId: character.id,
      name: character.name,
      category: "characters",
      path: `characters/${filename}`,
      width: 1024,
      height: 1536,
      source: "builtin",
    });
  }

  for (let index = 0; index < BACKGROUNDS.length; index += 1) {
    const bg = BACKGROUNDS[index];
    const filename = `${bg.id}.svg`;
    await writeFile(path.join(assetsDir, "backgrounds", filename), backgroundSvg(bg, index), "utf8");
    manifest.backgrounds.push({
      assetId: `bg-${bg.id}`,
      name: bg.name,
      category: "backgrounds",
      path: `backgrounds/${filename}`,
      width: 2560,
      height: 1440,
      source: "builtin",
    });
  }

  const icon = iconSvg();
  await writeFile(path.join(assetsDir, "icons", "icon.svg"), icon, "utf8");
  const iconImage = await loadImage(Buffer.from(icon));
  for (const [filename, size] of [
    ["icon.png", 512],
    ["icon-256.png", 256],
    ["tray.png", 32],
    ["tray@2x.png", 64],
  ]) {
    const canvas = createCanvas(size, size);
    const ctx = canvas.getContext("2d");
    ctx.drawImage(iconImage, 0, 0, size, size);
    await writeFile(path.join(assetsDir, "icons", filename), canvas.toBuffer("image/png"));
  }

  const assetFiles = new Map();
  for (const entry of [...manifest.characters, ...manifest.backgrounds]) {
    assetFiles.set(entry.assetId, path.join(assetsDir, entry.path));
  }

  // Render each built-in template at a gallery-friendly size. This is also a
  // smoke test for every layer type used by the built-in templates.
  for (const template of BUILTIN_TEMPLATES) {
    const project = instantiateTemplate(template);
    const maxDimension = 900;
    const scale = maxDimension / Math.max(project.canvas.width, project.canvas.height);
    const canvas = await renderProjectToCanvas(project, {
      createCanvas,
      scale,
      loadImage: async (assetId) => {
        const file = assetFiles.get(assetId);
        return file ? loadImage(file) : null;
      },
    });
    const previewPath = path.join(assetsDir, "template-previews", `${template.id}.png`);
    await writeFile(previewPath, canvas.toBuffer("image/png"));
    manifest.templatePreviews[template.id] = `template-previews/${template.id}.png`;
  }

  // Build a portable sample project with embedded assets and a preview.
  const sampleTemplate = BUILTIN_TEMPLATES.find((template) => template.id === "aurora-furina") ?? BUILTIN_TEMPLATES[0];
  const sample = instantiateTemplate(sampleTemplate, { name: "Aurora Reverie — Sample" });
  const samplePreview = await renderProjectToCanvas(sample, {
    createCanvas,
    scale: 0.5,
    loadImage: async (assetId) => {
      const file = assetFiles.get(assetId);
      return file ? loadImage(file) : null;
    },
  });
  const previewBytes = new Uint8Array(samplePreview.toBuffer("image/png"));
  const bundleAssets = [];
  for (const ref of sample.assets) {
    const file = assetFiles.get(ref.id);
    if (!file) continue;
    const data = new Uint8Array(await readFile(file));
    const hash = await sha256Hex(data);
    bundleAssets.push({
      id: ref.id,
      filename: path.basename(file),
      data,
      category: ref.category,
      hash,
    });
  }
  const bundle = exportProjectBundle(
    {
      ...sample,
      assets: sample.assets.map((ref) => {
        const asset = bundleAssets.find((entry) => entry.id === ref.id);
        return asset ? { ...ref, hash: asset.hash, filename: asset.filename } : ref;
      }),
    },
    bundleAssets,
    previewBytes,
    { sample: true, description: "Bundled GenshinWallGen Desktop sample project" },
  );
  await writeFile(path.join(root, "samples", "aurora-reverie.gwg"), bundle);
  await writeFile(path.join(root, "samples", "preview.png"), previewBytes);

  manifest.sample = {
    path: "samples/aurora-reverie.gwg",
    preview: "samples/preview.png",
    name: sample.name,
  };
  await writeFile(path.join(assetsDir, "manifest.json"), JSON.stringify(manifest, null, 2));

  const hash = createHash("sha256").update(JSON.stringify(manifest)).digest("hex").slice(0, 12);
  console.log(`Generated ${manifest.characters.length} character placeholders, ${manifest.backgrounds.length} backgrounds, ${BUILTIN_TEMPLATES.length} template previews (manifest ${hash}).`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
