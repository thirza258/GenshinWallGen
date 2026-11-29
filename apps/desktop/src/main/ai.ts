import {
  BUILTIN_TEMPLATES,
  CHARACTERS,
  OpenRouterProvider,
  WallpaperProjectSchema,
  buildProjectFromDesignPlan,
  createId,
  getCharacter,
  instantiateTemplate,
  resizeProjectCanvas,
  type CharacterProfile,
  type WallpaperProject,
  type WallpaperTemplate,
} from "@gwg/core";
import type { AiGenerateRequest, AiGenerateResult, AiTestResult, Settings } from "../shared/types.js";
import type { LibraryStore } from "./library.js";
import type { SecretsStore } from "./secrets.js";

interface ProviderResponse {
  text: string;
  model?: string;
}

function stripJson(text: string): string {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  const source = fenced?.[1] ?? text;
  const start = source.indexOf("{");
  const end = source.lastIndexOf("}");
  if (start >= 0 && end > start) return source.slice(start, end + 1);
  return source.trim();
}

function safeBaseUrl(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, "");
  if (!/^https?:\/\//i.test(trimmed)) throw new Error("The AI endpoint must be an http(s) URL.");
  return trimmed;
}

function characterCatalog(): string {
  return CHARACTERS.map(
    (character) => `${character.assetId} | ${character.name} | ${character.element} | ${character.weapon} | ${character.rarity}★ | ${character.region}`,
  ).join("\n");
}

function templateCatalog(): string {
  return BUILTIN_TEMPLATES.map(
    (template) => `${template.id} | ${template.name} | ${template.category} | ${template.canvas.width}×${template.canvas.height}`,
  ).join("\n");
}

function buildSystemPrompt(): string {
  return `You are the design planner for GenshinWallGen Desktop, a local wallpaper editor.
You do NOT generate images. You return a structured wallpaper project that a deterministic Canvas2D renderer will draw.

Return ONLY valid JSON with this shape:
{
  "project": {
    "name": "short title",
    "canvas": { "width": 1920, "height": 1080, "background": "#0b0e14" },
    "layers": [ ... ],
    "metadata": { "description": "one sentence", "tags": ["..."] }
  },
  "explanation": "one short paragraph explaining the layout"
}

Rules:
- Coordinates and sizes are in canvas pixels. Layer x/y is the top-left corner before rotation. Rotation is degrees around the layer center.
- Layer types: "shape", "image", "text", "widget", "effect".
- Every layer needs: id (unique string), name, type, x, y, width, height, rotation, opacity, visible, locked, blendMode, effects.
- Use effects defaults: {"shadow":{"enabled":false,"color":"rgba(0,0,0,0.55)","blur":24,"offsetX":0,"offsetY":12},"glow":{"enabled":false,"color":"rgba(76,201,240,0.65)","blur":32},"blur":{"enabled":false,"radius":8}}
- shape fields: shape ("rect"|"ellipse"|"line"|"polygon"|"star"), fill (CSS color or {"type":"linear","angle":135,"stops":[{"offset":0,"color":"#..."},{"offset":1,"color":"#..."}]}), stroke, strokeWidth, radius, sides.
- image fields: assetId (ONLY an asset id from the character list below), fit ("cover"|"contain"|"stretch"), focalX, focalY, cornerRadius, borderColor, borderWidth, filters {brightness,contrast,saturation,grayscale,sepia,hueRotate}.
- text fields: content, fontFamily ("Inter"|"Cinzel"|"Noto Sans SC"), fontSize, fontWeight, italic, color, align ("left"|"center"|"right"), valign ("top"|"middle"|"bottom"), lineHeight, letterSpacing, uppercase.
- widget fields: kind ("clock"|"date"|"character"|"element"|"weapon"|"resin"|"progress"|"custom"), fontFamily, fontSize, fontWeight, color, accent, align, showPanel, panelColor, config {characterId?, label?, value?, max?, text?}.
- effect fields: effect ("vignette"|"noise"|"grain"|"glow"), color, intensity (0-1), seed.
- Put a full-canvas background shape first, then the character image, then decoration, then text, then widgets/effects. Effects should be near the end.
- Keep the character inside the canvas and leave deliberate negative space for text. Do not cover the character's face with text.
- Prefer the requested character and resolution. Use the requested template as inspiration if provided.
- Use only these character asset ids:
${characterCatalog()}

Built-in templates (for inspiration):
${templateCatalog()}

Never include filesystem paths, shell commands, HTML, JavaScript, or URLs in the output.`;
}

export class AiService {
  constructor(
    private readonly library: LibraryStore,
    private readonly secrets: SecretsStore,
  ) {}

