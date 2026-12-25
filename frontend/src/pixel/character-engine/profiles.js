// Presentation, build, age, species and art-style profiles.
//
// `resolveEffectiveConfig` is pure: it reads the raw parameters and returns a
// separate effective set. Raw values are never written back, so generating,
// changing resolution or re-opening a definition cannot compound the deltas.
//
// Presentation profiles describe a drawing, not a person. They only bias
// anatomy and facial construction; hair, clothing and colours never change.

import { DETAIL_KEYS, DETAIL_PRESETS } from "./detail.js";

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export const ANATOMY_KEYS = [
  "height", "neckLength", "neckWidth", "shoulderWidth", "shoulderSlope", "chestWidth",
  "waistWidth", "hipWidth", "torsoLength", "armLength", "armThickness", "legLength",
  "legThickness", "handSize", "footSize", "muscle", "softness", "stanceWidth",
];

// Deltas at 100% strength on the 0–100 sliders. `neutral` is deliberately the
// identity profile: what the sliders say is exactly what is drawn.
export const PRESENTATION_PROFILES = {
  feminine: {
    label: "Feminine",
    summary: "Sloped narrow shoulders, defined waist, fuller hips, tapered jaw, longer lashes",
    deltas: {
      shoulderWidth: -24, shoulderSlope: 26, chestWidth: -8, waistWidth: -26, hipWidth: 26,
      neckWidth: -18, neckLength: 10, armThickness: -20, legThickness: 6, legLength: 10,
      handSize: -14, footSize: -14, muscle: -14, softness: 14, stanceWidth: -16,
      jawWidth: -28, chinLength: 6, cheeks: 12, eyeSize: 12, eyelashLength: 36,
      eyebrowThickness: -26, eyebrowPosition: 14, eyeTilt: 8, noseLength: -14, mouthWidth: -8,
    },
  },
  masculine: {
    label: "Masculine",
    summary: "Broad level shoulders, straight waist, narrow hips, wider jaw, heavier brows",
    deltas: {
      shoulderWidth: 28, shoulderSlope: -22, chestWidth: 24, waistWidth: 14, hipWidth: -18,
      neckWidth: 28, neckLength: -4, armThickness: 20, legThickness: 6, torsoLength: 8,
      handSize: 16, footSize: 14, muscle: 18, softness: -18, stanceWidth: 18,
      jawWidth: 30, chinLength: 12, cheeks: -16, eyeSize: -14, eyelashLength: -34,
      eyebrowThickness: 34, eyebrowPosition: -16, eyeTilt: -4, noseLength: 18, mouthWidth: 12,
    },
  },
  neutral: {
    label: "Neutral",
    summary: "No bias. The anatomy and face sliders are used exactly as set",
    deltas: {},
  },
  androgynous: {
    label: "Androgynous",
    summary: "Long lean line: level shoulders, slim hips, long legs and neck, fine angular face",
    deltas: {
      shoulderWidth: 8, shoulderSlope: -6, chestWidth: -8, waistWidth: -12, hipWidth: -16,
      neckLength: 20, neckWidth: -8, armThickness: -14, armLength: 8, legThickness: -10,
      legLength: 18, handSize: -4, softness: -12, stanceWidth: -4,
      jawWidth: -10, chinLength: 18, cheeks: -24, eyeSize: -4, eyelashLength: 18,
      eyebrowThickness: 6, eyebrowPosition: 6, eyeTilt: 16,
    },
  },
  nonbinary: {
    label: "Nonbinary",
    summary: "Soft straight column: even shoulders and hips, relaxed waist, rounded face, bold brows",
    deltas: {
      shoulderWidth: -8, shoulderSlope: 12, chestWidth: 4, waistWidth: 24, hipWidth: 6,
      neckWidth: 4, armThickness: 6, legThickness: 14, legLength: -6, torsoLength: 6,
      softness: 24, stanceWidth: 6,
      jawWidth: 16, chinLength: -16, cheeks: 22, eyeSize: 8, eyelashLength: 8,
      eyebrowThickness: 24, eyebrowPosition: 10, eyeTilt: -10,
    },
  },
};

