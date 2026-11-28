import { GlobalFonts, createCanvas, loadImage } from "@napi-rs/canvas";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  createProject,
  makeEffectLayer,
  makeImageLayer,
  makeShapeLayer,
  makeTextLayer,
  makeWidgetLayer,
  renderProjectToCanvas,
  type RenderCanvas,
  type RenderImage,
} from "../src/index.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
GlobalFonts.registerFromPath(path.join(repoRoot, "assets/fonts/Inter.ttf"), "Inter");

const create = (width: number, height: number) => createCanvas(width, height) as unknown as RenderCanvas;

function pixelAt(canvas: RenderCanvas, x: number, y: number): [number, number, number, number] {
  const ctx = canvas.getContext("2d")!;
  const data = ctx.getImageData(x, y, 1, 1).data;
  return [data[0]!, data[1]!, data[2]!, data[3]!];
}

describe("renderer", () => {
  it("fills the canvas background", async () => {
    const project = createProject({ width: 120, height: 80, background: "#ff0000" });
    const canvas = await renderProjectToCanvas(project, { createCanvas: create, loadImage: async () => null });
    expect(canvas.width).toBe(120);
    expect(canvas.height).toBe(80);
    expect(pixelAt(canvas, 60, 40)).toEqual([255, 0, 0, 255]);
  });

  it("renders shape layers on top of the background", async () => {
    const project = createProject({ width: 100, height: 100, background: "#000000" });
    project.layers.push(
      makeShapeLayer({
        name: "Square",
        x: 25,
        y: 25,
        width: 50,
        height: 50,
        shape: "rect",
        fill: "#00ff00",
      }),
    );
    const canvas = await renderProjectToCanvas(project, { createCanvas: create, loadImage: async () => null });
    expect(pixelAt(canvas, 50, 50)).toEqual([0, 255, 0, 255]);
    expect(pixelAt(canvas, 5, 5)).toEqual([0, 0, 0, 255]);
  });

  it("honors layer opacity and visibility", async () => {
    const project = createProject({ width: 64, height: 64, background: "#000000" });
    project.layers.push(
      makeShapeLayer({ name: "Hidden", x: 0, y: 0, width: 64, height: 64, fill: "#ffffff", visible: false }),
      makeShapeLayer({ name: "Half", x: 0, y: 0, width: 64, height: 64, fill: "#ffffff", opacity: 0.5 }),
    );
    const canvas = await renderProjectToCanvas(project, { createCanvas: create, loadImage: async () => null });
    const [r, g, b, a] = pixelAt(canvas, 32, 32);
    expect(r).toBeGreaterThan(100);
    expect(r).toBeLessThan(160);
    expect(g).toBe(r);
    expect(b).toBe(r);
    expect(a).toBe(255);
  });

  it("renders text above the background", async () => {
    const project = createProject({ width: 300, height: 100, background: "#000000" });
    project.layers.push(
      makeTextLayer({
        name: "Headline",
        content: "FURINA",
        x: 10,
        y: 20,
        width: 280,
        height: 60,
        fontSize: 48,
        color: "#ffffff",
      }),
    );
    const canvas = await renderProjectToCanvas(project, { createCanvas: create, loadImage: async () => null });
    const ctx = canvas.getContext("2d")!;
    const data = ctx.getImageData(0, 0, 300, 100).data;
    let bright = 0;
    for (let index = 0; index < data.length; index += 4) {
      if (data[index]! > 200) bright += 1;
    }
    expect(bright).toBeGreaterThan(50);
  });

  it("draws a placeholder for a missing asset instead of throwing", async () => {
    const project = createProject({ width: 200, height: 120, background: "#000000" });
    project.layers.push(makeImageLayer({ name: "Missing", assetId: "nope", x: 0, y: 0, width: 200, height: 120 }));
    const canvas = await renderProjectToCanvas(project, { createCanvas: create, loadImage: async () => null });
    const [r] = pixelAt(canvas, 100, 60);
    // The missing-asset card brightens the area.
    expect(r).toBeGreaterThan(0);
  });

  it("renders widget and effect layers without errors", async () => {
    const project = createProject({ width: 320, height: 180, background: "#101010" });
    project.layers.push(
      makeWidgetLayer({ name: "Clock", kind: "clock", x: 10, y: 10, width: 220, height: 90 }),
      makeWidgetLayer({ name: "Resin", kind: "resin", x: 10, y: 110, width: 260, height: 50 }),
      makeEffectLayer({ name: "Vignette", effect: "vignette", x: 0, y: 0, width: 320, height: 180, intensity: 0.4 }),
    );
    const canvas = await renderProjectToCanvas(project, {
      createCanvas: create,
      loadImage: async () => null,
      now: new Date("2026-11-28T08:30:00Z"),
      locale: "en-US",
    });
    expect(canvas.width).toBe(320);
    expect(pixelAt(canvas, 160, 90)[3]).toBe(255);
  });

  it("draws image layers with cover and contain fit", async () => {
    const imageCanvas = createCanvas(100, 50);
    const imageCtx = imageCanvas.getContext("2d")!;
    imageCtx.fillStyle = "#3366ff";
    imageCtx.fillRect(0, 0, 100, 50);
    const image = await loadImage(imageCanvas.toBuffer("image/png"));
    const loadImageFn = async (): Promise<RenderImage> => image as unknown as RenderImage;

    const project = createProject({ width: 100, height: 100, background: "#000000" });
    project.layers.push(makeImageLayer({ name: "Art", assetId: "art", x: 0, y: 0, width: 100, height: 100, fit: "cover" }));
    const cover = await renderProjectToCanvas(project, { createCanvas: create, loadImage: loadImageFn });
    expect(pixelAt(cover, 50, 50)).toEqual([51, 102, 255, 255]);

    const containProject = createProject({ width: 100, height: 100, background: "#000000" });
    containProject.layers.push(
      makeImageLayer({ name: "Art", assetId: "art", x: 0, y: 0, width: 100, height: 100, fit: "contain" }),
    );
    const contain = await renderProjectToCanvas(containProject, { createCanvas: create, loadImage: loadImageFn });
    // Letterboxed top and bottom remain black; the middle band contains the image.
    expect(pixelAt(contain, 50, 10)).toEqual([0, 0, 0, 255]);
    expect(pixelAt(contain, 50, 50)).toEqual([51, 102, 255, 255]);
  });

  it("supports a render scale for previews", async () => {
    const project = createProject({ width: 200, height: 100, background: "#ffffff" });
    const canvas = await renderProjectToCanvas(project, {
      createCanvas: create,
      loadImage: async () => null,
      scale: 0.5,
    });
    expect(canvas.width).toBe(100);
    expect(canvas.height).toBe(50);
  });

  it("reports monotonic progress and completes", async () => {
    const project = createProject({ width: 100, height: 100 });
    project.layers.push(makeShapeLayer({ name: "S" }), makeShapeLayer({ name: "T" }));
    const progress: number[] = [];
    await renderProjectToCanvas(project, {
      createCanvas: create,
      loadImage: async () => null,
      onProgress: (value) => progress.push(value),
    });
    expect(progress.length).toBeGreaterThanOrEqual(3);
    expect(progress[0]).toBeLessThanOrEqual(progress[progress.length - 1]!);
    expect(progress[progress.length - 1]).toBe(1);
  });

  it("aborts a cancelled render", async () => {
    const project = createProject({ width: 100, height: 100 });
    const controller = new AbortController();
    controller.abort();
    await expect(
      renderProjectToCanvas(project, {
        createCanvas: create,
        loadImage: async () => null,
        signal: controller.signal,
      }),
    ).rejects.toThrow(/cancelled/i);
  });

  it("rejects a non-positive scale", async () => {
    const project = createProject();
    await expect(
      renderProjectToCanvas(project, { createCanvas: create, loadImage: async () => null, scale: 0 }),
    ).rejects.toThrow(/scale/i);
  });
});