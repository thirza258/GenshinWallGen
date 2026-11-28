import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { APP_VERSION, RENDERER_VERSION, SCHEMA_VERSION } from "./constants.js";
import {
  TemplateSchema,
  WallpaperProjectSchema,
  type WallpaperProject,
  type WallpaperTemplate,
} from "./schema.js";

export const PROJECT_EXTENSION = "gwg";
export const TEMPLATE_EXTENSION = "gwgt";
export const PACK_EXTENSION = "gwgpack";

export interface BundleAsset {
  id: string;
  filename: string;
  data: Uint8Array;
  category?: string;
  hash?: string;
}

export interface ProjectBundle {
  project: WallpaperProject;
  assets: BundleAsset[];
  preview?: Uint8Array;
  metadata: Record<string, unknown>;
}

export interface TemplateBundle {
  template: WallpaperTemplate;
  assets: BundleAsset[];
  preview?: Uint8Array;
  metadata: Record<string, unknown>;
}

export class ProjectFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProjectFormatError";
  }
}

// Project files come from other machines and may be untrusted. Bound the
// archive before decompressing it so a zip bomb cannot exhaust memory.
const MAX_BUNDLE_BYTES = 1024 * 1024 * 1024;
const MAX_BUNDLE_ENTRY_BYTES = 512 * 1024 * 1024;
const MAX_BUNDLE_TOTAL_BYTES = 2 * 1024 * 1024 * 1024;
const MAX_BUNDLE_ENTRIES = 4096;

function unzipBundle(data: Uint8Array, kind: string): Record<string, Uint8Array> {
  if (data.byteLength > MAX_BUNDLE_BYTES) {
    throw new ProjectFormatError(`The ${kind} archive is larger than the 1 GB limit.`);
  }
  let entries = 0;
  let total = 0;
  try {
    return unzipSync(data, {
      filter: (file) => {
        entries += 1;
        if (entries > MAX_BUNDLE_ENTRIES) {
          throw new ProjectFormatError(`The ${kind} archive contains too many files.`);
        }
        if (file.originalSize > MAX_BUNDLE_ENTRY_BYTES) {
          throw new ProjectFormatError(`A file inside the ${kind} archive exceeds the 512 MB limit.`);
        }
        total += file.originalSize;
        if (total > MAX_BUNDLE_TOTAL_BYTES) {
          throw new ProjectFormatError(`The uncompressed ${kind} archive exceeds the 2 GB limit.`);
        }
        return true;
      },
    });
  } catch (error) {
    if (error instanceof ProjectFormatError) throw error;
    throw new ProjectFormatError(`The ${kind} archive is damaged or is not a valid archive.`);
  }
}

export function migrateProject(raw: unknown): WallpaperProject {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new ProjectFormatError("The project file does not contain a JSON object.");
  }
  const source = raw as Record<string, unknown>;
  const version = Number(source.schemaVersion ?? source.version ?? 0);
  if (!Number.isFinite(version) || version < 0) {
    throw new ProjectFormatError("The project has an invalid schema version.");
  }
  if (version > SCHEMA_VERSION) {
    throw new ProjectFormatError(
      `This project was created with a newer version of GenshinWallGen (schema ${version}). Update the app to open it.`,
    );
  }
  let data: Record<string, unknown> = { ...source };
  if (version < 1) {
    data = {
      ...data,
      schemaVersion: 1,
      canvas: data.canvas ?? { width: 1920, height: 1080, background: "#0b0e14" },
      layers: Array.isArray(data.layers) ? data.layers : [],
      assets: Array.isArray(data.assets) ? data.assets : [],
      metadata: data.metadata ?? {},
      app: data.app ?? { version: APP_VERSION, rendererVersion: RENDERER_VERSION },
      animation: null,
    };
  }
  const parsed = WallpaperProjectSchema.safeParse(data);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new ProjectFormatError(
      `The project is not valid${issue ? `: ${issue.path.join(".") || "root"} — ${issue.message}` : "."}`,
    );
  }
  return parsed.data;
}

export function parseProjectJson(text: string): WallpaperProject {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new ProjectFormatError("The project file is not valid JSON.");
  }
  return migrateProject(raw);
}

