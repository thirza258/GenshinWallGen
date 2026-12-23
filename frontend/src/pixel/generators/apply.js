// Convert generator results into real, editable Pixel Studio projects and
// apply/regenerate them without flattening artwork.
import {
  MAX_PIXELS,
  PALETTES,
  createProject,
  makeCel,
  makeLayer,
  uid,
  validateProject,
} from "../model.js";
import { resizePixels } from "../art.js";
import { hexToRgb, nearestIndex } from "./core/color.js";
import { bakeCharacterFrames } from "./animation/keyframes.js";

const MAX_LAYERS = 16;
const BACKGROUND_THEMES = {
  forest: "Enchanted forest",
  village: "Cozy village",
  castle: "Castle stone",
  city: "Cyberpunk",
  "medieval-city": "Cozy village",
  "modern-city": "Sci-Fi",
  "cyberpunk-city": "Cyberpunk",
  interior: "Café interior",
  dungeon: "Dungeon / Cave",
  desert: "Coastal path",
  snowfield: "School floor",
  ocean: "Coastal path",
  island: "Sakura garden",
  temple: "Sakura garden",
  sakura: "Sakura garden",
  space: "Sci-Fi",
  "seamless-texture": "Grassland",
};

function remapPixels(pixels, sourcePalette, targetPalette) {
  if (!sourcePalette?.length || !targetPalette?.length) return [...pixels];
  if (
    sourcePalette.length === targetPalette.length &&
    sourcePalette.every(
      (color, index) =>
        color.toLowerCase() === targetPalette[index].toLowerCase(),
    )
  )
    return [...pixels];
  const targetRgb = targetPalette.map(hexToRgb);
  const cache = new Map();
  return pixels.map((value) => {
    if (value < 0) return -1;
    if (!cache.has(value)) {
      const source = sourcePalette[value] || "#000000";
      cache.set(value, nearestIndex(hexToRgb(source), targetRgb));
    }
    return cache.get(value);
  });
}

