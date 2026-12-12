// Terrain silhouettes, vegetation, architecture and atmosphere primitives.
import { fbm2D, noise2D, ridge2D } from "./noise.js";
import { renderGradient } from "./gradients.js";

const mod = (n, size) => ((n % size) + size) % size;
const clamp01 = (n) => Math.max(0, Math.min(1, n));

export const SKY_STOPS = {
  dawn: [
    { position: 0, color: "#2b1d46", opacity: 1 },
    { position: 0.42, color: "#8f4f72", opacity: 1 },
    { position: 0.7, color: "#e39a7e", opacity: 1 },
    { position: 1, color: "#ffe1c2", opacity: 1 },
  ],
  day: [
    { position: 0, color: "#3476b8", opacity: 1 },
    { position: 0.55, color: "#79b2da", opacity: 1 },
    { position: 1, color: "#d8edf0", opacity: 1 },
  ],
  dusk: [
    { position: 0, color: "#241f4d", opacity: 1 },
    { position: 0.4, color: "#6d3f78", opacity: 1 },
    { position: 0.7, color: "#d46f68", opacity: 1 },
    { position: 1, color: "#f8c985", opacity: 1 },
  ],
  night: [
    { position: 0, color: "#090d24", opacity: 1 },
    { position: 0.5, color: "#18224a", opacity: 1 },
    { position: 1, color: "#3f4874", opacity: 1 },
  ],
  storm: [
    { position: 0, color: "#272b34", opacity: 1 },
    { position: 0.5, color: "#4b535e", opacity: 1 },
    { position: 1, color: "#89919a", opacity: 1 },
  ],
  magic: [
    { position: 0, color: "#1d1040", opacity: 1 },
    { position: 0.38, color: "#552a82", opacity: 1 },
    { position: 0.7, color: "#b45fc1", opacity: 1 },
    { position: 1, color: "#ffd0e8", opacity: 1 },
  ],
};

export const ATMOSPHERE = {
  dawn: { tint: "#e6a58c", amount: 0.18, sun: "#ffd8a8", stars: 0.25 },
  day: { tint: "#cfe8f0", amount: 0.06, sun: "#fff6cf", stars: 0 },
  dusk: { tint: "#d7867f", amount: 0.2, sun: "#ffb06b", stars: 0.15 },
  night: { tint: "#18224a", amount: 0.42, sun: "#dfe7ff", stars: 1 },
  storm: { tint: "#5c6570", amount: 0.34, sun: "#c5ccd2", stars: 0 },
  magic: { tint: "#8a5ea8", amount: 0.22, sun: "#ffd0e8", stars: 0.65 },
};

export function timeOfDayColor(time, key = "tint") {
  return (ATMOSPHERE[time] || ATMOSPHERE.day)[key];
}

export function drawSky(paint, options = {}) {
  const {
    time = "day",
    stops = null,
    dither = true,
    ditherAlgorithm = "ordered",
    gradientType = "linear",
    gradientAngle = 90,
    gradientCenterX = 0.5,
    gradientCenterY = 0.5,
    gradientSpread = "clamp",
    stars = true,
    starDensity = 40,
    rng,
    seed = 1,
  } = options;
  const width = paint.grid.width;
  const height = paint.grid.height;
  const skyStops = stops?.length ? stops : SKY_STOPS[time] || SKY_STOPS.day;
  if (
    (ditherAlgorithm && !["ordered", "none"].includes(ditherAlgorithm)) ||
    gradientType !== "linear"
  ) {
    renderGradient(paint.grid, paint.palette, {
      type: gradientType,
      stops: skyStops,
      angle: gradientAngle,
      centerX: gradientCenterX,
      centerY: gradientCenterY,
      spread: gradientSpread,
      dither: true,
      ditherAmount: 0.6,
      ditherAlgorithm:
        ditherAlgorithm && !["none"].includes(ditherAlgorithm)
          ? ditherAlgorithm
          : "ordered",
      seed,
    });
  } else {
    paint.verticalRamp(0, 0, width, height, skyStops, { dither });
  }
  const starChance = (ATMOSPHERE[time] || ATMOSPHERE.day).stars;
  if (stars && starChance > 0 && rng) {
    const count = Math.round((starDensity / 100) * width * 0.9 * starChance);
    for (let i = 0; i < count; i++) {
      const x = rng.int(0, width - 1);
      const y = rng.int(0, Math.floor(height * 0.62));
      const bright = rng.chance(0.18);
      paint.set(x, y, bright ? "#fffaf0" : rng.chance(0.35) ? "#f5c4cf" : "#d6dae0");
      if (bright && rng.chance(0.45)) {
        paint.set(x - 1, y, "#aebccc");
        paint.set(x + 1, y, "#aebccc");
        paint.set(x, y - 1, "#aebccc");
      }
    }
  }
  return paint;
}

export function drawSun(paint, options = {}) {
  const {
    time = "day",
    x = paint.grid.width * 0.75,
    y = paint.grid.height * 0.24,
    radius = Math.max(3, Math.min(paint.grid.width, paint.grid.height) * 0.07),
    rng,
  } = options;
  const color = timeOfDayColor(time, "sun");
  const rings = [
    { radius: radius * 1.9, amount: 0.12 },
    { radius: radius * 1.5, amount: 0.24 },
    { radius: radius * 1.2, amount: 0.42 },
  ];
  for (const ring of rings) {
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2 + (rng?.float(0, 0.4) || 0);
      if (i % 2 && i % 3) continue;
      paint.ellipse(
        x + Math.cos(angle) * ring.radius,
        y + Math.sin(angle) * ring.radius,
        1.4,
        1.4,
        color,
      );
    }
    void ring.amount;
  }
  paint.ellipse(x, y, radius, radius, color);
  paint.ellipse(x - radius * 0.25, y - radius * 0.25, radius * 0.45, radius * 0.45, "#fffaf0");
  return paint;
}

