// Procedural pixel UI assets: buttons, panels, frames, icons, slots, bars,
// dialogs, menus and ornamental borders.
import { Grid } from "./core/pixels.js";
import { makePaletteContext } from "./core/color.js";
import { paletteByName } from "./core/palettes.js";
import { createRandom } from "./core/seed.js";

export const UI_ELEMENTS = ["button", "panel", "frame", "slot", "bar", "dialog", "menu", "border", "icon"];
export const UI_ICONS = ["none", "heart", "coin", "sword", "potion", "star", "gear", "gem", "arrow"];

export const UI_SCHEMA = [
  { key: "elementType", label: "Element", type: "select", options: UI_ELEMENTS, default: "button", group: "UI", tier: "basic" },
  { key: "width", label: "Width", type: "range", min: 8, max: 256, step: 1, default: 64, group: "UI", tier: "basic" },
  { key: "height", label: "Height", type: "range", min: 8, max: 128, step: 1, default: 24, group: "UI", tier: "basic" },
  { key: "state", label: "State", type: "select", options: ["normal", "hover", "active", "disabled", "all"], default: "all", group: "UI", tier: "basic" },
  { key: "fillColor", label: "Fill color", type: "color", default: "#38445f", group: "Color", tier: "basic" },
  { key: "borderColor", label: "Border color", type: "color", default: "#151222", group: "Color", tier: "basic" },
  { key: "accentColor", label: "Accent color", type: "color", default: "#e1b568", group: "Color", tier: "basic" },
  { key: "highlightColor", label: "Highlight color", type: "color", default: "#aebccc", group: "Color", tier: "advanced" },
  { key: "borderWidth", label: "Border width", type: "range", min: 1, max: 6, step: 1, default: 2, group: "Style", tier: "advanced" },
  { key: "cornerRadius", label: "Corner radius", type: "range", min: 0, max: 12, step: 1, default: 2, group: "Style", tier: "advanced" },
  { key: "icon", label: "Icon", type: "select", options: UI_ICONS, default: "none", group: "Icon", tier: "basic" },
  { key: "iconSize", label: "Icon size", type: "range", min: 4, max: 32, step: 1, default: 10, group: "Icon", tier: "advanced" },
  { key: "barValue", label: "Bar value", type: "range", min: 0, max: 100, step: 1, default: 65, group: "Bar", tier: "advanced" },
  { key: "menuItems", label: "Menu items", type: "range", min: 2, max: 8, step: 1, default: 4, group: "Menu", tier: "advanced" },
  { key: "ornament", label: "Ornamentation", type: "range", min: 0, max: 100, step: 1, default: 20, group: "Style", tier: "advanced" },
];

