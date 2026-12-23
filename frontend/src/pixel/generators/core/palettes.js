// Palette access for generators. The editor's palettes stay the single source of truth.
import { PALETTES } from "../../model.js";
import { buildPalette, grayscale } from "./color.js";

export const PALETTE_NAMES = [...new Set(["Storybook", ...Object.keys(PALETTES)])];

export function paletteByName(name) {
  if (name === "Storybook") {
    return [
      "#292838",
      "#38445f",
      "#638fba",
      "#a5d5df",
      "#fff0d7",
      "#fffaf0",
      "#aebccc",
      "#d6dae0",
      "#816594",
      "#b7a0c9",
      "#df8da3",
      "#f5c4cf",
      "#b95162",
      "#b86e4b",
      "#78503e",
      "#38323b",
      "#53785b",
      "#89aa75",
      "#b7cba2",
      "#e1b568",
      "#efd3a3",
      "#f6d0ae",
      "#dc9b72",
      "#a96c50",
      "#714735",
      "#644565",
      "#b17b93",
      "#efb298",
      "#6aa9b0",
      "#46787d",
      "#354f45",
      "#a57c5b",
    ];
  }
  return PALETTES[name] ? [...PALETTES[name]] : [...PALETTES["PICO-8"]];
}

export function resolvePalette(config, style = null) {
  let colors = Array.isArray(config.customPalette) && config.customPalette.length
    ? config.customPalette
    : config.referencePalette?.length
      ? config.referencePalette
      : paletteByName(config.palette || style?.paletteName || "Storybook");
  if (style?.palette?.length) {
    const merged = [...colors];
    for (const color of style.palette)
      if (!merged.some((entry) => entry.toLowerCase() === color.toLowerCase()))
        merged.push(color);
    colors = merged;
  }
  if (config.colorMode === "grayscale") colors = colors.map(grayscale);
  if (config.colorMode === "rgb" && !config.customPalette?.length) {
    const expanded = buildPalette(colors.slice(0, 8), 48, {
      harmony: style?.harmony || "analogous",
      saturation: style?.constraints?.saturation,
      lightness: style?.constraints?.lightness,
    });
    colors = [...colors, ...expanded];
  }
  const unique = [];
  for (const color of colors)
    if (!unique.some((entry) => entry.toLowerCase() === color.toLowerCase()))
      unique.push(color.toLowerCase());
  return unique.slice(0, 256);
}