# OpenRouter AI design pipeline

GenshinWallGen uses OpenRouter as its default cloud AI provider. The model does **not** generate images and cannot write files or run commands. It produces a small, structured **design plan** that is validated against the shared schema, then executed by the deterministic layout engine and Canvas2D renderer.

```text
Prompt
  │
  ▼
OpenRouter (structured JSON plan)
  │
  ▼
Zod schema validation
  │
  ▼
@gwg/core layout engine
  │
  ▼
WallpaperProject (.gwg)
  │
  ├── generation queue
  ├── renderer
  └── history / desktop / CLI
```

This separation keeps output reproducible, editable and local. The AI decides **intent** (character side, text side, template, copy, widgets); the layout engine decides **geometry**.

## Desktop configuration

Open **Settings → AI providers**:

- Provider: **OpenRouter**
- Base URL: `https://openrouter.ai/api/v1`
- Model: `openrouter/free` (default) — OpenRouter's free router shuffles requests across the free models that are currently available. Any specific OpenRouter model ID can be entered instead.
- API key: stored with Electron `safeStorage` when the OS supports it

`openrouter/free` is the default for new installs and the CLI. It avoids pinning the app to one free model that may be rate-limited or retired. Some free models reject JSON mode, so the client automatically retries a `response_format` rejection once without that field; the system prompt still requires JSON and every plan is schema-validated.

Cloud features must be enabled once under **Settings → Privacy**. The local design planner remains available and works offline.

The desktop app sends:

- `Authorization: Bearer <OPENROUTER_API_KEY>`
- `HTTP-Referer: https://github.com/thirza258/GenshinWallGen`
- `X-Title: GenshinWallGen Desktop`
- A JSON-mode request containing the character/template catalogs and the design-plan schema

The API key never enters `.gwg`, `.gwgt`, `.gwgpack`, templates, previews or logs.

## CLI configuration

```bash
export OPENROUTER_API_KEY="sk-or-..."
export OPENROUTER_MODEL="openrouter/free"             # optional, this is the default
export OPENROUTER_BASE_URL="https://openrouter.ai/api/v1"  # optional

# Ask OpenRouter for a structured plan, build the project, and render it
npm run cli -- ai "dark Furina wallpaper for 3440x1440, character on the right, leave the left empty for text" \
  --out furina.gwg --render furina.png

# Force the offline local planner
npm run cli -- ai "minimal Nahida wallpaper" --local --out nahida.gwg

# Point at an OpenRouter-compatible endpoint (tests, proxies, self-hosted)
npm run cli -- ai "..." --base-url http://127.0.0.1:8080/v1 --model my-model
```

Without `OPENROUTER_API_KEY`, `gwg ai` automatically falls back to the local planner and prints a notice. The key is read from the environment and is never persisted in a project.

## Design plan contract

The validated plan is intentionally compact:

```json
{
  "action": "create_wallpaper",
  "name": "Furina 4K",
  "templateId": "aurora-furina",
  "characterId": "furina",
  "canvas": { "width": 3840, "height": 2160 },
  "title": "FURINA",
  "subtitle": "Hydro · Sword",
  "label": "Fontaine · Hydro · Sword",
  "quote": "The world is a stage.",
  "widgets": ["clock", "date"],
  "layout": {
    "characterSide": "right",
    "characterVertical": "bottom",
    "characterScale": 0.92,
    "textSide": "left",
    "textVertical": "middle",
    "textWidth": 0.42,
    "safeArea": 0.05
  },
  "explanation": "Furina on the right, typography on the left."
}
```

Validation rejects unknown layout values, oversized copy, non-http endpoints and arbitrary layer coordinates. `buildProjectFromDesignPlan()` then resolves a known character and template, applies the copy, adds requested widgets, runs `applySmartLayout()`, and validates the resulting `WallpaperProject`.

## Smart layout and batch generation

- `applySmartLayout()` places a primary character on the left, centre or right, keeps it inside a safe area, and stacks text on the opposite side. Characters are detected by built-in asset id or character metadata.
- `buildProjectFromDesignPlan()` accepts either an OpenRouter response or the local planner's plan; both use the same execution path.
- `expandBatch()` / `buildBatchProjects()` expand a template × characters × resolutions matrix without duplicating combinations.
- `GenerationQueue` runs jobs with priorities, concurrency limits, progress, retries, timeouts, cancellation, deduplication and stable job states.

Batch generation from the CLI:

```bash
npm run cli -- batch generate \
  --template aurora-furina \
  --characters furina,nahida,raiden \
  --resolutions 1920x1080,2560x1440,3840x2160 \
  --out-dir renders --format webp --concurrency 2
```

Outputs are named deterministically, for example `furina-3840x2160.webp`, and every variant gets character-specific title/subtitle/label/quote metadata.

## Cost and safety controls

- The model only returns JSON; it has no file, shell, network or filesystem tool access.
- API keys live in the OS credential store (desktop) or environment (CLI).
- Requests use a bounded timeout and retry only on timeouts, 429s and 5xx responses.
- `maxTokens`, temperature, model, endpoint and timeout are configurable in code/settings.
- Cloud features are opt-in; the local planner works with no network.
- Batch generation has a 200-variant cap in the CLI and bounded concurrency.

## Tests

`npm test` covers:

- design plan validation and prompt heuristics
- smart layout anchors, safe areas and text stacking
- OpenRouter request headers, JSON-mode body, retries, invalid JSON and schema rejection (local mock server)
- queue priority, concurrency, progress, retries, cancellation, deduplication and timeouts
- batch expansion, naming and project generation
- CLI OpenRouter end to end against a mock endpoint, local fallback, and queued batch rendering