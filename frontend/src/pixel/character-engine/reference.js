// Local, deterministic character-reference analysis. The reference is first
// pixelized by the shared reference pipeline; this module then extracts broad
// design attributes (silhouette, palette, hair length, proportion family) and
// turns them into editable generator parameters. It intentionally extracts
// general traits rather than reproducing a protected character exactly.
import { hexToRgb, luminance, rgbToHsl } from "../generators/core/color.js";

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function silhouetteFrom(reference) {
  if (Array.isArray(reference?.silhouette) && reference.silhouette.length === reference.width * reference.height)
    return reference.silhouette;
  return reference.pixels.map((value) => (value >= 0 ? 1 : 0));
}

function boundsFrom(reference, mask) {
  if (reference?.bounds && !reference.bounds.empty) return reference.bounds;
  let left = reference.width;
  let top = reference.height;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < reference.height; y++)
    for (let x = 0; x < reference.width; x++) {
      if (!mask[y * reference.width + x]) continue;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
  if (right < left) return { x: 0, y: 0, width: reference.width, height: reference.height, empty: true };
  return { x: left, y: top, width: right - left + 1, height: bottom - top + 1, empty: false };
}

function frequencyInBand(reference, mask, bounds, minT, maxT) {
  const counts = new Map();
  const y0 = bounds.y + Math.floor(bounds.height * minT);
  const y1 = bounds.y + Math.ceil(bounds.height * maxT);
  for (let y = y0; y < Math.min(reference.height, y1); y++)
    for (let x = bounds.x; x < bounds.x + bounds.width; x++) {
      const index = y * reference.width + x;
      if (!mask[index]) continue;
      const value = reference.pixels[index];
      if (value < 0) continue;
      counts.set(value, (counts.get(value) || 0) + 1);
    }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([index, count]) => ({ index, count, color: reference.palette[index] || "#000000" }));
}

function widthAtRow(reference, mask, bounds, t) {
  const y = clamp(bounds.y + Math.round(bounds.height * t), 0, reference.height - 1);
  let left = -1;
  let right = -1;
  for (let x = bounds.x; x < bounds.x + bounds.width; x++) {
    if (!mask[y * reference.width + x]) continue;
    if (left < 0) left = x;
    right = x;
  }
  return left < 0 ? 0 : right - left + 1;
}

function skinScore(color) {
  const [hue, saturation, lightness] = rgbToHsl(hexToRgb(color));
  const hueDistance =
    hue > 0.45 ? 1 - hue : Math.min(Math.abs(hue - 0.06), Math.abs(hue - 0.12));
  return (
    (1 - hueDistance * 3.2) * 0.5 +
    (1 - Math.abs(saturation - 0.36) * 1.8) * 0.2 +
    (1 - Math.abs(lightness - 0.62) * 1.8) * 0.3
  );
}

function bestSkinColor(candidates) {
  return candidates
    .filter((entry) => luminance(entry.color) > 0.22)
    .map((entry) => ({ ...entry, score: skinScore(entry.color) + Math.min(4, entry.count) * 0.01 }))
    .sort((a, b) => b.score - a.score)[0];
}

function chooseHairStyle({ longHair, hairVolume, hasTails, hasBraids, hasBun }) {
  if (hasBun) return "bun";
  if (hasBraids) return "braids";
  if (hasTails) return hairVolume > 0.6 ? "twintails-long" : "twintails-short";
  if (longHair) return hairVolume > 0.62 ? "long-wavy" : "long-straight";
  if (hairVolume < 0.42) return "short-layered";
  if (hairVolume > 0.78) return "medium-layered";
  return "bob";
}

