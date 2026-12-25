// Detail presets, resolution tiers and the pixel budget of one character.
//
// A sprite only has so many pixels. The budget decides what they are spent on:
// construction first, then identity, material and light, and decoration last.
// A feature is drawn when its region is large enough to keep it recognisable
// and the region still has pixels to spend. Otherwise it is simplified or left
// out, and the reason is kept so the interface can explain it.
//
// Everything here is plain data derived from the settings and the anatomy
// layout. Nothing depends on time, random numbers or earlier results.

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

// Tiers follow the canvas height, because the figure is always scaled to it.
export const RESOLUTION_TIERS = [
  { id: "micro", label: "Micro", upTo: 24, example: "16×16 to 24×24", summary: "Iconic silhouette with simplified features" },
  { id: "tiny", label: "Tiny", upTo: 48, example: "24×32 to 32×48", summary: "Readable pose and outfit blocks with a compact face" },
  { id: "standard", label: "Standard", upTo: 96, example: "48×64 to 64×96", summary: "Distinct eyes and mouth, hair groups and garment forms" },
  { id: "detailed", label: "Detailed", upTo: 192, example: "96×128 to 128×192", summary: "Layered face, hair clusters, seams and folds" },
  { id: "showcase", label: "Showcase", upTo: Infinity, example: "192×256 and larger", summary: "Fine decoration, nuanced materials and controlled texture" },
];

// The height a figure can really use. Very narrow canvases limit its width.
export const detailResolution = (width, height) => Math.min(height, width * 2);

export const resolutionTier = (width, height) => {
  const size = detailResolution(width, height);
  return RESOLUTION_TIERS.find((tier) => size <= tier.upTo);
};

// Sliders that a preset, an art style and the overall detail level work on.
export const DETAIL_KEYS = [
  "silhouetteDetail", "faceDetail", "hairDetail", "clothingDetail", "accessoryDetail", "decoration",
  "textureDensity", "paletteDepth", "hueShift", "rampContrast", "ambientOcclusion", "clusterScale",
];

// Deltas on top of the sliders, exactly like the body profiles: the sliders keep
// working under every preset. `refined` is the baseline and changes nothing;
// `custom` leaves everything to the sliders.
export const DETAIL_PRESETS = {
  minimal: {
    label: "Minimal",
    summary: "Iconic silhouette, few colors and hardly any interior marks",
    deltas: {
      silhouetteDetail: -40, faceDetail: -34, hairDetail: -42, clothingDetail: -40, accessoryDetail: -40, decoration: -40,
      textureDensity: -50, paletteDepth: -3, ambientOcclusion: -40, clusterScale: 45,
    },
  },
  classic: {
    label: "Classic",
    summary: "Clean retro sprite with deliberate clusters and limited ramps",
    deltas: {
      silhouetteDetail: -20, faceDetail: -16, hairDetail: -22, clothingDetail: -20, accessoryDetail: -20, decoration: -24,
      textureDensity: -30, paletteDepth: -1, ambientOcclusion: -20, clusterScale: 20,
    },
  },
  refined: { label: "Refined", summary: "Expressive face, layered hair, garment folds and material shading", deltas: {} },
  "highly-detailed": {
    label: "Highly Detailed",
    summary: "More clusters, highlights, seams and accessories with richer materials",
    deltas: {
      silhouetteDetail: 18, faceDetail: 24, hairDetail: 24, clothingDetail: 24, accessoryDetail: 24, decoration: 24,
      textureDensity: 20, paletteDepth: 1, ambientOcclusion: 15, clusterScale: -8,
    },
  },
  showcase: {
    label: "Showcase",
    summary: "The most detail this resolution can carry, with strict noise control",
    deltas: {
      silhouetteDetail: 34, faceDetail: 50, hairDetail: 50, clothingDetail: 50, accessoryDetail: 50, decoration: 52,
      textureDensity: 34, paletteDepth: 1, ambientOcclusion: 26, clusterScale: 6,
    },
  },
  custom: { label: "Custom", summary: "Only your own detail sliders", deltas: {} },
};

const BUDGET_REGIONS = {
  silhouette: { label: "Silhouette", key: "silhouetteDetail" },
  face: { label: "Face", key: "faceDetail" },
  hair: { label: "Hair", key: "hairDetail" },
  clothing: { label: "Clothing", key: "clothingDetail" },
  accessories: { label: "Accessories", key: "accessoryDetail" },
  decoration: { label: "Decoration", key: "decoration" },
  texture: { label: "Texture", key: "textureDensity" },
};

