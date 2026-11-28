import { useSyncExternalStore } from "react";
import {
  CHARACTERS,
  ELEMENT_COLORS,
  cloneProject,
  createId,
  createProject,
  getCharacter,
  getTemplate,
  instantiateTemplate,
  makeEffectLayer,
  makeImageLayer,
  makeShapeLayer,
  makeTextLayer,
  makeWidgetLayer,
  resizeProjectCanvas,
  type AssetRecord,
  type CharacterProfile,
  type Layer,
  type LayerEffects,
  type MonitorInfo,
  type WallpaperProject,
  type WallpaperTemplate,
} from "@gwg/core";
import type {
  LibrarySnapshot,
  MonitorPayload,
  ProjectRecord,
  RecoveryEntry,
  Settings,
} from "@shared/types";
import { api, errorMessage, uid } from "./api";
import { clearImageCache, renderPreviewDataUrl } from "./render";
import type { ExportOptions, FontRecord, NewProjectOptions, Page, Toast } from "./types";

interface StudioState {
  initialized: boolean;
  ready: boolean;
  fatalError: string | null;
  library: LibrarySnapshot | null;
  page: Page;
  project: WallpaperProject | null;
  projectPath: string | null;
  selection: string[];
  dirty: boolean;
  undo: WallpaperProject[];
  redo: WallpaperProject[];
  zoom: number;
  fitZoom: boolean;
  leftTab: "layers" | "assets";
  assetTab: "characters" | "backgrounds" | "uploads";
  rightTab: "design" | "effects";
  saving: boolean;
  exporting: boolean;
  exportJob: string | null;
  exportProgress: number | null;
  exportMessage: string | null;
  newProjectOpen: boolean;
  previewOpen: boolean;
  aiOpen: boolean;
  recovery: RecoveryEntry[];
  recoveryPrompt: RecoveryEntry | null;
  toasts: Toast[];
  fonts: FontRecord[];
  monitors: MonitorInfo[];
  lastSavedAt: string | null;
  lastAutosaveAt: string | null;
  sidebarCollapsed: boolean;
  inspectorCollapsed: boolean;
  online: boolean;
}

const initialState: StudioState = {
  initialized: false,
  ready: false,
  fatalError: null,
  library: null,
  page: "home",
  project: null,
  projectPath: null,
  selection: [],
  dirty: false,
  undo: [],
  redo: [],
  zoom: 1,
  fitZoom: true,
  leftTab: "layers",
  assetTab: "characters",
  rightTab: "design",
  saving: false,
  exporting: false,
  exportJob: null,
  exportProgress: null,
  exportMessage: null,
  newProjectOpen: false,
  previewOpen: false,
  aiOpen: false,
  recovery: [],
  recoveryPrompt: null,
  toasts: [],
  fonts: [],
  monitors: [],
  lastSavedAt: null,
  lastAutosaveAt: null,
  sidebarCollapsed: false,
  inspectorCollapsed: false,
  online: true,
};

function applyTheme(theme: Settings["general"]["theme"]): void {
  const resolved =
    theme === "system"
      ? window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light"
      : theme;
  document.documentElement.dataset.theme = resolved;
  document.documentElement.dataset.themePreference = theme;
}

const CHARACTER_ASSET_IDS = new Set(CHARACTERS.map((character) => character.assetId));

function assetRefFrom(asset: AssetRecord) {
  return {
    id: asset.id,
    name: asset.name,
    category: asset.category,
    hash: asset.hash,
    filename: asset.path.split("/").pop(),
  };
}

function withAssetRef(project: WallpaperProject, asset: AssetRecord): WallpaperProject {
  if (project.assets.some((ref) => ref.id === asset.id)) return project;
  return { ...project, assets: [...project.assets, assetRefFrom(asset)] };
}

function characterLayerDefaults(project: WallpaperProject): { x: number; y: number; width: number; height: number } {
  const height = Math.round(project.canvas.height * 0.92);
  const width = Math.round(height * (1024 / 1536));
  const x = Math.round(project.canvas.width - width - project.canvas.width * 0.06);
  const y = Math.round(project.canvas.height - height + project.canvas.height * 0.02);
  return { x, y, width, height };
}

