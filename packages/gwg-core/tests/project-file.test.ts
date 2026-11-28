import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import {
  ProjectFormatError,
  computeRenderCacheKey,
  createProject,
  exportProjectBundle,
  exportTemplateBundle,
  makeShapeLayer,
  makeTextLayer,
  parseProjectJson,
  parseTemplateJson,
  projectToTemplate,
  readProjectBundle,
  readTemplateBundle,
  serializeProject,
  sha256Hex,
  stableStringify,
} from "../src/index.js";

const createSample = () =>
  createProject({
    name: "Sample",
    width: 1280,
    height: 720,
  });

describe("project file", () => {
  it("round-trips a project through JSON", () => {
    const project = createProject({ name: "Round Trip" });
    project.layers.push(makeTextLayer({ name: "Title", content: "Hello Teyvat" }));
    const parsed = parseProjectJson(serializeProject(project));
    expect(parsed).toEqual(project);
  });

  it("reports invalid JSON with a useful error", () => {
    expect(() => parseProjectJson("{not json")).toThrow(ProjectFormatError);
    expect(() => parseProjectJson("{not json")).toThrow(/valid JSON/i);
  });

  it("migrates legacy version 0 projects", () => {
    const legacy = {
      name: "Legacy",
      canvas: { width: 1920, height: 1080 },
      layers: [makeTextLayer({ name: "Old title" })],
    };
    const project = parseProjectJson(JSON.stringify(legacy));
    expect(project.schemaVersion).toBe(1);
    expect(project.name).toBe("Legacy");
    expect(project.layers).toHaveLength(1);
    expect(project.canvas.background).toBe("#0b0e14");
    expect(project.assets).toEqual([]);
  });

  it("refuses projects from a newer schema", () => {
    expect(() => parseProjectJson(JSON.stringify({ schemaVersion: 99 }))).toThrow(/newer version/i);
  });

  it("refuses non-object documents", () => {
    expect(() => parseProjectJson("42")).toThrow(ProjectFormatError);
    expect(() => parseProjectJson("[]")).toThrow(ProjectFormatError);
    expect(() => parseTemplateJson("[]")).toThrow(ProjectFormatError);
    expect(() => parseTemplateJson("null")).toThrow(ProjectFormatError);
  });

  it("treats a plain project.json file as a bundle for backwards compatibility", () => {
    const project = createSample();
    const bundle = readProjectBundle(strToU8(serializeProject(project)));
    expect(bundle.project.id).toBe(project.id);
    expect(bundle.assets).toEqual([]);
  });

  it("exports and reads project bundles with assets and a preview", () => {
    const project = createProject({
      name: "Bundled",
      assets: [{ id: "art-1", name: "Art", category: "character", hash: "abc", filename: "art.png" }],
    });
    project.layers.push(makeTextLayer({ name: "Title" }));
    const assetBytes = new Uint8Array([137, 80, 78, 71]);
    const preview = new Uint8Array([1, 2, 3]);
    const zip = exportProjectBundle(
      project,
      [{ id: "art-1", filename: "art.png", data: assetBytes }],
      preview,
      { author: "tester" },
    );
    const entries = unzipSync(zip);
    expect(Object.keys(entries)).toContain("project.json");
    expect(Object.keys(entries)).toContain("metadata.json");
    expect(Object.keys(entries)).toContain("previews/preview.png");

    const bundle = readProjectBundle(zip);
    expect(bundle.project.name).toBe("Bundled");
    expect(bundle.assets).toHaveLength(1);
    expect(bundle.assets[0]?.id).toBe("art-1");
    expect(bundle.assets[0]?.data).toEqual(assetBytes);
    expect(bundle.preview).toEqual(preview);
    expect(bundle.metadata.author).toBe("tester");
    expect(bundle.metadata.format).toBe("genshinwallgen-project");
  });

  it("neutralizes path traversal in asset filenames", () => {
    const project = createSample();
    const zip = exportProjectBundle(project, [
      { id: "evil", filename: "../../escape.png", data: new Uint8Array([1]) },
    ]);
    const entries = Object.keys(unzipSync(zip));
    expect(entries.every((entry) => !entry.includes(".."))).toBe(true);
    expect(entries).toContain("assets/evil/escape.png");
  });

  it("rejects damaged archives", () => {
    expect(() => readProjectBundle(new Uint8Array([1, 2, 3, 4]))).toThrow(/damaged|not a \.gwg/i);
    expect(() => readProjectBundle(new Uint8Array())).toThrow(/empty/i);
  });

  it("rejects archives that contain too many entries", () => {
    const files: Record<string, [Uint8Array, { level: 0 }]> = {};
    for (let index = 0; index < 4100; index += 1) {
      files[`entry-${index}.txt`] = [new Uint8Array([0]), { level: 0 }];
    }
    expect(() => readProjectBundle(zipSync(files))).toThrow(/too many files/i);
  });

  it("rejects archives missing project.json", () => {
    const zip = zipSync({ "other.json": [strToU8("{}"), { level: 0 }] });
    expect(() => readProjectBundle(zip)).toThrow(/missing project\.json/i);
  });

  it("exports and reads template bundles", () => {
    const project = createSample();
    project.layers.push(makeShapeLayer({ name: "Panel" }));
    const template = projectToTemplate(project, { name: "Panel Template", category: "UI" });
    const zip = exportTemplateBundle(template, [{ id: "font", filename: "note.txt", data: strToU8("hi") }]);
    const bundle = readTemplateBundle(zip);
    expect(bundle.template.name).toBe("Panel Template");
    expect(bundle.template.category).toBe("UI");
    expect(bundle.assets).toHaveLength(1);
    expect(strFromU8(bundle.assets[0]!.data)).toBe("hi");
    expect(readTemplateBundle(strToU8(JSON.stringify(template))).template.id).toBe(template.id);
  });
});

