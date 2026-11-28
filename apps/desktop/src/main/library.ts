import { app } from "electron";
import { createHash, randomUUID } from "node:crypto";
import {
  copyFile,
  mkdir,
  readdir,
  readFile,
  rename,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { imageSize } from "image-size";
import {
  AssetRecordSchema,
  WallpaperProjectSchema,
  collectAssetIds,
  guessMime,
  isSupportedFont,
  isSupportedImage,
  sha256Hex,
  type AssetRecord,
  type WallpaperProject,
  type WallpaperTemplate,
} from "@gwg/core";
import type {
  AppPaths,
  LibrarySnapshot,
  LibraryState,
  ProjectRecord,
  RecoveryEntry,
  Settings,
  UserTemplateRecord,
  WallpaperRecord,
  AppInfo,
} from "../shared/types.js";
import { builtinPath, readBuiltinManifest } from "./builtin.js";
import { DEFAULT_SETTINGS, normalizeSettings } from "./settings.js";

const POSIX = (value: string) => value.split(path.sep).join("/");

export function getAppPaths(root?: string): AppPaths {
  const base = root ?? app.getPath("userData");
  const assets = path.join(base, "assets");
  return {
    root: base,
    assets,
    projects: path.join(base, "projects"),
    wallpapers: path.join(base, "wallpapers"),
    templates: path.join(base, "templates"),
    cache: path.join(base, "cache"),
    recovery: path.join(base, "recovery"),
    fonts: path.join(assets, "fonts"),
    previews: path.join(base, "previews"),
    libraryFile: path.join(base, "library.json"),
  };
}

export async function ensurePaths(paths: AppPaths): Promise<void> {
  await Promise.all(
    [
      paths.root,
      paths.assets,
      paths.projects,
      paths.wallpapers,
      paths.templates,
      paths.cache,
      paths.recovery,
      paths.fonts,
      paths.previews,
      path.join(paths.assets, "user"),
      path.join(paths.assets, "imported"),
      path.join(paths.assets, "characters"),
      path.join(paths.assets, "backgrounds"),
    ].map((dir) => mkdir(dir, { recursive: true })),
  );
}

export function isInside(root: string, target: string): boolean {
  const resolvedRoot = path.resolve(root);
  const resolved = path.resolve(target);
  return resolved === resolvedRoot || resolved.startsWith(resolvedRoot + path.sep);
}

export function safeFilename(name: string, fallback = "file"): string {
  const cleaned = name
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+/, "")
    .slice(0, 120);
  return cleaned || fallback;
}

export function slugify(name: string): string {
  const slug = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 80);
  return slug || "wallpaper";
}

export function decodeDataUrl(dataUrl: string): Uint8Array | null {
  const match = /^data:([^;,]+)?(;base64)?,(.*)$/s.exec(dataUrl);
  if (!match) return null;
  const isBase64 = Boolean(match[2]);
  const payload = match[3] ?? "";
  if (isBase64) return new Uint8Array(Buffer.from(payload, "base64"));
  return new TextEncoder().encode(decodeURIComponent(payload));
}

export async function writeFileAtomic(filePath: string, data: Uint8Array | string): Promise<void> {
  await mkdir(path.dirname(filePath), { recursive: true });
  const temp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(temp, data);
  await rename(temp, filePath);
}

export function hashBytes(data: Uint8Array): string {
  return createHash("sha256").update(data).digest("hex");
}

function emptyState(root: string): LibraryState {
  return {
    version: 1,
    assets: [],
    projects: [],
    wallpapers: [],
    templates: [],
    recentProjects: [],
    settings: normalizeSettings({ ...DEFAULT_SETTINGS, storage: { root } }),
  };
}

export class LibraryStore {
  readonly paths: AppPaths;
  state: LibraryState;
  private writeChain: Promise<void> = Promise.resolve();

  constructor(paths: AppPaths) {
    this.paths = paths;
    this.state = emptyState(paths.root);
  }

