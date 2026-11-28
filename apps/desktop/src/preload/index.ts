import { contextBridge, ipcRenderer } from "electron";
import type { WallpaperProject } from "@gwg/core";
import { CH } from "../shared/channels.js";
import type {
  AiGenerateRequest,
  AppInfo,
  GwgApi,
  LibrarySnapshot,
  RenderRequest,
  SaveProjectRequest,
  Settings,
} from "../shared/types.js";

function subscribe<Payload>(channel: string, callback: (payload: Payload) => void): () => void {
  const listener = (_event: Electron.IpcRendererEvent, payload: Payload) => callback(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

const api: GwgApi = {
  platform: process.platform,
  versions: {
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
  },
  app: {
    info: () => ipcRenderer.invoke(CH.appInfo) as Promise<AppInfo>,
    openPath: (target: string) => ipcRenderer.invoke(CH.appOpenPath, target),
    openExternal: (url: string) => ipcRenderer.invoke(CH.appOpenExternal, url),
    setTheme: (theme) => ipcRenderer.invoke(CH.appSetTheme, theme),
    onOpenPath: (callback) => subscribe<string>(CH.appOpenPath, callback),
  },
  window: {
    minimize: () => ipcRenderer.invoke(CH.windowMinimize),
    maximize: () => ipcRenderer.invoke(CH.windowMaximize) as Promise<boolean>,
    close: () => ipcRenderer.invoke(CH.windowClose),
    isMaximized: () => ipcRenderer.invoke(CH.windowIsMaximized) as Promise<boolean>,
    onMaximizedChanged: (callback) => subscribe<boolean>(CH.windowMaximizedChanged, callback),
  },
  menu: {
    onAction: (callback) => subscribe<string>(CH.menuAction, callback),
  },
  library: {
    snapshot: () => ipcRenderer.invoke(CH.librarySnapshot) as Promise<LibrarySnapshot>,
    refresh: () => ipcRenderer.invoke(CH.libraryRefresh) as Promise<LibrarySnapshot>,
    paths: () => ipcRenderer.invoke(CH.libraryPaths),
    builtinManifest: () => ipcRenderer.invoke(CH.builtinManifest),
    builtinUrl: (relativePath: string) =>
      `gwg://builtin/${relativePath
        .replace(/\\/g, "/")
        .replace(/^\/+/, "")
        .split("/")
        .map(encodeURIComponent)
        .join("/")}`,
    assetUrl: (assetId: string) => `gwg://asset/${encodeURIComponent(assetId)}`,
    fileUrl: (relativePath: string) =>
      `gwg://file/${relativePath
        .replace(/\\/g, "/")
        .replace(/^\/+/, "")
        .split("/")
        .map(encodeURIComponent)
        .join("/")}`,
  },
  settings: {
    get: () => ipcRenderer.invoke(CH.settingsGet) as Promise<Settings>,
    update: (patch: Partial<Settings>) => ipcRenderer.invoke(CH.settingsUpdate, patch) as Promise<Settings>,
  },
  projects: {
    save: (request: SaveProjectRequest) => ipcRenderer.invoke(CH.projectSave, request),
    open: () => ipcRenderer.invoke(CH.projectOpen),
    openPath: (filePath: string) => ipcRenderer.invoke(CH.projectOpenPath, filePath),
    delete: (id: string) => ipcRenderer.invoke(CH.projectDelete, id),
    favorite: (id: string, favorite: boolean) => ipcRenderer.invoke(CH.projectFavorite, id, favorite),
    savePreview: (id: string, dataUrl: string) => ipcRenderer.invoke(CH.projectPreview, id, dataUrl),
    package: (id: string) => ipcRenderer.invoke(CH.projectPackage, id),
    recoveryList: () => ipcRenderer.invoke(CH.projectRecoveryList),
    recoveryRead: (id: string) => ipcRenderer.invoke(CH.projectRecoveryRead, id),
    recoverySave: (project: WallpaperProject, previewDataUrl?: string) =>
      ipcRenderer.invoke(CH.projectRecoverySave, project, previewDataUrl),
    recoveryDelete: (id: string) => ipcRenderer.invoke(CH.projectRecoveryDelete, id),
  },
  templates: {
    save: (project, options) => ipcRenderer.invoke(CH.templateSave, project, options),
    import: () => ipcRenderer.invoke(CH.templateImport),
    export: (id: string) => ipcRenderer.invoke(CH.templateExport, id),
    read: (id: string) => ipcRenderer.invoke(CH.templateRead, id),
    delete: (id: string) => ipcRenderer.invoke(CH.templateDelete, id),
  },
  assets: {
    import: () => ipcRenderer.invoke(CH.assetsImport),
    delete: (id: string) => ipcRenderer.invoke(CH.assetsDelete, id),
    favorite: (id: string, favorite: boolean) => ipcRenderer.invoke(CH.assetsFavorite, id, favorite),
    locate: (id: string) => ipcRenderer.invoke(CH.assetsLocate, id),
  },
  fonts: {
    import: () => ipcRenderer.invoke(CH.fontsImport),
    list: () => ipcRenderer.invoke(CH.fontsList),
  },
  render: {
    generate: (request: RenderRequest) => ipcRenderer.invoke(CH.renderGenerate, request),
    export: (request: RenderRequest) => ipcRenderer.invoke(CH.renderExport, request),
    cancel: (jobId: string) => ipcRenderer.invoke(CH.renderCancel, jobId),
    onProgress: (callback) => subscribe(CH.renderProgress, callback),
  },
  monitors: {
    list: () => ipcRenderer.invoke(CH.monitorsList),
  },
  wallpapers: {
    set: (path: string) => ipcRenderer.invoke(CH.wallpaperSet, path),
    delete: (id: string) => ipcRenderer.invoke(CH.wallpaperDelete, id),
    favorite: (id: string, favorite: boolean) => ipcRenderer.invoke(CH.wallpaperFavorite, id, favorite),
    reveal: (path: string) => ipcRenderer.invoke(CH.wallpaperReveal, path),
    rotationNext: () => ipcRenderer.invoke(CH.rotationNext),
    rotationStatus: () => ipcRenderer.invoke(CH.rotationStatus),
  },
  ai: {
    test: () => ipcRenderer.invoke(CH.aiTest),
    generate: (request: AiGenerateRequest) => ipcRenderer.invoke(CH.aiGenerate, request),
    localDesign: (request: AiGenerateRequest) => ipcRenderer.invoke(CH.aiLocalDesign, request),
    setKey: (key: string) => ipcRenderer.invoke(CH.aiSetKey, key),
    hasKey: () => ipcRenderer.invoke(CH.aiHasKey),
  },
};

contextBridge.exposeInMainWorld("gwg", api);
