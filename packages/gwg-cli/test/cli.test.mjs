import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { after, before, describe, it } from "node:test";

const here = path.dirname(fileURLToPath(import.meta.url));
const cli = path.resolve(here, "..", "bin", "gwg.mjs");
const repoRoot = path.resolve(here, "..", "..", "..");

function gwg(args, options = {}) {
  return spawnSync(process.execPath, [cli, ...args], {
    cwd: repoRoot,
    encoding: "utf8",
    timeout: 120_000,
    ...options,
  });
}

describe("gwg CLI", () => {
  let workDir;

  before(async () => {
    workDir = await mkdtemp(path.join(tmpdir(), "gwg-cli-"));
  });

  after(async () => {
    await rm(workDir, { recursive: true, force: true });
  });

  it("prints help", () => {
    const result = gwg(["help"]);
    assert.equal(result.status, 0);
    assert.match(result.stdout, /gwg new/);
    assert.match(result.stdout, /gwg render/);
  });

  it("lists built-in templates", () => {
    const result = gwg(["templates"]);
    assert.equal(result.status, 0);
    assert.match(result.stdout, /aurora-furina/);
    assert.match(result.stdout, /Ultrawide/);
  });

  it("searches characters", () => {
    const result = gwg(["characters", "furina"]);
    assert.equal(result.status, 0);
    assert.match(result.stdout, /Furina/);
    assert.match(result.stdout, /Hydro/);
  });

  it("creates, inspects, resolves and renders a portable project", async () => {
    const projectFile = path.join(workDir, "nahida.gwg");
    const imageFile = path.join(workDir, "nahida.png");

    const created = gwg(["new", projectFile, "--template", "akasha-wisdom", "--width", "1280", "--height", "720"]);
    assert.equal(created.status, 0, created.stderr);
    assert.match(created.stdout, /Created 1280×720/);
    assert.ok((await stat(projectFile)).size > 0);

    const inspected = gwg(["inspect", projectFile]);
    assert.equal(inspected.status, 0, inspected.stderr);
    assert.match(inspected.stdout, /Canvas:\s+1280 × 720/);
    assert.match(inspected.stdout, /Layers:/);

    const assets = gwg(["assets", projectFile]);
    assert.equal(assets.status, 0, assets.stderr);
    assert.doesNotMatch(assets.stdout, /MISSING/);

    const rendered = gwg(["render", projectFile, "--out", imageFile, "--format", "png"]);
    assert.equal(rendered.status, 0, rendered.stderr);
    assert.match(rendered.stdout, /Rendered 1280×720/);
    const png = await readFile(imageFile);
    assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  });

  it("renders the bundled sample project", async () => {
    const imageFile = path.join(workDir, "sample.jpg");
    const rendered = gwg([
      "preview",
      path.join(repoRoot, "samples", "aurora-reverie.gwg"),
      "--out",
      imageFile,
      "--format",
      "jpeg",
    ]);
    assert.equal(rendered.status, 0, rendered.stderr);
    assert.match(rendered.stdout, /Assets: embedded/);
    const jpeg = await readFile(imageFile);
    assert.deepEqual([...jpeg.subarray(0, 3)], [255, 216, 255]);
  });

  it("batch renders every project in a directory", async () => {
    const projectDir = path.join(workDir, "batch-projects");
    const outDir = path.join(workDir, "batch-output");
    await mkdir(projectDir, { recursive: true });
    for (const [name, character] of [["furina", "furina"], ["nahida", "nahida"]]) {
      const created = gwg(["new", path.join(projectDir, `${name}.gwg`), "--character", character, "--width", "640", "--height", "360"]);
      assert.equal(created.status, 0, created.stderr);
    }
    const result = gwg(["batch", projectDir, "--out-dir", outDir, "--format", "webp"]);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /2 rendered, 0 failed/);
    for (const name of ["furina", "nahida"]) {
      const buffer = await readFile(path.join(outDir, `${name}.webp`));
      assert.equal(buffer.subarray(0, 4).toString("ascii"), "RIFF");
    }
  });

  it("reports missing assets with a non-zero exit code", async () => {
    const projectFile = path.join(workDir, "bare.gwg");
    const created = gwg(["new", projectFile, "--character", "furina", "--width", "640", "--height", "480"]);
    assert.equal(created.status, 0, created.stderr);
    // Strip the embedded assets by keeping only project.json, simulating a bare project moved to a new machine.
    const core = await import(path.join(repoRoot, "packages", "gwg-core", "dist", "index.js"));
    const data = new Uint8Array(await readFile(projectFile));
    const bundle = core.readProjectBundle(data);
    const bare = path.join(workDir, "bare.json");
    const { writeFile } = await import("node:fs/promises");
    await writeFile(bare, core.serializeProject(bundle.project));
    // Built-in characters still resolve through the repo manifest, so force an unknown asset.
    const project = JSON.parse(await readFile(bare, "utf8"));
    project.layers[0].assetId = "asset-does-not-exist";
    await writeFile(bare, JSON.stringify(project));
    const assets = gwg(["assets", bare]);
    assert.equal(assets.status, 1);
    assert.match(assets.stdout, /MISSING\s+asset-does-not-exist/);
    const rendered = gwg(["render", bare, "--out", path.join(workDir, "never.png")]);
    assert.equal(rendered.status, 1);
    assert.match(rendered.stderr, /Missing assets/);
  });
});