  async initialize(): Promise<void> {
    await ensurePaths(this.paths);
    if (existsSync(this.paths.libraryFile)) {
      try {
        const raw = JSON.parse(await readFile(this.paths.libraryFile, "utf8")) as Partial<LibraryState>;
        this.state = {
          ...emptyState(this.paths.root),
          ...raw,
          version: 1,
          assets: Array.isArray(raw.assets) ? raw.assets : [],
          projects: Array.isArray(raw.projects) ? raw.projects : [],
          wallpapers: Array.isArray(raw.wallpapers) ? raw.wallpapers : [],
          templates: Array.isArray(raw.templates) ? raw.templates : [],
          recentProjects: Array.isArray(raw.recentProjects) ? raw.recentProjects : [],
          settings: normalizeSettings({
            ...DEFAULT_SETTINGS,
            ...(raw.settings ?? {}),
            storage: { root: this.paths.root },
          }),
        };
      } catch (error) {
        const backup = `${this.paths.libraryFile}.corrupt-${Date.now()}`;
        await rename(this.paths.libraryFile, backup).catch(() => undefined);
        console.error("Library file was corrupt; starting a new library.", error);
        this.state = emptyState(this.paths.root);
      }
    }
    this.state.settings.storage.root = this.paths.root;
    await this.seedBuiltins();
    await this.save();
  }

  async save(): Promise<void> {
    const payload = JSON.stringify(this.state, null, 2);
    this.writeChain = this.writeChain.then(() => writeFileAtomic(this.paths.libraryFile, payload));
    return this.writeChain;
  }

  private async seedBuiltins(): Promise<void> {
    let manifest;
    try {
      manifest = await readBuiltinManifest();
    } catch (error) {
      console.warn("Built-in manifest not available.", error);
      return;
    }
    const now = new Date().toISOString();
    for (const entry of [...manifest.characters, ...manifest.backgrounds]) {
      const source = builtinPath(entry.path);
      const destRel = POSIX(path.join("assets", entry.path));
      const dest = path.join(this.paths.root, destRel);
      await mkdir(path.dirname(dest), { recursive: true });
      if (!existsSync(dest)) await copyFile(source, dest);
      const bytes = await readFile(dest);
      const hash = hashBytes(bytes);
      const existing = this.state.assets.find((asset) => asset.id === entry.assetId);
      const record: AssetRecord = AssetRecordSchema.parse({
        ...(existing ?? {}),
        id: entry.assetId,
        name: entry.name,
        category: entry.category,
        source: "builtin",
        path: destRel,
        hash,
        width: entry.width,
        height: entry.height,
        mime: guessMime(entry.path),
        size: bytes.byteLength,
        createdAt: existing?.createdAt ?? now,
        favorite: existing?.favorite ?? false,
        ...("characterId" in entry ? { characterId: entry.characterId } : {}),
      });
      if (existing) {
        Object.assign(existing, record);
      } else {
        this.state.assets.push(record);
      }
    }
  }

  getSettings(): Settings {
    return this.state.settings;
  }

  async updateSettings(patch: Partial<Settings>): Promise<Settings> {
    this.state.settings = normalizeSettings({
      ...this.state.settings,
      ...patch,
      storage: { root: this.paths.root },
    });
    this.state.settings.storage.root = this.paths.root;
    await this.save();
    return this.state.settings;
  }

  async snapshot(appInfo: AppInfo): Promise<LibrarySnapshot> {
    return {
      assets: [...this.state.assets].sort((a, b) => a.name.localeCompare(b.name)),
      projects: [...this.state.projects].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      wallpapers: [...this.state.wallpapers].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      templates: [...this.state.templates].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      recentProjects: [...this.state.recentProjects],
      settings: this.state.settings,
      paths: this.paths,
      app: appInfo,
    };
  }

