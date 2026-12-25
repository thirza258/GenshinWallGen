// Diagnostics for a finished character. The quality score answers "is this a
// sound character"; this module looks at the pixels and says what a pixel
// artist would point at, where, and which control helps. It only runs when
// someone looks at the report, never during generation.
//
// error: something is broken. warning: probably not intended. info: a limit or
// a consequence of the settings, nothing to fix. Everything is judged against
// the pixel budget, so a deliberately minimal sprite is not marked down for the
// detail it leaves out.
import { colorDistance, luminance } from "../generators/core/color.js";
import { rasterizeRig } from "../generators/animation/keyframes.js";
import { faceMetrics } from "../generators/characters/head-geometry.js";
import { fullFormHeights } from "../generators/characters/index.js";
import { limitedParameters, parameterContract, parameterStatus } from "./contract.js";
import { DETAIL_PRESETS, RESOLUTION_TIERS, describeBudget, detailResolution, featureLevel } from "./detail.js";
import { HAIR_SKIN_DISTANCE, RAMP, isAdaptivePalette } from "./palette.js";
import { lightVector } from "./shading.js";

export const DIAGNOSTIC_LEVELS = ["error", "warning", "info"];
export const DIAGNOSTIC_AREAS = {
  structure: "Structure",
  silhouette: "Silhouette",
  clusters: "Clusters",
  density: "Density",
  palette: "Palette and value",
  lighting: "Lighting",
  materials: "Materials",
  face: "Face",
  hair: "Hair",
  garments: "Garments",
  animation: "Animation",
  resolution: "Resolution",
};

// What still looks calm depends on the size: a 24 px sprite is mostly edges.
// The limits sit just above what the archetypes reach with the Showcase preset.
const LIMITS = {
  micro: { crumbs: 0.04, colors: 40 },
  tiny: { crumbs: 0.02, colors: 56 },
  standard: { crumbs: 0.016, colors: 72 },
  detailed: { crumbs: 0.01, colors: 84 },
  showcase: { crumbs: 0.006, colors: 96 },
};
// Marks grow with the height of a figure, its area with the square of it.
const densityLimit = (figure) => 1 / (1.47 + figure / 160);
// A swing or a stumble turns the whole trunk, and every fold is redrawn on the
// way. That happens once; in a cycle the same change returns and flickers.
const PLAYED_ONCE = new Set(["jump", "land", "attack", "dodge", "hurt", "damage", "defeat"]);
const flickerLimit = (clip) => (PLAYED_ONCE.has(clip) ? 0.07 : 0.055);

// Light and energy are not part of the body, and held items may float.
const EFFECTS = new Set(["aura"]);
const LOOSE = new Set(["aura", "weapon"]);
const GARMENT_PARTS = /^(torso|skirt|(left|right)-(upper-arm|forearm|thigh|shin))$/;
const HAIR_PARTS = new Set(["hair-front", "hair-back", "hair-tails"]);
const MEASURED_HERE = new Set(["limited", "clipped-body", "clipped-gear"]);
const AROUND = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
const BESIDE = [[0, -1], [-1, 0], [1, 0], [0, 1]];

