import { describe, expect, it } from "vitest";
import {
  DesignPlanSchema,
  WallpaperProjectSchema,
  buildProjectFromDesignPlan,
  getTemplate,
  planFromPrompt,
} from "../src/index.js";

describe("design plans", () => {
  it("parses a prompt into a structured local plan", () => {
    const plan = planFromPrompt(
      "Create a dark Furina wallpaper for 3440x1440, Furina on the right, leave the left empty for text and add a clock",
      { width: 1920, height: 1080 },
    );
    expect(plan.characterId).toBe("furina");
    expect(plan.canvas).toEqual({ width: 3440, height: 1440 });
    expect(plan.layout.characterSide).toBe("right");
    expect(plan.layout.textSide).toBe("left");
    expect(plan.widgets).toContain("clock");
    expect(plan.title).toBe("Furina");
    expect(plan.templateId).toBeTruthy();
    expect(getTemplate(plan.templateId!)).toBeTruthy();
  });

  it("honors an explicit character-on-left request", () => {
    const plan = planFromPrompt("Nahida on the left, minimal green 2560x1440");
    expect(plan.characterId).toBe("nahida");
    expect(plan.layout.characterSide).toBe("left");
    expect(plan.layout.textSide).toBe("right");
  });

  it("builds a complete, schema-valid project from a plan", () => {
    const plan = DesignPlanSchema.parse({
      action: "create_wallpaper",
      name: "OpenRouter Furina",
      templateId: "aurora-furina",
      characterId: "furina",
      canvas: { width: 1920, height: 1080 },
      title: "FOCALORS",
      subtitle: "Hydro · Sword",
      quote: "The world is a stage.",
      widgets: ["clock", "date"],
      layout: {
        characterSide: "right",
        characterVertical: "bottom",
        characterScale: 0.9,
        textSide: "left",
        textVertical: "middle",
        textWidth: 0.4,
        safeArea: 0.05,
      },
      explanation: "A structured plan.",
    });
    const project = buildProjectFromDesignPlan(plan);
    expect(project.name).toBe("OpenRouter Furina");
    expect(project.canvas).toMatchObject({ width: 1920, height: 1080 });
    expect(project.metadata.characterId).toBe("furina");
    expect(project.metadata.templateId).toBe("aurora-furina");
    expect(project.metadata.description).toBe("A structured plan.");
    expect(WallpaperProjectSchema.safeParse(project).success).toBe(true);

    const image = project.layers.find((layer) => layer.type === "image")!;
    expect(image.assetId).toBe("char-furina");
    expect(image.x).toBeGreaterThan(project.canvas.width / 2);
    const texts = project.layers.filter((layer) => layer.type === "text");
    expect(texts.length).toBeGreaterThanOrEqual(3);
    for (const text of texts) expect(text.x).toBeLessThan(project.canvas.width / 2);
    expect(texts.some((text) => text.type === "text" && text.content === "FOCALORS")).toBe(true);
    expect(texts.some((text) => text.type === "text" && text.content === "Hydro · Sword")).toBe(true);
    expect(texts.some((text) => text.type === "text" && text.content === "The world is a stage.")).toBe(true);
    const widgets = project.layers.filter((layer) => layer.type === "widget");
    expect(widgets.map((layer) => (layer.type === "widget" ? layer.kind : "")).sort()).toEqual(["clock", "date"]);
    expect(project.assets.some((asset) => asset.id === "char-furina")).toBe(true);
  });

  it("uses the requested canvas size instead of the template size", () => {
    const plan = planFromPrompt("Furina minimal", { width: 1200, height: 800 });
    const project = buildProjectFromDesignPlan(plan, { width: 1200, height: 800 });
    expect(project.canvas.width).toBe(1200);
    expect(project.canvas.height).toBe(800);
  });

  it("rejects unknown characters and templates", () => {
    expect(() =>
      buildProjectFromDesignPlan({ action: "create_wallpaper", characterId: "not-a-character" }),
    ).toThrow(/Unknown character/);
    expect(() =>
      buildProjectFromDesignPlan({ action: "create_wallpaper", templateId: "not-a-template" }),
    ).toThrow(/Unknown template/);
  });

  it("rejects invalid layout values at the schema boundary", () => {
    expect(() => DesignPlanSchema.parse({ layout: { characterSide: "diagonal" } })).toThrow();
    expect(() => DesignPlanSchema.parse({ layout: { safeArea: 2 } })).toThrow();
    expect(() => DesignPlanSchema.parse({ title: "x".repeat(500) })).toThrow();
  });
});