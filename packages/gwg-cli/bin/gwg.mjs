#!/usr/bin/env node
/**
 * GenshinWallGen CLI.
 *
 * A second platform built on the same @gwg/core project schema and renderer as
 * the desktop app. It never talks to the web backend: projects are read,
 * rendered and exported locally.
 */
import { mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { createCanvas, GlobalFonts, loadImage } from "@napi-rs/canvas";

const here = path.dirname(fileURLToPath(import.meta.url));
const cliRoot = path.resolve(here, "..");
const repoRoot = path.resolve(cliRoot, "..", "..");
const corePath = path.join(repoRoot, "packages/gwg-core/dist/index.js");
const assetsRoot = path.join(repoRoot, "assets");

let core;
try {
  core = await import(`${corePath}?v=${Date.now()}`);
} catch {
  console.error(
    "The GenshinWallGen core is not built.\nRun `npm run build:core` from the repository root, then try again.",
  );
  process.exit(1);
}

const HELP = `GenshinWallGen CLI ${core.APP_VERSION}

Usage:
  gwg new <file.gwg> [options]        Create a wallpaper project
  gwg inspect <file.gwg>              Print a project summary
  gwg render <file.gwg> [options]     Render a project to PNG, JPEG or WebP
  gwg preview <file.gwg> [options]    Render a scaled preview image
  gwg batch <files|dirs...> [options] Render many projects in one pass
  gwg templates                       List built-in templates
  gwg characters [query]              Search the character library
  gwg assets <file.gwg>               Check that all project assets resolve
  gwg help                            Show this help

Options for "new":
  --name <name>             Project name
  --width <px>              Canvas width (default 1920)
  --height <px>             Canvas height (default 1080)
  --template <id>           Start from a built-in template
  --character <id>          Add a character image layer
  --background <color>      Canvas background color

Options for "render", "preview" and "batch":
  --out <file>              Output path (required for render)
  --out-dir <dir>           Output directory for batch renders
  --format png|jpeg|webp    Output format (default png)
  --quality <0.1-1>         Lossy quality (default 0.92)
  --width <px> --height <px> Resize the composition before rendering
  --scale <factor>          Render scale (default 1, preview defaults to fit 1280px)
  --asset-dir <dir>         Extra directory with <assetId>.<ext> files for bare projects
  --set-wallpaper           Apply the rendered image as the desktop wallpaper

Everything runs offline against the local renderer.
`;

const FORMAT_EXT = { png: "png", jpeg: "jpg", webp: "webp" };
const FORMAT_MIME = { png: "image/png", jpeg: "image/jpeg", webp: "image/webp" };

function fail(message, code = 1) {
  console.error(message);
  process.exit(code);
}

function parse(argv, options = {}) {
  try {
    return parseArgs({
      args: argv,
      allowPositionals: true,
      strict: true,
      options: {
        name: { type: "string" },
        width: { type: "string" },
        height: { type: "string" },
        template: { type: "string" },
        character: { type: "string" },
        background: { type: "string" },
        out: { type: "string", short: "o" },
        format: { type: "string" },
        quality: { type: "string" },
        scale: { type: "string" },
        "asset-dir": { type: "string" },
        "out-dir": { type: "string" },
        "set-wallpaper": { type: "boolean" },
        element: { type: "string" },
        weapon: { type: "string" },
        rarity: { type: "string" },
        help: { type: "boolean", short: "h" },
        ...options,
      },
    });
  } catch (error) {
    fail(`${error instanceof Error ? error.message : String(error)}\n\nRun \`gwg help\` for usage.`);
  }
}

function positiveInt(value, label, fallback) {
  if (value === undefined) return fallback;
  const number = Number(value);
  if (!Number.isFinite(number) || number < 16 || number > 16384) {
    fail(`${label} must be a number between 16 and 16384.`);
  }
  return Math.round(number);
}

async function readManifest() {
  try {
    return JSON.parse(await readFile(path.join(assetsRoot, "manifest.json"), "utf8"));
  } catch {
    return null;
  }
}

function builtinAssetPath(manifest, assetId) {
  if (!manifest) return null;
  const entries = [...manifest.characters, ...manifest.backgrounds];
  const entry = entries.find((item) => item.assetId === assetId);
  return entry ? path.join(assetsRoot, entry.path) : null;
}

function registerBundledFonts() {
  for (const [file, family] of [
    ["Inter.ttf", "Inter"],
    ["Cinzel.ttf", "Cinzel"],
    ["NotoSansSC.ttf", "Noto Sans SC"],
  ]) {
    try {
      GlobalFonts.registerFromPath(path.join(assetsRoot, "fonts", file), family);
    } catch {
      // Fonts are optional; rendering still works with a system fallback.
    }
  }
}

async function loadProject(file) {
  const resolved = path.resolve(file);
  let data;
  try {
    data = new Uint8Array(await readFile(resolved));
  } catch {
    throw new Error(`Cannot read project file: ${resolved}`);
  }
  try {
    return { file: resolved, ...core.readProjectBundle(data) };
  } catch (error) {
    throw new Error(`Cannot read project ${path.basename(resolved)}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

async function resolveAssets(bundle, { assetDir } = {}) {
  const manifest = await readManifest();
  const images = new Map();
  const missing = [];
  const loadedFrom = new Map();
  for (const asset of bundle.assets) {
    try {
      images.set(asset.id, await loadImage(Buffer.from(asset.data)));
      loadedFrom.set(asset.id, "embedded");
    } catch {
      missing.push(asset.id);
    }
  }
  for (const id of core.collectAssetIds(bundle.project)) {
    if (images.has(id)) continue;
    const builtin = builtinAssetPath(manifest, id);
    if (builtin) {
      try {
        images.set(id, await loadImage(builtin));
        loadedFrom.set(id, "builtin");
        continue;
      } catch {
        // Fall through to the missing list.
      }
    }
    if (assetDir) {
      for (const extension of ["png", "svg", "webp", "jpg", "jpeg", "gif"]) {
        const candidate = path.join(path.resolve(assetDir), `${id}.${extension}`);
        try {
          images.set(id, await loadImage(candidate));
          loadedFrom.set(id, candidate);
          break;
        } catch {
          // Try the next extension.
        }
      }
      if (images.has(id)) continue;
    }
    missing.push(id);
  }
  return { images, missing, loadedFrom };
}

async function renderProject(project, { images, scale, maxWidth, format, quality, onProgress }) {
  registerBundledFonts();
  let renderScale = scale;
  if (renderScale === undefined && maxWidth) {
    renderScale = Math.min(1, maxWidth / project.canvas.width);
  }
  const canvas = await core.renderProjectToCanvas(project, {
    createCanvas,
    loadImage: async (assetId) => images.get(assetId) ?? null,
    scale: renderScale ?? 1,
    onProgress,
  });
  const buffer = await canvas.encode(format, format === "png" ? undefined : quality);
  return { canvas, buffer };
}

async function writeOutput(file, buffer, format) {
  const resolved = path.resolve(file);
  await mkdir(path.dirname(resolved), { recursive: true });
  await writeFile(resolved, buffer);
  return resolved;
}

async function commandNew(args) {
  const { values, positionals } = parse(args);
  if (values.help) return console.log(HELP);
  const file = positionals[0];
  if (!file) fail("Specify an output file, for example: gwg new furina.gwg --template aurora-furina");
  const width = positiveInt(values.width, "--width", 1920);
  const height = positiveInt(values.height, "--height", 1080);
  let project;
  if (values.template) {
    const template = core.getTemplate(values.template);
    if (!template) fail(`Unknown template "${values.template}". Run \`gwg templates\` to see ids.`);
    project = core.instantiateTemplate(template, {
      name: values.name?.trim() || template.name,
      width,
      height,
    });
  } else {
    project = core.createProject({
      name: values.name?.trim() || "Untitled Wallpaper",
      width,
      height,
      background: values.background ?? "#0b0e14",
    });
  }
  if (values.character) {
    const character = core.getCharacter(values.character);
    if (!character) fail(`Unknown character "${values.character}". Run \`gwg characters\` to search.`);
    if (!project.layers.some((layer) => layer.type === "image" && layer.assetId === character.assetId)) {
      const layerHeight = Math.round(project.canvas.height * 0.92);
      const layerWidth = Math.round(layerHeight * (1024 / 1536));
      project.layers.push(
        core.makeImageLayer({
          name: character.name,
          assetId: character.assetId,
          x: Math.round(project.canvas.width - layerWidth - project.canvas.width * 0.06),
          y: Math.round(project.canvas.height - layerHeight + project.canvas.height * 0.02),
          width: layerWidth,
          height: layerHeight,
          fit: "contain",
        }),
      );
    }
    project.assets = [
      ...project.assets.filter((asset) => asset.id !== character.assetId),
      core.assetRef(character.assetId, character.name, "character", "", `${character.id}.svg`),
    ];
    project.metadata = { ...project.metadata, characterId: character.id };
  }
  const manifest = await readManifest();
  const bundleAssets = [];
  for (const id of core.collectAssetIds(project)) {
    const builtin = builtinAssetPath(manifest, id);
    if (!builtin) continue;
    try {
      bundleAssets.push({
        id,
        filename: path.basename(builtin),
        data: new Uint8Array(await readFile(builtin)),
        category: project.assets.find((asset) => asset.id === id)?.category ?? "character",
      });
    } catch {
      // The project still works if the optional built-in asset is absent.
    }
  }
  const bundle = core.exportProjectBundle(project, bundleAssets, undefined, { createdBy: "gwg-cli" });
  const out = await writeOutput(file, bundle, "gwg");
  console.log(`Created ${project.canvas.width}×${project.canvas.height} project "${project.name}"`);
  console.log(out);
}

async function commandInspect(args) {
  const { values, positionals } = parse(args);
  if (values.help) return console.log(HELP);
  const file = positionals[0];
  if (!file) fail("Specify a project file, for example: gwg inspect furina.gwg");
  const bundle = await loadProject(file);
  const project = bundle.project;
  console.log(`Name:       ${project.name}`);
  console.log(`Id:         ${project.id}`);
  console.log(`Canvas:     ${project.canvas.width} × ${project.canvas.height}`);
  console.log(`Background: ${project.canvas.background}`);
  console.log(`Schema:     ${project.schemaVersion} (renderer ${project.app.rendererVersion})`);
  console.log(`Updated:    ${project.updatedAt}`);
  console.log(`Layers:     ${project.layers.length}`);
  for (const layer of project.layers) {
    const extra = layer.type === "image" ? ` [${layer.assetId}]` : "";
    console.log(
      `  ${String(project.layers.indexOf(layer) + 1).padStart(2)}. ${layer.type.padEnd(7)} ${layer.name}${extra} @ ${Math.round(layer.x)},${Math.round(layer.y)} ${Math.round(layer.width)}×${Math.round(layer.height)}`,
    );
  }
  console.log(`Embedded assets: ${bundle.assets.length}`);
  if (bundle.metadata && Object.keys(bundle.metadata).length > 0) {
    console.log(`Metadata:   ${JSON.stringify(bundle.metadata)}`);
  }
}

async function commandRender(args, preview = false) {
  const { values, positionals } = parse(args);
  if (values.help) return console.log(HELP);
  const file = positionals[0];
  if (!file) fail(`Specify a project file, for example: gwg ${preview ? "preview" : "render"} furina.gwg`);
  const format = (values.format ?? "png").toLowerCase();
  if (!FORMAT_EXT[format]) fail("--format must be png, jpeg or webp.");
  const quality = values.quality === undefined ? 0.92 : Number(values.quality);
  if (!Number.isFinite(quality) || quality < 0.1 || quality > 1) fail("--quality must be between 0.1 and 1.");

  const bundle = await loadProject(file);
  let project = bundle.project;
  const width = positiveInt(values.width, "--width", undefined);
  const height = positiveInt(values.height, "--height", undefined);
  if (width !== undefined || height !== undefined) {
    project = core.resizeProjectCanvas(
      project,
      width ?? project.canvas.width,
      height ?? project.canvas.height,
      { mode: "cover" },
    );
  }

  const { images, missing, loadedFrom } = await resolveAssets(bundle, { assetDir: values["asset-dir"] });
  if (missing.length > 0) {
    fail(
      `Unable to render. Missing assets:\n${missing.map((id) => `  • ${id}`).join("\n")}\n\n` +
        "Use `--asset-dir` with files named <assetId>.png/svg/webp, or export a portable project with its assets embedded.",
    );
  }

  const scale = values.scale === undefined ? undefined : Number(values.scale);
  if (scale !== undefined && (!Number.isFinite(scale) || scale <= 0 || scale > 8)) {
    fail("--scale must be between 0 and 8.");
  }
  let lastBucket = -1;
  const { canvas, buffer } = await renderProject(project, {
    images,
    scale,
    maxWidth: preview ? 1280 : undefined,
    format,
    quality,
    onProgress: (progress, message) => {
      if (!process.stderr.isTTY) return;
      const bucket = Math.floor(progress * 10);
      if (bucket === lastBucket) return;
      lastBucket = bucket;
      process.stderr.write(`\rRendering ${String(Math.round(progress * 100)).padStart(3)}% ${message ?? ""}   `);
    },
  });
  if (process.stderr.isTTY) process.stderr.write("\n");

  const output =
    values.out ?? `${path.basename(file).replace(/\.(gwg|gwgpack|json)$/i, "")}${preview ? "-preview" : ""}.${FORMAT_EXT[format]}`;
  const out = await writeOutput(output, buffer, format);
  console.log(`Rendered ${canvas.width}×${canvas.height} ${FORMAT_MIME[format]}`);
  console.log(`${out} (${(buffer.length / 1024).toFixed(1)} KB)`);
  const sources = [...new Set(loadedFrom.values())];
  if (sources.length > 0) console.log(`Assets: ${sources.join(", ")}`);

  if (values["set-wallpaper"]) {
    if (format === "webp") fail("Wallpaper integration needs PNG or JPEG; render again without --format webp.");
    const { setDesktopWallpaper } = await import("./lib/wallpaper.mjs");
    const result = await setDesktopWallpaper(out);
    console.log(result.ok ? `Wallpaper set · ${result.message}` : `Could not set wallpaper: ${result.message}`);
    if (!result.ok) process.exitCode = 1;
  }
}

async function collectProjects(inputs) {
  const files = [];
  const walk = async (target) => {
    const info = await stat(target).catch(() => null);
    if (!info) throw new Error(`Cannot read ${target}`);
    if (info.isDirectory()) {
      const entries = await readdir(target, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.name === "node_modules" || entry.name === "out" || entry.name === "release") continue;
        if (entry.isDirectory()) await walk(path.join(target, entry.name));
        else if (entry.isFile() && /\.(gwg|gwgpack)$/i.test(entry.name)) files.push(path.join(target, entry.name));
      }
      return;
    }
    if (info.isFile()) files.push(target);
  };
  for (const input of inputs) await walk(path.resolve(input));
  return [...new Set(files)].sort();
}

