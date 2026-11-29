import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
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

function gwgAsync(args, options = {}) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [cli, ...args], {
      cwd: repoRoot,
      ...options,
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("close", (status) => resolve({ status, stdout, stderr }));
  });
}

function expectProject(project, expected) {
  assert.equal(project.canvas.width, expected.width);
  assert.equal(project.canvas.height, expected.height);
  assert.equal(project.metadata.characterId, expected.characterId);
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

  it("creates and renders a design with the local AI planner", async () => {
    const projectFile = path.join(workDir, "local-plan.gwg");
    const imageFile = path.join(workDir, "local-plan.png");
    const result = gwg(
      [
        "ai",
        "create a dark Furina wallpaper for 960x540, Furina on the right, leave the left empty for text, add a clock",
        "--local",
        "--out",
        projectFile,
        "--render",
        imageFile,
      ],
      { env: { ...process.env, OPENROUTER_API_KEY: "" } },
    );
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /local design engine/);
    assert.match(result.stdout, /Rendered 960×540/);
    const png = await readFile(imageFile);
    assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
    const core = await import(path.join(repoRoot, "packages", "gwg-core", "dist", "index.js"));
    const bundle = core.readProjectBundle(new Uint8Array(await readFile(projectFile)));
    expectProject(bundle.project, { width: 960, height: 540, characterId: "furina" });
  });

  it("uses OpenRouter when configured and validates the structured plan", async () => {
    const plan = {
      action: "create_wallpaper",
      name: "OpenRouter Nahida",
      templateId: "akasha-wisdom",
      characterId: "nahida",
      canvas: { width: 960, height: 540 },
      title: "NAHIDA",
      subtitle: "Dendro · Catalyst",
      label: "Sumeru · Dendro · Catalyst",
      quote: "Physic of Purity",
      widgets: ["clock"],
      layout: {
        characterSide: "right",
        characterVertical: "bottom",
        characterScale: 0.9,
        textSide: "left",
        textVertical: "middle",
        textWidth: 0.42,
        safeArea: 0.05,
      },
      explanation: "OpenRouter plan for the CLI test.",
    };
    let receivedAuthorization = "";
    let receivedBody = null;
    const server = createServer((req, res) => {
      receivedAuthorization = String(req.headers.authorization ?? "");
      const chunks = [];
      req.on("data", (chunk) => chunks.push(chunk));
      req.on("end", () => {
        receivedBody = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        res.writeHead(200, { "content-type": "application/json" });
        res.end(
          JSON.stringify({
            model: "test/model",
            choices: [{ message: { content: JSON.stringify(plan) }, finish_reason: "stop" }],
            usage: { prompt_tokens: 10, completion_tokens: 20, total_tokens: 30 },
          }),
        );
      });
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    try {
      const { port } = server.address();
      const projectFile = path.join(workDir, "openrouter.gwg");
      const result = await gwgAsync(["ai", "a Nahida wallpaper for 960x540", "--out", projectFile], {
        env: {
          ...process.env,
          OPENROUTER_API_KEY: "test-key",
          OPENROUTER_BASE_URL: `http://127.0.0.1:${port}/v1`,
          OPENROUTER_MODEL: "test/model",
        },
      });
      assert.equal(result.status, 0, result.stderr);
      assert.match(result.stdout, /openrouter · test\/model/);
      assert.match(result.stdout, /30 tokens/);
      assert.equal(receivedAuthorization, "Bearer test-key");
      assert.equal(receivedBody.model, "test/model");
      const core = await import(path.join(repoRoot, "packages", "gwg-core", "dist", "index.js"));
      const bundle = core.readProjectBundle(new Uint8Array(await readFile(projectFile)));
      expectProject(bundle.project, { width: 960, height: 540, characterId: "nahida" });
      assert.ok(bundle.project.layers.some((layer) => layer.type === "text" && layer.content === "NAHIDA"));
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it("batch-generates character × resolution variants through the queue", async () => {
    const outDir = path.join(workDir, "batch-generate");
    const result = gwg([
      "batch",
      "generate",
      "--template",
      "aurora-furina",
      "--characters",
      "furina,nahida",
      "--resolutions",
      "320x180,480x270",
      "--out-dir",
      outDir,
      "--format",
      "webp",
      "--concurrency",
      "2",
    ]);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /Generating 4 wallpapers/);
    assert.match(result.stdout, /4 completed, 0 failed/);
    for (const name of ["furina-320x180", "furina-480x270", "nahida-320x180", "nahida-480x270"]) {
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