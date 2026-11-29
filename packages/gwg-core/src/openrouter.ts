import { BUILTIN_TEMPLATES } from "./templates.js";
import { CHARACTERS } from "./characters.js";
import { DesignPlanSchema, type DesignPlan } from "./design.js";

export const OPENROUTER_DEFAULT_BASE_URL = "https://openrouter.ai/api/v1";
/**
 * OpenRouter's free router. It selects across the free models that are
 * currently available, spreading requests instead of pinning the app to a
 * single model that may be rate-limited or retired.
 */
export const OPENROUTER_FREE_MODEL = "openrouter/free";
export const OPENROUTER_DEFAULT_MODEL = OPENROUTER_FREE_MODEL;

export interface OpenRouterUsage {
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
}

export interface OpenRouterMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface OpenRouterOptions {
  apiKey: string;
  model?: string;
  baseUrl?: string;
  referer?: string;
  title?: string;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
  maxRetries?: number;
  /** Injectable for tests and non-global fetch environments. */
  fetchImpl?: typeof fetch;
}

export interface OpenRouterChatResult {
  text: string;
  model: string;
  usage?: OpenRouterUsage;
  finishReason?: string;
}

export interface DesignPlanRequest {
  prompt: string;
  width: number;
  height: number;
  characterId?: string;
  templateId?: string;
}

export interface OpenRouterPlanResult {
  plan: DesignPlan;
  explanation: string;
  model: string;
  usage?: OpenRouterUsage;
  raw: string;
}

export class OpenRouterError extends Error {
  constructor(
    message: string,
    readonly options: { status?: number; retryable?: boolean; details?: string } = {},
  ) {
    super(message);
    this.name = "OpenRouterError";
  }

  get status(): number | undefined {
    return this.options.status;
  }

  get retryable(): boolean {
    return this.options.retryable ?? false;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function baseUrl(value: string | undefined): string {
  const url = (value ?? OPENROUTER_DEFAULT_BASE_URL).trim().replace(/\/+$/, "");
  if (!/^https?:\/\//i.test(url)) throw new OpenRouterError("The OpenRouter base URL must be an http(s) URL.");
  return url;
}

function stripJson(text: string): string {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  const source = fenced?.[1] ?? text;
  const start = source.indexOf("{");
  const end = source.lastIndexOf("}");
  if (start >= 0 && end > start) return source.slice(start, end + 1);
  return source.trim();
}

function usageFrom(raw: unknown): OpenRouterUsage | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const value = raw as Record<string, unknown>;
  const numeric = (key: string): number | undefined =>
    typeof value[key] === "number" ? (value[key] as number) : undefined;
  const usage: OpenRouterUsage = {
    promptTokens: numeric("prompt_tokens"),
    completionTokens: numeric("completion_tokens"),
    totalTokens: numeric("total_tokens"),
  };
  return Object.values(usage).some((entry) => entry !== undefined) ? usage : undefined;
}

function messageContent(value: unknown): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) {
    return value
      .map((part) => {
        if (typeof part === "string") return part;
        if (part && typeof part === "object" && typeof (part as { text?: unknown }).text === "string") {
          return (part as { text: string }).text;
        }
        return "";
      })
      .join("");
  }
  return "";
}

function catalogPrompt(): string {
  const characters = CHARACTERS.map(
    (character) =>
      `${character.id} | ${character.name} | ${character.element} | ${character.weapon} | ${character.rarity}★ | ${character.region}`,
  ).join("\n");
  const templates = BUILTIN_TEMPLATES.map(
    (template) => `${template.id} | ${template.name} | ${template.category} | ${template.canvas.width}×${template.canvas.height}`,
  ).join("\n");
  return `Available characters (use the first id field exactly):
${characters}

Available templates (use the first id field exactly):
${templates}`;
}

export function buildDesignPlanMessages(request: DesignPlanRequest): OpenRouterMessage[] {
  const system = `You are GenshinWallGen Copilot, a wallpaper design planner.
You do NOT generate images and you do NOT output layer coordinates. You return a compact design plan that a deterministic layout engine and Canvas2D renderer will execute.

Return ONLY one JSON object:
{
  "action": "create_wallpaper",
  "name": "short title",
  "templateId": "built-in template id",
  "characterId": "character id",
  "canvas": { "width": 3440, "height": 1440 },
  "background": "#0a1230",
  "palette": { "accent": "#4cc9f0", "deep": "#062a42", "light": "#c9f4ff" },
  "title": "short display title",
  "subtitle": "short subtitle",
  "label": "optional small label such as region · element · weapon",
  "quote": "optional short quote",
  "widgets": ["clock", "date", "resin", "progress", "character", "element", "weapon", "custom"],
  "layout": {
    "characterSide": "left" | "center" | "right",
    "characterVertical": "top" | "middle" | "bottom",
    "characterScale": 0.92,
    "textSide": "left" | "center" | "right",
    "textVertical": "top" | "middle" | "bottom",
    "textWidth": 0.42,
    "safeArea": 0.05
  },
  "explanation": "one short paragraph"
}

Rules:
- Use only character and template ids from the catalogs below.
- The character should not cover the text block. Prefer placing the character and text on opposite sides.
- safeArea, characterScale and textWidth are normalized fractions between 0 and 1.
- Keep names, titles and quotes short. Do not include file paths, URLs, HTML, JavaScript, shell commands or API keys.
- This is a design-only response. The renderer is deterministic and local.

${catalogPrompt()}`;

  const user = [
    `Design a wallpaper at ${request.width}×${request.height}.`,
    request.characterId ? `Use characterId "${request.characterId}".` : "",
    request.templateId ? `Use templateId "${request.templateId}" as the starting composition.` : "",
    "",
    request.prompt,
  ]
    .filter(Boolean)
    .join("\n");

  return [
    { role: "system", content: system },
    { role: "user", content: user },
  ];
}