async function commandBatch(args) {
  const { values, positionals } = parse(args);
  if (values.help) return console.log(HELP);
  const format = (values.format ?? "png").toLowerCase();
  if (!FORMAT_EXT[format]) fail("--format must be png, jpeg or webp.");
  const quality = values.quality === undefined ? 0.92 : Number(values.quality);
  if (!Number.isFinite(quality) || quality < 0.1 || quality > 1) fail("--quality must be between 0.1 and 1.");
  const width = positiveInt(values.width, "--width", undefined);
  const height = positiveInt(values.height, "--height", undefined);
  const scale = values.scale === undefined ? undefined : Number(values.scale);
  if (scale !== undefined && (!Number.isFinite(scale) || scale <= 0 || scale > 8)) fail("--scale must be between 0 and 8.");

  const inputs = positionals.length > 0 ? positionals : ["."];
  let files;
  try {
    files = await collectProjects(inputs);
  } catch (error) {
    fail(error instanceof Error ? error.message : String(error));
  }
  if (files.length === 0) fail("No .gwg or .gwgpack projects were found.");
  const outDir = path.resolve(values["out-dir"] ?? ".");
  console.log(`Rendering ${files.length} project${files.length === 1 ? "" : "s"} to ${outDir}`);

  let succeeded = 0;
  let failed = 0;
  for (const file of files) {
    const label = path.basename(file);
    try {
      const bundle = await loadProject(file);
      let project = bundle.project;
      if (width !== undefined || height !== undefined) {
        project = core.resizeProjectCanvas(
          project,
          width ?? project.canvas.width,
          height ?? project.canvas.height,
          { mode: "cover" },
        );
      }
      const { images, missing } = await resolveAssets(bundle, { assetDir: values["asset-dir"] });
      if (missing.length > 0) throw new Error(`missing assets: ${missing.join(", ")}`);
      const { buffer } = await renderProject(project, { images, scale, format, quality });
      const base = label.replace(/\.(gwg|gwgpack|json)$/i, "");
      const output = path.join(outDir, `${base}.${FORMAT_EXT[format]}`);
      await writeOutput(output, buffer, format);
      console.log(`✓ ${label} → ${output}`);
      succeeded += 1;
    } catch (error) {
      console.error(`✗ ${label}: ${error instanceof Error ? error.message : String(error)}`);
      failed += 1;
    }
  }
  console.log(`\n${succeeded} rendered, ${failed} failed.`);
  if (failed > 0) process.exitCode = 1;
}

