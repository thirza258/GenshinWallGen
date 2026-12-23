import { nearestColor, STORY_COLORS } from "./art.js";
import { BACKGROUNDS, HUMAN_CHARACTERS, PROPS } from "./catalog.js";
import { createHumanRig } from "./characters.js";
import { backgroundLayers } from "./backgrounds.js";
import { propPixels } from "./props.js";
export { nearestColor } from "./art.js";

export const VERSION = 1;
export const MAX_PIXELS = 8_388_608;
export const TOOLS = [
  ["select", "⬚", "Select", "M"],
  ["pencil", "✎", "Pencil", "B"],
  ["eraser", "▱", "Eraser", "E"],
  ["fill", "◩", "Fill", "F"],
  ["picker", "⌖", "Pick color", "I"],
  ["line", "╱", "Line", "L"],
  ["rectangle", "□", "Rectangle", "R"],
  ["ellipse", "○", "Ellipse", "U"],
  ["gradient", "◧", "Gradient", "N"],
  ["shade", "◐", "Shade", "O"],
  ["dither", "░", "Dither", "D"],
  ["pattern", "▦", "Pattern", "T"],
];
export const PALETTES = {
  Storybook: Object.values(STORY_COLORS),
  "PICO-8": [
    "#000000",
    "#1d2b53",
    "#7e2553",
    "#008751",
    "#ab5236",
    "#5f574f",
    "#c2c3c7",
    "#fff1e8",
    "#ff004d",
    "#ffa300",
    "#ffec27",
    "#00e436",
    "#29adff",
    "#83769c",
    "#ff77a8",
    "#ffccaa",
  ],
  GameBoy: ["#0f380f", "#306230", "#8bac0f", "#9bbc0f"],
  "NES 54": [
    "#666666",
    "#002a88",
    "#1412a7",
    "#3b00a4",
    "#5c007e",
    "#6e0040",
    "#6c0600",
    "#561d00",
    "#333500",
    "#0b4800",
    "#005200",
    "#004f08",
    "#00404d",
    "#000000",
    "#adadad",
    "#155fd9",
    "#4240ff",
    "#7527fe",
    "#a01acc",
    "#b71e7b",
    "#b53120",
    "#994e00",
    "#6b6d00",
    "#388700",
    "#0c9300",
    "#008f32",
    "#007c8d",
    "#fffeff",
    "#64b0ff",
    "#9290ff",
    "#c676ff",
    "#f36aff",
    "#fe6ecc",
    "#fe8170",
    "#ea9e22",
    "#bcbe00",
    "#88d800",
    "#5ce430",
    "#45e082",
    "#48cdde",
    "#c0dfff",
    "#d3d2ff",
    "#e8c8ff",
    "#fbc2ff",
    "#fec4ea",
    "#feccc5",
    "#f7d8a5",
    "#e4e594",
    "#cfef96",
    "#bdf4ab",
    "#b3f3cc",
    "#b5ebf2",
    "#b8b8b8",
    "#555555",
  ],
};
export const THEMES = {
  Grassland: ["#008751", "#00e436", "#ab5236", "#ffccaa"],
  "Dungeon / Cave": ["#1d2b53", "#83769c", "#5f574f", "#c2c3c7"],
  Cyberpunk: ["#1d2b53", "#ff77a8", "#7e2553", "#29adff"],
  "Sci-Fi": ["#5f574f", "#29adff", "#1d2b53", "#c2c3c7"],
  "Castle stone": ["#38445f", "#d6dae0", "#aebccc", "#816594"],
  "Enchanted forest": ["#354f45", "#89aa75", "#53785b", "#e1b568"],
  "Cozy village": ["#78503e", "#efd3a3", "#a57c5b", "#fff0d7"],
  "Café interior": ["#a57c5b", "#fff0d7", "#78503e", "#df8da3"],
  "School floor": ["#aebccc", "#fff0d7", "#638fba", "#d6dae0"],
  "Sakura garden": ["#53785b", "#f5c4cf", "#89aa75", "#df8da3"],
  "Festival paving": ["#644565", "#e1b568", "#b17b93", "#df8da3"],
  "Coastal path": ["#a57c5b", "#efd3a3", "#78503e", "#6aa9b0"],
};
export const uid = () => {
  if (globalThis.crypto.randomUUID) return globalThis.crypto.randomUUID();
  // Local-network HTTP on phones lacks randomUUID, but supports getRandomValues.
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};
export const blankPixels = (w, h) => Array(w * h).fill(-1);
export const clone = (value) => structuredClone(value);
export const makeCel = (w, h) => ({ pixels: blankPixels(w, h), tiles: {} });
export const makeLayer = (name, ratio = 1) => ({
  id: uid(),
  name,
  visible: true,
  locked: false,
  opacity: 1,
  blend: "source-over",
  clip: false,
  ratio,
});
export const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
export const mod = (n, size) => ((n % size) + size) % size;

