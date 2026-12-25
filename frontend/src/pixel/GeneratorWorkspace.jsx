import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ParameterControls from "./ParameterControls";
import CharacterCompare from "./CharacterCompare";
import CharacterDesignPanel from "./CharacterDesignPanel";
import CharacterLibraryDialog from "./CharacterLibraryDialog";
import CharacterQualityReport from "./CharacterQualityReport";
import { Thumbnail } from "./PixelCanvas";
import ReferenceDialog from "./ReferenceDialog";
import { CHARACTER_DESIGN_SECTIONS, componentForSection, randomizeCharacterComponent } from "./character-engine/variation.js";
import { RESOLUTION_TIERS, resolutionTier } from "./character-engine/detail.js";
import { ANATOMY_KEYS, bakeCustomFrame, bakeDetailPreset } from "./character-engine/profiles.js";
import { configFromDefinition } from "./character-engine/import.js";
import { starterConfig } from "./character-engine/library.js";
import { applyCharacterTraitsToConfig } from "./character-engine/reference.js";
import "./character-studio.css";
import {
  GENERATOR_CATALOG,
  batchLimit,
  completeConfig,
  defaultConfig,
  defaultsFor,
  generateAsync,
  isHumanTemplate,
  randomizeComponentSeed,
  randomizeConfig,
  randomizeParameter,
  regenerateLayer,
  schemaFor,
  validateGeneratorConfig,
} from "./generators/index.js";
import { CREATURE_TEMPLATES } from "./generators/characters/creature.js";
import { planCharacter } from "./generators/characters/index.js";
import { proportionPresetValues } from "./generators/characters/proportions.js";
import { STYLE_PRESETS } from "./generators/core/styles.js";
import { PALETTE_NAMES } from "./generators/core/palettes.js";
import { constraintsForKind } from "./generators/core/constraints.js";
import { createRandom } from "./generators/core/seed.js";
import { nextGeneration } from "./generators/core/genetic.js";
import {
  GenerationHistory,
  generationOperationFromResult,
} from "./generators/core/history.js";
import { projectFromGeneration } from "./generators/apply.js";
import { createGenerationClient } from "./workers/generationClient.js";
import {
  deletePreset,
  exportGeneratorConfig,
  importGeneratorConfig,
  listPresets,
  saveGeneratedAsset,
  savePreset,
} from "./generatorStore.js";
import { download } from "./export.js";
import { renderFrame } from "./render.js";

const WORKSPACE_LABELS = {
  background: "Background Studio",
  object: "Object Studio",
  character: "Character Studio",
  effect: "VFX Studio",
  ui: "UI Studio",
};

const OUTPUT_PRESETS = [
  { id: "native", label: "Native pixel size", width: 0, height: 0 },
  { id: "1920x1080", label: "1920 × 1080 · Wallpaper", width: 1920, height: 1080 },
  { id: "2560x1440", label: "2560 × 1440 · QHD", width: 2560, height: 1440 },
  { id: "3840x2160", label: "3840 × 2160 · 4K", width: 3840, height: 2160 },
  { id: "1080x1080", label: "1080 × 1080 · Square", width: 1080, height: 1080 },
  { id: "1080x1920", label: "1080 × 1920 · Portrait", width: 1080, height: 1920 },
];

const RESOLUTIONS = [64, 128, 240, 320, 480];
// Portrait sizes give the figure more rows than a square of the same width.
const CHARACTER_SIZES = {
  micro: [[16, 16], [16, 24], [24, 24]],
  tiny: [[24, 32], [32, 32], [24, 48], [32, 48], [48, 48]],
  standard: [[48, 64], [64, 64], [64, 96], [96, 96]],
  detailed: [[96, 128], [128, 128], [128, 192], [192, 192]],
  showcase: [[192, 256], [256, 256], [256, 384]],
};
const TIERS = ["basic", "advanced", "expert"];
const PRESET_KEYS = Object.keys(proportionPresetValues("anime-rpg"));

const formatValue = (value) =>
  typeof value === "number" ? String(Math.round(value * 10) / 10) : typeof value === "boolean" ? (value ? "on" : "off") : String(value);

const freshSeed = () => 1 + Math.floor(Math.random() * 4294967294);

// Small sprites are enlarged to a readable size, always by whole pixels.
const previewScale = (result) =>
  result.kind === "background" ? 1 : Math.max(1, Math.min(8, Math.floor(400 / Math.max(result.width, result.height))));

function ResultThumb({ result, scale = 1 }) {
  const project = useMemo(() => {
    try {
      return projectFromGeneration(result, { name: "Preview" });
    } catch {
      return null;
    }
  }, [result]);
  if (!project)
    return <div className="pg-preview-empty">This result cannot be previewed as a project.</div>;
  return (
    <div className="pg-thumb-frame">
      <Thumbnail project={project} scale={scale} />
    </div>
  );
}

function resultThumbnail(result) {
  const project = projectFromGeneration(result, { name: "Preview" });
  const frame = renderFrame(project, 0);
  const target = document.createElement("canvas");
  const scale = Math.max(1, Math.min(4, Math.floor(192 / Math.max(frame.width, frame.height))));
  target.width = frame.width * scale;
  target.height = frame.height * scale;
  const ctx = target.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(frame, 0, 0, target.width, target.height);
  return target.toDataURL("image/png");
}

function VariantCard({ variant, active, onSelect, selected, onToggleSelect }) {
  return (
    <div className={`pg-variant ${active ? "active" : ""} ${selected ? "selected" : ""}`}>
      <button
        type="button"
        className="pg-variant-preview"
        onClick={() => onSelect(variant)}
        aria-label={`Use variant ${variant.index + 1}`}
      >
        <ResultThumb result={variant.result} />
      </button>
      <div className="pg-variant-meta">
        <span>#{String(variant.index + 1).padStart(2, "0")}</span>
        <label>
          <input
            type="checkbox"
            checked={selected}
            onChange={() => onToggleSelect(variant.index)}
            aria-label={`Select variant ${variant.index + 1} for breeding`}
          />
          pick
        </label>
      </div>
    </div>
  );
}

// A character definition is the exported design document, not a preset file.
function characterDefinitionFrom(text) {
  try {
    const data = JSON.parse(text);
    return data?.identity && data?.anatomy && data?.version ? data : null;
  } catch {
    return null;
  }
}

