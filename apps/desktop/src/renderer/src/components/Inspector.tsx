import {
  BLEND_MODES,
  CHARACTERS,
  RESOLUTION_PRESETS,
  gradient,
  type ImageLayer,
  type Layer,
  type ShapeLayer,
  type TextLayer,
  type WidgetLayer,
} from "@gwg/core";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Copy,
  Layers,
  Lock,
  PanelRightClose,
  Trash2,
  Unlock,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { assetUrl } from "../lib/api";
import { studio, useStudio } from "../lib/store";
import {
  Badge,
  Button,
  ColorField,
  Field,
  IconButton,
  NumberInput,
  Segmented,
  Select,
  Slider,
  Toggle,
} from "./ui";

const BLEND_LABELS: Record<string, string> = {
  "source-over": "Normal",
  multiply: "Multiply",
  screen: "Screen",
  overlay: "Overlay",
  darken: "Darken",
  lighten: "Lighten",
  "color-dodge": "Color dodge",
  "color-burn": "Color burn",
  "hard-light": "Hard light",
  "soft-light": "Soft light",
  difference: "Difference",
  exclusion: "Exclusion",
  hue: "Hue",
  saturation: "Saturation",
  color: "Color",
  luminosity: "Luminosity",
};

const FALLBACK_FONTS = [
  { family: "Inter", label: "Inter" },
  { family: "Cinzel", label: "Cinzel" },
  { family: "Noto Sans SC", label: "Noto Sans SC" },
];

function Section({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="inspector-section">
      <header>
        <h4>{title}</h4>
        {action}
      </header>
      {children}
    </section>
  );
}