// One entry per optional feature, in order of importance within its region.
// size: [measure, pixels for the full form, pixels for a simplified form].
// cost: pixels the feature needs to read as itself. at: the share of the
// region's slider from which the feature is wanted at all.
export const DETAIL_FEATURES = [
  { id: "contourBreaks", region: "silhouette", label: "Cuffs, hems and collars that break the contour", size: ["figure", 60, 40], cost: 10, at: 0.24 },
  { id: "contourTips", region: "silhouette", label: "Pointed hair and fabric tips", size: ["figure", 72, 52], cost: 16, at: 0.36 },
  { id: "contourLayers", region: "silhouette", label: "Layered edges, joints and folds in the contour", size: ["figure", 112, 88], cost: 40, at: 0.62 },

  { id: "eyes", region: "face", label: "Eyes with white and iris", size: ["head", 9, 4], cost: 6, at: 0 },
  { id: "mouth", region: "face", label: "Mouth shape", size: ["head", 11, 7], cost: 3, at: 0 },
  { id: "brows", region: "face", label: "Eyebrows", size: ["head", 11, 9], cost: 4, at: 0.1 },
  { id: "nose", region: "face", label: "Nose", size: ["head", 14, 9], cost: 2, at: 0.12 },
  { id: "eyeHighlights", region: "face", label: "Eye catchlights", size: ["eye", 4, 3], cost: 4, at: 0.14 },
  { id: "eyeGradient", region: "face", label: "Iris gradient and pupil", size: ["eye", 5, 3], cost: 8, at: 0.2 },
  { id: "lashes", region: "face", label: "Eyelashes", size: ["eye", 4, 3], cost: 7, at: 0.26 },
  { id: "faceModelling", region: "face", label: "Cheek and jaw planes", size: ["head", 18, 14], cost: 22, at: 0.32 },
  { id: "lips", region: "face", label: "Lip shading", size: ["head", 20, 16], cost: 8, at: 0.4 },
  { id: "eyelids", region: "face", label: "Eyelid folds", size: ["eye", 7, 6], cost: 12, at: 0.42 },
  { id: "eyeDepth", region: "face", label: "Second catchlight and iris rim", size: ["eye", 8, 6], cost: 16, at: 0.62 },
  { id: "earDetail", region: "face", label: "Inner ear and temple", size: ["head", 24, 18], cost: 14, at: 0.6 },
  { id: "faceAccents", region: "face", label: "Lower lashes, eyelid tint and lip gleam", size: ["head", 32, 26], cost: 20, at: 0.86 },

  { id: "hairVolume", region: "hair", label: "Hair volume shading", size: ["head", 7, 4], cost: 12, at: 0 },
  { id: "hairLocks", region: "hair", label: "Separate bangs and locks", size: ["head", 12, 8], cost: 20, at: 0.14 },
  { id: "hairShine", region: "hair", label: "Grouped hair highlights", size: ["head", 12, 8], cost: 14, at: 0.12 },
  { id: "hairStrands", region: "hair", label: "Strand groups", size: ["head", 18, 14], cost: 48, at: 0.3 },
  { id: "hairTips", region: "hair", label: "Shaded lock tips", size: ["head", 18, 14], cost: 26, at: 0.36 },
  { id: "hairDepth", region: "hair", label: "Second highlight and under-lock shadow", size: ["head", 24, 20], cost: 90, at: 0.62 },
  { id: "hairFlyaways", region: "hair", label: "Fine strands and split tips", size: ["head", 26, 24], cost: 30, at: 0.84 },

  { id: "collar", region: "clothing", label: "Collar and neckline", size: ["torso", 12, 6], cost: 10, at: 0 },
  { id: "cuffs", region: "clothing", label: "Cuffs and hems", size: ["limb", 3, 2], cost: 12, at: 0.08 },
  { id: "fasteners", region: "clothing", label: "Buttons, zips and lacing", size: ["torso", 13, 9], cost: 8, at: 0.14 },
  { id: "folds", region: "clothing", label: "Folds at waist, elbow and knee", size: ["torso", 14, 11], cost: 34, at: 0.24 },
  { id: "pockets", region: "clothing", label: "Pockets and flaps", size: ["torso", 18, 14], cost: 24, at: 0.32 },
  { id: "seams", region: "clothing", label: "Seams and plackets", size: ["torso", 24, 20], cost: 60, at: 0.4 },
  { id: "drape", region: "clothing", label: "Secondary folds and drape", size: ["torso", 34, 24], cost: 130, at: 0.62 },
  { id: "stitching", region: "clothing", label: "Stitching", size: ["torso", 42, 32], cost: 90, at: 0.8 },

  { id: "gearForm", region: "accessories", label: "Gear shape segments", size: ["figure", 40, 26], cost: 10, at: 0 },
  { id: "gearHighlights", region: "accessories", label: "Gear highlights", size: ["figure", 48, 34], cost: 10, at: 0.16 },
  { id: "gearFittings", region: "accessories", label: "Buckles, rivets and clasps", size: ["figure", 80, 60], cost: 22, at: 0.36 },
  { id: "gearRelief", region: "accessories", label: "Engraving and secondary edges", size: ["figure", 112, 92], cost: 60, at: 0.64 },
  { id: "gearInlay", region: "accessories", label: "Inlays, gems and worn edges", size: ["figure", 140, 100], cost: 50, at: 0.86 },

  { id: "trim", region: "decoration", label: "Trim lines", size: ["torso", 16, 12], cost: 14, at: 0.12 },
  { id: "embroidery", region: "decoration", label: "Embroidered borders", size: ["torso", 26, 22], cost: 60, at: 0.46 },
  { id: "motifs", region: "decoration", label: "Motifs and runes", size: ["torso", 34, 28], cost: 90, at: 0.68 },
  { id: "particles", region: "decoration", label: "Extra effect particles", size: ["figure", 60, 40], cost: 24, at: 0.56 },

  { id: "materialTexture", region: "texture", label: "Material texture", size: ["torso", 22, 14], cost: 40, at: 0.22 },
  { id: "microTexture", region: "texture", label: "Fine weave and grain", size: ["torso", 40, 32], cost: 160, at: 0.76 },
];

