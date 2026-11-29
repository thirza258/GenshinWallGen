#!/usr/bin/env node
/**
 * Generate responsive landing-page artwork from source/.
 *
 * Outputs: frontend/public/landing/<slug>-<hash>-<width>.{avif,webp,jpg}
 * Manifest: frontend/src/landing-manifest.json
 *
 * Run: npm run assets:landing
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createCanvas, loadImage } from "@napi-rs/canvas";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceDir = path.join(root, "source");
const outputDir = path.join(root, "frontend", "public", "landing");
const manifestPath = path.join(root, "frontend", "src", "landing-manifest.json");
const landingPagePath = path.join(root, "frontend", "src", "components", "LandingPage.jsx");
const WIDTHS = [640, 1280, 1920, 2560];

const slugify = (value) =>
  value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 72) || "wallpaper";

const source = await readFile(landingPagePath, "utf8");
const names = [...new Set([...source.matchAll(/(?:name|file):\s*"([^"]+\.(?:png|jpe?g|webp))"/g)].map((match) => match[1]))];
if (names.length === 0) throw new Error("No landing images found in LandingPage.jsx");

await rm(outputDir, { recursive: true, force: true });
await mkdir(outputDir, { recursive: true });

const manifest = {};

for (const name of names) {
  const sourcePath = path.join(sourceDir, name);
  let bytes;
  try {
    bytes = await readFile(sourcePath);
  } catch {
    console.warn(`Skipping missing source image: ${name}`);
    continue;
  }
  const image = await loadImage(bytes);
  const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 10);
  const stem = `${slugify(path.basename(name, path.extname(name)))}-${hash}`;
  const widths = [...new Set([...WIDTHS.filter((width) => width <= image.width), Math.min(image.width, 2560)])]
    .filter((width) => width >= 320)
    .sort((a, b) => a - b);
  const entries = { avif: [], webp: [] };
  let fallback = "";
  let largestJpeg = 0;

  for (const width of widths) {
    const height = Math.max(1, Math.round((image.height / image.width) * width));
    const canvas = createCanvas(width, height);
    const context = canvas.getContext("2d");
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.drawImage(image, 0, 0, width, height);

    const base = `${stem}-${width}`;
    const avif = await canvas.encode("avif", { quality: 55, speed: 8 });
    const webp = await canvas.encode("webp", 80);
    const jpeg = await canvas.encode("jpeg", 82);
    await Promise.all([
      writeFile(path.join(outputDir, `${base}.avif`), avif),
      writeFile(path.join(outputDir, `${base}.webp`), webp),
      writeFile(path.join(outputDir, `${base}.jpg`), jpeg),
    ]);
    entries.avif.push([`/landing/${base}.avif`, width]);
    entries.webp.push([`/landing/${base}.webp`, width]);
    if (width <= 1280 && width >= largestJpeg) {
      largestJpeg = width;
      fallback = `/landing/${base}.jpg`;
    }
  }
  if (!fallback && entries.webp.length > 0) {
    const [largest] = entries.webp[entries.webp.length - 1];
    fallback = largest[0].replace(/\.webp$/, ".jpg");
  }

  const lqipCanvas = createCanvas(32, Math.max(1, Math.round((image.height / image.width) * 32)));
  lqipCanvas.getContext("2d").drawImage(image, 0, 0, lqipCanvas.width, lqipCanvas.height);
  const lqip = `data:image/webp;base64,${(await lqipCanvas.encode("webp", 30)).toString("base64")}`;

  const srcSet = (list) => list.map(([file, width]) => `${file} ${width}w`).join(", ");
  const preferred = entries.webp.find(([, width]) => width === 1280) ?? entries.webp[entries.webp.length - 1];
  manifest[name] = {
    width: image.width,
    height: image.height,
    lqip,
    avif: srcSet(entries.avif),
    webp: srcSet(entries.webp),
    fallback,
    preload: preferred?.[0],
  };
  console.log(`${name} → ${widths.join(", ")}px`);
}

await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

// Inject a preload for the first hero slide so the LCP image starts before React mounts.
const indexPath = path.join(root, "frontend", "index.html");
const heroSection = source.slice(source.indexOf("const HERO_SLIDES"));
const firstHeroName = /name:\s*"([^"]+\.(?:png|jpe?g|webp))"/.exec(heroSection)?.[1];
const first = manifest[firstHeroName] ?? manifest[names[0]];
if (first?.avif) {
  const html = await readFile(indexPath, "utf8");
  const marker = /<!-- LANDING_PRELOAD_START -->[\s\S]*?<!-- LANDING_PRELOAD_END -->/;
  if (!marker.test(html)) throw new Error("LANDING_PRELOAD markers are missing from frontend/index.html");
  const tag = `<link rel="preload" as="image" type="image/avif" imagesrcset="${first.avif}" imagesizes="100vw" fetchpriority="high" />`;
  await writeFile(
    indexPath,
    html.replace(marker, `<!-- LANDING_PRELOAD_START -->\n    ${tag}\n    <!-- LANDING_PRELOAD_END -->`),
  );
}

const files = await readdir(outputDir);
const total = (await Promise.all(files.map(async (file) => (await readFile(path.join(outputDir, file))).byteLength))).reduce(
  (sum, size) => sum + size,
  0,
);
console.log(`\nGenerated ${files.length} files (${(total / 1024 / 1024).toFixed(1)} MB) and ${manifestPath}`);