export function createProject({
  name = "Untitled sprite",
  mode = "sprite",
  width = 32,
  height = 32,
  palette = "PICO-8",
  archetype = "Knight",
  sample = false,
  scene = "",
} = {}) {
  const colors = [...PALETTES[palette]];
  const layers =
    mode === "background"
      ? [
          makeLayer("Far background", 0.1),
          makeLayer("Midground", 0.3),
          makeLayer("Foreground", 1),
        ]
      : [makeLayer("Artwork")];
  const project = {
    id: uid(),
    version: VERSION,
    name,
    mode,
    width,
    height,
    palette: colors,
    paletteName: palette,
    paletteLocked: true,
    layers,
    frames: [
      {
        id: uid(),
        duration: 125,
        tag: "idle",
        cels: Object.fromEntries(
          layers.map((l) => [l.id, makeCel(width, height)]),
        ),
        pose: {},
      },
    ],
    rig: [],
    fps: 8,
    interpolation: "stepped",
    pixelSnap: true,
    tileSize: 8,
    tileRule: "47",
    theme: "Grassland",
    wrapX: false,
    wrapY: false,
  };
  if (mode === "puppet")
    project.rig = createRig(archetype, width, height, colors);
  if (mode === "background" && sample) {
    const background = BACKGROUNDS.find((entry) => entry.id === scene);
    if (background) {
      const artwork = backgroundLayers(background, width, height, colors);
      artwork.forEach((plane, i) => {
        layers[i].name = plane.name;
        layers[i].ratio = plane.ratio;
        project.frames[0].cels[layers[i].id].pixels = plane.pixels;
      });
      project.theme = background.theme;
    } else seedBackground(project);
  }
  if (mode === "sprite" && sample) {
    project.frames[0].cels[layers[0].id].pixels = spritePixels(
      width,
      height,
      colors,
      "Sprout",
    );
    for (let i = 1; i < 3; i++) {
      const frame = clone(project.frames[0]);
      frame.id = uid();
      frame.cels[layers[0].id].pixels = spritePixels(
        width,
        height,
        colors,
        "Sprout",
        i,
      );
      project.frames.push(frame);
    }
  }
  return project;
}

export function spritePixels(
  width,
  height,
  palette,
  type = "Sprout",
  phase = 0,
) {
  const prop = PROPS.find((entry) => entry.name === type || entry.id === type);
  if (prop && !["sprout", "crystal", "heart"].includes(prop.id))
    return propPixels(prop.id, width, height, palette, phase);
  if (prop) type = prop.name;
  const pixels = blankPixels(width, height);
  const patterns = {
    Sprout: [
      ".....gg.........",
      ".....glg..gg....",
      "......glgglg....",
      ".......gglg.....",
      "....dddddddd....",
      "...dllllllll d..".replace(" ", ""),
      "..dlllllllllld..",
      "..dllwllllwlld..",
      "..dllkllllklld..",
      "..dlllllllllld..",
      "...dlllkkllld...",
      "....dddddddd....",
    ],
    Crystal: [
      ".......s........",
      "......scs.......",
      ".....sccws......",
      "....sccwwcs.....",
      "...scccwwccs....",
      "...scccwcccs....",
      "....scccccs.....",
      ".....scccs......",
      "......scs.......",
      ".......s........",
    ],
    Heart: [
      "...rr...rr......",
      "..rpp rrppr.....".replace(" ", ""),
      "..rpppppppr.....",
      "..rpppppppr.....",
      "...rpppppr......",
      "....rpppr.......",
      ".....rpr........",
      "......r.........",
    ],
  };
  const mapping = {
    g: "#008751",
    l: "#00e436",
    d: "#1d2b53",
    w: "#fff1e8",
    k: "#000000",
    s: "#83769c",
    c: "#29adff",
    r: "#7e2553",
    p: "#ff77a8",
  };
  const pattern = patterns[type] || patterns.Sprout;
  const scale = Math.max(1, Math.floor(Math.min(width, height) / 24));
  const ox = Math.floor((width - 16 * scale) / 2),
    oy =
      Math.floor((height - pattern.length * scale) / 2) - (phase === 1 ? 1 : 0);
  pattern.forEach((row, y) =>
    [...row].forEach((c, x) => {
      if (!mapping[c]) return;
      const color = nearestColor(
        phase === 2 && c === "w" ? mapping.l : mapping[c],
        palette,
      );
      for (let dy = 0; dy < scale; dy++)
        for (let dx = 0; dx < scale; dx++) {
          const px = ox + x * scale + dx,
            py = oy + y * scale + dy;
          if (px >= 0 && py >= 0 && px < width && py < height)
            pixels[py * width + px] = color;
        }
    }),
  );
  return pixels;
}