export function drawMoon(paint, options = {}) {
  const {
    x = paint.grid.width * 0.75,
    y = paint.grid.height * 0.2,
    radius = Math.max(3, Math.min(paint.grid.width, paint.grid.height) * 0.06),
  } = options;
  paint.ellipse(x, y, radius * 2.1, radius * 2.1, "#39406e");
  paint.ellipse(x, y, radius, radius, "#e8eee8");
  paint.ellipse(x + radius * 0.35, y - radius * 0.2, radius * 0.24, radius * 0.24, "#c2ccd8");
  paint.ellipse(x - radius * 0.3, y + radius * 0.25, radius * 0.18, radius * 0.18, "#c2ccd8");
  return paint;
}

export function drawClouds(paint, options = {}) {
  const {
    count = 5,
    yMin = 0.08,
    yMax = 0.42,
    scale = 1,
    colors = ["#fffaf0", "#fff0d7", "#d6dae0"],
    rng,
    seamless = false,
    seed = 1,
  } = options;
  const width = paint.grid.width;
  const height = paint.grid.height;
  if (!rng) return paint;
  for (let i = 0; i < count; i++) {
    const cx = rng.float(0, width);
    const cy = rng.float(height * yMin, height * yMax);
    const size = rng.float(5, 12) * scale * (width / 128);
    const lobes = rng.int(3, 6);
    for (let lobe = 0; lobe < lobes; lobe++) {
      const lx = cx + (lobe - lobes / 2) * size * 0.45 + rng.float(-1, 1);
      const ly = cy + rng.float(-1, 1) * size * 0.16;
      const radius = size * rng.float(0.3, 0.55);
      paint.ellipse(lx, ly, radius, radius * 0.62, colors[1]);
      paint.ellipse(lx, ly - radius * 0.18, radius * 0.78, radius * 0.45, colors[0]);
    }
    paint.ellipse(cx, cy + size * 0.15, size * 1.35, size * 0.3, colors[2]);
    if (seamless) {
      void seed;
      for (const offset of [-width, width]) {
        if (cx + offset < -size * 3 || cx + offset > width + size * 3) continue;
        for (let lobe = 0; lobe < lobes; lobe++) {
          const lx = cx + offset + (lobe - lobes / 2) * size * 0.45;
          paint.ellipse(lx, cy, size * 0.4, size * 0.24, colors[1]);
        }
      }
    }
  }
  return paint;
}

export function mountainProfile(width, options = {}) {
  const {
    baseline = 0.55,
    amplitude = 0.25,
    frequency = 2.5,
    octaves = 4,
    seed = 1,
    period = 0,
    style = "ridge",
    height = null,
    mode = "fbm",
    warpStrength = 0,
    warpScale = 1,
    offsetX = 0,
    offsetY = 0,
  } = options;
  const profile = new Array(width);
  for (let x = 0; x < width; x++) {
    const noiseOptions = {
      seed,
      frequency,
      octaves,
      periodX: period,
      mode,
      warpStrength,
      warpScale,
      offsetX,
      offsetY,
    };
    const value =
      style === "ridge"
        ? ridge2D("value", x, 0, noiseOptions)
        : fbm2D("value", x, 0, noiseOptions);
    profile[x] = Math.round(baseline * (height || 1) - value * amplitude * (height || 1));
  }
  return profile;
}

export function drawMountainBand(paint, profile, options = {}) {
  const {
    color = "#56627f",
    snow = true,
    snowColor = "#eef2ee",
    fog = 0,
    fogColor = "#cfe8f0",
    seed = 1,
    height = paint.grid.height,
    step = 1,
    texture = true,
  } = options;
  const ramp = paint.ramp(color, 5);
  for (let x = 0; x < paint.grid.width; x += step) {
    const top = Math.max(-2, Math.min(height, profile[x] ?? height));
    if (top >= height) continue;
    const slope = (profile[Math.min(profile.length - 1, x + 1)] ?? top) - (profile[Math.max(0, x - 1)] ?? top);
    const lit = slope <= 0;
    const base = ramp[lit ? 2 : 1];
    paint.grid.rect(x, top, step, height - top, base);
    // A crisp ridge highlight and a darker second row imply a light source.
    paint.grid.rect(x, top, step, 1, ramp[lit ? 4 : 2]);
    if (height - top > 3)
      paint.grid.rect(x, top + 1, step, 1, ramp[lit ? 3 : 1]);
    if (texture) {
      const hash = noise2D("white", x, top, { seed });
      if (hash > 0.55)
        paint.grid.rect(x, top + 2 + Math.floor(hash * 3), 1, 1, ramp[2]);
      if (hash < 0.3)
        paint.grid.rect(x, top + 3 + Math.floor(hash * 4), 1, 1, ramp[0]);
    }
    const snowLine = height * 0.42;
    if (snow && top < snowLine) {
      const depth = Math.max(1, Math.round(2 + (snowLine - top) * 0.03));
      paint.grid.rect(x, top, step, Math.min(depth, 3), paint.color(snowColor));
      if (hashFor(x, seed) > 0.45)
        paint.grid.rect(x, top + 2, step, Math.max(1, depth - 2), paint.color(snowColor));
    }
    if (fog > 0) {
      for (let y = top; y < height; y++) {
        if ((y + x) % 4 === 0)
          paint.grid.set(x, y, paint.color(mixHex(rampColor(ramp, lit ? 2 : 1, paint), fogColor, fog)));
      }
    }
  }
  return paint;
}

function hashFor(x, seed) {
  return noise2D("white", x, seed, { seed });
}

function rampColor(ramp, index, paint) {
  return paint.palette.color(ramp[index]);
}

