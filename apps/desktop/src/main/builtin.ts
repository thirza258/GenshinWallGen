import { app } from "electron";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { BuiltinManifest } from "../shared/types.js";

let cachedRoot: string | null = null;
let cachedManifest: BuiltinManifest | null = null;

export function getBuiltinRoot(): string {
  if (cachedRoot) return cachedRoot;
  const candidates = [
    process.env.GWG_BUILTIN_DIR,
    path.join(process.resourcesPath, "builtin-assets"),
    path.resolve(app.getAppPath(), "resources", "builtin"),
    path.resolve(app.getAppPath(), "..", "..", "assets"),
    path.resolve(process.cwd(), "..", "..", "assets"),
    path.resolve(process.cwd(), "assets"),
  ].filter((value): value is string => Boolean(value));
  for (const candidate of candidates) {
    if (existsSync(path.join(candidate, "manifest.json"))) {
      cachedRoot = candidate;
      return candidate;
    }
  }
  cachedRoot = candidates[0] ?? path.resolve(process.cwd(), "assets");
  return cachedRoot;
}

export async function readBuiltinManifest(): Promise<BuiltinManifest> {
  if (cachedManifest) return cachedManifest;
  const root = getBuiltinRoot();
  const text = await readFile(path.join(root, "manifest.json"), "utf8");
  cachedManifest = JSON.parse(text) as BuiltinManifest;
  return cachedManifest;
}

export function builtinPath(relativePath: string): string {
  const root = getBuiltinRoot();
  const normalized = relativePath.replace(/\\/g, "/").replace(/^\/+/, "");
  const resolved = path.resolve(root, normalized);
  if (resolved !== root && !resolved.startsWith(root + path.sep)) {
    throw new Error("Invalid built-in asset path");
  }
  return resolved;
}

export function builtinUrl(relativePath: string): string {
  const normalized = relativePath.replace(/\\/g, "/").replace(/^\/+/, "");
  return `gwg://builtin/${normalized.split("/").map(encodeURIComponent).join("/")}`;
}

export function getBuiltinFontsDir(): string {
  return path.join(getBuiltinRoot(), "fonts");
}

export function getBuiltinIconPath(name: "app" | "tray" = "app"): string {
  const file = name === "tray" ? "icons/tray.png" : "icons/icon.png";
  return builtinPath(file);
}
