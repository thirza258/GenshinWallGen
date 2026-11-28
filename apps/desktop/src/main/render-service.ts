import { BrowserWindow, dialog, utilityProcess } from "electron";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { copyFile, mkdir, readFile, rm, stat } from "node:fs/promises";
import path from "node:path";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import {
  collectAssetIds,
  computeRenderCacheKey,
  resizeProjectCanvas,
  WallpaperProjectSchema,
  type ExportFormat,
  type WallpaperProject,
} from "@gwg/core";
import { CH } from "../shared/channels.js";
import type { RenderRequest, RenderResult } from "../shared/types.js";
import { getBuiltinFontsDir } from "./builtin.js";
import { slugify, writeFileAtomic, type LibraryStore } from "./library.js";
import { primaryDisplaySize, virtualDesktopBounds } from "./monitors.js";
import { setDesktopWallpaper } from "./wallpaper.js";

interface WorkerJob {
  child: ReturnType<typeof utilityProcess.fork>;
  jobId: string;
  settled: boolean;
  timer: NodeJS.Timeout;
  resolve: (result: { width: number; height: number; bytes: number; durationMs: number }) => void;
  reject: (error: Error) => void;
}

const EXTENSIONS: Record<ExportFormat, string> = { png: "png", jpeg: "jpg", webp: "webp" };
const FORMAT_LABEL: Record<ExportFormat, string> = { png: "PNG image", jpeg: "JPEG image", webp: "WebP image" };

function dataUrlFromBytes(bytes: Uint8Array, mime = "image/png"): string {
  return `data:${mime};base64,${Buffer.from(bytes).toString("base64")}`;
}

export class RenderService {
  private jobs = new Map<string, WorkerJob>();
  private getWindow: () => BrowserWindow | null;

  constructor(
    private readonly library: LibraryStore,
    getWindow: () => BrowserWindow | null,
  ) {
    this.getWindow = getWindow;
  }

  private emitProgress(jobId: string, progress: number, message?: string): void {
    this.getWindow()?.webContents.send(CH.renderProgress, { jobId, progress, message });
  }

  private async chooseExportPath(window: BrowserWindow | null, project: WallpaperProject, format: ExportFormat): Promise<string | null> {
    const extension = EXTENSIONS[format];
    const defaultPath = path.join(this.library.paths.wallpapers, `${slugify(project.name)}.${extension}`);
    const result = window
      ? await dialog.showSaveDialog(window, {
          title: "Export wallpaper",
          defaultPath,
          filters: [
            { name: FORMAT_LABEL[format], extensions: [extension] },
            { name: "All files", extensions: ["*"] },
          ],
        })
      : await dialog.showSaveDialog({
          title: "Export wallpaper",
          defaultPath,
          filters: [{ name: FORMAT_LABEL[format], extensions: [extension] }],
        });
    if (result.canceled || !result.filePath) return null;
    return result.filePath.toLowerCase().endsWith(`.${extension}`) ? result.filePath : `${result.filePath}.${extension}`;
  }

  private async prepareTarget(
    project: WallpaperProject,
    target: RenderRequest["target"],
  ): Promise<{ project: WallpaperProject; note?: string; span: boolean }> {
    if (target === "wallpaper-all") {
      const bounds = virtualDesktopBounds();
      if (bounds.width === project.canvas.width && bounds.height === project.canvas.height) {
        return { project, note: `All displays · ${bounds.width}×${bounds.height}`, span: true };
      }
      return {
        project: resizeProjectCanvas(project, bounds.width, bounds.height, { mode: "cover" }),
        note: `Combined canvas for all displays · ${bounds.width}×${bounds.height}`,
        span: true,
      };
    }
    if (target === "wallpaper-primary") {
      const size = primaryDisplaySize();
      return {
        project: resizeProjectCanvas(project, size.width, size.height, { mode: "cover" }),
        note: `Primary display · ${size.width}×${size.height}`,
        span: false,
      };
    }
    return { project, span: false };
  }

  private missingAssets(project: WallpaperProject): Array<{ id: string; name: string }> {
    return collectAssetIds(project)
      .filter((id) => {
        const asset = this.library.getAsset(id);
        return !asset || !existsSync(this.library.resolveAssetPath(asset));
      })
      .map((id) => ({ id, name: this.library.getAsset(id)?.name ?? id }));
  }

