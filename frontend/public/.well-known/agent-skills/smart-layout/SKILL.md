---
name: smart-layout
description: Use the OpenRouter/local design planner with deterministic layout.
---

# Smart Layout

OpenRouter returns a validated design plan; GenshinWallGen's layout engine chooses
positions. It does not generate images or raw coordinates.

```bash
OPENROUTER_API_KEY=... npm run cli -- ai   "dark Furina wallpaper, character on the right, leave the left empty for text"   --out design.gwg --render design.png --width 3440 --height 1440
```

Use `--local` for the offline planner. Layout options include character side,
text side, safe area, character scale and text width.
