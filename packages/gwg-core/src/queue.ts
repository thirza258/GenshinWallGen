import { createId } from "./schema.js";

export type GenerationJobStatus = "queued" | "running" | "completed" | "failed" | "cancelled" | "retrying";

export interface GenerationJob<TInput = unknown, TResult = unknown> {
  id: string;
  key?: string;
  status: GenerationJobStatus;
  priority: number;
  progress: number;
  attempts: number;
  maxAttempts: number;
  input?: TInput;
  result?: TResult;
  error?: string;
  createdAt: string;
  startedAt?: string;
  finishedAt?: string;
  message?: string;
}

export interface GenerationContext {
  attempt: number;
  signal: AbortSignal;
  report(progress: number, message?: string): void;
}

export type GenerationHandler<TInput, TResult> = (
  input: TInput,
  context: GenerationContext,
) => Promise<TResult>;

export interface GenerationQueueOptions {
  concurrency?: number;
  maxAttempts?: number;
  retryDelayMs?: number;
  timeoutMs?: number;
}

export interface EnqueueOptions {
  priority?: number;
  key?: string;
  dedupe?: boolean;
  maxAttempts?: number;
}

export type GenerationQueueEvent<TInput, TResult> =
  | { type: "job"; job: GenerationJob<TInput, TResult> }
  | { type: "drained" };

export interface QueueStats {
  queued: number;
  running: number;
  retrying: number;
  completed: number;
  failed: number;
  cancelled: number;
  active: number;
}

type Listener<TInput, TResult> = (event: GenerationQueueEvent<TInput, TResult>) => void;

const PRIORITY_PREVIEW = 100;
const PRIORITY_EXPORT = 80;
const PRIORITY_SCHEDULED = 50;
const PRIORITY_BATCH = 20;

export const GENERATION_PRIORITIES = {
  preview: PRIORITY_PREVIEW,
  export: PRIORITY_EXPORT,
  scheduled: PRIORITY_SCHEDULED,
  batch: PRIORITY_BATCH,
} as const;

/**
 * Priority generation queue shared by the desktop app, CLI and agent tools.
 * The renderer itself stays isolated: a handler receives an input and returns
 * a result, and the queue manages status, concurrency, cancellation,
 * timeouts, retries, duplicate suppression and progress reporting.
 */
export class GenerationQueue<TInput, TResult> {
  private readonly handler: GenerationHandler<TInput, TResult>;
  private readonly options: Required<GenerationQueueOptions>;
  private readonly jobs = new Map<string, GenerationJob<TInput, TResult>>();
  private readonly queue: string[] = [];
  private readonly active = new Set<string>();
  private readonly listeners = new Set<Listener<TInput, TResult>>();
  private readonly controllers = new Map<string, AbortController>();
  private readonly retryTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private idleWaiters: Array<() => void> = [];
  private paused = false;
  private closed = false;

  constructor(handler: GenerationHandler<TInput, TResult>, options: GenerationQueueOptions = {}) {
    this.handler = handler;
    this.options = {
      concurrency: Math.max(1, Math.min(16, Math.round(options.concurrency ?? 1))),
      maxAttempts: Math.max(1, Math.min(10, Math.round(options.maxAttempts ?? 2))),
      retryDelayMs: Math.max(0, Math.min(60_000, Math.round(options.retryDelayMs ?? 500))),
      timeoutMs: Math.max(1_000, Math.round(options.timeoutMs ?? 10 * 60_000)),
    };
  }

  onEvent(listener: Listener<TInput, TResult>): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(event: GenerationQueueEvent<TInput, TResult>): void {
    for (const listener of this.listeners) listener(event);
  }

  private touch(job: GenerationJob<TInput, TResult>): void {
    this.emit({ type: "job", job: { ...job } });
  }

  private scheduleRetry(job: GenerationJob<TInput, TResult>): void {
    const delay = this.options.retryDelayMs * Math.max(1, job.attempts);
    const timer = setTimeout(() => {
      this.retryTimers.delete(job.id);
      if (this.closed || job.status === "cancelled") return;
      job.status = "queued";
      job.progress = 0;
      job.message = undefined;
      if (!this.queue.includes(job.id)) this.queue.push(job.id);
      this.touch(job);
      this.pump();
    }, delay);
    this.retryTimers.set(job.id, timer);
  }

  private finishIdleIfNeeded(): void {
    if (this.active.size > 0 || this.queue.length > 0 || this.retryTimers.size > 0) return;
    for (const waiter of this.idleWaiters.splice(0)) waiter();
    this.emit({ type: "drained" });
  }

  private sortQueue(): void {
    this.queue.sort((a, b) => {
      const left = this.jobs.get(a);
      const right = this.jobs.get(b);
      if (!left || !right) return 0;
      return right.priority - left.priority || left.createdAt.localeCompare(right.createdAt);
    });
  }

  private isCancelled(job: GenerationJob<TInput, TResult>): boolean {
    return job.status === "cancelled";
  }

