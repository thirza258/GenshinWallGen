// Deterministic structural and geometric quality checks for generated anime
// characters. Scores are transparent heuristics, not a claim of objective
// artistic quality; structural errors are what make a result fail.
import { makePaletteContext, luminance } from "../generators/core/color.js";
import { faceMetrics } from "../generators/characters/face.js";
import { resolvedHairStyle } from "../generators/characters/hair.js";

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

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

function opaqueCount(parts) {
  let count = 0;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const part of parts) {
    for (let index = 0; index < part.pixels.length; index++) {
      if (part.pixels[index] < 0) continue;
      count++;
      const x = part.x + index % part.width - part.pivotX;
      const y = part.y + Math.floor(index / part.width) - part.pivotY;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  return {
    count,
    bounds: count ? { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 } : null,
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
  const warnings = [];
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
      warnings.push(`${part.name || part.id} contains an unusually large transparent hole.`);
  }
  const frameIds = new Set(result?.frames?.[0]?.pose ? Object.keys(result.frames[0].pose) : []);
  for (const id of frameIds)
    if (!ids.has(id)) errors.push(`An animation frame targets the missing part "${id}".`);
  for (const issue of result?.issues || [])
    if (!errors.includes(issue)) warnings.push(issue);
  const hairStyle = resolvedHairStyle(result?.values || {});
  if (hairStyle.definition.none && result?.values?.facialHair === "none")
    warnings.push("This character has no hair; add a hairstyle or facial hair for a finished look.");
  return { errors, warnings };
}

export function scoreCharacter(result) {
  const values = result?.values || {};
  const layout = result?.layout || {};
  const palette = result?.palette || [];
  const rig = result?.rig || [];
  const context = makePaletteContext(palette.length ? palette : ["#000000"]);
  const metrics = [];
  const push = (key, score, detail) => metrics.push({ key, label: METRIC_LABELS[key], score: clamp(Math.round(score), 0, 100), detail });

  // Anatomy: coherent proportion relationships and connected joints.
  const headRatio = layout.bodyHeads || 5.7;
  let anatomy = scoreRange(headRatio, 2.4, 7.8, 18);
  const armRatio = (layout.arm?.length || 0) / Math.max(1, layout.targetH);
  anatomy = (anatomy + scoreRange(armRatio, 0.28, 0.5, 320)) / 2;
  const legRatio = (layout.leg?.thighLen + layout.leg?.shinLen || 0) / Math.max(1, layout.targetH);
  anatomy = (anatomy + scoreRange(legRatio, 0.34, 0.58, 280)) / 2;
  const feetOnGround = Math.abs((layout.leg?.left?.ankleY || 0) + (layout.leg?.footH || 0) - (layout.groundY || 0));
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

  const opaque = opaqueCount(rig);
  let silhouette = 55;
  if (opaque.bounds) {
    const fill = opaque.count / Math.max(1, layout.width * layout.height);
    const aspect = opaque.bounds.width / Math.max(1, opaque.bounds.height);
    silhouette = (scoreRange(fill, 0.16, 0.62, 120) + scoreRange(aspect, 0.3, 0.72, 130)) / 2;
    const headToShoulder = (layout.headW || 0) / Math.max(1, layout.shoulderW || 1);
    silhouette = (silhouette + scoreRange(headToShoulder, 0.55, 1.5, 65)) / 2;
  }
  push("silhouette", silhouette, opaque.bounds ? `${opaque.bounds.width}×${opaque.bounds.height}px occupied silhouette` : "No visible silhouette");

  // Clothing coverage: count non-skin pixels on torso and limbs.
  const skin = new Set(context.ramp(values.skinTone || "#f0c9a5", 7));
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

  // Pixel quality: density and outline presence.
  let outlinePixels = 0;
  for (const part of rig) {
    if (!part.name || /Hair|Head|Skin|Torso|Arm|Leg|Hand|Foot|Neck/i.test(part.name)) {
      for (let index = 0; index < part.pixels.length; index++) {
        const value = part.pixels[index];
        if (value < 0) continue;
        const x = index % part.width;
        const y = Math.floor(index / part.width);
        if (
          (x > 0 && part.pixels[index - 1] < 0) ||
          (x < part.width - 1 && part.pixels[index + 1] < 0) ||
          (y > 0 && part.pixels[index - part.width] < 0) ||
          (y < part.height - 1 && part.pixels[index + part.width] < 0)
        )
          outlinePixels++;
      }
    }
  }
  const pixelScore = (scoreRange(opaque.count, 40, 6500, 8) + scoreRange(outlinePixels, 10, 4000, 4)) / 2;
  push("pixel", pixelScore, `${opaque.count} opaque pixels, ${outlinePixels} silhouette edge pixels`);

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
  const { errors, warnings } = validateCharacterStructure(result);
  const report = scoreCharacter(result);
  return {
    ...report,
    passed: errors.length === 0,
    errors,
    warnings,
  };
}

export { METRIC_LABELS };