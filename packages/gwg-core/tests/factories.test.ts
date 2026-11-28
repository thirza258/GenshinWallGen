import { describe, expect, it } from "vitest";
import {
  BUILTIN_TEMPLATES,
  CHARACTERS,
  cloneProject,
  collectAssetIds,
  createProject,
  getTemplate,
  instantiateTemplate,
  makeImageLayer,
  makeShapeLayer,
  makeTextLayer,
  projectToTemplate,
  resizeProjectCanvas,
} from "../src/index.js";

describe("templates", () => {
  it("ships a unique, valid set of built-in templates", () => {
    expect(BUILTIN_TEMPLATES.length).toBeGreaterThanOrEqual(10);
    const ids = new Set(BUILTIN_TEMPLATES.map((template) => template.id));
    expect(ids.size).toBe(BUILTIN_TEMPLATES.length);
    for (const template of BUILTIN_TEMPLATES) {
      expect(template.builtin).toBe(true);
      expect(template.layers.length).toBeGreaterThan(0);
      expect(template.canvas.width).toBeGreaterThan(0);
      expect(template.canvas.height).toBeGreaterThan(0);
      expect(template.category).toBeTruthy();
    }
  });

  it("has a stable lookup and category list", () => {
    const first = BUILTIN_TEMPLATES[0]!;
    expect(getTemplate(first.id)?.id).toBe(first.id);
    expect(getTemplate("does-not-exist")).toBeUndefined();
  });

  it("instantiates a template at its native size", () => {
    const template = BUILTIN_TEMPLATES[0]!;
    const project = instantiateTemplate(template);
    expect(project.canvas.width).toBe(template.canvas.width);
    expect(project.canvas.height).toBe(template.canvas.height);
    expect(project.metadata.templateId).toBe(template.id);
    expect(project.layers).toHaveLength(template.layers.length);
    expect(project.layers.every((layer) => layer.id.startsWith("layer-"))).toBe(true);
    const templateLayerIds = new Set(template.layers.map((layer) => layer.id));
    expect(project.layers.some((layer) => templateLayerIds.has(layer.id))).toBe(false);
  });

  it("scales layer geometry when instantiating at another resolution", () => {
    const template = {
      ...BUILTIN_TEMPLATES[0]!,
      canvas: { ...BUILTIN_TEMPLATES[0]!.canvas, width: 1000, height: 500 },
      layers: [
        makeTextLayer({
          name: "Title",
          x: 100,
          y: 50,
          width: 400,
          height: 100,
          fontSize: 40,
          letterSpacing: 4,
        }),
        makeShapeLayer({ name: "Bar", x: 0, y: 400, width: 1000, height: 10, radius: 4 }),
      ],
    };
    const project = instantiateTemplate(template, { width: 2000, height: 1000, name: "Scaled" });
    expect(project.name).toBe("Scaled");
    const [title, bar] = project.layers;
    expect(title).toMatchObject({ x: 200, y: 100, width: 800, height: 200, fontSize: 80, letterSpacing: 8 });
    expect(bar).toMatchObject({ width: 2000, height: 20, radius: 8 });
  });

  it("converts a project back into a user template", () => {
    const project = createProject({ name: "User design" });
    project.layers.push(makeShapeLayer({ name: "Panel" }));
    const template = projectToTemplate(project, { category: "UI", description: "Reusable" });
    expect(template.name).toBe("User design");
    expect(template.category).toBe("UI");
    expect(template.description).toBe("Reusable");
    expect(template.builtin).toBe(false);
    expect(template.layers).toEqual(project.layers);
  });
});

describe("project factories", () => {
  it("clones a project with new ids but identical content", () => {
    const source = createProject({ name: "Source" });
    source.layers.push(makeTextLayer({ name: "Title", content: "Furina" }));
    const copy = cloneProject(source, "Copy");
    expect(copy.id).not.toBe(source.id);
    expect(copy.name).toBe("Copy");
    expect(copy.metadata.name).toBe("Copy");
    expect(copy.layers).toHaveLength(1);
    expect(copy.layers[0]!.id).not.toBe(source.layers[0]!.id);
    expect((copy.layers[0] as { content: string }).content).toBe("Furina");
    expect(source.layers[0]!.id).not.toBe(copy.layers[0]!.id);
  });

  it("collects unique image asset ids", () => {
    const project = createProject();
    project.layers.push(
      makeImageLayer({ name: "A", assetId: "art-a" }),
      makeImageLayer({ name: "B", assetId: "art-a" }),
      makeTextLayer({ name: "T" }),
      makeImageLayer({ name: "C", assetId: "art-b" }),
    );
    expect(collectAssetIds(project)).toEqual(["art-a", "art-b"]);
  });

  it("resizes a project by stretching geometry", () => {
    const project = createProject({ width: 1000, height: 500 });
    project.layers.push(makeTextLayer({ name: "T", x: 100, y: 50, width: 200, height: 100, fontSize: 40 }));
    const resized = resizeProjectCanvas(project, 2000, 1000);
    expect(resized.canvas.width).toBe(2000);
    expect(resized.canvas.height).toBe(1000);
    expect(resized.layers[0]).toMatchObject({ x: 200, y: 100, width: 400, height: 200, fontSize: 80 });
  });

  it("resizes a project with fit and letterboxes the composition", () => {
    const project = createProject({ width: 1000, height: 500 });
    project.layers.push(makeTextLayer({ name: "T", x: 0, y: 0, width: 100, height: 50, fontSize: 20 }));
    const resized = resizeProjectCanvas(project, 1000, 1000, { mode: "fit" });
    // Scale factor is 1 on both axes because width matches; the remaining height is letterboxed.
    expect(resized.layers[0]).toMatchObject({ x: 0, y: 250, width: 100, height: 50, fontSize: 20 });
  });

  it("scales text font size with the smaller axis on cover resize", () => {
    const project = createProject({ width: 1000, height: 500 });
    project.layers.push(makeTextLayer({ name: "T", fontSize: 40, width: 100, height: 100 }));
    const resized = resizeProjectCanvas(project, 2000, 2000, { mode: "cover" });
    expect(resized.layers[0]).toMatchObject({ width: 400, height: 400, fontSize: 160 });
  });
});

describe("characters", () => {
  it("ships unique character ids and asset ids", () => {
    expect(CHARACTERS.length).toBeGreaterThan(50);
    expect(new Set(CHARACTERS.map((character) => character.id)).size).toBe(CHARACTERS.length);
    expect(new Set(CHARACTERS.map((character) => character.assetId)).size).toBe(CHARACTERS.length);
    for (const character of CHARACTERS) {
      expect(character.name).toBeTruthy();
      expect(character.assetId).toBe(`char-${character.id}`);
      expect(character.colors.accent).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });
});