export class OpenRouterProvider {
  private readonly options: Required<Pick<OpenRouterOptions, "apiKey" | "model" | "baseUrl" | "maxRetries" | "timeoutMs">> &
    Omit<OpenRouterOptions, "apiKey" | "model" | "baseUrl" | "maxRetries" | "timeoutMs">;

  constructor(options: OpenRouterOptions) {
    if (!options.apiKey.trim()) throw new OpenRouterError("An OpenRouter API key is required.");
    this.options = {
      ...options,
      apiKey: options.apiKey.trim(),
      model: options.model?.trim() || OPENROUTER_DEFAULT_MODEL,
      baseUrl: baseUrl(options.baseUrl),
      maxRetries: Math.max(0, Math.min(5, options.maxRetries ?? 2)),
      timeoutMs: Math.max(5_000, options.timeoutMs ?? 90_000),
    };
  }

  async chat(messages: OpenRouterMessage[]): Promise<OpenRouterChatResult> {
    const fetchImpl = this.options.fetchImpl ?? fetch;
    const endpoint = `${this.options.baseUrl}/chat/completions`;
    let lastError: OpenRouterError | null = null;
    let jsonMode = true;

    for (let attempt = 0; attempt <= this.options.maxRetries; attempt += 1) {
      try {
        const response = await fetchImpl(endpoint, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${this.options.apiKey}`,
            "Content-Type": "application/json",
            "HTTP-Referer": this.options.referer ?? "https://github.com/thirza258/GenshinWallGen",
            "X-Title": this.options.title ?? "GenshinWallGen",
          },
          body: JSON.stringify({
            model: this.options.model,
            messages,
            temperature: this.options.temperature ?? 0.4,
            max_tokens: this.options.maxTokens,
            ...(jsonMode ? { response_format: { type: "json_object" } } : {}),
          }),
          signal: AbortSignal.timeout(this.options.timeoutMs),
        });

        if (!response.ok) {
          const body = await response.text().catch(() => "");
          // Some free models reject JSON mode. The system prompt already
          // requires JSON, so retry once without response_format.
          if (jsonMode && (response.status === 400 || response.status === 422) && /response_format|json/i.test(body)) {
            jsonMode = false;
            attempt -= 1;
            continue;
          }
          const retryable = response.status === 408 || response.status === 429 || response.status >= 500;
          const error = new OpenRouterError(`OpenRouter returned HTTP ${response.status}.`, {
            status: response.status,
            retryable,
            details: body.slice(0, 500),
          });
          if (!retryable || attempt >= this.options.maxRetries) throw error;
          lastError = error;
          await sleep(250 * 2 ** attempt);
          continue;
        }

        const data = (await response.json()) as {
          model?: string;
          choices?: Array<{ message?: { content?: unknown }; finish_reason?: string }>;
          usage?: unknown;
          error?: { message?: string };
        };
        if (data.error?.message) {
          throw new OpenRouterError(`OpenRouter error: ${data.error.message}`, { retryable: false });
        }
        const text = messageContent(data.choices?.[0]?.message?.content).trim();
        if (!text) {
          const error = new OpenRouterError("OpenRouter returned an empty response.", { retryable: true });
          if (attempt >= this.options.maxRetries) throw error;
          lastError = error;
          await sleep(250 * 2 ** attempt);
          continue;
        }
        return {
          text,
          model: data.model ?? this.options.model,
          usage: usageFrom(data.usage),
          finishReason: data.choices?.[0]?.finish_reason,
        };
      } catch (error) {
        if (error instanceof OpenRouterError) {
          if (!error.retryable || attempt >= this.options.maxRetries) throw error;
          lastError = error;
        } else if (error instanceof Error && error.name === "AbortError") {
          throw new OpenRouterError(`OpenRouter request timed out after ${this.options.timeoutMs} ms.`, {
            retryable: false,
          });
        } else {
          lastError = new OpenRouterError(
            `OpenRouter request failed: ${error instanceof Error ? error.message : String(error)}`,
            { retryable: true },
          );
        }
        if (attempt >= this.options.maxRetries) throw lastError;
      }
      await sleep(250 * 2 ** attempt);
    }

    throw lastError ?? new OpenRouterError("OpenRouter request failed.");
  }

  async generatePlan(request: DesignPlanRequest): Promise<OpenRouterPlanResult> {
    const response = await this.chat(buildDesignPlanMessages(request));
    const json = stripJson(response.text);
    let parsed: unknown;
    try {
      parsed = JSON.parse(json);
    } catch {
      throw new OpenRouterError("OpenRouter returned text that was not valid JSON. Try again or use the local planner.", {
        retryable: false,
        details: response.text.slice(0, 400),
      });
    }
    let plan: DesignPlan;
    try {
      plan = DesignPlanSchema.parse(parsed);
    } catch (error) {
      throw new OpenRouterError(
        `OpenRouter returned a design plan that did not pass schema validation. ${error instanceof Error ? error.message : ""}`.trim(),
        { retryable: false, details: json.slice(0, 400) },
      );
    }
    return {
      plan,
      explanation: plan.explanation ?? "Designed by OpenRouter and validated against the GenshinWallGen design plan schema.",
      model: response.model,
      usage: response.usage,
      raw: response.text,
    };
  }
}