export function serializeProject(project: WallpaperProject): string {
  return JSON.stringify(project, null, 2);
}

export function migrateTemplate(raw: unknown): WallpaperTemplate {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new ProjectFormatError("The template file does not contain a JSON object.");
  }
  const source = raw as Record<string, unknown>;
  const parsed = TemplateSchema.safeParse({
    ...source,
    version: Number(source.version ?? 1),
  });
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new ProjectFormatError(
      `The template is not valid${issue ? `: ${issue.path.join(".") || "root"} — ${issue.message}` : "."}`,
    );
  }
  return parsed.data;
}

export function parseTemplateJson(text: string): WallpaperTemplate {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new ProjectFormatError("The template file is not valid JSON.");
  }
  return migrateTemplate(raw);
}

function safeEntryName(value: string): string {
  return value
    .replace(/\\/g, "/")
    .split("/")
    .filter((part) => part && part !== "." && part !== "..")
    .join("/");
}

export function exportProjectBundle(
  project: WallpaperProject,
  assets: BundleAsset[] = [],
  preview?: Uint8Array,
  metadata: Record<string, unknown> = {},
): Uint8Array {
  const files: Record<string, [Uint8Array, { level: 0 | 6 | 9 }]> = {
    "project.json": [
      strToU8(serializeProject(project)),
      { level: 6 },
    ],
    "metadata.json": [
      strToU8(
        JSON.stringify(
          {
            format: "genshinwallgen-project",
            formatVersion: 1,
            appVersion: APP_VERSION,
            exportedAt: new Date().toISOString(),
            name: project.name,
            schemaVersion: project.schemaVersion,
            ...metadata,
          },
          null,
          2,
        ),
      ),
      { level: 6 },
    ],
  };
  for (const asset of assets) {
    const filename = safeEntryName(asset.filename) || `${asset.id}.bin`;
    files[`assets/${safeEntryName(asset.id)}/${filename}`] = [asset.data, { level: 0 }];
  }
  if (preview && preview.byteLength > 0) {
    files["previews/preview.png"] = [preview, { level: 0 }];
  }
  return zipSync(files);
}

export function readProjectBundle(data: Uint8Array): ProjectBundle {
  if (data.byteLength === 0) throw new ProjectFormatError("The project file is empty.");
  if (data.byteLength > MAX_BUNDLE_BYTES) throw new ProjectFormatError("The project file is larger than the 1 GB limit.");
  // Backwards compatibility: allow a plain project.json file.
  if (data[0] === 0x7b) {
    const project = parseProjectJson(strFromU8(data));
    return { project, assets: [], metadata: {} };
  }
  let files: Record<string, Uint8Array>;
  try {
    files = unzipBundle(data, "project");
  } catch (error) {
    if (error instanceof ProjectFormatError) throw error;
    throw new ProjectFormatError("The project archive is damaged or is not a .gwg file.");
  }
  const projectFile = files["project.json"];
  if (!projectFile) throw new ProjectFormatError("The project archive is missing project.json.");
  const project = parseProjectJson(strFromU8(projectFile));
  const assets: BundleAsset[] = [];
  for (const [path, bytes] of Object.entries(files)) {
    const match = /^assets\/([^/]+)\/(.+)$/.exec(path);
    if (!match) continue;
    const [, id, filename] = match;
    if (!id || !filename) continue;
    const ref = project.assets.find((asset) => asset.id === id);
    assets.push({
      id,
      filename: safeEntryName(filename),
      data: bytes,
      category: ref?.category,
      hash: ref?.hash,
    });
  }
  let metadata: Record<string, unknown> = {};
  const metaFile = files["metadata.json"];
  if (metaFile) {
    try {
      metadata = JSON.parse(strFromU8(metaFile)) as Record<string, unknown>;
    } catch {
      metadata = {};
    }
  }
  return { project, assets, preview: files["previews/preview.png"], metadata };
}

