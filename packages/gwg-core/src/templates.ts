import { getCharacter } from "./characters.js";
import { ELEMENT_COLORS } from "./constants.js";
import {
  assetRef,
  gradient,
  makeEffectLayer,
  makeImageLayer,
  makeShapeLayer,
  makeTextLayer,
  makeWidgetLayer,
} from "./factories.js";
import { TemplateSchema, type Layer, type WallpaperTemplate } from "./schema.js";

interface TemplateSeed {
  id: string;
  name: string;
  description: string;
  category: WallpaperTemplate["category"];
  width: number;
  height: number;
  background: string;
  accent: string;
  colors: [string, string];
  characterId: string;
  build: (width: number, height: number) => Layer[];
}

const character = (id: string) => {
  const profile = getCharacter(id);
  if (!profile) throw new Error(`Unknown built-in character: ${id}`);
  return profile;
};

const characterLayer = (
  characterId: string,
  x: number,
  y: number,
  width: number,
  height: number,
  extra: Parameters<typeof makeImageLayer>[0] = { name: "Character", assetId: "" },
) => {
  const profile = character(characterId);
  const { name, assetId: _ignoredAssetId, ...rest } = extra;
  return makeImageLayer({
    ...rest,
    name: name || `${profile.name} artwork`,
    assetId: profile.assetId,
    x,
    y,
    width,
    height,
    fit: "contain",
  });
};

const characterAsset = (characterId: string) => {
  const profile = character(characterId);
  return assetRef(profile.assetId, profile.name, "character", "", `${profile.id}.svg`);
};

const display = (text: string, x: number, y: number, w: number, h: number, size: number, color: string, extra: Parameters<typeof makeTextLayer>[0] = { name: "Title" }) => {
  const { name = "Title", ...rest } = extra;
  return makeTextLayer({
    ...rest,
    name,
    content: text,
    x,
    y,
    width: w,
    height: h,
    fontFamily: "Cinzel",
    fontSize: size,
    fontWeight: 600,
    color,
    letterSpacing: Math.round(size * 0.06),
    lineHeight: 1.05,
  });
};

const body = (text: string, x: number, y: number, w: number, h: number, size: number, color: string, extra: Parameters<typeof makeTextLayer>[0] = { name: "Body" }) => {
  const { name = "Body", ...rest } = extra;
  return makeTextLayer({
    ...rest,
    name,
    content: text,
    x,
    y,
    width: w,
    height: h,
    fontFamily: "Inter",
    fontSize: size,
    fontWeight: 400,
    color,
    lineHeight: 1.5,
  });
};

const label = (text: string, x: number, y: number, w: number, color: string, extra: Parameters<typeof makeTextLayer>[0] = { name: "Label" }) => {
  const { name = "Label", ...rest } = extra;
  return makeTextLayer({
    ...rest,
    name,
    content: text,
    x,
    y,
    width: w,
    height: 40,
    fontFamily: "Inter",
    fontSize: 18,
    fontWeight: 600,
    color,
    letterSpacing: 5,
    uppercase: true,
  });
};

const background = (width: number, height: number, angle: number, stops: Array<[number, string]>) =>
  makeShapeLayer({
    name: "Background",
    x: 0,
    y: 0,
    width,
    height,
    shape: "rect",
    fill: gradient(angle, stops),
    locked: true,
  });

const vignette = (width: number, height: number, intensity = 0.55, color = "#02040a") =>
  makeEffectLayer({
    name: "Vignette",
    x: 0,
    y: 0,
    width,
    height,
    effect: "vignette",
    intensity,
    color,
  });

const grain = (width: number, height: number, intensity = 0.07, seed = 421) =>
  makeEffectLayer({
    name: "Film grain",
    x: 0,
    y: 0,
    width,
    height,
    effect: "grain",
    intensity,
    seed,
  });

const frame = (width: number, height: number, color = "rgba(255,255,255,0.24)", inset = 56) =>
  makeShapeLayer({
    name: "Frame",
    x: inset,
    y: inset,
    width: width - inset * 2,
    height: height - inset * 2,
    shape: "rect",
    fill: "transparent",
    stroke: color,
    strokeWidth: 2,
    radius: 2,
  });

const glow = (name: string, x: number, y: number, size: number, color: string, opacity = 0.5) =>
  makeShapeLayer({
    name,
    x,
    y,
    width: size,
    height: size,
    shape: "ellipse",
    fill: color,
    opacity,
    blendMode: "screen",
    effects: {
      shadow: { enabled: false, color, blur: 0, offsetX: 0, offsetY: 0 },
      glow: { enabled: true, color, blur: size * 0.35 },
      blur: { enabled: true, radius: size * 0.12 },
    },
  });

const template = (seed: TemplateSeed): WallpaperTemplate => {
  const profile = character(seed.characterId);
  return TemplateSchema.parse({
    id: seed.id,
    name: seed.name,
    description: seed.description,
    category: seed.category,
    canvas: {
      width: seed.width,
      height: seed.height,
      background: seed.background,
      colorProfile: "srgb",
    },
    layers: seed.build(seed.width, seed.height),
    assets: [characterAsset(seed.characterId)],
    accent: seed.accent,
    thumbnailColors: [seed.colors[0], seed.colors[1]],
    builtin: true,
    version: 1,
  });
};

