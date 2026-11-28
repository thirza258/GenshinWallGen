import { safeStorage } from "electron";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { AiProvider } from "../shared/types.js";
import { writeFileAtomic } from "./library.js";

interface SecretsFile {
  version: 1;
  values: Partial<Record<AiProvider, string>>;
}

export class SecretsStore {
  private data: SecretsFile = { version: 1, values: {} };
  private readonly file: string;
  private loaded = false;

  constructor(root: string) {
    this.file = path.join(root, "secrets.json");
  }

  async load(): Promise<void> {
    if (this.loaded) return;
    this.loaded = true;
    if (!existsSync(this.file)) return;
    try {
      const raw = JSON.parse(await readFile(this.file, "utf8")) as SecretsFile;
      if (raw && raw.version === 1 && raw.values && typeof raw.values === "object") this.data = raw;
    } catch {
      this.data = { version: 1, values: {} };
    }
  }

  private encode(value: string): string {
    if (safeStorage.isEncryptionAvailable()) {
      return `enc:${safeStorage.encryptString(value).toString("base64")}`;
    }
    return `plain:${Buffer.from(value, "utf8").toString("base64")}`;
  }

  private decode(value: string | undefined): string {
    if (!value) return "";
    if (value.startsWith("enc:")) {
      try {
        return safeStorage.decryptString(Buffer.from(value.slice(4), "base64"));
      } catch {
        return "";
      }
    }
    if (value.startsWith("plain:")) {
      try {
        return Buffer.from(value.slice(6), "base64").toString("utf8");
      } catch {
        return "";
      }
    }
    return value;
  }

  async set(provider: AiProvider, value: string): Promise<void> {
    await this.load();
    if (!value.trim()) delete this.data.values[provider];
    else this.data.values[provider] = this.encode(value.trim());
    await writeFileAtomic(this.file, JSON.stringify(this.data, null, 2));
  }

  async get(provider: AiProvider): Promise<string> {
    await this.load();
    return this.decode(this.data.values[provider]);
  }

  async has(provider: AiProvider): Promise<boolean> {
    return Boolean(await this.get(provider));
  }
}
