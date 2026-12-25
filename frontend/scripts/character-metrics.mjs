// Track rendering quality over all archetypes and canvas sizes.
// Usage: npm run metrics:characters [-- --json --palette=GameBoy]
//
// The table shows what the diagnostics measure: crumbs (single pixels of a
// shade), how busy the sprite is, the largest flat garment patch, how much of
// the eyes is visible, flicker while walking, how alike the two most similar
// materials are, how many pixels each detail preset changes compared with the
// calmer one before it, clean reports, repeatability, size of the saved project
// and time per character.
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";
import { Worker, isMainThread, parentPort } from "node:worker_threads";
import { GENERATOR_CATALOG, defaultConfig, generate } from "../src/pixel/generators/index.js";
import { characterSchemaFor } from "../src/pixel/generators/characters/index.js";
import { projectFromCharacter } from "../src/pixel/generators/apply.js";
import { rasterizeRig } from "../src/pixel/generators/animation/keyframes.js";
import { luminance } from "../src/pixel/generators/core/color.js";
import { PALETTE_NAMES } from "../src/pixel/generators/core/palettes.js";
import { diagnoseCharacter } from "../src/pixel/character-engine/diagnostics.js";
import { DETAIL_PRESETS, resolutionTier } from "../src/pixel/character-engine/detail.js";
import { clearCharacterComponentCache } from "../src/pixel/character-engine/memo.js";

const SIZES = [[16, 16], [24, 24], [24, 48], [32, 48], [48, 64], [64, 96], [96, 128], [128, 192], [192, 256]];
const SEED = 90210;
// Palettes with fixed colors read differently from the adaptive Storybook.
const PALETTE = process.argv.find((option) => option.startsWith("--palette="))?.slice("--palette=".length) || "Storybook";
if (!PALETTE_NAMES.includes(PALETTE)) throw new Error(`Unknown palette "${PALETTE}". Choose one of ${PALETTE_NAMES.join(", ")}.`);
const templates = GENERATOR_CATALOG.find((entry) => entry.kind === "character").templates
  .map((template) => template.id)
  .filter((id) => id.startsWith("character-"));
const materials = characterSchemaFor("custom-character").find((descriptor) => descriptor.key === "topMaterial").options;

const make = (template, [width, height], params = {}) => defaultConfig("character", template, { seed: SEED, width, height, palette: PALETTE, params });
const mean = (values) => values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);
const percent = (value) => `${(value * 100).toFixed(value < 0.1 ? 2 : 0)}%`;

// Shade pattern of a plain shirt, as brightness ranks, so a tint alone does not
// count as a different material.
function surface(topMaterial, size) {
  const result = generate(make("custom-character", size, { topStyle: "shirt", bottomStyle: "pants", outerwear: "none", topMaterial }));
  const colors = result.rig.find((part) => part.id === "torso").pixels.map((value) => (value < 0 ? null : result.palette[value]));
  const order = [...new Set(colors.filter(Boolean))].sort((a, b) => luminance(a) - luminance(b));
  return colors.map((hex) => (hex ? order.indexOf(hex) / Math.max(1, order.length - 1) : -1));
}

function closestMaterials(size) {
  const patterns = materials.map((name) => surface(name, size));
  let closest = { share: 1, pair: "" };
  for (let a = 0; a < materials.length; a++)
    for (let b = a + 1; b < materials.length; b++) {
      const area = patterns[a].filter((value) => value >= 0).length;
      const share = patterns[a].filter((value, index) => Math.abs(value - patterns[b][index]) > 0.12).length / area;
      if (share < closest.share) closest = { share, pair: `${materials[a]}/${materials[b]}` };
    }
  return closest;
}

// The share of the figure that changes from one detail preset to the next, for
// the middle one of eleven archetypes.
function presetSteps(size) {
  const order = Object.keys(DETAIL_PRESETS).filter((id) => id !== "custom");
  const steps = templates.filter((_, index) => index % 4 === 0).map((template) => {
    const frames = order.map((detailPreset) => {
      const { rig, frames: [{ pose }], width, height, palette } = generate(make(template, size, { detailPreset }));
      return rasterizeRig(rig, pose, width, height).map((value) => (value < 0 ? null : palette[value]));
    });
    return order.slice(1).map((_, step) => {
      const [before, after] = [frames[step], frames[step + 1]];
      const figure = after.filter((hex, index) => hex || before[index]).length;
      return after.filter((hex, index) => hex !== before[index]).length / figure;
    });
  });
  return order.slice(1).map((_, step) => steps.map((shares) => shares[step]).sort((a, b) => a - b)[steps.length >> 1]);
}

