import {
  renderProjectToCanvas,
  type RenderCanvas,
  type RenderImage,
  type WallpaperProject,
} from "@gwg/core";
import type { FontRecord } from "../lib/types";
import { api } from "./api";

const imageCache = new Map<string, Promise<HTMLImageElement | null>>();
let registeredFonts = new Set<string>();

export function loadAssetImage(assetId: string): Promise<HTMLImageElement | null> {
  const cached = imageCache.get(assetId);
  if (cached) return cached;
  const promise = new Promise<HTMLImageElement | null>((resolve) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = api.library.assetUrl(assetId);
  });
  imageCache.set(assetId, promise);
  return promise;
}

export function clearImageCache(): void {
  imageCache.clear();
}

export function createCanvas(width: number, height: number): RenderCanvas {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas as unknown as RenderCanvas;
}

export async function renderPreview(
  project: WallpaperProject,
  maxDimension = 1400,
  signal?: AbortSignal,
): Promise<HTMLCanvasElement> {
  const scale = Math.min(1, maxDimension / Math.max(project.canvas.width, project.canvas.height));
  const canvas = await renderProjectToCanvas(project, {
    createCanvas,
    loadImage: (assetId) => loadAssetImage(assetId) as Promise<RenderImage | null>,
    scale,
    signal,
  });
  return canvas as unknown as HTMLCanvasElement;
}

export function canvasToDataUrl(canvas: HTMLCanvasElement, quality = 0.92): string {
  try {
    return canvas.toDataURL("image/png", quality);
  } catch (error) {
    console.warn("Unable to read the preview canvas", error);
    return "";
  }
}

export async function renderPreviewDataUrl(project: WallpaperProject, maxDimension = 900): Promise<string | undefined> {
  try {
    const canvas = await renderPreview(project, maxDimension);
    const url = canvasToDataUrl(canvas);
    return url || undefined;
  } catch (error) {
    console.warn("Unable to generate a preview", error);
    return undefined;
  }
}

export async function ensureFonts(fonts: FontRecord[]): Promise<void> {
  const missing = fonts.filter((font) => !registeredFonts.has(font.family));
  if (missing.length === 0) return;
  const style = document.createElement("style");
  style.dataset.gwgFonts = "true";
  style.textContent = missing
    .map(
      (font) =>
        `@font-face { font-family: ${JSON.stringify(font.family)}; src: url(${JSON.stringify(font.url)}); font-display: swap; }`,
    )
    .join("\n");
  document.head.appendChild(style);
  const loads = missing.map((font) => document.fonts.load(`16px ${JSON.stringify(font.family)}`).catch(() => undefined));
  await Promise.all(loads);
  registeredFonts = new Set([...registeredFonts, ...missing.map((font) => font.family)]);
}