  private async run(job: GenerationJob<TInput, TResult>, input: TInput): Promise<void> {
    const controller = new AbortController();
    this.controllers.set(job.id, controller);
    job.status = "running";
    job.attempts += 1;
    job.startedAt = job.startedAt ?? new Date().toISOString();
    job.finishedAt = undefined;
    job.error = undefined;
    job.progress = 0;
    this.touch(job);

    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort(new DOMException("Generation timed out", "AbortError"));
    }, this.options.timeoutMs);

    try {
      const result = await this.handler(input, {
        attempt: job.attempts,
        signal: controller.signal,
        report: (progress, message) => {
          if (job.status !== "running") return;
          job.progress = Math.max(0, Math.min(1, progress));
          job.message = message;
          this.touch(job);
        },
      });
      if (this.isCancelled(job)) return;
      if (timedOut) throw new Error(`Generation timed out after ${this.options.timeoutMs} ms.`);
      job.status = "completed";
      job.progress = 1;
      job.result = result;
      job.finishedAt = new Date().toISOString();
      job.message = undefined;
      this.touch(job);
    } catch (error) {
      if (this.isCancelled(job)) return;
      const message = timedOut
        ? `Generation timed out after ${this.options.timeoutMs} ms.`
        : error instanceof Error
          ? error.message
          : String(error);
      job.error = message;
      if (job.attempts < job.maxAttempts) {
        job.status = "retrying";
        job.message = `Retrying (${job.attempts}/${job.maxAttempts}): ${message}`;
        this.touch(job);
        this.scheduleRetry(job);
      } else {
        job.status = "failed";
        job.finishedAt = new Date().toISOString();
        this.touch(job);
      }
    } finally {
      clearTimeout(timer);
      this.controllers.delete(job.id);
      this.active.delete(job.id);
      this.pump();
      this.finishIdleIfNeeded();
    }
  }

  private pump(): void {
    if (this.paused || this.closed) return;
    while (this.active.size < this.options.concurrency) {
      this.sortQueue();
      const id = this.queue.shift();
      if (!id) break;
      const job = this.jobs.get(id);
      if (!job || job.status !== "queued") continue;
      this.active.add(id);
      void this.run(job, job.input as TInput);
    }
    if (this.active.size === 0 && this.queue.length === 0 && this.retryTimers.size === 0) {
      this.finishIdleIfNeeded();
    }
  }

  enqueue(input: TInput, options: EnqueueOptions = {}): string {
    if (this.closed) throw new Error("The generation queue is closed.");
    if (options.dedupe !== false && options.key) {
      const existing = [...this.jobs.values()].find(
        (job) =>
          job.key === options.key &&
          (job.status === "queued" || job.status === "running" || job.status === "retrying"),
      );
      if (existing) return existing.id;
    }
    const job: GenerationJob<TInput, TResult> = {
      id: createId("job"),
      key: options.key,
      status: "queued",
      priority: options.priority ?? 50,
      progress: 0,
      attempts: 0,
      maxAttempts: Math.max(1, Math.min(10, options.maxAttempts ?? this.options.maxAttempts)),
      createdAt: new Date().toISOString(),
      input,
    };
    this.jobs.set(job.id, job);
    this.queue.push(job.id);
    this.touch(job);
    this.pump();
    return job.id;
  }

  get(id: string): GenerationJob<TInput, TResult> | undefined {
    return this.jobs.get(id);
  }

  list(): GenerationJob<TInput, TResult>[] {
    return [...this.jobs.values()];
  }

  stats(): QueueStats {
    const statuses = this.list();
    return {
      queued: statuses.filter((job) => job.status === "queued").length,
      running: statuses.filter((job) => job.status === "running").length,
      retrying: statuses.filter((job) => job.status === "retrying").length,
      completed: statuses.filter((job) => job.status === "completed").length,
      failed: statuses.filter((job) => job.status === "failed").length,
      cancelled: statuses.filter((job) => job.status === "cancelled").length,
      active: this.active.size,
    };
  }

  cancel(id: string): boolean {
    const job = this.jobs.get(id);
    if (!job) return false;
    if (job.status === "completed" || job.status === "failed" || job.status === "cancelled") return false;
    job.status = "cancelled";
    job.finishedAt = new Date().toISOString();
    const timer = this.retryTimers.get(id);
    if (timer) {
      clearTimeout(timer);
      this.retryTimers.delete(id);
    }
    const index = this.queue.indexOf(id);
    if (index >= 0) this.queue.splice(index, 1);
    this.controllers.get(id)?.abort();
    this.touch(job);
    this.finishIdleIfNeeded();
    return true;
  }

  cancelAll(): void {
    for (const job of this.list()) this.cancel(job.id);
  }

  pause(): void {
    this.paused = true;
  }

  resume(): void {
    this.paused = false;
    this.pump();
  }

  whenIdle(): Promise<void> {
    if (this.active.size === 0 && this.queue.length === 0 && this.retryTimers.size === 0) {
      return Promise.resolve();
    }
    return new Promise((resolve) => this.idleWaiters.push(resolve));
  }

  close(): void {
    this.closed = true;
    this.cancelAll();
    for (const timer of this.retryTimers.values()) clearTimeout(timer);
    this.retryTimers.clear();
    this.finishIdleIfNeeded();
  }
}