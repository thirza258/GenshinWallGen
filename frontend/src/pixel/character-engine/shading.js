// Shared pixel-art rendering helpers for the anime character engine.
// All decisions are deterministic and depend only on parameters, the canvas
// layout and the palette, never on time or browser state.
import { computeDetailBudget, featureLevel } from "./detail.js";
import { RAMP, materialColor } from "./palette.js";

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

// Vectors point toward the light. Negative y is up.
const LIGHTS = {
  "top-left": [-0.8, -0.6],
  "top-right": [0.8, -0.6],
  "front-left": [-0.55, 0],
  "front-right": [0.55, 0],
  top: [0, -1],
  none: [0, 0],
};
export const DEFAULT_SHADOW_DIRECTION = 315;

export function lightVector(values = {}) {
  const legacy = Number(values.shadowDirection ?? DEFAULT_SHADOW_DIRECTION);
  // The legacy angle only takes over when someone moves it off its default.
  if (values.lightDirection !== "none" && legacy !== DEFAULT_SHADOW_DIRECTION) {
    const angle = (legacy * Math.PI) / 180;
    return [Math.sin(angle), -Math.cos(angle)];
  }
  return LIGHTS[values.lightDirection] || LIGHTS["top-left"];
}

// Every setting that decides how artwork is rendered. Memoised parts include
// them in their cache key.
export const RENDER_VALUE_KEYS = [
  "artStyle", "outline", "outlineStyle", "outlineThickness", "detailLevel", "lightDirection", "shadowDirection",
  "shadingStyle", "paletteDepth", "hueShift", "rampContrast", "ambientOcclusion", "clusterScale",
];

// Anime styles that bring their own shading unless the control is set.
const ART_SHADING = { retro: "flat", "soft-anime": "soft" };
const SHADING_STYLES = ["flat", "cel", "soft", "dithered"];

// Where each band starts, on a scale from fully turned away (-1) to fully lit
// (1). An unreachable limit switches a band off.
const BANDS = {
  flat: { deep: -9, shadow: -0.34, light: 9, highlight: 9 },
  soft: { deep: -9, shadow: -0.56, light: 0.42, highlight: 9 },
  cel: { deep: -0.8, shadow: -0.36, light: 0.54, highlight: 9 },
  dithered: { deep: -0.8, shadow: -0.36, light: 0.54, highlight: 9 },
};

export function characterRendering(values = {}, layout = {}) {
  const budget = layout.budget || computeDetailBudget(values, layout);
  const style = layout.renderStyle || {};
  const figure = budget.regions.figure;
  const level = (id) => featureLevel(budget, id);
  const [lx, ly] = lightVector(values);
  const artStyle = values.artStyle;
  const shading = SHADING_STYLES.includes(values.shadingStyle)
    ? values.shadingStyle
    : ART_SHADING[artStyle] || style.shading || "cel";
  const crisp = artStyle === "modern-anime" || artStyle === "high-detail";
  const bands = { ...BANDS[shading] };
  // A third shadow step and a second light step need room to form clusters.
  if (figure < 84) bands.deep = -9;
  if (crisp && figure >= 84 && shading !== "flat") bands.highlight = 0.84;
  const mode = outlineMode(values, { character: { outline: style.outline } });
  const occlusion = clamp(Number(values.ambientOcclusion ?? 55), 0, 100) / 100;
  const cluster = clamp(Number(values.clusterScale ?? 35), 0, 100) / 100;
  return {
    budget,
    level,
    tier: budget.tier,
    resolution: budget.resolution,
    figure,
    lx,
    ly,
    lightFromLeft: lx < 0 || (lx === 0 && ly <= 0),
    lightNone: lx === 0 && ly === 0,
    shading,
    bands,
    flat: shading === "flat",
    soft: shading === "soft",
    dither: shading === "dithered" ? clamp(style.dither ?? 0.6, 0.35, 1) : 0,
    crisp,
    // How strongly polished materials answer to light.
    gloss: clamp(style.gloss ?? 1, 0.3, 1.6),
    face: style.face || "expressive",
    texture: level("materialTexture"),
    weave: level("microTexture"),
    occlusion,
    // Rows of a contact shadow that is `px` deep at the default setting.
    contact: (px) => (occlusion < 0.12 ? 0 : Math.max(1, Math.round(px * (0.45 + occlusion)))),
    outlineMode: mode,
    outline: mode !== "none",
    outlineThickness: clamp(Math.round(Number(values.outlineThickness ?? 1)), 1, 2),
    // Largest crumb, in pixels, that is folded back into its own material.
    clusterLimit: Math.round(cluster * (1.6 + figure / 48)),
    // 0 simplifies the contour, 1 only cleans it, 2 and 3 allow more breaks.
    contour: level("contourLayers") ? 3 : level("contourBreaks") ? 2 : budget.shares.silhouette >= 0.2 ? 1 : 0,
    // One design pixel at 128 px. Details scale instead of vanishing at 256 px.
    unit: Math.max(1, Math.round((layout.targetH || budget.resolution) / 110)),
  };
}