// What the diagnostics say about one archetype, standing and walking.
function report(size, template) {
  const config = make(template, size);
  const result = generate(config);
  const { counts, measures } = diagnoseCharacter(result);
  // Drawn again from scratch, not taken from the kept head and hair.
  clearCharacterComponentCache();
  const again = generate(config);
  return {
    ...measures,
    flicker: diagnoseCharacter(generate(make(template, size, { animation: "walk" }))).measures.flicker,
    clean: counts.error || counts.warning ? 0 : 1,
    repeatable: JSON.stringify([again.palette, again.rig, again.frames]) === JSON.stringify([result.palette, result.rig, result.frames]) ? 1 : 0,
    kilobytes: JSON.stringify(projectFromCharacter(result)).length / 1024,
  };
}

// Independent jobs, so workers can share them out: the archetypes of one size in
// groups, and the comparisons between materials and between presets.
const GROUP = 11;
const JOBS = {
  reports: ({ size, from }) => templates.slice(from, from + GROUP).map((template) => report(size, template)),
  materials: ({ size }) => closestMaterials(size),
  presets: ({ size }) => presetSteps(size),
};
const jobsFor = (size) => [
  ...templates.filter((_, from) => from % GROUP === 0).map((_, group) => ({ job: "reports", size, from: group * GROUP })),
  { job: "materials", size },
  { job: "presets", size },
];

// Timed alone and before anything else, so the workers cannot distort it.
function time(size) {
  generate(make(templates[0], size));
  const start = performance.now();
  for (const template of templates) generate(make(template, size));
  return (performance.now() - start) / templates.length;
}

async function main() {
  const milliseconds = SIZES.map(time);
  const jobs = SIZES.flatMap(jobsFor);
  // The largest canvases take longest, so they start first.
  const queue = [...jobs].reverse();
  const work = () =>
    new Promise((resolve, reject) => {
      const worker = new Worker(fileURLToPath(import.meta.url), { argv: process.argv.slice(2) });
      let job = null;
      const next = () => {
        job = queue.shift();
        if (job) worker.postMessage(job);
        else worker.terminate().then(resolve, reject);
      };
      worker.on("message", (result) => {
        job.result = result;
        next();
      });
      worker.once("error", reject);
      next();
    });
  await Promise.all(Array.from({ length: Math.max(1, Math.min(6, availableParallelism() - 3)) }, work));
  const rows = SIZES.map((size, index) => {
    const done = (name) => jobs.filter((job) => job.size === size && job.job === name).flatMap((job) => job.result);
    const reports = done("reports");
    const average = (key) => mean(reports.map((entry) => entry[key]).filter((value) => value !== null));
    const [closest] = done("materials");
    return {
      size: size.join("×"),
      tier: resolutionTier(...size).label,
      ...Object.fromEntries(["crumbs", "density", "flatGarment", "eyes", "flicker", "clean", "repeatable", "kilobytes"].map((key) => [key, average(key)])),
      closestMaterials: closest.share,
      closestPair: closest.pair,
      presetSteps: done("presets"),
      milliseconds: milliseconds[index],
    };
  });
  if (process.argv.includes("--json")) {
    console.log(JSON.stringify(rows, null, 2));
    return;
  }
  const columns = [
    ["size", (row) => row.size], ["tier", (row) => row.tier], ["crumbs", (row) => percent(row.crumbs)], ["busy", (row) => percent(row.density)],
    ["flat garment", (row) => percent(row.flatGarment)], ["eyes visible", (row) => percent(row.eyes)], ["walk flicker", (row) => percent(row.flicker)],
    ["closest materials", (row) => `${percent(row.closestMaterials)} ${row.closestPair}`], ["preset steps", (row) => `${row.presetSteps.map((share) => (share * 100).toFixed(0)).join("/")}%`],
    ["clean reports", (row) => percent(row.clean)], ["repeatable", (row) => percent(row.repeatable)], ["KB saved", (row) => row.kilobytes.toFixed(0)], ["ms", (row) => row.milliseconds.toFixed(1)],
  ];
  const cells = [columns.map(([name]) => name), ...rows.map((row) => columns.map(([, format]) => format(row)))];
  const widths = columns.map((_, index) => Math.max(...cells.map((line) => line[index].length)));
  for (const line of cells) console.log(line.map((cell, index) => cell.padEnd(widths[index])).join("  "));
  console.log(`${templates.length} archetypes per size, seed ${SEED}, palette ${PALETTE}`);
}

if (isMainThread) await main();
else parentPort.on("message", (job) => parentPort.postMessage(JOBS[job.job](job)));