export const BODY_FRAME_PROFILES = {
  slim: {
    label: "Slim",
    summary: "Narrow through every measurement with thin limbs",
    deltas: {
      shoulderWidth: -20, chestWidth: -24, waistWidth: -22, hipWidth: -20, armThickness: -26,
      legThickness: -28, neckWidth: -16, handSize: -8, muscle: -12, softness: -14, stanceWidth: -8,
    },
  },
  average: { label: "Average", summary: "Baseline proportions", deltas: {} },
  stocky: {
    label: "Stocky",
    summary: "Shorter and round: full waist, thick limbs, short neck",
    deltas: {
      height: -12, shoulderWidth: 14, chestWidth: 30, waistWidth: 58, hipWidth: 32,
      armThickness: 26, legThickness: 34, legLength: -20, neckWidth: 26, neckLength: -20,
      handSize: 10, footSize: 10, softness: 38, muscle: -8, stanceWidth: 18, shoulderSlope: 16,
    },
  },
  athletic: {
    label: "Athletic",
    summary: "V-taper with toned limbs and long legs",
    deltas: {
      shoulderWidth: 18, chestWidth: 14, waistWidth: -12, hipWidth: -4, armThickness: 14,
      legThickness: 12, legLength: 8, neckWidth: 8, muscle: 36, softness: -20, stanceWidth: 10,
    },
  },
  muscular: {
    label: "Muscular",
    summary: "Massive shoulders, chest and arms over a solid waist",
    deltas: {
      height: 8, shoulderWidth: 48, chestWidth: 46, waistWidth: 18, hipWidth: 8,
      armThickness: 58, legThickness: 40, neckWidth: 48, neckLength: -14, handSize: 18,
      footSize: 12, muscle: 64, softness: -30, stanceWidth: 30, shoulderSlope: 18,
    },
  },
  custom: {
    label: "Custom",
    summary: "Your anatomy sliders, with no automatic build or presentation changes",
    deltas: {},
  },
};

export const AGE_PROFILES = {
  child: {
    scale: 0.74, ratio: -0.9, presentation: 0.3,
    deltas: {
      headWidth: 8, eyeSize: 16, cheeks: 22, jawWidth: -8, chinLength: -18, neckLength: -22,
      shoulderWidth: -10, muscle: -30, softness: 14, noseLength: -30, eyebrowThickness: -10,
      handSize: 6, legLength: -6,
    },
  },
  teen: {
    scale: 0.92, ratio: -0.3, presentation: 0.75,
    deltas: { eyeSize: 7, cheeks: 8, shoulderWidth: -8, muscle: -10, noseLength: -10, chinLength: -6 },
  },
  "young-adult": { scale: 1, ratio: 0, presentation: 1, deltas: {} },
  adult: {
    scale: 1.02, ratio: 0.3, presentation: 1,
    deltas: {
      eyeSize: -12, jawWidth: 10, chinLength: 10, cheeks: -12, noseLength: 20,
      eyebrowThickness: 8, shoulderWidth: 6, neckWidth: 6,
    },
  },
  elder: {
    scale: 0.95, ratio: 0.1, presentation: 0.85,
    deltas: {
      eyeSize: -18, eyelashLength: -16, cheeks: -26, jawWidth: 4, chinLength: 12, noseLength: 26,
      eyebrowThickness: 24, shoulderWidth: -10, shoulderSlope: 22, neckLength: -14,
      armThickness: -8, legThickness: -8, muscle: -18, waistWidth: 10,
    },
  },
};

export const SPECIES_PROFILES = {
  elf: { deltas: { jawWidth: -8, chinLength: 12, eyeTilt: 8, neckLength: 8 } },
  orc: { deltas: { jawWidth: 28, neckWidth: 24, shoulderWidth: 10, eyeSize: -12, eyebrowThickness: 20 } },
  fantasy: { deltas: { eyeTilt: 6, chinLength: 6 } },
  "cat-like": { deltas: { eyeTilt: 14, cheeks: 8 } },
  "fox-like": { deltas: { eyeTilt: 18, chinLength: 10, jawWidth: -8 } },
  "wolf-like": { deltas: { eyeTilt: 10, jawWidth: 10, eyebrowThickness: 14 } },
  "dragon-like": { deltas: { jawWidth: 10, eyeTilt: 10, neckWidth: 8 } },
  "demon-like": { deltas: { eyeTilt: 14, chinLength: 10 } },
  angelic: { deltas: { eyelashLength: 12, cheeks: 6 } },
  beastfolk: { deltas: { armThickness: 8, eyebrowThickness: 10, jawWidth: 8 } },
};

export const ART_STYLE_PROFILES = {
  chibi: { ratio: -1.5, deltas: { headWidth: 14, headHeight: 6, eyeSize: 14, neckLength: -20, noseLength: -30, handSize: 10, footSize: 12 } },
  anime: { ratio: 0, deltas: {} },
  "modern-anime": { ratio: 0.5, deltas: { eyeSize: 6, headWidth: -8, legLength: 14, chinLength: 10, detailLevel: 10 } },
  "classic-rpg": { ratio: -0.8, deltas: { eyeSize: -12, headWidth: 6, detailLevel: -18, handSize: 6 } },
  retro: { ratio: -0.5, deltas: { eyeSize: -20, detailLevel: -40 } },
  fantasy: { ratio: 0.3, deltas: { shoulderWidth: 8, detailLevel: 10, eyeTilt: 5 } },
  "soft-anime": { ratio: -0.2, deltas: { eyeSize: 9, cheeks: 16, chinLength: -8, softness: 10 } },
  "high-detail": { ratio: 0.2, deltas: { detailLevel: 30 } },
};