// Cel-shaded tone for a surface normal: mostly base colour, a crisp shadow on
// the far side and a narrow light on the near side. Returns a ramp slot.
export function tone(rendering, nx, ny = 0, x = 0, y = 0, bias = 0) {
  if (rendering.lightNone) return RAMP.base;
  return bandOf(rendering, rendering.lx * nx + rendering.ly * ny * 0.75 + bias, x, y);
}

function bandOf(rendering, amount, x, y) {
  // Dithering only happens where two bands meet. A checkerboard keeps every
  // dot diagonally connected, so it reads as a texture instead of as noise.
  const level = rendering.dither ? amount + ((x + y) & 1 ? 0.17 : -0.17) * rendering.dither : amount;
  const { deep, shadow, light, highlight } = rendering.bands;
  if (level < deep) return RAMP.deep;
  if (level < shadow) return RAMP.shadow;
  if (level > highlight) return RAMP.highlight;
  if (level > light) return RAMP.light;
  return RAMP.base;
}

export function materialPalette(palette, color, material = "fabric") {
  const ramp = palette.tones(materialColor(color, material));
  return {
    kind: material,
    ramp,
    highlight: ramp[RAMP.highlight],
    mid: ramp[RAMP.base],
    shadow: ramp[RAMP.shadow],
    edge: ramp[RAMP.deep],
    shine: ["metal", "iron", "gold", "silk", "ice", "glass"].includes(material),
  };
}

// A small integer hash. Textures use it instead of a random stream, so they
// never shift another feature's draws and repeat exactly at the same pixel.
export function hash2(a, b, c = 0) {
  let h = Math.imul(a ^ 0x3779b97f, 0x05ebca6b) ^ Math.imul(b + 0x632be5ab, 0x42b2ae35) ^ Math.imul(c + 0x1b873593, 0x27d4eb2f);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return (h >>> 0) / 4294967296;
}

// Splits a surface into slanted triangular planes, each with its own tilt.
function facet(x, y, size) {
  const u = (x + y * 0.5) / size;
  const v = (y - x * 0.35) / (size * 1.3);
  const i = Math.floor(u);
  const j = Math.floor(v);
  const upper = u - i + (v - j) > 1 ? 1 : 0;
  return { tilt: hash2(i, j, upper) * 2 - 1, rim: u - i < 1 / size };
}

const darker = (slot, steps = 1) => Math.max(RAMP.deep, slot - steps);
const brighter = (slot, steps = 1) => Math.min(RAMP.specular, slot + steps);