export function createRig(archetype, width, height, palette) {
  const human = HUMAN_CHARACTERS.find(
    (entry) => entry.name === archetype || entry.id === archetype,
  );
  if (human) return createHumanRig(human, width, height, palette);
  const s = Math.max(1, Math.floor(Math.min(width, height) / 36));
  const skin = archetype === "Goblin" ? "#00e436" : "#ffccaa";
  const outfit =
    archetype === "Knight"
      ? "#c2c3c7"
      : archetype === "Humanoid female"
        ? "#ff77a8"
        : "#29adff";
  const parts = [];
  const part = (
    id,
    name,
    parent,
    x,
    y,
    w,
    h,
    px,
    py,
    color,
    style = "plain",
  ) => {
    const p = {
      id,
      name,
      parent,
      x: x * s,
      y: y * s,
      width: w * s,
      height: h * s,
      pivotX: px * s,
      pivotY: py * s,
      pixels: blankPixels(w * s, h * s),
      style,
    };
    const outline = nearestColor("#1d2b53", palette),
      fill = nearestColor(color, palette),
      light = nearestColor("#fff1e8", palette);
    for (let iy = 0; iy < p.height; iy++)
      for (let ix = 0; ix < p.width; ix++) {
        const edge =
          ix < s || ix >= p.width - s || iy < s || iy >= p.height - s;
        p.pixels[iy * p.width + ix] = edge ? outline : fill;
        if (
          style === "head" &&
          iy === Math.floor(p.height * 0.55) &&
          (ix === 3 * s || ix === p.width - 4 * s)
        )
          p.pixels[iy * p.width + ix] = outline;
        if (style === "armor" && ix === s && iy > s && iy < p.height - s)
          p.pixels[iy * p.width + ix] = light;
      }
    parts.push(p);
    return p;
  };
  const torso = part(
    "torso",
    "Torso",
    null,
    0,
    0,
    archetype === "Quadruped" ? 15 : 8,
    9,
    4,
    2,
    outfit,
    "armor",
  );
  torso.x = Math.floor(width / 2);
  torso.y = Math.floor(height * 0.42);
  part(
    "head",
    "Head",
    "torso",
    4,
    0,
    archetype === "Goblin" ? 14 : 12,
    11,
    6,
    9,
    skin,
    "head",
  );
  for (const [side, x] of [
    ["left", 0],
    ["right", 8],
  ]) {
    part(`${side}-arm`, `${side} upper arm`, "torso", x, 2, 4, 6, 2, 1, outfit);
    part(
      `${side}-forearm`,
      `${side} forearm`,
      `${side}-arm`,
      2,
      5,
      3,
      5,
      1,
      1,
      skin,
    );
    part(
      `${side}-hand`,
      `${side} hand`,
      `${side}-forearm`,
      1,
      4,
      3,
      3,
      1,
      1,
      skin,
    );
    part(
      `${side}-leg`,
      `${side} leg`,
      "torso",
      side === "left" ? 2 : 6,
      8,
      4,
      6,
      2,
      1,
      outfit,
    );
    part(
      `${side}-foot`,
      `${side} foot`,
      `${side}-leg`,
      2,
      5,
      5,
      3,
      2,
      1,
      "#ab5236",
    );
  }
  if (archetype === "Quadruped") {
    parts[1].x = 1 * s;
    parts[1].y = 3 * s;
    for (const p of parts.filter(
      (p) => p.parent === "torso" && p.id !== "head",
    )) {
      p.x = (p.id.startsWith("left") ? 3 : 13) * s;
      p.y = 7 * s;
    }
  }
  // Keep the complete base usable on the 16 px preset and custom tiny canvases.
  const shrink = Math.min(1, Math.min(width, height) / 32);
  if (shrink < 1)
    for (const p of parts) {
      const oldWidth = p.width,
        oldHeight = p.height,
        oldPixels = p.pixels;
      p.width = Math.max(1, Math.round(oldWidth * shrink));
      p.height = Math.max(1, Math.round(oldHeight * shrink));
      p.pixels = Array.from(
        { length: p.width * p.height },
        (_, i) =>
          oldPixels[
            Math.min(
              oldHeight - 1,
              Math.floor(Math.floor(i / p.width) / shrink),
            ) *
              oldWidth +
              Math.min(oldWidth - 1, Math.floor((i % p.width) / shrink))
          ],
      );
      p.pivotX = Math.min(p.width, Math.round(p.pivotX * shrink));
      p.pivotY = Math.min(p.height, Math.round(p.pivotY * shrink));
      if (p.parent) {
        p.x = Math.round(p.x * shrink);
        p.y = Math.round(p.y * shrink);
      }
    }
  return parts;
}

export function seedBackground(project) {
  const { width: w, height: h, palette, layers, frames } = project;
  const sky = frames[0].cels[layers[0].id].pixels;
  const mountains = frames[0].cels[layers[1].id].pixels;
  const top = nearestColor("#1d2b53", palette),
    light = nearestColor("#29adff", palette),
    green = nearestColor("#008751", palette);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      sky[y * w + x] = y < h / 2 ? top : light;
      if (y > h * 0.55 + Math.sin((x / w) * Math.PI * 4) * h * 0.15)
        mountains[y * w + x] = green;
    }
  const tiles = frames[0].cels[layers[2].id].tiles;
  for (
    let y = Math.floor((h / project.tileSize) * 0.75);
    y < Math.ceil(h / project.tileSize);
    y++
  )
    for (let x = 0; x < Math.ceil(w / project.tileSize); x++)
      tiles[`${x},${y}`] = 1;
}

export function linePoints(a, b) {
  let [x, y] = a;
  const [bx, by] = b,
    dx = Math.abs(bx - x),
    dy = -Math.abs(by - y),
    sx = x < bx ? 1 : -1,
    sy = y < by ? 1 : -1;
  let error = dx + dy;
  const points = [];
  while (true) {
    points.push([x, y]);
    if (x === bx && y === by) break;
    const e = 2 * error;
    if (e >= dy) {
      error += dy;
      x += sx;
    }
    if (e <= dx) {
      error += dx;
      y += sy;
    }
  }
  return points;
}

export function paint(pixels, width, height, points, options) {
  const {
    color,
    secondary = -1,
    size = 1,
    mirrorX = false,
    mirrorY = false,
    wrapX = false,
    wrapY = false,
    dither = false,
    pattern = "",
    shape = "square",
    selection = null,
  } = options;
  const put = (x, y) => {
    if (wrapX) x = mod(x, width);
    if (wrapY) y = mod(y, height);
    if (x < 0 || x >= width || y < 0 || y >= height) return;
    if (!inSelection(selection, x, y)) return;
    let value = color;
    if (dither && (x + y) % 2) value = secondary;
    if (pattern === "Brick")
      value =
        y % 4 === 0 || mod(x + (Math.floor(y / 4) % 2) * 4, 8) === 0
          ? secondary
          : color;
    if (pattern === "Stone")
      value = mod(x * 7 + y * 11 + x * y, 13) < 3 ? secondary : color;
    if (pattern === "Leaves") value = mod(x + y * 3, 7) < 2 ? secondary : color;
    pixels[y * width + x] = value;
  };
  for (const [px, py] of points)
    for (let dy = 0; dy < size; dy++)
      for (let dx = 0; dx < size; dx++) {
        if (shape === "round" && !inRoundBrush(dx, dy, size)) continue;
        const x = px + dx - Math.floor((size - 1) / 2),
          y = py + dy - Math.floor((size - 1) / 2);
        put(x, y);
        if (mirrorX) put(width - 1 - x, y);
        if (mirrorY) put(x, height - 1 - y);
        if (mirrorX && mirrorY) put(width - 1 - x, height - 1 - y);
      }
}