async function commandTemplates() {
  const templates = core.BUILTIN_TEMPLATES;
  console.log(`${templates.length} built-in templates\n`);
  const rows = templates.map((template) => ({
    id: template.id,
    name: template.name,
    canvas: `${template.canvas.width}×${template.canvas.height}`,
    category: template.category,
  }));
  const widths = {
    id: Math.max(2, ...rows.map((row) => row.id.length)),
    name: Math.max(4, ...rows.map((row) => row.name.length)),
    canvas: Math.max(6, ...rows.map((row) => row.canvas.length)),
    category: Math.max(8, ...rows.map((row) => row.category.length)),
  };
  for (const row of rows) {
    console.log(
      `${row.id.padEnd(widths.id)}  ${row.name.padEnd(widths.name)}  ${row.canvas.padEnd(widths.canvas)}  ${row.category.padEnd(widths.category)}`,
    );
  }
}

async function commandCharacters(args) {
  const { values, positionals } = parse(args);
  if (values.help) return console.log(HELP);
  const query = positionals.join(" ");
  const rarity = values.rarity === undefined ? "All" : Number(values.rarity);
  if (rarity !== "All" && ![4, 5].includes(rarity)) fail("--rarity must be 4 or 5.");
  const characters = core.searchCharacters(query, {
    element: values.element ?? "All",
    weapon: values.weapon ?? "All",
    rarity,
  });
  console.log(`${characters.length} character${characters.length === 1 ? "" : "s"}\n`);
  for (const character of characters) {
    console.log(
      `${character.id.padEnd(16)} ${character.name.padEnd(22)} ${character.element.padEnd(8)} ${character.weapon.padEnd(9)} ${character.rarity}★  ${character.region}`,
    );
  }
}

