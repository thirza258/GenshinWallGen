// Main-thread client with worker execution, progress and a local fallback.
import {
  generateAsync,
  generateBatch,
  generatePack,
} from "../generators/index.js";
import { diagnoseCharacter } from "../character-engine/diagnostics.js";

let counter = 0;

export class GenerationClient {
  constructor() {
    this.worker = null;
    this.pending = new Map();
    this.failed = false;
    this.localControllers = new Map();
    this.enabled =
      typeof Worker !== "undefined" && typeof URL !== "undefined";
  }

  ensureWorker() {
    if (!this.enabled || this.failed) return null;
    if (this.worker) return this.worker;
    try {
      this.worker = new Worker(
        new URL("./generation.worker.js", import.meta.url),
        { type: "module" },
      );
      this.worker.onmessage = (event) => {
        const message = event.data || {};
        const entry = this.pending.get(message.id);
        if (!entry) return;
        if (message.type === "progress") {
          entry.onProgress?.(message);
          return;
        }
        this.pending.delete(message.id);
        if (message.type === "result") entry.resolve(message.result);
        else if (message.type === "cancelled") {
          const error = new Error("Generation cancelled.");
          error.cancelled = true;
          entry.reject(error);
        } else entry.reject(new Error(message.error?.message || "Generation failed."));
      };
      this.worker.onerror = () => {
        this.failed = true;
        for (const entry of this.pending.values()) {
          entry.reject(new Error("The generation worker stopped unexpectedly."));
        }
        this.pending.clear();
      };
    } catch {
      this.failed = true;
      this.worker = null;
    }
    return this.worker;
  }

  async run(job, { onProgress = () => {} } = {}) {
    const id = `job-${++counter}`;
    const worker = this.ensureWorker();
    if (worker) {
      return new Promise((resolve, reject) => {
        this.pending.set(id, { resolve, reject, onProgress });
        worker.postMessage({ type: "run", id, job });
      });
    }
    return this.runLocal(id, job, onProgress);
  }

  async runLocal(id, job, onProgress) {
    const controller = { cancelled: false };
    this.localControllers.set(id, controller);
    const isCancelled = () => controller.cancelled;
    try {
      if (job.type === "batch")
        return await generateBatch(job.config, {
          count: job.count,
          isCancelled,
          onProgress,
        });
      if (job.type === "pack")
        return await generatePack(job.config, { isCancelled, onProgress });
      if (job.type === "diagnose") return diagnoseCharacter(job.result);
      return await generateAsync(job.config, { isCancelled, onProgress });
    } catch (error) {
      if (controller.cancelled || error.cancelled) {
        const cancelled = new Error("Generation cancelled.");
        cancelled.cancelled = true;
        throw cancelled;
      }
      throw error;
    } finally {
      this.localControllers.delete(id);
    }
  }

  cancel() {
    for (const entry of this.pending.values()) {
      const error = new Error("Generation cancelled.");
      error.cancelled = true;
      entry.reject(error);
    }
    for (const id of this.pending.keys())
      this.worker?.postMessage({ type: "cancel", id });
    this.pending.clear();
    for (const [id, controller] of this.localControllers) {
      controller.cancelled = true;
      this.localControllers.delete(id);
    }
  }

  terminate() {
    this.cancel();
    this.worker?.terminate();
    this.worker = null;
  }
}

export function createGenerationClient() {
  return new GenerationClient();
}