// Every material answers to the same light in its own way: where its bands
// start, how hard they break and what its surface looks like up close. `amount`
// runs from -1 (turned away) to 1 (facing the light).
const MATERIALS = {
  // Hard value breaks, a thin mirror line and light reflected from below.
  metal(r, amount, x, y, base) {
    const width = 0.2 * r.gloss;
    if (amount > 0.4 && amount < 0.4 + width) return RAMP.specular;
    if (amount >= 0.4 + width) return RAMP.light;
    if (amount < -0.78) return RAMP.light;
    if (amount < -0.2) return amount < -0.5 ? RAMP.deep : RAMP.shadow;
    return base === RAMP.shadow ? RAMP.base : base;
  },
  // Darker and rougher: a dull sheen, broad hammered planes, no mirror line.
  iron(r, amount, x, y) {
    const plane = r.texture ? facet(x, y, Math.max(3, r.figure / 26)).tilt * 0.24 : 0;
    const level = amount + plane;
    if (level > 0.56 && level < 0.56 + 0.16 * r.gloss) return RAMP.highlight;
    if (level > 0.44) return RAMP.light;
    if (level < -0.62) return RAMP.deep;
    return level < -0.1 ? RAMP.shadow : RAMP.base;
  },
  // Warm all the way down: a wide glow, amber shadows and never a black dip.
  gold(r, amount) {
    if (amount > 0.3 && amount < 0.3 + 0.17 * r.gloss) return RAMP.specular;
    if (amount > 0.12) return amount > 0.72 ? RAMP.light : RAMP.highlight;
    if (amount < -0.8) return RAMP.light;
    return amount < -0.3 ? RAMP.shadow : RAMP.base;
  },
  // Narrow, liquid highlights next to deep valleys.
  silk(r, amount) {
    if (amount > 0.26 && amount < 0.26 + 0.15 * r.gloss) return RAMP.highlight;
    if (amount > 0.62) return RAMP.light;
    if (amount < -0.8) return RAMP.base;
    if (amount < -0.16) return amount < -0.5 && r.figure >= 60 ? RAMP.deep : RAMP.shadow;
    return RAMP.base;
  },
  // Firm and dark, with one compact highlight where the surface turns.
  leather(r, amount, x, y, base, ny) {
    const compact = amount > 0.5 && amount < 0.5 + 0.22 * r.gloss && Math.abs(ny) < 0.62;
    if (compact) return r.gloss > 1.2 ? RAMP.specular : RAMP.highlight;
    if (amount > 0.42) return RAMP.light;
    if (amount < -0.12) return amount < -0.58 ? RAMP.deep : RAMP.shadow;
    return RAMP.base;
  },
  // Matte and soft. Stitch rows only where they stay readable as rows.
  knit(r, amount, x, y) {
    const slot = amount < -0.44 ? RAMP.shadow : amount > 0.6 ? RAMP.light : RAMP.base;
    if (!r.texture) return slot;
    if (r.texture === 1) return y % 3 === 0 ? darker(slot) : slot;
    const row = y % 4;
    const stitch = x % 4;
    // Two mirrored slants make a V; neighbouring rows join into one zigzag.
    const seam = stitch === 0 || stitch === 3 ? 0 : 1;
    return row === seam ? darker(slot) : slot;
  },
  // Planes that catch the light one by one, with a few bright rims.
  ice(r, amount, x, y) {
    const size = Math.max(3, r.figure / (r.texture > 1 ? 24 : 18));
    const { tilt, rim } = facet(x, y, size);
    const level = amount * 0.72 + tilt * 0.62;
    if (rim && tilt > 0.34 && amount > -0.3) return tilt > 0.7 ? RAMP.specular : RAMP.highlight;
    if (level > 0.52) return RAMP.highlight;
    if (level > 0.16) return RAMP.light;
    if (level < -0.66) return RAMP.deep;
    return level < -0.24 ? RAMP.shadow : RAMP.base;
  },
  // Mostly clear: the edges carry the shape and one streak hints at a room.
  glass(r, amount, x, y, base, ny, nx) {
    const edge = Math.abs(nx);
    if (edge > 0.78) return nx * r.lx >= 0 && r.lx !== 0 ? RAMP.specular : RAMP.shadow;
    const streak = amount - ny * 0.35;
    if (streak > 0.3 && streak < 0.3 + 0.16 * r.gloss) return RAMP.specular;
    return amount < -0.46 ? RAMP.base : RAMP.light;
  },
  // Form first; the grain is a handful of long lines that follow the piece.
  wood(r, amount, x, y) {
    const slot = amount < -0.34 ? RAMP.shadow : amount > 0.6 ? RAMP.light : RAMP.base;
    if (!r.texture) return slot;
    const pitch = Math.max(4, Math.round(r.figure / 26));
    const wave = Math.round(Math.sin(y * 0.21 + Math.floor(x / pitch)) * 0.9);
    const column = Math.floor((x + wave + 640) / pitch);
    const run = Math.floor((y + column * 5) / Math.max(5, pitch * 2));
    if ((x + wave + 640) % pitch === 0 && hash2(column, run) > (r.texture > 1 ? 0.3 : 0.55)) return darker(slot);
    return slot;
  },
  // Broad, dull patches and no shine at all.
  stone(r, amount, x, y) {
    const plane = r.texture ? facet(x, y, Math.max(4, r.figure / 17)).tilt * 0.4 : 0;
    const level = amount + plane;
    if (level > 0.66) return RAMP.light;
    if (level < -0.74) return RAMP.deep;
    return level < -0.28 ? RAMP.shadow : RAMP.base;
  },
};

