import { app, BrowserWindow, dialog, shell } from "electron";
import { existsSync } from "node:fs";
import { mkdir, copyFile, readFile, rename, rm } from "node:fs/promises";
import path from "node:path";
import {
  exportProjectBundle,
  exportTemplateBundle,
  projectToTemplate,
  readProjectBundle,
  readTemplateBundle,
  WallpaperProjectSchema,
  type WallpaperProject,
  type WallpaperTemplate,
} from "@gwg/core";
import type {
  OpenProjectResult,
  SaveProjectRequest,
  SaveProjectResult,
  UserTemplateRecord,
} from "../shared/types.js";
import { decodeDataUrl, safeFilename, slugify, writeFileAtomic, type LibraryStore } from "./library.js";

export class ProjectService {
  constructor(private readonly library: LibraryStore) {}

  private async writePreview(projectId: string, dataUrl?: string): Promise<string | undefined> {
    if (!dataUrl) return undefined;
    const bytes = decodeDataUrl(dataUrl);
    if (!bytes) return undefined;
    const rel = path.posix.join("previews", `${safeFilename(projectId)}.png`);
    await writeFileAtomic(path.join(this.library.paths.root, rel), bytes);
    return rel;
  }

  private async chooseProjectPath(window: BrowserWindow | null, project: WallpaperProject): Promise<string | null> {
    const defaultPath = path.join(this.library.paths.projects, `${slugify(project.name)}.gwg`);
    const result = window
      ? await dialog.showSaveDialog(window, {
          title: "Save wallpaper project",
          defaultPath,
          filters: [
            { name: "GenshinWallGen Project", extensions: ["gwg"] },
            { name: "All files", extensions: ["*"] },
          ],
        })
      : await dialog.showSaveDialog({
          title: "Save wallpaper project",
          defaultPath,
          filters: [{ name: "GenshinWallGen Project", extensions: ["gwg"] }],
        });
    if (result.canceled || !result.filePath) return null;
    return result.filePath.endsWith(".gwg") ? result.filePath : `${result.filePath}.gwg`;
  }

  async saveProject(window: BrowserWindow | null, request: SaveProjectRequest): Promise<SaveProjectResult> {
    let project: WallpaperProject;
    try {
      project = WallpaperProjectSchema.parse(request.project);
    } catch (error) {
      throw new Error(`The project is invalid and was not saved. ${error instanceof Error ? error.message : ""}`.trim());
    }
    const prepared = this.library.prepareProjectAssets(project);
    project = prepared.project;
    const existing = this.library.getProjectRecord(project.id);
    let filePath = existing && !request.saveAs ? existing.path : null;
    if (!filePath) {
      filePath = await this.chooseProjectPath(window, project);
      if (!filePath) return { canceled: true };
    }
    const { assets } = await this.library.readBundleAssets(project);
    const previewBytes = request.previewDataUrl ? decodeDataUrl(request.previewDataUrl) ?? undefined : undefined;
    const bundle = exportProjectBundle(project, assets, previewBytes ?? undefined, {
      savedBy: "GenshinWallGen Desktop",
    });
    await mkdir(path.dirname(filePath), { recursive: true });
    const temp = `${filePath}.${Date.now()}.tmp`;
    await writeFileAtomic(temp, bundle);
    await rename(temp, filePath);
    const previewPath = await this.writePreview(project.id, request.previewDataUrl);
    const record = this.library.upsertProject(project, filePath, previewPath ?? existing?.thumbnail);
    record.missingAssets = prepared.missing;
    await this.library.save();
    await this.library.clearRecoveryForProject(project.id);
    return { canceled: false, project, record };
  }

  private async importAndRemap(project: WallpaperProject, bundleAssets: Array<{ id: string; filename: string; data: Uint8Array; category?: string; hash?: string }>): Promise<WallpaperProject> {
    const mapping = await this.library.importBundleAssets(bundleAssets);
    const layers = project.layers.map((layer) => {
      if (layer.type !== "image") return layer;
      const mapped = mapping.get(layer.assetId);
      return mapped ? { ...layer, assetId: mapped.id } : layer;
    });
    const remapped = { ...project, layers };
    return this.library.prepareProjectAssets(remapped).project;
  }