const LIMITS = { eyeTilt: [-50, 50], paletteDepth: [3, 7] };

// `direction` is the character block of the chosen art style and `locked` the
// parameters the user pinned. Neither a detail preset nor a style may move a
// pinned rendering slider.
export function resolveEffectiveConfig(raw, overrides = {}, { direction = null, locked = [] } = {}) {
  const input = { ...raw, ...overrides };
  const effective = { ...input };
  const sources = {};
  const custom = input.bodyFrame === "custom";
  const anatomy = new Set(ANATOMY_KEYS);
  const age = AGE_PROFILES[input.ageCategory] || AGE_PROFILES["young-adult"];
  const art = ART_STYLE_PROFILES[input.artStyle] || ART_STYLE_PROFILES.anime;
  const strength = clamp(Number(input.presentationStrength ?? 55), 0, 100) / 100;
  // Sum first, clamp once. Clamping between profiles would make the result
  // depend on their order and lose part of a delta near either end.
  const totals = {};
  const collect = (source, deltas, amount = 1, skipAnatomy = false) => {
    if (!deltas || !amount) return;
    for (const [key, delta] of Object.entries(deltas)) {
      if (skipAnatomy && anatomy.has(key)) continue;
      const value = delta * amount;
      totals[key] = (totals[key] || 0) + value;
      (sources[key] ||= []).push({ source, delta: Math.round(value * 10) / 10 });
    }
  };
  collect("body build", BODY_FRAME_PROFILES[input.bodyFrame]?.deltas);
  collect(
    "presentation",
    PRESENTATION_PROFILES[input.genderPresentation]?.deltas,
    strength * age.presentation,
    custom,
  );
  collect("age", age.deltas, 1, custom);
  collect("species", SPECIES_PROFILES[input.species]?.deltas, 1, custom);
  collect("anime style", art.deltas, 1, custom);
  const pinned = new Set(locked || []);
  const free = (deltas) =>
    Object.fromEntries(Object.entries(deltas || {}).filter(([key]) => DETAIL_KEYS.includes(key) && !pinned.has(key)));
  const preset = free(DETAIL_PRESETS[input.detailPreset]?.deltas);
  collect("detail preset", preset);
  collect("art style", free(direction?.deltas));
  for (const [key, delta] of Object.entries(totals)) {
    const [min, max] = LIMITS[key] || [0, 100];
    // A detail preset stands for positions of the sliders, which Custom writes
    // down. So it stops at their ends before an art style adds its part.
    const shift = preset[key] || 0;
    const base = clamp(Number(input[key] ?? 50) + shift, min, max);
    effective[key] = clamp(base + delta - shift, min, max);
  }
  const ratioDelta = age.ratio + art.ratio;
  if (ratioDelta) {
    // Age and style both enlarge the head. Stop at a readable chibi instead of
    // stacking them, unless the slider itself already asks for less.
    const ratio = Number(input.headBodyRatio);
    effective.headBodyRatio = clamp(ratio + ratioDelta, Math.min(ratio, 2.3), 8);
    sources.headBodyRatio = [
      ...(age.ratio ? [{ source: "age", delta: age.ratio }] : []),
      ...(art.ratio ? [{ source: "anime style", delta: art.ratio }] : []),
    ];
  }
  if (input.artStyle === "high-detail")
    effective.eyeHighlightCount = clamp(Number(input.eyeHighlightCount) + 1, 1, 4);
  if (["elf", "fantasy"].includes(input.species) && input.earShape === "round")
    effective.earShape = "pointed";
  return { effective, sources };
}

export function presentationDeltas(name, strength = 100) {
  const amount = clamp(strength, 0, 100) / 100;
  return Object.fromEntries(
    Object.entries(PRESENTATION_PROFILES[name]?.deltas || {}).map(([key, delta]) => [key, delta * amount]),
  );
}

// Switching to Custom keeps the visible shape by writing the current effective
// anatomy into the sliders, then turning the automatic profiles off.
export function bakeCustomFrame(params) {
  const { effective } = resolveEffectiveConfig(params);
  const next = { ...params, bodyFrame: "custom" };
  for (const key of ANATOMY_KEYS)
    if (effective[key] !== undefined) next[key] = Math.round(effective[key]);
  return next;
}

// The same for detail: Custom starts from what the preset currently asks for.
// Shifts that come from the art style stay with the style. A preset does not
// move locked sliders, so they keep their value here as well.
export function bakeDetailPreset(params, { locked = [] } = {}) {
  const deltas = DETAIL_PRESETS[params.detailPreset]?.deltas || {};
  const next = { ...params, detailPreset: "custom" };
  for (const [key, delta] of Object.entries(deltas)) {
    const [min, max] = LIMITS[key] || [0, 100];
    if (params[key] !== undefined && !locked.includes(key)) next[key] = clamp(Number(params[key]) + delta, min, max);
  }
  return next;
}