export default function GeneratorWorkspace({
  kind,
  project,
  notify,
  onOpenProject,
  onApplyResult,
  initialConfig = null,
}) {
  const catalog = GENERATOR_CATALOG.find((entry) => entry.kind === kind) || GENERATOR_CATALOG[0];
  const [config, setConfig] = useState(() => {
    if (initialConfig) {
      try {
        return completeConfig(initialConfig, kind);
      } catch {
        // Fall through to defaults.
      }
    }
    return defaultConfig(kind, catalog.templates[0].id, {
      width: kind === "background" ? 256 : kind === "character" ? 128 : 64,
      height: kind === "background" ? 144 : kind === "ui" ? 24 : kind === "character" ? 128 : 64,
      palette: "Storybook",
      style: "16-bit-rpg",
    });
  });
  const [templateId, setTemplateId] = useState(config.template);
  const [tier, setTier] = useState("basic");
  const [aspectLocked, setAspectLocked] = useState(false);
  const [aspectRatio, setAspectRatio] = useState(config.width / config.height);
  const [result, setResult] = useState(null);
  const [variants, setVariants] = useState([]);
  const [selectedVariants, setSelectedVariants] = useState([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState("");
  const [error, setError] = useState("");
  const [category, setCategory] = useState("all");
  const [autoPreview, setAutoPreview] = useState(kind !== "background");
  const [dialog, setDialog] = useState(null);
  const [presetName, setPresetName] = useState("");
  const [presets, setPresets] = useState([]);
  const [assetName, setAssetName] = useState("");
  const [historyList, setHistoryList] = useState([]);
  const [designSection, setDesignSection] = useState("identity");
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [constraints, setConstraints] = useState(() =>
    constraintsForKind(kind === "character" ? "character" : "object"),
  );
  const [client] = useState(() => createGenerationClient());
  const history = useRef(new GenerationHistory(30));
  const importInput = useRef(null);
  const requestId = useRef(0);
  const busyRef = useRef(false);

  const schema = useMemo(
    () => schemaFor(kind, templateId),
    [kind, templateId],
  );
  const defaults = useMemo(
    () => defaultsFor(kind, templateId),
    [kind, templateId],
  );
  const templateMeta = useMemo(
    () =>
      kind === "character"
        ? [...catalog.templates, ...CREATURE_TEMPLATES.map((entry) => ({
            id: entry.id,
            name: entry.name,
            description: entry.description,
          }))]
        : catalog.templates,
    [catalog, kind],
  );
  const currentTemplate =
    templateMeta.find((entry) => entry.id === templateId) || templateMeta[0];
  const isCreatureTemplate = CREATURE_TEMPLATES.some((entry) => entry.id === templateId);
  const isHumanCharacter = kind === "character" && !isCreatureTemplate;

  const refreshPresets = useCallback(() => {
    listPresets(kind)
      .then(setPresets)
      .catch(() => setPresets([]));
  }, [kind]);

  useEffect(() => {
    refreshPresets();
    return () => {
      client.terminate();
    };
  }, [client, refreshPresets]);

  function applyTemplate(id) {
    const next = defaultConfig(kind, id, {
      width: config.width,
      height: config.height,
      palette: config.palette,
      style: config.style,
      colorMode: config.colorMode,
      seed: config.seed,
      transparent: config.transparent,
      export: config.export,
    });
    setAspectRatio(next.width / next.height);
    if (kind === "ui") {
      next.width = config.width;
      next.height = config.height;
      next.params.width = config.width;
      next.params.height = config.height;
    }
    setTemplateId(id);
    setConfig(next);
    setResult(null);
    setVariants([]);
    setSelectedVariants([]);
    setError("");
    setAssetName("");
  }

  // Every way of loading settings ends here. Variants belong to the design they
  // were drawn from, so they do not outlive it.
  function openSettings(raw) {
    const next = completeConfig(raw, kind);
    setTemplateId(next.template);
    setConfig(next);
    setAspectRatio(next.width / next.height);
    setResult(null);
    setVariants([]);
    setSelectedVariants([]);
    setError("");
  }

  // Colors taken from a reference image win over a palette name, so choosing a
  // palette lets go of them.
  function choosePalette(name) {
    setConfig((previous) => ({ ...previous, palette: name, customPalette: undefined, referencePalette: undefined }));
  }

  function updateValue(key, value) {
    setConfig((previous) => ({
      ...previous,
      [key]: value,
      params:
        kind === "ui" && (key === "width" || key === "height")
          ? { ...previous.params, [key]: value }
          : previous.params,
    }));
  }

  function changeDimension(key, raw) {
    const value = Math.max(8, Math.min(512, Math.round(Number(raw) || 8)));
    setConfig((previous) => {
      const next = { ...previous, [key]: value };
      if (aspectLocked) {
        if (key === "width")
          next.height = Math.max(8, Math.min(512, Math.round(value / aspectRatio)));
        else next.width = Math.max(8, Math.min(512, Math.round(value * aspectRatio)));
      }
      if (kind === "ui")
        next.params = { ...previous.params, width: next.width, height: next.height };
      return next;
    });
    if (!aspectLocked)
      setAspectRatio(
        key === "width" ? value / config.height : config.width / value,
      );
  }

  function updateParam(key, value) {
    if (isHumanCharacter && key === "archetype" && value !== config.params.archetype) {
      applyTemplate(`character-${value}`);
      setDesignSection("identity");
      return;
    }
    if (isHumanCharacter && key === "proportionPreset" && value !== "custom") {
      const preset = proportionPresetValues(value);
      setConfig((previous) => ({
        ...previous,
        params: { ...previous.params, ...(preset || {}), proportionPreset: value },
      }));
      return;
    }
    if (isHumanCharacter && key === "bodyFrame" && value === "custom") {
      // Switching to custom hands the current shape to the sliders instead of
      // snapping back to whatever they said before the profile was applied.
      setConfig((previous) => ({
        ...previous,
        params: { ...bakeCustomFrame(previous.params), proportionPreset: "custom" },
      }));
      return;
    }
    if (isHumanCharacter && key === "detailPreset" && value === "custom") {
      // The same for detail: the sliders take over what the preset asked for.
      setConfig((previous) => ({ ...previous, params: bakeDetailPreset(previous.params, { locked: previous.locked }) }));
      return;
    }
    if (isHumanCharacter && PRESET_KEYS.includes(key) && config.params.proportionPreset !== "custom") {
      setConfig((previous) => ({
        ...previous,
        params: { ...previous.params, [key]: value, proportionPreset: "custom" },
      }));
      return;
    }
    setConfig((previous) => ({
      ...previous,
      ...(kind === "ui" && (key === "width" || key === "height")
        ? { [key]: value }
        : {}),
      params: { ...previous.params, [key]: value },
    }));
  }

  function toggleLock(key) {
    setConfig((previous) => ({
      ...previous,
      locked: previous.locked.includes(key)
        ? previous.locked.filter((entry) => entry !== key)
        : [...previous.locked, key],
    }));
  }

  function setVariation(key, range) {
    setConfig((previous) => ({
      ...previous,
      variations: { ...previous.variations, [key]: range },
    }));
  }

  function resetToProfile() {
    const name = config.params.proportionPreset === "custom" ? defaults.proportionPreset : config.params.proportionPreset;
    const measurements = proportionPresetValues(name) || {};
    const target = {
      ...Object.fromEntries(ANATOMY_KEYS.map((key) => [key, defaults[key]])),
      ...measurements,
      proportionPreset: name,
      bodyFrame: config.params.bodyFrame === "custom" ? defaults.bodyFrame : config.params.bodyFrame,
    };
    setConfig((previous) => ({
      ...previous,
      params: {
        ...previous.params,
        ...Object.fromEntries(Object.entries(target).filter(([key]) => !previous.locked.includes(key))),
      },
    }));
    notify(`Anatomy returned to the ${name} profile.`);
  }

  function resetSection(keys, label) {
    setConfig((previous) => ({
      ...previous,
      params: {
        ...previous.params,
        ...Object.fromEntries(
          keys.filter((key) => key !== "archetype" && !previous.locked.includes(key)).map((key) => [key, defaults[key]]),
        ),
      },
    }));
    notify(`${label} returned to the template defaults. Locked parameters were kept.`);
  }

  function resetParam(key) {
    if (isHumanCharacter && key === "proportionPreset") {
      updateParam(key, defaults[key]);
      return;
    }
    setConfig((previous) => ({
      ...previous,
      params: { ...previous.params, [key]: defaults[key] },
    }));
  }

  function randomizeParam(key) {
    try {
      setConfig(randomizeParameter(config, key, { seed: freshSeed() }));
    } catch (problem) {
      notify(problem.message, true);
    }
  }

  function randomizeAll() {
    try {
      setConfig(randomizeConfig(config, { seed: freshSeed(), newSeed: true }));
      setVariants([]);
    } catch (problem) {
      notify(problem.message, true);
    }
  }

  function randomizeSection(section) {
    try {
      // The roll gets its own seed. The master seed stays, so everything
      // outside this section is drawn exactly as before.
      const seed = freshSeed();
      const component = componentForSection(section) || section;
      setConfig((previous) =>
        randomizeCharacterComponent(previous, schema, component, {
          seed,
          strength: previous.variationStrength,
        }),
      );
      notify(`${section[0].toUpperCase()}${section.slice(1)} regenerated. Locked parameters were preserved.`);
    } catch (problem) {
      notify(problem.message, true);
    }
  }

  function loadStarter(entry) {
    try {
      const next = starterConfig(entry, {
        width: config.width,
        height: config.height,
        palette: entry.palette,
        style: entry.style,
      });
      setTemplateId(next.template);
      setConfig(next);
      setAspectRatio(next.width / next.height);
      setResult(null);
      setVariants([]);
      setSelectedVariants([]);
      setAssetName(entry.name);
      setLibraryOpen(false);
      setDesignSection("identity");
      setError("");
      notify(`Loaded starter "${entry.name}". Generate to see the editable rig.`);
    } catch (problem) {
      notify(problem.message, true);
    }
  }

  function applyCharacterReference(extraction) {
    try {
      setConfig((previous) => {
        const next = applyCharacterTraitsToConfig(previous, extraction);
        return { ...next, palette: "Custom reference" };
      });
      setDialog(null);
      setDesignSection("identity");
      notify("Reference traits applied. Every extracted value remains editable.");
    } catch (problem) {
      notify(problem.message, true);
    }
  }

  function applyCharacterView(view) {
    setConfig((previous) => ({
      ...previous,
      params: { ...previous.params, view },
    }));
  }

  // One choice from the comparison view: parameters, an art style or a size.
  function applyComparison({ params = null, style = null, width = null, height = null }) {
    if (width && height) setCanvasSize(width, height);
    if (style) updateValue("style", style);
    for (const [key, value] of Object.entries(params || {})) updateParam(key, value);
  }

  // Opens the section, tier and group a control lives in and moves there.
  function showControl(key) {
    const descriptor = schema.find((entry) => entry.key === key);
    const section = CHARACTER_DESIGN_SECTIONS.find((entry) => entry.keys?.includes(key) || entry.groups.includes(descriptor?.group));
    if (!descriptor || !section) return;
    setDesignSection(section.id);
    setTier((previous) => TIERS[Math.max(TIERS.indexOf(previous), TIERS.indexOf(descriptor.tier || "basic"))]);
    // The control only exists once the new section has been rendered.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const control = document.querySelector(`[data-parameter="${key}"]`);
      if (!control) return;
      const group = control.closest("details");
      if (group) group.open = true;
      control.scrollIntoView({ block: "center" });
      control.querySelector("select, input")?.focus({ preventScroll: true });
    }));
  }

  function exportCharacterDefinition() {
    if (!result?.definition) return;
    download(
      new Blob([JSON.stringify(result.definition, null, 2)], { type: "application/json" }),
      `${result.definition.name?.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "character"}-definition.json`,
    );
  }

  const executeGeneration = useCallback(
    async (currentConfig, mode = "single") => {
      if (busyRef.current) client.cancel();
      busyRef.current = true;
      const id = ++requestId.current;
      setBusy(true);
      setError("");
      setProgress(0);
      setStage("preparing");
      try {
        const current = validateGeneratorConfig(currentConfig);
        if (mode === "batch") {
          const count = Math.min(
            batchLimit(kind, current.width, current.height),
            current.batch || 4,
          );
          const generated = await client.run(
            { type: "batch", config: current, count },
            {
              onProgress: (event) => {
                if (id !== requestId.current) return;
                setProgress(event.progress || 0);
                setStage(event.stage || "generating");
              },
            },
          );
          if (id !== requestId.current) return;
          setVariants(generated);
          setSelectedVariants([]);
          setAutoPreview(false);
          if (generated[0]) {
            setResult(generated[0].result);
            setConfig(generated[0].config);
          }
          notify(`${generated.length} variants generated.`);
        } else {
          const generated = await client.run(
            { type: "single", config: current },
            {
              onProgress: (event) => {
                if (id !== requestId.current) return;
                setProgress(event.progress || 0);
                setStage(event.stage || "generating");
              },
            },
          );
          if (id !== requestId.current) return;
          setResult(generated);
          const entry = history.current.push({
            ...generationOperationFromResult(generated, {
              outputRef: generated.kind,
            }),
            parameters: current,
          });
          setHistoryList(history.current.list());
          setAssetName(
            (previous) =>
              previous || `${generated.template || current.template} ${entry.seed}`,
          );
        }
      } catch (problem) {
        if (!problem?.cancelled && id === requestId.current)
          setError(problem.message || "Generation failed.");
      } finally {
        if (id === requestId.current) {
          busyRef.current = false;
          setBusy(false);
          setProgress(0);
          setStage("");
        }
      }
    },
    [client, kind, notify],
  );

  const run = useCallback(
    (mode = "single") => executeGeneration(config, mode),
    [config, executeGeneration],
  );

  useEffect(() => {
    if (!autoPreview || !config) return;
    const timer = setTimeout(() => {
      void executeGeneration(config, "single");
    }, 900);
    return () => clearTimeout(timer);
  }, [autoPreview, config, executeGeneration]);

  async function breedSelected() {
    if (!selectedVariants.length) {
      notify("Select at least one variant to breed from.", true);
      return;
    }
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setAutoPreview(false);
    setError("");
    setProgress(0);
    setStage("breeding");
    try {
      const population = variants.map((variant) => ({
        ...variant,
        fitness: selectedVariants.includes(variant.index) ? 1 : 0.1,
      }));
      const rng = createRandom(config.seed, "genetic-breeding");
      const children = nextGeneration(population, schema, {
        size: Math.min(
          batchLimit(kind, config.width, config.height),
          Math.max(2, config.batch || 4),
        ),
        crossoverRate: 0.7,
        mutationRate: 0.3,
        mutationStrength: config.variationStrength,
        locked: config.locked,
        rng,
      });
      const bred = [];
      for (let index = 0; index < children.length; index++) {
        if (!children[index]?.config) continue;
        const childConfig = validateGeneratorConfig(children[index].config);
        setProgress(index / children.length);
        setStage(`child ${index + 1}/${children.length}`);
        const generated = await client.run({ type: "single", config: childConfig });
        bred.push({
          index,
          seed: childConfig.seed,
          config: childConfig,
          result: generated,
        });
      }
      if (!bred.length) throw new Error("The breeding pass produced no viable children.");
      setVariants(bred);
      setSelectedVariants([]);
      setResult(bred[0].result);
      setConfig(bred[0].config);
      notify(`Bred ${bred.length} new variants from your selection.`);
    } catch (problem) {
      if (!problem?.cancelled) setError(problem.message || "Breeding failed.");
    } finally {
      busyRef.current = false;
      setBusy(false);
      setProgress(0);
      setStage("");
    }
  }

  function setOutputPreset(id) {
    const preset = OUTPUT_PRESETS.find((entry) => entry.id === id);
    if (!preset) return;
    if (!preset.width) {
      setConfig((previous) => ({
        ...previous,
        export: { ...(previous.export || {}), preset: id },
      }));
      return;
    }
    const resolution = Math.max(64, Math.min(480, config.width || 256));
    const width = Math.round((resolution * preset.width) / preset.width);
    const height = Math.round((resolution * preset.height) / preset.width);
    setAspectRatio(width / height);
    setConfig((previous) => ({
      ...previous,
      width,
      height,
      params:
        kind === "ui"
          ? { ...previous.params, width, height }
          : previous.params,
      export: {
        ...(previous.export || {}),
        preset: id,
        targetWidth: preset.width,
        targetHeight: preset.height,
        scale: Math.max(1, Math.round(preset.width / width)),
        format: previous.export?.format || "png",
        dpi: previous.export?.dpi || 0,
      },
    }));
  }

  function setResolution(resolution) {
    const ratio = (config.height || 9) / (config.width || 16);
    const width = Math.max(16, Math.min(512, resolution));
    setCanvasSize(width, Math.max(16, Math.min(512, Math.round(width * ratio))));
  }

  function setCanvasSize(width, height) {
    setAspectRatio(width / height);
    setConfig((previous) => ({
      ...previous,
      width,
      height,
      params:
        kind === "ui"
          ? { ...previous.params, width, height }
          : previous.params,
      export: {
        ...(previous.export || {}),
        scale: Math.max(1, Math.round((previous.export?.targetWidth || width) / width)),
      },
    }));
  }

  async function regenerateResultLayer(layer) {
    setBusy(true);
    setError("");
    try {
      if (result.kind === "background") {
        const layerResult = regenerateLayer(validateGeneratorConfig(config), layer.key);
        setResult((previous) => ({
          ...previous,
          layers: previous.layers.map((entry) =>
            entry.key === layer.key ? { ...entry, ...layerResult } : entry,
          ),
        }));
        notify(`Regenerated "${layer.name}".`);
      } else if (result.kind === "object") {
        const nextConfig = randomizeComponentSeed(
          validateGeneratorConfig(config),
          layer.key,
        );
        const generated = await generateAsync(nextConfig);
        setConfig(nextConfig);
        setResult(generated);
        notify(`Rerolled "${layer.name}".`);
      }
    } catch (problem) {
      setError(problem.message);
    } finally {
      setBusy(false);
    }
  }

  function openAsProject() {
    if (!result) return;
    try {
      const next = projectFromGeneration(result, {
        name: assetName || `${result.template} ${result.seed}`,
      });
      onOpenProject(next, `${result.kind} opened as an editable project.`);
    } catch (problem) {
      notify(problem.message, true);
    }
  }

  function applyToCurrent() {
    if (!result) return;
    try {
      onApplyResult(result);
      notify("Generated artwork added. Undo is available.");
    } catch (problem) {
      notify(problem.message, true);
    }
  }

  async function saveToLibrary() {
    if (!result) return;
    try {
      const thumbnail = resultThumbnail(result);
      await saveGeneratedAsset({
        name:
          assetName ||
          `${result.template || kind} ${result.seed}`,
        kind: result.kind,
        generator: result.template,
        generatorVersion: result.engineVersion,
        seed: result.seed,
        style: result.style,
        palette: result.paletteName,
        config,
        thumbnail,
        tags: [kind, result.template, result.style].filter(Boolean),
      });
      notify("Saved to your generated asset library.");
    } catch (problem) {
      notify(problem.message, true);
    }
  }

  async function saveCurrentPreset() {
    if (!presetName.trim()) {
      notify("Give this preset a name first.", true);
      return;
    }
    try {
      await savePreset({
        name: presetName.trim(),
        kind,
        template: templateId,
        config,
      });
      setPresetName("");
      refreshPresets();
      notify("Generator preset saved.");
    } catch (problem) {
      notify(problem.message, true);
    }
  }

  function loadPreset(preset) {
    try {
      openSettings(preset.config);
      setAutoPreview(false);
      notify(`Loaded preset "${preset.name}".`);
    } catch (problem) {
      notify(problem.message, true);
    }
  }

  function importPresetFile(event) {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    file
      .text()
      .then((text) => {
        const definition = kind === "character" ? characterDefinitionFrom(text) : null;
        if (definition) {
          openSettings(configFromDefinition(definition, config));
          setPresetName(definition.name || "");
          notify("Character definition imported.");
          return;
        }
        const { name, config: imported } = importGeneratorConfig(text);
        openSettings(imported);
        setPresetName(name);
        notify("Generator preset imported.");
      })
      .catch((problem) => notify(problem.message, true));
  }

  function exportPreset() {
    download(
      new Blob([exportGeneratorConfig(config, presetName || templateId)], {
        type: "application/json",
      }),
      `${templateId}-preset.json`,
    );
  }

  function restoreHistory(entry) {
    if (!entry?.parameters) return;
    try {
      openSettings(entry.parameters);
      notify("Generation parameters restored. Press Generate to rebuild.");
    } catch (problem) {
      notify(problem.message, true);
    }
  }

  const lockedCount = config.locked?.length || 0;
  // Older presets can carry reference colors next to the name of a palette. The
  // colors win, so the menu has to say so, or that palette could not be chosen.
  const paletteChoice = config.customPalette?.length || config.referencePalette?.length ? "Custom reference" : config.palette;
  const isCharacter = kind === "character";
  const compareVariants = useMemo(
    () => variants.filter((variant) => selectedVariants.includes(variant.index)).slice(0, 2),
    [variants, selectedVariants],
  );
  const compareDifferences = useMemo(() => {
    if (compareVariants.length !== 2) return [];
    // Compare what was drawn, not only what was typed: two designs with equal
    // sliders still differ when their profiles do.
    const [left, right] = compareVariants.map(({ config: entry }) =>
      isHumanTemplate(entry.kind, entry.template) ? planCharacter(entry).effective : entry.params || {},
    );
    return schema
      .filter(({ key }) => JSON.stringify(left[key]) !== JSON.stringify(right[key]))
      .map(({ key, label }) => ({ key, label, values: [left[key], right[key]].map(formatValue) }));
  }, [compareVariants, schema]);
  const constraintList = constraints.length ? constraints : constraintsForKind(kind === "character" ? "character" : "object");
  const categoryOptions = useMemo(
    () => [...new Set(catalog.templates.map((entry) => entry.category).filter(Boolean))],
    [catalog],
  );

  return (
    <div className={`pg-studio pg-studio-${kind}`}>
      <aside className="pg-left">
        <div className="pg-panel-heading">
          <div>
            <span className="pg-eyebrow">GENERATOR / {kind.toUpperCase()}</span>
            <h2>{WORKSPACE_LABELS[kind] || "Generator Studio"}</h2>
          </div>
          <button
            type="button"
            className="pg-icon"
            title="Randomize all unlocked parameters"
            onClick={randomizeAll}
          >
            ⚄
          </button>
        </div>
        <div className="pg-template-browser">
          {kind === "object" && (
            <label>
              Category
              <select
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value);
                  const first = templateMeta.find(
                    (entry) =>
                      e.target.value === "all" || entry.category === e.target.value,
                  );
                  if (first && (e.target.value === "all" || first.category === e.target.value))
                    applyTemplate(first.id);
                }}
              >
                <option value="all">All categories</option>
                {categoryOptions.map((entry) => (
                  <option key={entry} value={entry}>
                    {entry}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            Template
            <select
              value={templateId}
              onChange={(e) => applyTemplate(e.target.value)}
            >
              {(kind === "object"
                ? [...new Set(templateMeta.map((entry) => entry.category))].map((groupName) => (
                    <optgroup key={groupName} label={groupName}>
                      {templateMeta
                        .filter((entry) => entry.category === groupName)
                        .map((entry) => (
                          <option key={entry.id} value={entry.id}>
                            {entry.name}
                          </option>
                        ))}
                    </optgroup>
                  ))
                : templateMeta.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.name}
                    </option>
                  ))
              )}
            </select>
          </label>
          <p className="pg-template-description">{currentTemplate?.description}</p>
          {isHumanCharacter && (
            <button
              type="button"
              className="pg-starter-library-button"
              onClick={() => setLibraryOpen(true)}
            >
              ▤ Browse 110 starter characters
            </button>
          )}
          {kind === "character" && (
            <p className="pg-note">
              Humanoid and creature templates are both available. Creature rigs use
              the same editable part system.
            </p>
          )}
        </div>
        <div className="pg-seed-block">
          <label>
            Master seed
            <div className="pg-seed-row">
              <input
                type="number"
                min={0}
                max={4294967295}
                value={config.seed}
                onChange={(e) => updateValue("seed", Number(e.target.value) || 0)}
              />
              <button
                type="button"
                title="Randomize seed"
                onClick={() => updateValue("seed", Math.floor(Math.random() * 4294967295))}
              >
                ⚄
              </button>
            </div>
          </label>
          <label>
            Batch variants
            <input
              type="number"
              min={1}
              max={batchLimit(kind, config.width, config.height)}
              value={config.batch}
              onChange={(e) => updateValue("batch", Math.max(1, Number(e.target.value) || 1))}
            />
          </label>
          <label className="pg-range-label">
            Variation strength <span>{config.variationStrength}%</span>
            <input
              type="range"
              min={0}
              max={100}
              value={config.variationStrength}
              onChange={(e) => updateValue("variationStrength", Number(e.target.value))}
            />
          </label>
          <p className="pg-small">
            {lockedCount} locked parameter{lockedCount === 1 ? "" : "s"} · batch max{" "}
            {batchLimit(kind, config.width, config.height)}
          </p>
        </div>
        <div className="pg-tier-tabs" role="tablist" aria-label="Parameter detail">
          {TIERS.map((entry) => (
            <button
              type="button"
              key={entry}
              role="tab"
              aria-selected={tier === entry}
              className={tier === entry ? "active" : ""}
              onClick={() => setTier(entry)}
            >
              {entry}
            </button>
          ))}
        </div>
        {isHumanCharacter ? (
          <CharacterDesignPanel
            schema={schema}
            config={config}
            tier={tier}
            section={designSection}
            onSectionChange={setDesignSection}
            onChange={updateParam}
            onStyle={(style) => updateValue("style", style)}
            onLock={toggleLock}
            onRandomize={randomizeParam}
            onReset={resetParam}
            onVariation={setVariation}
            onRandomizeSection={randomizeSection}
            onOpenLibrary={() => setLibraryOpen(true)}
            onApplyArchetype={(archetype) => applyTemplate(`character-${archetype}`)}
            onResetProfile={resetToProfile}
            onResetSection={resetSection}
          />
        ) : (
          <ParameterControls
            schema={schema}
            values={config.params}
            locked={config.locked}
            variations={config.variations}
            onChange={updateParam}
            onLock={toggleLock}
            onRandomize={randomizeParam}
            onReset={resetParam}
            onVariation={setVariation}
            tier={tier}
          />
        )}
        {tier !== "basic" && (
          <details className="pg-constraints">
            <summary>Constraints</summary>
            {constraintList.map((constraint) => (
              <label className="pg-check" key={constraint.type}>
                <input
                  type="checkbox"
                  checked={
                    constraints.find((entry) => entry.type === constraint.type)?.enabled ??
                    constraint.enabled
                  }
                  onChange={(e) => {
                    const exists = constraints.some(
                      (entry) => entry.type === constraint.type,
                    );
                    const next = exists
                      ? constraints.map((entry) =>
                          entry.type === constraint.type
                            ? { ...entry, enabled: e.target.checked }
                            : entry,
                        )
                      : [
                          ...constraintList,
                          { ...constraint, enabled: e.target.checked },
                        ];
                    setConstraints(next);
                    updateValue("constraints", next);
                  }}
                />
                {constraint.type} ({constraint.severity})
              </label>
            ))}
          </details>
        )}
      </aside>

      <section className="pg-center">
        <div className="pg-toolbar">
          <div className="pg-toolbar-status">
            <span className={`pg-status-dot ${busy ? "busy" : result ? "ready" : ""}`} />
            {busy ? `${stage || "Generating"} · ${Math.round(progress * 100)}%` : result ? "Preview ready" : "Ready to generate"}
          </div>
          <div className="pg-toolbar-actions">
            <label className="pg-inline-check">
              <input
                type="checkbox"
                checked={autoPreview}
                onChange={(e) => setAutoPreview(e.target.checked)}
              />
              Live preview
            </label>
            <button type="button" onClick={() => void run("single")} disabled={busy}>
              ⟳ Generate
            </button>
            <button
              type="button"
              className="pg-primary"
              onClick={() => void run("batch")}
              disabled={busy || config.batch <= 1}
            >
              ▦ Generate {config.batch} variants
            </button>
            {busy && (
              <button
                type="button"
                className="pg-danger"
                onClick={() => client.cancel()}
              >
                × Cancel
              </button>
            )}
          </div>
        </div>
        {busy && (
          <div className="pg-progress" role="progressbar" aria-valuenow={Math.round(progress * 100)}>
            <span style={{ width: `${Math.max(2, progress * 100)}%` }} />
          </div>
        )}
        {error && <p className="pg-error" role="alert">{error}</p>}
        <div className="pg-preview-stage">
          {result ? (
            <>
              <ResultThumb result={result} scale={previewScale(result)} />
              <div className="pg-preview-meta">
                <span>
                  {result.width} × {result.height} px
                </span>
                <span>Seed {result.seed}</span>
                <span>{result.palette?.length || 0} colors</span>
                <span>{result.style || config.style}</span>
                {isHumanCharacter && <span>{resolutionTier(result.width, result.height).label} size</span>}
              </div>
              {isHumanCharacter && (
                <div className="pg-character-view-switch">
                  {["front", "side", "back"].map((view) => (
                    <button
                      key={view}
                      type="button"
                      className={config.params.view === view ? "active" : ""}
                      onClick={() => applyCharacterView(view)}
                    >
                      {view[0].toUpperCase() + view.slice(1)}
                    </button>
                  ))}
                  <span>{config.params.proportionPreset || "anime-rpg"} · {Number(result.layout?.bodyHeads || config.params.headBodyRatio).toFixed(1)} heads</span>
                </div>
              )}
            </>
          ) : (
            <div className="pg-preview-empty">
              <strong>Nothing generated yet</strong>
              <p>Choose a template and press Generate. Your canvas stays usable while the worker runs.</p>
            </div>
          )}
        </div>
        {isHumanCharacter && <CharacterCompare config={config} onApply={applyComparison} />}
        {isHumanCharacter && result?.quality && (
          <CharacterQualityReport
            quality={result.quality}
            result={result}
            controlLabel={(key) => schema.find((descriptor) => descriptor.key === key)?.label}
            onShowControl={showControl}
          />
        )}
        {result && (
          <div className="pg-result-lists">
            <details open>
              <summary>
                {result.kind === "background"
                  ? `Layers (${result.layers.length})`
                  : result.kind === "object"
                    ? `Components (${result.layers.length})`
                    : `Rig parts (${result.rig?.length || 0})`}
              </summary>
              <div className="pg-layer-list">
                {result.layers?.map((layer) => (
                  <div className="pg-layer-row" key={layer.key}>
                    <span>{layer.name}</span>
                    <small>
                      {layer.ratio ? `${layer.ratio}× parallax` : ""}
                      {layer.bounds && !layer.bounds.empty
                        ? ` · ${layer.bounds.width}×${layer.bounds.height}`
                        : ""}
                    </small>
                    {result.kind === "background" || result.kind === "object" ? (
                      <button
                        type="button"
                        onClick={() => void regenerateResultLayer(layer)}
                        disabled={busy}
                      >
                        {result.kind === "background" ? "Regenerate layer" : "Reroll part"}
                      </button>
                    ) : null}
                  </div>
                ))}
                {result.rig?.map((part) => (
                  <div className="pg-layer-row" key={part.id}>
                    <span>{part.name}</span>
                    <small>
                      {part.width}×{part.height} · {part.id}
                    </small>
                  </div>
                ))}
              </div>
            </details>
            {(result.warnings?.length > 0 ||
              result.constraintReport?.issues?.length > 0 ||
              result.issues?.length > 0) && (
              <details open>
                <summary>Validation</summary>
                <ul className="pg-issues">
                  {[...(result.warnings || []).map((warning) => ({
                    level: "warning",
                    message: `"${warning.a}" and "${warning.b}" overlap.`,
                  })),
                  ...(result.constraintReport?.issues || []),
                  ...(result.issues || []).map((message) => ({
                    level: "error",
                    message,
                  }))].map((issue, index) => (
                    <li key={`${issue.message}-${index}`} className={issue.severity || issue.level}>
                      {issue.message}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        )}
        {variants.length > 0 && (
          <div className="pg-variants">
            <div className="pg-section-heading">
              <h3>Variant gallery</h3>
              <div className="pg-variant-actions">
                <span>
                  {selectedVariants.length} selected · click a card to continue with it
                </span>
                {isHumanCharacter && (
                  <button
                    type="button"
                    onClick={() => setCompareOpen((value) => !value)}
                    disabled={selectedVariants.length < 2}
                    title="Compare two selected variants side by side"
                  >
                    ⇆ Compare selected
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void breedSelected()}
                  disabled={busy || !selectedVariants.length}
                >
                  ⚘ Breed selected
                </button>
              </div>
            </div>
            <div className="pg-variant-grid">
              {variants.map((variant) => (
                <VariantCard
                  key={`${variant.index}-${variant.seed}`}
                  variant={variant}
                  active={result === variant.result}
                  selected={selectedVariants.includes(variant.index)}
                  onSelect={(entry) => {
                    setConfig(entry.config);
                    setResult(entry.result);
                  }}
                  onToggleSelect={(index) =>
                    setSelectedVariants((previous) =>
                      previous.includes(index)
                        ? previous.filter((entry) => entry !== index)
                        : [...previous, index],
                    )
                  }
                />
              ))}
            </div>
            {compareOpen && compareVariants.length === 2 && (
              <div className="pg-character-compare">
                <div className="pg-section-heading">
                  <h3>Side-by-side comparison</h3>
                  <span>
                    {compareDifferences.length} drawn value
                    {compareDifferences.length === 1 ? " differs" : "s differ"}
                  </span>
                </div>
                <div className="pg-character-compare-grid">
                  {compareVariants.map((variant) => (
                    <article key={variant.index}>
                      <ResultThumb result={variant.result} scale={2} />
                      <strong>Variant #{variant.index + 1}</strong>
                      <small>
                        seed {variant.seed} · {variant.result.quality?.overall ?? "—"}/100
                      </small>
                      <p>
                        {variant.config.params.hairstyle} · {variant.config.params.topStyle} ·{" "}
                        {variant.config.params.proportionPreset}
                      </p>
                    </article>
                  ))}
                </div>
                {compareDifferences.length > 0 && (
                  <ul className="pg-character-diff-list">
                    {compareDifferences.map((entry) => (
                      <li key={entry.key}>
                        <strong>{entry.label}</strong>
                        <span>{entry.values[0]}</span>
                        <span>{entry.values[1]}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      <aside className="pg-right">
        <section className="pg-panel">
          <div className="pg-panel-heading">
            <div>
              <span className="pg-eyebrow">OUTPUT</span>
              <h3>Canvas & color</h3>
            </div>
          </div>
          <label>
            Output preset
            <select
              value={config.export?.preset || "native"}
              onChange={(e) => setOutputPreset(e.target.value)}
            >
              {OUTPUT_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.label}
                </option>
              ))}
            </select>
          </label>
          {!isHumanCharacter && (
            <label>
              Native pixel resolution
              <select
                value={RESOLUTIONS.includes(config.width) ? config.width : "custom"}
                onChange={(e) => {
                  if (e.target.value !== "custom")
                    setResolution(Number(e.target.value));
                }}
              >
                {RESOLUTIONS.map((value) => (
                  <option key={value} value={value}>
                    {value} px
                  </option>
                ))}
                <option value="custom">Custom</option>
              </select>
            </label>
          )}
          {isHumanCharacter && (
            <div className="pg-character-resolutions" role="group" aria-label="Native pixel resolution">
              <span>Native pixel resolution</span>
              {RESOLUTION_TIERS.map(({ id, label }) => (
                <div key={id}>
                  <small>{label}</small>
                  <div>
                    {CHARACTER_SIZES[id].map(([width, height]) => (
                      <button
                        key={`${width}x${height}`}
                        type="button"
                        className={config.width === width && config.height === height ? "active" : ""}
                        aria-pressed={config.width === width && config.height === height}
                        onClick={() => setCanvasSize(width, height)}
                      >
                        {width}×{height}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
              <p className="pg-small">
                {resolutionTier(config.width, config.height).label}: {resolutionTier(config.width, config.height).summary}.
              </p>
            </div>
          )}
          <div className="pg-form-row">
            <label>
              Width
              <input
                type="number"
                min={8}
                max={512}
                value={config.width}
                onChange={(e) => changeDimension("width", e.target.value)}
              />
            </label>
            <label>
              Height
              <input
                type="number"
                min={8}
                max={512}
                value={config.height}
                onChange={(e) => changeDimension("height", e.target.value)}
              />
            </label>
          </div>
          <label className="pg-check">
            <input
              type="checkbox"
              checked={aspectLocked}
              onChange={(e) => {
                setAspectLocked(e.target.checked);
                if (e.target.checked)
                  setAspectRatio(config.width / config.height);
              }}
            />
            Lock aspect ratio
          </label>
          <label>
            Palette
            <select value={paletteChoice} onChange={(e) => choosePalette(e.target.value)}>
              {!PALETTE_NAMES.includes(paletteChoice) && (
                <option value={paletteChoice}>Custom reference palette</option>
              )}
              {PALETTE_NAMES.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Color mode
            <select
              value={config.colorMode}
              onChange={(e) => updateValue("colorMode", e.target.value)}
            >
              <option value="indexed">Indexed palette</option>
              <option value="rgb">RGB-tuned palette</option>
              <option value="grayscale">Grayscale</option>
            </select>
          </label>
          <label>
            Visual style
            <select value={config.style} onChange={(e) => updateValue("style", e.target.value)}>
              {STYLE_PRESETS.map((style) => (
                <option key={style.id} value={style.id}>
                  {style.name}
                </option>
              ))}
            </select>
          </label>
          <label className="pg-check">
            <input
              type="checkbox"
              checked={config.transparent}
              onChange={(e) => updateValue("transparent", e.target.checked)}
            />
            Transparent background
          </label>
          <label>
            Background color
            <input
              type="color"
              value={config.background || "#000000"}
              onChange={(e) => updateValue("background", e.target.value)}
            />
          </label>
          <label className="pg-check">
            <input
              type="checkbox"
              checked={!!config.params.fillBackground}
              onChange={(e) => updateParam("fillBackground", e.target.checked)}
            />
            Fill transparent sky with background color
          </label>
          <div className="pg-form-row">
            <label>
              Export format
              <select
                value={config.export?.format || "png"}
                onChange={(e) =>
                  updateValue("export", { ...(config.export || {}), format: e.target.value })
                }
              >
                {["png", "webp", "jpg", "avif"].map((format) => (
                  <option key={format} value={format}>
                    {format.toUpperCase()}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Export scale
              <select
                value={config.export?.scale || 1}
                onChange={(e) =>
                  updateValue("export", { ...(config.export || {}), scale: Number(e.target.value) })
                }
              >
                {[1, 2, 4, 8].map((value) => (
                  <option key={value} value={value}>
                    {value}×
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label>
            DPI metadata
            <input
              type="number"
              min={0}
              max={1200}
              value={config.export?.dpi || 0}
              onChange={(e) =>
                updateValue("export", { ...(config.export || {}), dpi: Number(e.target.value) || 0 })
              }
            />
          </label>
          <p className="pg-small">
            DPI is printed metadata only. Native resolution determines pixel detail.
          </p>
        </section>

        <section className="pg-panel">
          <div className="pg-panel-heading">
            <div>
              <span className="pg-eyebrow">ACTIONS</span>
              <h3>Use this result</h3>
            </div>
          </div>
          <label>
            Asset name
            <input
              type="text"
              value={assetName}
              placeholder={`${templateId} ${config.seed}`}
              onChange={(e) => setAssetName(e.target.value)}
            />
          </label>
          <div className="pg-action-stack">
            <button type="button" className="pg-primary" onClick={openAsProject} disabled={!result}>
              Open as editable project
            </button>
            <button type="button" onClick={applyToCurrent} disabled={!result || isCharacter && project?.mode === "background"}>
              Add to current project
            </button>
            <button type="button" onClick={() => void saveToLibrary()} disabled={!result}>
              ☆ Save to asset library
            </button>
            <button type="button" onClick={() => setDialog("reference")}>
              ⌖ {isHumanCharacter ? "Use a character reference" : "Use a reference image"}
            </button>
            {isHumanCharacter && result?.definition && (
              <button type="button" onClick={exportCharacterDefinition}>
                ↓ Export character definition
              </button>
            )}
          </div>
        </section>

        <section className="pg-panel">
          <div className="pg-panel-heading">
            <div>
              <span className="pg-eyebrow">PRESETS</span>
              <h3>Save & share</h3>
            </div>
          </div>
          <div className="pg-inline-row">
            <input
              type="text"
              placeholder="Preset name"
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
            />
            <button type="button" onClick={() => void saveCurrentPreset()}>
              Save
            </button>
          </div>
          <div className="pg-preset-list">
            {presets.length ? (
              presets.slice(0, 8).map((preset) => (
                <div className="pg-preset-row" key={preset.id}>
                  <button type="button" onClick={() => loadPreset(preset)}>
                    {preset.name}
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${preset.name}`}
                    onClick={() =>
                      deletePreset(preset.id)
                        .then(refreshPresets)
                        .catch((problem) => notify(problem.message, true))
                    }
                  >
                    ×
                  </button>
                </div>
              ))
            ) : (
              <p className="pg-small">No saved presets for this studio yet.</p>
            )}
          </div>
          <div className="pg-inline-actions">
            <input
              type="file"
              accept=".json"
              hidden
              ref={importInput}
              onChange={importPresetFile}
            />
            <button type="button" onClick={() => importInput.current?.click()}>
              ↑ Import
            </button>
            <button type="button" onClick={exportPreset}>
              ↓ Export
            </button>
          </div>
        </section>

        <section className="pg-panel">
          <div className="pg-panel-heading">
            <div>
              <span className="pg-eyebrow">HISTORY</span>
              <h3>Generation history</h3>
            </div>
          </div>
          <div className="pg-history">
            {historyList.slice(-8).reverse().map((entry) => (
              <button
                type="button"
                key={entry.id}
                className="pg-history-row"
                onClick={() => restoreHistory(entry)}
              >
                <span>{entry.generator}</span>
                <small>
                  seed {entry.seed} · {new Date(entry.timestamp).toLocaleTimeString()}
                </small>
              </button>
            ))}
            {!historyList.length && <p className="pg-small">Generations appear here.</p>}
          </div>
        </section>
      </aside>

      {dialog === "reference" && (
        <ReferenceDialog
          onClose={() => setDialog(null)}
          notify={notify}
          characterMode={isHumanCharacter}
          onUseCharacterTraits={isHumanCharacter ? applyCharacterReference : null}
          onUsePalette={(colors) => {
            setConfig((previous) => ({
              ...previous,
              referencePalette: colors,
              palette: "Custom reference",
            }));
            setDialog(null);
            notify("Reference palette attached to the generator.");
          }}
          onOpenProject={(next) => {
            setDialog(null);
            onOpenProject(next, "Reference image converted to editable pixel layers.");
          }}
        />
      )}
      {libraryOpen && (
        <CharacterLibraryDialog
          onClose={() => setLibraryOpen(false)}
          onLoad={loadStarter}
        />
      )}
    </div>
  );
}