// Materials have different light responses, not just different tints.
export function materialTone(material, rendering, nx, ny, x, y, bias = 0) {
  const base = tone(rendering, nx, ny, x, y, bias);
  const shader = MATERIALS[material];
  if (!shader || rendering.lightNone || rendering.flat) return base;
  let amount = rendering.lx * nx + rendering.ly * ny * 0.75 + bias;
  if (rendering.dither) amount += ((x + y) & 1 ? 0.12 : -0.12) * rendering.dither;
  return shader(rendering, amount, x, y, base, ny, nx);
}

// Darkens or lightens what is already painted by whole ramp steps, so a cast
// shadow keeps the material it falls on.
export function shift(grid, palette, x, y, steps) {
  const index = grid.get(x, y);
  if (index >= 0) grid.set(x, y, palette.step(index, steps));
}

// Contact shadow under an edge: collars, belts, cuffs, bangs and armour. Only
// for surfaces that always move together; parts that rotate against each other
// must not leave a shadow behind.
export function occlude(grid, palette, x, y, width, height, steps = 1) {
  for (let py = Math.round(y); py < Math.round(y) + height; py++)
    for (let px = Math.round(x); px < Math.round(x) + width; px++) shift(grid, palette, px, py, -steps);
}

// Marks pixels as deliberate accents. Cluster refinement leaves them alone.
export function accent(grid, x, y, color) {
  if (color < 0 || !grid.inside(Math.floor(x), Math.floor(y))) return;
  grid.set(x, y, color);
  (grid.accents ||= new Set()).add(Math.floor(y) * grid.width + Math.floor(x));
}

const AROUND = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
const BESIDE = [[0, -1], [0, 1], [-1, 0], [1, 0]];

// Folds crumbs of up to `limit` pixels back into the shade next to them. Only
// neighbouring shades of one material merge: a lone catchlight, a freckle in
// another colour or anything marked as an accent is a decision, not noise.
export function refineClusters(grid, palette, limit, keep = null) {
  if (limit < 1 || !palette.adjacent) return grid;
  const { width, height, pixels, accents } = grid;
  const seen = new Uint8Array(pixels.length);
  for (let start = 0; start < pixels.length; start++) {
    const color = pixels[start];
    if (color < 0 || seen[start]) continue;
    const cells = [start];
    seen[start] = 1;
    let fixed = false;
    for (let i = 0; i < cells.length; i++) {
      const x = cells[i] % width;
      const y = (cells[i] - x) / width;
      if (accents?.has(cells[i]) || keep?.(x, y)) fixed = true;
      for (const [dx, dy] of AROUND) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        const next = ny * width + nx;
        if (seen[next] || pixels[next] !== color) continue;
        seen[next] = 1;
        cells.push(next);
      }
    }
    if (fixed || cells.length > limit) continue;
    const votes = new Map();
    for (const cell of cells) {
      const x = cell % width;
      const y = (cell - x) / width;
      for (const [dx, dy] of BESIDE) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        const other = pixels[ny * width + nx];
        if (other >= 0 && other !== color && palette.adjacent(color, other)) votes.set(other, (votes.get(other) || 0) + 1);
      }
    }
    let best = -1;
    for (const [other, count] of votes) if (best < 0 || count > votes.get(best)) best = other;
    if (best >= 0) for (const cell of cells) pixels[cell] = best;
  }
  return grid;
}