const clampPalette = (palette) => {
  const colors = (palette || []).filter((color) => /^#[0-9a-f]{6}$/i.test(color));
  if (!colors.length) return [...PALETTES.Storybook];
  // Preserve index order (and duplicate entries) so generated pixel indices
  // continue to reference the exact same palette slots.
  return colors.map((color) => color.toLowerCase()).slice(0, 256);
};

function generatorMetadata(result, targets = {}, extra = {}) {
  const metadata = {
    version: 1,
    kind: result.kind,
    template: result.template,
    templateVersion: result.templateVersion || 1,
    engineVersion: result.engineVersion || 1,
    seed: result.seed,
    style: result.style || result.config?.style || null,
    paletteName: result.paletteName || result.config?.palette || "Storybook",
    config: result.config || { kind: result.kind, template: result.template, seed: result.seed },
    targets,
    createdAt: Date.now(),
    ...extra,
  };
  // Generator configs may contain optional `undefined` fields. Canonicalise to
  // plain JSON values before they enter the validated project format.
  return JSON.parse(JSON.stringify(metadata));
}

function baseProject(result, { name, mode = "sprite" }) {
  const paletteName = result.paletteName && Object.hasOwn(PALETTES, result.paletteName)
    ? result.paletteName
    : "Storybook";
  const project = createProject({
    name: name || result.template || "Generated artwork",
    mode,
    width: Math.max(1, Math.min(512, result.width)),
    height: Math.max(1, Math.min(512, result.height)),
    palette: paletteName,
  });
  project.palette = clampPalette(result.palette);
  project.paletteName = result.paletteName || "Custom";
  project.paletteLocked = true;
  project.layers = [];
  project.frames = [
    {
      id: uid(),
      duration: 125,
      tag: "idle",
      cels: {},
      pose: {},
      events: [],
    },
  ];
  return project;
}

function addLayer(project, name, pixels, options = {}) {
  if (project.layers.length >= MAX_LAYERS)
    throw new Error("This generated asset needs more than 16 layers.");
  const layer = makeLayer(name, options.ratio ?? 1);
  layer.opacity = options.opacity ?? 1;
  layer.blend = options.blend || "source-over";
  project.layers.push(layer);
  for (const frame of project.frames) {
    frame.cels[layer.id] = { ...makeCel(project.width, project.height), pixels: [...pixels] };
  }
  return layer;
}

export function projectFromBackground(result, { name = null } = {}) {
  const project = baseProject(result, {
    name: name || result.template || "Generated world",
    mode: "background",
  });
  const targets = { layers: {} };
  for (const layer of result.layers) {
    const added = addLayer(project, layer.name, layer.pixels, {
      ratio: layer.ratio,
      opacity: layer.opacity,
      blend: layer.blend,
    });
    targets.layers[added.id] = layer.key;
  }
  project.frames[0].tag = "idle";
  if (BACKGROUND_THEMES[result.template])
    project.theme = BACKGROUND_THEMES[result.template];
  project.generator = generatorMetadata(result, targets);
  return project;
}

export function projectFromObject(result, { name = null } = {}) {
  const project = baseProject(result, {
    name: name || result.template || "Generated object",
    mode: "sprite",
  });
  const components = result.layers.slice(0, MAX_LAYERS - 1);
  const targets = { layers: {} };
  for (const layer of components) {
    const added = addLayer(project, layer.name, layer.pixels);
    targets.layers[added.id] = layer.key;
  }
  const merged = result.layers.slice(MAX_LAYERS - 1);
  if (merged.length) {
    const combined = new Array(result.width * result.height).fill(-1);
    for (const layer of merged)
      for (let index = 0; index < combined.length; index++)
        if (layer.pixels[index] >= 0) combined[index] = layer.pixels[index];
    const added = addLayer(project, "Merged components", combined);
    for (const layer of merged) targets.layers[added.id] = layer.key;
  }
  project.generator = generatorMetadata(result, targets, { composite: true });
  return project;
}

export function projectFromCharacter(result, { name = null } = {}) {
  const project = baseProject(result, {
    name: name || result.template || "Generated character",
    mode: "puppet",
  });
  const layer = addLayer(project, "Artwork", new Array(result.width * result.height).fill(-1));
  project.rig = result.rig.map((part) => ({
    id: part.id,
    name: part.name,
    parent: part.parent || null,
    x: part.x,
    y: part.y,
    width: part.width,
    height: part.height,
    pivotX: part.pivotX,
    pivotY: part.pivotY,
    pixels: [...part.pixels],
    style: part.style,
  }));
  project.frames = result.frames.map((frame) => ({
    id: uid(),
    duration: Math.max(20, Math.min(10000, frame.duration || 125)),
    tag: frame.tag || "idle",
    pose: { ...frame.pose },
    events: (frame.events || []).map((event) => ({ ...event })),
    cels: { [layer.id]: makeCel(result.width, result.height) },
  }));
  project.fps = result.values?.fps && [8, 12, 24].includes(Number(result.values.fps)) ? Number(result.values.fps) : 8;
  project.interpolation = result.values?.interpolation === "smooth" ? "smooth" : "stepped";
  project.generator = generatorMetadata(result, { rig: true, frames: result.frames.length }, {
    characterVersion: result.templateVersion || 2,
    characterRevision: result.characterRevision || 2,
    character: result.definition || null,
    quality: result.quality || null,
  });
  return project;
}

export function projectFromTileset(result, { name = null } = {}) {
  const project = baseProject(result, {
    name: name || "Generated tileset",
    mode: "sprite",
  });
  const layer = addLayer(project, "Tileset atlas", result.atlas.pixels);
  void layer;
  project.generator = generatorMetadata(
    result,
    { atlas: true },
    {
      tileset: {
        width: result.atlas.width,
        height: result.atlas.height,
        columns: result.atlas.columns,
        rows: result.atlas.rows,
        tileSize: result.tileSize,
        rule: result.rule,
        theme: result.theme,
      },
    },
  );
  return project;
}

export function projectFromMap(result, { name = null, scaleToProject = false } = {}) {
  if (result.width > 512 || result.height > 512) {
    if (!scaleToProject)
      throw new Error(
        "This map is larger than the 512 px project limit. Reduce the map size or tile size, or export it as a standalone PNG.",
      );
    const scale = Math.min(512 / result.width, 512 / result.height);
    result = {
      ...result,
      width: Math.max(1, Math.round(result.width * scale)),
      height: Math.max(1, Math.round(result.height * scale)),
      pixels: resizePixels(
        result.pixels,
        result.width,
        result.height,
        Math.max(1, Math.round(result.width * scale)),
        Math.max(1, Math.round(result.height * scale)),
      ),
    };
  }
  const project = baseProject(result, {
    name: name || "Generated map",
    mode: "background",
  });
  const layer = addLayer(project, "Map", result.pixels);
  project.generator = generatorMetadata(
    result,
    { layers: { [layer.id]: "map" } },
    {
      map: {
        algorithm: result.map.algorithm,
        width: result.map.width,
        height: result.map.height,
        spawn: result.map.spawn,
        rooms: result.map.rooms,
        resources: result.map.resources,
      },
    },
  );
  return project;
}

export function projectFromFrames(result, { name = null, mode = "sprite" } = {}) {
  const project = baseProject(result, {
    name: name || result.template || "Generated animation",
    mode,
  });
  const layer = addLayer(project, result.kind === "ui" ? "UI states" : "Effect", new Array(result.width * result.height).fill(-1));
  project.frames = result.frames.map((frame) => ({
    id: uid(),
    duration: Math.max(20, Math.min(10000, frame.duration || 125)),
    tag: frame.tag || "idle",
    pose: {},
    events: (frame.events || []).map((event) => ({ ...event })),
    cels: {
      [layer.id]: { ...makeCel(result.width, result.height), pixels: [...frame.pixels] },
    },
  }));
  project.generator = generatorMetadata(result, { frames: true });
  return project;
}

export function projectFromReference(result, { name = null } = {}) {
  const project = baseProject(result, {
    name: name || "Reference pixels",
    mode: "sprite",
  });
  const targets = { layers: {} };
  const layers = result.layers?.length ? result.layers : [{ key: "artwork", name: "Artwork", pixels: result.pixels }];
  for (const layer of layers) {
    const added = addLayer(project, layer.name || "Tone layer", layer.pixels, {
      opacity: layer.opacity,
      blend: layer.blend,
    });
    targets.layers[added.id] = layer.key;
  }
  project.generator = generatorMetadata(
    { ...result, template: "reference-image", config: { kind: "reference", template: "reference-image", seed: 1 } },
    targets,
    { reference: result.settings },
  );
  return project;
}

export function projectFromGeneration(result, options = {}) {
  if (result.kind === "background") return projectFromBackground(result, options);
  if (result.kind === "object") return projectFromObject(result, options);
  if (result.kind === "character" || result.creature) return projectFromCharacter(result, options);
  if (result.kind === "tileset") return projectFromTileset(result, options);
  if (result.kind === "map") return projectFromMap(result, options);
  if (result.kind === "effect" || result.kind === "ui") return projectFromFrames(result, options);
  if (result.kind === "reference") return projectFromReference(result, options);
  throw new Error(`Cannot open a ${result.kind} result as a project.`);
}

export function applyResultToProject(project, result, { frame = 0 } = {}) {
  if (result.kind === "background") {
    if (project.layers.length + result.layers.length > MAX_LAYERS)
      throw new Error("This scene needs more free layers. Remove unused layers first.");
    if (
      project.width * project.height * (project.layers.length + result.layers.length) * project.frames.length >
      MAX_PIXELS
    )
      throw new Error("This scene exceeds the project pixel budget.");
    const targets = { layers: {} };
    const layers = result.layers.map((source) => {
      const layer = makeLayer(`${source.name}`, source.ratio);
      layer.opacity = source.opacity;
      layer.blend = source.blend;
      project.layers.unshift(layer);
      for (const projectFrame of project.frames)
        projectFrame.cels[layer.id] = {
          ...makeCel(project.width, project.height),
          pixels: (() => {
            const remapped = remapPixels(
              source.pixels,
              result.palette,
              project.palette,
            );
            return remapped.length === project.width * project.height
              ? remapped
              : resizePixels(
                  remapped,
                  result.width,
                  result.height,
                  project.width,
                  project.height,
                );
          })(),
        };
      targets.layers[layer.id] = source.key;
      return layer;
    });
    if (project.mode === "sprite") project.mode = "background";
    project.generator = generatorMetadata(result, targets);
    return { layers };
  }
  if (result.kind === "object") {
    const available = MAX_LAYERS - project.layers.length;
    const scalePixels = (pixels) => {
      const remapped = remapPixels(pixels, result.palette, project.palette);
      return remapped.length === project.width * project.height
        ? remapped
        : resizePixels(
            remapped,
            result.width,
            result.height,
            project.width,
            project.height,
          );
    };
    const componentLayers = result.layers.slice(0, Math.max(1, available));
    const merged = result.layers.slice(Math.max(1, available));
    const targets = { layers: {} };
    const layers = componentLayers.map((source) => {
      const layer = makeLayer(source.name);
      project.layers.push(layer);
      for (let index = 0; index < project.frames.length; index++) {
        const projectFrame = project.frames[index];
        const pixels =
          index === frame
            ? scalePixels(source.pixels)
            : new Array(project.width * project.height).fill(-1);
        projectFrame.cels[layer.id] = { ...makeCel(project.width, project.height), pixels };
      }
      targets.layers[layer.id] = source.key;
      return layer;
    });
    if (merged.length) {
      const combined = new Array(project.width * project.height).fill(-1);
      for (const layer of merged) {
        const scaled = scalePixels(layer.pixels);
        for (let index = 0; index < combined.length; index++)
          if (scaled[index] >= 0) combined[index] = scaled[index];
      }
      const layer = makeLayer("Merged object components");
      project.layers.push(layer);
      for (let index = 0; index < project.frames.length; index++) {
        const projectFrame = project.frames[index];
        const pixels = index === frame ? combined : new Array(project.width * project.height).fill(-1);
        projectFrame.cels[layer.id] = { ...makeCel(project.width, project.height), pixels };
      }
      targets.layers[layer.id] = "composite";
      layers.push(layer);
    }
    project.generator = generatorMetadata(result, targets);
    return { layers };
  }
  if (result.kind === "character" || result.creature) {
    if (result.width !== project.width || result.height !== project.height)
      throw new Error(
        "This character was drawn for a different canvas size. Open it as a new project instead.",
      );
    const ids = new Set(result.rig.map((part) => part.id));
    project.rig = result.rig.map((part) => ({
      id: part.id,
      name: part.name,
      parent: part.parent || null,
      x: part.x,
      y: part.y,
      width: part.width,
      height: part.height,
      pivotX: part.pivotX,
      pivotY: part.pivotY,
      pixels: remapPixels(part.pixels, result.palette, project.palette),
      style: part.style,
    }));
    project.mode = "puppet";
    project.frames.forEach((projectFrame, index) => {
      const source = result.frames[index % result.frames.length] || result.frames[0];
      projectFrame.pose = Object.fromEntries(
        Object.entries(source?.pose || {}).filter(([id]) => ids.has(id)),
      );
      projectFrame.events = (source?.events || []).map((event) => ({ ...event }));
    });
    project.fps = [8, 12, 24].includes(Number(result.values?.fps)) ? Number(result.values.fps) : project.fps;
    project.interpolation = result.values?.interpolation === "smooth" ? "smooth" : project.interpolation;
    project.generator = generatorMetadata(result, { rig: true }, {
      characterVersion: result.templateVersion || 2,
      characterRevision: result.characterRevision || 2,
      character: result.definition || null,
      quality: result.quality || null,
    });
    return { rig: project.rig };
  }
  if (result.kind === "map" || result.kind === "tileset") {
    if (project.layers.length >= MAX_LAYERS) throw new Error("No free layer is available.");
    const rawPixels =
      result.kind === "map"
        ? result.pixels
        : result.atlas?.pixels || result.layers?.[0]?.pixels;
    if (!rawPixels) throw new Error("This generated asset has no pixels.");
    const pixels = remapPixels(rawPixels, result.palette, project.palette);
    if (pixels.length !== project.width * project.height) {
      const layer = makeLayer("Generated asset");
      project.layers.push(layer);
      for (const projectFrame of project.frames) {
        const target = makeCel(project.width, project.height);
        const width = result.kind === "map" ? result.map.width * (result.values?.tileSize || 12) : result.atlas.width;
        for (let y = 0; y < project.height; y++)
          for (let x = 0; x < project.width; x++) {
            const sx = Math.min(width - 1, Math.floor((x * width) / project.width));
            const sy = Math.min(
              (result.kind === "map" ? result.map.height * (result.values?.tileSize || 12) : result.atlas.height) - 1,
              Math.floor((y * (result.kind === "map" ? result.map.height * (result.values?.tileSize || 12) : result.atlas.height)) / project.height),
            );
            target.pixels[y * project.width + x] = pixels[sy * width + sx];
          }
        projectFrame.cels[layer.id] = target;
      }
      project.generator = generatorMetadata(result, { layers: { [layer.id]: "generated" } });
      return { layers: [layer] };
    }
    const layer = addLayer(project, result.kind === "map" ? "Map" : "Tileset", pixels);
    project.generator = generatorMetadata(result, { layers: { [layer.id]: "generated" } });
    return { layers: [layer] };
  }
  if (result.kind === "effect" || result.kind === "ui") {
    const first = result.frames[0]?.pixels || new Array(project.width * project.height).fill(-1);
    const remapped = remapPixels(first, result.palette, project.palette);
    const pixels =
      remapped.length === project.width * project.height
        ? remapped
        : resizePixels(remapped, result.width, result.height, project.width, project.height);
    const layer = addLayer(project, result.kind === "ui" ? "UI states" : "Effect", pixels);
    project.generator = generatorMetadata(result, { layers: { [layer.id]: "generated" } });
    return { layers: [layer] };
  }
  if (result.kind === "reference") {
    const layers = result.layers.map((source) => {
      const layer = addLayer(
        project,
        source.name || "Reference layer",
        remapPixels(source.pixels, result.palette, project.palette),
        {
        opacity: source.opacity,
        blend: source.blend,
      });
      return layer;
    });
    project.generator = generatorMetadata(
      { ...result, template: "reference-image", config: { kind: "reference", template: "reference-image", seed: 1 } },
      { layers: {} },
    );
    return { layers };
  }
  throw new Error(`Cannot apply a ${result.kind} result.`);
}

export function regenerateGeneratorLayer(project, layerId, layerResult) {
  const key = project.generator?.targets?.layers?.[layerId];
  if (!key) throw new Error("This layer is not linked to a generator.");
  const target = project.layers.find((layer) => layer.id === layerId);
  if (!target) throw new Error("The target layer no longer exists.");
  const source = layerResult.layers?.find((layer) => layer.key === key);
  if (!source) throw new Error(`The generator did not return the "${key}" layer.`);
  for (const frame of project.frames) {
    const cel = frame.cels[layerId];
    if (!cel) continue;
    cel.pixels = [...source.pixels];
  }
  target.name = source.name;
  return source;
}

export function bakePuppetToSprite(project) {
  if (project.mode !== "puppet") throw new Error("Only articulated characters can be baked.");
  const baked = bakeCharacterFrames(project.rig, project.frames, project.width, project.height, {
    pixelSnap: project.pixelSnap,
  });
  const layer = makeLayer("Baked animation");
  const next = {
    ...structuredClone(project),
    id: uid(),
    mode: "sprite",
    layers: [layer],
    frames: baked.map((frame, index) => ({
      id: uid(),
      duration: frame.duration,
      tag: frame.tag || "idle",
      pose: frame.pose,
      events: (frame.events || []).length ? frame.events : project.frames[index]?.events || [],
      cels: {
        [layer.id]: {
          ...makeCel(project.width, project.height),
          pixels: frame.pixels,
        },
      },
    })),
  };
  next.generator = project.generator
    ? { ...project.generator, targets: { ...(project.generator.targets || {}), baked: true } }
    : undefined;
  return validateProject(next);
}

export function extractLayerAsProject(project, layerId, { name = "Extracted layer" } = {}) {
  const layer = project.layers.find((entry) => entry.id === layerId);
  if (!layer) throw new Error("The layer no longer exists.");
  const pixels = project.frames[0].cels[layerId].pixels;
  const result = {
    kind: "object",
    template: "extracted-layer",
    width: project.width,
    height: project.height,
    palette: project.palette,
    paletteName: project.paletteName,
    seed: 1,
    layers: [{ key: "extracted", name: layer.name, pixels }],
    composite: pixels,
    config: { kind: "object", template: "extracted-layer", seed: 1 },
  };
  return projectFromObject(result, { name });
}

export function projectFromNodeImage(image, palette, { name = "Node graph output" } = {}) {
  const result = {
    kind: "object",
    template: "node-output",
    width: image.width,
    height: image.height,
    palette: clampPalette(palette),
    paletteName: "Custom",
    seed: 1,
    layers: [{ key: "output", name: "Node output", pixels: image.toArray() }],
    composite: image.toArray(),
    config: { kind: "object", template: "node-output", seed: 1 },
  };
  return projectFromObject(result, { name });
}

export { MAX_LAYERS, clampPalette };