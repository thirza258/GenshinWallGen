import {
  BrowserWindow,
  Menu,
  Tray,
  app,
  dialog,
  ipcMain,
  nativeImage,
  nativeTheme,
  net,
  protocol,
  shell,
} from "electron";
import { existsSync } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { APP_NAME, APP_VERSION, type WallpaperProject } from "@gwg/core";
import { CH } from "../shared/channels.js";
import type {
  AiGenerateRequest,
  AppInfo,
  LibrarySnapshot,
  RenderRequest,
  SaveProjectRequest,
  Settings as AppSettings,
} from "../shared/types.js";
import { AiService } from "./ai.js";
import { builtinPath, builtinUrl, getBuiltinIconPath, readBuiltinManifest } from "./builtin.js";
import { LibraryStore, getAppPaths, isInside } from "./library.js";
import { listMonitors } from "./monitors.js";
import { ProjectService } from "./projects.js";
import { RenderService } from "./render-service.js";
import { RotationService } from "./rotation.js";
import { SecretsStore } from "./secrets.js";
import { PROVIDER_DEFAULT_MODELS, PROVIDER_DEFAULT_URLS } from "./settings.js";

protocol.registerSchemesAsPrivileged([
  {
    scheme: "gwg",
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

const isDev = !app.isPackaged;
app.setName(APP_NAME);
let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let library: LibraryStore;
let projects: ProjectService;
let renderService: RenderService;
let rotation: RotationService;
let secrets: SecretsStore;
let ai: AiService;
let pendingOpenPath: string | null = findProjectArgument(process.argv);
let isQuitting = false;

function findProjectArgument(argv: string[]): string | null {
  for (const arg of argv) {
    if (/\.(gwg|gwgpack)$/i.test(arg) && existsSync(arg)) return path.resolve(arg);
  }
  return null;
}

function getWindow(): BrowserWindow | null {
  return mainWindow && !mainWindow.isDestroyed() ? mainWindow : null;
}

function sendOpenPath(filePath: string): void {
  const window = getWindow();
  if (window) {
    window.webContents.send(CH.appOpenPath, filePath);
    if (window.isMinimized()) window.restore();
    window.show();
    window.focus();
  } else {
    pendingOpenPath = filePath;
  }
}

function applyLoginSettings(settings: AppSettings): void {
  if (process.platform !== "win32" && process.platform !== "darwin") return;
  try {
    app.setLoginItemSettings({
      openAtLogin: settings.wallpaper.launchAtLogin,
      args: settings.wallpaper.startMinimized ? ["--hidden"] : [],
    });
  } catch (error) {
    console.warn("Unable to update the login item setting", error);
  }
}

function appInfo(): AppInfo {
  return {
    name: APP_NAME,
    version: APP_VERSION,
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
    platform: process.platform,
    arch: process.arch,
    isPackaged: app.isPackaged,
    userData: app.getPath("userData"),
    online: net.isOnline(),
    pendingOpenPath: pendingOpenPath ?? undefined,
  };
}

async function snapshot(): Promise<LibrarySnapshot> {
  return library.snapshot(appInfo());
}

function buildMenu(): void {
  const send = (action: string) => () => getWindow()?.webContents.send(CH.menuAction, action);
  const template: Electron.MenuItemConstructorOptions[] = [
    ...(process.platform === "darwin"
      ? [
          {
            label: APP_NAME,
            submenu: [
              { role: "about" as const },
              { type: "separator" as const },
              { label: "Settings…", accelerator: "CmdOrCtrl+,", click: send("open-settings") },
              { type: "separator" as const },
              { role: "hide" as const },
              { role: "hideOthers" as const },
              { role: "unhide" as const },
              { type: "separator" as const },
              { role: "quit" as const },
            ],
          },
        ]
      : []),
    {
      label: "File",
      submenu: [
        { label: "New Wallpaper", accelerator: "CmdOrCtrl+N", click: send("new-project") },
        { label: "Open Project…", accelerator: "CmdOrCtrl+O", click: send("open-project") },
        { type: "separator" },
        { label: "Save", accelerator: "CmdOrCtrl+S", click: send("save-project") },
        { label: "Save As…", accelerator: "CmdOrCtrl+Shift+S", click: send("save-project-as") },
        { type: "separator" },
        { label: "Export Wallpaper…", accelerator: "CmdOrCtrl+E", click: send("export-wallpaper") },
        { label: "Preview", accelerator: "CmdOrCtrl+P", click: send("open-preview") },
        { type: "separator" },
        { label: "Settings", accelerator: "CmdOrCtrl+,", click: send("open-settings") },
        ...(process.platform === "darwin" ? [] : [{ type: "separator" as const }, { role: "quit" as const }]),
      ],
    },
    {
      label: "Edit",
      submenu: [
        { label: "Undo", accelerator: "CmdOrCtrl+Z", click: send("undo") },
        { label: "Redo", accelerator: "CmdOrCtrl+Shift+Z", click: send("redo") },
        { type: "separator" },
        { label: "Duplicate Layer", accelerator: "CmdOrCtrl+D", click: send("duplicate-layer") },
        { label: "Delete Layer", accelerator: "Delete", click: send("delete-layer") },
        { type: "separator" },
        { role: "cut" },
        { role: "copy" },
        { role: "paste" },
        { role: "selectAll" },
      ],
    },
    {
      label: "View",
      submenu: [
        { label: "Home", accelerator: "CmdOrCtrl+1", click: send("open-home") },
        { label: "Templates", accelerator: "CmdOrCtrl+2", click: send("open-templates") },
        { label: "Characters", accelerator: "CmdOrCtrl+3", click: send("open-characters") },
        { label: "Library", accelerator: "CmdOrCtrl+4", click: send("open-library") },
        { type: "separator" },
        { label: "Zoom In", accelerator: "CmdOrCtrl+=", click: send("zoom-in") },
        { label: "Zoom Out", accelerator: "CmdOrCtrl+-", click: send("zoom-out") },
        { label: "Fit to Window", accelerator: "CmdOrCtrl+0", click: send("zoom-fit") },
        { type: "separator" },
        { role: "togglefullscreen" },
        { role: "toggleDevTools" },
      ],
    },
    {
      label: "Wallpaper",
      submenu: [
        { label: "Set Preview on Desktop", click: send("set-wallpaper") },
        { label: "Next Rotation Wallpaper", click: send("next-wallpaper") },
        { label: "AI Design Assistant", accelerator: "CmdOrCtrl+Shift+A", click: send("open-ai") },
      ],
    },
    {
      label: "Help",
      submenu: [
        { label: "About GenshinWallGen", click: send("about") },
        { label: "Open Data Folder", click: () => void shell.openPath(library.paths.root) },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function buildTray(): void {
  try {
    const image = nativeImage.createFromPath(getBuiltinIconPath("tray"));
    tray = new Tray(image.resize({ width: 22, height: 22 }));
    tray.setToolTip(APP_NAME);
    tray.setContextMenu(
      Menu.buildFromTemplate([
        {
          label: "Show GenshinWallGen",
          click: () => {
            getWindow()?.show();
            getWindow()?.focus();
          },
        },
        { label: "New Wallpaper", click: () => getWindow()?.webContents.send(CH.menuAction, "new-project") },
        { label: "Open Project…", click: () => getWindow()?.webContents.send(CH.menuAction, "open-project") },
        { type: "separator" },
        { label: "Next Rotation Wallpaper", click: () => void rotation.next(true) },
        {
          label: "Pause Rotation",
          type: "checkbox",
          checked: false,
          click: (item) => void rotation.pause(item.checked),
        },
        { type: "separator" },
        {
          label: "Quit",
          click: () => {
            isQuitting = true;
            app.quit();
          },
        },
      ]),
    );
    tray.on("double-click", () => {
      getWindow()?.show();
      getWindow()?.focus();
    });
  } catch (error) {
    console.warn("System tray is unavailable in this session.", error);
    tray = null;
  }
}

function createWindow(): void {
  const iconPath = getBuiltinIconPath("app");
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1080,
    minHeight: 680,
    show: false,
    backgroundColor: "#070b12",
    title: APP_NAME,
    icon: existsSync(iconPath) ? iconPath : undefined,
    titleBarStyle: process.platform === "darwin" ? "hiddenInset" : "default",
    autoHideMenuBar: process.platform !== "darwin",
    webPreferences: {
      preload: path.join(__dirname, "../preload/index.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });

  mainWindow.once("ready-to-show", () => {
    if (library?.getSettings().wallpaper.startMinimized && tray) return;
    mainWindow?.show();
  });

  mainWindow.on("maximize", () => mainWindow?.webContents.send(CH.windowMaximizedChanged, true));
  mainWindow.on("unmaximize", () => mainWindow?.webContents.send(CH.windowMaximizedChanged, false));

  mainWindow.on("close", (event) => {
    if (isQuitting) return;
    const settings = library?.getSettings();
    if (settings?.wallpaper.minimizeToTray && tray) {
      event.preventDefault();
      mainWindow?.hide();
    }
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
    return { action: "deny" };
  });

  mainWindow.webContents.on("will-navigate", (event, url) => {
    const devUrl = process.env.ELECTRON_RENDERER_URL;
    if (devUrl && url.startsWith(devUrl)) return;
    if (url.startsWith("file://")) return;
    event.preventDefault();
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
  });

  if (isDev && process.env.ELECTRON_RENDERER_URL) {
    void mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    void mainWindow.loadFile(path.join(__dirname, "../renderer/index.html"));
  }
}

async function registerProtocol(): Promise<void> {
  protocol.handle("gwg", async (request) => {
    try {
      const url = new URL(request.url);
      let filePath: string;
      switch (url.hostname) {
        case "builtin": {
          filePath = builtinPath(decodeURIComponent(url.pathname.replace(/^\/+/, "")));
          break;
        }
        case "asset": {
          const id = decodeURIComponent(url.pathname.replace(/^\/+/, ""));
          const asset = library.getAsset(id);
          if (!asset) return new Response("Asset not found", { status: 404 });
          filePath = library.resolveAssetPath(asset);
          break;
        }
        case "font": {
          const filename = path.basename(decodeURIComponent(url.pathname.replace(/^\/+/, "")));
          filePath = path.join(library.paths.fonts, filename);
          if (!isInside(library.paths.fonts, filePath)) return new Response("Forbidden", { status: 403 });
          break;
        }
        case "file": {
          // Only generated preview thumbnails are exposed to the renderer.
          const relative = decodeURIComponent(url.pathname.replace(/^\/+/, ""));
          filePath = path.resolve(library.paths.root, relative);
          if (!isInside(library.paths.previews, filePath)) return new Response("Forbidden", { status: 403 });
          break;
        }
        default:
          return new Response("Not found", { status: 404 });
      }
      if (!existsSync(filePath)) return new Response("Not found", { status: 404 });
      const response = await net.fetch(pathToFileURL(filePath).toString());
      const headers = new Headers(response.headers);
      headers.set("Access-Control-Allow-Origin", "*");
      headers.set("Cache-Control", "public, max-age=3600");
      return new Response(response.body, { status: response.status, headers });
    } catch (error) {
      console.error("Failed to serve gwg:// resource", error);
      return new Response("Unable to load resource", { status: 500 });
    }
  });
}

function registerIpc(): void {
  ipcMain.handle(CH.appInfo, async () => {
    const info = appInfo();
    pendingOpenPath = null;
    return info;
  });
  ipcMain.handle(CH.appOpenExternal, async (_event, url: string) => {
    const parsed = new URL(url);
    if (!["https:", "http:", "mailto:"].includes(parsed.protocol)) {
      throw new Error("Only web and mail links can be opened.");
    }
    await shell.openExternal(parsed.toString());
  });
  ipcMain.handle(CH.appOpenPath, async (_event, target: string) => {
    const resolved = path.resolve(target);
    const allowed = isInside(library.paths.root, resolved) || isInside(path.dirname(getBuiltinIconPath("app")), resolved);
    if (!allowed) throw new Error("Refusing to open a path outside the app data folder.");
    if (!existsSync(resolved)) throw new Error("That file or folder no longer exists.");
    const error = await shell.openPath(resolved);
    if (error) throw new Error(error);
  });
  ipcMain.handle(CH.appSetTheme, async (_event, theme: AppSettings["general"]["theme"]) => {
    nativeTheme.themeSource = theme === "system" ? "system" : theme;
  });

  ipcMain.handle(CH.windowMinimize, () => getWindow()?.minimize());
  ipcMain.handle(CH.windowMaximize, () => {
    const window = getWindow();
    if (!window) return false;
    if (window.isMaximized()) window.unmaximize();
    else window.maximize();
    return window.isMaximized();
  });
  ipcMain.handle(CH.windowClose, () => getWindow()?.close());
  ipcMain.handle(CH.windowIsMaximized, () => getWindow()?.isMaximized() ?? false);

  ipcMain.handle(CH.librarySnapshot, () => snapshot());
  ipcMain.handle(CH.libraryRefresh, () => snapshot());
  ipcMain.handle(CH.libraryPaths, () => library.paths);
  ipcMain.handle(CH.builtinManifest, () => readBuiltinManifest());
  ipcMain.handle(CH.builtinUrl, (_event, relativePath: string) => builtinUrl(relativePath));

  ipcMain.handle(CH.settingsGet, () => library.getSettings());
  ipcMain.handle(CH.settingsUpdate, async (_event, patch: Partial<AppSettings>) => {
    const previous = library.getSettings();
    const updated = await library.updateSettings(patch);
    applyLoginSettings(updated);
    if (updated.general.theme !== previous.general.theme) {
      nativeTheme.themeSource = updated.general.theme === "system" ? "system" : updated.general.theme;
    }
    if (
      updated.ai.provider !== previous.ai.provider &&
      !updated.ai.baseUrl.trim()
    ) {
      const defaults = {
        baseUrl: PROVIDER_DEFAULT_URLS[updated.ai.provider],
        model: PROVIDER_DEFAULT_MODELS[updated.ai.provider],
      };
      const withDefaults = await library.updateSettings({ ai: { ...updated.ai, ...defaults } });
      return withDefaults;
    }
    return updated;
  });

  ipcMain.handle(CH.projectSave, (_event, request: SaveProjectRequest) => projects.saveProject(getWindow(), request));
  ipcMain.handle(CH.projectOpen, () => projects.openProject(getWindow()));
  ipcMain.handle(CH.projectOpenPath, (_event, filePath: string) => projects.openProjectPath(filePath));
  ipcMain.handle(CH.projectDelete, (_event, id: string) => projects.deleteProject(id));
  ipcMain.handle(CH.projectFavorite, async (_event, id: string, favorite: boolean) => {
    await library.setProjectFavorite(id, favorite);
  });
  ipcMain.handle(CH.projectPreview, (_event, id: string, dataUrl: string) => projects.saveProjectPreview(id, dataUrl));
  ipcMain.handle(CH.projectRecoveryList, () => library.listRecovery());
  ipcMain.handle(CH.projectRecoveryRead, (_event, id: string) => library.readRecovery(id));
  ipcMain.handle(CH.projectRecoverySave, (_event, project: WallpaperProject, previewDataUrl?: string) =>
    library.saveRecovery(project, previewDataUrl),
  );
  ipcMain.handle(CH.projectRecoveryDelete, (_event, id: string) => library.deleteRecovery(id));
  ipcMain.handle(CH.projectPackage, (_event, id: string) => projects.packageProject(getWindow(), id));

  ipcMain.handle(CH.templateSave, (_event, project: WallpaperProject, options?: { name?: string; category?: string; description?: string }) =>
    projects.saveTemplate(project, options),
  );
  ipcMain.handle(CH.templateImport, () => projects.importTemplate(getWindow()));
  ipcMain.handle(CH.templateExport, (_event, id: string) => projects.exportTemplate(getWindow(), id));
  ipcMain.handle(CH.templateRead, (_event, id: string) => projects.readTemplate(id));
  ipcMain.handle(CH.templateDelete, (_event, id: string) => projects.deleteTemplate(id));

  ipcMain.handle(CH.assetsImport, async () => {
    const window = getWindow();
    const result = window
      ? await dialog.showOpenDialog(window, {
          title: "Import images or fonts",
          properties: ["openFile", "multiSelections"],
          filters: [
            { name: "Images and fonts", extensions: ["png", "jpg", "jpeg", "webp", "gif", "svg", "ttf", "otf", "woff", "woff2"] },
            { name: "All files", extensions: ["*"] },
          ],
        })
      : await dialog.showOpenDialog({ properties: ["openFile", "multiSelections"] });
    if (result.canceled || result.filePaths.length === 0) return { assets: [], canceled: true };
    const assets = [];
    const errors: string[] = [];
    for (const filePath of result.filePaths) {
      try {
        assets.push(await library.importAssetFile(filePath));
      } catch (error) {
        errors.push(`${path.basename(filePath)}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    if (assets.length === 0 && errors.length > 0) throw new Error(errors.join("\n"));
    if (errors.length > 0) console.warn("Some files were not imported", errors);
    return { assets, canceled: false };
  });
  ipcMain.handle(CH.assetsDelete, (_event, id: string) => library.deleteAsset(id));
  ipcMain.handle(CH.assetsFavorite, (_event, id: string, favorite: boolean) => library.setAssetFavorite(id, favorite));
  ipcMain.handle(CH.assetsLocate, async (_event, id: string) => {
    const window = getWindow();
    const result = window
      ? await dialog.showOpenDialog(window, { title: "Locate missing asset", properties: ["openFile"] })
      : await dialog.showOpenDialog({ properties: ["openFile"] });
    if (result.canceled || result.filePaths.length === 0) return { canceled: true };
    const asset = await library.locateAsset(id, result.filePaths[0]);
    return { canceled: false, asset };
  });

  ipcMain.handle(CH.fontsList, async () => {
    const fonts = [
      { family: "Inter", path: builtinPath("fonts/Inter.ttf"), url: builtinUrl("fonts/Inter.ttf") },
      { family: "Cinzel", path: builtinPath("fonts/Cinzel.ttf"), url: builtinUrl("fonts/Cinzel.ttf") },
      { family: "Noto Sans SC", path: builtinPath("fonts/NotoSansSC.ttf"), url: builtinUrl("fonts/NotoSansSC.ttf") },
    ];
    for (const asset of library.state.assets) {
      if (asset.category !== "fonts") continue;
      if (fonts.some((font) => font.family === asset.name)) continue;
      fonts.push({
        family: asset.name,
        path: library.resolveAssetPath(asset),
        url: `gwg://font/${encodeURIComponent(path.basename(asset.path))}`,
      });
    }
    return fonts;
  });
  ipcMain.handle(CH.fontsImport, async () => {
    const window = getWindow();
    const result = window
      ? await dialog.showOpenDialog(window, {
          title: "Import fonts",
          properties: ["openFile", "multiSelections"],
          filters: [{ name: "Fonts", extensions: ["ttf", "otf", "woff", "woff2"] }],
        })
      : await dialog.showOpenDialog({ properties: ["openFile", "multiSelections"] });
    if (result.canceled || result.filePaths.length === 0) return { canceled: true, fonts: [] };
    for (const filePath of result.filePaths) {
      await library.importAssetFile(filePath, { category: "fonts" });
    }
    return { canceled: false, fonts: [] };
  });

  ipcMain.handle(CH.renderGenerate, (_event, request: RenderRequest) => renderService.render(request));
  ipcMain.handle(CH.renderExport, (_event, request: RenderRequest) => renderService.render(request));
  ipcMain.handle(CH.renderCancel, (_event, jobId: string) => renderService.cancel(jobId));

  ipcMain.handle(CH.monitorsList, () => listMonitors());
  ipcMain.handle(CH.wallpaperSet, (_event, filePath: string) => renderService.setExistingWallpaper(filePath));
  ipcMain.handle(CH.wallpaperReveal, (_event, filePath: string) => {
    const resolved = path.resolve(filePath);
    if (!isInside(library.paths.root, resolved)) throw new Error("That file is outside the wallpaper library.");
    if (!existsSync(resolved)) throw new Error("The wallpaper file no longer exists.");
    shell.showItemInFolder(resolved);
  });
  ipcMain.handle(CH.wallpaperDelete, async (_event, id: string) => {
    const record = library.getWallpaper(id);
    if (!record) return;
    await library.deleteWallpaper(id);
    if (isInside(library.paths.wallpapers, record.path)) await rm(record.path, { force: true });
  });
  ipcMain.handle(CH.wallpaperFavorite, (_event, id: string, favorite: boolean) => library.setWallpaperFavorite(id, favorite));
  ipcMain.handle(CH.rotationNext, () => rotation.next(true));
  ipcMain.handle(CH.rotationStatus, () => rotation.status());

  ipcMain.handle(CH.aiTest, () => ai.test());
  ipcMain.handle(CH.aiGenerate, (_event, request: AiGenerateRequest) => ai.generate(request));
  ipcMain.handle(CH.aiLocalDesign, (_event, request: AiGenerateRequest) => ai.localDesign(request));
  ipcMain.handle(CH.aiSetKey, async (_event, key: string) => {
    const settings = library.getSettings();
    await secrets.set(settings.ai.provider, key);
    const hasKey = await secrets.has(settings.ai.provider);
    await library.updateSettings({ ai: { ...settings.ai, hasKey } });
    return { ok: hasKey };
  });
  ipcMain.handle(CH.aiHasKey, async () => {
    const settings = library.getSettings();
    return secrets.has(settings.ai.provider);
  });
}

async function bootstrap(): Promise<void> {
  await app.whenReady();
  app.setAppUserModelId("com.genshinwallgen.desktop");

  const paths = getAppPaths();
  await mkdir(paths.root, { recursive: true });
  library = new LibraryStore(paths);
  await library.initialize();
  secrets = new SecretsStore(paths.root);
  await secrets.load();
  projects = new ProjectService(library);
  renderService = new RenderService(library, getWindow);
  rotation = new RotationService(library);
  ai = new AiService(library, secrets);

  nativeTheme.themeSource = library.getSettings().general.theme;
  applyLoginSettings(library.getSettings());
  await registerProtocol();
  registerIpc();
  buildMenu();
  createWindow();
  buildTray();
  rotation.start();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
    else getWindow()?.show();
  });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", (_event, argv) => {
    const filePath = findProjectArgument(argv);
    if (filePath) sendOpenPath(filePath);
    getWindow()?.show();
    getWindow()?.focus();
  });

  app.on("open-file", (event, filePath) => {
    event.preventDefault();
    if (app.isReady()) sendOpenPath(filePath);
    else pendingOpenPath = filePath;
  });

  app.on("before-quit", () => {
    isQuitting = true;
    rotation?.stop();
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });

  process.on("uncaughtException", (error) => {
    console.error("Uncaught exception in the main process", error);
    if (app.isReady()) {
      dialog.showErrorBox("GenshinWallGen encountered an error", error instanceof Error ? error.stack ?? error.message : String(error));
    }
  });

  void bootstrap().catch((error) => {
    console.error("Failed to start GenshinWallGen", error);
    dialog.showErrorBox("GenshinWallGen could not start", error instanceof Error ? error.stack ?? error.message : String(error));
    app.quit();
  });
}