  async openProjectPath(filePath: string): Promise<OpenProjectResult> {
    if (!existsSync(filePath)) throw new Error(`The project file does not exist:\n${filePath}`);
    const data = new Uint8Array(await readFile(filePath));
    const bundle = readProjectBundle(data);
    let project = bundle.project;
    if (bundle.assets.length > 0) {
      project = await this.importAndRemap(project, bundle.assets);
    }
    const prepared = this.library.prepareProjectAssets(project);
    project = prepared.project;
    const previewPath = bundle.preview
      ? await (async () => {
          const rel = path.posix.join("previews", `${safeFilename(project.id)}.png`);
          await writeFileAtomic(path.join(this.library.paths.root, rel), bundle.preview!);
          return rel;
        })()
      : undefined;
    const record = this.library.upsertProject(project, filePath, previewPath);
    record.missingAssets = prepared.missing;
    await this.library.save();
    const missingAssets = prepared.missing.map((id) => ({
      id,
      name: this.library.getAsset(id)?.name ?? id,
    }));
    return { canceled: false, project, record, missingAssets };
  }

  async openProject(window: BrowserWindow | null): Promise<OpenProjectResult> {
    const result = window
      ? await dialog.showOpenDialog(window, {
          title: "Open wallpaper project",
          properties: ["openFile"],
          filters: [
            { name: "GenshinWallGen Project", extensions: ["gwg", "gwgpack"] },
            { name: "Project JSON", extensions: ["json"] },
            { name: "All files", extensions: ["*"] },
          ],
        })
      : await dialog.showOpenDialog({
          title: "Open wallpaper project",
          properties: ["openFile"],
          filters: [{ name: "GenshinWallGen Project", extensions: ["gwg", "gwgpack", "json"] }],
        });
    if (result.canceled || result.filePaths.length === 0) return { canceled: true };
    return this.openProjectPath(result.filePaths[0]);
  }

  async deleteProject(id: string): Promise<void> {
    const record = this.library.getProjectRecord(id);
    if (!record) return;
    if (existsSync(record.path) && record.path.startsWith(this.library.paths.projects)) {
      await shell.trashItem(record.path).catch(() => undefined);
    }
    await this.library.removeProject(id);
  }

  async saveProjectPreview(id: string, dataUrl: string): Promise<void> {
    await this.library.saveProjectPreview(id, dataUrl);
  }

  async packageProject(window: BrowserWindow | null, id: string): Promise<{ canceled: boolean; path?: string }> {
    const record = this.library.getProjectRecord(id);
    if (!record) throw new Error("Project not found.");
    const opened = await this.openProjectPath(record.path);
    if (!opened.project) throw new Error("Unable to read the project.");
    const project = opened.project;
    const { assets } = await this.library.readBundleAssets(project);
    const defaultPath = path.join(app.getPath("documents"), `${slugify(project.name)}.gwgpack`);
    const result = window
      ? await dialog.showSaveDialog(window, {
          title: "Package project",
          defaultPath,
          filters: [{ name: "GenshinWallGen Package", extensions: ["gwgpack"] }],
        })
      : await dialog.showSaveDialog({
          title: "Package project",
          defaultPath,
        });
    if (result.canceled || !result.filePath) return { canceled: true };
    const filePath = result.filePath.endsWith(".gwgpack") ? result.filePath : `${result.filePath}.gwgpack`;
    const preview = record.thumbnail ? new Uint8Array(await readFile(path.join(this.library.paths.root, record.thumbnail))) : undefined;
    const bundle = exportProjectBundle(project, assets, preview, { packaged: true });
    await writeFileAtomic(filePath, bundle);
    return { canceled: false, path: filePath };
  }

