import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { describe, expect, it } from "vitest";
import {
  OpenRouterError,
  OpenRouterProvider,
  buildDesignPlanMessages,
} from "../src/index.js";

const VALID_PLAN = {
  action: "create_wallpaper",
  name: "OpenRouter Furina",
  templateId: "aurora-furina",
  characterId: "furina",
  canvas: { width: 2560, height: 1440 },
  palette: { accent: "#7fd4ff" },
  title: "FOCALORS",
  subtitle: "Hydro · Sword",
  quote: "The world is a stage.",
  widgets: ["clock"],
  layout: {
    characterSide: "right",
    textSide: "left",
    safeArea: 0.05,
  },
  explanation: "A tested plan.",
};

async function withServer(
  handler: (req: IncomingMessage, res: ServerResponse) => void,
  run: (baseUrl: string) => Promise<void>,
): Promise<void> {
  const server = createServer(handler);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  try {
    await run(`http://127.0.0.1:${port}/v1`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

async function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  return JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>;
}

function respond(res: ServerResponse, status: number, payload: unknown): void {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(payload));
}

function chatResponse(content: string, model = "test/model") {
  return {
    model,
    choices: [{ message: { content }, finish_reason: "stop" }],
    usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
  };
}

describe("OpenRouter provider", () => {
  it("sends authenticated, attributable requests and returns a validated plan", async () => {
    let requestHeaders: IncomingMessage["headers"] = {};
    let requestBody: Record<string, unknown> = {};
    await withServer(
      async (req, res) => {
        requestHeaders = req.headers;
        requestBody = await readBody(req);
        respond(res, 200, chatResponse(JSON.stringify(VALID_PLAN)));
      },
      async (baseUrl) => {
        const provider = new OpenRouterProvider({
          apiKey: "test-key",
          baseUrl,
          model: "test/model",
          referer: "https://example.test/app",
          title: "Test Suite",
        });
        const result = await provider.generatePlan({
          prompt: "Create a Furina wallpaper for 2560x1440",
          width: 2560,
          height: 1440,
          characterId: "furina",
        });
        expect(result.plan).toMatchObject({ name: "OpenRouter Furina", characterId: "furina" });
        expect(result.explanation).toBe("A tested plan.");
        expect(result.model).toBe("test/model");
        expect(result.usage).toMatchObject({ totalTokens: 150 });
        expect(result.raw).toContain("OpenRouter Furina");
      },
    );
    expect(requestHeaders.authorization).toBe("Bearer test-key");
    expect(requestHeaders["http-referer"]).toBe("https://example.test/app");
    expect(requestHeaders["x-title"]).toBe("Test Suite");
    expect(requestBody.model).toBe("test/model");
    expect(requestBody.response_format).toEqual({ type: "json_object" });
    expect(Array.isArray(requestBody.messages)).toBe(true);
    const messages = requestBody.messages as Array<{ role: string; content: string }>;
    expect(messages[0]!.content).toContain("aurora-furina");
    expect(messages[0]!.content).toContain("furina");
    expect(messages[1]!.content).toContain("Create a Furina wallpaper");
  });

  it("defaults to the OpenRouter free router", async () => {
    let requestBody: Record<string, unknown> = {};
    await withServer(
      async (req, res) => {
        requestBody = await readBody(req);
        respond(res, 200, chatResponse(JSON.stringify(VALID_PLAN)));
      },
      async (baseUrl) => {
        const provider = new OpenRouterProvider({ apiKey: "test-key", baseUrl });
        await provider.chat([{ role: "user", content: "hello" }]);
      },
    );
    expect(requestBody.model).toBe("openrouter/free");
  });

  it("retries without response_format when a free model rejects JSON mode", async () => {
    let calls = 0;
    const bodies: Array<Record<string, unknown>> = [];
    await withServer(
      async (req, res) => {
        calls += 1;
        const body = await readBody(req);
        bodies.push(body);
        if (calls === 1) {
          respond(res, 400, { error: { message: "response_format is not supported by this free model" } });
        } else {
          respond(res, 200, chatResponse(JSON.stringify(VALID_PLAN)));
        }
      },
      async (baseUrl) => {
        const provider = new OpenRouterProvider({ apiKey: "test-key", baseUrl, maxRetries: 0 });
        const result = await provider.chat([{ role: "user", content: "hello" }]);
        expect(result.text).toContain("OpenRouter Furina");
      },
    );
    expect(calls).toBe(2);
    expect(bodies[0]!.response_format).toEqual({ type: "json_object" });
    expect(bodies[1]!.response_format).toBeUndefined();
  });

  it("retries retryable provider errors", async () => {
    let calls = 0;
    await withServer(
      async (_req, res) => {
        calls += 1;
        if (calls === 1) respond(res, 429, { error: { message: "rate limited" } });
        else respond(res, 200, chatResponse(JSON.stringify(VALID_PLAN)));
      },
      async (baseUrl) => {
        const provider = new OpenRouterProvider({
          apiKey: "test-key",
          baseUrl,
          maxRetries: 2,
        });
        const result = await provider.chat([{ role: "user", content: "hello" }]);
        expect(result.text).toContain("OpenRouter Furina");
      },
    );
    expect(calls).toBe(2);
  });

  it("rejects non-JSON responses", async () => {
    await withServer(
      async (_req, res) => respond(res, 200, chatResponse("not json")),
      async (baseUrl) => {
        const provider = new OpenRouterProvider({ apiKey: "test-key", baseUrl, maxRetries: 0 });
        await expect(provider.generatePlan({ prompt: "x", width: 1920, height: 1080 })).rejects.toThrow(
          /not valid JSON/i,
        );
      },
    );
  });

  it("rejects responses that fail plan schema validation", async () => {
    const invalid = { ...VALID_PLAN, layout: { characterSide: "diagonal" } };
    await withServer(
      async (_req, res) => respond(res, 200, chatResponse(JSON.stringify(invalid))),
      async (baseUrl) => {
        const provider = new OpenRouterProvider({ apiKey: "test-key", baseUrl, maxRetries: 0 });
        await expect(provider.generatePlan({ prompt: "x", width: 1920, height: 1080 })).rejects.toThrow(
          /schema validation/i,
        );
      },
    );
  });

  it("fails clearly without an API key", () => {
    expect(() => new OpenRouterProvider({ apiKey: "   " })).toThrow(OpenRouterError);
    expect(() => new OpenRouterProvider({ apiKey: "" })).toThrow(/API key/i);
  });

  it("builds a structured system prompt and request context", () => {
    const messages = buildDesignPlanMessages({
      prompt: "Put Nahida on the right",
      width: 3840,
      height: 2160,
      characterId: "nahida",
      templateId: "akasha-wisdom",
    });
    expect(messages).toHaveLength(2);
    expect(messages[0]!.content).toContain("NOT generate images");
    expect(messages[0]!.content).toContain("akasha-wisdom");
    expect(messages[0]!.content).toContain("nahida | Nahida");
    expect(messages[1]!.content).toContain("3840×2160");
    expect(messages[1]!.content).toContain("characterId \"nahida\"");
  });
});