describe("render cache key", () => {
  it("is deterministic regardless of object key order", () => {
    const a = stableStringify({ b: 2, a: 1, nested: { y: true, x: false } });
    const b = stableStringify({ nested: { x: false, y: true }, a: 1, b: 2 });
    expect(a).toBe(b);
  });

  it("changes when the project, size or format changes", async () => {
    const project = createSample();
    const base = await computeRenderCacheKey({
      project,
      assetHashes: {},
      width: 1280,
      height: 720,
      format: "png",
    });
    const same = await computeRenderCacheKey({
      project,
      assetHashes: {},
      width: 1280,
      height: 720,
      format: "png",
    });
    expect(same).toBe(base);

    const resized = await computeRenderCacheKey({
      project,
      assetHashes: {},
      width: 1280,
      height: 720,
      format: "webp",
    });
    expect(resized).not.toBe(base);

    const withLayer = createSample();
    withLayer.layers.push(makeTextLayer({ name: "New layer" }));
    const edited = await computeRenderCacheKey({
      project: withLayer,
      assetHashes: {},
      width: 1280,
      height: 720,
      format: "png",
    });
    expect(edited).not.toBe(base);
  });

  it("changes when an asset hash changes", async () => {
    const project = createSample();
    const first = await computeRenderCacheKey({ project, assetHashes: { a: "1" }, width: 1, height: 1, format: "png" });
    const second = await computeRenderCacheKey({ project, assetHashes: { a: "2" }, width: 1, height: 1, format: "png" });
    expect(first).not.toBe(second);
  });

  it("changes when lossy export quality changes", async () => {
    const project = createSample();
    const first = await computeRenderCacheKey({
      project,
      assetHashes: {},
      width: 1280,
      height: 720,
      format: "jpeg",
      quality: 0.6,
    });
    const second = await computeRenderCacheKey({
      project,
      assetHashes: {},
      width: 1280,
      height: 720,
      format: "jpeg",
      quality: 0.95,
    });
    expect(first).not.toBe(second);
  });

  it("computes the standard sha256 digest", async () => {
    await expect(sha256Hex("abc")).resolves.toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });
});