  getAsset(id: string): AssetRecord | undefined {
    return this.state.assets.find((asset) => asset.id === id);
  }

  getAssetByHash(hash: string): AssetRecord | undefined {
    return this.state.assets.find((asset) => asset.hash === hash);
  }

  resolveAssetPath(asset: AssetRecord): string {
    const resolved = path.resolve(this.paths.root, asset.path);
    if (!isInside(this.paths.assets, resolved)) {
      throw new Error("Asset path escapes the asset library.");
    }
    return resolved;
  }

  async importAssetFile(filePath: string, options: { category?: string } = {}): Promise<AssetRecord> {
    const filename = path.basename(filePath);
    const isFont = isSupportedFont(filename);
    if (!isSupportedImage(filename) && !isFont) {
      throw new Error(`${filename} is not a supported image or font. Use PNG, JPEG, WebP, GIF, SVG, TTF, OTF, or WOFF.`);
    }
    const fileStat = await stat(filePath);
    if (fileStat.size > 150 * 1024 * 1024) {
      throw new Error(`${filename} is larger than the 150 MB asset limit.`);
    }
    const bytes = await readFile(filePath);
    const hash = hashBytes(bytes);
    const existing = this.getAssetByHash(hash);
    if (existing) return existing;
    const id = `asset-${randomUUID()}`;
    const category = options.category ?? (isFont ? "fonts" : "user");
    const folder = isFont ? "fonts" : category === "backgrounds" ? "backgrounds" : "user";
    const destRel = POSIX(path.join("assets", folder, `${id.slice(0, 18)}-${safeFilename(filename)}`));
    const dest = path.join(this.paths.root, destRel);
    await mkdir(path.dirname(dest), { recursive: true });
    await copyFile(filePath, dest);
    let width = 0;
    let height = 0;
    if (!isFont) {
      try {
        const dimensions = imageSize(bytes);
        width = dimensions.width ?? 0;
        height = dimensions.height ?? 0;
      } catch {
        width = 0;
        height = 0;
      }
    }
    const record = AssetRecordSchema.parse({
      id,
      name: path.basename(filename, path.extname(filename)),
      category,
      source: "imported",
      path: destRel,
      hash,
      width,
      height,
      mime: guessMime(filename),
      size: bytes.byteLength,
      createdAt: new Date().toISOString(),
      favorite: false,
    });
    this.state.assets.push(record);
    await this.save();
    return record;
  }

  async importBundleAssets(
    assets: Array<{ id: string; filename: string; data: Uint8Array; category?: string; hash?: string }>,
  ): Promise<Map<string, AssetRecord>> {
    const mapping = new Map<string, AssetRecord>();
    for (const bundleAsset of assets) {
      const hash = hashBytes(bundleAsset.data);
      let record = this.getAssetByHash(hash);
      if (!record) {
        const id = `asset-${randomUUID()}`;
        const category = bundleAsset.category ?? "imported";
        const folder = category === "character" || category === "characters" ? "characters" : "imported";
        const destRel = POSIX(
          path.join("assets", folder, `${id.slice(0, 18)}-${safeFilename(bundleAsset.filename, "asset.bin")}`),
        );
        const dest = path.join(this.paths.root, destRel);
        await mkdir(path.dirname(dest), { recursive: true });
        await writeFile(dest, bundleAsset.data);
        let width = 0;
        let height = 0;
        try {
          const dimensions = imageSize(bundleAsset.data);
          width = dimensions.width ?? 0;
          height = dimensions.height ?? 0;
        } catch {
          width = 0;
          height = 0;
        }
        record = AssetRecordSchema.parse({
          id,
          name: path.basename(bundleAsset.filename, path.extname(bundleAsset.filename)) || "Imported asset",
          category,
          source: "imported",
          path: destRel,
          hash,
          width,
          height,
          mime: guessMime(bundleAsset.filename),
          size: bundleAsset.data.byteLength,
          createdAt: new Date().toISOString(),
          favorite: false,
        });
        this.state.assets.push(record);
      }
      mapping.set(bundleAsset.id, record);
    }
    await this.save();
    return mapping;
  }