export function floodFill(pixels, w, h, x, y, options) {
  if (x < 0 || y < 0 || x >= w || y >= h) return;
  const { contiguous = true, selection = null } = options;
  if (!inSelection(selection, x, y)) return;
  if (!contiguous) {
    const matches = [];
    pixels.forEach((value, i) => {
      if (value === pixels[y * w + x]) matches.push([i % w, Math.floor(i / w)]);
    });
    // Matches on both sides are already listed. Mirroring them would also
    // repaint opposite pixels that have a different color.
    paint(pixels, w, h, matches, {
      ...options,
      size: 1,
      mirrorX: false,
      mirrorY: false,
    });
    return;
  }
  const target = pixels[y * w + x],
    seen = new Uint8Array(w * h),
    stack = [[x, y]],
    points = [];
  while (stack.length) {
    let [px, py] = stack.pop();
    if (options.wrapX) px = mod(px, w);
    if (options.wrapY) py = mod(py, h);
    if (px < 0 || py < 0 || px >= w || py >= h) continue;
    const i = py * w + px;
    if (seen[i] || pixels[i] !== target || !inSelection(selection, px, py))
      continue;
    seen[i] = 1;
    points.push([px, py]);
    stack.push([px + 1, py], [px - 1, py], [px, py + 1], [px, py - 1]);
  }
  paint(pixels, w, h, points, { ...options, size: 1 });
}

// A selection is a { x, y, width, height } rectangle in grid pixels. It may hang
// over the grid edges after a move, and null means that nothing is selected.
export const inSelection = (selection, x, y) =>
  !selection ||
  (x >= selection.x &&
    y >= selection.y &&
    x < selection.x + selection.width &&
    y < selection.y + selection.height);

export const sameSelection = (a, b) =>
  a === b ||
  (!!a &&
    !!b &&
    ["x", "y", "width", "height"].every((key) => a[key] === b[key]));

export const samePixels = (a, b) =>
  a.length === b.length && a.every((value, i) => value === b[i]);

// A 3 px circle test would keep its corners and look square, so the radius is
// slightly under half the diameter. Sizes 1 and 2 are too small to round.
function inRoundBrush(dx, dy, size) {
  const center = (size - 1) / 2;
  return (
    size < 3 ||
    (dx - center) ** 2 + (dy - center) ** 2 < (size ** 2 - 1) / 4
  );
}

// Snap a drag to the nearest multiple of 45 degrees.
export function constrainLine([x1, y1], [x2, y2]) {
  const dx = x2 - x1,
    dy = y2 - y1,
    octant = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)),
    length = Math.max(Math.abs(dx), Math.abs(dy));
  if (octant % 4 === 0) return [x2, y1];
  if (octant % 2 === 0) return [x1, y2];
  return [x1 + Math.sign(dx) * length, y1 + Math.sign(dy) * length];
}

// Extend the shorter side of a drag so that its bounding box is square.
export function constrainBox([x1, y1], [x2, y2]) {
  const length = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1));
  return [
    x1 + (x2 < x1 ? -length : length),
    y1 + (y2 < y1 ? -length : length),
  ];
}

export function selectionBetween(start, end, width, height, square = false) {
  const x1 = clamp(start[0], 0, width - 1),
    y1 = clamp(start[1], 0, height - 1);
  let x2 = clamp(end[0], 0, width - 1),
    y2 = clamp(end[1], 0, height - 1);
  if (square) {
    const left = end[0] < x1,
      up = end[1] < y1;
    // Stop at the first grid edge, otherwise clamping would undo the square.
    const length = Math.min(
      Math.max(Math.abs(end[0] - x1), Math.abs(end[1] - y1)),
      left ? x1 : width - 1 - x1,
      up ? y1 : height - 1 - y1,
    );
    x2 = x1 + (left ? -length : length);
    y2 = y1 + (up ? -length : length);
  }
  return {
    x: Math.min(x1, x2),
    y: Math.min(y1, y2),
    width: Math.abs(x2 - x1) + 1,
    height: Math.abs(y2 - y1) + 1,
  };
}

// Keep at least one row and column on the grid so the selection stays reachable.
export const moveSelection = (selection, dx, dy, width, height) => ({
  ...selection,
  x: clamp(selection.x + dx, 1 - selection.width, width - 1),
  y: clamp(selection.y + dy, 1 - selection.height, height - 1),
});

// Truncating instead of flooring makes a left turn cancel a right turn exactly.
export const rotateSelection = ({ x, y, width, height }) => ({
  x: x + Math.trunc((width - height) / 2),
  y: y + Math.trunc((height - width) / 2),
  width: height,
  height: width,
});

// Split a grid into the selected content and the artwork left behind it.
export function liftSelection(pixels, width, height, selection) {
  const content = blankPixels(selection.width, selection.height);
  const base = pixels.map((value, i) => {
    const x = i % width,
      y = Math.floor(i / width);
    if (!inSelection(selection, x, y)) return value;
    content[(y - selection.y) * selection.width + x - selection.x] = value;
    return -1;
  });
  return { base, content };
}

