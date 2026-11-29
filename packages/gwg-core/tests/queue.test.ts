import { describe, expect, it } from "vitest";
import { GENERATION_PRIORITIES, GenerationQueue } from "../src/index.js";

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

describe("generation queue", () => {
  it("runs higher-priority jobs first", async () => {
    const order: string[] = [];
    const queue = new GenerationQueue<string, string>(
      async (input) => {
        order.push(input);
        return input;
      },
      { concurrency: 1 },
    );
    queue.pause();
    queue.enqueue("batch", { priority: GENERATION_PRIORITIES.batch });
    queue.enqueue("preview", { priority: GENERATION_PRIORITIES.preview });
    queue.enqueue("export", { priority: GENERATION_PRIORITIES.export });
    queue.resume();
    await queue.whenIdle();
    expect(order).toEqual(["preview", "export", "batch"]);
    queue.close();
  });

  it("respects the concurrency limit", async () => {
    let active = 0;
    let maxActive = 0;
    const queue = new GenerationQueue<number, number>(
      async (input) => {
        active += 1;
        maxActive = Math.max(maxActive, active);
        await delay(20);
        active -= 1;
        return input;
      },
      { concurrency: 2 },
    );
    for (let index = 0; index < 6; index += 1) queue.enqueue(index);
    await queue.whenIdle();
    expect(maxActive).toBe(2);
    expect(queue.stats()).toMatchObject({ completed: 6, running: 0, queued: 0 });
    queue.close();
  });

  it("reports progress and results", async () => {
    const queue = new GenerationQueue<{ value: number }, number>(
      async (input, context) => {
        context.report(0.25, "starting");
        await delay(5);
        context.report(0.75, "almost");
        return input.value * 2;
      },
      { concurrency: 1 },
    );
    const events: number[] = [];
    queue.onEvent((event) => {
      if (event.type === "job") events.push(event.job.progress);
    });
    const id = queue.enqueue({ value: 21 });
    await queue.whenIdle();
    const job = queue.get(id)!;
    expect(job.status).toBe("completed");
    expect(job.result).toBe(42);
    expect(job.progress).toBe(1);
    expect(events).toContain(0.25);
    expect(events).toContain(0.75);
    queue.close();
  });

  it("deduplicates active jobs by key", async () => {
    let renders = 0;
    const queue = new GenerationQueue<string, string>(
      async (input) => {
        renders += 1;
        await delay(25);
        return input;
      },
      { concurrency: 1 },
    );
    const first = queue.enqueue("same", { key: "project-a-1920" });
    const second = queue.enqueue("same", { key: "project-a-1920" });
    const third = queue.enqueue("same", { key: "project-b-1920" });
    expect(second).toBe(first);
    expect(third).not.toBe(first);
    await queue.whenIdle();
    expect(renders).toBe(2);
    queue.close();
  });

  it("retries failed jobs", async () => {
    let attempts = 0;
    const queue = new GenerationQueue<string, string>(
      async (input) => {
        attempts += 1;
        if (attempts === 1) throw new Error("transient");
        return input.toUpperCase();
      },
      { concurrency: 1, maxAttempts: 2, retryDelayMs: 5 },
    );
    const id = queue.enqueue("retry-me");
    await queue.whenIdle();
    const job = queue.get(id)!;
    expect(job.status).toBe("completed");
    expect(job.attempts).toBe(2);
    expect(job.result).toBe("RETRY-ME");
    expect(attempts).toBe(2);
    queue.close();
  });

  it("cancels a running job", async () => {
    let started = false;
    const queue = new GenerationQueue<void, void>(
      async (_input, context) => {
        started = true;
        await new Promise<void>((_resolve, reject) => {
          context.signal.addEventListener("abort", () => reject(new DOMException("cancelled", "AbortError")));
        });
      },
      { concurrency: 1 },
    );
    const id = queue.enqueue(undefined);
    for (let index = 0; index < 20 && !started; index += 1) await delay(5);
    expect(started).toBe(true);
    expect(queue.cancel(id)).toBe(true);
    await queue.whenIdle();
    expect(queue.get(id)!.status).toBe("cancelled");
    queue.close();
  });

  it("cancels queued jobs without executing them", async () => {
    let runs = 0;
    const queue = new GenerationQueue<string, string>(async (input) => {
      runs += 1;
      return input;
    });
    queue.pause();
    const id = queue.enqueue("queued");
    expect(queue.cancel(id)).toBe(true);
    queue.resume();
    await queue.whenIdle();
    expect(runs).toBe(0);
    expect(queue.get(id)!.status).toBe("cancelled");
    queue.close();
  });

  it("times out a hung job", async () => {
    const queue = new GenerationQueue<void, void>(
      async (_input, context) => {
        await new Promise<void>((_resolve, reject) => {
          context.signal.addEventListener("abort", () => reject(new DOMException("timeout", "AbortError")));
        });
      },
      { concurrency: 1, maxAttempts: 1, timeoutMs: 1_000 },
    );
    const id = queue.enqueue(undefined);
    await queue.whenIdle();
    const job = queue.get(id)!;
    expect(job.status).toBe("failed");
    expect(job.error).toMatch(/timed out/i);
    queue.close();
  });
});