// Deterministic structural and geometric quality checks for generated anime
// characters. Scores are transparent heuristics, not a claim of objective
// artistic quality; structural errors are what make a result fail.
import { luminance } from "../generators/core/color.js";
import { rasterizeRig } from "../generators/animation/keyframes.js";
import { faceMetrics } from "../generators/characters/head-geometry.js";
import { resolvedHairStyle } from "../generators/characters/hair-shape.js";
import { bodyLayout } from "../generators/characters/proportions.js";
import { contractIssues, limitedParameters } from "./contract.js";
import { detailResolution } from "./detail.js";
import { AGE_PROFILES, resolveEffectiveConfig } from "./profiles.js";

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

// A remark about a sound character. The id tells the pixel diagnostics which
// remarks they already measure themselves; `key` names the control that helps.
const note = (id, area, title, detail, { level = "warning", key = null } = {}) => ({ id, area, title, detail, level, key });
const noteText = ({ title, detail }) => [title, detail].filter(Boolean).map((text) => text.replace(/\.?$/, ".")).join(" ");

const REQUIRED_PARTS = [
  "torso",
  "head",
  "left-upper-arm",
  "right-upper-arm",
  "left-forearm",
  "right-forearm",
  "left-hand",
  "right-hand",
  "left-thigh",
  "right-thigh",
  "left-shin",
  "right-shin",
  "left-foot",
  "right-foot",
];

const METRIC_LABELS = {
  anatomy: "Anatomy",
  face: "Face",
  silhouette: "Silhouette",
  clothing: "Clothing",
  palette: "Palette",
  pixel: "Pixel quality",
  rig: "Rig",
};

function scoreRange(value, min, max, falloff = 1) {
  if (!Number.isFinite(value)) return 0;
  if (value >= min && value <= max) return 100;
  const distance = value < min ? min - value : value - max;
  return clamp(Math.round(100 - distance * falloff), 0, 100);
}

// Measures the finished first frame, so overlapping parts count once and
// children sit where their parents put them. Auras are effects, not silhouette.
function occupiedFrame(result) {
  const { width, height } = result;
  const parts = result.rig.filter((part) => part.id !== "aura");
  const pixels = rasterizeRig(parts, result.frames?.[0]?.pose || {}, width, height, { pixelSnap: true });
  const at = (x, y) => (x < 0 || y < 0 || x >= width || y >= height ? -1 : pixels[y * width + x]);
  let count = 0;
  let edges = 0;
  let strays = 0;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      if (at(x, y) < 0) continue;
      count++;
      const straight = (at(x - 1, y) >= 0) + (at(x + 1, y) >= 0) + (at(x, y - 1) >= 0) + (at(x, y + 1) >= 0);
      if (straight < 4) edges++;
      if (!straight && [at(x - 1, y - 1), at(x + 1, y - 1), at(x - 1, y + 1), at(x + 1, y + 1)].every((value) => value < 0)) strays++;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  return {
    count,
    edges,
    strays,
    bounds: count ? { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 } : null,
  };
}

// Gear is allowed to run off the canvas a little; a cut-off body never is.
const LOOSE_PARTS = new Set(["aura", "wings", "cape", "weapon", "tail", "hair-tails", "hair-back"]);

function clippedPixels(result) {
  const pad = Math.max(8, Math.round(Math.max(result.width, result.height) * 0.3));
  const width = result.width + pad * 2;
  const height = result.height + pad * 2;
  const pose = result.frames?.[0]?.pose || {};
  const count = (parts) => {
    if (!parts.length) return 0;
    const pixels = rasterizeRig(parts, pose, width, height, { pixelSnap: true });
    let outside = 0;
    for (let index = 0; index < pixels.length; index++) {
      if (pixels[index] < 0) continue;
      const x = (index % width) - pad;
      const y = Math.floor(index / width) - pad;
      if (x < 0 || y < 0 || x >= result.width || y >= result.height) outside++;
    }
    return outside;
  };
  // Only root parts carry canvas coordinates; children follow their parent.
  const shifted = result.rig.map((part) => (part.parent ? part : { ...part, x: part.x + pad, y: part.y + pad }));
  const body = count(shifted.filter((part) => !LOOSE_PARTS.has(part.id)));
  return { body, gear: Math.max(0, count(shifted.filter((part) => part.id !== "aura")) - body) };
}