// Transparent content keeps the artwork below it, and content that hangs over
// the edges is left out of the result.
export function stampPixels(pixels, width, height, content, selection) {
  return pixels.map((value, i) => {
    const x = i % width,
      y = Math.floor(i / width);
    if (!inSelection(selection, x, y)) return value;
    const stamped =
      content[(y - selection.y) * selection.width + x - selection.x];
    return stamped < 0 ? value : stamped;
  });
}

export const isCropped = (content, selection, width, height) =>
  content.some((value, i) => {
    const x = selection.x + (i % selection.width),
      y = selection.y + Math.floor(i / selection.width);
    return value >= 0 && (x < 0 || y < 0 || x >= width || y >= height);
  });

export const flipPixels = (pixels, width, height, axis) =>
  pixels.map((_, i) => {
    const x = i % width,
      y = Math.floor(i / width);
    return axis === "horizontal"
      ? pixels[y * width + width - 1 - x]
      : pixels[(height - 1 - y) * width + x];
  });

// The result is height pixels wide and width pixels tall.
export const rotatePixels = (pixels, width, height, direction) =>
  pixels.map((_, i) => {
    const x = i % height,
      y = Math.floor(i / height);
    return direction === "right"
      ? pixels[(height - 1 - x) * width + y]
      : pixels[x * width + width - 1 - y];
  });

export const shiftPixels = (pixels, width, height, dx, dy) =>
  pixels.map(
    (_, i) =>
      pixels[
        mod(Math.floor(i / width) - dy, height) * width +
          mod((i % width) - dx, width)
      ],
  );

export function outlinePixels(pixels, width, height, color, options = {}) {
  const { selection = null, wrapX = false, wrapY = false } = options;
  const solid = (x, y) => {
    if (wrapX) x = mod(x, width);
    if (wrapY) y = mod(y, height);
    return (
      x >= 0 &&
      y >= 0 &&
      x < width &&
      y < height &&
      inSelection(selection, x, y) &&
      pixels[y * width + x] >= 0
    );
  };
  return pixels.map((value, i) => {
    const x = i % width,
      y = Math.floor(i / width);
    if (value >= 0 || !inSelection(selection, x, y)) return value;
    return solid(x - 1, y) ||
      solid(x + 1, y) ||
      solid(x, y - 1) ||
      solid(x, y + 1)
      ? color
      : value;
  });
}

export const replaceColor = (pixels, width, from, to, selection = null) =>
  pixels.map((value, i) =>
    value === from && inSelection(selection, i % width, Math.floor(i / width))
      ? to
      : value,
  );

// Copied pixels are palette indices. Match them to the current palette so that
// a paste after a palette swap or in another project keeps its colors.
export function remapPixels(pixels, from, to) {
  const mapping = from.map((color, i) =>
    color === to[i] ? i : nearestColor(color, to),
  );
  return pixels.map((value) => (value < 0 ? -1 : mapping[value]));
}

export const rectanglePoints = ([x1, y1], [x2, y2]) => [
  ...linePoints([x1, y1], [x2, y1]),
  ...linePoints([x2, y1], [x2, y2]),
  ...linePoints([x2, y2], [x1, y2]),
  ...linePoints([x1, y2], [x1, y1]),
];

// Bresenham ellipse inside the dragged box. Unlike a center and radius form, it
// also handles even sizes and reaches every side of very flat boxes.
export function ellipsePoints(start, end) {
  const points = new Map();
  const put = (x, y) => points.set(`${x},${y}`, [x, y]);
  let left = Math.min(start[0], end[0]),
    right = Math.max(start[0], end[0]);
  const a = right - left,
    b = Math.abs(end[1] - start[1]),
    odd = b & 1;
  let bottom = Math.min(start[1], end[1]) + Math.floor((b + 1) / 2),
    top = bottom - odd;
  let dx = 4 * (1 - a) * b * b,
    dy = 4 * (odd + 1) * a * a,
    error = dx + dy + odd * a * a;
  do {
    put(right, bottom);
    put(left, bottom);
    put(left, top);
    put(right, top);
    const e = 2 * error;
    if (e <= dy) {
      bottom++;
      top--;
      dy += 8 * a * a;
      error += dy;
    }
    if (e >= dx || 2 * error > dy) {
      left++;
      right--;
      dx += 8 * b * b;
      error += dx;
    }
  } while (left <= right);
  while (bottom - top <= b) {
    put(left - 1, bottom);
    put(right + 1, bottom++);
    put(left - 1, top);
    put(right + 1, top--);
  }
  return [...points.values()];
}

// Fill between the outermost points of each row. A drag can end far outside the
// grid, so spans stop at its edges, or after one lap when they wrap around.
export function fillPoints(outline, width, height, options = {}) {
  const { wrapX = false, wrapY = false } = options;
  const rows = new Map();
  for (const [x, y] of outline) {
    if (!wrapY && (y < 0 || y >= height)) continue;
    const row = rows.get(y);
    if (!row) rows.set(y, [x, x]);
    else {
      row[0] = Math.min(row[0], x);
      row[1] = Math.max(row[1], x);
    }
  }
  const points = [];
  for (const [y, [first, last]] of rows) {
    const from = wrapX ? first : Math.max(0, first),
      to = Math.min(last, wrapX ? first + width - 1 : width - 1);
    for (let x = from; x <= to; x++) points.push([x, y]);
  }
  return points;
}

// Drop the corner of every L-shaped turn in a freehand stroke. The result can be
// passed in again with more points, so a stroke can be extended as it is drawn.
export function pixelPerfect(points) {
  const result = [];
  for (const point of points) {
    const corner = result.at(-1),
      before = result.at(-2);
    if (corner && corner[0] === point[0] && corner[1] === point[1]) continue;
    if (
      before &&
      (before[0] === corner[0] || before[1] === corner[1]) &&
      (corner[0] === point[0] || corner[1] === point[1]) &&
      before[0] !== point[0] &&
      before[1] !== point[1]
    )
      result.pop();
    result.push(point);
  }
  return result;
}