const percent = (share) => `${share >= 0.1 ? Math.round(share * 100) : (share * 100).toFixed(1)}%`;
const plural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
const list = (names, word = "and") => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} ${word} ${names.at(-1)}`);

const CONTROLS = new Map(parameterContract().map((entry) => [entry.key, entry]));

// One sentence of advice and the control that goes with it. Only sliders that are
// switched on and still have room are named, both as set and after the profiles:
// telling someone to raise a slider that is at its end leads nowhere. `others`
// is what helps besides them, and `show` the control for that.
function advise(result, { raise = [], lower = [], show = null }, ...others) {
  const settings = [result.values, result.effective || result.values];
  const open = (keys, room) =>
    keys.filter((key) => settings.every((values) => parameterStatus(key, values).active && room(Number(values[key]), CONTROLS.get(key).range)));
  const up = open(raise, (value, [, most]) => value < most);
  const down = open(lower, (value, [least]) => value > least);
  const named = (word, keys) => (keys.length ? [`${word} ${list(keys.map((key) => CONTROLS.get(key).label), "or")}`] : []);
  const ways = [...named("raise", up), ...named("lower", down), ...others];
  const text = ways.length < 2 ? ways.join("") : `${ways.slice(0, -1).join(", ")}, or ${ways.at(-1)}`;
  const key = [...up, ...down, show].find(Boolean);
  return { text: `${text[0].toUpperCase()}${text.slice(1)}.`, action: key ? { key } : null };
}

// One finished frame, with the part every visible pixel belongs to.
function compose(result, index = 0) {
  const { width, height } = result;
  const rig = result.rig.filter((part) => !EFFECTS.has(part.id));
  const pose = result.frames?.[index]?.pose || {};
  const marked = rig.map((part, id) => ({ ...part, pixels: part.pixels.map((value) => (value < 0 ? -1 : id)) }));
  return {
    width,
    height,
    parts: rig,
    pixels: rasterizeRig(rig, pose, width, height),
    owner: rasterizeRig(marked, pose, width, height),
  };
}

// The ramp a color of the settings was drawn with. Styles may paint it a little
// calmer, so the closest one counts.
function rampFor(result, color) {
  let best = null;
  for (const ramp of result.ramps || [])
    if (!best || colorDistance(ramp.color, color) < colorDistance(best.color, color)) best = ramp;
  return best?.slots || [];
}

// How many colors a group of parts shows besides the contour of its material.
function shadeCount(parts, slots) {
  const shown = new Set(parts.flatMap(({ pixels }) => pixels));
  shown.delete(-1);
  if (!slots.slice(RAMP.deep).includes(slots[RAMP.outline])) shown.delete(slots[RAMP.outline]);
  return shown.size;
}

// Which material and which shade an index stands for. Shared colours of a
// strict palette are ambiguous and left out.
function shadeTable(ramps = []) {
  const table = new Map();
  ramps.forEach(({ slots }, ramp) => {
    slots.forEach((index, slot) => {
      if (index < 0) return;
      const known = table.get(index);
      if (known === undefined) table.set(index, { ramp, low: slot, high: slot });
      else if (known && known.ramp === ramp) known.high = slot;
      else table.set(index, null);
    });
  });
  return table;
}

const neighbours = (frame, index, offsets) => {
  const x = index % frame.width;
  const y = (index - x) / frame.width;
  const found = [];
  for (const [dx, dy] of offsets) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= frame.width || ny >= frame.height) found.push(-1);
    else found.push(ny * frame.width + nx);
  }
  return found;
};

// A held item may float, and it may cross in front of the figure: whatever it
// touches on both sides still belongs together, so it only links the islands.
function measureSilhouette(frame) {
  const own = frame.owner.map((id) => id >= 0 && !LOOSE.has(frame.parts[id].id));
  const seen = new Uint8Array(own.length);
  const islands = [];
  let holes = 0;
  for (let start = 0; start < own.length; start++) {
    if (frame.pixels[start] < 0) {
      if (neighbours(frame, start, BESIDE).every((next) => next >= 0 && frame.pixels[next] >= 0)) holes++;
      continue;
    }
    if (seen[start]) continue;
    const queue = [start];
    seen[start] = 1;
    for (let at = 0; at < queue.length; at++)
      for (const next of neighbours(frame, queue[at], AROUND))
        if (next >= 0 && frame.pixels[next] >= 0 && !seen[next]) {
          seen[next] = 1;
          queue.push(next);
        }
    const size = queue.filter((index) => own[index]).length;
    if (size) islands.push(size);
  }
  islands.sort((a, b) => b - a);
  return { islands: islands.length, loose: islands.slice(1).reduce((sum, size) => sum + size, 0), holes };
}

// Crumbs are single pixels of a shade inside a neighbouring shade of the same
// material. A single pixel in another colour is an accent, not a crumb.
function measureClusters(frame, shades) {
  let opaque = 0;
  let crumbs = 0;
  let changes = 0;
  const colors = new Set();
  frame.pixels.forEach((color, index) => {
    if (color < 0) return;
    opaque++;
    colors.add(color);
    const around = neighbours(frame, index, AROUND).map((next) => (next < 0 ? -1 : frame.pixels[next]));
    for (const next of [around[4], around[6]]) if (next >= 0 && next !== color) changes++;
    if (around.includes(color)) return;
    const own = shades.get(color);
    if (!own) return;
    const near = around.filter((next) => {
      const other = shades.get(next);
      return other && other.ramp === own.ramp && other.low - own.high <= 1 && own.low - other.high <= 1;
    }).length;
    if (near >= 4) crumbs++;
  });
  return { opaque, crumbs, density: changes / Math.max(1, opaque * 2), colors: colors.size };
}

// Average shade on the lit half against the shaded half, in ramp steps. Working
// in steps keeps dark and pale materials comparable. Every material is compared
// with itself: a dark fringe or an open jacket on one side says nothing about
// the light.
function litBalance(part, shades, lx, ly) {
  const { width, height, pixels } = part;
  const horizontal = Math.abs(lx) >= Math.abs(ly) * 0.5;
  const materials = new Map();
  for (let y = 0; y < height; y++) {
    let left = -1;
    let right = -1;
    if (horizontal)
      for (let x = 0; x < width; x++)
        if (pixels[y * width + x] >= 0) {
          if (left < 0) left = x;
          right = x;
        }
    for (let x = 0; x < width; x++) {
      const shade = shades.get(pixels[y * width + x]);
      if (!shade || shade.high === RAMP.outline) continue;
      const position = horizontal ? (x + 0.5 - (left + right + 1) / 2) * Math.sign(lx) : (y + 0.5 - height / 2) * Math.sign(ly);
      if (!position) continue;
      if (!materials.has(shade.ramp)) materials.set(shade.ramp, { sums: [0, 0], counts: [0, 0] });
      const { sums, counts } = materials.get(shade.ramp);
      const half = position > 0 ? 0 : 1;
      sums[half] += (shade.low + shade.high) / 2;
      counts[half]++;
    }
  }
  let balance = 0;
  let weight = 0;
  for (const { sums, counts } of materials.values()) {
    const shared = Math.min(...counts);
    if (shared < 6) continue;
    balance += (sums[0] / counts[0] - sums[1] / counts[1]) * shared;
    weight += shared;
  }
  return weight < 12 ? null : { balance: balance / weight, sample: weight };
}

// A few pixels prove little: the smaller the sample, the clearer the difference
// has to be.
const litWrong = (found) => found !== null && found.balance < -0.12 - 2.5 / Math.sqrt(found.sample);

// How much of the eyes the finished pose really shows, what hides the rest, and
// how well they stand out from the skin as it was drawn.
function measureEyes(result, frame, values) {
  const head = frame.parts.find((part) => part.id === "head");
  if (!head || values.view === "back") return null;
  const metrics = faceMetrics(result.layout, values);
  const dx = metrics.frame.pivotX - head.pivotX;
  const dy = metrics.frame.pivotY - head.pivotY;
  const inEye = (index) => {
    const x = (index % head.width) + dx;
    const y = Math.floor(index / head.width) + dy;
    return y >= metrics.eyeTop && y < metrics.eyeTop + metrics.eyeH && metrics.eyeBoxes.some((box) => x >= box.x && x < box.x + box.w);
  };
  const base = result.palette[rampFor(result, values.skinTone)[RAMP.base]] || values.skinTone;
  let [darkest, brightest] = [1, 0];
  const marked = head.pixels.map((value, index) => {
    if (value < 0 || !inEye(index)) return -1;
    const light = luminance(result.palette[value]);
    [darkest, brightest] = [Math.min(darkest, light), Math.max(brightest, light)];
    return 1;
  });
  const rig = frame.parts.map((part) => ({ ...part, pixels: part === head ? marked : part.pixels.map(() => -1) }));
  const hidden = new Map();
  let cells = 0;
  rasterizeRig(rig, result.frames?.[0]?.pose || {}, frame.width, frame.height).forEach((value, index) => {
    if (value < 0) return;
    cells++;
    const { id } = frame.parts[frame.owner[index]];
    if (id !== "head") hidden.set(id, (hidden.get(id) || 0) + 1);
  });
  if (!cells) return null;
  const covered = [...hidden.values()].reduce((sum, count) => sum + count, 0);
  // On dark skin the white of the eye carries the contrast. A light mark needs a
  // larger step than a dark one before it reads as an eye.
  const contrast = Math.max(luminance(base) - darkest, (brightest - luminance(base)) * 0.4);
  return { visible: 1 - covered / cells, cover: [...hidden].sort((a, b) => b[1] - a[1])[0]?.[0], contrast };
}

const COVERS = {
  hair: ["Hair hides them. Choose other bangs or shorter side locks.", "bangs"],
  headwear: ["The headwear hides them. Choose a smaller piece.", "headwear"],
  accessory: ["The accessory hides them. Choose another one or a larger canvas.", "accessory"],
  pose: ["An arm or the held item hides them. Choose another pose.", "pose"],
};
const coverOf = (id) => COVERS[HAIR_PARTS.has(id) ? "hair" : id] || COVERS.pose;

// Largest patch of one colour, as a share of all garment pixels.
function measureGarments(frame) {
  const wanted = frame.owner.map((id) => id >= 0 && GARMENT_PARTS.test(frame.parts[id].id));
  const seen = new Uint8Array(wanted.length);
  let total = 0;
  let largest = 0;
  for (let start = 0; start < wanted.length; start++) {
    if (!wanted[start]) continue;
    total++;
    if (seen[start]) continue;
    const queue = [start];
    seen[start] = 1;
    for (let at = 0; at < queue.length; at++)
      for (const next of neighbours(frame, queue[at], BESIDE))
        if (next >= 0 && wanted[next] && !seen[next] && frame.pixels[next] === frame.pixels[start]) {
          seen[next] = 1;
          queue.push(next);
        }
    largest = Math.max(largest, queue.length);
  }
  return { total, flat: largest / Math.max(1, total) };
}

// Marks inside one part that appear for a single frame and vanish again. An arm
// that swings in front of the body changes pixels too, and so does the edge of a
// shadow that travels with it, but that is motion. Only specks and lines one
// pixel wide read as flicker.
function measureFlicker(result) {
  const count = Math.min(result.frames?.length || 0, 12);
  if (count < 3) return null;
  const frames = Array.from({ length: count }, (_, index) => compose(result, index));
  const thin = (frame, at) => {
    const [up, left, right, down] = neighbours(frame, at, BESIDE).map((next) => (next < 0 ? -1 : frame.pixels[next]));
    const color = frame.pixels[at];
    return (up !== color && down !== color) || (left !== color && right !== color);
  };
  // The contour of a limb travels with it and is not a mark on its surface.
  const rim = (frame, at) => neighbours(frame, at, AROUND).some((next) => next < 0 || frame.owner[next] !== frame.owner[at]);
  let blinking = 0;
  let opaque = 0;
  for (let index = 1; index < count - 1; index++) {
    const [before, now, after] = [frames[index - 1], frames[index], frames[index + 1]];
    for (let at = 0; at < now.pixels.length; at++) {
      if (now.pixels[at] < 0) continue;
      opaque++;
      if (before.owner[at] !== now.owner[at] || after.owner[at] !== now.owner[at]) continue;
      if (before.pixels[at] !== after.pixels[at] || now.pixels[at] === before.pixels[at]) continue;
      if (rim(now, at) || rim(before, at)) continue;
      if (thin(now, at) || thin(before, at)) blinking++;
    }
  }
  return opaque ? blinking / opaque : 0;
}

export function diagnoseCharacter(result) {
  if (!result?.rig?.length || !result.layout?.budget) return null;
  const { layout, width, height } = result;
  const { budget } = layout;
  const values = result.effective || result.values;
  const tier = RESOLUTION_TIERS.find((entry) => entry.id === budget.tier);
  const limits = LIMITS[budget.tier];
  // Showcase promises detail without noise, so it is held to a stricter limit.
  const strict = budget.preset === "showcase" ? 0.75 : 1;
  const preset = DETAIL_PRESETS[budget.preset].label;
  const findings = [];
  const add = (level, area, title, detail, action = null) =>
    findings.push({ id: `${area}-${findings.length}`, level, area, title, detail, ...(action ? { action } : {}) });
  // A finding with advice: what it means, if the title does not say it, and what helps.
  const suggest = (area, title, meaning, moves, ...others) => {
    const { text, action } = advise(result, moves, ...others);
    add("warning", area, title, meaning ? `${meaning} ${text}` : text, action);
  };
  // PICO-8, GameBoy and reference colors cannot be extended by the renderer.
  const fixedPalette = !isAdaptivePalette(result.config);

  for (const error of result.quality?.errors || []) add("error", "structure", error, "The rig cannot be posed or exported like this. Generate again or report the settings.");
  if (result.width !== layout.width || result.height !== layout.height)
    add("error", "structure", "The artwork does not match the canvas", `The figure was laid out for ${layout.width}×${layout.height}px.`);

  // The rest of what the quality check noticed. Remarks about things that are
  // measured below would only appear twice.
  for (const { id, level, area, title, detail, key } of result.quality?.notes || [])
    if (!MEASURED_HERE.has(id)) add(level, area, title, detail, key ? { key } : null);

  const frame = compose(result);
  const shades = shadeTable(result.ramps);
  const silhouette = measureSilhouette(frame);
  const clusters = measureClusters(frame, shades);
  const crumbs = clusters.crumbs / Math.max(1, clusters.opaque);
  const flat = values.shadingStyle === "flat" || values.lightDirection === "none";

  if (!clusters.opaque) add("error", "silhouette", "Nothing is visible", "Every part is empty or outside the canvas.");
  const clipped = result.quality?.integrity?.clippedBodyPixels || 0;
  if (clipped) suggest("silhouette", `${plural(clipped, "body pixel")} outside the canvas`, "", { lower: ["height"] }, "choose a calmer pose");
  if ((result.quality?.integrity?.clippedGearPixels || 0) > Math.max(6, width * 0.4))
    suggest("silhouette", "Gear is cut off by the canvas edge", "", { lower: ["height"] }, "use a wider canvas");
  if (silhouette.loose > 0 && silhouette.loose <= clusters.opaque * 0.02)
    suggest("silhouette", `${plural(silhouette.loose, "loose pixel")} beside the figure`, "", { lower: ["silhouetteDetail"] }, "erase them in Draw");
  if (silhouette.holes > Math.max(2, clusters.opaque * 0.002))
    add("warning", "silhouette", `${plural(silhouette.holes, "pinhole")} in the figure`, "Single transparent pixels read as errors. Try another pose or a slightly different size, or fill them in Draw.");

  if (crumbs > limits.crumbs * strict)
    suggest(
      "clusters", `${percent(crumbs)} of the pixels are single crumbs of a shade`, `${tier.label} sprites stay calm below ${percent(limits.crumbs * strict)}.`,
      { raise: ["clusterScale"], lower: ["textureDensity"] }, "choose a calmer detail preset",
    );
  if (clusters.density > densityLimit(budget.regions.figure))
    add("warning", "density", "The sprite is busy for its size", "Neighboring pixels change color very often. Choose a calmer detail preset, fewer colors per material or a larger canvas.", { key: "detailPreset" });
  if (clusters.colors > limits.colors)
    suggest("palette", `${clusters.colors} colors are a lot for ${height}px`, "", { lower: ["paletteDepth"] }, "give garments and accessories shared colors");

  const weak = (result.ramps || []).filter(({ slots }) => {
    const [base, shadow] = [slots[RAMP.base], slots[RAMP.shadow]];
    return base >= 0 && shadow >= 0 && base !== shadow && Math.abs(luminance(result.palette[base]) - luminance(result.palette[shadow])) < 0.012;
  });
  if (weak.length && !flat)
    suggest(
      "palette", `Shadows hardly show on ${plural(weak.length, "material")}`, `Base and shadow of ${list(weak.slice(0, 3).map(({ color }) => color))} are almost equally bright.`,
      { raise: ["rampContrast"] }, "pick a lighter color",
    );

  const worn = [
    ["top", values.topStyle !== "none" && values.topColor],
    ["lower garment", values.bottomStyle !== "none" && values.bottomColor],
    ["outer layer", values.outerwear !== "none" && values.outerColor],
  ].filter(([, color]) => color);
  const merged = [];
  for (let a = 0; a < worn.length; a++)
    for (let b = a + 1; b < worn.length; b++)
      if (colorDistance(worn[a][1], worn[b][1]) < 20) merged.push(`${worn[a][0]} and ${worn[b][0]}`);
  if (merged.length) add("warning", "materials", `The ${list(merged)} have nearly the same color`, "They merge into one shape. Change one of them, or keep them equal for a one-piece look.");

  if (values.lightDirection === "none") add("info", "lighting", "No light direction", "Colors stay flat and only seams and contours describe the form.", { key: "lightDirection" });
  else if (!flat) {
    const light = lightVector(values);
    const wrong = frame.parts
      .filter((part) => ["torso", "head", "hair-front", "skirt", "cape", "left-thigh", "right-thigh"].includes(part.id))
      .filter((part) => litWrong(litBalance(part, shades, light[0], light[1])));
    if (wrong.length) add("warning", "lighting", `${list(wrong.map((part) => part.name))} ${wrong.length === 1 ? "is" : "are"} lit from the wrong side`, "The shaded half is brighter than the lit half. A print or a second color can cause this.", { key: "lightDirection" });
  }

  const eyes = measureEyes(result, frame, values);
  if (eyes) {
    const covered = 1 - eyes.visible;
    const [reason, key] = coverOf(eyes.cover);
    if (covered > 0.45 && !values.bangsCoverEyes)
      add("warning", "face", `${percent(covered)} of the eyes ${covered === 1 ? "are" : "is"} covered`, reason, { key });
    else if (eyes.contrast < 0.12 && !["happy"].includes(values.eyeStyle))
      suggest("face", "The eyes hardly stand out from the skin", "", { raise: ["eyeSize"], show: "irisColor" }, "choose an iris color further from the skin color");
  }
  const hair = frame.parts.filter((part) => HAIR_PARTS.has(part.id));
  if (hair.length && values.hairstyle !== "none" && !flat && featureLevel(budget, "hairLocks") && shadeCount(hair, rampFor(result, values.hairColor)) < 3) {
    if (fixedPalette)
      add("info", "hair", "The palette leaves few shades for the hair", "Its locks stay flat. A larger canvas, another hair color or a palette with more colors gives them form.", { key: "hairColor" });
    else suggest("hair", "The hair reads as one flat mass", "", { raise: ["hairDetail", "hairShine", "paletteDepth"], show: "hairColor" }, "choose another hair color");
  }
  // Equal brightness alone is fine: silver hair on pale skin still differs in hue.
  if (values.hairstyle !== "none" && colorDistance(values.hairColor, values.skinTone) < HAIR_SKIN_DISTANCE)
    add("warning", "hair", "Hair and skin have nearly the same color", "The hairline disappears, most of all at small sizes. Make one of the two lighter or darker.", { key: "hairColor" });

  const garments = measureGarments(frame);
  if (featureLevel(budget, "folds") > 1 && !flat && budget.regions.figure >= 84 && garments.flat > 0.3) {
    const title = `One flat patch covers ${percent(garments.flat)} of the outfit`;
    if (fixedPalette) add("info", "garments", title, "The palette leaves few shades for it. Another garment color or a palette with more colors gives it folds.");
    else suggest("garments", title, "", { raise: ["clothingDetail", "ambientOcclusion"] }, "choose a garment with more construction");
  }

  const flicker = measureFlicker(result);
  if (flicker !== null && flicker > flickerLimit(values.animation))
    suggest("animation", `${percent(flicker)} of the pixels flicker`, "Small marks appear for a single frame.", { lower: ["textureDensity", "decoration"] }, "use stepped playback");

  if (layout.headEnlarged) add("info", "resolution", "The head is drawn larger than set", `At ${height}px the chosen proportions would leave too few rows for a face.`, { key: "headBodyRatio" });
  const features = describeBudget(budget, result.config ? fullFormHeights(result.config) : {});
  for (const region of new Set(features.map((feature) => feature.region))) {
    const small = features.filter((feature) => feature.region === region && feature.cause === "resolution");
    if (!small.length) continue;
    const canvas = Math.min(...small.map((feature) => feature.canvas ?? Infinity));
    const omitted = small.filter((feature) => !feature.level).length;
    add(
      "info", "resolution",
      `${region}: ${[omitted ? `${omitted} left out` : "", small.length - omitted ? `${small.length - omitted} simplified` : ""].filter(Boolean).join(", ")}`,
      `${list(small.map((feature) => feature.label))}. ${Number.isFinite(canvas) ? `The next one fits from ${canvas}px height.` : "This figure stays too small for them on every canvas."}`,
    );
  }
  const spent = features.filter((feature) => feature.cause === "budget");
  if (spent.length) add("info", "density", `${plural(spent.length, "feature")} saved for later`, `${list(spent.map((feature) => feature.label))}: the pixel budget of this size is spent on more important features.`);
  const limited = limitedParameters(result.values, detailResolution(width, height));
  if (limited.length)
    add("info", "resolution", `${plural(limited.length, "chosen detail")} cannot show at this size`, limited.map((entry) => `${entry.label} (from ${entry.minResolution}px)`).join(", "));

  const order = (finding) => DIAGNOSTIC_LEVELS.indexOf(finding.level);
  findings.sort((a, b) => order(a) - order(b));
  const counts = Object.fromEntries(DIAGNOSTIC_LEVELS.map((level) => [level, findings.filter((finding) => finding.level === level).length]));
  return {
    tier: { id: tier.id, label: tier.label, summary: tier.summary },
    preset,
    passed: counts.error === 0,
    counts,
    findings,
    measures: {
      opaque: clusters.opaque,
      colors: clusters.colors,
      crumbs,
      density: clusters.density,
      flatGarment: garments.flat,
      eyes: eyes ? eyes.visible : null,
      flicker,
      looseParts: silhouette.islands - 1,
      holes: silhouette.holes,
    },
  };
}