function drawIcon(grid, icon, cx, cy, size, palette) {
  if (!icon || icon === "none") return;
  const accent = palette.nearest("#e1b568");
  const light = palette.nearest("#fffaf0");
  const red = palette.nearest("#b95162");
  const blue = palette.nearest("#29adff");
  const green = palette.nearest("#53785b");
  const metal = palette.nearest("#c2c3c7");
  const half = Math.max(2, Math.floor(size / 2));
  if (icon === "heart") {
    grid.ellipse(cx - half * 0.4, cy - 1, half * 0.6, half * 0.5, red);
    grid.ellipse(cx + half * 0.4, cy - 1, half * 0.6, half * 0.5, red);
    grid.triangle(cx - half * 0.85, cy, cx + half * 0.85, cy, cx, cy + half * 0.8, red);
    grid.set(cx - half * 0.4, cy - 1, light);
  } else if (icon === "coin") {
    grid.ellipse(cx, cy, half * 0.8, half * 0.8, accent);
    grid.ellipse(cx, cy, half * 0.55, half * 0.55, palette.nearest("#fff0d7"));
    grid.rect(cx - 1, cy - half * 0.4, 2, half * 0.8, accent);
  } else if (icon === "sword") {
    grid.line(cx - half * 0.5, cy + half * 0.7, cx + half * 0.4, cy - half * 0.7, metal, 1);
    grid.line(cx + half * 0.35, cy - half * 0.75, cx + half * 0.5, cy - half * 0.9, light);
    grid.line(cx - half * 0.5, cy + half * 0.5, cx - half * 0.9, cy + half * 0.8, accent, 1);
    grid.rect(cx - half * 0.85, cy + half * 0.65, half * 0.7, 1, accent);
  } else if (icon === "potion") {
    grid.rect(cx - 2, cy - half * 0.8, 4, 2, palette.nearest("#a57c5b"));
    grid.ellipse(cx, cy + 1, half * 0.65, half * 0.75, palette.nearest("#ff77a8"));
    grid.ellipse(cx - 1, cy, half * 0.3, half * 0.25, light);
  } else if (icon === "star") {
    for (let i = 0; i < 5; i++) {
      const angle = -Math.PI / 2 + (i / 5) * Math.PI * 2;
      grid.triangle(
        cx + Math.cos(angle) * half * 0.9,
        cy + Math.sin(angle) * half * 0.9,
        cx + Math.cos(angle + 0.4) * half * 0.35,
        cy + Math.sin(angle + 0.4) * half * 0.35,
        cx + Math.cos(angle - 0.4) * half * 0.35,
        cy + Math.sin(angle - 0.4) * half * 0.35,
        accent,
      );
    }
    grid.set(cx, cy, light);
  } else if (icon === "gear") {
    grid.ellipse(cx, cy, half * 0.7, half * 0.7, metal);
    grid.ellipse(cx, cy, half * 0.3, half * 0.3, palette.nearest("#38323b"));
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      grid.rect(cx + Math.cos(angle) * half * 0.8, cy + Math.sin(angle) * half * 0.8, 2, 2, metal);
    }
  } else if (icon === "gem") {
    grid.triangle(cx - half * 0.6, cy - half * 0.3, cx + half * 0.6, cy - half * 0.3, cx, cy + half * 0.8, blue);
    grid.triangle(cx - half * 0.45, cy - half * 0.35, cx + half * 0.2, cy - half * 0.35, cx - half * 0.15, cy + half * 0.2, palette.nearest("#a5d5df"));
    grid.set(cx - half * 0.2, cy - half * 0.4, light);
  } else if (icon === "arrow") {
    grid.triangle(cx - half * 0.5, cy - half * 0.1, cx - half * 0.5, cy + half * 0.2, cx + half * 0.6, cy + half * 0.05, green);
    grid.rect(cx - half * 0.8, cy, half * 0.5, 1, green);
  }
}

