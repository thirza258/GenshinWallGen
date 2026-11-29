import { describe, expect, it } from "vitest";
import {
  WallpaperProjectSchema,
  applySmartLayout,
  characterLayoutBox,
  createProject,
  makeEffectLayer,
  makeImageLayer,
  makeShapeLayer,
  makeTextLayer,
} from "../src/index.js";

function sampleProject() {
  const project = createProject({ width: 1000, height: 600, background: "#000000" });
  project.layers.push(
    makeShapeLayer({ name: "Background", x: 0, y: 0, width: 1000, height: 600, fill: "#101010" }),
    makeImageLayer({ name: "Furina", assetId: "char-furina", x: 10, y: 10, width: 300, height: 400 }),
    makeTextLayer({ name: "Title", content: "FURINA", x: 20, y: 100, width: 300, height: 90, fontSize: 72 }),
    makeTextLayer({ name: "Subtitle", content: "Endless Solo", x: 20, y: 200, width: 300, height: 40, fontSize: 28 }),
    makeTextLayer({ name: "Quote", content: "The world is a stage", x: 20, y: 250, width: 300, height: 70, fontSize: 22, italic: true }),
    makeEffectLayer({ name: "Vignette", effect: "vignette", x: 0, y: 0, width: 1000, height: 600 }),
  );
  return project;
}

describe("smart layout", () => {
  it("places a character on the right and stacks text on the left", () => {
    const project = sampleProject();
    const result = applySmartLayout(project, {
      safeArea: 0.05,
      character: { side: "right", vertical: "bottom", scale: 0.7 },
      text: { side: "left", vertical: "middle", width: 0.4, gap: 0.01 },
    });
    const character = result.layers.find((layer) => layer.name === "Furina")!;
    expect(character.x).toBe(1000 - character.width - 50);
    expect(character.y).toBe(600 - character.height - 30);
    expect(character.height).toBe(420);
    expect(character.width).toBe(315);
    const texts = result.layers.filter((layer) => layer.type === "text");
    for (const text of texts) {
      expect(text.x).toBe(50);
      expect(text.width).toBe(400);
      expect(text.align).toBe("left");
    }
    const [title, subtitle, quote] = texts;
    expect(subtitle!.y).toBeGreaterThan(title!.y);
    expect(quote!.y).toBeGreaterThan(subtitle!.y);
    expect(WallpaperProjectSchema.safeParse(result).success).toBe(true);
  });

  it("honors a right-side text block and right alignment", () => {
    const project = sampleProject();
    const result = applySmartLayout(project, {
      character: { side: "left", vertical: "bottom", scale: 0.6 },
      text: { side: "right", width: 0.3, vertical: "bottom" },
      safeArea: 0.04,
    });
    const texts = result.layers.filter((layer) => layer.type === "text");
    for (const text of texts) {
      expect(text.x).toBe(1000 - 300 - 40);
      expect(text.align).toBe("right");
    }
    const character = result.layers.find((layer) => layer.name === "Furina")!;
    expect(character.x).toBe(40);
  });

  it("centers a character and clamps to the safe area", () => {
    const project = sampleProject();
    const result = applySmartLayout(project, {
      character: { side: "center", vertical: "middle", scale: 0.6 },
      safeArea: 0.1,
    });
    const character = result.layers.find((layer) => layer.name === "Furina")!;
    expect(character.x).toBe(Math.round((1000 - character.width) / 2));
    expect(character.y).toBe(Math.round((600 - character.height) / 2));
  });

  it("does not move backgrounds, decorations or effects", () => {
    const project = sampleProject();
    const before = new Map(project.layers.map((layer) => [layer.id, { ...layer }]));
    const result = applySmartLayout(project, { character: { side: "left" }, text: { side: "right" } });
    for (const layer of result.layers) {
      if (layer.type === "shape" || layer.type === "effect") {
        expect({ x: layer.x, y: layer.y, width: layer.width, height: layer.height }).toEqual({
          x: before.get(layer.id)!.x,
          y: before.get(layer.id)!.y,
          width: before.get(layer.id)!.width,
          height: before.get(layer.id)!.height,
        });
      }
    }
  });

  it("reports the resolved character box", () => {
    const project = sampleProject();
    const box = characterLayoutBox(project, { character: { side: "right", scale: 0.5 } });
    expect(box).not.toBeNull();
    expect(box!.x + box!.width).toBeLessThanOrEqual(1000);
    expect(box!.height).toBe(300);
  });

  it("leaves a project without text safe and valid", () => {
    const project = createProject({ width: 800, height: 600 });
    project.layers.push(makeImageLayer({ name: "Art", assetId: "char-nahida", x: 0, y: 0, width: 300, height: 400 }));
    const result = applySmartLayout(project, { character: { side: "right" } });
    expect(result.layers).toHaveLength(1);
    expect(WallpaperProjectSchema.safeParse(result).success).toBe(true);
  });
});