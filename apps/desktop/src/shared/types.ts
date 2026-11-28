import type {
  AssetRecord,
  ExportFormat,
  MonitorInfo,
  WallpaperProject,
  WallpaperTemplate,
} from "@gwg/core";

export type { AssetRecord, ExportFormat, MonitorInfo, WallpaperProject, WallpaperTemplate };

export interface AppPaths {
  root: string;
  assets: string;
  projects: string;
  wallpapers: string;
  templates: string;
  cache: string;
  recovery: string;
  fonts: string;
  previews: string;
  libraryFile: string;
}

export interface ProjectRecord {
  id: string;
  name: string;
  path: string;
  thumbnail?: string;
  createdAt: string;
  updatedAt: string;
  favorite: boolean;
  templateId?: string;
  canvas: { width: number; height: number };
  missingAssets?: string[];
}

export interface WallpaperRecord {
  id: string;
  projectId?: string;
  projectName: string;
  path: string;
  thumbnail?: string;
  width: number;
  height: number;
  format: ExportFormat;
  hash: string;
  createdAt: string;
  favorite: boolean;
  target?: string;
}

export interface UserTemplateRecord {
  id: string;
  name: string;
  path: string;
  category: string;
  createdAt: string;
  preview?: string;
}

export type Language = "en" | "id" | "ja" | "zh";
export type ThemeMode = "dark" | "light" | "system";
export type AiProvider = "openai" | "openrouter" | "gemini" | "ollama" | "custom";
export type Platform =
  | "aix"
  | "android"
  | "darwin"
  | "freebsd"
  | "haiku"
  | "linux"
  | "openbsd"
  | "sunos"
  | "win32"
  | "cygwin"
  | "netbsd";

export interface RotationSettings {
  enabled: boolean;
  paused: boolean;
  intervalMinutes: number;
  mode: "sequential" | "random";
  collection: "all" | "favorites";
}

export interface Settings {
  general: {
    language: Language;
    theme: ThemeMode;
    autosaveSeconds: number;
    defaultExportFormat: ExportFormat;
    defaultQuality: number;
  };
  rendering: {
    cacheEnabled: boolean;
    cacheMaxMb: number;
    maxUndoStates: number;
  };
  wallpaper: {
    defaultTarget: "primary" | "all";
    minimizeToTray: boolean;
    startMinimized: boolean;
    launchAtLogin: boolean;
    rotation: RotationSettings;
  };
  ai: {
    provider: AiProvider;
    baseUrl: string;
    model: string;
    hasKey: boolean;
  };
  privacy: {
    telemetry: boolean;
    crashReports: boolean;
    cloudFeatures: boolean;
  };
  storage: {
    root: string;
  };
}

export interface LibraryState {
  version: number;
  assets: AssetRecord[];
  projects: ProjectRecord[];
  wallpapers: WallpaperRecord[];
  templates: UserTemplateRecord[];
  recentProjects: string[];
  settings: Settings;
  lastRotationIndex?: number;
  lastRotationAt?: number;
}

export interface LibrarySnapshot {
  assets: AssetRecord[];
  projects: ProjectRecord[];
  wallpapers: WallpaperRecord[];
  templates: UserTemplateRecord[];
  recentProjects: string[];
  settings: Settings;
  paths: AppPaths;
  app: AppInfo;
}

export interface AppInfo {
  name: string;
  version: string;
  electron: string;
  chrome: string;
  node: string;
  platform: Platform;
  arch: string;
  isPackaged: boolean;
  userData: string;
  online: boolean;
  pendingOpenPath?: string;
}

export interface BuiltinManifest {
  version: number;
  generatedAt: string;
  note: string;
  characters: Array<{
    assetId: string;
    characterId: string;
    name: string;
    category: string;
    path: string;
    width: number;
    height: number;
    source: string;
  }>;
  backgrounds: Array<{
    assetId: string;
    name: string;
    category: string;
    path: string;
    width: number;
    height: number;
    source: string;
  }>;
  fonts: Array<{ family: string; path: string; weights: string }>;
  templatePreviews: Record<string, string>;
  icons: Record<string, string>;
  sample?: { path: string; preview: string; name: string };
}

export interface SaveProjectRequest {
  project: WallpaperProject;
  previewDataUrl?: string;
  saveAs?: boolean;
}

export interface SaveProjectResult {
  canceled: boolean;
  project?: WallpaperProject;
  record?: ProjectRecord;
}

export interface OpenProjectResult {
  canceled: boolean;
  project?: WallpaperProject;
  record?: ProjectRecord;
  missingAssets?: Array<{ id: string; name: string }>;
}

export interface RenderProgressEvent {
  jobId: string;
  progress: number;
  message?: string;
}

export interface RenderRequest {
  project: WallpaperProject;
  format: ExportFormat;
  quality: number;
  target: "export" | "wallpaper-primary" | "wallpaper-all" | "preview";
  jobId?: string;
  destination?: string;
  setWallpaper?: boolean;
  cacheKey?: string;
}