export function exportTemplateBundle(
  template: WallpaperTemplate,
  assets: BundleAsset[] = [],
  preview?: Uint8Array,
  metadata: Record<string, unknown> = {},
): Uint8Array {
  const files: Record<string, [Uint8Array, { level: 0 | 6 | 9 }]> = {
    "template.json": [strToU8(JSON.stringify(template, null, 2)), { level: 6 }],
    "metadata.json": [
      strToU8(
        JSON.stringify(
          {
            format: "genshinwallgen-template",
            formatVersion: 1,
            appVersion: APP_VERSION,
            exportedAt: new Date().toISOString(),
            name: template.name,
            ...metadata,
          },
          null,
          2,
        ),
      ),
      { level: 6 },
    ],
  };
  for (const asset of assets) {
    const filename = safeEntryName(asset.filename) || `${asset.id}.bin`;
    files[`assets/${safeEntryName(asset.id)}/${filename}`] = [asset.data, { level: 0 }];
  }
  if (preview && preview.byteLength > 0) {
    files["previews/preview.png"] = [preview, { level: 0 }];
  }
  return zipSync(files);
}

export function readTemplateBundle(data: Uint8Array): TemplateBundle {
  if (data.byteLength === 0) throw new ProjectFormatError("The template file is empty.");
  if (data.byteLength > MAX_BUNDLE_BYTES) throw new ProjectFormatError("The template file is larger than the 1 GB limit.");
  if (data[0] === 0x7b) {
    const template = parseTemplateJson(strFromU8(data));
    return { template, assets: [], metadata: {} };
  }
  let files: Record<string, Uint8Array>;
  try {
    files = unzipBundle(data, "template");
  } catch (error) {
    if (error instanceof ProjectFormatError) throw error;
    throw new ProjectFormatError("The template archive is damaged or is not a .gwgt file.");
  }
  const templateFile = files["template.json"];
  if (!templateFile) throw new ProjectFormatError("The template archive is missing template.json.");
  const template = parseTemplateJson(strFromU8(templateFile));
  const assets: BundleAsset[] = [];
  for (const [path, bytes] of Object.entries(files)) {
    const match = /^assets\/([^/]+)\/(.+)$/.exec(path);
    if (!match) continue;
    const [, id, filename] = match;
    if (!id || !filename) continue;
    assets.push({ id, filename: safeEntryName(filename), data: bytes });
  }
  let metadata: Record<string, unknown> = {};
  const metaFile = files["metadata.json"];
  if (metaFile) {
    try {
      metadata = JSON.parse(strFromU8(metaFile)) as Record<string, unknown>;
    } catch {
      metadata = {};
    }
  }
  return { template, assets, preview: files["previews/preview.png"], metadata };
}

export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((entry) => stableStringify(entry)).join(",")}]`;
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`).join(",")}}`;
}

export async function sha256Hex(data: string | Uint8Array): Promise<string> {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : new Uint8Array(data);
  const buffer = bytes.buffer;
  const digest = await globalThis.crypto.subtle.digest("SHA-256", buffer);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export interface CacheKeyInput {
  project: WallpaperProject;
  assetHashes: Record<string, string>;
  width: number;
  height: number;
  format: string;
  quality?: number;
}

export async function computeRenderCacheKey(input: CacheKeyInput): Promise<string> {
  const payload = stableStringify({
    renderer: RENDERER_VERSION,
    canvas: input.project.canvas,
    layers: input.project.layers,
    animation: input.project.animation,
    assets: input.assetHashes,
    width: input.width,
    height: input.height,
    format: input.format,
    quality: input.quality,
  });
  return sha256Hex(payload);
}

export function guessMime(filename: string): string {
  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "png") return "image/png";
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "webp") return "image/webp";
  if (ext === "gif") return "image/gif";
  if (ext === "svg") return "image/svg+xml";
  if (ext === "ttf") return "font/ttf";
  if (ext === "otf") return "font/otf";
  if (ext === "woff") return "font/woff";
  if (ext === "woff2") return "font/woff2";
  return "application/octet-stream";
}

export function isSupportedImage(filename: string): boolean {
  return /\.(png|jpe?g|webp|gif|svg)$/i.test(filename);
}

export function isSupportedFont(filename: string): boolean {
  return /\.(ttf|otf|woff2?)$/i.test(filename);
}
