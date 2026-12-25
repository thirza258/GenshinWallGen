// Turns an exported character definition back into generator settings. This is
// separate from definition.js because the generator itself writes definitions
// and would otherwise have to import itself.
import { PALETTE_NAMES } from "../generators/core/palettes.js";
import { STYLE_PRESETS } from "../generators/core/styles.js";
import { defaultConfig, validateGeneratorConfig } from "../generators/index.js";
import { definitionToConfigParams } from "./definition.js";

const OWN_PALETTES = ["customPalette", "referencePalette"];

// `fallback` is the current configuration. It supplies what older definitions
// do not mention.
export function configFromDefinition(definition, fallback) {
  const side = (value, otherwise) => Math.max(8, Math.min(512, Math.round(Number(value) || otherwise)));
  const width = side(definition.rendering?.resolution, fallback.width);
  // Definitions from before revision 4 were always square.
  const height = side(definition.rendering?.height, width);
  const own = OWN_PALETTES.filter((key) => definition[key]?.length);
  const style = definition.rendering?.artDirection;
  const config = defaultConfig("character", definition.template || `character-${definition.identity?.archetype || "custom"}`, {
    width,
    height,
    seed: definition.seed,
    palette: own.length || PALETTE_NAMES.includes(definition.palette) ? definition.palette : fallback.palette,
    style: STYLE_PRESETS.some(({ id }) => id === style) ? style : fallback.style,
    colorMode: definition.colorMode,
    locked: definition.locked,
    params: definitionToConfigParams(definition),
  });
  return validateGeneratorConfig({ ...config, ...Object.fromEntries(own.map((key) => [key, definition[key]])) });
}