function FontSelect({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const state = useStudio();
  const fonts = state.fonts.length > 0 ? state.fonts.map((font) => ({ family: font.family, label: font.family })) : FALLBACK_FONTS;
  const options = fonts.some((font) => font.family === value) ? fonts : [{ family: value, label: value }, ...fonts];
  return (
    <Select value={value} onChange={onChange}>
      {options.map((font) => (
        <option key={font.family} value={font.family}>
          {font.label}
        </option>
      ))}
    </Select>
  );
}

function CommonFields({ layer }: { layer: Layer }) {
  return (
    <>
      <Section title="Layer">
        <Field label="Name">
          <input className="text-input" value={layer.name} onChange={(event) => studio.updateLayer(layer.id, { name: event.target.value })} />
        </Field>
        <div className="settings-grid-2">
          <Field label="X"><NumberInput value={layer.x} onChange={(value) => studio.updateLayer(layer.id, { x: value })} suffix="px" /></Field>
          <Field label="Y"><NumberInput value={layer.y} onChange={(value) => studio.updateLayer(layer.id, { y: value })} suffix="px" /></Field>
          <Field label="Width"><NumberInput value={layer.width} min={1} onChange={(value) => studio.updateLayer(layer.id, { width: Math.max(1, value) })} suffix="px" /></Field>
          <Field label="Height"><NumberInput value={layer.height} min={1} onChange={(value) => studio.updateLayer(layer.id, { height: Math.max(1, value) })} suffix="px" /></Field>
          <Field label="Rotation"><NumberInput value={layer.rotation} onChange={(value) => studio.updateLayer(layer.id, { rotation: value })} suffix="°" /></Field>
          <Field label="Opacity">
            <NumberInput value={Math.round(layer.opacity * 100)} min={0} max={100} onChange={(value) => studio.updateLayer(layer.id, { opacity: Math.min(1, Math.max(0, value / 100)) })} suffix="%" />
          </Field>
        </div>
        <Slider label="Opacity" value={layer.opacity} onChange={(value) => studio.updateLayer(layer.id, { opacity: value })} />
        <Field label="Align to canvas">
          <div className="inline-buttons align-actions">
            <Button size="sm" variant="ghost" onClick={() => studio.alignSelected("left")}>Left</Button>
            <Button size="sm" variant="ghost" onClick={() => studio.alignSelected("center")}>Center</Button>
            <Button size="sm" variant="ghost" onClick={() => studio.alignSelected("right")}>Right</Button>
            <Button size="sm" variant="ghost" onClick={() => studio.alignSelected("top")}>Top</Button>
            <Button size="sm" variant="ghost" onClick={() => studio.alignSelected("middle")}>Middle</Button>
            <Button size="sm" variant="ghost" onClick={() => studio.alignSelected("bottom")}>Bottom</Button>
          </div>
        </Field>
        <Field label="Blend mode">
          <Select value={layer.blendMode} onChange={(value) => studio.updateLayer(layer.id, { blendMode: value })}>
            {BLEND_MODES.map((mode) => (
              <option key={mode} value={mode}>{BLEND_LABELS[mode] ?? mode}</option>
            ))}
          </Select>
        </Field>
        <div className="inline-toggles">
          <Toggle checked={layer.visible} onChange={(value) => studio.updateLayer(layer.id, { visible: value })} label="Visible" />
          <Toggle checked={layer.locked} onChange={(value) => studio.updateLayer(layer.id, { locked: value })} label="Locked" />
        </div>
      </Section>
    </>
  );
}

function TextFields({ layer }: { layer: TextLayer }) {
  return (
    <Section title="Typography">
      <Field label="Content">
        <textarea className="text-area" rows={4} value={layer.content} onChange={(event) => studio.updateLayer(layer.id, { content: event.target.value })} />
      </Field>
      <div className="settings-grid-2">
        <Field label="Font"><FontSelect value={layer.fontFamily} onChange={(value) => studio.updateLayer(layer.id, { fontFamily: value })} /></Field>
        <Field label="Weight">
          <Select value={String(layer.fontWeight)} onChange={(value) => studio.updateLayer(layer.id, { fontWeight: Number(value) })}>
            {[100, 200, 300, 400, 500, 600, 700, 800, 900].map((weight) => (
              <option key={weight} value={weight}>{weight}</option>
            ))}
          </Select>
        </Field>
      </div>
      <div className="settings-grid-2">
        <Field label="Size"><NumberInput value={layer.fontSize} min={1} max={2000} onChange={(value) => studio.updateLayer(layer.id, { fontSize: value })} suffix="px" /></Field>
        <Field label="Letter spacing"><NumberInput value={layer.letterSpacing} min={-20} max={200} onChange={(value) => studio.updateLayer(layer.id, { letterSpacing: value })} suffix="px" /></Field>
      </div>
      <Field label="Color"><ColorField value={layer.color} onChange={(value) => studio.updateLayer(layer.id, { color: value })} /></Field>
      <Field label="Alignment">
        <Segmented
          value={layer.align}
          onChange={(value) => studio.updateLayer(layer.id, { align: value })}
          options={[
            { value: "left", label: <AlignLeft size={15} /> },
            { value: "center", label: <AlignCenter size={15} /> },
            { value: "right", label: <AlignRight size={15} /> },
          ]}
        />
      </Field>
      <div className="settings-grid-2">
        <Field label="Vertical align">
          <Select value={layer.valign} onChange={(value) => studio.updateLayer(layer.id, { valign: value })}>
            <option value="top">Top</option>
            <option value="middle">Middle</option>
            <option value="bottom">Bottom</option>
          </Select>
        </Field>
        <Field label="Line height"><NumberInput value={layer.lineHeight} min={0.5} max={4} step={0.05} onChange={(value) => studio.updateLayer(layer.id, { lineHeight: value })} /></Field>
      </div>
      <div className="inline-toggles">
        <Toggle checked={layer.italic} onChange={(value) => studio.updateLayer(layer.id, { italic: value })} label="Italic" />
        <Toggle checked={layer.uppercase} onChange={(value) => studio.updateLayer(layer.id, { uppercase: value })} label="Uppercase" />
      </div>
    </Section>
  );
}

function ImageFields({ layer }: { layer: ImageLayer }) {
  const state = useStudio();
  const asset = state.library?.assets.find((entry) => entry.id === layer.assetId);
  const imageAssets = (state.library?.assets ?? []).filter((entry) => entry.mime.startsWith("image/"));
  return (
    <Section title="Image">
      {!asset ? (
        <div className="form-error">
          Missing asset <code>{layer.assetId}</code>. Import the original file in Library → Assets, then pick it below.
        </div>
      ) : null}
      <Field label="Asset">
        <Select value={layer.assetId} onChange={(value) => studio.setLayerAsset(layer.id, value)}>
          {!asset ? <option value={layer.assetId}>Missing · {layer.assetId}</option> : null}
          {imageAssets.map((entry) => (
            <option key={entry.id} value={entry.id}>{entry.name}</option>
          ))}
        </Select>
      </Field>
      {asset ? (
        <div className="asset-preview-strip">
          <img src={assetUrl(asset.id)} alt="" />
          <span>{asset.width}×{asset.height} · {asset.category}</span>
        </div>
      ) : null}
      <Field label="Fit">
        <Segmented
          value={layer.fit}
          onChange={(value) => studio.updateLayer(layer.id, { fit: value })}
          options={[
            { value: "cover", label: "Cover" },
            { value: "contain", label: "Contain" },
            { value: "stretch", label: "Stretch" },
          ]}
        />
      </Field>
      <div className="settings-grid-2">
        <Slider label="Focal X" value={layer.focalX} onChange={(value) => studio.updateLayer(layer.id, { focalX: value })} format={(value) => `${Math.round(value * 100)}%`} />
        <Slider label="Focal Y" value={layer.focalY} onChange={(value) => studio.updateLayer(layer.id, { focalY: value })} format={(value) => `${Math.round(value * 100)}%`} />
      </div>
      <div className="settings-grid-2">
        <Field label="Corner radius"><NumberInput value={layer.cornerRadius} min={0} onChange={(value) => studio.updateLayer(layer.id, { cornerRadius: value })} suffix="px" /></Field>
        <Field label="Border width"><NumberInput value={layer.borderWidth} min={0} onChange={(value) => studio.updateLayer(layer.id, { borderWidth: value })} suffix="px" /></Field>
      </div>
      <Field label="Border color"><ColorField value={layer.borderColor} onChange={(value) => studio.updateLayer(layer.id, { borderColor: value })} /></Field>
      <Section title="Filters">
        <Slider label="Brightness" value={layer.filters.brightness} min={0} max={3} step={0.01} onChange={(value) => studio.updateLayer(layer.id, { filters: { ...layer.filters, brightness: value } })} />
        <Slider label="Contrast" value={layer.filters.contrast} min={0} max={3} step={0.01} onChange={(value) => studio.updateLayer(layer.id, { filters: { ...layer.filters, contrast: value } })} />
        <Slider label="Saturation" value={layer.filters.saturation} min={0} max={3} step={0.01} onChange={(value) => studio.updateLayer(layer.id, { filters: { ...layer.filters, saturation: value } })} />
        <Slider label="Grayscale" value={layer.filters.grayscale} onChange={(value) => studio.updateLayer(layer.id, { filters: { ...layer.filters, grayscale: value } })} format={(value) => `${Math.round(value * 100)}%`} />
        <Slider label="Sepia" value={layer.filters.sepia} onChange={(value) => studio.updateLayer(layer.id, { filters: { ...layer.filters, sepia: value } })} format={(value) => `${Math.round(value * 100)}%`} />
        <Slider label="Hue rotate" value={layer.filters.hueRotate} min={-360} max={360} step={1} onChange={(value) => studio.updateLayer(layer.id, { filters: { ...layer.filters, hueRotate: value } })} format={(value) => `${Math.round(value)}°`} />
      </Section>
    </Section>
  );
}

function ShapeFields({ layer }: { layer: ShapeLayer }) {
  const fill = layer.fill;
  const isGradient = typeof fill === "object";
  const fillColor = typeof fill === "string" ? fill : fill.stops[0]?.color ?? "#4cc9f0";
  const gradientStops = isGradient ? fill.stops : [];
  return (
    <Section title="Shape">
      <Field label="Shape">
        <Select value={layer.shape} onChange={(value) => studio.updateLayer(layer.id, { shape: value })}>
          <option value="rect">Rectangle</option>
          <option value="ellipse">Ellipse</option>
          <option value="line">Line</option>
          <option value="polygon">Polygon</option>
          <option value="star">Star</option>
        </Select>
      </Field>
      <div className="fill-mode-row">
        <span className="field-label">Fill</span>
        <Segmented
          size="sm"
          value={isGradient ? "gradient" : "solid"}
          onChange={(value) =>
            studio.updateLayer(layer.id, {
              fill: value === "gradient" ? gradient(135, [[0, fillColor], [1, "#0b0e14"]]) : fillColor,
            })
          }
          options={[
            { value: "solid", label: "Solid" },
            { value: "gradient", label: "Gradient" },
          ]}
        />
      </div>
      {isGradient ? (
        <>
          <Field label="Gradient angle">
            <Slider label="Gradient angle" value={fill.angle} min={0} max={360} step={1} onChange={(value) => studio.updateLayer(layer.id, { fill: { ...fill, angle: value } })} format={(value) => `${Math.round(value)}°`} />
          </Field>
          {gradientStops.map((stop, index) => (
            <Field key={index} label={`Stop ${index + 1} · ${Math.round(stop.offset * 100)}%`}>
              <ColorField
                value={stop.color}
                onChange={(value) =>
                  studio.updateLayer(layer.id, {
                    fill: { ...fill, stops: fill.stops.map((entry, stopIndex) => (stopIndex === index ? { ...entry, color: value } : entry)) },
                  })
                }
              />
            </Field>
          ))}
        </>
      ) : (
        <Field label="Fill color"><ColorField value={fillColor} onChange={(value) => studio.updateLayer(layer.id, { fill: value })} /></Field>
      )}
      <div className="settings-grid-2">
        <Field label="Stroke width"><NumberInput value={layer.strokeWidth} min={0} onChange={(value) => studio.updateLayer(layer.id, { strokeWidth: value })} suffix="px" /></Field>
        <Field label="Corner radius"><NumberInput value={layer.radius} min={0} onChange={(value) => studio.updateLayer(layer.id, { radius: value })} suffix="px" /></Field>
      </div>
      <Field label="Stroke color"><ColorField value={layer.stroke} onChange={(value) => studio.updateLayer(layer.id, { stroke: value })} /></Field>
      {layer.shape === "polygon" || layer.shape === "star" ? (
        <Field label="Sides"><NumberInput value={layer.sides} min={3} max={24} onChange={(value) => studio.updateLayer(layer.id, { sides: Math.round(value) })} /></Field>
      ) : null}
    </Section>
  );
}

function WidgetFields({ layer }: { layer: WidgetLayer }) {
  const config = layer.config as Record<string, unknown>;
  const setConfig = (patch: Record<string, unknown>) => studio.updateLayer(layer.id, { config: { ...config, ...patch } });
  const showCharacter = ["character", "element", "weapon"].includes(layer.kind);
  return (
    <Section title="Widget">
      <Field label="Kind">
        <Select value={layer.kind} onChange={(value) => studio.updateLayer(layer.id, { kind: value })}>
          <option value="clock">Clock</option>
          <option value="date">Date</option>
          <option value="character">Character card</option>
          <option value="element">Element badge</option>
          <option value="weapon">Weapon / region</option>
          <option value="resin">Resin progress</option>
          <option value="progress">Progress bar</option>
          <option value="custom">Custom text</option>
        </Select>
      </Field>
      <div className="settings-grid-2">
        <Field label="Font"><FontSelect value={layer.fontFamily} onChange={(value) => studio.updateLayer(layer.id, { fontFamily: value })} /></Field>
        <Field label="Font size"><NumberInput value={layer.fontSize} min={6} max={600} onChange={(value) => studio.updateLayer(layer.id, { fontSize: value })} suffix="px" /></Field>
        <Field label="Color"><ColorField value={layer.color} onChange={(value) => studio.updateLayer(layer.id, { color: value })} /></Field>
        <Field label="Accent"><ColorField value={layer.accent} onChange={(value) => studio.updateLayer(layer.id, { accent: value })} /></Field>
      </div>
      <Field label="Alignment">
        <Segmented
          value={layer.align}
          onChange={(value) => studio.updateLayer(layer.id, { align: value })}
          options={[
            { value: "left", label: <AlignLeft size={15} /> },
            { value: "center", label: <AlignCenter size={15} /> },
            { value: "right", label: <AlignRight size={15} /> },
          ]}
        />
      </Field>
      <div className="inline-toggles">
        <Toggle checked={layer.showPanel} onChange={(value) => studio.updateLayer(layer.id, { showPanel: value })} label="Panel" />
        <Toggle checked={Boolean(config.hour12)} onChange={(value) => setConfig({ hour12: value })} label="12-hour clock" />
      </div>
      {layer.showPanel ? <Field label="Panel color"><ColorField value={layer.panelColor} onChange={(value) => studio.updateLayer(layer.id, { panelColor: value })} /></Field> : null}
      {showCharacter ? (
        <Field label="Character">
          <Select value={typeof config.characterId === "string" ? config.characterId : "furina"} onChange={(value) => setConfig({ characterId: value })}>
            {CHARACTERS.map((character) => (
              <option key={character.id} value={character.id}>{character.name} · {character.element}</option>
            ))}
          </Select>
        </Field>
      ) : null}
      {layer.kind === "resin" || layer.kind === "progress" ? (
        <div className="settings-grid-2">
          <Field label="Label"><input className="text-input" value={typeof config.label === "string" ? config.label : ""} onChange={(event) => setConfig({ label: event.target.value })} placeholder={layer.kind === "resin" ? "Original Resin" : "Progress"} /></Field>
          <Field label="Value"><NumberInput value={typeof config.value === "number" ? config.value : layer.kind === "resin" ? 148 : 3} onChange={(value) => setConfig({ value })} /></Field>
          <Field label="Max"><NumberInput value={typeof config.max === "number" ? config.max : layer.kind === "resin" ? 160 : 4} onChange={(value) => setConfig({ max: value })} /></Field>
        </div>
      ) : null}
      {layer.kind === "custom" ? (
        <>
          <Field label="Text"><input className="text-input" value={typeof config.text === "string" ? config.text : ""} onChange={(event) => setConfig({ text: event.target.value })} /></Field>
          <Field label="Label"><input className="text-input" value={typeof config.label === "string" ? config.label : ""} onChange={(event) => setConfig({ label: event.target.value })} /></Field>
        </>
      ) : null}
      <div className="settings-info-row compact">
        <Badge tone="teal">live</Badge>
        <p>Clock and date widgets render the current time at export. Character widgets read the local character catalog.</p>
      </div>
    </Section>
  );
}

function EffectFields({ layer }: { layer: Extract<Layer, { type: "effect" }> }) {
  return (
    <Section title="Effect">
      <Field label="Effect">
        <Select value={layer.effect} onChange={(value) => studio.updateLayer(layer.id, { effect: value })}>
          <option value="vignette">Vignette</option>
          <option value="noise">Noise</option>
          <option value="grain">Film grain</option>
          <option value="glow">Glow wash</option>
        </Select>
      </Field>
      <Slider label="Intensity" value={layer.intensity} onChange={(value) => studio.updateLayer(layer.id, { intensity: value })} format={(value) => `${Math.round(value * 100)}%`} />
      <Field label="Color"><ColorField value={layer.color} onChange={(value) => studio.updateLayer(layer.id, { color: value })} /></Field>
      <Field label="Seed"><NumberInput value={layer.seed} onChange={(value) => studio.updateLayer(layer.id, { seed: Math.round(value) })} /></Field>
      <div className="settings-info-row compact">
        <Badge tone="violet">full canvas</Badge>
        <p>Effect layers cover their own bounds. Resize to the canvas for a full-frame finish.</p>
      </div>
    </Section>
  );
}

function EffectsPanel({ layer }: { layer: Layer }) {
  const effects = layer.effects;
  return (
    <>
      <Section title="Drop shadow">
        <Toggle checked={effects.shadow.enabled} onChange={(value) => studio.updateEffects(layer.id, { shadow: { enabled: value } })} label="Enable shadow" />
        {effects.shadow.enabled ? (
          <>
            <Field label="Color"><ColorField value={effects.shadow.color} onChange={(value) => studio.updateEffects(layer.id, { shadow: { color: value } })} /></Field>
            <Slider label="Blur" value={effects.shadow.blur} min={0} max={200} onChange={(value) => studio.updateEffects(layer.id, { shadow: { blur: value } })} format={(value) => `${Math.round(value)}px`} />
            <div className="settings-grid-2">
              <Field label="Offset X"><NumberInput value={effects.shadow.offsetX} onChange={(value) => studio.updateEffects(layer.id, { shadow: { offsetX: value } })} suffix="px" /></Field>
              <Field label="Offset Y"><NumberInput value={effects.shadow.offsetY} onChange={(value) => studio.updateEffects(layer.id, { shadow: { offsetY: value } })} suffix="px" /></Field>
            </div>
          </>
        ) : null}
      </Section>
      <Section title="Glow">
        <Toggle checked={effects.glow.enabled} onChange={(value) => studio.updateEffects(layer.id, { glow: { enabled: value } })} label="Enable glow" />
        {effects.glow.enabled ? (
          <>
            <Field label="Color"><ColorField value={effects.glow.color} onChange={(value) => studio.updateEffects(layer.id, { glow: { color: value } })} /></Field>
            <Slider label="Blur" value={effects.glow.blur} min={0} max={200} onChange={(value) => studio.updateEffects(layer.id, { glow: { blur: value } })} format={(value) => `${Math.round(value)}px`} />
          </>
        ) : null}
      </Section>
      <Section title="Blur">
        <Toggle checked={effects.blur.enabled} onChange={(value) => studio.updateEffects(layer.id, { blur: { enabled: value } })} label="Enable blur" />
        {effects.blur.enabled ? <Slider label="Radius" value={effects.blur.radius} min={0} max={100} onChange={(value) => studio.updateEffects(layer.id, { blur: { radius: value } })} format={(value) => `${Math.round(value)}px`} /> : null}
      </Section>
      <div className="settings-info-row">
        <Layers size={17} />
        <p>Effects are rendered by the shared Canvas2D engine using native canvas filters. Export output matches this preview.</p>
      </div>
    </>
  );
}

function CanvasPanel() {
  const state = useStudio();
  const project = state.project!;
  const [width, setWidth] = useState(project.canvas.width);
  const [height, setHeight] = useState(project.canvas.height);
  const [mode, setMode] = useState<"cover" | "stretch" | "fit">("cover");

  useEffect(() => {
    setWidth(project.canvas.width);
    setHeight(project.canvas.height);
  }, [project.canvas.width, project.canvas.height]);

  return (
    <>
      <Section title="Project">
        <Field label="Project name">
          <input className="text-input" value={project.name} onChange={(event) => studio.renameProject(event.target.value)} />
        </Field>
        <Field label="Description">
          <textarea
            className="text-area"
            rows={3}
            value={project.metadata.description}
            onChange={(event) => studio.updateProject((current) => ({ ...current, metadata: { ...current.metadata, description: event.target.value } }), { coalesceKey: "description" })}
          />
        </Field>
        <Field label="Author">
          <input
            className="text-input"
            value={project.metadata.author}
            onChange={(event) => studio.updateProject((current) => ({ ...current, metadata: { ...current.metadata, author: event.target.value } }), { coalesceKey: "author" })}
          />
        </Field>
      </Section>

      <Section title="Canvas">
        <Field label="Quick preset">
          <Select
            value=""
            onChange={(value) => {
              const preset = RESOLUTION_PRESETS.find((entry) => entry.id === value);
              if (preset) {
                setWidth(preset.width);
                setHeight(preset.height);
                studio.resizeCanvas(preset.width, preset.height, mode);
              }
            }}
          >
            <option value="">Choose a preset…</option>
            {RESOLUTION_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.id}>{preset.label} · {preset.category}</option>
            ))}
          </Select>
        </Field>
        <div className="settings-grid-2">
          <Field label="Width"><NumberInput value={width} min={64} max={16384} onChange={setWidth} suffix="px" /></Field>
          <Field label="Height"><NumberInput value={height} min={64} max={16384} onChange={setHeight} suffix="px" /></Field>
        </div>
        <Field label="Resize mode">
          <Segmented
            value={mode}
            onChange={setMode}
            options={[
              { value: "cover", label: "Cover" },
              { value: "fit", label: "Fit" },
              { value: "stretch", label: "Stretch" },
            ]}
          />
        </Field>
        <Button
          variant="secondary"
          onClick={() => studio.resizeCanvas(width, height, mode)}
          disabled={width === project.canvas.width && height === project.canvas.height}
        >
          Resize canvas
        </Button>
        <Field label="Background"><ColorField value={project.canvas.background} onChange={(value) => studio.updateCanvas({ background: value })} /></Field>
      </Section>

      <Section title="Document">
        <div className="doc-stats">
          <div><span>Layers</span><strong>{project.layers.length}</strong></div>
          <div><span>Assets</span><strong>{project.assets.length}</strong></div>
          <div><span>Canvas</span><strong>{project.canvas.width}×{project.canvas.height}</strong></div>
          <div><span>Created</span><strong>{new Date(project.createdAt).toLocaleDateString()}</strong></div>
        </div>
        {project.metadata.templateId ? <Badge tone="teal">template · {project.metadata.templateId}</Badge> : null}
        <p className="inspector-hint">Select a layer to edit its properties. Double-click the canvas is not needed — click any layer directly.</p>
      </Section>
    </>
  );
}