async function commandAssets(args) {
  const { values, positionals } = parse(args);
  if (values.help) return console.log(HELP);
  const file = positionals[0];
  if (!file) fail("Specify a project file, for example: gwg assets furina.gwg");
  const bundle = await loadProject(file);
  const { missing, loadedFrom } = await resolveAssets(bundle, { assetDir: values["asset-dir"] });
  for (const id of core.collectAssetIds(bundle.project)) {
    console.log(`${missing.includes(id) ? "MISSING" : "ok     "}  ${id}  ${loadedFrom.get(id) ?? ""}`);
  }
  if (missing.length > 0) process.exitCode = 1;
}

async function main() {
  const [command, ...args] = process.argv.slice(2);
  if (!command || command === "help" || command === "--help" || command === "-h") {
    console.log(HELP);
  } else if (command === "new" || command === "create") {
    await commandNew(args);
  } else if (command === "inspect") {
    await commandInspect(args);
  } else if (command === "render") {
    await commandRender(args);
  } else if (command === "preview") {
    await commandRender(args, true);
  } else if (command === "batch") {
    await commandBatch(args);
  } else if (command === "templates") {
    await commandTemplates();
  } else if (command === "characters") {
    await commandCharacters(args);
  } else if (command === "assets") {
    await commandAssets(args);
  } else {
    fail(`Unknown command "${command}".\n\n${HELP}`);
  }
}

try {
  await main();
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
}