export interface RenderResult {
  canceled?: boolean;
  id: string;
  path: string;
  width: number;
  height: number;
  format: ExportFormat;
  durationMs: number;
  bytes: number;
  previewDataUrl?: string;
  cached: boolean;
  wallpaper?: WallpaperRecord;
  monitorNote?: string;
}

export interface AiGenerateRequest {
  prompt: string;
  width: number;
  height: number;
  characterId?: string;
  templateId?: string;
}

export interface AiGenerateResult {
  project: WallpaperProject;
  explanation: string;
  provider: string;
}

export interface AiTestResult {
  ok: boolean;
  message: string;
  models?: string[];
}

export interface ImportAssetsResult {
  assets: AssetRecord[];
  canceled: boolean;
}

export interface RecoveryEntry {
  id: string;
  name: string;
  updatedAt: string;
  path: string;
  canvas: { width: number; height: number };
  previewDataUrl?: string;
}

export interface MonitorPayload {
  monitors: MonitorInfo[];
  primaryId?: number;
}

export interface GwgApi {
  platform: Platform;
  versions: { electron: string; chrome: string; node: string };
  app: {
    info(): Promise<AppInfo>;
    openPath(target: string): Promise<void>;
    openExternal(url: string): Promise<void>;
    setTheme(theme: "dark" | "light" | "system"): Promise<void>;
    onOpenPath(callback: (path: string) => void): () => void;
  };
  window: {
    minimize(): Promise<void>;
    maximize(): Promise<boolean>;
    close(): Promise<void>;
    isMaximized(): Promise<boolean>;
    onMaximizedChanged(callback: (maximized: boolean) => void): () => void;
  };
  menu: {
    onAction(callback: (action: string) => void): () => void;
  };
  library: {
    snapshot(): Promise<LibrarySnapshot>;
    refresh(): Promise<LibrarySnapshot>;
    paths(): Promise<AppPaths>;
    builtinManifest(): Promise<BuiltinManifest>;
    builtinUrl(relativePath: string): string;
    assetUrl(assetId: string): string;
    fileUrl(relativePath: string): string;
  };
  settings: {
    get(): Promise<Settings>;
    update(patch: Partial<Settings>): Promise<Settings>;
  };
  projects: {
    save(request: SaveProjectRequest): Promise<SaveProjectResult>;
    open(): Promise<OpenProjectResult>;
    openPath(path: string): Promise<OpenProjectResult>;
    delete(id: string): Promise<void>;
    favorite(id: string, favorite: boolean): Promise<void>;
    savePreview(id: string, dataUrl: string): Promise<void>;
    package(id: string): Promise<{ canceled: boolean; path?: string }>;
    recoveryList(): Promise<RecoveryEntry[]>;
    recoveryRead(id: string): Promise<WallpaperProject | null>;
    recoverySave(project: WallpaperProject, previewDataUrl?: string): Promise<void>;
    recoveryDelete(id: string): Promise<void>;
  };
  templates: {
    save(project: WallpaperProject, options?: { name?: string; category?: string; description?: string }): Promise<UserTemplateRecord>;
    import(): Promise<{ canceled: boolean; template?: WallpaperTemplate; record?: UserTemplateRecord }>;
    export(id: string): Promise<{ canceled: boolean; path?: string }>;
    read(id: string): Promise<WallpaperTemplate | null>;
    delete(id: string): Promise<void>;
  };
  assets: {
    import(): Promise<ImportAssetsResult>;
    delete(id: string): Promise<void>;
    favorite(id: string, favorite: boolean): Promise<void>;
    locate(id: string): Promise<{ canceled: boolean; asset?: AssetRecord }>;
  };
  fonts: {
    import(): Promise<{ canceled: boolean; fonts: Array<{ family: string; path: string; url: string }> }>;
    list(): Promise<Array<{ family: string; path: string; url: string }>>;
  };
  render: {
    generate(request: RenderRequest): Promise<RenderResult>;
    export(request: RenderRequest): Promise<RenderResult>;
    cancel(jobId: string): Promise<void>;
    onProgress(callback: (event: RenderProgressEvent) => void): () => void;
  };
  monitors: {
    list(): Promise<MonitorPayload>;
  };
  wallpapers: {
    set(path: string): Promise<{ ok: boolean; message: string }>;
    delete(id: string): Promise<void>;
    favorite(id: string, favorite: boolean): Promise<void>;
    reveal(path: string): Promise<void>;
    rotationNext(): Promise<{ ok: boolean; message: string }>;
    rotationStatus(): Promise<{ enabled: boolean; paused: boolean; nextAt?: string }>;
  };
  ai: {
    test(): Promise<AiTestResult>;
    generate(request: AiGenerateRequest): Promise<AiGenerateResult>;
    localDesign(request: AiGenerateRequest): Promise<AiGenerateResult>;
    setKey(key: string): Promise<{ ok: boolean }>;
    hasKey(): Promise<boolean>;
  };
}