export function Inspector() {
  const state = useStudio();
  const project = state.project;
  if (!project) return null;
  const layer = project.layers.find((entry) => entry.id === state.selection[0]);
  const multi = state.selection.length > 1;

  return (
    <aside className={`inspector ${state.inspectorCollapsed ? "is-collapsed" : ""}`}>
      {state.inspectorCollapsed ? (
        <div className="collapsed-rail">
          <IconButton label="Show inspector" onClick={() => studio.setInspectorCollapsed(false)}>
            <PanelRightClose size={17} />
          </IconButton>
        </div>
      ) : (
        <>
          <div className="inspector-header">
            <div>
              <h3>{layer ? layer.name : "Canvas"}</h3>
              <span>{multi ? `${state.selection.length} layers selected` : layer ? `${layer.type} layer` : "Project settings"}</span>
            </div>
            <IconButton label="Collapse inspector" onClick={() => studio.setInspectorCollapsed(true)}>
              <PanelRightClose size={16} />
            </IconButton>
          </div>
          {layer ? (
            <div className="inspector-tabs">
              <button type="button" className={state.rightTab === "design" ? "is-active" : ""} onClick={() => studio.setRightTab("design")}>Design</button>
              <button type="button" className={state.rightTab === "effects" ? "is-active" : ""} onClick={() => studio.setRightTab("effects")}>Effects</button>
            </div>
          ) : null}
          <div className="inspector-scroll">
            {multi ? (
              <div className="multi-select-note">
                <Layers size={18} />
                <p>{state.selection.length} layers selected. Transform fields edit the first selected layer.</p>
                <div className="inline-buttons">
                  <Button size="sm" variant="secondary" icon={<Copy size={13} />} onClick={() => studio.duplicateSelected()}>Duplicate</Button>
                  <Button size="sm" variant="ghost" icon={<Trash2 size={13} />} onClick={() => studio.removeSelected()}>Delete</Button>
                </div>
                <div className="inline-buttons align-actions">
                  <Button size="sm" variant="ghost" onClick={() => studio.alignSelected("left")}>Left</Button>
                  <Button size="sm" variant="ghost" onClick={() => studio.alignSelected("center")}>Center</Button>
                  <Button size="sm" variant="ghost" onClick={() => studio.alignSelected("right")}>Right</Button>
                  <Button size="sm" variant="ghost" onClick={() => studio.alignSelected("top")}>Top</Button>
                  <Button size="sm" variant="ghost" onClick={() => studio.alignSelected("middle")}>Middle</Button>
                  <Button size="sm" variant="ghost" onClick={() => studio.alignSelected("bottom")}>Bottom</Button>
                </div>
              </div>
            ) : null}
            {!layer ? <CanvasPanel /> : state.rightTab === "effects" ? <EffectsPanel layer={layer} /> : (
              <>
                <CommonFields layer={layer} />
                {layer.type === "text" ? <TextFields layer={layer} /> : null}
                {layer.type === "image" ? <ImageFields layer={layer} /> : null}
                {layer.type === "shape" ? <ShapeFields layer={layer} /> : null}
                {layer.type === "widget" ? <WidgetFields layer={layer} /> : null}
                {layer.type === "effect" ? <EffectFields layer={layer} /> : null}
                <div className="layer-actions">
                  <Button variant="secondary" size="sm" icon={<ArrowUp size={13} />} onClick={() => studio.moveLayer(layer.id, 1)}>Bring up</Button>
                  <Button variant="secondary" size="sm" icon={<ArrowDown size={13} />} onClick={() => studio.moveLayer(layer.id, -1)}>Send down</Button>
                  <Button variant="ghost" size="sm" icon={<Copy size={13} />} onClick={() => studio.duplicateSelected()}>Duplicate</Button>
                  <Button variant="ghost" size="sm" icon={<Trash2 size={13} />} onClick={() => studio.removeSelected()}>Delete</Button>
                  <Button variant="ghost" size="sm" icon={layer.locked ? <Unlock size={13} /> : <Lock size={13} />} onClick={() => studio.toggleLayerFlag(layer.id, "locked")}>{layer.locked ? "Unlock" : "Lock"}</Button>
                </div>
              </>
            )}
          </div>
        </>
      )}
    </aside>
  );
}