// Cleans a contour before it is outlined. Stray pixels go and pinholes close at
// every setting; level 0 also shaves single-pixel bumps and fills notches.
export function refineContour(grid, level, keep = null) {
  const { width, height, pixels, accents } = grid;
  const at = (source, x, y) => (x < 0 || y < 0 || x >= width || y >= height ? -1 : source[y * width + x]);
  // Neighbours a pixel needs to stay, and an empty cell needs to be filled.
  const [toStay, toFill] = level === 0 ? [3, 3] : [1, 4];
  for (let pass = 0; pass < (level > 0 ? 1 : 2); pass++) {
    const source = pixels.slice();
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const cell = y * width + x;
        if (source[cell] >= 0) {
          let around = 0;
          for (let i = 0; i < AROUND.length && around < toStay; i++) if (at(source, x + AROUND[i][0], y + AROUND[i][1]) >= 0) around++;
          if (around < toStay && !accents?.has(cell) && !keep?.(x, y)) pixels[cell] = -1;
          continue;
        }
        let beside = 0;
        let last = -1;
        for (let i = 0; i < BESIDE.length; i++) {
          const color = at(source, x + BESIDE[i][0], y + BESIDE[i][1]);
          if (color < 0) continue;
          beside++;
          last = color;
        }
        if (beside >= toFill && !accents?.has(cell) && !keep?.(x, y)) pixels[cell] = last;
      }
  }
  return grid;
}

export function outlineMode(values, style) {
  const mode = values.outlineStyle || "auto";
  if (values.outline === false || mode === "none") return "none";
  if (mode !== "auto") return mode;
  return style?.character?.outline || style?.outline || "colored";
}

// One outline pass per finished part. Coloured outlines take the darkest shade
// of whatever they border, so skin, cloth and hair each keep their own line.
// `skip` leaves joints open so adjoining parts merge into one silhouette. With
// `rendering` the artwork is cleaned first; `keep` marks cells to leave as they
// are, such as eyes.
export function finishOutline(grid, palette, values, style, { skip = null, keep = null, rendering = null } = {}) {
  if (rendering) {
    refineContour(grid, rendering.contour, keep);
    refineClusters(grid, palette, rendering.clusterLimit, keep);
  }
  const mode = outlineMode(values, style);
  if (mode === "none") return grid;
  const [lx, ly] = lightVector(values);
  const passes = clamp(Math.round(Number(values.outlineThickness ?? 1)), 1, 2);
  const ink = palette.fixed("ink");
  const { width, height } = grid;
  for (let pass = 0; pass < passes; pass++) {
    const source = grid.pixels.slice();
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const cell = y * width + x;
        if (source[cell] >= 0) continue;
        // Most empty cells have no neighbour to outline.
        const near = (y > 0 && source[cell - width] >= 0) || (y < height - 1 && source[cell + width] >= 0) || (x > 0 && source[cell - 1] >= 0) || (x < width - 1 && source[cell + 1] >= 0);
        if (!near || skip?.(x, y)) continue;
        for (const [dx, dy] of BESIDE) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          const neighbor = source[ny * width + nx];
          if (neighbor < 0) continue;
          let color = ink;
          if (mode === "colored") color = pass ? neighbor : palette.outlineOf(neighbor);
          // A selective line stays dark in shadow and softens toward the light.
          else if (mode === "selective")
            color = pass ? neighbor : palette.outlineOf(neighbor, -dx * lx - dy * ly > 0.2);
          grid.pixels[cell] = color;
          break;
        }
      }
  }
  return grid;
}

export function clamp01(value) {
  return clamp(value, 0, 1);
}

export { brighter, darker };