export function applyCharacter(project: WallpaperProject, character: CharacterProfile): WallpaperProject {
  const now = new Date().toISOString();
  let replaced = false;
  const layers = project.layers.map((layer) => {
    if (layer.type === "image" && CHARACTER_ASSET_IDS.has(layer.assetId)) {
      replaced = true;
      return { ...layer, assetId: character.assetId, name: `${character.name} artwork` };
    }
    if (layer.type === "widget" && layer.kind === "character") {
      return { ...layer, config: { ...layer.config, characterId: character.id } };
    }
    return layer;
  });
  if (!replaced) {
    const box = characterLayerDefaults(project);
    layers.push(
      makeImageLayer({
        name: `${character.name} artwork`,
        assetId: character.assetId,
        ...box,
        fit: "contain",
      }),
    );
  }
  const assets = project.assets.some((ref) => ref.id === character.assetId)
    ? project.assets
    : [
        ...project.assets,
        {
          id: character.assetId,
          name: character.name,
          category: "characters",
          hash: "",
          filename: `${character.id}.svg`,
        },
      ];
  return {
    ...project,
    layers,
    assets,
    metadata: { ...project.metadata, characterId: character.id },
    updatedAt: now,
  };
}

export class StudioStore {
  private state: StudioState = initialState;
  private listeners = new Set<() => void>();
  private lastCoalesceKey: string | null = null;
  private lastCoalesceAt = 0;
  private transforming = false;
  private autosaving = false;
  private initialized = false;

  getSnapshot = (): StudioState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private emit(): void {
    for (const listener of this.listeners) listener();
  }

  private set(patch: Partial<StudioState>): void {
    this.state = { ...this.state, ...patch };
    this.emit();
  }

  private get undoLimit(): number {
    return this.state.library?.settings.rendering.maxUndoStates ?? 100;
  }