export function bayerMatrix(size) {
  let matrix = [[0]];
  while (matrix.length < size) {
    const half = matrix.length,
      previous = matrix;
    matrix = Array.from({ length: half * 2 }, (_, y) =>
      Array.from(
        { length: half * 2 },
        (_, x) =>
          4 * previous[y % half][x % half] +
          (y < half ? (x < half ? 0 : 2) : x < half ? 3 : 1),
      ),
    );
  }
  return matrix;
}

// Two palette colors cannot be blended, so ordered dithering changes their
// proportion along the drag. A click has no direction and changes nothing.
export function gradientPixels(pixels, width, height, start, end, options) {
  const {
    color,
    secondary,
    bayer = 4,
    mirrorX = false,
    mirrorY = false,
    selection = null,
  } = options;
  const dx = end[0] - start[0],
    dy = end[1] - start[1],
    length = dx * dx + dy * dy;
  if (!length) return [...pixels];
  const matrix = bayerMatrix(bayer);
  // Mirrored halves reuse the gradient from the half where the drag started.
  const fold = (n, size, origin) =>
    n * 2 < size === origin * 2 < size ? n : size - 1 - n;
  return pixels.map((value, i) => {
    let x = i % width,
      y = Math.floor(i / width);
    if (!inSelection(selection, x, y)) return value;
    if (mirrorX) x = fold(x, width, start[0]);
    if (mirrorY) y = fold(y, height, start[1]);
    const progress = ((x - start[0]) * dx + (y - start[1]) * dy) / length;
    const threshold = (matrix[y % bayer][x % bayer] + 0.5) / bayer ** 2;
    return progress > threshold ? secondary : color;
  });
}