  private async requestOpenAi(settings: Settings, apiKey: string, prompt: string): Promise<ProviderResponse> {
    const base = safeBaseUrl(settings.ai.baseUrl);
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
    if (settings.ai.provider === "openrouter") {
      headers["HTTP-Referer"] = "https://github.com/thirza258/GenshinWallGen";
      headers["X-Title"] = "GenshinWallGen Desktop";
    }
    const response = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model: settings.ai.model,
        temperature: 0.7,
        messages: [
          { role: "system", content: buildSystemPrompt() },
          { role: "user", content: prompt },
        ],
      }),
      signal: AbortSignal.timeout(90_000),
    });
    if (!response.ok) {
      const text = await response.text().catch(() => "");
      throw new Error(`AI provider returned HTTP ${response.status}. ${text.slice(0, 300)}`);
    }
    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string | Array<{ type: string; text?: string }> } }>;
    };
    const content = data.choices?.[0]?.message?.content;
    if (typeof content === "string") return { text: content, model: settings.ai.model };
    if (Array.isArray(content)) {
      return { text: content.map((part) => part.text ?? "").join(""), model: settings.ai.model };
    }
    throw new Error("The AI provider returned an empty response.");
  }

  private async requestGemini(settings: Settings, apiKey: string, prompt: string): Promise<ProviderResponse> {
    const base = safeBaseUrl(settings.ai.baseUrl);
    const response = await fetch(`${base}/models/${encodeURIComponent(settings.ai.model)}:generateContent?key=${encodeURIComponent(apiKey)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: buildSystemPrompt() }] },
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.7, responseMimeType: "application/json" },
      }),
      signal: AbortSignal.timeout(90_000),
    });
    if (!response.ok) {
      const text = await response.text().catch(() => "");
      throw new Error(`Gemini returned HTTP ${response.status}. ${text.slice(0, 300)}`);
    }
    const data = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("") ?? "";
    if (!text) throw new Error("Gemini returned an empty response.");
    return { text, model: settings.ai.model };
  }

  private async requestOllama(settings: Settings, prompt: string): Promise<ProviderResponse> {
    const base = safeBaseUrl(settings.ai.baseUrl);
    const response = await fetch(`${base}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: settings.ai.model,
        stream: false,
        format: "json",
        messages: [
          { role: "system", content: buildSystemPrompt() },
          { role: "user", content: prompt },
        ],
      }),
      signal: AbortSignal.timeout(120_000),
    });
    if (!response.ok) {
      const text = await response.text().catch(() => "");
      throw new Error(`Ollama returned HTTP ${response.status}. ${text.slice(0, 300)}`);
    }
    const data = (await response.json()) as { message?: { content?: string } };
    if (!data.message?.content) throw new Error("Ollama returned an empty response.");
    return { text: data.message.content, model: settings.ai.model };
  }

  private async callProvider(settings: Settings, apiKey: string, prompt: string): Promise<ProviderResponse> {
    if (settings.ai.provider === "gemini") return this.requestGemini(settings, apiKey, prompt);
    if (settings.ai.provider === "ollama") return this.requestOllama(settings, prompt);
    return this.requestOpenAi(settings, apiKey, prompt);
  }

  async test(): Promise<AiTestResult> {
    const settings = this.library.getSettings();
    if (!settings.privacy.cloudFeatures) {
      return {
        ok: false,
        message: "Cloud features are disabled. Enable them in Settings → Privacy before testing a provider.",
      };
    }
    const apiKey = await this.secrets.get(settings.ai.provider);
    if (!apiKey && settings.ai.provider !== "ollama") {
      return { ok: false, message: "No API key is configured for this provider." };
    }
    try {
      const base = safeBaseUrl(settings.ai.baseUrl);
      if (settings.ai.provider === "ollama") {
        const response = await fetch(`${base}/api/tags`, { signal: AbortSignal.timeout(15_000) });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = (await response.json()) as { models?: Array<{ name: string }> };
        return { ok: true, message: `Connected to Ollama${data.models?.length ? ` · ${data.models.length} models` : ""}.`, models: data.models?.map((model) => model.name) };
      }
      if (settings.ai.provider === "gemini") {
        const response = await fetch(`${base}/models?key=${encodeURIComponent(apiKey)}`, { signal: AbortSignal.timeout(15_000) });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = (await response.json()) as { models?: Array<{ name: string }> };
        return { ok: true, message: "Connected to Gemini.", models: data.models?.map((model) => model.name.replace(/^models\//, "")) };
      }
      const response = await fetch(`${base}/models`, {
        headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : {},
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) {
        if (response.status === 404) return { ok: true, message: "Endpoint is reachable. Model listing is not available." };
        throw new Error(`HTTP ${response.status}`);
      }
      const data = (await response.json()) as { data?: Array<{ id: string }> };
      return {
        ok: true,
        message: "Connected.",
        models: data.data?.map((model) => model.id).slice(0, 100),
      };
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : String(error) };
    }
  }

  private normalizeAiProject(raw: unknown, request: AiGenerateRequest): WallpaperProject {
    const container = raw as { project?: unknown; explanation?: string };
    const candidate = (container.project ?? raw) as Record<string, unknown>;
    if (!candidate || typeof candidate !== "object") throw new Error("The AI response did not contain a project object.");
    const layers = Array.isArray(candidate.layers) ? candidate.layers.slice(0, 80) : [];
    if (layers.length === 0) throw new Error("The AI response contained no layers.");
    const canvas = (candidate.canvas ?? {}) as { width?: number; height?: number; background?: string };
    const now = new Date().toISOString();
    const parsed = WallpaperProjectSchema.parse({
      ...candidate,
      schemaVersion: 1,
      id: createId("project"),
      name: typeof candidate.name === "string" && candidate.name.trim() ? candidate.name.trim().slice(0, 120) : "AI Wallpaper",
      createdAt: now,
      updatedAt: now,
      canvas: {
        width: Math.min(16384, Math.max(64, Number(canvas.width) || request.width)),
        height: Math.min(16384, Math.max(64, Number(canvas.height) || request.height)),
        background: canvas.background ?? "#0b0e14",
        colorProfile: "srgb",
      },
      layers,
      metadata: {
        name: typeof candidate.name === "string" ? candidate.name : "AI Wallpaper",
        description: container.explanation ?? "Designed with the GenshinWallGen AI assistant.",
        tags: ["ai"],
      },
      app: { version: "0.1.0", rendererVersion: "gwg-canvas-1" },
      animation: null,
    });

    const knownAssets = new Map<string, { id: string; name: string; category: string; hash: string; filename?: string }>();
    for (const character of CHARACTERS) {
      knownAssets.set(character.assetId, {
        id: character.assetId,
        name: character.name,
        category: "character",
        hash: this.library.getAsset(character.assetId)?.hash ?? "",
        filename: `${character.id}.svg`,
      });
    }
    for (const asset of this.library.state.assets) {
      knownAssets.set(asset.id, {
        id: asset.id,
        name: asset.name,
        category: asset.category,
        hash: asset.hash,
        filename: asset.path.split("/").pop(),
      });
    }
    for (const layer of parsed.layers) {
      if (layer.type === "image" && !knownAssets.has(layer.assetId)) {
        throw new Error(
          `The AI chose an unknown image asset (${layer.assetId}). Only assets from the local library are allowed.`,
        );
      }
    }
    const referenced = new Set(parsed.layers.filter((layer) => layer.type === "image").map((layer) => layer.assetId));
    parsed.assets = [...referenced].map((id) => knownAssets.get(id)!).filter(Boolean);
    return parsed;
  }

  async generate(request: AiGenerateRequest): Promise<AiGenerateResult> {
    const settings = this.library.getSettings();
    if (!settings.privacy.cloudFeatures) {
      throw new Error("Cloud features are disabled. Enable them in Settings → Privacy, or use the local design engine.");
    }
    if (!settings.ai.model.trim()) throw new Error("Choose an AI model in Settings first.");
    const apiKey = await this.secrets.get(settings.ai.provider);
    if (!apiKey && settings.ai.provider !== "ollama") {
      throw new Error("Add an API key in Settings, or use the local design assistant instead.");
    }
    if (settings.ai.provider === "openrouter") {
      const provider = new OpenRouterProvider({
        apiKey,
        model: settings.ai.model,
        baseUrl: settings.ai.baseUrl,
        referer: "https://github.com/thirza258/GenshinWallGen",
        title: "GenshinWallGen Desktop",
      });
      const result = await provider.generatePlan({
        prompt: request.prompt,
        width: request.width,
        height: request.height,
        characterId: request.characterId,
        templateId: request.templateId,
      });
      const project = buildProjectFromDesignPlan(
        { ...result.plan, canvas: { width: request.width, height: request.height } },
        {
          width: request.width,
          height: request.height,
          characterId: request.characterId,
          templateId: request.templateId,
        },
      );
      const usage = result.usage?.totalTokens ? ` · ${result.usage.totalTokens} tokens` : "";
      return {
        project,
        explanation: `${result.explanation} The design plan was validated and laid out by the local layout engine.`,
        provider: `openrouter · ${result.model}${usage}`,
      };
    }
    const prompt = [
      `Design a wallpaper at ${request.width}×${request.height}.`,
      request.characterId ? `Featured character id: ${request.characterId}.` : "",
      request.templateId ? `Use template ${request.templateId} as structural inspiration.` : "",
      "",
      request.prompt,
    ].join("\n");
    const response = await this.callProvider(settings, apiKey, prompt);
    let parsed: unknown;
    try {
      parsed = JSON.parse(stripJson(response.text));
    } catch {
      throw new Error("The AI returned text that was not valid JSON. Try again or use the local design assistant.");
    }
    const explanation =
      (parsed as { explanation?: string }).explanation ??
      "Designed by the configured AI provider and validated against the local project schema.";
    const project = this.normalizeAiProject(parsed, request);
    return { project, explanation, provider: `${settings.ai.provider}${response.model ? ` · ${response.model}` : ""}` };
  }

  localDesign(request: AiGenerateRequest): AiGenerateResult {
    const prompt = request.prompt.toLowerCase();
    const resolution = /(\d{3,5})\s*[x×]\s*(\d{3,5})/.exec(request.prompt);
    const width = resolution ? Number(resolution[1]) : request.width;
    const height = resolution ? Number(resolution[2]) : request.height;

    let character: CharacterProfile | undefined =
      (request.characterId ? getCharacter(request.characterId) : undefined) ??
      CHARACTERS.find((entry) => prompt.includes(entry.name.toLowerCase()) || prompt.includes(entry.id.replace(/-/g, " ")));

    const keywords: Array<[RegExp, WallpaperTemplate["category"]]> = [
      [/minimal|clean|simple/, "Minimal"],
      [/dark|noir|black|amoled/, "AMOLED"],
      [/light|bright|airy/, "Light"],
      [/cinematic|movie|dramatic/, "Cinematic"],
      [/anime|sakura|pink/, "Anime"],
      [/ui|desktop|widget|clock/, "UI"],
      [/ultrawide|21:9|panorama/, "Ultrawide"],
      [/mobile|phone|portrait|vertical/, "Mobile"],
      [/dual|two monitors/, "Dual Monitor"],
    ];
    let template: WallpaperTemplate | undefined = request.templateId
      ? BUILTIN_TEMPLATES.find((entry) => entry.id === request.templateId)
      : undefined;
    if (!template) {
      for (const [pattern, category] of keywords) {
        if (pattern.test(prompt)) {
          template = BUILTIN_TEMPLATES.find((entry) => entry.category === category);
          if (template) break;
        }
      }
    }
    if (!template && character) {
      const byCharacter: Record<string, string> = {
        furina: "aurora-furina",
        raiden: "eternal-euthymia",
        nahida: "akasha-wisdom",
        arlecchino: "noir-balemoon",
        neuvillette: "neuvillette-minimal",
        zhongli: "amoled-noir",
        yae: "sakura-reverie",
        "yae-miko": "sakura-reverie",
        lyney: "cinematic-lyney",
      };
      const templateId = byCharacter[character.id];
      template = BUILTIN_TEMPLATES.find((entry) => entry.id === templateId);
    }
    if (!template) template = BUILTIN_TEMPLATES[0];
    character = character ?? getCharacter("furina");

    let project = instantiateTemplate(template, { width, height, name: `${character?.name ?? "Genshin"} Wallpaper` });
    if (project.canvas.width !== width || project.canvas.height !== height) {
      project = resizeProjectCanvas(project, width, height, { mode: "cover" });
    }

    const quoted = /["“']([^"”']{2,80})["”']/.exec(request.prompt)?.[1];
    const title = quoted?.toUpperCase() ?? character?.name.toUpperCase() ?? "TRAVELER";
    const displayLayer = [...project.layers]
      .filter((layer) => layer.type === "text")
      .sort((a, b) => (b.type === "text" ? b.fontSize : 0) - (a.type === "text" ? a.fontSize : 0))[0];
    if (displayLayer && displayLayer.type === "text") {
      displayLayer.content = title.slice(0, 40);
    }
    const quoteLayer = project.layers.find((layer) => layer.type === "text" && layer.italic);
    if (quoteLayer && quoteLayer.type === "text" && request.prompt.trim().length > 8) {
      quoteLayer.content = request.prompt.trim().slice(0, 180);
    }
    if (character) {
      for (const layer of project.layers) {
        if (layer.type === "image" && layer.assetId === character.assetId) {
          if (/left/.test(prompt)) layer.x = Math.round(width * 0.02);
          else if (/right/.test(prompt)) layer.x = Math.round(width * 0.52);
        }
      }
    }
    const name = request.prompt.trim().split(/[.\n]/)[0]?.slice(0, 60) || `${character?.name ?? "Genshin"} Wallpaper`;
    project = {
      ...project,
      name,
      metadata: {
        ...project.metadata,
        name,
        description: `Local design from prompt: ${request.prompt.slice(0, 200)}`,
        tags: ["local-design"],
        characterId: character?.id,
      },
    };
    return {
      project,
      explanation: `Used the built-in “${template.name}” composition${character ? ` with ${character.name}` : ""}, resized to ${width}×${height}. Everything was generated locally and can be edited layer by layer.`,
      provider: "local design engine",
    };
  }
}