function mixHex(a, b, amount) {
  const parse = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const left = parse(a);
  const right = parse(b);
  return (
    "#" +
    left
      .map((value, i) =>
        Math.round(value + (right[i] - value) * amount)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}

export function drawHillBand(paint, options = {}) {
  const {
    baseline = 0.68,
    amplitude = 0.1,
    frequency = 3,
    seed = 1,
    colors = ["#4d6b62", "#6f9276", "#a9c08e"],
    period = 0,
    height = paint.grid.height,
  } = options;
  const width = paint.grid.width;
  for (let x = 0; x < width; x++) {
    const value = fbm2D("value", x, 0, {
      seed,
      frequency,
      octaves: 3,
      periodX: period,
    });
    const top = Math.round(baseline * height - value * amplitude * height);
    const dark = paint.color(colors[0]);
    const mid = paint.color(colors[1]);
    const light = paint.color(colors[2]);
    paint.grid.rect(x, top, 1, height - top, mid);
    paint.grid.rect(x, top, 1, Math.max(1, Math.min(3, height - top)), light);
    if (height - top > 4) paint.grid.rect(x, top + 2, 1, 1, dark);
  }
  return paint;
}

export function drawGround(paint, options = {}) {
  const {
    baseline = 0.78,
    color = "#53785b",
    trim = "#89aa75",
    accent = "#b7cba2",
    flowers = true,
    rng,
    seed = 1,
    seamless = false,
  } = options;
  const width = paint.grid.width;
  const height = paint.grid.height;
  const top = Math.round(baseline * height);
  paint.grid.rect(0, top, width, height - top, paint.color(color));
  paint.grid.rect(0, top, width, Math.max(1, Math.round(height * 0.015)), paint.color(trim));
  const count = Math.round(width * 0.45);
  for (let i = 0; i < count; i++) {
    const x = (i * 37 + 11) % width;
    const y = top + 2 + ((i * 17) % Math.max(1, height - top - 2));
    const tuft = noise2D("white", x, y, { seed });
    if (tuft > 0.45) {
      paint.grid.set(x, y, paint.color(accent));
      if (tuft > 0.78) paint.grid.set(x, y - 1, paint.color(trim));
    }
    if (flowers && tuft > 0.92 && rng) {
      const flower = rng.pick(["#f5c4cf", "#e1b568", "#fffaf0", "#b7a0c9"]);
      paint.grid.set(x, y - 2, paint.color(flower));
      paint.grid.set(x + 1, y - 1, paint.color(trim));
    }
  }
  if (seamless) {
    paint.grid.rect(0, top, 1, height - top, paint.color(trim));
    paint.grid.rect(width - 1, top, 1, height - top, paint.color(trim));
  }
  return paint;
}

export function drawWater(paint, options = {}) {
  const {
    baseline = 0.58,
    color = "#46787d",
    light = "#6aa9b0",
    highlight = "#a5d5df",
    seed = 1,
    period = 0,
    height = paint.grid.height,
  } = options;
  const width = paint.grid.width;
  const top = Math.round(baseline * height);
  paint.grid.rect(0, top, width, height - top, paint.color(color));
  for (let y = top; y < height; y++) {
    const line = y - top;
    for (let x = 0; x < width; x++) {
      const wave =
        fbm2D("value", x * 0.35, y * 1.6, {
          seed,
          frequency: 1.6,
          octaves: 2,
          periodX: period ? period * 0.35 : 0,
        }) *
        0.5 +
        0.5;
      if (wave > 0.72) paint.grid.set(x, y, paint.color(highlight));
      else if (wave > 0.58 && (x + line) % 3 === 0)
        paint.grid.set(x, y, paint.color(light));
      else if (line % 6 === 0 && (x + y) % 5 === 0)
        paint.grid.set(x, y, paint.color(highlight));
    }
  }
  paint.grid.rect(0, top, width, 1, paint.color(light));
  return paint;
}

const TREE_COLORS = {
  oak: ["#354f45", "#53785b", "#89aa75", "#b7cba2"],
  pine: ["#243f3b", "#31584c", "#4f7d5e", "#7ea36b"],
  sakura: ["#714735", "#b17b93", "#df8da3", "#f5c4cf"],
  dead: ["#38323b", "#5f574f", "#71645c", "#8d7b68"],
  fantasy: ["#2b2450", "#5b4a8a", "#8b6cc1", "#cfa8e8"],
  autumn: ["#5a3228", "#a9553b", "#d88a4a", "#efc36b"],
};

export function drawTree(paint, x, groundY, height, options = {}) {
  const {
    style = "oak",
    colors = TREE_COLORS[style] || TREE_COLORS.oak,
    seed = 1,
    canopy = 1,
    trunk = true,
    rng,
  } = options;
  const palette = colors.map((color) => paint.color(color));
  const canopyHeight = height * 0.62 * canopy;
  const canopyWidth = height * 0.58 * canopy;
  const trunkWidth = Math.max(1, Math.round(height * 0.075));
  const trunkHeight = height * (style === "pine" ? 0.7 : 0.46);
  if (trunk) {
    paint.grid.rect(x - Math.floor(trunkWidth / 2), groundY - trunkHeight, trunkWidth, trunkHeight, palette[0]);
    paint.grid.rect(x - Math.floor(trunkWidth / 2), groundY - trunkHeight, 1, trunkHeight, palette[1]);
    if (height > 24) {
      paint.grid.line(x, groundY - trunkHeight * 0.65, x - trunkWidth * 2, groundY - trunkHeight * 0.9, palette[0]);
      paint.grid.line(x + trunkWidth, groundY - trunkHeight * 0.8, x + trunkWidth * 3, groundY - trunkHeight, palette[0]);
    }
  }
  const top = groundY - trunkHeight - canopyHeight * 0.72;
  if (style === "pine") {
    const tiers = Math.max(2, Math.round(height / 10));
    for (let i = 0; i < tiers; i++) {
      const tierWidth = canopyWidth * (0.35 + ((i + 1) / tiers) * 0.65);
      const tierY = top + (i / tiers) * canopyHeight * 0.9;
      paint.grid.triangle(
        x - tierWidth / 2,
        tierY + canopyHeight / tiers,
        x + tierWidth / 2,
        tierY + canopyHeight / tiers,
        x,
        tierY,
        palette[i % 2 ? 1 : 2],
      );
      paint.grid.triangle(
        x - tierWidth * 0.35,
        tierY + canopyHeight / tiers,
        x + tierWidth * 0.05,
        tierY + canopyHeight / tiers,
        x,
        tierY + 1,
        palette[3],
      );
    }
  } else if (style === "dead") {
    const branches = Math.max(2, Math.round(height / 12));
    for (let i = 0; i < branches; i++) {
      const by = groundY - trunkHeight * (0.35 + (i / branches) * 0.6);
      const direction = i % 2 ? 1 : -1;
      paint.grid.line(x, by, x + direction * trunkWidth * (2 + (i % 3)), by - trunkWidth * (1 + (i % 2)), palette[0]);
      paint.grid.line(x + direction * trunkWidth * 2, by - trunkWidth, x + direction * trunkWidth * 3, by - trunkWidth * 2, palette[1]);
    }
  } else if (style === "sakura") {
    const clusters = Math.max(4, Math.round(height / 5));
    for (let i = 0; i < clusters; i++) {
      const angle = (i / clusters) * Math.PI * 2;
      const radius = canopyWidth * 0.3;
      const cx = x + Math.cos(angle) * radius;
      const cy = top + canopyHeight * 0.4 + Math.sin(angle) * radius * 0.55;
      paint.grid.ellipse(cx, cy, canopyWidth * 0.28, canopyHeight * 0.24, palette[2]);
      paint.grid.ellipse(cx - 1, cy - 2, canopyWidth * 0.18, canopyHeight * 0.15, palette[3]);
    }
    for (let i = 0; i < 12; i++) {
      const px = x + (((i * 37) % Math.round(canopyWidth)) - canopyWidth / 2);
      const py = groundY - ((i * 17) % Math.round(height));
      paint.grid.set(px, py, palette[i % 2 ? 2 : 3]);
    }
  } else {
    const clusters = Math.max(4, Math.round(height / 6));
    for (let i = 0; i < clusters; i++) {
      const angle = (i / clusters) * Math.PI * 2 + seed * 0.01;
      const radius = canopyWidth * 0.27;
      const cx = x + Math.cos(angle) * radius;
      const cy = top + canopyHeight * 0.45 + Math.sin(angle) * radius * 0.45;
      const rx = canopyWidth * (0.24 + ((i * 7) % 5) * 0.018);
      const ry = canopyHeight * (0.2 + ((i * 5) % 4) * 0.02);
      paint.grid.ellipse(cx, cy, rx, ry, palette[1]);
      paint.grid.ellipse(cx - rx * 0.18, cy - ry * 0.25, rx * 0.72, ry * 0.65, palette[2]);
      paint.grid.ellipse(cx - rx * 0.3, cy - ry * 0.4, rx * 0.36, ry * 0.32, palette[3]);
    }
  }
  if (rng && height > 18)
    for (let i = 0; i < Math.round(height / 5); i++)
      paint.grid.set(
        x + Math.round(((i * 53) % Math.max(1, canopyWidth)) - canopyWidth / 2),
        top + Math.round(((i * 31) % Math.max(1, canopyHeight))),
        palette[i % 2 ? 2 : 3],
      );
  return paint;
}

export function drawForest(paint, options = {}) {
  const {
    baseline = 0.8,
    density = 55,
    minHeight = 10,
    maxHeight = 30,
    style = "oak",
    rng,
    colors = null,
    seed = 1,
    seamless = false,
  } = options;
  if (!rng) return paint;
  const width = paint.grid.width;
  const height = paint.grid.height;
  const count = Math.max(2, Math.round((density / 100) * (width / (minHeight * 0.7))));
  const trees = [];
  for (let i = 0; i < count; i++)
    trees.push({
      x: rng.float(-height * 0.2, width + height * 0.2),
      h: rng.float(minHeight, maxHeight),
      style,
    });
  trees.sort((a, b) => b.h - a.h);
  for (const tree of trees) {
    drawTree(
      paint,
      tree.x,
      Math.round(baseline * height),
      Math.round(tree.h),
      { style: tree.style, colors, seed, rng },
    );
    if (seamless) {
      for (const offset of [-width, width])
        if (tree.x + offset > -tree.h && tree.x + offset < width + tree.h)
          drawTree(
            paint,
            tree.x + offset,
            Math.round(baseline * height),
            Math.round(tree.h),
            { style: tree.style, colors, seed, rng },
          );
    }
  }
  return paint;
}

export function drawRock(paint, x, groundY, size, options = {}) {
  const {
    colors = ["#5d6578", "#8b96a8", "#c2c3c7"],
    seed = 1,
  } = options;
  const ramp = colors.map((color) => paint.color(color));
  paint.grid.ellipse(x, groundY - size * 0.35, size * 0.6, size * 0.42, ramp[0]);
  paint.grid.ellipse(x - size * 0.05, groundY - size * 0.45, size * 0.48, size * 0.32, ramp[1]);
  paint.grid.ellipse(x - size * 0.18, groundY - size * 0.55, size * 0.24, size * 0.15, ramp[2]);
  if (size > 6) {
    paint.grid.line(x + size * 0.1, groundY - size * 0.32, x + size * 0.25, groundY - size * 0.1, ramp[0]);
    if (noise2D("white", x, groundY, { seed }) > 0.5)
      paint.grid.set(x - size * 0.1, groundY - size * 0.5, ramp[2]);
  }
  return paint;
}

export function drawBush(paint, x, groundY, size, options = {}) {
  const { colors = ["#354f45", "#53785b", "#89aa75"], seed = 1 } = options;
  const ramp = colors.map((color) => paint.color(color));
  paint.grid.ellipse(x, groundY - size * 0.35, size * 0.7, size * 0.42, ramp[0]);
  paint.grid.ellipse(x - size * 0.2, groundY - size * 0.45, size * 0.45, size * 0.3, ramp[1]);
  paint.grid.ellipse(x - size * 0.3, groundY - size * 0.52, size * 0.22, size * 0.16, ramp[2]);
  if (size > 5)
    for (let i = 0; i < Math.round(size); i++) {
      const px = x + ((i * 13) % Math.max(2, size)) - size / 2;
      paint.grid.set(px, groundY - size * 0.3 - (i % 3), ramp[i % 2 ? 2 : 1]);
      void seed;
    }
  return paint;
}

export function drawBuilding(paint, x, groundY, width, height, options = {}) {
  const {
    wall = "#efd3a3",
    roof = "#b95162",
    trim = "#78503e",
    window = "#e1b568",
    style = "cottage",
    seed = 1,
  } = options;
  const wallIndex = paint.color(wall);
  const roofIndex = paint.color(roof);
  const trimIndex = paint.color(trim);
  const windowIndex = paint.color(window);
  const top = groundY - height;
  paint.grid.rect(x, top, width, height, trimIndex);
  paint.grid.rect(x + 1, top + 1, width - 2, height - 1, wallIndex);
  if (style === "tower") {
    paint.grid.rect(x + width * 0.15, top - height * 0.25, width * 0.7, height * 0.3, wallIndex);
    paint.grid.triangle(x - 1, top - height * 0.22, x + width + 1, top - height * 0.22, x + width / 2, top - height * 0.55, roofIndex);
  } else if (style === "castle") {
    for (let i = 0; i < Math.max(2, Math.round(width / 4)); i++)
      paint.grid.rect(x + i * (width / Math.max(2, Math.round(width / 4))), top - 2, 2, 3, trimIndex);
    paint.grid.rect(x + width * 0.3, top - height * 0.45, width * 0.4, height * 0.5, wallIndex);
    paint.grid.triangle(x + width * 0.25, top - height * 0.4, x + width * 0.75, top - height * 0.4, x + width * 0.5, top - height * 0.7, roofIndex);
  } else {
    paint.grid.triangle(x - 2, top, x + width + 2, top, x + width / 2, top - Math.max(4, height * 0.32), roofIndex);
    paint.grid.triangle(x, top, x + width, top, x + width / 2, top - Math.max(2, height * 0.22), paint.shade(roof, 0.7, 4));
    paint.grid.rect(x + width * 0.72, top - height * 0.38, 2, Math.max(2, height * 0.2), trimIndex);
    if (height > 8) {
      const w = Math.max(2, Math.floor(width * 0.2));
      const h = Math.max(2, Math.floor(height * 0.22));
      paint.grid.rect(x + width * 0.18, top + height * 0.24, w, h, trimIndex);
      paint.grid.rect(x + width * 0.18 + 1, top + height * 0.24 + 1, w - 2, h - 2, windowIndex);
      if (width > 12) {
        paint.grid.rect(x + width * 0.62, top + height * 0.24, w, h, trimIndex);
        paint.grid.rect(x + width * 0.62 + 1, top + height * 0.24 + 1, w - 2, h - 2, windowIndex);
      }
    }
  }
  const doorW = Math.max(2, Math.round(width * 0.18));
  paint.grid.rect(x + width / 2 - doorW / 2, groundY - Math.max(3, height * 0.3), doorW, Math.max(3, height * 0.3), trimIndex);
  if (height > 10) paint.grid.set(x + width / 2 + doorW / 2 - 1, groundY - height * 0.15, paint.color("#e1b568"));
  if (noise2D("white", x, top, { seed }) > 0.5)
    paint.grid.rect(x + width * 0.15, top + height * 0.55, 1, 1, paint.color("#e1b568"));
  return paint;
}

export function drawSkyline(paint, options = {}) {
  const {
    baseline = 0.55,
    density = 0.7,
    colors = ["#38445f", "#5d6578", "#8b96a8"],
    windowColor = "#e1b568",
    rng,
    height = paint.grid.height,
  } = options;
  if (!rng) return paint;
  const width = paint.grid.width;
  const ground = Math.round(baseline * height);
  const count = Math.max(3, Math.round(density * (width / 12)));
  for (let i = 0; i < count; i++) {
    const bw = rng.int(4, Math.max(5, Math.round(width / 10)));
    const bh = rng.int(Math.round(height * 0.1), Math.round(height * 0.42));
    const x = rng.int(0, width - 1);
    const color = paint.color(rng.pick(colors));
    paint.grid.rect(x, ground - bh, bw, bh, color);
    paint.grid.rect(x, ground - bh, bw, 1, paint.color(colors[1]));
    for (let wy = ground - bh + 3; wy < ground - 2; wy += 3)
      for (let wx = x + 1; wx < x + bw - 1; wx += 2)
        if (rng.chance(0.32)) paint.grid.set(wx, wy, paint.color(windowColor));
  }
  return paint;
}

export function drawFence(paint, x, y, width, options = {}) {
  const { color = "#fff0d7", shadow = "#d6dae0", spacing = 4 } = options;
  paint.grid.rect(x, y + 2, width, 1, paint.color(color));
  paint.grid.rect(x, y + 5, width, 1, paint.color(color));
  for (let px = x; px < x + width; px += spacing) {
    paint.grid.rect(px, y, 1, 8, paint.color(color));
    paint.grid.set(px + 0.5, y - 1, paint.color(shadow));
  }
  return paint;
}

export function drawLamp(paint, x, groundY, height, options = {}) {
  const { color = "#38323b", glow = "#e1b568" } = options;
  paint.grid.rect(x, groundY - height, 1, height, paint.color(color));
  paint.grid.rect(x - 2, groundY - height - 3, 5, 4, paint.color(color));
  paint.grid.rect(x - 1, groundY - height - 2, 3, 2, paint.color(glow));
  paint.grid.rect(x - 2, groundY - 1, 5, 1, paint.color(color));
  return paint;
}

export function drawBench(paint, x, y, width = 14, options = {}) {
  const { color = "#78503e", light = "#a57c5b" } = options;
  paint.grid.rect(x, y, width, 2, paint.color(light));
  paint.grid.rect(x, y + 3, width, 2, paint.color(color));
  paint.grid.rect(x + 1, y + 5, 1, 3, paint.color(color));
  paint.grid.rect(x + width - 2, y + 5, 1, 3, paint.color(color));
  return paint;
}

export function drawFlowers(paint, x, y, count, options = {}) {
  const { stem = "#53785b", colors = ["#f5c4cf", "#e1b568", "#fffaf0", "#b7a0c9"], rng } = options;
  for (let i = 0; i < count; i++) {
    const px = x + i * 3 + (rng ? rng.int(-1, 1) : 0);
    const py = y - (rng ? rng.int(0, 2) : i % 2);
    paint.grid.rect(px, py, 1, 3, paint.color(stem));
    paint.grid.set(px - 1, py - 1, paint.color(rng ? rng.pick(colors) : colors[i % colors.length]));
    paint.grid.set(px + 1, py - 1, paint.color(rng ? rng.pick(colors) : colors[(i + 1) % colors.length]));
    paint.grid.set(px, py - 2, paint.color("#fffaf0"));
  }
  return paint;
}

export function drawFloatingIsland(paint, x, y, width, height, options = {}) {
  const {
    grass = "#89aa75",
    rock = "#714735",
    rockDark = "#4b332a",
    waterfall = false,
    seed = 1,
  } = options;
  paint.grid.ellipse(x, y, width / 2, height * 0.24, paint.color(grass));
  paint.grid.rect(x - width / 2 + 2, y, width - 4, Math.max(1, height * 0.08), paint.color(grass));
  let current = width - 4;
  for (let row = 0; row < height; row++) {
    current *= 0.86;
    const px = x - current / 2;
    paint.grid.rect(px, y + 2 + row, current, 1, paint.color(row < 2 ? grass : row % 3 ? rock : rockDark));
  }
  if (waterfall) {
    const wx = x + width * 0.22;
    paint.grid.rect(wx, y + 2, Math.max(1, width * 0.07), height * 0.8, paint.color("#a5d5df"));
    paint.grid.rect(wx, y + 2, 1, height * 0.8, paint.color("#fffaf0"));
    for (let i = 0; i < height / 2; i++)
      paint.grid.set(wx - 1 + (i % 2), y + 4 + i * 2, paint.color("#6aa9b0"));
  }
  void seed;
  return paint;
}

export function drawCaveWalls(paint, options = {}) {
  const {
    ceiling = 0.18,
    floor = 0.78,
    colors = ["#141827", "#22283f", "#3d4560", "#5d6578"],
    seed = 1,
    period = 0,
  } = options;
  const width = paint.grid.width;
  const height = paint.grid.height;
  const ramp = colors.map((color) => paint.color(color));
  for (let x = 0; x < width; x++) {
    const topValue = fbm2D("value", x, 0, {
      seed,
      frequency: 3.2,
      octaves: 4,
      periodX: period,
    });
    const bottomValue = fbm2D("value", x, 40, {
      seed: seed + 17,
      frequency: 3.6,
      octaves: 4,
      periodX: period,
    });
    const top = Math.round(ceiling * height + (topValue - 0.5) * height * 0.18);
    const bottom = Math.round(floor * height + (bottomValue - 0.5) * height * 0.12);
    paint.grid.rect(x, 0, 1, Math.max(1, top), ramp[0]);
    paint.grid.rect(x, top, 1, 1, ramp[2]);
    paint.grid.rect(x, bottom, 1, height - bottom, ramp[1]);
    paint.grid.rect(x, bottom, 1, 1, ramp[3]);
    if (topValue > 0.7) {
      const stalactite = Math.round((topValue - 0.7) * height * 0.3);
      paint.grid.rect(x, top, 1, stalactite, ramp[1]);
      paint.grid.set(x, top + stalactite - 1, ramp[2]);
    }
    if (bottomValue > 0.68) {
      const stalagmite = Math.round((bottomValue - 0.68) * height * 0.26);
      paint.grid.rect(x, bottom - stalagmite, 1, stalagmite, ramp[1]);
      paint.grid.set(x, bottom - stalagmite, ramp[2]);
    }
  }
  return paint;
}

export function drawCrystals(paint, options = {}) {
  const {
    count = 5,
    baseline = 0.75,
    colors = ["#29adff", "#a5d5df", "#fffaf0"],
    rng,
    seed = 1,
  } = options;
  if (!rng) return paint;
  const width = paint.grid.width;
  const height = paint.grid.height;
  for (let i = 0; i < count; i++) {
    const x = rng.int(2, width - 3);
    const groundY = Math.round(baseline * height) + rng.int(-2, 2);
    const size = rng.int(3, Math.max(4, Math.round(height * 0.12)));
    paint.grid.triangle(x - 2, groundY, x + 2, groundY, x, groundY - size, paint.color(colors[0]));
    paint.grid.triangle(x - 1, groundY, x, groundY, x, groundY - size + 1, paint.color(colors[1]));
    paint.grid.set(x, groundY - size, paint.color(colors[2]));
    void seed;
  }
  return paint;
}

export function drawLava(paint, options = {}) {
  const {
    baseline = 0.8,
    colors = ["#7e2553", "#ff004d", "#ffa300", "#ffec27"],
    seed = 1,
  } = options;
  const width = paint.grid.width;
  const height = paint.grid.height;
  const top = Math.round(baseline * height);
  for (let y = top; y < height; y++)
    for (let x = 0; x < width; x++) {
      const value = fbm2D("value", x * 0.5, y, {
        seed,
        frequency: 3,
        octaves: 3,
      });
      const index = value > 0.66 ? 3 : value > 0.55 ? 2 : value > 0.45 ? 1 : 0;
      paint.grid.set(x, y, paint.color(colors[index]));
    }
  return paint;
}

export function drawRain(paint, options = {}) {
  const {
    count = 80,
    color = "#a5d5df",
    rng,
    angle = 8,
    seed = 1,
  } = options;
  if (!rng) return paint;
  const width = paint.grid.width;
  const height = paint.grid.height;
  for (let i = 0; i < count; i++) {
    const x = rng.int(-4, width);
    const y = rng.int(0, height - 1);
    paint.grid.line(x, y, x + angle / 4, y + 3, paint.color(color));
    void seed;
  }
  return paint;
}

export function drawSnow(paint, options = {}) {
  const {
    count = 70,
    colors = ["#fffaf0", "#d6dae0"],
    rng,
  } = options;
  if (!rng) return paint;
  const width = paint.grid.width;
  const height = paint.grid.height;
  for (let i = 0; i < count; i++) {
    const x = rng.int(0, width - 1);
    const y = rng.int(0, height - 1);
    paint.grid.set(x, y, paint.color(rng.pick(colors)));
    if (rng.chance(0.2)) paint.grid.set(x + 1, y, paint.color(colors[1]));
  }
  return paint;
}

export function drawPetals(paint, options = {}) {
  const {
    count = 50,
    colors = ["#f5c4cf", "#df8da3", "#fff0d7"],
    rng,
  } = options;
  if (!rng) return paint;
  const width = paint.grid.width;
  const height = paint.grid.height;
  for (let i = 0; i < count; i++) {
    const x = rng.int(0, width - 1);
    const y = rng.int(0, height - 1);
    paint.grid.set(x, y, paint.color(rng.pick(colors)));
    if (rng.chance(0.28)) paint.grid.set(x + 1, y - 1, paint.color(colors[0]));
  }
  return paint;
}

export function drawFireflies(paint, options = {}) {
  const {
    count = 22,
    color = "#ffec27",
    rng,
  } = options;
  if (!rng) return paint;
  const width = paint.grid.width;
  const height = paint.grid.height;
  for (let i = 0; i < count; i++) {
    const x = rng.int(0, width - 1);
    const y = rng.int(Math.round(height * 0.35), height - 2);
    paint.grid.set(x, y, paint.color(color));
    if (rng.chance(0.4)) paint.grid.set(x - 1, y, paint.color("#fff0d7"));
  }
  return paint;
}

export function drawBirds(paint, options = {}) {
  const { count = 5, color = "#38323b", rng } = options;
  if (!rng) return paint;
  const width = paint.grid.width;
  const height = paint.grid.height;
  for (let i = 0; i < count; i++) {
    const x = rng.int(4, width - 4);
    const y = rng.int(Math.round(height * 0.1), Math.round(height * 0.4));
    paint.grid.set(x - 1, y, paint.color(color));
    paint.grid.set(x, y + 1, paint.color(color));
    paint.grid.set(x + 1, y, paint.color(color));
  }
  return paint;
}

export function drawInterior(paint, options = {}) {
  const {
    wall = "#fff0d7",
    wallShade = "#efd3a3",
    floor = "#a57c5b",
    floorLine = "#78503e",
    trim = "#78503e",
    windowColor = "#a5d5df",
    time = "day",
    seed = 1,
  } = options;
  const width = paint.grid.width;
  const height = paint.grid.height;
  const floorLineY = Math.round(height * 0.68);
  paint.grid.rect(0, 0, width, floorLineY, paint.color(wall));
  paint.grid.rect(0, 0, width, Math.max(2, Math.round(height * 0.04)), paint.color(trim));
  paint.grid.rect(0, Math.round(floorLineY * 0.55), width, 1, paint.color(wallShade));
  paint.grid.rect(0, floorLineY, width, height - floorLineY, paint.color(floor));
  for (let y = floorLineY; y < height; y += Math.max(3, Math.round(height * 0.05))) {
    paint.grid.rect(0, y, width, 1, paint.color(floorLine));
    for (let x = y % 8 ? 4 : 0; x < width; x += 10)
      paint.grid.rect(x, Math.max(floorLineY, y - 2), 1, 2, paint.color(floorLine));
  }
  const wx = Math.round(width * 0.62);
  const wy = Math.round(height * 0.14);
  const ww = Math.round(width * 0.24);
  const wh = Math.round(height * 0.3);
  paint.grid.rect(wx - 1, wy - 1, ww + 2, wh + 2, paint.color(trim));
  paint.grid.rect(wx, wy, ww, wh, paint.color(windowColor));
  paint.grid.rect(wx + Math.floor(ww / 2), wy, 1, wh, paint.color(wall));
  paint.grid.rect(wx, wy + Math.floor(wh / 2), ww, 1, paint.color(wall));
  if (time === "night" || time === "dusk")
    for (let i = 0; i < 6; i++)
      paint.grid.set(wx + 2 + ((i * 7) % Math.max(1, ww - 4)), wy + 2 + ((i * 5) % Math.max(1, wh - 4)), paint.color("#e1b568"));
  // A doorway or arch adds depth to the back wall.
  paint.grid.rect(Math.round(width * 0.12), Math.round(height * 0.3), Math.round(width * 0.16), Math.round(height * 0.38), paint.color(trim));
  paint.grid.rect(Math.round(width * 0.14), Math.round(height * 0.33), Math.round(width * 0.12), Math.round(height * 0.34), paint.color("#38323b"));
  void seed;
  return paint;
}

export function drawFurniture(paint, options = {}) {
  const {
    style = "table",
    x = paint.grid.width / 2,
    y = paint.grid.height * 0.7,
    width = paint.grid.width * 0.2,
    color = "#78503e",
    light = "#a57c5b",
    rng,
  } = options;
  if (style === "table") {
    paint.grid.rect(x - width / 2, y, width, 2, paint.color(light));
    paint.grid.rect(x - width / 2, y + 2, width, 1, paint.color(color));
    paint.grid.rect(x - width / 2 + 1, y + 3, 1, Math.max(2, paint.grid.height * 0.12), paint.color(color));
    paint.grid.rect(x + width / 2 - 2, y + 3, 1, Math.max(2, paint.grid.height * 0.12), paint.color(color));
  } else if (style === "bookshelf") {
    const h = paint.grid.height * 0.4;
    paint.grid.rect(x - width / 2, y - h, width, h, paint.color(color));
    for (let row = 0; row < 3; row++) {
      const rowY = y - h + 3 + row * (h / 3);
      paint.grid.rect(x - width / 2 + 1, rowY + 2, width - 2, 1, paint.color(light));
      for (let i = 0; i < Math.max(1, Math.floor((width - 3) / 3)); i++) {
        const book = ["#b95162", "#53785b", "#e1b568", "#638fba", "#816594"][
          (row + i) % 5
        ];
        paint.grid.rect(
          x - width / 2 + 2 + i * 3,
          rowY - (rng ? rng.int(0, 1) : 0),
          2,
          3,
          paint.color(book),
        );
      }
    }
  } else if (style === "chair") {
    paint.grid.rect(x, y - 3, 2, 6, paint.color(color));
    paint.grid.rect(x, y - 3, 6, 1, paint.color(light));
    paint.grid.rect(x + 1, y + 2, 5, 1, paint.color(color));
    paint.grid.rect(x + 1, y + 3, 1, 3, paint.color(color));
    paint.grid.rect(x + 5, y + 3, 1, 3, paint.color(color));
  } else if (style === "bed") {
    paint.grid.rect(x, y - 2, width, 4, paint.color(color));
    paint.grid.rect(x + 1, y - 3, width - 2, 1, paint.color(light));
    paint.grid.rect(x + 1, y - 2, width * 0.2, 2, paint.color("#fffaf0"));
    paint.grid.rect(x, y + 2, 1, 2, paint.color(color));
    paint.grid.rect(x + width - 1, y + 2, 1, 2, paint.color(color));
  } else if (style === "lamp") {
    paint.grid.rect(x, y - 8, 1, 8, paint.color(color));
    paint.grid.rect(x - 2, y - 10, 5, 3, paint.color("#e1b568"));
    paint.grid.rect(x - 1, y - 9, 3, 1, paint.color("#fff0d7"));
  } else if (style === "painting") {
    paint.grid.rect(x - width / 2, y - width * 0.35, width, width * 0.55, paint.color(color));
    paint.grid.rect(x - width / 2 + 1, y - width * 0.35 + 1, width - 2, width * 0.55 - 2, paint.color("#6aa9b0"));
    paint.grid.ellipse(x, y - width * 0.1, width * 0.2, width * 0.14, paint.color("#89aa75"));
  }
  return paint;
}

export function drawVines(paint, options = {}) {
  const { count = 6, color = "#53785b", leave = "#89aa75", rng } = options;
  if (!rng) return paint;
  const width = paint.grid.width;
  for (let i = 0; i < count; i++) {
    const x = rng.int(0, width - 1);
    const length = rng.int(3, Math.max(4, Math.round(paint.grid.height * 0.22)));
    let cx = x;
    for (let y = 0; y < length; y++) {
      cx += rng.chance(0.3) ? (rng.chance(0.5) ? 1 : -1) : 0;
      paint.grid.set(cx, y, paint.color(color));
      if (rng.chance(0.4)) paint.grid.set(cx + (rng.chance(0.5) ? 1 : -1), y, paint.color(leave));
    }
  }
  return paint;
}

export const TERRAIN_COLORS = {
  landscape: {
    far: "#56627f",
    mid: "#4d6b62",
    near: "#355c4b",
    ground: "#53785b",
    trim: "#89aa75",
    snow: "#e8eee8",
  },
  forest: {
    far: "#31584c",
    mid: "#2c4a40",
    near: "#243f3b",
    ground: "#354f45",
    trim: "#53785b",
    snow: "#d8e6d0",
  },
  village: {
    far: "#6d7b74",
    mid: "#56705e",
    near: "#3f5a4c",
    ground: "#78503e",
    trim: "#a57c5b",
    snow: "#eef2ee",
  },
  city: {
    far: "#4a5878",
    mid: "#38445f",
    near: "#2d3449",
    ground: "#5f574f",
    trim: "#8b96a8",
    snow: "#e8eee8",
  },
  fantasy: {
    far: "#5b4a8a",
    mid: "#4a5f7a",
    near: "#354f45",
    ground: "#53785b",
    trim: "#b7a0c9",
    snow: "#f5c4cf",
  },
  dungeon: {
    far: "#22283f",
    mid: "#2f3450",
    near: "#3d4560",
    ground: "#22283f",
    trim: "#5d6578",
    snow: "#a5d5df",
  },
  interior: {
    far: "#d6dae0",
    mid: "#efd3a3",
    near: "#a57c5b",
    ground: "#a57c5b",
    trim: "#78503e",
    snow: "#fffaf0",
  },
};

export function wrapX(value, width) {
  return mod(value, width);
}

export function clamp01Value(value) {
  return clamp01(value);
}