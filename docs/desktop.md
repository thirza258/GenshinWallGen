# GenshinWallGen Desktop

GenshinWallGen Desktop is the second supported platform for this project. It runs alongside the existing web app — the web frontend, backend and Docker stack are unchanged. The desktop app is a local-first wallpaper studio built on the shared `@gwg/core` project schema and Canvas2D renderer.

There is also a CLI (`gwg`) that uses the same project files and renderer, so work can move between the editor, the terminal and scripts without a server.

## Why a desktop platform

- Rendering happens locally in a background worker; no backend or internet connection is required.
- Wallpapers can be applied directly to Windows, macOS and Linux desktops after generation.
- Projects are editable files (`.gwg`), not one-off PNG downloads.
- Character artwork, templates, fonts and generated wallpapers stay in the local app-data folder.
- The built-in character images are original abstract placeholders, not official Genshin Impact artwork.

## Requirements

- Node.js 22 or newer
- npm 10 or newer
- Linux, Windows 10/11, or macOS

## Run from source

```bash
npm install
npm run dev
```

The app opens the desktop studio. The first launch seeds the built-in character and background assets from `assets/` into the app-data folder.

## Build and package

```bash
npm run build          # compile @gwg/core and the desktop app
npm run typecheck      # type-check core + desktop
npm test               # core unit tests + CLI integration tests

npm run package:linux  # AppImage + .deb
npm run package:win    # NSIS installer
npm run package:mac    # DMG
```

Outputs are written to `apps/desktop/release/`. Linux artifacts are named `GenshinWallGen-<version>-<arch>.<ext>`. macOS signing/notarization and the automatic-update feed still need to be configured for distribution; the packaging pipeline itself is in `apps/desktop/electron-builder.yml`.

### Windows

The Windows target is an NSIS installer with per-user install, a desktop shortcut and Start Menu entry. It also registers `.gwg`, `.gwgpack` and `.gwgt` file associations, so double-clicking a project opens it in the desktop app.

```bash
npm run package:win
# apps/desktop/release/GenshinWallGen-<version>-x64.exe
```

Building the Windows installer on Linux requires Wine, so the supported cross-platform path is the tag-driven GitHub Actions workflow below. The installer is not code-signed yet; Windows SmartScreen may warn on first launch until a signing certificate is configured.

## GitHub Actions release pipeline

`.github/workflows/release.yml` builds and publishes the app from Git tags:

- **Pushing a tag matching `v*`** runs typecheck and the full test suite, builds the Windows and Linux packages, and publishes a **GitHub Release** containing both platforms' installers.
- The tag must match the version in `apps/desktop/package.json`; the workflow fails early if they differ.
- **Windows** (`windows-latest`) produces the NSIS `.exe` and its blockmap.
- **Linux** (`ubuntu-latest`) produces the AppImage and `.deb`.
- Build artifacts are also uploaded to the workflow run for inspection.

The workflow uses only the default `GITHUB_TOKEN` and does not require signing secrets.

To publish a release:

```bash
# bump apps/desktop/package.json (and package versions) first
git tag v0.1.0
git push origin v0.1.0
```

The tag push triggers the build and publishes the release automatically. The Windows installer is currently unsigned, so SmartScreen may warn on first launch until a signing certificate is configured.

## Feature overview

### Studio

- Home screen with recent projects, templates, wallpapers, favorites and quick actions
- Resolution presets from 1080p through 8K, ultrawide, dual-monitor and mobile
- Visual editor with zoom, pan (wheel, Space+drag or middle-drag), drag, resize, rotate, snapping and alignment guides
- One-click align-to-canvas controls for selected layers, plus arrow-key nudging with Shift for 10 px steps
- Layer types: image, text, shape, widget and effect
- Image fit modes (`cover`, `contain`, `stretch`), focal point, corner radius, borders and filters
- Text with bundled Inter, Cinzel and Noto Sans SC fonts, imported fonts, gradients and shadows
- Shapes: rectangles, rounded rectangles, ellipses, lines, polygons and stars
- Genshin widgets: character card, element, weapon, resin/progress bar, clock, date and custom text
- Effects: drop shadow, glow, blur, vignette, grain, noise and blend modes
- Layer reordering, visibility, locking, duplication, multi-select and undo/redo
- Searchable character browser with element, weapon and rarity filters
- Template browser with 13 built-in compositions and user-saved templates
- Smart layout engine for character/text side, safe areas and responsive repositioning
- Project packaging, template import and template export
- Batch generation through the CLI (characters × resolutions) backed by a priority queue with retries, cancellation and deduplication
- Desktop, canvas and multi-monitor preview
- PNG, JPEG and WebP export with quality control
- Batch rendering through the CLI for a folder of projects
- Render cache keyed by project, assets, renderer version and resolution
- Autosave plus crash recovery for unsaved sessions
- Optional AI design assistant. **OpenRouter is the default cloud provider.** The AI returns a validated design plan, never an image or a shell command; the shared layout engine deterministically places every layer. A local design engine works without a key. See [docs/openrouter.md](openrouter.md).