// How far the presentation profile moves the outline at this resolution, in
// pixels summed over shoulders, waist, hips, neck and limbs.
function presentationShift(result) {
  const { values, layout } = result;
  if (!values?.genderPresentation || !layout?.shoulderW) return null;
  const options = { ageScale: AGE_PROFILES[values.ageCategory]?.scale ?? 1 };
  const measure = (genderPresentation) => {
    const { effective } = resolveEffectiveConfig(values, { genderPresentation });
    const body = bodyLayout(effective, layout.width, layout.height, options);
    return [body.shoulderW, body.chestW, body.waistW, body.hipW, body.neckW, body.arm.thickness, body.leg.thickness, body.leg.thighLen + body.leg.shinLen];
  };
  const base = measure("neutral");
  return measure(values.genderPresentation).reduce((sum, value, index) => sum + Math.abs((value || 0) - (base[index] || 0)), 0);
}

// Integrity checks are separate from the seven scores: they answer "does every
// control do something here", not "does it look good".
export function characterIntegrity(result) {
  const notes = [];
  const schemaIssues = contractIssues(result.values || {});
  if (schemaIssues.length) notes.push(note("contract", "structure", "Parameter contract is incomplete", schemaIssues.join(", ")));
  const limited = limitedParameters(result.values || {}, detailResolution(result.width, result.height));
  if (limited.length)
    notes.push(note(
      "limited", "resolution",
      `${limited.length} active ${limited.length === 1 ? "detail is" : "details are"} too small to show at ${result.width}×${result.height}px`,
      `${limited.slice(0, 5).map((entry) => entry.label).join(", ")}${limited.length > 5 ? "…" : ""}`,
      { level: "info" },
    ));
  const clipping = clippedPixels(result);
  if (clipping.body > 0) notes.push(note("clipped-body", "silhouette", `${clipping.body} body pixels fall outside the canvas in this pose`, "", { key: "height" }));
  if (clipping.gear > Math.max(6, result.width * 0.4))
    notes.push(note("clipped-gear", "silhouette", "Gear is cut off by the canvas edge", "Shrink the figure with Height or use a larger canvas.", { key: "height" }));
  const shift = presentationShift(result);
  const strength = Number(result.values?.presentationStrength ?? 0);
  if (shift !== null && result.values.genderPresentation !== "neutral" && strength > 0 && result.values.bodyFrame !== "custom" && shift < 1.5)
    notes.push(note(
      "presentation", "silhouette", "Presentation changes less than two pixels here", "Raise its strength or use a larger canvas.",
      { level: "info", key: "presentationStrength" },
    ));
  return {
    schemaComplete: schemaIssues.length === 0,
    limitedParameters: limited.map((entry) => entry.key),
    clippedBodyPixels: clipping.body,
    clippedGearPixels: clipping.gear,
    presentationShift: shift === null ? null : Math.round(shift * 10) / 10,
    notes,
  };
}

function connectedHoles(part) {
  // Count transparent pixels fully enclosed by opaque pixels on all four sides
  // within a single part; large holes usually mean a broken silhouette.
  let holes = 0;
  const { width, height, pixels } = part;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      if (pixels[y * width + x] >= 0) continue;
      if (
        pixels[y * width + x - 1] >= 0 &&
        pixels[y * width + x + 1] >= 0 &&
        pixels[(y - 1) * width + x] >= 0 &&
        pixels[(y + 1) * width + x] >= 0
      )
        holes++;
    }
  }
  return holes;
}