const MEASURE_LABELS = { head: "a head", eye: "an eye", torso: "a torso", limb: "a sleeve", figure: "a figure" };

// The pixel sizes everything else is judged by.
function measureRegions(values, layout) {
  const head = Math.round(layout.headH || 0);
  const headW = Math.round(layout.headW || 0);
  const eyeSize = clamp(Number(values.eyeSize ?? 60), 0, 100) / 100;
  const eyeW = headW * (0.15 + eyeSize * 0.15);
  const eyeH = head * (0.15 + eyeSize * 0.24);
  const torso = Math.round(layout.torsoH || 0);
  const legs = (layout.leg?.thighLen || 0) + (layout.leg?.shinLen || 0);
  const arm = layout.arm?.thickness || 0;
  const leg = layout.leg?.thickness || 0;
  const garment = torso * (layout.chestW || 0) + 2 * arm * (layout.arm?.length || 0) + 2 * leg * legs;
  return {
    head,
    eye: Math.round(Math.min(eyeW, eyeH)),
    torso,
    limb: Math.round(arm),
    figure: Math.round(layout.targetH || layout.height || 0),
    areas: {
      silhouette: Math.round(layout.targetH || 0) * 2.4,
      face: head * headW * 0.62,
      hair: head * headW * 1.1,
      clothing: garment,
      accessories: garment * 0.4,
      decoration: garment * 0.34,
      texture: garment * 0.6,
    },
  };
}

// Fine texture and loose decoration are the first things to flicker once parts
// start to rotate, so moving sprites spend less on them.
const MOTION_CALM = 0.72;
const CALMED = new Set(["decoration", "texture"]);

const shareOf = (values, key, fallback) => clamp(Number(values[key] ?? fallback), 0, 100) / 100;