### Desktop integration

- Set as wallpaper on the primary display or across all displays
- Monitor detection and virtual desktop sizing
- Wallpaper history, favorites and rotation scheduler
- System tray menu with rotation controls
- Optional minimize-to-tray, start-minimized and launch-at-login behavior

### Project formats

| Format | Purpose |
| --- | --- |
| `.gwg` | Project bundle (ZIP with `project.json`, embedded assets and preview) |
| `.gwgt` | Reusable template bundle |
| `.gwgpack` | Project package with every required asset for sharing |

Plain `project.json` files are accepted as a backwards-compatible project source. Assets referenced by built-in id resolve from the bundled library; imported assets are copied into the app-data folder and remapped by content hash.

Projects are versioned with `schemaVersion`; older projects are migrated on open and newer schemas are refused with a clear message.

## CLI

```bash
# List what is available
node packages/gwg-cli/bin/gwg.mjs templates
node packages/gwg-cli/bin/gwg.mjs characters nahida

# Create a project from a template and embed its assets
npm run cli -- new furina.gwg --template aurora-furina --width 1920 --height 1080

# Inspect, check assets and render locally
npm run cli -- inspect furina.gwg
npm run cli -- assets furina.gwg
npm run cli -- render furina.gwg --out furina.png
npm run cli -- render furina.gwg --out furina.jpg --format jpeg --quality 0.92

# Scaled preview
npm run cli -- preview furina.gwg --out preview.png

# Render every project in a folder
npm run cli -- batch ./projects --out-dir ./renders --format webp

# Structured OpenRouter design plan → project → 4K render
OPENROUTER_API_KEY=sk-or-... npm run cli -- ai \
  "dark Furina wallpaper, character right, empty left for text" \
  --out furina.gwg --render furina.png --width 3840 --height 2160

# Batch: 3 characters × 3 resolutions, queued with bounded concurrency
npm run cli -- batch generate \
  --template aurora-furina \
  --characters furina,nahida,raiden \
  --resolutions 1920x1080,2560x1440,3840x2160 \
  --out-dir renders --format webp --concurrency 2

# Apply an exported image to the desktop
npm run cli -- render furina.gwg --out furina.png --set-wallpaper
```

`npm run cli -- <command>` rebuilds `@gwg/core` first. Rendering uses the same `renderProjectToCanvas` path as the desktop app, and output can be verified with `npm test` (the CLI suite creates, inspects and renders a project end to end). Without an OpenRouter key, `gwg ai` automatically uses the offline planner.

## Testing and visual regression

```bash
npm test
```

The core suite includes unit tests for schema, migrations, bundles, factories, templates, renderer, smart layout, design plans, OpenRouter requests, the generation queue, batch expansion and the CLI. `packages/gwg-core/tests/visual.test.ts` renders a canonical Aurora/Furina project and compares it perceptually against `tests/fixtures/golden-aurora.png`; unexpected layout, font or effect regressions fail the build. To intentionally accept a renderer change:

```bash
UPDATE_VISUAL_SNAPSHOTS=1 npm test -w @gwg/core
```

## Data locations

The desktop app stores user data in Electron's `userData` folder. On Linux this is normally `~/.config/GenshinWallGen`; on Windows `%APPDATA%/GenshinWallGen`; on macOS `~/Library/Application Support/GenshinWallGen`.

```text
<userData>/
├── assets/          # seeded built-ins and imported images/fonts
├── projects/        # .gwg project files
├── templates/       # .gwgt user templates
├── wallpapers/      # generated wallpapers
├── previews/        # thumbnails
├── cache/           # content-addressed render cache
├── recovery/        # autosaved crash-recovery snapshots
├── library.json     # library metadata and settings
└── secrets.json     # AI keys, encrypted with the OS keychain when available
```

## Local-first and privacy

Core editing, rendering, export, project management, wallpaper changes and rotation work without internet access. Only the optional AI provider and remote asset importing use the network, and AI keys are stored with Electron `safeStorage` when the operating system supports it. Telemetry and crash reporting are disabled and not implemented.

## Shared architecture

```text
apps/desktop/          Electron shell, main-process services, React UI
packages/gwg-core/     Project schema, templates, factories, project bundles, Canvas2D renderer
packages/gwg-cli/      CLI that reuses gwg-core directly
assets/                Built-in original artwork, fonts, icons and manifest
samples/               Example project and preview
frontend/ backend/     Existing web platform (unchanged)
```

The key boundary is that the editor edits a structured `WallpaperProject`; the renderer turns that project into pixels. No UI feature generates images directly, and no cloud service is required for generation.

## Known limitations

- Built-in character portraits are abstract placeholders; users can import their own art.
- Background removal, GPU acceleration, live wallpapers, cloud sync, template marketplace and automatic updates are not implemented yet.
- macOS and Windows packaging works, but code signing and notarization are not configured in this repository.
- The interface currently ships in English; language preferences are stored but not applied to UI strings yet.