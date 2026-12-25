// A complete art direction: palette constraints, shading, outlines and detail.
// `character` holds the rules for people. They describe rendering only, never
// identity, anatomy or colours: `outline` and `shading` apply while those
// controls are on auto, `deltas` shift the detail sliders, `face` is the facial
// grammar, `gloss` how strongly materials answer to light and `budget` how
// early a style simplifies at small sizes.
export const STYLE_PRESETS = [
  {
    id: "8-bit-retro",
    name: "8-bit retro",
    description: "Chunky NES silhouettes, two-tone shading and a hard black outline.",
    paletteName: "NES 54",
    harmony: "triadic",
    constraints: { maxColors: 16, saturation: 1.05, contrast: 1.25, detail: 0.35 },
    outline: "dark",
    shading: "flat",
    detail: 0.35,
    dither: 0.35,
    background: { density: 48, detail: 42, complex: 38 },
    object: { detail: 40, complexity: 45, outlineDelay: 1 },
    character: {
      eyeStyle: "dot", lineWeight: 1, cheek: false,
      outline: "dark", shading: "flat", face: "dot", gloss: 0.7, budget: 0.85,
      deltas: { paletteDepth: -2, hueShift: -30, rampContrast: 22, textureDensity: -35, clusterScale: 25, faceDetail: -12, ambientOcclusion: -25 },
    },
  },
  {
    id: "16-bit-rpg",
    name: "16-bit RPG",
    description: "Rich three-tone ramps, coloured outlines and classic adventure detail.",
    paletteName: "Storybook",
    harmony: "analogous",
    constraints: { maxColors: 48, saturation: 1.02, contrast: 1.1, detail: 0.65 },
    outline: "colored",
    shading: "ramp",
    detail: 0.65,
    dither: 0.55,
    background: { density: 62, detail: 68, complex: 64 },
    object: { detail: 64, complexity: 65, outlineDelay: 1 },
    character: {
      eyeStyle: "rpg", lineWeight: 1, cheek: true,
      outline: "colored", shading: "cel", face: "expressive", gloss: 1, budget: 1, deltas: {},
    },
  },
  {
    id: "gba-inspired",
    name: "GBA-inspired",
    description: "Bright, saturated handheld colour with crisp readable silhouettes.",
    paletteName: "PICO-8",
    harmony: "triadic",
    constraints: { maxColors: 32, saturation: 1.2, contrast: 1.08, detail: 0.58 },
    outline: "colored",
    shading: "ramp",
    detail: 0.58,
    dither: 0.45,
    background: { density: 58, detail: 58, complex: 55 },
    object: { detail: 58, complexity: 56, outlineDelay: 1 },
    character: {
      eyeStyle: "gba", lineWeight: 1, cheek: true,
      outline: "colored", shading: "cel", face: "simple", gloss: 1, budget: 0.95,
      deltas: { paletteDepth: -1, rampContrast: 6, textureDensity: -15, clusterScale: 8 },
    },
  },
  {
    id: "cozy",
    name: "Cozy pixel art",
    description: "Warm paper tones, soft dithering and gentle, rounded shapes.",
    paletteName: "Storybook",
    harmony: "analogous",
    constraints: { maxColors: 40, saturation: 0.9, contrast: 0.92, detail: 0.52 },
    outline: "none",
    shading: "dither",
    detail: 0.52,
    dither: 0.7,
    background: { density: 52, detail: 55, complex: 45 },
    object: { detail: 52, complexity: 44, outlineDelay: 1 },
    character: {
      eyeStyle: "soft", lineWeight: 1, cheek: true,
      outline: "selective", shading: "soft", face: "simple", gloss: 0.5, budget: 0.95,
      deltas: { hueShift: 15, rampContrast: -22, textureDensity: 8, ambientOcclusion: -10, clusterScale: 10 },
    },
  },
  {
    id: "anime",
    name: "Anime pixel art",
    description: "Large expressive eyes, clean linework and luminous highlights.",
    paletteName: "Storybook",
    harmony: "complementary",
    constraints: { maxColors: 64, saturation: 1.08, contrast: 1.12, detail: 0.82 },
    outline: "dark",
    shading: "ramp",
    detail: 0.82,
    dither: 0.2,
    background: { density: 62, detail: 78, complex: 70 },
    object: { detail: 76, complexity: 68, outlineDelay: 1 },
    character: {
      eyeStyle: "anime", lineWeight: 1, cheek: true,
      outline: "colored", shading: "cel", face: "luminous", gloss: 1.1, budget: 1.1,
      deltas: { faceDetail: 14, hairDetail: 14, hueShift: 10, rampContrast: 6, textureDensity: -12 },
    },
  },
  {
    id: "dark-fantasy",
    name: "Dark fantasy",
    description: "Muted plum shadows, heavy contrast and sharp, ominous outlines.",
    paletteName: "Storybook",
    harmony: "split",
    constraints: { maxColors: 36, saturation: 0.78, contrast: 1.38, detail: 0.74 },
    outline: "dark",
    shading: "ramp",
    detail: 0.74,
    dither: 0.4,
    background: { density: 55, detail: 72, complex: 72, fog: 55 },
    object: { detail: 70, complexity: 72, outlineDelay: 1 },
    character: {
      eyeStyle: "sharp", lineWeight: 1, cheek: false,
      outline: "dark", shading: "cel", face: "simple", gloss: 0.9, budget: 1.05,
      deltas: { hueShift: 20, rampContrast: 26, ambientOcclusion: 25, textureDensity: 15, decoration: 10 },
    },
  },
  {
    id: "cyberpunk",
    name: "Cyberpunk",
    description: "Neon accents, deep navy shadows and high-contrast technological detail.",
    paletteName: "PICO-8",
    harmony: "triadic",
    constraints: { maxColors: 44, saturation: 1.3, contrast: 1.3, detail: 0.8 },
    outline: "dark",
    shading: "ramp",
    detail: 0.8,
    dither: 0.3,
    palette: ["#ff2d95", "#00e5ff", "#fcee0a"],
    background: { density: 60, detail: 80, complex: 78 },
    object: { detail: 74, complexity: 78, outlineDelay: 1 },
    character: {
      eyeStyle: "sharp", lineWeight: 1, cheek: false,
      outline: "dark", shading: "cel", face: "expressive", gloss: 1.35, budget: 1.05,
      deltas: { hueShift: 25, rampContrast: 20, accessoryDetail: 12, decoration: 12 },
    },
  },
  {
    id: "pastel-fantasy",
    name: "Pastel fantasy",
    description: "Airy lavender skies, soft rose highlights and dreamlike dithering.",
    paletteName: "Storybook",
    harmony: "analogous",
    constraints: { maxColors: 40, saturation: 0.85, contrast: 0.9, detail: 0.6 },
    outline: "colored",
    shading: "dither",
    detail: 0.6,
    dither: 0.65,
    palette: ["#f7c8e0", "#c9b6ff", "#bdebd8"],
    background: { density: 50, detail: 62, complex: 52 },
    object: { detail: 58, complexity: 52, outlineDelay: 1 },
    character: {
      eyeStyle: "soft", lineWeight: 1, cheek: true,
      outline: "selective", shading: "soft", face: "luminous", gloss: 0.7, budget: 1,
      deltas: { hueShift: 22, rampContrast: -26, decoration: 14, ambientOcclusion: -15 },
    },
  },

  {
    id: "32-bit-inspired",
    name: "32-bit-inspired",
    description: "Layered shading, extra highlights and denser environmental detail.",
    paletteName: "Storybook",
    harmony: "analogous",
    constraints: { maxColors: 80, saturation: 1.06, contrast: 1.15, detail: 0.88 },
    outline: "colored",
    shading: "ramp",
    detail: 0.88,
    dither: 0.35,
    background: { density: 70, detail: 85, complex: 82 },
    object: { detail: 82, complexity: 80, outlineDelay: 1 },
    character: {
      eyeStyle: "anime", lineWeight: 1, cheek: true,
      outline: "colored", shading: "cel", face: "expressive", gloss: 1.1, budget: 1.1,
      deltas: { clothingDetail: 10, hairDetail: 10, textureDensity: 8, paletteDepth: 1 },
    },
  },
  {
    id: "retro-rpg",
    name: "Retro RPG",
    description: "Readable 16-colour adventure sprites with bold silhouettes.",
    paletteName: "PICO-8",
    harmony: "triadic",
    constraints: { maxColors: 16, saturation: 1.1, contrast: 1.15, detail: 0.52 },
    outline: "dark",
    shading: "flat",
    detail: 0.52,
    dither: 0.4,
    background: { density: 55, detail: 55, complex: 48 },
    object: { detail: 52, complexity: 50, outlineDelay: 1 },
    character: {
      eyeStyle: "rpg", lineWeight: 1, cheek: false,
      outline: "dark", shading: "flat", face: "simple", gloss: 0.8, budget: 0.9,
      deltas: { paletteDepth: -2, textureDensity: -30, clusterScale: 20, hueShift: -15, faceDetail: -8 },
    },
  },
  {
    id: "minimalist",
    name: "Minimalist",
    description: "Few colours, generous negative space and precise single-pixel lines.",
    paletteName: "GameBoy",
    harmony: "monochromatic",
    constraints: { maxColors: 8, saturation: 0.65, contrast: 0.9, detail: 0.3 },
    outline: "none",
    shading: "flat",
    detail: 0.3,
    dither: 0.15,
    background: { density: 25, detail: 28, complex: 24 },
    object: { detail: 28, complexity: 25, outlineDelay: 1 },
    character: {
      eyeStyle: "dot", lineWeight: 1, cheek: false,
      outline: "none", shading: "flat", face: "dot", gloss: 0.4, budget: 0.8,
      deltas: {
        paletteDepth: -3, textureDensity: -50, clothingDetail: -25, hairDetail: -25, accessoryDetail: -20,
        decoration: -30, clusterScale: 35, faceDetail: -15, silhouetteDetail: -20,
      },
    },
  },
  {
    id: "isometric-inspired",
    name: "Isometric-inspired",
    description: "Angular planes, top-light highlights and diorama-friendly shapes.",
    paletteName: "Storybook",
    harmony: "split",
    constraints: { maxColors: 48, saturation: 1.02, contrast: 1.2, detail: 0.72 },
    outline: "colored",
    shading: "ramp",
    detail: 0.72,
    dither: 0.25,
    background: { density: 60, detail: 72, complex: 74 },
    object: { detail: 68, complexity: 76, outlineDelay: 1 },
    character: {
      eyeStyle: "rpg", lineWeight: 1, cheek: true,
      outline: "colored", shading: "cel", face: "simple", gloss: 1, budget: 1,
      deltas: { rampContrast: 10, silhouetteDetail: -10, ambientOcclusion: 10 },
    },
  },
  {
    id: "high-detail",
    name: "High-detail pixel art",
    description: "Maximum palette depth, fine texture and crisp highlight clusters.",
    paletteName: "Storybook",
    harmony: "analogous",
    constraints: { maxColors: 96, saturation: 1.06, contrast: 1.24, detail: 0.96 },
    outline: "colored",
    shading: "ramp",
    detail: 0.96,
    dither: 0.2,
    background: { density: 78, detail: 96, complex: 92 },
    object: { detail: 94, complexity: 90, outlineDelay: 1 },
    character: {
      eyeStyle: "anime", lineWeight: 1, cheek: true,
      outline: "colored", shading: "cel", face: "expressive", gloss: 1.15, budget: 1.15,
      deltas: {
        faceDetail: 14, hairDetail: 18, clothingDetail: 18, accessoryDetail: 18, textureDensity: 18, decoration: 12, paletteDepth: 1,
      },
    },
  },
  {
    id: "gameboy",
    name: "GameBoy monochrome",
    description: "Four shades of green, ordered dithering and strict pixel economy.",
    paletteName: "GameBoy",
    harmony: "monochromatic",
    constraints: { maxColors: 4, saturation: 0.4, contrast: 1.12, detail: 0.45 },
    outline: "dark",
    shading: "dither",
    detail: 0.45,
    dither: 1,
    colorMode: "grayscale",
    background: { density: 48, detail: 50, complex: 42 },
    object: { detail: 45, complexity: 44, outlineDelay: 1 },
    character: {
      eyeStyle: "dot", lineWeight: 1, cheek: false,
      outline: "dark", shading: "dithered", face: "dot", gloss: 0.6, budget: 0.85,
      deltas: { paletteDepth: -3, hueShift: -50, textureDensity: -20, clusterScale: 15 },
    },
  },
  {
    id: "modern-rpg",
    name: "Modern RPG",
    description: "Contemporary RPG sprites: selective outlines, clear materials and constructed outfits.",
    paletteName: "Storybook",
    harmony: "analogous",
    constraints: { maxColors: 72, saturation: 1.02, contrast: 1.12, detail: 0.84 },
    outline: "colored",
    shading: "ramp",
    detail: 0.84,
    dither: 0.25,
    background: { density: 66, detail: 78, complex: 74 },
    object: { detail: 76, complexity: 74, outlineDelay: 1 },
    character: {
      eyeStyle: "rpg", lineWeight: 1, cheek: true,
      outline: "selective", shading: "cel", face: "expressive", gloss: 1.15, budget: 1.08,
      deltas: { silhouetteDetail: 8, clothingDetail: 12, accessoryDetail: 12, textureDensity: 8, hueShift: 8, ambientOcclusion: 10 },
    },
  },
  {
    id: "cute-chibi",
    name: "Cute / chibi",
    description: "Big calm colour shapes, luminous eyes and soft contrast. Pair it with chibi proportions.",
    paletteName: "Storybook",
    harmony: "analogous",
    constraints: { maxColors: 48, saturation: 1.08, contrast: 0.98, detail: 0.6 },
    outline: "colored",
    shading: "ramp",
    detail: 0.6,
    dither: 0.2,
    background: { density: 52, detail: 56, complex: 46 },
    object: { detail: 54, complexity: 46, outlineDelay: 1 },
    character: {
      eyeStyle: "soft", lineWeight: 1, cheek: true,
      outline: "colored", shading: "cel", face: "luminous", gloss: 0.8, budget: 1,
      deltas: { clusterScale: 22, textureDensity: -25, faceDetail: 14, clothingDetail: -10, rampContrast: -10, silhouetteDetail: -15 },
    },
  },
  {
    id: "high-contrast-arcade",
    name: "High-contrast arcade",
    description: "Punchy value jumps, hard black contours and glossy highlights that read from a distance.",
    paletteName: "Storybook",
    harmony: "triadic",
    constraints: { maxColors: 32, saturation: 1.24, contrast: 1.3, detail: 0.62 },
    outline: "dark",
    shading: "ramp",
    detail: 0.62,
    dither: 0.2,
    background: { density: 58, detail: 60, complex: 58 },
    object: { detail: 62, complexity: 60, outlineDelay: 1 },
    character: {
      eyeStyle: "sharp", lineWeight: 1, cheek: false,
      outline: "dark", shading: "cel", face: "simple", gloss: 1.5, budget: 1,
      deltas: { rampContrast: 38, paletteDepth: -1, hueShift: 18, clusterScale: 18, textureDensity: -20, ambientOcclusion: -10, silhouetteDetail: 10 },
    },
  },
];

export const STYLE_BY_ID = Object.fromEntries(
  STYLE_PRESETS.map((style) => [style.id, style]),
);

export function styleById(id) {
  return STYLE_BY_ID[id] || STYLE_BY_ID["16-bit-rpg"];
}

export function styleDetail(style) {
  return style?.detail ?? 0.6;
}

export function outlineColorFor(style, paletteContext, baseHex) {
  if (!style || style.outline === "none") return -1;
  if (style.outline === "dark")
    return paletteContext.nearest(
      style.id === "gameboy" ? "#0f380f" : "#151222",
    );
  if (style.outline === "colored") {
    const dark = baseHex
      ? paletteContext.ramp(baseHex, 4)[0]
      : paletteContext.nearest("#2a2a38");
    return dark;
  }
  return paletteContext.nearest("#151222");
}

export function styleDefaults(style, kind) {
  if (!style) return {};
  if (kind === "background") return style.background || {};
  if (kind === "object") return style.object || {};
  if (kind === "character") return style.character || {};
  return {};
}