  private async makeThumbnail(sourcePath: string, destination: string): Promise<void> {
    const image = await loadImage(sourcePath);
    const maxWidth = 720;
    const scale = Math.min(1, maxWidth / image.width);
    const width = Math.max(1, Math.round(image.width * scale));
    const height = Math.max(1, Math.round(image.height * scale));
    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext("2d");
    ctx.drawImage(image, 0, 0, width, height);
    await mkdir(path.dirname(destination), { recursive: true });
    await writeFileAtomic(destination, await canvas.encode("png"));
  }

  private runWorker(
    jobId: string,
    project: WallpaperProject,
    assetPaths: Record<string, string>,
    outputPath: string,
    previewPath: string | undefined,
    format: ExportFormat,
    quality: number,
  ): Promise<{ width: number; height: number; bytes: number; durationMs: number }> {
    const workerPath = path.join(__dirname, "render-worker.js");
    if (!existsSync(workerPath)) {
      return Promise.reject(new Error("The background renderer is missing from this installation. Reinstall GenshinWallGen Desktop."));
    }
    return new Promise((resolve, reject) => {
      const child = utilityProcess.fork(workerPath, [], {
        serviceName: "GenshinWallGen Renderer",
        stdio: "pipe",
      });
      const timer = setTimeout(() => {
        if (!job.settled) {
          child.kill();
          job.settled = true;
          this.jobs.delete(jobId);
          reject(new Error("Rendering timed out after 10 minutes. The project has been left untouched."));
        }
      }, 10 * 60 * 1000);
      const job: WorkerJob = { child, jobId, settled: false, timer, resolve, reject };
      this.jobs.set(jobId, job);

      child.on("message", (message: unknown) => {
        const payload = message as
          | { type: "progress"; progress: number; message?: string }
          | { type: "result"; width: number; height: number; bytes: number; durationMs: number }
          | { type: "error"; error: string };
        if (!payload || job.settled) return;
        if (payload.type === "progress") {
          this.emitProgress(jobId, payload.progress, payload.message);
          return;
        }
        if (payload.type === "error") {
          job.settled = true;
          clearTimeout(timer);
          this.jobs.delete(jobId);
          reject(new Error(payload.error));
          return;
        }
        if (payload.type === "result") {
          job.settled = true;
          clearTimeout(timer);
          this.jobs.delete(jobId);
          resolve({
            width: payload.width,
            height: payload.height,
            bytes: payload.bytes,
            durationMs: payload.durationMs,
          });
        }
      });
      child.on("exit", (code) => {
        if (job.settled) return;
        job.settled = true;
        clearTimeout(timer);
        this.jobs.delete(jobId);
        reject(new Error(`The background renderer stopped unexpectedly (exit code ${code ?? "unknown"}).`));
      });
      child.postMessage({
        type: "render",
        jobId,
        project,
        assetPaths,
        outputPath,
        previewPath,
        format,
        quality,
        fontsDir: getBuiltinFontsDir(),
      });
    });
  }

  async cancel(jobId: string): Promise<void> {
    const job = this.jobs.get(jobId);
    if (!job) return;
    job.settled = true;
    clearTimeout(job.timer);
    job.child.kill();
    this.jobs.delete(jobId);
    job.reject(new DOMException("Render cancelled", "AbortError"));
  }