const furina = character("furina");
const raiden = character("raiden");
const nahida = character("nahida");
const arlecchino = character("arlecchino");
const neuvillette = character("neuvillette");
const yae = character("yae-miko");
const lyney = character("lyney");

export const BUILTIN_TEMPLATES: WallpaperTemplate[] = [
  template({
    id: "aurora-furina",
    name: "Aurora Reverie",
    description: "A cinematic Fontaine-blue composition with a towering character focus and elegant serif type.",
    category: "Cinematic",
    width: 1920,
    height: 1080,
    background: "#06121f",
    accent: "#7fd4ff",
    colors: ["#06121f", "#0a3554"],
    characterId: "furina",
    build: (w, h) => [
      background(w, h, 145, [
        [0, "#04101d"],
        [0.45, "#082a45"],
        [0.72, "#0d3e60"],
        [1, "#050b13"],
      ]),
      glow("Hydro aura", w * 0.58, h * 0.08, w * 0.55, "#1d8fc4", 0.32),
      makeShapeLayer({
        name: "Vertical rule",
        x: 122,
        y: 120,
        width: 3,
        height: 840,
        fill: gradient(90, [
          [0, "rgba(127,212,255,0)"],
          [0.25, "#7fd4ff"],
          [0.8, "#7fd4ff"],
          [1, "rgba(127,212,255,0)"],
        ]),
      }),
      characterLayer("furina", w * 0.5, 10, w * 0.48, h * 1.04, {
        name: "Furina artwork",
        assetId: furina.assetId,
        effects: {
          shadow: { enabled: true, color: "rgba(0,0,0,0.6)", blur: 60, offsetX: 0, offsetY: 20 },
          glow: { enabled: true, color: "rgba(76,201,240,0.42)", blur: 50 },
          blur: { enabled: false, radius: 0 },
        },
      }),
      label("Fontaine · Hydro · Sword", 126, 150, 520, "#8fdfff"),
      display("FURINA", 118, 620, 900, 140, 112, "#f2fbff", { name: "Furina title" }),
      label("Endless Solo of Solitude", 126, 774, 720, "#8fdfff", { name: "Subtitle", letterSpacing: 4 }),
      body("“The world is a stage, and I am its star. Let the curtain rise.”", 126, 840, 680, 110, 27, "rgba(226,246,255,0.78)", {
        name: "Quote",
        italic: true,
        lineHeight: 1.45,
      }),
      makeWidgetLayer({
        name: "Date",
        kind: "date",
        x: 126,
        y: 934,
        width: 320,
        height: 68,
        fontSize: 22,
        fontWeight: 600,
        color: "#eaf9ff",
        accent: "#7fd4ff",
        showPanel: false,
        align: "left",
      }),
      frame(w, h, "rgba(127,212,255,0.25)", 48),
      vignette(w, h, 0.5, "#01060d"),
      grain(w, h, 0.05),
    ],
  }),
  template({
    id: "eternal-euthymia",
    name: "Eternal Euthymia",
    description: "Deep electro violet, a centered archon, and restrained ceremonial typography.",
    category: "Dark",
    width: 2560,
    height: 1440,
    background: "#090412",
    accent: "#c7a6ff",
    colors: ["#090412", "#2b1550"],
    characterId: "raiden",
    build: (w, h) => [
      background(w, h, 120, [
        [0, "#07030f"],
        [0.5, "#1c0d36"],
        [0.78, "#32185d"],
        [1, "#08030f"],
      ]),
      glow("Electro bloom", w * 0.6, h * 0.05, w * 0.52, "#7d4dcc", 0.4),
      makeShapeLayer({
        name: "Moon disc",
        x: w * 0.62,
        y: h * 0.12,
        width: w * 0.3,
        height: w * 0.3,
        shape: "ellipse",
        fill: "rgba(199,166,255,0.08)",
        stroke: "rgba(199,166,255,0.35)",
        strokeWidth: 2,
      }),
      characterLayer("raiden", w * 0.5, h * 0.02, w * 0.5, h * 1.03, {
        name: "Raiden Shogun artwork",
        assetId: raiden.assetId,
        effects: {
          shadow: { enabled: true, color: "rgba(0,0,0,0.7)", blur: 70, offsetX: 0, offsetY: 24 },
          glow: { enabled: true, color: "rgba(179,136,255,0.38)", blur: 60 },
          blur: { enabled: false, radius: 0 },
        },
      }),
      label("Inazuma · Electro · Polearm", 170, 190, 560, "#c7a6ff"),
      display("ETERNITY", 160, 600, 1100, 170, 146, "#f5efff", {
        name: "Eternity title",
        letterSpacing: 12,
      }),
      label("Plane of Euthymia", 170, 790, 600, "#c7a6ff", { name: "Subtitle" }),
      body("“The stillness of eternity is not the absence of change. It is the will to hold it.”", 170, 860, 720, 130, 28, "rgba(240,230,255,0.72)", {
        name: "Quote",
        italic: true,
      }),
      makeWidgetLayer({
        name: "Clock",
        kind: "clock",
        x: 170,
        y: 1050,
        width: 400,
        height: 120,
        fontSize: 54,
        fontWeight: 500,
        color: "#f1e9ff",
        accent: "#c7a6ff",
        showPanel: true,
        panelColor: "rgba(12,6,24,0.5)",
      }),
      frame(w, h, "rgba(199,166,255,0.22)", 64),
      vignette(w, h, 0.62, "#030108"),
      grain(w, h, 0.06),
    ],
  }),
  template({
    id: "akasha-wisdom",
    name: "Akasha Wisdom",
    description: "A light Sumeru composition with airy spacing, green accents, and a terminal-inspired date panel.",
    category: "Light",
    width: 2560,
    height: 1440,
    background: "#f2f9ea",
    accent: "#8bd450",
    colors: ["#eef8e4", "#cbe8b8"],
    characterId: "nahida",
    build: (w, h) => [
      background(w, h, 155, [
        [0, "#f8fcf4"],
        [0.55, "#e4f4d6"],
        [1, "#cfe9bd"],
      ]),
      makeShapeLayer({
        name: "Dendro rings",
        x: w * 0.55,
        y: h * 0.08,
        width: w * 0.38,
        height: w * 0.38,
        shape: "ellipse",
        fill: "rgba(139,212,80,0.08)",
        stroke: "rgba(84,140,40,0.25)",
        strokeWidth: 2,
      }),
      makeShapeLayer({
        name: "Inner ring",
        x: w * 0.61,
        y: h * 0.18,
        width: w * 0.26,
        height: w * 0.26,
        shape: "ellipse",
        fill: "transparent",
        stroke: "rgba(84,140,40,0.18)",
        strokeWidth: 1,
      }),
      characterLayer("nahida", w * 0.5, h * 0.02, w * 0.48, h * 0.98, {
        name: "Nahida artwork",
        assetId: nahida.assetId,
        effects: {
          shadow: { enabled: true, color: "rgba(48,82,24,0.18)", blur: 40, offsetX: 0, offsetY: 22 },
          glow: { enabled: false, color: "rgba(139,212,80,0.2)", blur: 30 },
          blur: { enabled: false, radius: 0 },
        },
      }),
      label("Sumeru · Dendro · Catalyst", 170, 210, 560, "#4f7a2a"),
      display("WISDOM", 164, 650, 900, 160, 138, "#193d12", { name: "Wisdom title", letterSpacing: 10 }),
      label("The Akasha Pulses", 172, 828, 600, "#4f7a2a", { name: "Subtitle" }),
      body("“Knowledge is not a cage. It is a seed that must be allowed to grow.”", 172, 900, 680, 120, 27, "rgba(31,58,24,0.72)", {
        name: "Quote",
        italic: true,
      }),
      makeWidgetLayer({
        name: "Date",
        kind: "date",
        x: 172,
        y: 1070,
        width: 420,
        height: 96,
        fontSize: 28,
        fontWeight: 600,
        color: "#20451a",
        accent: "#6da832",
        showPanel: true,
        panelColor: "rgba(255,255,255,0.62)",
        align: "left",
      }),
      makeShapeLayer({
        name: "Top rule",
        x: 170,
        y: 160,
        width: 260,
        height: 3,
        fill: "#6da832",
      }),
      vignette(w, h, 0.18, "#2f4d1e"),
      grain(w, h, 0.03),
    ],
  }),
  template({
    id: "noir-balemoon",
    name: "Noir Balemoon",
    description: "AMOLED black, blood-red accents, and a dramatic full-bleed character composition.",
    category: "AMOLED",
    width: 3840,
    height: 2160,
    background: "#000000",
    accent: "#ff4d5e",
    colors: ["#000000", "#3a0710"],
    characterId: "arlecchino",
    build: (w, h) => [
      background(w, h, 120, [
        [0, "#000000"],
        [0.58, "#070204"],
        [1, "#1c040a"],
      ]),
      glow("Crimson bloom", w * 0.66, h * 0.08, w * 0.5, "#b1122a", 0.42),
      characterLayer("arlecchino", w * 0.48, 0, w * 0.52, h, {
        name: "Arlecchino artwork",
        assetId: arlecchino.assetId,
        effects: {
          shadow: { enabled: true, color: "rgba(0,0,0,0.8)", blur: 80, offsetX: 0, offsetY: 20 },
          glow: { enabled: true, color: "rgba(255,77,94,0.28)", blur: 55 },
          blur: { enabled: false, radius: 0 },
        },
      }),
      label("Fontaine · Pyro · Polearm", 210, 230, 640, "#ff7b87"),
      display("ARLECCHINO", 200, 1450, 1900, 220, 180, "#f7eef0", {
        name: "Arlecchino title",
        letterSpacing: 10,
      }),
      label("Dire Balemoon", 214, 1710, 700, "#ff7b87", { name: "Subtitle" }),
      body("“Every flame casts a shadow. Mine simply knows how to wear it.”", 214, 1790, 820, 140, 34, "rgba(255,235,238,0.7)", {
        name: "Quote",
        italic: true,
      }),
      makeShapeLayer({
        name: "Red rule",
        x: 210,
        y: 1370,
        width: 220,
        height: 4,
        fill: "#ff4d5e",
      }),
      makeWidgetLayer({
        name: "Clock",
        kind: "clock",
        x: 214,
        y: 1940,
        width: 360,
        height: 100,
        fontSize: 42,
        color: "#fff1f2",
        accent: "#ff4d5e",
        showPanel: false,
      }),
      frame(w, h, "rgba(255,77,94,0.2)", 80),
      vignette(w, h, 0.75, "#000000"),
      grain(w, h, 0.09),
    ],
  }),
  template({
    id: "neuvillette-minimal",
    name: "Tidal Minimal",
    description: "A calm, light minimal layout with generous whitespace and a left-side character.",
    category: "Minimal",
    width: 1920,
    height: 1080,
    background: "#eaf5fb",
    accent: "#67b7ff",
    colors: ["#f4fbff", "#cfe7f5"],
    characterId: "neuvillette",
    build: (w, h) => [
      background(w, h, 160, [
        [0, "#f7fcff"],
        [0.62, "#e2f1fa"],
        [1, "#c9e2f0"],
      ]),
      makeShapeLayer({
        name: "Horizon line",
        x: 0,
        y: h * 0.72,
        width: w,
        height: 1,
        fill: "rgba(10,42,64,0.16)",
      }),
      characterLayer("neuvillette", w * 0.03, h * 0.02, w * 0.44, h * 0.98, {
        name: "Neuvillette artwork",
        assetId: neuvillette.assetId,
        effects: {
          shadow: { enabled: true, color: "rgba(13,55,80,0.16)", blur: 32, offsetX: 0, offsetY: 20 },
          glow: { enabled: false, color: "rgba(103,183,255,0.2)", blur: 20 },
          blur: { enabled: false, radius: 0 },
        },
      }),
      label("Fontaine · Hydro · Catalyst", w * 0.53, h * 0.3, 600, "#3d7a9c"),
      display("NEUVILLETTE", w * 0.525, h * 0.37, 880, 140, 96, "#0a2a40", {
        name: "Neuvillette title",
        letterSpacing: 4,
      }),
      body("The rain does not judge. It simply remembers every river it has ever been.", w * 0.53, h * 0.54, 660, 100, 26, "rgba(10,42,64,0.66)", {
        name: "Quote",
        italic: true,
      }),
      makeShapeLayer({
        name: "Accent rule",
        x: w * 0.53,
        y: h * 0.51,
        width: 96,
        height: 3,
        fill: "#3d7a9c",
      }),
      makeWidgetLayer({
        name: "Date",
        kind: "date",
        x: w * 0.53,
        y: h * 0.68,
        width: 360,
        height: 80,
        fontSize: 22,
        color: "#0a2a40",
        accent: "#3d7a9c",
        showPanel: false,
      }),
      makeWidgetLayer({
        name: "Clock",
        kind: "clock",
        x: w * 0.53,
        y: h * 0.76,
        width: 300,
        height: 80,
        fontSize: 38,
        color: "#0a2a40",
        accent: "#3d7a9c",
        showPanel: false,
      }),
      vignette(w, h, 0.12, "#5b7f93"),
    ],
  }),
  template({
    id: "ultrawide-horizon",
    name: "Ultrawide Horizon",
    description: "A 21:9 panorama with a wide character stage, information rail, and ambient glow.",
    category: "Ultrawide",
    width: 3440,
    height: 1440,
    background: "#060b18",
    accent: "#7fd4ff",
    colors: ["#060b18", "#123a5c"],
    characterId: "furina",
    build: (w, h) => [
      background(w, h, 110, [
        [0, "#040811"],
        [0.45, "#0b233d"],
        [0.72, "#14527a"],
        [1, "#050912"],
      ]),
      glow("Horizon glow", w * 0.58, h * 0.25, w * 0.5, "#2d9cc9", 0.28),
      characterLayer("furina", w * 0.52, -h * 0.02, w * 0.4, h * 1.04, {
        name: "Furina artwork",
        assetId: furina.assetId,
        effects: {
          shadow: { enabled: true, color: "rgba(0,0,0,0.6)", blur: 60, offsetX: 0, offsetY: 16 },
          glow: { enabled: true, color: "rgba(76,201,240,0.3)", blur: 50 },
          blur: { enabled: false, radius: 0 },
        },
      }),
      label("A GenshinWallGen Ultrawide Study", 190, 230, 700, "#8fdfff"),
      display("BEYOND THE HORIZON", 184, 330, 1500, 180, 118, "#eefaff", {
        name: "Horizon title",
        letterSpacing: 8,
      }),
      body("Wide canvases deserve more than a stretched image. Compose for the edges, then let the center breathe.", 190, 530, 880, 130, 28, "rgba(226,246,255,0.68)", {
        name: "Description",
      }),
      makeWidgetLayer({
        name: "Clock",
        kind: "clock",
        x: w * 0.08,
        y: h - 250,
        width: 320,
        height: 100,
        fontSize: 46,
        color: "#eaf9ff",
        accent: "#7fd4ff",
        showPanel: false,
      }),
      makeWidgetLayer({
        name: "Date",
        kind: "date",
        x: w * 0.08 + 20,
        y: h - 160,
        width: 360,
        height: 50,
        fontSize: 18,
        color: "#8fdfff",
        accent: "#7fd4ff",
        showPanel: false,
      }),
      makeShapeLayer({
        name: "Info rail",
        x: w - 430,
        y: 120,
        width: 2,
        height: h - 240,
        fill: gradient(90, [
          [0, "rgba(127,212,255,0)"],
          [0.2, "rgba(127,212,255,0.6)"],
          [0.8, "rgba(127,212,255,0.6)"],
          [1, "rgba(127,212,255,0)"],
        ]),
      }),
      makeWidgetLayer({
        name: "Character card",
        kind: "character",
        x: w - 360,
        y: 180,
        width: 280,
        height: 180,
        fontSize: 24,
        color: "#eaf9ff",
        accent: "#7fd4ff",
        showPanel: true,
        panelColor: "rgba(4,10,18,0.5)",
        config: { characterId: "furina" },
      }),
      frame(w, h, "rgba(127,212,255,0.16)", 48),
      vignette(w, h, 0.55, "#020610"),
      grain(w, h, 0.05),
    ],
  }),
  template({
    id: "mobile-focalors",
    name: "Mobile Focalors",
    description: "A portrait-first composition sized for phones and vertical displays.",
    category: "Mobile",
    width: 1080,
    height: 1920,
    background: "#050d18",
    accent: "#7fd4ff",
    colors: ["#050d18", "#0d3a5c"],
    characterId: "furina",
    build: (w, h) => [
      background(w, h, 170, [
        [0, "#030913"],
        [0.48, "#0a2a46"],
        [1, "#05101c"],
      ]),
      glow("Top glow", w * 0.3, -h * 0.05, w * 1.1, "#238fc4", 0.35),
      characterLayer("furina", w * 0.02, h * 0.08, w * 0.96, h * 0.68, {
        name: "Furina artwork",
        assetId: furina.assetId,
        effects: {
          shadow: { enabled: true, color: "rgba(0,0,0,0.65)", blur: 50, offsetX: 0, offsetY: 18 },
          glow: { enabled: true, color: "rgba(76,201,240,0.35)", blur: 45 },
          blur: { enabled: false, radius: 0 },
        },
      }),
      label("Fontaine · Hydro", 90, 190, 500, "#8fdfff"),
      display("FURINA", 84, h * 0.74, 900, 150, 116, "#f2fbff", { name: "Furina title" }),
      label("Endless Solo of Solitude", 90, h * 0.83, 700, "#8fdfff", { name: "Subtitle" }),
      body("“Let the curtain rise.”", 90, h * 0.875, 600, 80, 30, "rgba(226,246,255,0.72)", {
        name: "Quote",
        italic: true,
      }),
      makeWidgetLayer({
        name: "Clock",
        kind: "clock",
        x: 90,
        y: h - 190,
        width: 420,
        height: 100,
        fontSize: 50,
        color: "#eaf9ff",
        accent: "#7fd4ff",
        showPanel: false,
      }),
      frame(w, h, "rgba(127,212,255,0.2)", 40),
      vignette(w, h, 0.55, "#01060d"),
      grain(w, h, 0.05),
    ],
  }),
  template({
    id: "desktop-command-center",
    name: "Desktop Command Center",
    description: "A functional desktop layout with a character stage and a translucent information panel.",
    category: "UI",
    width: 1920,
    height: 1080,
    background: "#070d16",
    accent: "#8bd450",
    colors: ["#070d16", "#123326"],
    characterId: "nahida",
    build: (w, h) => [
      background(w, h, 135, [
        [0, "#050b12"],
        [0.52, "#0b231f"],
        [1, "#06100c"],
      ]),
      glow("Panel glow", w * 0.7, h * 0.3, w * 0.5, "#3f8d5a", 0.2),
      characterLayer("nahida", w * 0.02, h * 0.05, w * 0.48, h * 0.95, {
        name: "Nahida artwork",
        assetId: nahida.assetId,
        effects: {
          shadow: { enabled: true, color: "rgba(0,0,0,0.6)", blur: 50, offsetX: 0, offsetY: 20 },
          glow: { enabled: true, color: "rgba(139,212,80,0.2)", blur: 35 },
          blur: { enabled: false, radius: 0 },
        },
      }),
      label("Desktop Command Center", 90, 100, 600, "#a7e36b"),
      makeShapeLayer({
        name: "Panel",
        x: w * 0.56,
        y: 120,
        width: w * 0.36,
        height: h - 240,
        shape: "rect",
        fill: "rgba(5,12,10,0.62)",
        stroke: "rgba(139,212,80,0.25)",
        strokeWidth: 1,
        radius: 28,
        effects: {
          shadow: { enabled: true, color: "rgba(0,0,0,0.4)", blur: 40, offsetX: 0, offsetY: 12 },
          glow: { enabled: false, color: "rgba(139,212,80,0.2)", blur: 20 },
          blur: { enabled: false, radius: 0 },
        },
      }),
      makeWidgetLayer({
        name: "Clock",
        kind: "clock",
        x: w * 0.59,
        y: 165,
        width: w * 0.28,
        height: 110,
        fontSize: 58,
        color: "#f1fff0",
        accent: "#a7e36b",
        showPanel: false,
      }),
      makeWidgetLayer({
        name: "Date",
        kind: "date",
        x: w * 0.59,
        y: 280,
        width: w * 0.28,
        height: 60,
        fontSize: 19,
        color: "#a7e36b",
        accent: "#a7e36b",
        showPanel: false,
      }),
      makeShapeLayer({
        name: "Panel divider",
        x: w * 0.59,
        y: 370,
        width: w * 0.3,
        height: 1,
        fill: "rgba(139,212,80,0.22)",
      }),
      makeWidgetLayer({
        name: "Character",
        kind: "character",
        x: w * 0.59,
        y: 410,
        width: w * 0.3,
        height: 150,
        fontSize: 24,
        color: "#f1fff0",
        accent: "#a7e36b",
        showPanel: false,
        config: { characterId: "nahida" },
      }),
      makeWidgetLayer({
        name: "Resin",
        kind: "resin",
        x: w * 0.59,
        y: 590,
        width: w * 0.3,
        height: 110,
        fontSize: 22,
        color: "#f1fff0",
        accent: "#a7e36b",
        showPanel: false,
        config: { value: 148, max: 160, label: "Original Resin" },
      }),
      makeWidgetLayer({
        name: "Commission progress",
        kind: "progress",
        x: w * 0.59,
        y: 730,
        width: w * 0.3,
        height: 100,
        fontSize: 20,
        color: "#f1fff0",
        accent: "#a7e36b",
        showPanel: false,
        config: { value: 4, max: 4, label: "Daily Commissions" },
      }),
      makeWidgetLayer({
        name: "Element",
        kind: "element",
        x: w * 0.59,
        y: 860,
        width: w * 0.3,
        height: 70,
        fontSize: 22,
        color: "#a7e36b",
        accent: "#a7e36b",
        showPanel: false,
        config: { characterId: "nahida" },
      }),
      vignette(w, h, 0.45, "#020604"),
      grain(w, h, 0.04),
    ],
  }),
  template({
    id: "amoled-noir",
    name: "AMOLED Noir",
    description: "Pure black pixels, a single character, and thin gold geometry. Built for OLED displays.",
    category: "AMOLED",
    width: 1920,
    height: 1080,
    background: "#000000",
    accent: "#e0b35a",
    colors: ["#000000", "#221806"],
    characterId: "zhongli",
    build: (w, h) => {
      const zhongli = character("zhongli");
      return [
        background(w, h, 90, [
          [0, "#000000"],
          [1, "#050402"],
        ]),
        glow("Gold aura", w * 0.58, h * 0.08, w * 0.42, "#8a6420", 0.25),
        characterLayer("zhongli", w * 0.47, 0, w * 0.5, h, {
          name: "Zhongli artwork",
          assetId: zhongli.assetId,
          effects: {
            shadow: { enabled: true, color: "rgba(0,0,0,0.9)", blur: 60, offsetX: 0, offsetY: 20 },
            glow: { enabled: true, color: "rgba(224,179,90,0.22)", blur: 40 },
            blur: { enabled: false, radius: 0 },
          },
        }),
        label("Liyue · Geo · Polearm", 130, 160, 520, "#e0b35a"),
        display("NOIR", 124, 500, 700, 160, 146, "#f3e9d2", { name: "Noir title", letterSpacing: 18 }),
        label("Vago Mundo", 130, 690, 500, "#e0b35a", { name: "Subtitle" }),
        body("“In the quiet between stone and sky, a contract is remembered.”", 130, 760, 600, 110, 26, "rgba(243,233,210,0.62)", {
          name: "Quote",
          italic: true,
        }),
        makeShapeLayer({
          name: "Gold rule",
          x: 130,
          y: 480,
          width: 80,
          height: 2,
          fill: "#e0b35a",
        }),
        makeWidgetLayer({
          name: "Date",
          kind: "date",
          x: 130,
          y: 930,
          width: 340,
          height: 60,
          fontSize: 18,
          color: "#e0b35a",
          accent: "#e0b35a",
          showPanel: false,
        }),
        frame(w, h, "rgba(224,179,90,0.22)", 54),
        vignette(w, h, 0.7, "#000000"),
      ];
    },
  }),
  template({
    id: "dual-monitor-duality",
    name: "Duality",
    description: "A two-display composition with balanced focal points on both halves of the desktop.",
    category: "Dual Monitor",
    width: 3840,
    height: 1080,
    background: "#050a12",
    accent: "#7fd4ff",
    colors: ["#050a12", "#12304a"],
    characterId: "raiden",
    build: (w, h) => [
      background(w, h, 100, [
        [0, "#040811"],
        [0.5, "#0d2338"],
        [1, "#050a12"],
      ]),
      glow("Left glow", w * 0.18, h * 0.1, w * 0.35, "#1d6e96", 0.22),
      glow("Right glow", w * 0.72, h * 0.1, w * 0.35, "#5b3b96", 0.22),
      characterLayer("raiden", w * 0.36, -h * 0.02, w * 0.28, h * 1.04, {
        name: "Raiden Shogun artwork",
        assetId: raiden.assetId,
        effects: {
          shadow: { enabled: true, color: "rgba(0,0,0,0.7)", blur: 60, offsetX: 0, offsetY: 20 },
          glow: { enabled: true, color: "rgba(179,136,255,0.3)", blur: 50 },
          blur: { enabled: false, radius: 0 },
        },
      }),
      makeShapeLayer({
        name: "Divider",
        x: w * 0.5,
        y: 0,
        width: 1,
        height: h,
        fill: "rgba(255,255,255,0.08)",
      }),
      label("Display One", 150, 160, 400, "#8fdfff"),
      display("ETERNITY", 144, 380, 900, 130, 92, "#f2fbff", { name: "Left title", letterSpacing: 8 }),
      body("A quiet corner for the things that endure.", 150, 540, 500, 90, 24, "rgba(226,246,255,0.62)", {
        name: "Left body",
      }),
      label("Display Two", w * 0.56, 160, 400, "#c7a6ff"),
      display("TRANSIENCE", w * 0.555, 380, 1000, 130, 92, "#f2fbff", { name: "Right title", letterSpacing: 8 }),
      body("And a wide-open space for everything that does not.", w * 0.56, 540, 600, 90, 24, "rgba(240,230,255,0.62)", {
        name: "Right body",
      }),
      makeWidgetLayer({
        name: "Clock",
        kind: "clock",
        x: w * 0.56,
        y: h - 240,
        width: 380,
        height: 100,
        fontSize: 46,
        color: "#f1e9ff",
        accent: "#c7a6ff",
        showPanel: false,
      }),
      makeWidgetLayer({
        name: "Date",
        kind: "date",
        x: 150,
        y: h - 210,
        width: 380,
        height: 60,
        fontSize: 18,
        color: "#8fdfff",
        accent: "#7fd4ff",
        showPanel: false,
      }),
      vignette(w, h, 0.5, "#02050a"),
      grain(w, h, 0.05),
    ],
  }),
  template({
    id: "cinematic-lyney",
    name: "Cinematic Illusion",
    description: "Letterboxed widescreen drama with a magician center stage and a warm stage-light wash.",
    category: "Cinematic",
    width: 2560,
    height: 1440,
    background: "#0a0608",
    accent: "#ff6f61",
    colors: ["#0a0608", "#48131a"],
    characterId: "lyney",
    build: (w, h) => [
      background(w, h, 125, [
        [0, "#070406"],
        [0.5, "#241016"],
        [0.78, "#4a1920"],
        [1, "#080405"],
      ]),
      glow("Stage light", w * 0.52, h * 0.02, w * 0.46, "#c74836", 0.3),
      characterLayer("lyney", w * 0.33, h * 0.03, w * 0.36, h * 0.96, {
        name: "Lyney artwork",
        assetId: lyney.assetId,
        effects: {
          shadow: { enabled: true, color: "rgba(0,0,0,0.7)", blur: 60, offsetX: 0, offsetY: 20 },
          glow: { enabled: true, color: "rgba(255,111,97,0.25)", blur: 45 },
          blur: { enabled: false, radius: 0 },
        },
      }),
      makeShapeLayer({
        name: "Letterbox top",
        x: 0,
        y: 0,
        width: w,
        height: h * 0.11,
        fill: "#000000",
      }),
      makeShapeLayer({
        name: "Letterbox bottom",
        x: 0,
        y: h * 0.89,
        width: w,
        height: h * 0.11,
        fill: "#000000",
      }),
      label("A GenshinWallGen Picture", 150, h * 0.14, 500, "#ff8f83"),
      display("THE GREAT MAGICIAN", w * 0.05, h * 0.24, 700, 300, 64, "#fff4ef", {
        name: "Left title",
        letterSpacing: 4,
        lineHeight: 1.1,
      }),
      display("ILLUSION", w * 0.73, h * 0.24, 500, 100, 56, "#fff4ef", {
        name: "Right title",
        letterSpacing: 6,
      }),
      body("Nothing up my sleeve. Everything on the canvas.", w * 0.73, h * 0.33, 460, 90, 22, "rgba(255,235,228,0.65)", {
        name: "Right body",
      }),
      makeWidgetLayer({
        name: "Clock",
        kind: "clock",
        x: w * 0.73,
        y: h * 0.66,
        width: 360,
        height: 90,
        fontSize: 40,
        color: "#fff4ef",
        accent: "#ff6f61",
        showPanel: false,
      }),
      makeWidgetLayer({
        name: "Date",
        kind: "date",
        x: 150,
        y: h * 0.75,
        width: 360,
        height: 60,
        fontSize: 17,
        color: "#ff8f83",
        accent: "#ff6f61",
        showPanel: false,
      }),
      vignette(w, h, 0.68, "#030102"),
      grain(w, h, 0.11),
    ],
  }),
  template({
    id: "sakura-reverie",
    name: "Sakura Reverie",
    description: "Anime-inspired pink atmosphere, floating petals, and a soft editorial title treatment.",
    category: "Anime",
    width: 2560,
    height: 1440,
    background: "#1a0d18",
    accent: "#ff9fd6",
    colors: ["#1a0d18", "#6b2b52"],
    characterId: "yae-miko",
    build: (w, h) => {
      const petals: Layer[] = Array.from({ length: 18 }, (_, index) => {
        const x = ((index * 197 + 83) % 100) / 100;
        const y = ((index * 349 + 47) % 100) / 100;
        const size = 8 + (index % 5) * 5;
        return makeShapeLayer({
          name: `Petal ${index + 1}`,
          x: x * w,
          y: y * h,
          width: size * 1.8,
          height: size,
          shape: "ellipse",
          fill: index % 3 === 0 ? "#ffd0e8" : "#ff9fd6",
          opacity: 0.25 + (index % 4) * 0.1,
          rotation: index * 37,
          effects: {
            shadow: { enabled: false, color: "transparent", blur: 0, offsetX: 0, offsetY: 0 },
            glow: { enabled: true, color: "rgba(255,159,214,0.45)", blur: 12 },
            blur: { enabled: false, radius: 0 },
          },
        });
      });
      return [
        background(w, h, 160, [
          [0, "#160b15"],
          [0.45, "#3a1530"],
          [0.72, "#6b2b52"],
          [1, "#1a0d18"],
        ]),
        glow("Sakura bloom", w * 0.55, h * 0.05, w * 0.5, "#b84d86", 0.3),
        characterLayer("yae-miko", w * 0.42, h * 0.02, w * 0.5, h * 0.98, {
          name: "Yae Miko artwork",
          assetId: yae.assetId,
          effects: {
            shadow: { enabled: true, color: "rgba(0,0,0,0.65)", blur: 60, offsetX: 0, offsetY: 20 },
            glow: { enabled: true, color: "rgba(255,159,214,0.3)", blur: 45 },
            blur: { enabled: false, radius: 0 },
          },
        }),
        ...petals,
        label("Inazuma · Electro · Catalyst", 150, 170, 560, "#ffb7e0"),
        display("SAKURA", 144, 600, 800, 150, 126, "#fff0f7", { name: "Sakura title", letterSpacing: 14 }),
        display("REVERIE", 144, 740, 800, 120, 82, "#ffb7e0", { name: "Reverie title", letterSpacing: 12 }),
        body("A thousand petals fall, and not one of them is in a hurry.", 150, 890, 620, 100, 25, "rgba(255,235,245,0.68)", {
          name: "Quote",
          italic: true,
        }),
        makeWidgetLayer({
          name: "Clock",
          kind: "clock",
          x: 150,
          y: h - 200,
          width: 380,
          height: 90,
          fontSize: 42,
          color: "#fff0f7",
          accent: "#ff9fd6",
          showPanel: false,
        }),
        frame(w, h, "rgba(255,159,214,0.2)", 50),
        vignette(w, h, 0.55, "#120611"),
        grain(w, h, 0.05),
      ];
    },
  }),
  template({
    id: "eightk-teyvat",
    name: "Teyvat 8K",
    description: "A high-resolution wide composition designed for 8K displays and future-proof exports.",
    category: "8K",
    width: 7680,
    height: 4320,
    background: "#040a12",
    accent: "#7fd4ff",
    colors: ["#040a12", "#14527a"],
    characterId: "furina",
    build: (w, h) => [
      background(w, h, 130, [
        [0, "#03070e"],
        [0.5, "#0a2236"],
        [0.74, "#155b82"],
        [1, "#040a12"],
      ]),
      glow("Teyvat light", w * 0.58, h * 0.05, w * 0.5, "#2d9cc9", 0.26),
      characterLayer("furina", w * 0.5, -h * 0.02, w * 0.48, h * 1.04, {
        name: "Furina artwork",
        assetId: furina.assetId,
        effects: {
          shadow: { enabled: true, color: "rgba(0,0,0,0.65)", blur: 90, offsetX: 0, offsetY: 28 },
          glow: { enabled: true, color: "rgba(76,201,240,0.3)", blur: 70 },
          blur: { enabled: false, radius: 0 },
        },
      }),
      label("Teyvat · A GenshinWallGen 8K Study", 240, 320, 1000, "#8fdfff"),
      display("FOCALORS", 230, 2200, 2400, 380, 320, "#f2fbff", {
        name: "Focalors title",
        letterSpacing: 18,
      }),
      body("“The stage is yours. Paint it at the edge of what a display can hold.”", 250, 2720, 1500, 240, 62, "rgba(226,246,255,0.7)", {
        name: "Quote",
        italic: true,
      }),
      makeWidgetLayer({
        name: "Clock",
        kind: "clock",
        x: 250,
        y: h - 520,
        width: 800,
        height: 200,
        fontSize: 96,
        color: "#eaf9ff",
        accent: "#7fd4ff",
        showPanel: false,
      }),
      makeWidgetLayer({
        name: "Date",
        kind: "date",
        x: 250,
        y: h - 300,
        width: 800,
        height: 100,
        fontSize: 34,
        color: "#8fdfff",
        accent: "#7fd4ff",
        showPanel: false,
      }),
      frame(w, h, "rgba(127,212,255,0.18)", 100),
      vignette(w, h, 0.55, "#01050b"),
      grain(w, h, 0.05),
    ],
  }),
];

export const TEMPLATE_BY_ID = new Map(BUILTIN_TEMPLATES.map((template) => [template.id, template]));

export function getTemplate(id: string): WallpaperTemplate | undefined {
  return TEMPLATE_BY_ID.get(id);
}

export function templateCategories(): string[] {
  return [...new Set(BUILTIN_TEMPLATES.map((template) => template.category))];
}

export const ELEMENT_ACCENTS = ELEMENT_COLORS;
