import { mkdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { createCanvas, GlobalFonts, loadImage, type Canvas as NapiCanvas } from "@napi-rs/canvas";
import {
  WallpaperProjectSchema,
  renderProjectToCanvas,
  type RenderCanvas,
  type WallpaperProject,
} from "@gwg/core";

interface EncodableCanvas extends RenderCanvas {
  encode(format: "png" | "jpeg" | "webp", quality?: number): Promise<Buffer>;
}

interface ParentPort {
  on(event: "message", listener: (event: { data: unknown }) => void): void;
  postMessage(message: unknown): void;
}

interface RenderMessage {
  type: "render";
  jobId: string;
  project: WallpaperProject;
  assetPaths: Record<string, string>;
  outputPath: string;
  previewPath?: string;
  format: "png" | "jpeg" | "webp";
  quality: number;
  fontsDir: string;
}

const parentPort = (process as unknown as { parentPort?: ParentPort }).parentPort;

if (!parentPort) {
  console.error("Render worker must be started as an Electron utility process.");
  process.exit(1);
}

const imageCache = new Map<string, Awaited<ReturnType<typeof loadImage>>>();
let fontsRegistered = false;

function registerFonts(fontsDir: string): void {
  if (fontsRegistered) return;
  fontsRegistered = true;
  for (const [file, family] of [
    ["Inter.ttf", "Inter"],
    ["Cinzel.ttf", "Cinzel"],
    ["NotoSansSC.ttf", "Noto Sans SC"],
  ] as const) {
    try {
      GlobalFonts.registerFromPath(path.join(fontsDir, file), family);
    } catch (error) {
      console.warn(`Unable to register font ${family}`, error);
    }
  }
}

async function loadAsset(assetId: string, assetPaths: Record<string, string>) {
  const cached = imageCache.get(assetId);
  if (cached) return cached;
  const filePath = assetPaths[assetId];
  if (!filePath) return null;
  try {
    const image = await loadImage(filePath);
    imageCache.set(assetId, image);
    return image;
  } catch (error) {
    console.warn(`Unable to load asset ${assetId}`, error);
    return null;
  }
}

async function render(message: RenderMessage): Promise<void> {
  const started = Date.now();
  const project = WallpaperProjectSchema.parse(message.project);
  registerFonts(message.fontsDir);
  await mkdir(path.dirname(message.outputPath), { recursive: true });

  const canvas = (await renderProjectToCanvas(project, {
    createCanvas: (width, height) => createCanvas(width, height) as unknown as RenderCanvas,
    loadImage: (assetId) => loadAsset(assetId, message.assetPaths),
    onProgress: (progress, detail) => {
      parentPort?.postMessage({
        type: "progress",
        jobId: message.jobId,
        progress: Math.min(0.97, 0.03 + progress * 0.92),
        message: detail,
      });
    },
  })) as EncodableCanvas;

  parentPort?.postMessage({
    type: "progress",
    jobId: message.jobId,
    progress: 0.98,
    message: "Encoding image",
  });

  const quality = message.format === "png" ? undefined : Math.min(1, Math.max(0.1, message.quality));
  const buffer = await canvas.encode(message.format, quality);
  const temp = `${message.outputPath}.${process.pid}.part`;
  await writeFile(temp, buffer);
  await rename(temp, message.outputPath);

  if (message.previewPath) {
    try {
      const maxWidth = 720;
      const scale = Math.min(1, maxWidth / canvas.width);
      const previewWidth = Math.max(1, Math.round(canvas.width * scale));
      const previewHeight = Math.max(1, Math.round(canvas.height * scale));
      const previewCanvas = createCanvas(previewWidth, previewHeight);
      const previewContext = previewCanvas.getContext("2d");
      if (previewContext) {
        previewContext.drawImage(canvas as unknown as NapiCanvas, 0, 0, previewWidth, previewHeight);
        const previewBuffer = await previewCanvas.encode("png");
        await mkdir(path.dirname(message.previewPath), { recursive: true });
        await writeFile(message.previewPath, previewBuffer);
      }
    } catch (error) {
      console.warn("Unable to create render preview", error);
    }
  }

  parentPort?.postMessage({
    type: "result",
    jobId: message.jobId,
    width: canvas.width,
    height: canvas.height,
    bytes: buffer.byteLength,
    durationMs: Date.now() - started,
  });
}

parentPort.on("message", (event) => {
  const message = event.data as RenderMessage;
  if (!message || message.type !== "render") return;
  render(message).catch((error) => {
    parentPort.postMessage({
      type: "error",
      jobId: message.jobId,
      error: error instanceof Error ? error.message : String(error),
    });
  });
});