  async initialize(): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;
    try {
      const [info, library, fonts, monitors, recovery] = await Promise.all([
        api.app.info(),
        api.library.snapshot(),
        api.fonts.list().catch(() => []),
        api.monitors.list().catch(() => ({ monitors: [], primaryId: undefined })) as Promise<MonitorPayload>,
        api.projects.recoveryList().catch(() => []),
      ]);
      applyTheme(library.settings.general.theme);
      api.render.onProgress((event) => {
        if (this.state.exportJob === event.jobId) {
          this.set({ exportProgress: event.progress, exportMessage: event.message ?? null });
        }
      });
      window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
        if (this.state.library?.settings.general.theme === "system") applyTheme("system");
      });
      window.addEventListener("online", () => this.set({ online: true }));
      window.addEventListener("offline", () => this.set({ online: false }));
      this.set({
        ready: true,
        library,
        fonts,
        monitors: monitors.monitors,
        recovery,
        recoveryPrompt: recovery[0] ?? null,
        online: info.online,
      });
      if (info.pendingOpenPath) {
        await this.openProjectPath(info.pendingOpenPath);
      }
    } catch (error) {
      this.set({ ready: false, fatalError: errorMessage(error) });
    }
  }

  async refreshLibrary(): Promise<void> {
    try {
      const library = await api.library.refresh();
      clearImageCache();
      this.set({ library });
      applyTheme(library.settings.general.theme);
    } catch (error) {
      this.toast(errorMessage(error), "error");
    }
  }

  async refreshRecovery(): Promise<void> {
    try {
      const recovery = await api.projects.recoveryList();
      this.set({ recovery });
    } catch {
      // Recovery is best-effort.
    }
  }

  setPage(page: Page): void {
    this.set({ page });
  }

  setZoom(zoom: number, fitZoom = false): void {
    this.set({ zoom: Math.min(8, Math.max(0.05, zoom)), fitZoom });
  }

  setFitZoom(fitZoom: boolean): void {
    this.set({ fitZoom });
  }

  setLeftTab(leftTab: StudioState["leftTab"]): void {
    this.set({ leftTab });
  }

  setAssetTab(assetTab: StudioState["assetTab"]): void {
    this.set({ assetTab });
  }

  setRightTab(rightTab: StudioState["rightTab"]): void {
    this.set({ rightTab });
  }

  setSidebarCollapsed(sidebarCollapsed: boolean): void {
    this.set({ sidebarCollapsed });
  }

  setInspectorCollapsed(inspectorCollapsed: boolean): void {
    this.set({ inspectorCollapsed });
  }

  setNewProjectOpen(open: boolean): void {
    this.set({ newProjectOpen: open });
  }

  setPreviewOpen(open: boolean): void {
    this.set({ previewOpen: open });
  }

  setAiOpen(open: boolean): void {
    this.set({ aiOpen: open });
  }

  dismissRecovery(): void {
    this.set({ recoveryPrompt: null });
  }

  openRecoveryPrompt(entry?: RecoveryEntry): void {
    const target = entry ?? this.state.recovery[0] ?? null;
    if (target) this.set({ recoveryPrompt: target });
  }

  async restoreRecovery(entry: RecoveryEntry): Promise<void> {
    try {
      const project = await api.projects.recoveryRead(entry.id);
      if (!project) throw new Error("That recovery snapshot could not be read.");
      this.loadProject(project, null, { dirty: true });
      this.set({ recoveryPrompt: null });
      this.toast(`Recovered “${project.name}”. Save it to keep your changes.`, "success");
    } catch (error) {
      this.toast(errorMessage(error), "error");
    }
  }

  async discardRecovery(entry: RecoveryEntry): Promise<void> {
    try {
      await api.projects.recoveryDelete(entry.id);
      const recovery = this.state.recovery.filter((item) => item.id !== entry.id);
      this.set({ recovery, recoveryPrompt: recovery[0] ?? null });
    } catch (error) {
      this.toast(errorMessage(error), "error");
    }
  }

  toast(message: string, kind: Toast["kind"] = "info"): void {
    const toast: Toast = { id: uid("toast"), message, kind };
    this.set({ toasts: [...this.state.toasts.slice(-4), toast] });
    window.setTimeout(() => {
      this.set({ toasts: this.state.toasts.filter((item) => item.id !== toast.id) });
    }, kind === "error" ? 8000 : 4500);
  }

  dismissToast(id: string): void {
    this.set({ toasts: this.state.toasts.filter((item) => item.id !== id) });
  }

  confirmDiscard(): boolean {
    if (!this.state.dirty || !this.state.project) return true;
    return window.confirm("This project has unsaved changes. Discard them?");
  }

  newProject(options: NewProjectOptions): void {
    if (!this.confirmDiscard()) return;
    const template = options.templateId ? getTemplate(options.templateId) : undefined;
    let project: WallpaperProject;
    if (template) {
      project = instantiateTemplate(template, {
        name: options.name?.trim() || template.name,
        width: options.width,
        height: options.height,
      });
    } else {
      project = createProject({
        name: options.name?.trim() || "Untitled Wallpaper",
        width: options.width,
        height: options.height,
        background: options.background ?? "#0b0e14",
      });
    }
    if (options.characterId) {
      const character = getCharacter(options.characterId);
      if (character) project = applyCharacter(project, character);
    }
    if (options.background && !template) {
      project = { ...project, canvas: { ...project.canvas, background: options.background } };
    }
    this.loadProject(project, null, { dirty: true });
    this.set({ newProjectOpen: false });
    this.toast(template ? `Created from “${template.name}”.` : "Blank canvas ready.", "success");
  }

  useTemplate(template: WallpaperTemplate, characterId?: string): void {
    if (!this.confirmDiscard()) return;
    let project = instantiateTemplate(template);
    if (characterId) {
      const character = getCharacter(characterId);
      if (character) project = applyCharacter(project, character);
    }
    this.loadProject(project, null, { dirty: true });
    this.toast(`Started “${template.name}”.`, "success");
  }

  loadProject(project: WallpaperProject, path: string | null, options: { dirty?: boolean } = {}): void {
    const selection = project.layers.length > 0 ? [project.layers[project.layers.length - 1]!.id] : [];
    this.lastCoalesceKey = null;
    this.transforming = false;
    this.set({
      project,
      projectPath: path,
      page: "editor",
      selection,
      dirty: options.dirty ?? false,
      undo: [],
      redo: [],
      zoom: 1,
      fitZoom: true,
      lastSavedAt: options.dirty ? null : new Date().toISOString(),
      recoveryPrompt: null,
    });
  }

  closeProject(): void {
    if (!this.confirmDiscard()) return;
    this.set({ project: null, projectPath: null, page: "home", selection: [], dirty: false, undo: [], redo: [] });
  }

  async openProject(): Promise<void> {
    if (!this.confirmDiscard()) return;
    try {
      const result = await api.projects.open();
      if (result.canceled || !result.project) return;
      this.loadProject(result.project, result.record?.path ?? null);
      if (result.missingAssets && result.missingAssets.length > 0) {
        this.toast(
          `${result.missingAssets.length} asset${result.missingAssets.length === 1 ? "" : "s"} missing. Use the Assets panel to locate them.`,
          "error",
        );
      }
      await this.refreshLibrary();
    } catch (error) {
      this.toast(errorMessage(error), "error");
    }
  }

  async openProjectPath(path: string): Promise<void> {
    if (!this.confirmDiscard()) return;
    try {
      const result = await api.projects.openPath(path);
      if (result.canceled || !result.project) return;
      this.loadProject(result.project, result.record?.path ?? path);
      await this.refreshLibrary();
      if (result.missingAssets && result.missingAssets.length > 0) {
        this.toast(`${result.missingAssets.length} missing asset(s) in this project.`, "error");
      }
    } catch (error) {
      this.toast(errorMessage(error), "error");
    }
  }

  async openProjectRecord(record: ProjectRecord): Promise<void> {
    await this.openProjectPath(record.path);
  }

  private pushHistory(project: WallpaperProject, coalesceKey?: string): WallpaperProject[] {
    if (this.transforming) return this.state.undo;
    const now = Date.now();
    if (coalesceKey && coalesceKey === this.lastCoalesceKey && now - this.lastCoalesceAt < 800) {
      return this.state.undo;
    }
    this.lastCoalesceKey = coalesceKey ?? null;
    this.lastCoalesceAt = now;
    return [...this.state.undo, project].slice(-this.undoLimit);
  }

  private commit(next: WallpaperProject, options: { history?: boolean; coalesceKey?: string } = {}): void {
    const current = this.state.project;
    if (!current) return;
    const undo = options.history === false ? this.state.undo : this.pushHistory(current, options.coalesceKey);
    const updated = { ...next, updatedAt: new Date().toISOString() };
    const selection = this.state.selection.filter((id) => updated.layers.some((layer) => layer.id === id));
    this.set({ project: updated, undo, redo: [], dirty: true, selection });
  }

  updateProject(
    updater: (project: WallpaperProject) => WallpaperProject,
    options: { history?: boolean; coalesceKey?: string } = {},
  ): void {
    const current = this.state.project;
    if (!current) return;
    this.commit(updater(current), options);
  }

  renameProject(name: string): void {
    this.updateProject(
      (project) => ({ ...project, name, metadata: { ...project.metadata, name } }),
      { coalesceKey: "rename" },
    );
  }

  updateCanvas(patch: Partial<WallpaperProject["canvas"]>, options: { history?: boolean } = {}): void {
    this.updateProject((project) => ({ ...project, canvas: { ...project.canvas, ...patch } }), {
      coalesceKey: "canvas",
      history: options.history,
    });
  }

  resizeCanvas(width: number, height: number, mode: "stretch" | "cover" | "fit" = "cover"): void {
    this.updateProject((project) => resizeProjectCanvas(project, width, height, { mode }));
  }

  select(ids: string[]): void {
    this.set({ selection: ids });
  }

  selectLayer(id: string, additive = false): void {
    if (additive) {
      const selection = this.state.selection.includes(id)
        ? this.state.selection.filter((entry) => entry !== id)
        : [...this.state.selection, id];
      this.set({ selection });
    } else {
      this.set({ selection: [id] });
    }
  }

  get selectedLayer(): Layer | null {
    const project = this.state.project;
    if (!project) return null;
    return project.layers.find((layer) => layer.id === this.state.selection[0]) ?? null;
  }

  beginTransform(): void {
    if (this.transforming) return;
    const project = this.state.project;
    if (!project) return;
    const undo = this.pushHistory(project);
    this.transforming = true;
    this.set({ undo, redo: [] });
  }

  endTransform(): void {
    this.transforming = false;
    this.lastCoalesceKey = null;
  }

  updateLayer(id: string, patch: Record<string, unknown>, options: { history?: boolean; coalesceKey?: string } = {}): void {
    this.updateProject(
      (project) => ({
        ...project,
        layers: project.layers.map((layer) => (layer.id === id ? ({ ...layer, ...patch } as Layer) : layer)),
      }),
      { coalesceKey: options.coalesceKey ?? `layer-${id}`, history: options.history },
    );
  }

  updateEffects(
    id: string,
    effects: {
      shadow?: Partial<LayerEffects["shadow"]>;
      glow?: Partial<LayerEffects["glow"]>;
      blur?: Partial<LayerEffects["blur"]>;
    },
  ): void {
    this.updateProject(
      (project) => ({
        ...project,
        layers: project.layers.map((layer) =>
          layer.id === id
            ? ({
                ...layer,
                effects: {
                  shadow: { ...layer.effects.shadow, ...(effects.shadow ?? {}) },
                  glow: { ...layer.effects.glow, ...(effects.glow ?? {}) },
                  blur: { ...layer.effects.blur, ...(effects.blur ?? {}) },
                },
              } as Layer)
            : layer,
        ),
      }),
      { coalesceKey: `effects-${id}` },
    );
  }

  addLayer(layer: Layer, options: { select?: boolean } = {}): void {
    this.updateProject((project) => {
      const next = { ...project, layers: [...project.layers, layer] };
      if (layer.type !== "image") return next;
      const asset = this.assetById(layer.assetId);
      return asset ? withAssetRef(next, asset) : next;
    });
    if (options.select !== false) this.set({ selection: [layer.id] });
  }

  assetById(id: string): AssetRecord | undefined {
    return this.state.library?.assets.find((asset) => asset.id === id);
  }

  setLayerAsset(layerId: string, assetId: string): void {
    const asset = this.assetById(assetId);
    if (!asset) return;
    this.updateProject((project) =>
      withAssetRef(
        {
          ...project,
          layers: project.layers.map((layer) =>
            layer.id === layerId && layer.type === "image" ? { ...layer, assetId, name: layer.name } : layer,
          ),
        },
        asset,
      ),
    );
  }

  addTextLayer(): void {
    const project = this.state.project;
    if (!project) return;
    const layer = makeTextLayer({
      name: "Text",
      content: "Your text",
      x: Math.round(project.canvas.width * 0.08),
      y: Math.round(project.canvas.height * 0.42),
      width: Math.round(project.canvas.width * 0.5),
      height: Math.round(project.canvas.height * 0.16),
      fontFamily: "Cinzel",
      fontSize: Math.round(project.canvas.height * 0.07),
      fontWeight: 600,
      color: "#ffffff",
      letterSpacing: 2,
      lineHeight: 1.1,
    });
    this.addLayer(layer);
  }

  addShapeLayer(shape: "rect" | "ellipse" | "line" | "polygon" | "star" = "rect"): void {
    const project = this.state.project;
    if (!project) return;
    const size = Math.round(Math.min(project.canvas.width, project.canvas.height) * 0.22);
    const layer = makeShapeLayer({
      name: shape === "ellipse" ? "Circle" : shape === "line" ? "Line" : "Shape",
      shape,
      x: Math.round((project.canvas.width - size) / 2),
      y: Math.round((project.canvas.height - size) / 2),
      width: size,
      height: shape === "line" ? Math.max(4, Math.round(size * 0.03)) : size,
      fill: shape === "line" ? "#4cc9f0" : "#4cc9f0",
      stroke: "transparent",
      radius: shape === "rect" ? 16 : 0,
      opacity: shape === "line" ? 1 : 0.6,
    });
    this.addLayer(layer);
  }

  addWidgetLayer(kind: "clock" | "date" | "character" | "element" | "weapon" | "resin" | "progress" | "custom" = "clock"): void {
    const project = this.state.project;
    if (!project) return;
    const character = getCharacter(project.metadata.characterId) ?? getCharacter("furina");
    const layer = makeWidgetLayer({
      name: kind[0]!.toUpperCase() + kind.slice(1),
      kind,
      x: Math.round(project.canvas.width * 0.06),
      y: Math.round(project.canvas.height * 0.07),
      width: Math.round(project.canvas.width * 0.3),
      height: Math.round(project.canvas.height * 0.12),
      fontFamily: "Inter",
      fontSize: Math.round(project.canvas.height * 0.045),
      fontWeight: 600,
      color: "#ffffff",
      accent: character?.colors.accent ?? ELEMENT_COLORS.Hydro,
      showPanel: true,
      panelColor: "rgba(8,12,22,0.58)",
      config:
        kind === "character" || kind === "element" || kind === "weapon"
          ? { characterId: character?.id ?? "furina" }
          : kind === "custom"
            ? { text: "Custom widget", label: "Label" }
            : {},
    });
    this.addLayer(layer);
  }

  addEffectLayer(effect: "vignette" | "noise" | "grain" | "glow" = "vignette"): void {
    const project = this.state.project;
    if (!project) return;
    const layer = makeEffectLayer({
      name: effect[0]!.toUpperCase() + effect.slice(1),
      effect,
      x: 0,
      y: 0,
      width: project.canvas.width,
      height: project.canvas.height,
      color: effect === "glow" ? "#4cc9f0" : "#000000",
      intensity: effect === "vignette" ? 0.55 : effect === "glow" ? 0.3 : 0.18,
    });
    this.addLayer(layer);
  }

  addAssetLayer(assetId: string): void {
    const project = this.state.project;
    if (!project) return;
    const asset = this.assetById(assetId);
    if (!asset) return;
    const selected = this.selectedLayer;
    if (selected && selected.type === "image") {
      this.updateProject((current) => withAssetRef({ ...current, layers: current.layers.map((layer) => (layer.id === selected.id ? { ...layer, assetId } : layer)) }, asset));
      this.toast(`Replaced image with ${asset.name}.`, "success");
      return;
    }
    const isBackground = asset.category === "backgrounds";
    let box: { x: number; y: number; width: number; height: number };
    if (isBackground) {
      box = { x: 0, y: 0, width: project.canvas.width, height: project.canvas.height };
    } else if (asset.category === "characters" || asset.category === "character") {
      const height = Math.round(project.canvas.height * 0.88);
      const width = asset.width && asset.height ? Math.round(height * (asset.width / asset.height)) : Math.round(height * 0.67);
      box = {
        x: Math.round(project.canvas.width - width - project.canvas.width * 0.05),
        y: Math.round(project.canvas.height - height),
        width,
        height,
      };
    } else {
      const maxW = project.canvas.width * 0.55;
      const maxH = project.canvas.height * 0.6;
      const ratio = asset.width && asset.height ? asset.width / asset.height : 1;
      let width = maxW;
      let height = width / ratio;
      if (height > maxH) {
        height = maxH;
        width = height * ratio;
      }
      box = {
        x: Math.round((project.canvas.width - width) / 2),
        y: Math.round((project.canvas.height - height) / 2),
        width: Math.round(width),
        height: Math.round(height),
      };
    }
    const layer = makeImageLayer({
      name: asset.name,
      assetId,
      ...box,
      fit: isBackground ? "cover" : "contain",
    });
    this.addLayer(layer);
  }

  addCharacter(character: CharacterProfile): void {
    const project = this.state.project;
    if (!project) return;
    const hasCharacterImage = project.layers.some(
      (layer) => layer.type === "image" && CHARACTER_ASSET_IDS.has(layer.assetId),
    );
    if (hasCharacterImage) {
      this.updateProject((current) => applyCharacter(current, character));
      this.toast(`Switched the character to ${character.name}.`, "success");
      return;
    }
    this.addAssetLayer(character.assetId);
    this.updateProject((current) => ({ ...current, metadata: { ...current.metadata, characterId: character.id } }));
  }

  duplicateSelected(): void {
    const project = this.state.project;
    if (!project) return;
    const selectedIds = this.state.selection;
    if (selectedIds.length === 0) return;
    const copies = project.layers
      .filter((layer) => selectedIds.includes(layer.id))
      .map((layer) => ({ ...JSON.parse(JSON.stringify(layer)), id: createId("layer"), name: `${layer.name} copy`, x: layer.x + 24, y: layer.y + 24 }));
    this.updateProject((current) => ({ ...current, layers: [...current.layers, ...copies] }));
    this.set({ selection: copies.map((layer) => layer.id) });
  }

  nudgeSelected(dx: number, dy: number): void {
    const selection = new Set(this.state.selection);
    if (selection.size === 0) return;
    this.updateProject(
      (project) => ({
        ...project,
        layers: project.layers.map((layer) =>
          selection.has(layer.id) && !layer.locked
            ? { ...layer, x: Math.round(layer.x + dx), y: Math.round(layer.y + dy) }
            : layer,
        ),
      }),
      { coalesceKey: "nudge" },
    );
  }

  alignSelected(edge: "left" | "center" | "right" | "top" | "middle" | "bottom"): void {
    const selection = new Set(this.state.selection);
    if (selection.size === 0) return;
    this.updateProject((project) => ({
      ...project,
      layers: project.layers.map((layer) => {
        if (!selection.has(layer.id) || layer.locked) return layer;
        if (edge === "left") return { ...layer, x: 0 };
        if (edge === "center") return { ...layer, x: Math.round((project.canvas.width - layer.width) / 2) };
        if (edge === "right") return { ...layer, x: Math.round(project.canvas.width - layer.width) };
        if (edge === "top") return { ...layer, y: 0 };
        if (edge === "middle") return { ...layer, y: Math.round((project.canvas.height - layer.height) / 2) };
        return { ...layer, y: Math.round(project.canvas.height - layer.height) };
      }),
    }));
  }

  removeSelected(): void {
    const project = this.state.project;
    if (!project || this.state.selection.length === 0) return;
    const selection = new Set(this.state.selection);
    this.updateProject((current) => ({
      ...current,
      layers: current.layers.filter((layer) => !selection.has(layer.id) || layer.locked),
    }));
    this.set({ selection: [] });
  }

  toggleLayerFlag(id: string, flag: "visible" | "locked"): void {
    const layer = this.state.project?.layers.find((entry) => entry.id === id);
    if (!layer) return;
    this.updateLayer(id, { [flag]: !layer[flag] }, { history: false });
  }

  moveLayer(id: string, direction: -1 | 1): void {
    this.updateProject((project) => {
      const index = project.layers.findIndex((layer) => layer.id === id);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= project.layers.length) return project;
      const layers = [...project.layers];
      const [layer] = layers.splice(index, 1);
      layers.splice(target, 0, layer!);
      return { ...project, layers };
    });
  }

  moveLayerTo(id: string, targetIndex: number): void {
    this.updateProject((project) => {
      const index = project.layers.findIndex((layer) => layer.id === id);
      if (index < 0) return project;
      const layers = [...project.layers];
      const [layer] = layers.splice(index, 1);
      const clamped = Math.max(0, Math.min(layers.length, targetIndex));
      layers.splice(clamped, 0, layer!);
      return { ...project, layers };
    });
  }

  undoAction(): void {
    const { undo, project } = this.state;
    if (!project || undo.length === 0) return;
    const previous = undo[undo.length - 1]!;
    this.set({
      project: previous,
      undo: undo.slice(0, -1),
      redo: [...this.state.redo, project].slice(-this.undoLimit),
      dirty: true,
      selection: this.state.selection.filter((id) => previous.layers.some((layer) => layer.id === id)),
    });
  }

  redoAction(): void {
    const { redo, project } = this.state;
    if (!project || redo.length === 0) return;
    const next = redo[redo.length - 1]!;
    this.set({
      project: next,
      redo: redo.slice(0, -1),
      undo: [...this.state.undo, project].slice(-this.undoLimit),
      dirty: true,
      selection: this.state.selection.filter((id) => next.layers.some((layer) => layer.id === id)),
    });
  }

  async save(saveAs = false): Promise<void> {
    const project = this.state.project;
    if (!project || this.state.saving) return;
    this.set({ saving: true });
    try {
      const previewDataUrl = await renderPreviewDataUrl(project, 1000);
      const result = await api.projects.save({ project, previewDataUrl, saveAs });
      if (result.canceled) {
        this.set({ saving: false });
        return;
      }
      if (result.project) {
        this.set({ project: result.project, projectPath: result.record?.path ?? this.state.projectPath, dirty: false, lastSavedAt: new Date().toISOString() });
      } else {
        this.set({ dirty: false, lastSavedAt: new Date().toISOString() });
      }
      await this.refreshLibrary();
      await this.refreshRecovery();
      this.toast("Project saved.", "success");
    } catch (error) {
      this.toast(errorMessage(error), "error");
    } finally {
      this.set({ saving: false });
    }
  }

  async exportWallpaper(options: ExportOptions): Promise<void> {
    const project = this.state.project;
    if (!project || this.state.exporting) return;
    const jobId = uid("render");
    this.set({ exporting: true, exportJob: jobId, exportProgress: 0, exportMessage: "Preparing render" });
    try {
      const result = await api.render.export({
        project,
        format: options.format,
        quality: options.quality,
        target: options.target,
        setWallpaper: options.setWallpaper,
        destination: options.destination,
        jobId,
      });
      if (result.canceled) {
        this.toast("Export cancelled.");
      } else {
        this.toast(
          options.target === "export"
            ? `Exported ${result.width}×${result.height} wallpaper.`
            : result.monitorNote ?? "Wallpaper generated.",
          "success",
        );
        await this.refreshLibrary();
      }
    } catch (error) {
      this.toast(errorMessage(error), "error");
    } finally {
      this.set({ exporting: false, exportJob: null, exportProgress: null, exportMessage: null });
    }
  }

  async cancelExport(): Promise<void> {
    const job = this.state.exportJob;
    if (!job) return;
    await api.render.cancel(job).catch(() => undefined);
  }

  async setWallpaper(target: "wallpaper-primary" | "wallpaper-all" = "wallpaper-all"): Promise<void> {
    const settings = this.state.library?.settings;
    await this.exportWallpaper({
      format: settings?.general.defaultExportFormat ?? "png",
      quality: settings?.general.defaultQuality ?? 0.92,
      target,
      setWallpaper: true,
    });
  }

  async saveAsTemplate(name?: string, category?: string): Promise<void> {
    const project = this.state.project;
    if (!project) return;
    try {
      const record = await api.templates.save(project, { name: name ?? project.name, category: category ?? "Minimal" });
      await this.refreshLibrary();
      this.toast(`Saved template “${record.name}”.`, "success");
    } catch (error) {
      this.toast(errorMessage(error), "error");
    }
  }

  async importAssets(): Promise<AssetRecord[]> {
    try {
      const result = await api.assets.import();
      if (result.canceled) return [];
      await this.refreshLibrary();
      if (result.assets.length > 0) this.toast(`Imported ${result.assets.length} asset${result.assets.length === 1 ? "" : "s"}.`, "success");
      return result.assets;
    } catch (error) {
      this.toast(errorMessage(error), "error");
      return [];
    }
  }

  async importFonts(): Promise<void> {
    try {
      const result = await api.fonts.import();
      if (result.canceled) return;
      const [fonts] = await Promise.all([api.fonts.list(), this.refreshLibrary()]);
      this.set({ fonts });
      this.toast("Fonts imported.", "success");
    } catch (error) {
      this.toast(errorMessage(error), "error");
    }
  }

  async updateSettings(patch: Partial<Settings>): Promise<void> {
    try {
      const settings = await api.settings.update(patch);
      if (this.state.library) {
        this.set({ library: { ...this.state.library, settings } });
      }
      applyTheme(settings.general.theme);
      await api.app.setTheme(settings.general.theme);
    } catch (error) {
      this.toast(errorMessage(error), "error");
    }
  }

  async autosave(): Promise<void> {
    const { project, dirty, ready } = this.state;
    if (!ready || !project || !dirty || this.autosaving) return;
    this.autosaving = true;
    try {
      await api.projects.recoverySave(project);
      this.set({ lastAutosaveAt: new Date().toISOString() });
      await this.refreshRecovery();
    } catch (error) {
      console.warn("Autosave failed", error);
    } finally {
      this.autosaving = false;
    }
  }

  async duplicateProject(record: ProjectRecord): Promise<void> {
    try {
      const result = await api.projects.openPath(record.path);
      if (!result.project) return;
      const copy = cloneProject(result.project, `${result.project.name} Copy`);
      this.loadProject(copy, null, { dirty: true });
      await this.save(true);
    } catch (error) {
      this.toast(errorMessage(error), "error");
    }
  }

  async deleteProject(record: ProjectRecord): Promise<void> {
    if (!window.confirm(`Move “${record.name}” to the trash?`)) return;
    try {
      await api.projects.delete(record.id);
      if (this.state.project?.id === record.id) this.closeProject();
      await this.refreshLibrary();
      this.toast("Project moved to trash.", "success");
    } catch (error) {
      this.toast(errorMessage(error), "error");
    }
  }

  async toggleProjectFavorite(record: ProjectRecord): Promise<void> {
    try {
      await api.projects.favorite(record.id, !record.favorite);
      await this.refreshLibrary();
    } catch (error) {
      this.toast(errorMessage(error), "error");
    }
  }

  async applyStoredWallpaper(id: string): Promise<void> {
    const record = this.state.library?.wallpapers.find((entry) => entry.id === id);
    if (!record) return;
    try {
      const result = await api.wallpapers.set(record.path);
      this.toast(result.ok ? result.message : result.message, result.ok ? "success" : "error");
    } catch (error) {
      this.toast(errorMessage(error), "error");
    }
  }

  async nextRotation(): Promise<void> {
    try {
      const result = await api.wallpapers.rotationNext();
      this.toast(result.message, result.ok ? "success" : "error");
      await this.refreshLibrary();
    } catch (error) {
      this.toast(errorMessage(error), "error");
    }
  }
}

export const studio = new StudioStore();

export type { StudioState };

export function useStudio(): StudioState {
  return useSyncExternalStore(studio.subscribe, studio.getSnapshot, studio.getSnapshot);
}