// How much of each region a setting asks for, before the size is considered.
function wantedShares(values, direction, animated) {
  // The overall detail slider scales every region; 68 is its neutral position.
  const overall = clamp(Number(values.detailLevel ?? 68), 0, 100) / 68;
  const reach = (direction.budget ?? 1) * overall;
  const calm = animated ? MOTION_CALM : 1;
  return {
    silhouette: clamp(shareOf(values, "silhouetteDetail", 50) * reach, 0, 1),
    face: clamp(shareOf(values, "faceDetail", 50) * reach, 0, 1),
    hair: clamp(shareOf(values, "hairDetail", 50) * reach, 0, 1),
    clothing: clamp(shareOf(values, "clothingDetail", 50) * reach, 0, 1),
    accessories: clamp(shareOf(values, "accessoryDetail", 50) * reach, 0, 1),
    decoration: clamp(shareOf(values, "decoration", 40) * reach * calm, 0, 1),
    texture: clamp(shareOf(values, "textureDensity", 50) * reach * calm, 0, 1),
  };
}

function decideFeature(feature, regions, share, remaining, context) {
  const [measure, full, simple] = feature.size;
  const pixels = regions[measure];
  const part = MEASURE_LABELS[measure];
  const none = (reason, cause) => ({ level: 0, state: "omitted", reason, cause });
  if (context.animated && CALMED.has(feature.region) && share < feature.at && share / MOTION_CALM >= feature.at)
    return none("Left out while an animation is selected, because it would flicker in motion.", "animation");
  if (share + 1e-9 < feature.at)
    return none(
      context.preset === "custom"
        ? `${BUDGET_REGIONS[feature.region].label} detail is set too low for it.`
        : `The ${DETAIL_PRESETS[context.preset]?.label || "current"} preset leaves it out here.`,
      "setting",
    );
  if (pixels < simple) return none(`Needs ${part} of ${simple}px, this one has ${pixels}px.`, "resolution");
  if (feature.cost * 0.5 > remaining) return none(`The pixel budget for ${BUDGET_REGIONS[feature.region].label.toLowerCase()} is spent on more important features.`, "budget");
  if (pixels < full)
    return { level: 1, state: "simplified", reason: `Simplified: the full form needs ${part} of ${full}px, this one has ${pixels}px.`, cause: "resolution" };
  if (feature.cost > remaining)
    return { level: 1, state: "simplified", reason: `Simplified to stay inside the pixel budget for ${BUDGET_REGIONS[feature.region].label.toLowerCase()}.`, cause: "budget" };
  return { level: 2, state: "rendered", reason: "", cause: "" };
}

// The complete budget: tier, region sizes, how much each region may spend and
// what became of every feature. Stored on the layout, so memoised artwork is
// keyed by it as well.
export function computeDetailBudget(values, layout, { direction = {}, animated = false } = {}) {
  const width = layout.canvasW || layout.width || 64;
  const height = layout.canvasH || layout.height || 64;
  const tier = resolutionTier(width, height);
  const { areas, ...regions } = measureRegions(values, layout);
  const shares = wantedShares(values, direction, animated);
  const context = { preset: DETAIL_PRESETS[values.detailPreset] ? values.detailPreset : "refined", animated };
  const spend = {};
  const features = {};
  for (const region of Object.keys(BUDGET_REGIONS)) {
    // Even a full slider leaves a third of the surface calm; empty areas are
    // what makes the detail next to them readable.
    const total = Math.round(areas[region] * (0.12 + shares[region] * 0.55));
    let remaining = total;
    for (const feature of DETAIL_FEATURES) {
      if (feature.region !== region) continue;
      const decision = decideFeature(feature, regions, shares[region], remaining, context);
      features[feature.id] = decision;
      if (decision.level) remaining -= feature.cost * (decision.level === 2 ? 1 : 0.5);
    }
    spend[region] = { area: Math.round(areas[region]), total, used: Math.round(total - remaining) };
  }
  return {
    tier: tier.id,
    resolution: detailResolution(width, height),
    preset: context.preset,
    animated,
    regions,
    shares,
    spend,
    features,
  };
}

// Feature states with their labels, in order, for the interface and reports.
// `heights` tells from which canvas height a feature keeps its full form; see
// fullFormHeights in the character generator.
export function describeBudget(budget, heights = {}) {
  return DETAIL_FEATURES.map((feature) => {
    const state = budget.features[feature.id];
    return {
      id: feature.id,
      label: feature.label,
      region: BUDGET_REGIONS[feature.region].label,
      ...state,
      canvas: state.cause === "resolution" ? heights[feature.id] ?? null : null,
    };
  });
}

export const featureLevel = (budget, id) => budget?.features?.[id]?.level ?? 0;
