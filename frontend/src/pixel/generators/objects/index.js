// Object generator entry point: schema, configuration and assembly output.
import { makePaletteContext } from "../core/color.js";
import { schemaDefaults, normalizeValues } from "../core/parameters.js";
import { resolvePalette } from "../core/palettes.js";
import { createRandom } from "../core/seed.js";
import { styleById } from "../core/styles.js";
import { constraintsForKind, evaluateConstraints, normalizeConstraints } from "../core/constraints.js";
import { renderAssembly } from "./assembly.js";
import {
  OBJECT_TEMPLATES,
  OBJECT_TEMPLATE_BY_ID,
  objectSchemaFor,
  objectTemplate,
} from "./templates/index.js";
import { objectContext } from "./templates/common.js";

export { OBJECT_TEMPLATES, OBJECT_TEMPLATE_BY_ID, objectSchemaFor, objectTemplate };

export function objectDefaults(templateId) {
  return normalizeValues(objectSchemaFor(templateId), {});
}

export function generateObject(config, hooks = {}) {
  const template = objectTemplate(config.template);
  const schema = objectSchemaFor(config.template);
  const values = normalizeValues(schema, config.params);
  const style = styleById(config.style);
  const paletteHexes = resolvePalette(config, style);
  const palette = makePaletteContext(paletteHexes, {
    grayscaleMode: config.colorMode === "grayscale",
    rgbMode: config.colorMode === "rgb",
  });
  const rng = createRandom(config.seed, "object");
  hooks.onStage?.({ stage: "components", progress: 0.15 });
  const ctx = objectContext(
    {
      ...config,
      values,
      rng,
    },
    palette,
    style,
  );
  const components = template.build(ctx);
  if (!components.length) throw new Error("This object generated no visible components.");
  hooks.onStage?.({ stage: "assembly", progress: 0.7 });
  const assembly = renderAssembly(components, {
    width: config.width,
    height: config.height,
    rotation: values.rotation,
    flipX: values.flipX,
    flipY: values.flipY,
    scale: values.scale,
    offsetX: (values.offsetX / 100) * config.width,
    offsetY: (values.offsetY / 100) * config.height,
    anchor: { x: 0.5, y: 1 },
    pivot: values.pivot,
    snapGrid: values.snapGrid,
    snapGround: values.snapGround,
    tileSize: 8,
    perspective: values.perspective,
  });
  hooks.onStage?.({ stage: "constraints", progress: 0.9 });
  const constraintReport = evaluateConstraints(
    {
      width: config.width,
      height: config.height,
      palette: palette.hexes,
      components: assembly.layers.map((layer) => ({
        key: layer.key,
        name: layer.name,
        parent: layer.parent,
        bounds: layer.rendered.bounds(),
        allowOverlap: layer.allowOverlap,
        tags: layer.material ? [layer.material] : [],
      })),
      pixels: Array.from(assembly.composite.pixels),
    },
    normalizeConstraints(config.constraints?.length ? config.constraints : constraintsForKind("object")),
  );
  hooks.onStage?.({ stage: "finalize", progress: 0.94 });
  return {
    kind: "object",
    template: template.id,
    templateVersion: 1,
    engineVersion: config.engineVersion,
    width: config.width,
    height: config.height,
    palette: palette.hexes,
    paletteName: config.palette,
    seed: config.seed,
    config,
    values,
    style: style.id,
    layers: assembly.layers.map((layer) => ({
      key: layer.key,
      name: layer.name,
      parent: layer.parent,
      order: layer.order,
      color: layer.color,
      material: layer.material,
      pixels: layer.rendered.toArray(),
      bounds: layer.rendered.bounds(),
    })),
    composite: assembly.composite.toArray(),
    warnings: assembly.warnings,
    constraintReport,
    anchor: assembly.anchor,
    pivot: assembly.pivot,
    perspective: assembly.perspective,
  };
}

export function objectSchemaDefaults(templateId) {
  return schemaDefaults(objectSchemaFor(templateId));
}