export function extractCharacterTraits(reference) {
  if (!reference?.pixels?.length || !reference?.palette?.length)
    throw new Error("Pixelize a reference before extracting character traits.");
  const mask = silhouetteFrom(reference);
  const bounds = boundsFrom(reference, mask);
  const full = frequencyInBand(reference, mask, bounds, 0, 1);
  const top = frequencyInBand(reference, mask, bounds, 0, 0.22);
  const middle = frequencyInBand(reference, mask, bounds, 0.32, 0.68);
  const lower = frequencyInBand(reference, mask, bounds, 0.6, 0.98);
  const head = frequencyInBand(reference, mask, bounds, 0.08, 0.4);
  const hairColor = top[0]?.color || full[0]?.color || "#6b4a37";
  const skinCandidate = bestSkinColor(head) || bestSkinColor(middle) || full[0];
  const skinTone = skinCandidate?.color || "#f0c9a5";
  const outfitColor =
    middle.find((entry) => entry.color !== hairColor && entry.color !== skinTone)?.color ||
    middle[0]?.color ||
    "#638fba";
  const bottomColor =
    lower.find((entry) => entry.color !== hairColor && entry.color !== outfitColor)?.color ||
    lower[0]?.color ||
    "#38445f";
  const accent =
    full.find(
      (entry) =>
        ![hairColor, skinTone, outfitColor, bottomColor].includes(entry.color) &&
        luminance(entry.color) > 0.25,
    )?.color || outfitColor;
  const brightEye = [...full]
    .filter((entry) => {
      const [hue, saturation, lightness] = rgbToHsl(hexToRgb(entry.color));
      return saturation > 0.35 && lightness > 0.22 && lightness < 0.82 && hue > 0.45 && hue < 0.75;
    })
    .sort((a, b) => b.count - a.count)[0];
  const eyeColor = brightEye?.color || accent;
  const shoulderWidth = widthAtRow(reference, mask, bounds, 0.28);
  const hipWidth = widthAtRow(reference, mask, bounds, 0.58);
  const ratio = bounds.width / Math.max(1, bounds.height);
  const aspect = bounds.height / Math.max(1, bounds.width);
  const hairPixels = full.find((entry) => entry.color === hairColor)?.count || 0;
  let lowerHair = 0;
  const hairStart = bounds.y + Math.round(bounds.height * 0.52);
  for (let y = hairStart; y < bounds.y + bounds.height; y++)
    for (let x = bounds.x; x < bounds.x + bounds.width; x++) {
      const index = y * reference.width + x;
      if (mask[index] && reference.pixels[index] >= 0 && reference.palette[reference.pixels[index]] === hairColor)
        lowerHair++;
    }
  const longHair = lowerHair > Math.max(2, hairPixels * 0.14);
  const hairVolume = clamp((widthAtRow(reference, mask, bounds, 0.15) / Math.max(1, bounds.width)) * 1.15, 0, 1);
  const proportionPreset =
    ratio > 0.64 || aspect < 2.2
      ? "chibi"
      : aspect < 2.8
        ? "super-deformed"
        : aspect < 3.5
          ? "anime-rpg"
          : aspect < 4.2
            ? "standard-anime"
            : "tall-anime";
  const headBodyRatio =
    proportionPreset === "chibi"
      ? 2.7
      : proportionPreset === "super-deformed"
        ? 3.5
        : proportionPreset === "anime-rpg"
          ? 5.7
          : proportionPreset === "standard-anime"
            ? 6.7
            : 7.6;
  const presentation =
    hipWidth > shoulderWidth * 1.14
      ? "feminine"
      : shoulderWidth > hipWidth * 1.14
        ? "masculine"
        : "androgynous";
  const wideLower = widthAtRow(reference, mask, bounds, 0.82) > shoulderWidth * 1.25;
  const hasTails =
    ratio < 0.72 && widthAtRow(reference, mask, bounds, 0.24) > widthAtRow(reference, mask, bounds, 0.42) * 1.18;
  const hasBun = widthAtRow(reference, mask, bounds, 0.04) < widthAtRow(reference, mask, bounds, 0.14) * 0.62;
  const hasBraids = longHair && ratio < 0.48;
  const hairstyle = chooseHairStyle({ longHair, hairVolume, hasTails, hasBraids, hasBun });
  const topStyle = wideLower ? "robe" : "shirt";
  const bottomStyle = wideLower ? "pleated-skirt" : "pants";
  const traits = {
    presentation,
    proportionPreset,
    headBodyRatio,
    artStyle: proportionPreset === "chibi" ? "chibi" : "anime",
    hairstyle,
    hairColor,
    hairHighlight: top[1]?.color || accent,
    hairLength: longHair ? 78 : hairstyle === "bob" ? 45 : 34,
    hairVolume: Math.round(hairVolume * 100),
    bangs: "side",
    skinTone,
    irisColor: eyeColor,
    topColor: outfitColor,
    bottomColor,
    shoeColor: lower[0]?.color || "#5b3a2e",
    accessoryColor: accent,
    accentColor: accent,
    topStyle,
    bottomStyle,
    outerwear: "none",
    accessory: "none",
    eyeStyle: "anime",
    eyeSize: proportionPreset === "chibi" ? 82 : 68,
    genderPresentation: presentation,
    faceShape: "oval",
    palette: reference.palette.slice(0, 32),
  };
  return {
    version: 1,
    traits,
    confidence: {
      presentation: Math.abs(hipWidth - shoulderWidth) > 2 ? "medium" : "low",
      proportion: bounds.empty ? "low" : "medium",
      palette: full.length > 3 ? "high" : "low",
      hair: hairPixels > 4 ? "medium" : "low",
    },
    notes: [
      "Traits are broad design cues derived locally from the pixelized reference.",
      "The generated character is an original interpretation, not a copy.",
      "Every extracted value remains editable before generation.",
    ],
    source: { width: reference.width, height: reference.height, bounds },
  };
}

const HEX = /^#[0-9a-f]{6}$/i;

export function characterTraitsToParams(input = {}) {
  const traits = input.traits || input;
  const params = {};
  const stringKeys = [
    "genderPresentation", "presentation", "proportionPreset", "artStyle", "hairstyle", "bangs",
    "topStyle", "bottomStyle", "outerwear", "accessory", "eyeStyle", "faceShape",
  ];
  for (const key of stringKeys) if (typeof traits[key] === "string") params[key] = traits[key];
  if (params.presentation && !params.genderPresentation) params.genderPresentation = params.presentation;
  delete params.presentation;
  const numberKeys = ["headBodyRatio", "hairLength", "hairVolume", "eyeSize"];
  for (const key of numberKeys) if (Number.isFinite(Number(traits[key]))) params[key] = Number(traits[key]);
  const colorKeys = [
    "hairColor", "hairHighlight", "skinTone", "irisColor", "topColor", "bottomColor",
    "shoeColor", "accessoryColor", "accentColor",
  ];
  for (const key of colorKeys) if (HEX.test(String(traits[key] || ""))) params[key] = traits[key].toLowerCase();
  return params;
}

export function applyCharacterTraitsToConfig(config, extraction) {
  const params = characterTraitsToParams(extraction);
  return {
    ...config,
    params: { ...config.params, ...params },
    referencePalette: extraction?.traits?.palette?.length
      ? extraction.traits.palette
      : config.referencePalette,
  };
}