function drawElement(grid, values, palette) {
  const W = grid.width;
  const H = grid.height;
  const fill = palette.nearest(values.fillColor);
  const border = palette.nearest(values.borderColor);
  const accent = palette.nearest(values.accentColor);
  const light = palette.nearest(values.highlightColor);
  const dark = palette.ramp(values.fillColor, 4)[0];
  const radius = Math.min(values.cornerRadius, Math.floor(Math.min(W, H) / 2));
  const borderWidth = Math.max(1, values.borderWidth);
  const element = values.elementType;
  const state = values.state === "all" ? "normal" : values.state;
  const inset = Math.max(2, borderWidth + 1);
  if (element === "frame" || element === "border") {
    grid.roundedRect(0, 0, W, H, radius, border);
    grid.roundedRect(inset, inset, W - inset * 2, H - inset * 2, Math.max(0, radius - 1), fill);
    grid.roundedRect(inset + 1, inset + 1, W - (inset + 1) * 2, H - (inset + 1) * 2, Math.max(0, radius - 2), -1);
    if (values.ornament > 20) {
      for (const [x, y] of [[inset, inset], [W - inset - 2, inset], [inset, H - inset - 2], [W - inset - 2, H - inset - 2]])
        grid.rect(x, y, 2, 2, accent);
    }
  } else if (element === "bar") {
    grid.roundedRect(0, 0, W, H, radius, border);
    grid.roundedRect(inset, inset, W - inset * 2, H - inset * 2, Math.max(0, radius - 1), dark);
    const valueWidth = Math.round((W - inset * 2) * (values.barValue / 100));
    grid.roundedRect(inset, inset, valueWidth, H - inset * 2, Math.max(0, radius - 1), accent);
    grid.rect(inset + 1, inset + 1, Math.max(0, valueWidth - 2), 1, light);
    for (let x = inset + 4; x < W - inset; x += 4) grid.rect(x, inset, 1, H - inset * 2, dark);
  } else if (element === "slot") {
    grid.roundedRect(0, 0, W, H, radius, border);
    grid.roundedRect(inset, inset, W - inset * 2, H - inset * 2, Math.max(0, radius - 1), dark);
    grid.roundedRect(inset + 1, inset + 1, W - (inset + 1) * 2, H - (inset + 1) * 2, Math.max(0, radius - 2), fill);
    grid.line(inset + 1, inset + 1, W - inset - 2, inset + 1, light);
  } else if (element === "icon") {
    grid.roundedRect(0, 0, W, H, radius, border);
    grid.roundedRect(inset, inset, W - inset * 2, H - inset * 2, Math.max(0, radius - 1), fill);
    drawIcon(grid, values.icon === "none" ? "star" : values.icon, W / 2, H / 2, Math.min(W, H, values.iconSize), palette);
  } else if (element === "menu") {
    grid.roundedRect(0, 0, W, H, radius, border);
    grid.roundedRect(inset, inset, W - inset * 2, H - inset * 2, Math.max(0, radius - 1), fill);
    const items = Math.max(2, Math.round(values.menuItems));
    const rowHeight = (H - inset * 2) / items;
    for (let row = 0; row < items; row++) {
      const y = inset + row * rowHeight;
      if (row > 0) grid.rect(inset + 2, y, W - inset * 2 - 4, 1, dark);
      if (row === 0) grid.rect(inset + 2, y + 1, W - inset * 2 - 4, 1, light);
      drawIcon(grid, values.icon === "none" ? "arrow" : values.icon, inset + 5, y + rowHeight / 2, 6, palette);
    }
  } else if (element === "dialog" || element === "panel") {
    grid.roundedRect(1, 1, W - 2, H - 2, radius, dark);
    grid.roundedRect(0, 0, W, H, radius, border);
    grid.roundedRect(inset, inset, W - inset * 2, H - inset * 2, Math.max(0, radius - 1), fill);
    grid.roundedRect(inset + 2, inset + 2, W - (inset + 2) * 2, H - (inset + 2) * 2, Math.max(0, radius - 2), dark);
    if (element === "dialog") {
      grid.rect(inset, inset, W - inset * 2, 3, accent);
      grid.rect(inset + 3, inset + 3, Math.max(2, W * 0.25), 1, light);
    }
    if (values.ornament > 30) {
      for (let x = inset + 4; x < W - inset - 4; x += 8) grid.rect(x, inset, 2, 1, light);
    }
  } else {
    // Button.
    const base = state === "hover" ? light : state === "active" ? dark : fill;
    grid.roundedRect(0, 0, W, H, radius, border);
    grid.roundedRect(inset, inset, W - inset * 2, H - inset * 2, Math.max(0, radius - 1), base);
    if (state !== "active")
      grid.rect(inset + 1, inset + 1, W - (inset + 1) * 2, 1, state === "disabled" ? border : light);
    grid.rect(inset + 1, H - inset - 2, W - (inset + 1) * 2, 1, state === "disabled" ? border : dark);
    if (values.ornament > 40) {
      grid.rect(inset, inset, 2, 2, accent);
      grid.rect(W - inset - 2, inset, 2, 2, accent);
    }
    if (values.icon !== "none") {
      const iconSize = Math.min(H - inset * 2 - 2, values.iconSize);
      drawIcon(grid, values.icon, W / 2, H / 2, iconSize, palette, state);
    }
  }
  if (state === "disabled") {
    for (let y = 0; y < H; y += 2)
      for (let x = (y % 4 ? 1 : 0); x < W; x += 3) if (grid.get(x, y) >= 0) grid.set(x, y, palette.nearest("#72766f"));
  }
  return grid;
}

export function generateUiAsset(config, hooks = {}) {
  const values = {
    ...Object.fromEntries(UI_SCHEMA.map((descriptor) => [descriptor.key, descriptor.default])),
    ...(config.params || {}),
  };
  const width = Math.max(8, Math.min(256, Math.round(values.width)));
  const height = Math.max(8, Math.min(128, Math.round(values.height)));
  const palette = makePaletteContext(paletteByName(config.palette || "Storybook"));
  const states = values.state === "all" ? ["normal", "hover", "active", "disabled"] : [values.state];
  const frames = states.map((state, index) => {
    const grid = new Grid(width, height, -1);
    drawElement(grid, { ...values, state }, palette);
    hooks.onStage?.({ stage: `state:${state}`, progress: (index + 1) / states.length });
    return {
      pixels: grid.toArray(),
      duration: 100,
      tag: state,
      events: [],
      loop: true,
    };
  });
  return {
    kind: "ui",
    template: values.elementType,
    templateVersion: 1,
    engineVersion: config.engineVersion,
    width,
    height,
    palette: palette.hexes,
    paletteName: config.palette,
    seed: config.seed,
    config,
    values,
    frames,
    layers: [{ key: "ui", name: `${values.elementType} UI`, pixels: new Array(width * height).fill(-1) }],
    notes: [`${frames.length} states`, values.elementType],
  };
}

export function uiDefaults(elementType = "button") {
  return {
    ...Object.fromEntries(UI_SCHEMA.map((descriptor) => [descriptor.key, descriptor.default])),
    elementType,
  };
}

export { createRandom };