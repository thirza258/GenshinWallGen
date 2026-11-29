import {
  BUILTIN_TEMPLATES,
  CHARACTERS,
  ELEMENT_COLORS,
  RESOLUTION_PRESETS,
  getCharacter,
  type WallpaperProject,
} from "@gwg/core";
import type { RecoveryEntry } from "@shared/types";
import {
  Check,
  Download,
  Image as ImageIcon,
  Monitor,
  Sparkles,
  Wand2,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { api, builtinUrl, errorMessage, formatDate } from "../lib/api";
import { renderPreview } from "../lib/render";
import { studio, useStudio } from "../lib/store";
import type { ExportOptions } from "../lib/types";
import { Badge, Button, Field, Modal, NumberInput, Segmented, Select, Slider, Spinner, Toggle } from "./ui";

export function NewProjectDialog() {
  const state = useStudio();
  const open = state.newProjectOpen;
  const monitors = state.monitors;
  const [mode, setMode] = useState<"blank" | "template">("template");
  const [name, setName] = useState("");
  const [width, setWidth] = useState(1920);
  const [height, setHeight] = useState(1080);
  const [background, setBackground] = useState("#0b0e14");
  const [templateId, setTemplateId] = useState(BUILTIN_TEMPLATES[0]?.id ?? "");
  const [characterId, setCharacterId] = useState("");

  useEffect(() => {
    if (!open) return;
    setName("");
    setMode("template");
    setWidth(1920);
    setHeight(1080);
    setBackground("#0b0e14");
    setTemplateId(BUILTIN_TEMPLATES[0]?.id ?? "");
    setCharacterId("");
  }, [open]);

  const template = BUILTIN_TEMPLATES.find((entry) => entry.id === templateId);
  const create = () => {
    studio.newProject({
      name: name.trim() || undefined,
      width,
      height,
      background,
      templateId: mode === "template" ? templateId : undefined,
      characterId: characterId || undefined,
    });
  };

  return (
    <Modal
      open={open}
      onClose={() => studio.setNewProjectOpen(false)}
      title="Create a wallpaper"
      subtitle="Start from a curated composition or a clean canvas. Every layer stays editable."
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={() => studio.setNewProjectOpen(false)}>
            Cancel
          </Button>
          <Button variant="gold" icon={<Sparkles size={16} />} onClick={create} disabled={mode === "template" && !template}>
            Create wallpaper
          </Button>
        </>
      }
    >
      <div className="new-project-layout">
        <div className="new-project-main">
          <Segmented
            value={mode}
            onChange={setMode}
            options={[
              { value: "template", label: "Start from template" },
              { value: "blank", label: "Blank canvas" },
            ]}
          />
          <Field label="Project name">
            <input
              className="text-input"
              value={name}
              placeholder={mode === "template" ? template?.name ?? "Untitled Wallpaper" : "Untitled Wallpaper"}
              onChange={(event) => setName(event.target.value)}
              autoFocus
            />
          </Field>

          <div className="field">
            <span className="field-label">Resolution</span>
            <div className="preset-grid">
              {RESOLUTION_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className={width === preset.width && height === preset.height ? "preset is-active" : "preset"}
                  onClick={() => {
                    setWidth(preset.width);
                    setHeight(preset.height);
                  }}
                >
                  <strong>{preset.label}</strong>
                  <span>{preset.category}</span>
                </button>
              ))}
              {monitors.map((monitor) => (
                <button
                  key={monitor.id}
                  type="button"
                  className={width === monitor.width && height === monitor.height ? "preset is-active" : "preset"}
                  onClick={() => {
                    setWidth(monitor.width);
                    setHeight(monitor.height);
                  }}
                >
                  <strong>
                    {monitor.width} × {monitor.height}
                  </strong>
                  <span>{monitor.primary ? "primary display" : monitor.label}</span>
                </button>
              ))}
            </div>
            <div className="inline-fields">
              <Field label="Width">
                <NumberInput value={width} min={64} max={16384} onChange={setWidth} suffix="px" />
              </Field>
              <Field label="Height">
                <NumberInput value={height} min={64} max={16384} onChange={setHeight} suffix="px" />
              </Field>
            </div>
          </div>

          {mode === "blank" ? (
            <Field label="Canvas background">
              <div className="color-row">
                <input type="color" value={background} onChange={(event) => setBackground(event.target.value)} />
                <input className="text-input" value={background} onChange={(event) => setBackground(event.target.value)} />
              </div>
            </Field>
          ) : null}

          <Field label="Featured character (optional)" hint="Replaces the character art in the template. All portraits are original placeholders and can be swapped for your own imports.">
            <Select value={characterId} onChange={setCharacterId}>
              <option value="">Keep template character</option>
              {CHARACTERS.map((character) => (
                <option key={character.id} value={character.id}>
                  {character.name} · {character.element} · {character.rarity}★
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <div className="new-project-side">
          {mode === "template" ? (
            <>
              <div className="template-preview-large">
                {template ? (
                  <img src={builtinUrl(`template-previews/${template.id}.png`)} alt={template.name} />
                ) : (
                  <div className="preview-placeholder">
                    <ImageIcon size={28} />
                  </div>
                )}
              </div>
              <div className="template-list">
                {BUILTIN_TEMPLATES.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    className={entry.id === templateId ? "template-row is-active" : "template-row"}
                    onClick={() => setTemplateId(entry.id)}
                  >
                    <img src={builtinUrl(`template-previews/${entry.id}.png`)} alt="" />
                    <span>
                      <strong>{entry.name}</strong>
                      <em>
                        {entry.category} · {entry.canvas.width}×{entry.canvas.height}
                      </em>
                    </span>
                    {entry.id === templateId ? <Check size={15} /> : null}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <div className="blank-side">
              <div className="blank-canvas" style={{ background }}>
                <span>
                  {width} × {height}
                </span>
              </div>
              <p>Blank projects start with an empty layer stack. Add backgrounds, character art, text, shapes, widgets, and effects from the editor.</p>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}

export function ExportDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const state = useStudio();
  const settings = state.library?.settings;
  const [format, setFormat] = useState<ExportOptions["format"]>("png");
  const [quality, setQuality] = useState(0.92);
  const [target, setTarget] = useState<ExportOptions["target"]>("export");
  const [apply, setApply] = useState(true);

  useEffect(() => {
    if (!open) return;
    setFormat(settings?.general.defaultExportFormat ?? "png");
    setQuality(settings?.general.defaultQuality ?? 0.92);
    setTarget("export");
    setApply(true);
  }, [open, settings?.general.defaultExportFormat, settings?.general.defaultQuality]);

  const run = async () => {
    await studio.exportWallpaper({ format, quality, target, setWallpaper: target !== "export" ? apply : false });
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Export wallpaper"
      subtitle={state.project ? `${state.project.name} · ${state.project.canvas.width}×${state.project.canvas.height}` : undefined}
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="gold" icon={<Download size={16} />} onClick={() => void run()} disabled={state.exporting}>
            {state.exporting ? "Rendering…" : target === "export" ? "Export image" : "Generate wallpaper"}
          </Button>
        </>
      }
    >
      <div className="export-grid">
        <Field label="Output">
          <Segmented
            value={target}
            onChange={setTarget}
            options={[
              { value: "export", label: "Image file" },
              { value: "wallpaper-primary", label: "Primary" },
              { value: "wallpaper-all", label: "All displays" },
            ]}
          />
        </Field>
        <div className="export-note">
          {target === "export"
            ? "Choose any destination. The full-resolution image is encoded by the background renderer."
            : target === "wallpaper-primary"
              ? "Renders at your primary display resolution and stores the result in the wallpaper library."
              : "Renders across the combined virtual desktop bounds, so multi-monitor art spans every display."}
        </div>
        <Field label="Format">
          <Segmented
            value={format}
            onChange={setFormat}
            options={[
              { value: "png", label: "PNG" },
              { value: "jpeg", label: "JPEG" },
              { value: "webp", label: "WebP" },
            ]}
          />
        </Field>
        {format !== "png" ? (
          <Slider label="Quality" value={quality} min={0.3} max={1} step={0.01} onChange={setQuality} format={(value) => `${Math.round(value * 100)}%`} />
        ) : null}
        {target !== "export" ? (
          <Toggle checked={apply} onChange={setApply} label="Apply to desktop" hint="Also set the generated image as your wallpaper." />
        ) : null}
        {state.exporting ? (
          <div className="export-progress">
            <Spinner label={state.exportMessage ?? "Rendering"} />
            <div className="progress-track">
              <div style={{ width: `${Math.round((state.exportProgress ?? 0) * 100)}%` }} />
            </div>
            <Button variant="ghost" size="sm" onClick={() => void studio.cancelExport()}>
              Cancel render
            </Button>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}

export function PreviewDialog({ open, onClose, onExport }: { open: boolean; onClose: () => void; onExport: () => void }) {
  const state = useStudio();
  const project = state.project;
  const hostRef = useRef<HTMLDivElement>(null);
  const [rendering, setRendering] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !project) return;
    let cancelled = false;
    const controller = new AbortController();
    setRendering(true);
    setError(null);
    renderPreview(project, 1800, controller.signal)
      .then((canvas) => {
        if (cancelled || !hostRef.current) return;
        hostRef.current.replaceChildren(canvas);
        canvas.className = "preview-canvas";
      })
      .catch((reason) => {
        if (!cancelled) setError(errorMessage(reason));
      })
      .finally(() => {
        if (!cancelled) setRendering(false);
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [open, project]);

  const monitorNote = useMemo(() => {
    const primary = state.monitors.find((monitor) => monitor.primary);
    return primary ? `Primary display: ${primary.width} × ${primary.height}` : "No monitor information available.";
  }, [state.monitors]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Wallpaper preview"
      subtitle={project ? `${project.name} · ${project.canvas.width}×${project.canvas.height}` : undefined}
      size="xl"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>
          <Button variant="secondary" icon={<Download size={16} />} onClick={onExport} disabled={!project}>
            Export…
          </Button>
          <Button variant="secondary" icon={<Monitor size={16} />} onClick={() => void studio.setWallpaper("wallpaper-primary")} disabled={!project || state.exporting}>
            Primary display
          </Button>
          <Button variant="gold" icon={<Monitor size={16} />} onClick={() => void studio.setWallpaper("wallpaper-all")} disabled={!project || state.exporting}>
            Set all displays
          </Button>
        </>
      }
    >
      <div className="preview-layout">
        <div className="preview-stage" ref={hostRef}>
          {rendering ? <Spinner label="Rendering full preview" /> : null}
          {error ? <div className="preview-error">{error}</div> : null}
        </div>
        <aside className="preview-meta">
          <div className="preview-meta-block">
            <span>Canvas</span>
            <strong>
              {project?.canvas.width} × {project?.canvas.height}
            </strong>
          </div>
          <div className="preview-meta-block">
            <span>Layers</span>
            <strong>{project?.layers.length ?? 0}</strong>
          </div>
          <div className="preview-meta-block">
            <span>Character</span>
            <strong>{getCharacter(project?.metadata.characterId)?.name ?? "—"}</strong>
          </div>
          <div className="preview-meta-block">
            <span>Displays</span>
            <strong>{state.monitors.length}</strong>
            <em>{monitorNote}</em>
          </div>
          {state.monitors.length > 1 ? (
            <div className="preview-monitor-list">
              {state.monitors.map((monitor) => (
                <div key={monitor.id} className={monitor.primary ? "monitor-row is-primary" : "monitor-row"}>
                  <Monitor size={14} />
                  <span>{monitor.label}</span>
                  <em>
                    {monitor.width}×{monitor.height}
                  </em>
                </div>
              ))}
            </div>
          ) : null}
          <p className="preview-hint">Previews are rendered with the same deterministic Canvas2D engine used for export. Fonts, effects, and image placement match the final file.</p>
        </aside>
      </div>
    </Modal>
  );
}

export function RecoveryDialog() {
  const state = useStudio();
  const entry = state.recoveryPrompt;
  const [busy, setBusy] = useState(false);
  if (!entry) return null;
  const restore = async (item: RecoveryEntry) => {
    setBusy(true);
    await studio.restoreRecovery(item);
    setBusy(false);
  };
  return (
    <Modal
      open
      onClose={() => studio.dismissRecovery()}
      title="Recover unsaved work"
      subtitle="GenshinWallGen found autosaved snapshots from a previous session."
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={() => studio.dismissRecovery()}>
            Not now
          </Button>
          <Button variant="gold" disabled={busy} onClick={() => void restore(entry)}>
            {busy ? "Recovering…" : "Recover project"}
          </Button>
        </>
      }
    >
      <div className="recovery-list">
        {state.recovery.map((item) => (
          <div key={item.id} className="recovery-row">
            <div>
              <strong>{item.name}</strong>
              <span>
                {item.canvas.width}×{item.canvas.height} · autosaved {formatDate(item.updatedAt)}
              </span>
            </div>
            <div className="recovery-actions">
              <Button size="sm" variant="secondary" onClick={() => void restore(item)}>
                Recover
              </Button>
              <Button size="sm" variant="ghost" onClick={() => void studio.discardRecovery(item)}>
                Discard
              </Button>
            </div>
          </div>
        ))}
      </div>
    </Modal>
  );
}

export function AiPanel() {
  const state = useStudio();
  const open = state.aiOpen;
  const project = state.project;
  const [prompt, setPrompt] = useState("A cinematic Furina wallpaper with deep ocean blues, elegant gold typography, and a calm clock widget.");
  const [characterId, setCharacterId] = useState(project?.metadata.characterId ?? "");
  const [templateId, setTemplateId] = useState(project?.metadata.templateId ?? "");
  const [busy, setBusy] = useState<"local" | "remote" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [explanation, setExplanation] = useState<string | null>(null);
  const [provider, setProvider] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setExplanation(null);
    setProvider(null);
    setCharacterId(project?.metadata.characterId ?? "");
    setTemplateId(project?.metadata.templateId ?? "");
  }, [open, project?.metadata.characterId, project?.metadata.templateId]);

  const width = project?.canvas.width ?? 1920;
  const height = project?.canvas.height ?? 1080;
  const settings = state.library?.settings;
  const cloudEnabled = settings?.privacy.cloudFeatures ?? false;

  const generate = async (mode: "local" | "remote") => {
    if (!prompt.trim()) return;
    if (mode === "remote" && !cloudEnabled) {
      setError("Cloud features are disabled. Enable them in Settings → Privacy, or use the local design engine.");
      return;
    }
    setBusy(mode);
    setError(null);
    setExplanation(null);
    try {
      const request = { prompt: prompt.trim(), width, height, characterId: characterId || undefined, templateId: templateId || undefined };
      const result = mode === "local" ? await api.ai.localDesign(request) : await api.ai.generate(request);
      setExplanation(result.explanation);
      setProvider(result.provider);
      studio.loadProject(result.project, null, { dirty: true });
      studio.setAiOpen(false);
      studio.toast(`AI design ready · ${result.provider}`, "success");
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => studio.setAiOpen(false)}
      title="AI Design Studio"
      subtitle="Describe the wallpaper. The assistant returns a validated, editable layer project — never a flat image."
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={() => studio.setAiOpen(false)}>
            Close
          </Button>
          <Button variant="secondary" icon={<Wand2 size={16} />} disabled={busy !== null || !prompt.trim()} onClick={() => void generate("local")}>
            {busy === "local" ? "Designing…" : "Local design engine"}
          </Button>
          <Button variant="gold" icon={<Sparkles size={16} />} disabled={busy !== null || !prompt.trim() || !cloudEnabled} onClick={() => void generate("remote")}>
            {busy === "remote" ? "Generating…" : "Generate with AI"}
          </Button>
        </>
      }
    >
      <div className="ai-layout">
        <div className="ai-main">
          <Field label="Prompt">
            <textarea
              className="text-area"
              rows={5}
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              placeholder="Describe mood, colors, character, typography, and layout…"
            />
          </Field>
          <div className="inline-fields">
            <Field label="Character">
              <Select value={characterId} onChange={setCharacterId}>
                <option value="">Auto / keep current</option>
                {CHARACTERS.map((character) => (
                  <option key={character.id} value={character.id}>
                    {character.name} · {character.element}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Template inspiration">
              <Select value={templateId} onChange={setTemplateId}>
                <option value="">Auto</option>
                {BUILTIN_TEMPLATES.map((template) => (
                  <option key={template.id} value={template.id}>
                    {template.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="ai-note">
            <Sparkles size={16} />
            <div>
              <strong>Local design engine</strong>
              <p>Works offline. It composes a built-in template, applies your character and prompt keywords, and resizes to {width}×{height}.</p>
            </div>
          </div>
          <div className="ai-note">
            <Monitor size={16} />
            <div>
              <strong>Cloud provider</strong>
              <p>
                {settings?.ai.provider ?? "openrouter"} · {settings?.ai.model ?? "not configured"}.{" "}
                {cloudEnabled
                  ? settings?.ai.provider === "openrouter"
                    ? settings?.ai.hasKey
                      ? "OpenRouter returns a validated design plan; the local layout engine places every layer."
                      : "Add an OpenRouter API key in Settings, or use the local engine."
                    : settings?.ai.hasKey
                      ? "API key stored locally with OS encryption."
                      : "Add an API key in Settings, or use the local engine."
                  : "Cloud features are off. Enable them in Settings → Privacy to send prompts to a provider."}
              </p>
            </div>
          </div>
          {error ? <div className="form-error">{error}</div> : null}
          {explanation ? (
            <div className="ai-result">
              <Badge tone="teal">{provider}</Badge>
              <p>{explanation}</p>
            </div>
          ) : null}
        </div>
        <aside className="ai-side">
          <h3>Prompt starters</h3>
          {[
            "Minimal AMOLED wallpaper for Raiden Shogun with violet lightning and a vertical title",
            "Golden hour Liyue panorama with Zhongli, serif typography, and a date widget",
            "Sakura reverie for Yae Miko, soft pink mist, elegant negative space",
            "Ultrawide Fontaine horizon with Furina, deep teal gradients, clock in the corner",
          ].map((starter) => (
            <button key={starter} type="button" className="prompt-chip" onClick={() => setPrompt(starter)}>
              {starter}
            </button>
          ))}
          <div className="ai-legal">
            All character portraits bundled with this build are original abstract placeholders, not official artwork. Replace them with your own licensed images at any time.
          </div>
        </aside>
      </div>
    </Modal>
  );
}

export function AboutDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const state = useStudio();
  const app = state.library?.app;
  return (
    <Modal open={open} onClose={onClose} title="About GenshinWallGen" size="sm" footer={<Button onClick={onClose}>Close</Button>}>
      <div className="about-dialog">
        <img src="gwg://builtin/icons/icon-256.png" alt="" className="about-icon" />
        <div>
          <h3>GenshinWallGen Desktop</h3>
          <p>Version {app?.version ?? "0.1.0"} · {app?.platform} {app?.arch}</p>
        </div>
      </div>
      <div className="about-meta">
        <div>
          <span>Electron</span>
          <strong>{app?.electron}</strong>
        </div>
        <div>
          <span>Chromium</span>
          <strong>{app?.chrome}</strong>
        </div>
        <div>
          <span>Node</span>
          <strong>{app?.node}</strong>
        </div>
        <div>
          <span>Renderer</span>
          <strong>gwg-canvas-1</strong>
        </div>
      </div>
      <p className="about-note">
        Local-first wallpaper studio. Projects are structured layer documents saved as portable <code>.gwg</code> archives. Genshin Impact is a trademark of HoYoverse; this project is an unofficial fan tool and ships no official game art.
      </p>
    </Modal>
  );
}

export function TemplateSaveDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const state = useStudio();
  const [name, setName] = useState("");
  const [category, setCategory] = useState("Minimal");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) {
      setName(state.project?.name ?? "My Template");
      setCategory("Minimal");
    }
  }, [open, state.project?.name]);
  const save = async () => {
    setBusy(true);
    await studio.saveAsTemplate(name.trim() || state.project?.name, category);
    setBusy(false);
    onClose();
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Save as template"
      subtitle="Templates capture the current layer stack and bundled assets so you can reuse the composition."
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="gold" onClick={() => void save()} disabled={busy || !state.project}>
            {busy ? "Saving…" : "Save template"}
          </Button>
        </>
      }
    >
      <Field label="Template name">
        <input className="text-input" value={name} onChange={(event) => setName(event.target.value)} />
      </Field>
      <Field label="Category">
        <Select value={category} onChange={setCategory}>
          {["Minimal", "Character Focus", "Dark", "Light", "Cinematic", "Anime", "UI", "AMOLED", "Dual Monitor", "Ultrawide", "Mobile", "4K", "8K"].map((entry) => (
            <option key={entry}>{entry}</option>
          ))}
        </Select>
      </Field>
    </Modal>
  );
}

export function ProjectThumb({ project }: { project: WallpaperProject }) {
  const character = getCharacter(project.metadata.characterId);
  return (
    <div className="project-thumb-fallback" style={{ background: project.canvas.background }}>
      <span style={{ color: character?.colors.accent ?? ELEMENT_COLORS.Hydro }}>{project.name.slice(0, 2).toUpperCase()}</span>
    </div>
  );
}
