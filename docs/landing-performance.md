# Landing page performance

The landing page previously loaded the original source PNGs (up to 3.18 MB each) for every hero slide and a 6.9 MB TTF font for all UI text.

## What changed

- `source/` artwork is converted into responsive AVIF, WebP and JPEG derivatives by `npm run assets:landing`.
- Derivatives are content-hashed and written to `frontend/public/landing/`.
- `frontend/src/landing-manifest.json` lists the srcsets, JPEG fallback, intrinsic dimensions and a 32 px WebP LQIP for each image.
- The hero background and desktop mockup share the same derivative URL. Only the active and previous slides stay mounted; the next slide is preloaded at the browser-selected width.
- The first hero AVIF is preloaded from `frontend/index.html`; the landing `<img>` uses `fetchpriority="high"`, `decoding="async"` and `sizes`.
- Showcase images are lazy-loaded with the same responsive component.
- The full-screen `brightness-95` filter and continuous 7 s hero scale animation were removed. The scrim already provides contrast.
- The 6.9 MB TTF is replaced by:
  - `zh-cn-latin.woff2` — **~15 KB**, preloaded for first paint.
  - `zh-cn-cjk.woff2` — **~3.3 MB**, declared with `unicode-range` and fetched only when CJK glyphs render.
- The universal `* { font-family }` override and `!important` font overrides were removed; body text inherits the font and form controls use `font: inherit`.
- The slideshow progress bar is a CSS transform animation. It no longer re-renders React every 60 ms.
- Nginx caches hashed static assets for one year (`immutable`) and fonts for one week.
- The backend preloads its 58 generation backgrounds in a background thread instead of blocking startup.

## Regenerate assets

```bash
npm run assets:landing
npm run assets:fonts   # requires the Docker backend container
```

`assets:landing` also updates the first-slide preload tag between the `LANDING_PRELOAD_START/END` markers in `frontend/index.html`.

## Measured payload impact

| Item | Before | After (desktop first paint) |
|---|---|---|
| Hero images | 8.79 MB of PNGs, all preloaded | ~60 KB AVIF for the first slide; next preloaded low-priority |
| Font | 6.9 MB TTF | 15 KB WOFF2 Latin; CJK lazy |
| Hero `<img>` nodes | 12 (6 slides × 2 sections) | max 4 (2 slides × 2 sections) |
| Progress updates | React render every 60 ms | GPU transform animation |

The production bundle still contains all image variants (about 3.8 MB) and the CJK subset, but browsers download only the candidates they need.