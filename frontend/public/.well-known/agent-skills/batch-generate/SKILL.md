---
name: batch-generate
description: Queue multiple wallpapers through GenshinWallGen.
---

# Batch Generate

- MCP: call `genshinwallgen_batch_generate` with `items` (max 50), each with
  `tasks` and an optional `label`/`priority`.
- CLI: `npm run cli -- batch generate --template aurora-furina --characters furina,nahida --resolutions 1920x1080,3840x2160 --out-dir renders --format webp`.

Poll each job with `genshinwallgen_get_generation`. Batch output names are
deterministic (`character-WIDTHxHEIGHT.ext`).