  async render(request: RenderRequest): Promise<RenderResult> {
    const window = this.getWindow();
    let project: WallpaperProject;
    try {
      project = WallpaperProjectSchema.parse(request.project);
    } catch (error) {
      throw new Error(`The project is invalid. ${error instanceof Error ? error.message : ""}`.trim());
    }
    const format = request.format;
    const quality = Math.min(1, Math.max(0.1, request.quality));
    const target = request.target;
    const prepared = await this.prepareTarget(project, target);
    project = prepared.project;

    const missing = this.missingAssets(project);
    if (missing.length > 0) {
      throw new Error(
        `Unable to generate wallpaper.\n\nThe following assets could not be found:\n${missing
          .map((asset) => `• ${asset.name} (${asset.id})`)
          .join("\n")}\n\nUse the asset panel to locate or replace the missing files, then try again.`,
      );
    }

    const jobId = request.jobId || randomUUID();
    let outputPath: string;
    if (target === "export") {
      const chosen = await this.chooseExportPath(window, project, format);
      if (!chosen) return { canceled: true } as RenderResult;
      outputPath = chosen;
    } else {
      const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
      outputPath = path.join(this.library.paths.wallpapers, `${stamp}-${slugify(project.name)}.${EXTENSIONS[format]}`);
    }

    const assetHashes: Record<string, string> = {};
    const assetPaths: Record<string, string> = {};
    for (const id of collectAssetIds(project)) {
      const asset = this.library.getAsset(id);
      if (!asset) continue;
      assetHashes[id] = asset.hash;
      assetPaths[id] = this.library.resolveAssetPath(asset);
    }
    const cacheKey = await computeRenderCacheKey({
      project,
      assetHashes,
      width: project.canvas.width,
      height: project.canvas.height,
      format,
      quality: format === "png" ? 1 : quality,
    });
    const cacheFile = this.library.cacheFile(cacheKey, format);
    const cachePreview = this.library.cachePreviewFile(cacheKey);
    const useCache = this.library.getSettings().rendering.cacheEnabled;

    const wallpaperId = `wallpaper-${randomUUID()}`;
    const previewRel =
      target === "export"
        ? path.posix.join("previews", `export-${wallpaperId}.png`)
        : path.posix.join("previews", `${wallpaperId}.png`);
    const previewAbs = path.join(this.library.paths.root, previewRel);
    await mkdir(path.dirname(outputPath), { recursive: true });
    await mkdir(this.library.paths.previews, { recursive: true });

    this.emitProgress(jobId, 0.02, useCache && existsSync(cacheFile) ? "Checking cache" : "Preparing render");
    let result: { width: number; height: number; bytes: number; durationMs: number };
    let cached = false;

    if (useCache && existsSync(cacheFile)) {
      await copyFile(cacheFile, outputPath);
      cached = true;
      result = {
        width: project.canvas.width,
        height: project.canvas.height,
        bytes: (await stat(outputPath)).size,
        durationMs: 0,
      };
      try {
        if (existsSync(cachePreview)) await copyFile(cachePreview, previewAbs);
        else await this.makeThumbnail(outputPath, previewAbs);
      } catch (error) {
        console.warn("Unable to create cached wallpaper preview", error);
      }
      this.emitProgress(jobId, 1, "Loaded from cache");
    } else {
      result = await this.runWorker(jobId, project, assetPaths, outputPath, previewAbs, format, quality);
      if (useCache) {
        try {
          await copyFile(outputPath, cacheFile);
          if (existsSync(previewAbs)) await copyFile(previewAbs, cachePreview);
          await this.library.trimCache(this.library.getSettings().rendering.cacheMaxMb);
        } catch (error) {
          console.warn("Unable to cache rendered wallpaper", error);
        }
      }
    }

    if (!existsSync(previewAbs)) {
      try {
        await this.makeThumbnail(outputPath, previewAbs);
      } catch {
        // Preview is optional.
      }
    }

    let previewDataUrl: string | undefined;
    if (existsSync(previewAbs)) {
      previewDataUrl = dataUrlFromBytes(new Uint8Array(await readFile(previewAbs)));
    }

    let wallpaper;
    let monitorNote = prepared.note;
    if (target !== "export") {
      wallpaper = this.library.addWallpaper({
        project,
        filePath: outputPath,
        width: result.width,
        height: result.height,
        format,
        hash: cacheKey,
        previewPath: previewRel,
        target,
      });
      await this.library.save();
      if (request.setWallpaper) {
        const setResult = await setDesktopWallpaper(outputPath, { span: prepared.span });
        monitorNote = setResult.ok ? `${setResult.message}${prepared.note ? ` · ${prepared.note}` : ""}` : `Wallpaper generated, but could not be applied: ${setResult.message}`;
      }
    } else {
      // Export previews are transient.
      await rm(previewAbs, { force: true }).catch(() => undefined);
    }

    return {
      canceled: false,
      id: wallpaper?.id ?? wallpaperId,
      path: outputPath,
      width: result.width,
      height: result.height,
      format,
      durationMs: result.durationMs,
      bytes: result.bytes,
      previewDataUrl,
      cached,
      wallpaper,
      monitorNote,
    };
  }

  async setExistingWallpaper(filePath: string): Promise<{ ok: boolean; message: string }> {
    const resolved = path.resolve(filePath);
    const allowed =
      resolved.startsWith(this.library.paths.wallpapers + path.sep) ||
      resolved.startsWith(this.library.paths.root + path.sep);
    if (!allowed) return { ok: false, message: "Only wallpapers generated by GenshinWallGen can be applied." };
    return setDesktopWallpaper(resolved);
  }
}