  async deleteAsset(id: string): Promise<void> {
    const record = this.getAsset(id);
    if (!record) return;
    if (record.source === "builtin") {
      throw new Error("Built-in assets cannot be deleted. Hide or replace them in the project instead.");
    }
    const file = this.resolveAssetPath(record);
    if (isInside(this.paths.assets, file)) await rm(file, { force: true });
    this.state.assets = this.state.assets.filter((asset) => asset.id !== id);
    await this.save();
  }

  async setAssetFavorite(id: string, favorite: boolean): Promise<void> {
    const record = this.getAsset(id);
    if (!record) return;
    record.favorite = favorite;
    await this.save();
  }

  async locateAsset(id: string, replacementPath: string): Promise<AssetRecord> {
    const record = this.getAsset(id);
    if (!record) throw new Error("The asset record no longer exists.");
    const bytes = await readFile(replacementPath);
    const hash = hashBytes(bytes);
    if (record.hash && hash !== record.hash) {
      throw new Error("That file does not match the missing asset. Choose the exact original file, or import it as a new asset.");
    }
    const dest = this.resolveAssetPath(record);
    await mkdir(path.dirname(dest), { recursive: true });
    await copyFile(replacementPath, dest);
    record.hash = hash;
    record.size = bytes.byteLength;
    try {
      const dimensions = imageSize(bytes);
      record.width = dimensions.width ?? record.width;
      record.height = dimensions.height ?? record.height;
    } catch {
      // keep previous dimensions
    }
    await this.save();
    return record;
  }

  prepareProjectAssets(project: WallpaperProject): { project: WallpaperProject; missing: string[] } {
    const assetIds = collectAssetIds(project);
    const refs = assetIds.map((id) => {
      const asset = this.getAsset(id);
      if (!asset) return { id, name: id, category: "missing", hash: "", filename: undefined };
      return {
        id: asset.id,
        name: asset.name,
        category: asset.category,
        hash: asset.hash,
        filename: path.basename(asset.path),
      };
    });
    const missing = assetIds.filter((id) => !this.getAsset(id));
    return {
      project: {
        ...project,
        assets: refs,
        app: { ...project.app, rendererVersion: project.app.rendererVersion },
        updatedAt: new Date().toISOString(),
      },
      missing,
    };
  }

  async readBundleAssets(project: WallpaperProject): Promise<{
    assets: Array<{ id: string; filename: string; data: Uint8Array; category?: string; hash?: string }>;
    missing: string[];
  }> {
    const assets = [];
    const missing: string[] = [];
    for (const id of collectAssetIds(project)) {
      const record = this.getAsset(id);
      if (!record) {
        missing.push(id);
        continue;
      }
      const file = this.resolveAssetPath(record);
      if (!existsSync(file)) {
        missing.push(id);
        continue;
      }
      assets.push({
        id,
        filename: path.basename(record.path),
        data: new Uint8Array(await readFile(file)),
        category: record.category,
        hash: record.hash,
      });
    }
    return { assets, missing };
  }

  upsertProject(project: WallpaperProject, filePath: string, previewPath?: string): ProjectRecord {
    const now = new Date().toISOString();
    const existing = this.state.projects.find((record) => record.id === project.id);
    const record: ProjectRecord = {
      id: project.id,
      name: project.name,
      path: filePath,
      thumbnail: previewPath ?? existing?.thumbnail,
      createdAt: existing?.createdAt ?? project.createdAt ?? now,
      updatedAt: now,
      favorite: existing?.favorite ?? project.metadata.favorite,
      templateId: project.metadata.templateId,
      canvas: { width: project.canvas.width, height: project.canvas.height },
    };
    if (existing) Object.assign(existing, record);
    else this.state.projects.push(record);
    this.addRecent(project.id);
    return record;
  }

