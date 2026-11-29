import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GlobalFonts, createCanvas, loadImage } from "@napi-rs/canvas";
import { describe, expect, it } from "vitest";
import {
  getTemplate,
  instantiateTemplate,
  renderProjectToCanvas,
  type RenderCanvas,
  type RenderImage,
} from "../src/index.js";

const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), "fixtures");
const repoRoot = path.resolve(fixtures, "..", "..", "..", "..");
const baselinePath = path.join(fixtures, "golden-aurora.png");
const actualPath = path.join(fixtures, "golden-aurora.actual.png");

GlobalFonts.registerFromPath(path.join(repoRoot, "assets/fonts/Inter.ttf"), "Inter");
GlobalFonts.registerFromPath(path.join(repoRoot, "assets/fonts/Cinzel.ttf"), "Cinzel");

function create(width: number, height: number): RenderCanvas {
  return createCanvas(width, height) as unknown as RenderCanvas;
}

async function renderGolden(): Promise<RenderCanvas> {
  const template = getTemplate("aurora-furina")!;
  const project = instantiateTemplate(template, { width: 640, height: 360, name: "Visual Golden" });
  const character = await loadImage(path.join(repoRoot, "assets/characters/furina.svg"));
  return renderProjectToCanvas(project, {
    createCanvas: create,
    loadImage: async (assetId): Promise<RenderImage | null> =>
      assetId === "char-furina" ? (character as unknown as RenderImage) : null,
    now: new Date("2026-11-28T08:30:00Z"),
    locale: "en-US",
  });
}

async function pixels(canvas: RenderCanvas): Promise<Uint8ClampedArray> {
  return canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data;
}

describe("visual regression", () => {
  it("renders the golden template consistently with the committed baseline", async () => {
    const actual = await renderGolden();
    if (!existsSync(baselinePath) || process.env.UPDATE_VISUAL_SNAPSHOTS === "1") {
      await mkdir(fixtures, { recursive: true });
      await writeFile(baselinePath, await (actual as unknown as { encode(format: string): Promise<Buffer> }).encode("png"));
      return;
    }
    const baselineImage = await loadImage(await readFile(baselinePath));
    const baselineCanvas = createCanvas(actual.width, actual.height);
    const context = baselineCanvas.getContext("2d")!;
    context.drawImage(baselineImage, 0, 0, actual.width, actual.height);
    const baselinePixels = await pixels(baselineCanvas as unknown as RenderCanvas);
    const actualPixels = await pixels(actual);
    expect(actualPixels.length).toBe(baselinePixels.length);

    let differing = 0;
    let totalAbs = 0;
    for (let index = 0; index < actualPixels.length; index += 4) {
      const dr = Math.abs(actualPixels[index]! - baselinePixels[index]!);
      const dg = Math.abs(actualPixels[index + 1]! - baselinePixels[index + 1]!);
      const db = Math.abs(actualPixels[index + 2]! - baselinePixels[index + 2]!);
      const da = Math.abs(actualPixels[index + 3]! - baselinePixels[index + 3]!);
      if (Math.max(dr, dg, db, da) > 24) differing += 1;
      totalAbs += dr + dg + db + da;
    }
    const pixelsCount = actualPixels.length / 4;
    const diffRatio = differing / pixelsCount;
    const meanAbs = totalAbs / (pixelsCount * 4);
    if (diffRatio > 0.02 || meanAbs > 6) {
      await writeFile(actualPath, await (actual as unknown as { encode(format: string): Promise<Buffer> }).encode("png"));
    }
    expect(diffRatio, `visual difference ratio; see ${actualPath}`).toBeLessThanOrEqual(0.02);
    expect(meanAbs, `mean channel difference; see ${actualPath}`).toBeLessThanOrEqual(6);
  });
});