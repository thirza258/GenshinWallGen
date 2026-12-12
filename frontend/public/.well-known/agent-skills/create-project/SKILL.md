---
name: create-project
description: Create an editable wallpaper project from a built-in template or blank canvas.
---

# Create Project

```bash
npm run cli -- new design.gwg --template aurora-furina   --character furina --width 1920 --height 1080
npm run cli -- new blank.gwg --width 3840 --height 2160 --background "#0b0e14"
```

The result is a portable `.gwg` archive that opens in GenshinWallGen Desktop.
Use `npm run cli -- inspect design.gwg` to verify it.