  async saveTemplate(project: WallpaperProject, options?: { name?: string; category?: string; description?: string }): Promise<UserTemplateRecord> {
    const parsed = WallpaperProjectSchema.parse(project);
    const prepared = this.library.prepareProjectAssets(parsed).project;
    const template = projectToTemplate(prepared, {
      name: options?.name ?? prepared.name,
      category: (options?.category as WallpaperTemplate["category"]) ?? "Minimal",
      description: options?.description ?? prepared.metadata.description,
    });
    const { assets } = await this.library.readBundleAssets(prepared);
    const filePath = path.join(this.library.paths.templates, `${slugify(template.name)}.gwgt`);
    const bundle = exportTemplateBundle(template, assets, undefined, { savedBy: "GenshinWallGen Desktop" });
    await writeFileAtomic(filePath, bundle);
    const previewRecord = this.library.getProjectRecord(prepared.id);
    return this.library.addTemplateRecord(template, filePath, previewRecord?.thumbnail);
  }

  async importTemplate(window: BrowserWindow | null): Promise<{ canceled: boolean; template?: WallpaperTemplate; record?: UserTemplateRecord }> {
    const result = window
      ? await dialog.showOpenDialog(window, {
          title: "Import wallpaper template",
          properties: ["openFile"],
          filters: [{ name: "GenshinWallGen Template", extensions: ["gwgt", "json"] }],
        })
      : await dialog.showOpenDialog({
          title: "Import wallpaper template",
          properties: ["openFile"],
          filters: [{ name: "GenshinWallGen Template", extensions: ["gwgt", "json"] }],
        });
    if (result.canceled || result.filePaths.length === 0) return { canceled: true };
    const data = new Uint8Array(await readFile(result.filePaths[0]));
    const bundle = readTemplateBundle(data);
    const mapping = await this.library.importBundleAssets(bundle.assets);
    const layers = bundle.template.layers.map((layer) => {
      if (layer.type !== "image") return layer;
      const mapped = mapping.get(layer.assetId);
      return mapped ? { ...layer, assetId: mapped.id } : layer;
    });
    const template = { ...bundle.template, layers };
    const dest = path.join(this.library.paths.templates, `${slugify(template.name)}.gwgt`);
    await writeFileAtomic(dest, exportTemplateBundle(template, [], bundle.preview, { imported: true }));
    const record = await this.library.addTemplateRecord(template, dest);
    return { canceled: false, template, record };
  }

  async exportTemplate(window: BrowserWindow | null, id: string): Promise<{ canceled: boolean; path?: string }> {
    const record = this.library.getTemplateRecord(id);
    if (!record || !existsSync(record.path)) throw new Error("That template file could not be found.");
    const defaultPath = path.join(app.getPath("documents"), `${slugify(record.name)}.gwgt`);
    const result = window
      ? await dialog.showSaveDialog(window, {
          title: "Export wallpaper template",
          defaultPath,
          filters: [{ name: "GenshinWallGen Template", extensions: ["gwgt"] }],
        })
      : await dialog.showSaveDialog({
          title: "Export wallpaper template",
          defaultPath,
          filters: [{ name: "GenshinWallGen Template", extensions: ["gwgt"] }],
        });
    if (result.canceled || !result.filePath) return { canceled: true };
    const filePath = result.filePath.endsWith(".gwgt") ? result.filePath : `${result.filePath}.gwgt`;
    if (path.resolve(filePath) !== path.resolve(record.path)) await copyFile(record.path, filePath);
    return { canceled: false, path: filePath };
  }

  async readTemplate(id: string): Promise<WallpaperTemplate | null> {
    const record = this.library.getTemplateRecord(id);
    if (!record || !existsSync(record.path)) return null;
    const bundle = readTemplateBundle(new Uint8Array(await readFile(record.path)));
    const mapping = await this.library.importBundleAssets(bundle.assets);
    return {
      ...bundle.template,
      layers: bundle.template.layers.map((layer) => {
        if (layer.type !== "image") return layer;
        const mapped = mapping.get(layer.assetId);
        return mapped ? { ...layer, assetId: mapped.id } : layer;
      }),
    };
  }

  async deleteTemplate(id: string): Promise<void> {
    const record = this.library.getTemplateRecord(id);
    if (!record) return;
    if (existsSync(record.path)) await shell.trashItem(record.path).catch(() => undefined);
    await this.library.removeTemplate(id);
  }

  async deletePreviewForProject(projectId: string): Promise<void> {
    const record = this.library.getProjectRecord(projectId);
    if (!record?.thumbnail) return;
    await rm(path.join(this.library.paths.root, record.thumbnail), { force: true });
  }
}