function oklab(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const value = parseInt(hex.slice(i, i + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b),
    m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b),
    s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

// Map every palette index to its next lighter or darker neighbor. Hue counts for
// more than lightness, so shading follows a color ramp instead of jumping to an
// unrelated color. An index without a suitable neighbor maps to itself.
export function shadeTable(palette, direction) {
  const sign = direction === "darken" ? -1 : 1,
    colors = palette.map(oklab);
  return colors.map(([lightness, a, b], index) => {
    const chroma = Math.hypot(a, b);
    let result = index,
      distance = Infinity;
    colors.forEach(([otherLightness, otherA, otherB], candidate) => {
      const step = (otherLightness - lightness) * sign;
      if (step < 0.025) return;
      const otherChroma = Math.hypot(otherA, otherB),
        tint = Math.hypot(otherA - a, otherB - b),
        hue = Math.sqrt(Math.max(0, tint ** 2 - (otherChroma - chroma) ** 2));
      // Grays have no usable hue, so they only match colors with a similar tint.
      const sameHue =
        chroma > 0.03 &&
        otherChroma > 0.03 &&
        a * otherA + b * otherB >
          Math.cos((40 * Math.PI) / 180) * chroma * otherChroma;
      if (!sameHue && tint >= 0.05) return;
      const d = Math.hypot(step, (otherChroma - chroma) / 2, hue * 3);
      if (d < distance) {
        distance = d;
        result = candidate;
      }
    });
    return result;
  });
}

// Shade from the artwork before the stroke and a mask of everything the stroke
// has covered, so crossing the same pixel again cannot shade it twice.
export const shadePixels = (pixels, mask, table) =>
  pixels.map((value, i) => (value < 0 || mask[i] < 0 ? value : table[value]));

// Clockwise cardinal bits: N=1, E=2, S=4, W=8. Diagonals only
// connect when both adjacent cardinal neighbors are present (47-tile blob).
export function tileMask(
  tiles,
  x,
  y,
  rule,
  columns,
  rows,
  wrapX = false,
  wrapY = false,
) {
  const has = (dx, dy) =>
    !!tiles[
      `${wrapX ? mod(x + dx, columns) : x + dx},${wrapY ? mod(y + dy, rows) : y + dy}`
    ];
  let mask =
    (has(0, -1) ? 1 : 0) |
    (has(1, 0) ? 2 : 0) |
    (has(0, 1) ? 4 : 0) |
    (has(-1, 0) ? 8 : 0);
  if (rule === "47") {
    if ((mask & 3) === 3 && has(1, -1)) mask |= 16;
    if ((mask & 6) === 6 && has(1, 1)) mask |= 32;
    if ((mask & 12) === 12 && has(-1, 1)) mask |= 64;
    if ((mask & 9) === 9 && has(-1, -1)) mask |= 128;
  }
  return mask;
}

export function tileVariants(rule) {
  if (rule !== "47") return Array.from({ length: 16 }, (_, i) => i);
  return Array.from({ length: 256 }, (_, i) => i).filter(
    (m) =>
      (!(m & 16) || (m & 3) === 3) &&
      (!(m & 32) || (m & 6) === 6) &&
      (!(m & 64) || (m & 12) === 12) &&
      (!(m & 128) || (m & 9) === 9),
  );
}

export function swapPalette(project, palette, name, remap = false) {
  const mapping = project.palette.map((color, i) =>
    remap ? nearestColor(color, palette) : i % palette.length,
  );
  const convert = (pixels) => pixels.map((p) => (p < 0 ? -1 : mapping[p]));
  for (const frame of project.frames)
    for (const cel of Object.values(frame.cels))
      cel.pixels = convert(cel.pixels);
  for (const part of project.rig) part.pixels = convert(part.pixels);
  project.palette = [...palette];
  project.paletteName = name;
}

export function parsePalette(text) {
  const lines = text.trim().split(/\r?\n/);
  let colors;
  if (lines[0] === "GIMP Palette" || lines[0] === "JASC-PAL") {
    colors = lines
      .slice(lines[0] === "JASC-PAL" ? 3 : 1)
      .filter((l) => /^\s*\d+\s+\d+\s+\d+/.test(l))
      .map((l) => {
        const rgb = l.trim().split(/\s+/).slice(0, 3).map(Number);
        if (rgb.some((v) => !Number.isInteger(v) || v < 0 || v > 255))
          throw new Error("Palette values must be between 0 and 255.");
        return "#" + rgb.map((v) => v.toString(16).padStart(2, "0")).join("");
      });
  } else
    colors = lines
      .filter((l) => /^#?[0-9a-f]{6}$/i.test(l.trim()))
      .map((l) => "#" + l.trim().replace("#", "").toLowerCase());
  if (!colors.length || colors.length > 256)
    throw new Error(
      "Choose a palette with 1–256 colors in HEX, GPL, or JASC-PAL format.",
    );
  return colors;
}

export function paletteText(colors, format) {
  const rgb = colors.map((c) =>
    [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)).join(" "),
  );
  if (format === "gpl")
    return `GIMP Palette\nName: Pixel Studio\nColumns: 8\n#\n${rgb.join("\n")}\n`;
  if (format === "pal")
    return `JASC-PAL\n0100\n${colors.length}\n${rgb.join("\n")}\n`;
  return colors.map((c) => c.slice(1)).join("\n") + "\n";
}

export function frameAt(project, time) {
  const total = project.frames.reduce((n, f) => n + f.duration, 0);
  let t = mod(time, total);
  if (project.interpolation === "stepped" && project.mode === "puppet")
    t = (Math.floor((t * project.fps) / 1000) * 1000) / project.fps;
  for (let i = 0; i < project.frames.length; i++) {
    if (t < project.frames[i].duration)
      return { index: i, progress: t / project.frames[i].duration };
    t -= project.frames[i].duration;
  }
  return { index: 0, progress: 0 };
}

export function interpolatedPose(project, index, progress = 0) {
  const a = project.frames[index].pose,
    b = project.frames[(index + 1) % project.frames.length].pose;
  return Object.fromEntries(
    project.rig.map((part) => {
      const start = a[part.id] || 0,
        end = b[part.id] || 0;
      return [part.id, start + (mod(end - start + 180, 360) - 180) * progress];
    }),
  );
}

export function boneTransforms(project, pose) {
  const transforms = {};
  const calculate = (part) => {
    if (transforms[part.id]) return transforms[part.id];
    const parent = project.rig.find((p) => p.id === part.parent);
    const base = parent ? calculate(parent) : null;
    const angle = (base?.angle || 0) + ((pose[part.id] || 0) * Math.PI) / 180;
    let x = part.x,
      y = part.y;
    if (base) {
      x =
        base.x +
        (part.x - parent.pivotX) * Math.cos(base.angle) -
        (part.y - parent.pivotY) * Math.sin(base.angle);
      y =
        base.y +
        (part.x - parent.pivotX) * Math.sin(base.angle) +
        (part.y - parent.pivotY) * Math.cos(base.angle);
    }
    if (project.pixelSnap) {
      x = Math.round(x);
      y = Math.round(y);
    }
    return (transforms[part.id] = { x, y, angle });
  };
  project.rig.forEach(calculate);
  return transforms;
}

// Imported projects are untrusted. Bound allocations and reject malformed
// references before a project reaches drawing, hierarchy traversal, or storage.
const GENERATOR_KINDS = new Set([
  "background",
  "object",
  "character",
  "pack",
  "reference",
  "tilemap",
  "tileset",
  "map",
  "effect",
  "ui",
]);
const UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"]);

export function safeGeneratorJson(value, depth = 0) {
  if (depth > 8) throw new Error("Generator metadata is nested too deeply.");
  if (value === null || typeof value === "boolean") return value;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error("Generator metadata contains an invalid number.");
    return value;
  }
  if (typeof value === "string") {
    if (value.length > 5000) throw new Error("Generator metadata contains a long text value.");
    return value;
  }
  if (Array.isArray(value)) {
    if (value.length > 4096) throw new Error("Generator metadata contains a long list.");
    return value.map((entry) => safeGeneratorJson(entry, depth + 1));
  }
  if (typeof value === "object") {
    const result = {};
    const keys = Object.keys(value);
    if (keys.length > 512) throw new Error("Generator metadata has too many fields.");
    for (const key of keys) {
      if (UNSAFE_KEYS.has(key) || key.length > 200)
        throw new Error("Generator metadata contains an unsafe field.");
      result[key] = safeGeneratorJson(value[key], depth + 1);
    }
    return result;
  }
  throw new Error("Generator metadata contains an unsupported value.");
}

export function normalizeGeneratorMetadata(metadata) {
  if (metadata === undefined || metadata === null) return null;
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata))
    throw new Error("This project has invalid generator metadata.");
  if (typeof metadata.kind !== "string" || !GENERATOR_KINDS.has(metadata.kind))
    throw new Error("This project references an unknown generator.");
  const result = safeGeneratorJson(metadata);
  if (!result.config || typeof result.config !== "object" || Array.isArray(result.config))
    result.config = {};
  if (!result.targets || typeof result.targets !== "object" || Array.isArray(result.targets))
    result.targets = {};
  result.kind = metadata.kind;
  return result;
}