  getProjectRecord(id: string): ProjectRecord | undefined {
    return this.state.projects.find((record) => record.id === id);
  }

  addRecent(id: string): void {
    this.state.recentProjects = [id, ...this.state.recentProjects.filter((entry) => entry !== id)].slice(0, 12);
  }

  async setProjectFavorite(id: string, favorite: boolean): Promise<void> {
    const record = this.getProjectRecord(id);
    if (!record) return;
    record.favorite = favorite;
    await this.save();
  }

  async saveProjectPreview(id: string, dataUrl: string): Promise<string | null> {
    const record = this.getProjectRecord(id);
    const bytes = decodeDataUrl(dataUrl);
    if (!record || !bytes) return null;
    const rel = POSIX(path.join("previews", `${safeFilename(id)}.png`));
    await writeFileAtomic(path.join(this.paths.root, rel), bytes);
    record.thumbnail = rel;
    await this.save();
    return rel;
  }

  async removeProject(id: string): Promise<ProjectRecord | undefined> {
    const record = this.getProjectRecord(id);
    if (!record) return undefined;
    this.state.projects = this.state.projects.filter((entry) => entry.id !== id);
    this.state.recentProjects = this.state.recentProjects.filter((entry) => entry !== id);
    if (record.thumbnail) {
      const thumb = path.join(this.paths.root, record.thumbnail);
      if (isInside(this.paths.previews, thumb)) await rm(thumb, { force: true });
    }
    await this.save();
    return record;
  }

  addWallpaper(input: {
    project: WallpaperProject;
    filePath: string;
    width: number;
    height: number;
    format: WallpaperRecord["format"];
    hash: string;
    previewPath?: string;
    target?: string;
  }): WallpaperRecord {
    const record: WallpaperRecord = {
      id: `wallpaper-${randomUUID()}`,
      projectId: input.project.id,
      projectName: input.project.name,
      path: input.filePath,
      thumbnail: input.previewPath,
      width: input.width,
      height: input.height,
      format: input.format,
      hash: input.hash,
      createdAt: new Date().toISOString(),
      favorite: false,
      target: input.target,
    };
    this.state.wallpapers.unshift(record);
    this.state.wallpapers = this.state.wallpapers.slice(0, 500);
    return record;
  }

  getWallpaper(id: string): WallpaperRecord | undefined {
    return this.state.wallpapers.find((record) => record.id === id);
  }

  async deleteWallpaper(id: string): Promise<WallpaperRecord | undefined> {
    const record = this.getWallpaper(id);
    if (!record) return undefined;
    this.state.wallpapers = this.state.wallpapers.filter((entry) => entry.id !== id);
    if (record.thumbnail) await rm(path.join(this.paths.root, record.thumbnail), { force: true });
    await this.save();
    return record;
  }

  async setWallpaperFavorite(id: string, favorite: boolean): Promise<void> {
    const record = this.getWallpaper(id);
    if (!record) return;
    record.favorite = favorite;
    await this.save();
  }

  async addTemplateRecord(template: WallpaperTemplate, filePath: string, previewPath?: string): Promise<UserTemplateRecord> {
    const record: UserTemplateRecord = {
      id: template.id,
      name: template.name,
      path: filePath,
      category: template.category,
      createdAt: new Date().toISOString(),
      preview: previewPath,
    };
    this.state.templates.unshift(record);
    await this.save();
    return record;
  }

  getTemplateRecord(id: string): UserTemplateRecord | undefined {
    return this.state.templates.find((record) => record.id === id);
  }

  async removeTemplate(id: string): Promise<UserTemplateRecord | undefined> {
    const record = this.getTemplateRecord(id);
    if (!record) return undefined;
    this.state.templates = this.state.templates.filter((entry) => entry.id !== id);
    await this.save();
    return record;
  }

