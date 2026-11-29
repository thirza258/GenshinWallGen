import { describe, expect, it } from "vitest";
import {
  WallpaperProjectSchema,
  batchFilename,
  buildBatchProjects,
  expandBatch,
  parseBatchResolution,
} from "../src/index.js";

describe("batch generation", () => {
  it("expands a character × resolution matrix with stable names", () => {
    const variants = expandBatch({
      templateId: "akasha-wisdom",
      characterIds: ["nahida", "furina"],
      resolutions: [
        { width: 1920, height: 1080 },
        { width: 3840, height: 2160 },
      ],
    });
    expect(variants).toHaveLength(4);
    expect(variants.map((variant) => variant.slug)).toEqual([
      "nahida-1920x1080",
      "nahida-3840x2160",
      "furina-1920x1080",
      "furina-3840x2160",
    ]);
    expect(variants[0]!.name).toBe("Nahida 1920×1080");
    expect(variants[0]!.templateId).toBe("akasha-wisdom");
    expect(variants[0]!.characterName).toBe("Nahida");
  });

  it("removes duplicate resolutions", () => {
    const variants = expandBatch({
      characterIds: ["furina"],
      resolutions: [
        { width: 1920, height: 1080 },
        { width: 1920, height: 1080 },
      ],
    });
    expect(variants).toHaveLength(1);
  });

  it("builds schema-valid projects for every variant", () => {
    const batch = buildBatchProjects({
      templateId: "aurora-furina",
      characterIds: ["furina", "nahida"],
      resolutions: [{ width: 1280, height: 720 }],
      layout: { characterSide: "right", textSide: "left" },
    });
    expect(batch).toHaveLength(2);
    for (const entry of batch) {
      expect(WallpaperProjectSchema.safeParse(entry.project).success).toBe(true);
      expect(entry.project.canvas.width).toBe(1280);
      expect(entry.project.canvas.height).toBe(720);
      expect(entry.project.metadata.characterId).toBe(entry.variant.characterId);
      const image = entry.project.layers.find((layer) => layer.type === "image");
      expect(image).toBeTruthy();
      if (image?.type === "image") expect(image.assetId).toBe(`char-${entry.variant.characterId}`);
    }
  });

  it("generates portable output filenames", () => {
    const [variant] = expandBatch({
      templateId: "aurora-furina",
      characterIds: ["furina"],
      resolutions: [{ width: 2560, height: 1440 }],
    });
    expect(batchFilename(variant!, "png")).toBe("furina-2560x1440.png");
    expect(batchFilename(variant!, "jpeg")).toBe("furina-2560x1440.jpg");
    expect(batchFilename(variant!, "webp")).toBe("furina-2560x1440.webp");
  });

  it("parses CLI resolution syntax", () => {
    expect(parseBatchResolution("3440x1440")).toEqual({ width: 3440, height: 1440 });
    expect(parseBatchResolution(" 1920 × 1080 ")).toEqual({ width: 1920, height: 1080 });
    expect(() => parseBatchResolution("4k")).toThrow(/Invalid resolution/);
  });

  it("rejects unknown characters and templates", () => {
    expect(() =>
      expandBatch({ characterIds: ["not-real"], resolutions: [{ width: 1920, height: 1080 }] }),
    ).toThrow(/Unknown character/);
    expect(() =>
      expandBatch({ templateId: "not-real", resolutions: [{ width: 1920, height: 1080 }] }),
    ).toThrow(/Unknown template/);
  });
});