// Web Worker host for procedural generation. Jobs yield between layers and
// variants so cancellation messages are observed promptly.
import {
  generateAsync,
  generateBatch,
  generatePack,
} from "../generators/index.js";
import { diagnoseCharacter } from "../character-engine/diagnostics.js";

const cancelled = new Set();

function post(message) {
  globalThis.postMessage(message);
}

async function runJob(id, job) {
  const isCancelled = () => cancelled.has(id);
  try {
    if (job.type === "batch") {
      const result = await generateBatch(job.config, {
        count: job.count,
        isCancelled,
        onProgress: ({ progress, stage, variant }) =>
          post({ id, type: "progress", progress, stage, variant }),
      });
      if (!cancelled.has(id)) post({ id, type: "result", result });
    } else if (job.type === "pack") {
      const result = await generatePack(job.config, {
        isCancelled,
        onProgress: (progress) => post({ id, type: "progress", ...progress }),
      });
      if (!cancelled.has(id)) post({ id, type: "result", result });
    } else if (job.type === "diagnose") {
      post({ id, type: "result", result: diagnoseCharacter(job.result) });
    } else {
      const result = await generateAsync(job.config, {
        isCancelled,
        onProgress: ({ progress, stage }) =>
          post({ id, type: "progress", progress, stage }),
      });
      if (!cancelled.has(id)) post({ id, type: "result", result });
    }
  } catch (error) {
    if (cancelled.has(id) || error?.cancelled) post({ id, type: "cancelled" });
    else
      post({
        id,
        type: "error",
        error: {
          name: error?.name || "Error",
          message: error?.message || "Generation failed.",
        },
      });
  } finally {
    cancelled.delete(id);
  }
}

globalThis.onmessage = (event) => {
  const message = event.data || {};
  if (message.type === "cancel") {
    cancelled.add(message.id);
    return;
  }
  if (message.type === "run" && message.id) {
    void runJob(message.id, message.job || { type: "single", config: message.config });
  }
};