  async saveRecovery(project: WallpaperProject, previewDataUrl?: string): Promise<void> {
    const parsed = WallpaperProjectSchema.parse(project);
    const payload = {
      project: parsed,
      previewDataUrl: previewDataUrl ?? null,
      savedAt: new Date().toISOString(),
    };
    await writeFileAtomic(path.join(this.paths.recovery, `${safeFilename(parsed.id)}.json`), JSON.stringify(payload));
  }

  async listRecovery(): Promise<RecoveryEntry[]> {
    const entries: RecoveryEntry[] = [];
    if (!existsSync(this.paths.recovery)) return entries;
    for (const file of await readdir(this.paths.recovery)) {
      if (!file.endsWith(".json")) continue;
      try {
        const raw = JSON.parse(await readFile(path.join(this.paths.recovery, file), "utf8")) as {
          project?: unknown;
          previewDataUrl?: string | null;
          savedAt?: string;
        };
        const project = WallpaperProjectSchema.parse(raw.project);
        entries.push({
          id: project.id,
          name: project.name,
          updatedAt: raw.savedAt ?? project.updatedAt,
          path: path.join(this.paths.recovery, file),
          canvas: { width: project.canvas.width, height: project.canvas.height },
          previewDataUrl: raw.previewDataUrl ?? undefined,
        });
      } catch (error) {
        console.warn(`Skipping unreadable recovery file ${file}`, error);
      }
    }
    return entries.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async readRecovery(id: string): Promise<WallpaperProject | null> {
    const file = path.join(this.paths.recovery, `${safeFilename(id)}.json`);
    if (!existsSync(file)) return null;
    try {
      const raw = JSON.parse(await readFile(file, "utf8")) as { project?: unknown };
      return WallpaperProjectSchema.parse(raw.project);
    } catch {
      return null;
    }
  }

  async deleteRecovery(id: string): Promise<void> {
    await rm(path.join(this.paths.recovery, `${safeFilename(id)}.json`), { force: true });
  }

  async clearRecoveryForProject(id: string): Promise<void> {
    await this.deleteRecovery(id);
  }

  cacheFile(key: string, format: string): string {
    return path.join(this.paths.cache, `${safeFilename(key)}.${format}`);
  }

  cachePreviewFile(key: string): string {
    return path.join(this.paths.cache, `${safeFilename(key)}.preview.png`);
  }

  async trimCache(maxMb: number): Promise<void> {
    const maxBytes = maxMb * 1024 * 1024;
    const files: Array<{ path: string; size: number; mtimeMs: number }> = [];
    if (!existsSync(this.paths.cache)) return;
    for (const entry of await readdir(this.paths.cache)) {
      const file = path.join(this.paths.cache, entry);
      try {
        const info = await stat(file);
        if (info.isFile()) files.push({ path: file, size: info.size, mtimeMs: info.mtimeMs });
      } catch {
        // ignore
      }
    }
    let total = files.reduce((sum, file) => sum + file.size, 0);
    if (total <= maxBytes) return;
    files.sort((a, b) => a.mtimeMs - b.mtimeMs);
    for (const file of files) {
      if (total <= maxBytes) break;
      await rm(file.path, { force: true });
      total -= file.size;
    }
  }

  async cacheSizeBytes(): Promise<number> {
    let total = 0;
    if (!existsSync(this.paths.cache)) return 0;
    for (const entry of await readdir(this.paths.cache)) {
      try {
        const info = await stat(path.join(this.paths.cache, entry));
        if (info.isFile()) total += info.size;
      } catch {
        // ignore
      }
    }
    return total;
  }

  async clearCache(): Promise<void> {
    await rm(this.paths.cache, { recursive: true, force: true });
    await mkdir(this.paths.cache, { recursive: true });
  }
}

export async function hashFile(filePath: string): Promise<string> {
  return sha256Hex(new Uint8Array(await readFile(filePath)));
}