export function validateCharacterStructure(result) {
  const errors = [];
  const notes = [];
  if (!result?.rig?.length) errors.push("The character has no rig.");
  if (!result?.frames?.length) errors.push("The character has no animation frames.");
  const ids = new Set((result?.rig || []).map((part) => part.id));
  for (const id of REQUIRED_PARTS)
    if (!ids.has(id)) errors.push(`The rig is missing "${id}".`);
  if (result?.rig?.length > 32) errors.push("The rig exceeds the 32-part editor limit.");
  for (const part of result?.rig || []) {
    if (part.parent && !ids.has(part.parent))
      errors.push(`${part.name || part.id} references a missing parent.`);
    if (
      !Number.isFinite(part.pivotX) ||
      !Number.isFinite(part.pivotY) ||
      part.pivotX < 0 ||
      part.pivotX > part.width ||
      part.pivotY < 0 ||
      part.pivotY > part.height
    )
      errors.push(`${part.name || part.id} has an invalid pivot.`);
    if (part.width < 1 || part.height < 1 || part.width > 256 || part.height > 256)
      errors.push(`${part.name || part.id} has invalid dimensions.`);
    if (part.pixels?.some?.((value) => value >= (result.palette?.length || 0)))
      errors.push(`${part.name || part.id} contains an invalid palette index.`);
    const holes = connectedHoles(part);
    if (holes > Math.max(12, part.width * part.height * 0.18))
      notes.push(note("hole", "silhouette", `${part.name || part.id} contains an unusually large transparent hole`, "Generate again, or choose another design for this part."));
  }
  const frameIds = new Set(result?.frames?.[0]?.pose ? Object.keys(result.frames[0].pose) : []);
  for (const id of frameIds)
    if (!ids.has(id)) errors.push(`An animation frame targets the missing part "${id}".`);
  for (const issue of result?.issues || [])
    if (!errors.includes(issue)) notes.push(note("issue", "structure", issue, ""));
  const hairStyle = resolvedHairStyle(result?.values || {});
  if (hairStyle.definition.none && result?.values?.facialHair === "none")
    notes.push(note("hairless", "hair", "This character has no hair", "Add a hairstyle or facial hair, unless it belongs to the design.", { level: "info", key: "hairstyle" }));
  return { errors, notes };
}

