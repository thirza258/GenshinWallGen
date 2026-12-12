---
name: render-project
description: Render an editable project to PNG, JPEG or WebP.
---

# Render Project

```bash
npm run cli -- render design.gwg --out design.png
npm run cli -- render design.gwg --out design.webp --format webp --quality 0.9
npm run cli -- inspect design.gwg
```

Rendering is local and deterministic; it never requires the web backend.
