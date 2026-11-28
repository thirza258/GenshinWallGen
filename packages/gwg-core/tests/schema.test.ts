import { describe, expect, it } from "vitest";
import {
  CanvasConfigSchema,
  LayerSchema,
  SCHEMA_VERSION,
  WallpaperProjectSchema,
  createId,
  createProject,
  makeEffectLayer,
  makeImageLayer,
  makeShapeLayer,
  makeTextLayer,
  makeWidgetLayer,
} from "../src/index.js";

describe("project schema", () => {
  it("creates a 1080p project with sensible defaults", () => {
    const project = createProject({ name: "Furina 4K" });
    expect(project.name).toBe("Furina 4K");
    expect(project.canvas.width).toBe(1920);
    expect(project.canvas.height).toBe(1080);
    expect(project.canvas.colorProfile).toBe("srgb");
    expect(project.layers).toEqual([]);
    expect(project.schemaVersion).toBe(SCHEMA_VERSION);
    expect(project.metadata.name).toBe("Furina 4K");
    expect(() => WallpaperProjectSchema.parse(project)).not.toThrow();
  });

  it("creates unique ids for projects and layers", () => {
    const ids = new Set(Array.from({ length: 64 }, () => createId("layer")));
    expect(ids.size).toBe(64);
    for (const id of ids) expect(id.startsWith("layer-")).toBe(true);
  });

  it("rejects an invalid canvas size", () => {
    expect(() => CanvasConfigSchema.parse({ width: 32, height: 1080 })).toThrow();
    expect(() => CanvasConfigSchema.parse({ width: 1920, height: 99999 })).toThrow();
  });

  it("fills defaults on a minimal layer", () => {
    const text = makeTextLayer({ name: "Title", content: "Focalors" });
    expect(text.type).toBe("text");
    expect(text.fontFamily).toBe("Inter");
    expect(text.fontSize).toBe(64);
    expect(text.opacity).toBe(1);
    expect(text.visible).toBe(true);
    expect(text.effects.shadow.enabled).toBe(false);
    expect(text.effects.blur.radius).toBe(8);
    // Every layer gets a generated id.
    expect(text.id).toMatch(/^layer-/);
  });

  it("supports each layer type with the expected discriminants", () => {
    const layers = [
      makeImageLayer({ name: "Art", assetId: "char-furina" }),
      makeTextLayer({ name: "Title" }),
      makeShapeLayer({ name: "Frame", shape: "star", sides: 5 }),
      makeWidgetLayer({ name: "Clock", kind: "clock" }),
      makeEffectLayer({ name: "Vignette", effect: "vignette" }),
    ];
    const parsed = layers.map((layer) => LayerSchema.parse(layer));
    expect(parsed.map((layer) => layer.type)).toEqual(["image", "text", "shape", "widget", "effect"]);
    expect(parsed.filter((layer) => layer.type === "shape")[0]).toMatchObject({ shape: "star", sides: 5 });
  });

  it("rejects out-of-range layer properties", () => {
    expect(() => makeTextLayer({ name: "Huge", fontSize: 5000 })).toThrow();
    expect(() => makeTextLayer({ name: "Tiny", fontSize: 0 })).toThrow();
    expect(() => makeTextLayer({ name: "Tilted", rotation: 9999 })).toThrow();
    expect(() => makeShapeLayer({ name: "Bad polygon", sides: 2 })).toThrow();
    expect(() => makeShapeLayer({ name: "Overlap", opacity: 2 })).toThrow();
    expect(() => makeWidgetLayer({ name: "Unknown", kind: "weather" as never })).toThrow();
  });

  it("rejects unknown layer types", () => {
    expect(() => LayerSchema.parse({ id: "x", type: "video", name: "Nope" })).toThrow();
  });

  it("accepts gradient fills and normalizes angle/stops defaults", () => {
    const shape = makeShapeLayer({
      name: "Gradient",
      fill: {
        type: "linear",
        angle: 90,
        stops: [
          { offset: 0, color: "#000000" },
          { offset: 1, color: "#ffffff" },
        ],
      },
    });
    expect(shape.fill).toMatchObject({ type: "linear", angle: 90 });
  });

  it("rejects gradients with fewer than two stops", () => {
    expect(() =>
      makeShapeLayer({
        name: "Broken",
        fill: { type: "linear", angle: 0, stops: [{ offset: 0, color: "#000" }] } as never,
      }),
    ).toThrow();
  });
});