export function scoreCharacter(result) {
  const values = result?.effective || result?.values || {};
  const layout = result?.layout || {};
  const palette = result?.palette || [];
  const rig = result?.rig || [];
  const metrics = [];
  const push = (key, score, detail) => metrics.push({ key, label: METRIC_LABELS[key], score: clamp(Math.round(score), 0, 100), detail });

  // Anatomy: coherent proportion relationships and connected joints.
  const headRatio = layout.bodyHeads || 5.7;
  let anatomy = scoreRange(headRatio, 2.4, 7.8, 18);
  const armRatio = (layout.arm?.length || 0) / Math.max(1, layout.targetH);
  anatomy = (anatomy + scoreRange(armRatio, 0.28, 0.5, 320)) / 2;
  const legRatio = (layout.leg?.thighLen + layout.leg?.shinLen || 0) / Math.max(1, layout.targetH);
  anatomy = (anatomy + scoreRange(legRatio, 0.34, 0.58, 280)) / 2;
  // Legs may differ in length, and the longer one carries the figure.
  const ankle = Math.max(layout.leg?.left?.ankleY || 0, layout.leg?.right?.ankleY || 0);
  const feetOnGround = Math.abs(ankle + (layout.leg?.footH || 0) - (layout.groundY || 0));
  anatomy = (anatomy + scoreRange(feetOnGround, 0, 2, 30)) / 2;
  push("anatomy", anatomy, `${headRatio.toFixed(1)} heads tall; arms ${Math.round(armRatio * 100)}% of height`);

  // Face: eyes inside the head and a readable separation.
  let face;
  try {
    const faceData = faceMetrics(layout, values);
    const eyeSpread = Math.abs(faceData.eyeXs[1] - faceData.eyeXs[0]);
    const fit = scoreRange(eyeSpread, Math.max(2, faceData.eyeW), layout.headW * 0.72, 18);
    const verticalFit = scoreRange(faceData.eyeY, faceData.top + 1, faceData.top + faceData.rows - 2, 20);
    const featureSize = scoreRange(faceData.eyeW, 1, Math.max(2, layout.headW * 0.35), 24);
    face = (fit + verticalFit + featureSize) / 3;
  } catch {
    face = 0;
  }
  const hairStyle = resolvedHairStyle(values);
  if (hairStyle.definition.none && values.facialHair === "none") face -= 20;
  push("face", face, "Eye placement, spacing and native-resolution readability");

  const opaque = occupiedFrame(result);
  let silhouette = 55;
  if (opaque.bounds) {
    const fill = opaque.count / Math.max(1, layout.width * layout.height);
    const aspect = opaque.bounds.width / Math.max(1, opaque.bounds.height);
    // Children fill little of the canvas; wide hats, capes and wings are fine.
    silhouette = (scoreRange(fill, 0.1, 0.62, 400) + scoreRange(aspect, 0.25, 1.05, 130)) / 2;
    // A two-heads-tall chibi is meant to have a head wider than its shoulders.
    const headToShoulder = (layout.headW || 0) / Math.max(1, layout.shoulderW || 1);
    const widest = 1.5 * Math.max(1, 4.2 / (layout.bodyHeads || 4.2));
    silhouette = (silhouette + scoreRange(headToShoulder, 0.55, widest, 65)) / 2;
  }
  push("silhouette", silhouette, opaque.bounds ? `${opaque.bounds.width}×${opaque.bounds.height}px occupied silhouette` : "No visible silhouette");

  // Clothing coverage: count non-skin pixels on torso and limbs.
  const skinHexes = new Set(result?.skinColors || []);
  const skin = new Set(palette.flatMap((hex, index) => (skinHexes.has(hex) ? [index] : [])));
  let bodyPixels = 0;
  let clothed = 0;
  for (const id of ["torso", "left-upper-arm", "right-upper-arm", "left-forearm", "right-forearm", "left-thigh", "right-thigh", "left-shin", "right-shin"]) {
    const part = rig.find((entry) => entry.id === id);
    if (!part) continue;
    for (const value of part.pixels) {
      if (value < 0) continue;
      bodyPixels++;
      if (!skin.has(value)) clothed++;
    }
  }
  const coverage = bodyPixels ? clothed / bodyPixels : 0;
  let clothing = scoreRange(coverage, 0.18, 0.96, 110);
  if (["none", "tank-top"].includes(values.topStyle) && values.bottomStyle === "none") clothing -= 15;
  push("clothing", clothing, `${Math.round(coverage * 100)}% of body pixels are clothed`);

  // Palette: readable contrast and enough palette depth.
  const unique = new Set(rig.flatMap((part) => part.pixels.filter((value) => value >= 0)));
  const contrast = Math.abs(luminance(values.hairColor || "#6b4a37") - luminance(values.skinTone || "#f0c9a5"));
  const outfitContrast = Math.abs(luminance(values.topColor || "#638fba") - luminance(values.bottomColor || "#38445f"));
  const paletteScore = (scoreRange(unique.size, 5, 64, 3) + scoreRange(contrast, 0.04, 0.7, 180) + scoreRange(outfitContrast, 0.02, 0.6, 180)) / 3;
  push("palette", paletteScore, `${unique.size} used colors · ${contrast.toFixed(2)} hair/skin luminance delta`);

  // Pixel quality: density, outline presence and stray pixels. The limits are
  // shares, because fixed counts failed every large sprite.
  const filled = (opaque.count / Math.max(1, result.width * result.height)) * 100;
  const edgeShare = (opaque.edges / Math.max(1, opaque.count)) * 100;
  const pixelScore =
    (scoreRange(filled, 8, 70, 6) + scoreRange(edgeShare, 4, 62, 4) + scoreRange(opaque.strays, 0, 1, 20)) / 3;
  push("pixel", pixelScore, `${opaque.count} opaque pixels, ${opaque.edges} silhouette edge pixels, ${opaque.strays} stray pixels`);

  // Rig integrity and part economy.
  const ids = new Set(rig.map((part) => part.id));
  const missingParents = rig.filter((part) => part.parent && !ids.has(part.parent)).length;
  const badPivots = rig.filter(
    (part) => part.pivotX < 0 || part.pivotX > part.width || part.pivotY < 0 || part.pivotY > part.height,
  ).length;
  const rigScore = clamp(100 - missingParents * 25 - badPivots * 15 - Math.max(0, rig.length - 28) * 4, 0, 100);
  push("rig", rigScore, `${rig.length} parts, ${missingParents} missing parents, ${badPivots} invalid pivots`);

  const overall = Math.round(metrics.reduce((sum, metric) => sum + metric.score, 0) / metrics.length);
  return {
    version: 1,
    heuristic: true,
    note: "Scores are deterministic geometry checks, not an objective judgment of artistic quality.",
    overall,
    metrics,
  };
}

export function evaluateCharacterQuality(result) {
  const structure = validateCharacterStructure(result);
  const { errors } = structure;
  const report = scoreCharacter(result);
  // A broken rig cannot be posed, so the integrity pass only runs on a sound one.
  const { notes: remarks = [], ...integrity } = errors.length ? {} : characterIntegrity(result);
  const notes = [...structure.notes, ...remarks];
  return {
    ...report,
    passed: errors.length === 0,
    errors,
    warnings: notes.map(noteText),
    notes,
    integrity: errors.length ? null : integrity,
  };
}

export { METRIC_LABELS };