export function validateProject(p) {
  const fail = () => {
    throw new Error(
      "This is not a valid Pixel Studio project, or it exceeds the project limits.",
    );
  };
  if (
    p &&
    p.id !== undefined &&
    (typeof p.id !== "string" ||
      !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(p.id))
  )
    fail();
  const integer = (n, a, b) => Number.isInteger(n) && n >= a && n <= b;
  const finite = (n, a, b) => Number.isFinite(n) && n >= a && n <= b;
  const string = (s, limit = 100) =>
    typeof s === "string" && s.length > 0 && s.length <= limit;
  const identifier = (s) =>
    string(s) &&
    /^[a-z0-9_-]+$/i.test(s) &&
    !["__proto__", "constructor", "prototype"].includes(s);
  if (
    !p ||
    p.version !== VERSION ||
    !["sprite", "puppet", "background"].includes(p.mode) ||
    !string(p.name) ||
    !integer(p.width, 1, 512) ||
    !integer(p.height, 1, 512)
  )
    fail();
  if (
    !Array.isArray(p.palette) ||
    !integer(p.palette.length, 1, 256) ||
    p.palette.some((c) => !/^#[0-9a-f]{6}$/i.test(c))
  )
    fail();
  if (
    !Array.isArray(p.layers) ||
    !integer(p.layers.length, 1, 16) ||
    !Array.isArray(p.frames) ||
    !integer(p.frames.length, 1, 64) ||
    p.width * p.height * p.layers.length * p.frames.length > MAX_PIXELS
  )
    fail();
  const ids = new Set(p.layers.map((l) => l.id));
  if (
    ids.size !== p.layers.length ||
    new Set(p.frames.map((f) => f.id)).size !== p.frames.length
  )
    fail();
  for (const l of p.layers)
    if (
      !identifier(l.id) ||
      !string(l.name) ||
      !finite(l.opacity, 0, 1) ||
      !finite(l.ratio, 0, 2) ||
      !["source-over", "multiply", "screen", "overlay", "lighter"].includes(
        l.blend,
      ) ||
      ["visible", "locked", "clip"].some((k) => typeof l[k] !== "boolean")
    )
      fail();
  if (
    !string(p.paletteName) ||
    typeof p.paletteLocked !== "boolean" ||
    typeof p.wrapX !== "boolean" ||
    typeof p.wrapY !== "boolean"
  )
    fail();
  if (
    ![8, 12, 24].includes(p.fps) ||
    !["stepped", "smooth"].includes(p.interpolation) ||
    ![8, 16, 32].includes(p.tileSize) ||
    !["16", "47", "wang"].includes(p.tileRule) ||
    !Object.hasOwn(THEMES, p.theme) ||
    typeof p.pixelSnap !== "boolean"
  )
    fail();
  const pixels = (arr, length) =>
    Array.isArray(arr) &&
    arr.length === length &&
    arr.every((v) => integer(v, -1, p.palette.length - 1));
  if (!Array.isArray(p.rig) || p.rig.length > 32) fail();
  const partIds = new Set(p.rig.map((part) => part.id));
  if (partIds.size !== p.rig.length || (p.mode === "puppet" && !p.rig.length))
    fail();
  for (const part of p.rig) {
    if (
      !identifier(part.id) ||
      !string(part.name) ||
      !integer(part.width, 1, 256) ||
      !integer(part.height, 1, 256) ||
      !pixels(part.pixels, part.width * part.height) ||
      !finite(part.x, -1024, 1024) ||
      !finite(part.y, -1024, 1024) ||
      !finite(part.pivotX, 0, part.width) ||
      !finite(part.pivotY, 0, part.height) ||
      (part.parent !== null && !partIds.has(part.parent))
    )
      fail();
    let current = part,
      seen = new Set();
    while (current) {
      if (seen.has(current.id)) fail();
      seen.add(current.id);
      current = p.rig.find((r) => r.id === current.parent);
    }
  }
  for (const f of p.frames) {
    if (
      !identifier(f.id) ||
      !integer(f.duration, 20, 10000) ||
      typeof f.tag !== "string" ||
      f.tag.length > 40 ||
      !f.cels ||
      !f.pose ||
      typeof f.pose !== "object" ||
      Array.isArray(f.pose) ||
      Object.keys(f.cels).length !== ids.size
    )
      fail();
    if (
      Object.keys(f.pose).some(
        (id) => !partIds.has(id) || !finite(f.pose[id], -360, 360),
      )
    )
      fail();
    if (f.events !== undefined) {
      if (!Array.isArray(f.events) || f.events.length > 32) fail();
      for (const event of f.events)
        if (
          !event ||
          !integer(event.frame, 0, 10000) ||
          typeof event.event !== "string" ||
          event.event.length > 60
        )
          fail();
    }
    for (const id of ids) {
      const c = f.cels[id];
      if (
        !c ||
        !pixels(c.pixels, p.width * p.height) ||
        !c.tiles ||
        typeof c.tiles !== "object" ||
        Array.isArray(c.tiles)
      )
        fail();
      for (const [key, value] of Object.entries(c.tiles)) {
        if (!/^\d+,\d+$/.test(key) || value !== 1) fail();
        const [x, y] = key.split(",").map(Number);
        if (
          x >= Math.ceil(p.width / p.tileSize) ||
          y >= Math.ceil(p.height / p.tileSize)
        )
          fail();
      }
    }
  }
  const result = clone(p);
  result.id = result.id ? result.id.toLowerCase() : uid();
  if (p.generator !== undefined && p.generator !== null)
    result.generator = normalizeGeneratorMetadata(p.generator);
  else delete result.generator;
  return result;
}
