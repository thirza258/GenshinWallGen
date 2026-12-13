# Pixel Studio

Pixel Studio implements the three creation workflows in the Pixel Studio PRD as a separate, lazy-loaded `/#pixel-studio` page. The wallpaper generator is still available at `/#generator`, with navigation between the workspaces and browser back/forward support.

## Creating artwork

**Pixel sprites:** start with a blank canvas or a sample. Draw with a pencil, erase, fill connected regions, pick colors, draw lines and rectangle outlines, or paint dithered and repeating patterns. Library includes 15 props and sprites: the original sprout, crystal, and heart, plus potions, a spellbook, a treasure chest, a lantern, coffee, a cat, a bento box, a school bag, flowers, a love letter, an umbrella, and a gift. Right-click the canvas to erase and right-click a palette swatch to select a secondary color. The secondary color is used for dithering and patterns.

**Modular characters:** choose from 24 human characters across Fantasy, Cozy, School life, and Romcom, alongside the original humanoid male/female, knight, goblin, and quadruped bases. The human cast includes adventurers, a mage, café staff, students, and romantic leads with varied skin tones, hair, outfits, and accessories. Every character has a parent/child hierarchy with shared pixel artwork. Hair and accessories follow the head; sleeves, hands, clothing, and footwear remain editable parts. Select bones in Rig or click a limb with the Pose tool. Drag to rotate, change parent or attachment position, and edit its pivot. The selected bone's children follow its rotation. Double-click a limb or choose Edit part pixels to draw locally; the part changes in every frame. The part library provides hair, armor, and a blade replacement.

Duplicate a keyframe, adjust a pose, and set the time to the next pose using Duration. Stepped rotation interpolates poses at discrete 8/12/24 FPS samples; Smooth cutout samples at 24 FPS for baking and updates continuously in preview. Pixel snap rounds bone anchors to integer pixels. All exported poses are rasterized at the project's native pixel resolution without edge smoothing.

**Backgrounds and tiles:** start with a blank canvas, the original parallax example, or one of 16 scenes with three editable parallax layers. Scenes open at 128 × 72 and cover castles, enchanted forests, floating islands, villages, cottage gardens, bookshops, bakeries, seaside towns, classrooms, rooftops, libraries, stations, cherry-blossom paths, cafés, festivals, and sunset boardwalks. Twelve terrain themes include the original Grassland, Dungeon/Cave, Cyberpunk, and Sci-Fi, plus stone, forest, village, café, school, sakura, festival, and coastal patterns. Select Autotile to paint terrain; its neighbors update automatically. The tile rules offer 16 cardinal variants, 47 normalized blob variants with inner corners, or 16 binary Wang edge combinations. Changing the tile size resamples existing occupancy. Right-click removes terrain. Collision data represents occupied terrain cells, separately for each layer and frame. Scene artwork itself does not add collision cells.

Enable Wrap X/Y to paint through opposite edges and connect terrain across them. The 9-slice view repeats the canvas in a 3 × 3 arrangement to inspect seams. The pattern brushes create repeatable brick, stone, or foliage textures; choose dimensions divisible by a pattern's period when an exact repeat is needed. Parallax preview moves visible layers horizontally using their individual scroll ratios; editing pauses while the preview runs.

## Procedural Character Design Studio 2.0

The **Characters** workspace is a structured anime character-design studio built on the same indexed renderer, rig hierarchy, animation and project format as the rest of Pixel Studio. It replaces the old generic humanoid construction with a deterministic multi-stage pipeline:

1. **Archetype and identity** — 44 original starting archetypes across masculine, feminine, androgynous presentations, including knight, mage, student, rogue, idol, noble, cyberpunk, magical girl/boy, villain, priestess, beastfolk, demon, and angel. Archetypes are starting points; every identity, body, face, hair, outfit, and color control stays editable.
2. **Anatomy** — configurable head-to-body ratio from 1:2 to 1:8 with chibi, super-deformed, anime RPG, standard anime, and tall anime presets. Shoulder, chest, waist, hip, torso, arm, leg, neck, hand, foot, muscle, softness, and left/right limb controls feed one shared anchor layout. Clothing, hair, and rig joints derive from that layout, so changing the build does not detach garments.
3. **Face** — silhouette-first anime heads with procedural jaw, cheek, and chin shaping. Eye systems include large, anime, round, narrow, sharp, droopy, happy, sleepy, hunter, and soft styles; iris shapes, heterochromia, highlights, lashes, brows, nose, mouth, blush, freckles, scars, markings, makeup, species ears, horns, tusks, and halos. Expressions cover neutral, happy, sad, angry, surprised, embarrassed, confident, sleepy, tired, determined, crying, and smug.
4. **Hair** — layered back hair, bangs, side locks, ponytails/twin tails, braids, curls, ringlets, afro, wolf cut, undercut, asymmetrical, ahoge, ornamental, and bun silhouettes. Hair uses directional shading, explicit highlight clusters, optional tips, bangs-eye clearance, and hair accessories.
5. **Clothing** — structured garment families (shirt, sailor uniform, knitwear, jacket/coat, armor, robe/dress, overalls, tunic/yukata, vest/corset, tracksuit) with collars, sleeve constructions, belts, scarves, armor pieces, patterns, fits, materials, pleats, cuffs, and trim. Sleeves and legs adapt to the anatomy profile.
6. **Accessories** — hats, helmets, crowns, tiaras, veils, glasses, headphones, earrings, necklaces, brooches, bags, belts, armbands, shoulder pads, wings, tails, weapons, and magic auras. Head, hand, torso, and clothing attachment anchors are preserved as editable rig parts or baked garment details.
7. **Rendering and validation** — multi-tone, hue-preserving shading; material response for fabric, leather, silk, knit, metal, iron, gold, and ice; outline style/thickness; directional light; connected limb outlines; resolution-aware detail; deterministic structural and geometric quality reports.

### Character Design Studio controls

The left panel is grouped into **Identity, Anatomy, Face, Hair, Clothing, Accessories, Colors, Style, Pose, and Animation**. Every parameter has a lock (○), per-parameter roll (⚄), reset (↺), and numeric variation range. The active section can be regenerated as a unit without changing the master seed. Section rolls never touch locked values or unrelated sections. The **Complete roll** button changes the seed to produce a new design.

Other studio features:

- **Front / Side / Back** preview buttons generate real alternate views rather than mirroring or scaling the front sprite. Side view uses a profile head and one visible eye; back view replaces the face with the back of the head and hair silhouette.
- **Character quality report** shows Anatomy, Face, Silhouette, Clothing, Palette, Pixel quality, and Rig checks. Scores are deterministic geometric heuristics, not an objective artistic judgment. Structural errors are reported separately.
- **Compare selected** compares two batch variants side by side and lists differing parameters. **Breed selected** uses the existing genetic variation system for related characters; parameter locks and variation ranges apply.
- **Export character definition** downloads the versioned design document (identity, anatomy, face, hair, outfit, accessories, rendering, animation, palette, quality). The same document is stored in generated project metadata; the editable rig and frames remain the source of truth.
- Resolution presets target 16, 32, 48, 64, 96, 128, and 256 pixels; custom canvases remain available up to 512. Detail is rebuilt at each native resolution.
- Generation runs in the existing generation worker with progress and cancellation between pipeline stages. Head and hair artwork use a bounded component memo cache keyed by their parameter subsets, so unrelated component rolls can reuse unchanged artwork.
- **Starter library** contains 110 original designs: 20 male, 20 female, 10 androgynous, 15 chibi, 20 fantasy, 15 modern, and 10 special. Search by name, archetype, hairstyle, or outfit; category filters; paginated thumbnail browser. Loading a starter opens a complete editable configuration.

### Reference-based character generation

**Use a character reference** opens the local reference workflow. Choose a PNG/JPEG/WebP/GIF, crop it with percentage controls, optionally remove the connected background, choose output size/palette/dithering, and pixelize. In character mode, the reference pipeline extracts broad editable traits:

- presentation suggestion from shoulder/hip silhouette proportions;
- proportion family from the silhouette aspect ratio;
- dominant hair, skin, iris, outfit, bottom, and accent colors;
- hair-length suggestion and a hairstyle family;
- generic outfit and bottom families;
- palette.

Traits are shown as editable controls before generation. Applying them produces an original interpretation using the extracted palette, not a traced copy. All processing is local and deterministic; no external AI API or upload is required.

### Rigging, animation and export

Generated characters keep the existing modular rig, now with torso → neck → head and left/right arm and leg chains, plus optional hair tails, cape, wings, tail, weapon, and aura parts. Every generated result stays below the 32-part editor limit. Static poses include standing, sitting, walking, running, jumping, attacking, kneeling, casting, and victory. Animation presets include idle, walk, run, jump, fall, land, attack, cast, block, dodge, hurt, victory, defeat, wave, and emote (wave, laugh, dance, cheer, salute, shy). Hair tails, cape, skirt, wings, and tail receive secondary motion from the same rig; frames are not independently regenerated characters. Sprite-sheet, GIF, APNG, WebP, PNG, `.pixel.json`, Godot, and Unity exports continue to work with the generated rig.

### Character-engine files

- `frontend/src/pixel/character-engine/archetypes.js`: 44 original archetype definitions and presentation metadata.
- `character-engine/quality.js`: structural validation and geometric quality metrics.
- `character-engine/definition.js`: versioned character design document and round-trip helpers.
- `character-engine/variation.js`: design sections, component groups, locks, and component-level randomization.
- `character-engine/library.js`: 110 starter designs, category counts, filters, and starter configs.
- `character-engine/reference.js`: local trait extraction and config application.
- `character-engine/shading.js`: hue-preserving material/hair palettes, directional shading, outline controls, connected-limb outlines.
- `generators/characters/`: anatomy layout, face, hair, body, clothing, rig assembly and generator entry point.
- `CharacterDesignPanel.jsx`, `CharacterLibraryDialog.jsx`, `CharacterQualityReport.jsx`: design studio UI.
- `ReferenceDialog.jsx`: shared pixelization plus editable character-trait extraction.
- `frontend/tests/character-engine.test.js`, `tests/fixtures/character-visual.json`, `tests/fixtures/characters/`: 100-character sweep, archetypes, anatomy, faces, hair, clothing, accessories, locks, seeds, library, reference, definition, animation, resolution and visual-regression fixtures. Regenerate intentional visual changes with `npm run fixtures:characters`.

### Known limitations

- Quality scores are heuristic geometry checks, not a substitute for an artist's review.
- Reference analysis extracts broad, editable traits; it cannot infer exact garment construction or hidden design details from every image style. Cropping a clean, full-body reference works best.
- Side and back views are generated from the same parameter set but use simplified profile/back construction; they are not full three-view turnarounds.
- The engine intentionally produces original designs and does not reproduce protected characters exactly.
- Individual part pixel editing, bone manipulation, layer management, symmetry drawing, onion skinning, timeline editing, undo/redo, and part replacement are available in the main `/#pixel-studio` editor after opening a generated character as an editable project.

## Browsing and using the library

Open **Library → Browse library** from any project. Browse all 60 assets or filter by Characters, Backgrounds, Props & sprites, and genre. Search matches names and descriptions, including accent-insensitive terms such as `cafe`. Each asset has an actual pixel preview and a description.

- **Open as new project** loads a complete editable starter with the Storybook palette. Undo returns to the previous project.
- **Use character** fits a character to your current canvas and palette, switches to a poseable character project, and replaces the rig and its poses. Existing artwork and frame timings are preserved.
- **Add scene layers** adds three independent layers behind existing artwork in every frame. It keeps an existing character rig, and preserves the theme of existing terrain cells. Scenes fit the current canvas dimensions; use a new scene project for the original 16:9 composition. Layer and pixel limits are checked before insertion.
- **Stamp on layer** places a prop at the center of the selected layer in the current frame, preserving pixels outside the prop. Unlock the layer before stamping.

All library actions support undo. Artwork is generated locally from original pixel designs and needs no asset downloads or account. The New project dialog also offers the full character list and scene choices when sample artwork is enabled.

## Color, layers, and animation

- Indexed palettes: the 32-color Storybook palette for the asset library, PICO-8, GameBoy, and a 54-color NES RGB approximation. Palette swaps preserve color indices across all cels and parts, wrapping indices when the destination palette is shorter. Importing a palette matches existing colors to their nearest new color. Unlock the palette to edit a color across the whole project.
- Palette formats: line-oriented six-digit `.hex`, GIMP `.gpl`, and text JASC `.pal`. Binary PAL variants are not supported.
- Layers: visibility, edit lock, ordering, opacity, normal/multiply/screen/overlay/add blending, and clipping to the alpha of the immediately lower visible layer. Puppet parts composite above artwork layers.
- Timeline: blank or duplicate frames, reordering, deletion, frame durations in milliseconds, free-form tags including idle/walk/attack, previous/next onion skins, and 1×/2×/4× live previews. Selecting FPS resets frame durations to its interval; durations can then be adjusted individually.
- Canvas sizes: 16, 32, 64, 128, 256 square presets, 320 × 180 parallax, and custom dimensions from 1 to 512 pixels per axis. Canvas magnification uses nearest-neighbor scaling, with an independently scaled vector bone overlay.
- Undo/redo tracks completed strokes and project changes. History is bounded by project size and kept in memory for the current session.

## Saving and exporting

Local autosave stores the current project in IndexedDB 400 ms after an edit, scoped to the browser and origin. Sign in to also save each project privately to your account 1.5 seconds after editing pauses. Each server snapshot contains the complete editable project and a PNG of the selected frame. **Saved projects** lists previews, reopens work on another device, downloads the stored PNG, and deletes older projects. Open a different project before deleting the current one.

The account status distinguishes pending, saving, saved, and failed requests. Temporary connection failures retry every 10 seconds and when the browser reconnects. Editing continues locally while offline. Expired sessions offer sign-in; storage and validation errors remain visible. Each project has a UUID and revision: a stale browser/device cannot overwrite a newer server revision. On conflict, open the account copy from Saved projects or choose **Save as new copy** to keep local changes separately. Browser snapshots keep their own base revisions, including across tabs and reloads. Opening another project flushes pending account changes; failures still leave the browser copy available until it is replaced, so download a backup if an account save has failed.

A `.pixel.json` download includes every palette, frame, layer, part, pivot, pose, and tile cell. Open project validates dimensions, color indices, frame references, and bone cycles before loading. Local storage failures are surfaced with a download-to-save message. Account saving remains usable if the browser cannot write to IndexedDB.

### Phones and tablets

Below 851 px, a fixed bottom bar opens Tools, Colors, Layers, Frames, Rig (for characters), and Library. Panels slide over the workspace and close with **Done** or **Draw**. The canvas fits the available viewport, including large scenes and repeated tiles. **Fit** resets magnification; **Move** switches touch dragging to panning without painting. Touch/pointer strokes retain undo and autosave. Use **Edit part pixels** in Rig when a double-click is inconvenient.

Color selection offers explicit Primary and Secondary targets, and Autotile offers an **Erase terrain** checkbox. These make secondary-color and terrain-erasing actions accessible without a mouse. Controls have touch targets, readable form fields, and safe-area spacing for phone browser chrome.

| Export | Contents |
| --- | --- |
| PNG | Current composited frame with transparency |
| Packed sprite sheet | Square-ish grid of full frame cells plus JSON |
| Horizontal strip | One row of full frame cells plus JSON |
| GIF | Animated indexed image with 1-bit transparency plus JSON |
| APNG | Animated PNG with alpha and per-frame timing plus JSON |
| WebP | Lossless animated WebP with alpha plus JSON |
| Extruded autotile atlas | All variants of the selected terrain rule, with replicated edge texels in 1–8 px gutters, plus tile bounds and collision metadata |
| Extruded canvas tiles | The current composited artwork divided into tiles with replicated edge texels and per-tile bounds |
| Parallax stack | One raw PNG per layer in the current frame, plus visibility, blend, opacity, clipping, and scroll-ratio metadata |
| Editable project | A portable `.pixel.json` project file |

Raster exports support 1×/2×/4×/8× integer scaling. Sprite sheet packing uses equally sized frame cells to retain consistent pivots; it does not trim transparent margins. Multi-file exports are downloaded as a ZIP so browsers do not block separate metadata downloads. GIF's format rounds timing to centiseconds. APNG and WebP preserve millisecond timing and partial alpha. Looping can be disabled.

The JSON describes frame bounds/tags/durations, bone parents and attachment positions, local pivots, poses, indexed palettes, tile collision grids and neighbor masks, and layer scroll ratios. Coordinates use a top-left origin, pixels, and clockwise degrees. Bounds and bone positions in exported metadata include the requested scale. Engine-specific import scripts can consume this schema in Godot or Unity; the JSON is not a native Spine project or a preinstalled engine importer.

## Practical limits

Projects support up to 64 editable frames, 16 artwork layers, 32 bones, and 256 palette colors, within an aggregate budget of 8,388,608 stored cel pixels. Imported project files are capped at 40 MB. Pose baking supports up to 240 output frames. Animation export is capped at 8 million source pixels and 32 million scaled pixels in total, with an 8 MB base64 payload limit. Reduce frame count, duration, or scale if an export exceeds the limit.

Account storage is capped at 100 projects and 200 MB of compressed documents, PNGs, and thumbnails per account. Autosave requests are capped at 40 MB, including a base64 PNG no larger than 2 MB. The backend validates every project and PNG before storage. Private endpoints under `/api/pixel/projects` require the existing bearer-token login; list/read/image/delete operations are restricted to the owner. Updates and deletes require the last loaded revision, and identical repeated saves are idempotent. Images and documents are stored together in SQLite, with no public image URL. Docker persists this database in `backend-data`; see the README's upgrade instructions for older containers.

PNG, project, sprite sheet, tileset, and parallax exports are local operations once the app has loaded. Animation encoding needs the FastAPI backend and Pillow's codec support; errors leave the project intact. PNG/APNG and GIF are always available with the pinned Pillow dependency. WebP returns a clear error if the hosting build lacks animated WebP support.

## Implementation and checks

- `frontend/src/pixel/model.js`: indexed pixels, brushes, palette conversion, hierarchy transforms, project validation, and tile rules.
- `render.js`: compositing, crisp inverse-sampled rig rasterization, pose baking, tiles and extrusion.
- `catalog.js`, `art.js`, `characters.js`, `backgrounds.js`, `props.js`: searchable asset metadata, original indexed artwork, and human rigs.
- `library.js`, `AssetLibrary.jsx`: project starters, undoable insertion, filtered browsing and previews.
- `PixelStudio.jsx`, `PixelCanvas.jsx`, `Panels.jsx`, `Dialogs.jsx`: editor, pointer gestures, timeline and accessible dialogs.
- `storage.js`: IndexedDB snapshots and per-snapshot account revisions; `useCloudAutosave.js`, `cloud.js`, `SavedProjects.jsx`: account autosave, retry/status handling, and saved-project browsing.
- `viewport.js`: pixel-aligned canvas fitting for narrow viewports; `export.js`: PNGs, sheets, metadata, ZIP packaging and animation requests.
- `backend/app/api/pixel.py`: bounded, anonymous GIF/APNG/WebP encoding in FastAPI's worker thread pool.
- `backend/app/api/pixel_projects.py`, `app/services/pixel_projects.py`, `app/models/pixel.py`: authenticated snapshots, validation, PNG normalization, quotas, and conflict handling.
- `frontend/tests/pixel-model.test.js`: drawing, topology, palette, hierarchy, timing and project validation checks.
- `frontend/tests/pixel-library.test.js`: library coverage, palette/file compatibility, rig scaling, independent scene layers, insertion preservation and allocation limits.
- `backend/tests/test_pixel_export.py`: real codec decoding, transparency, scaling, frame disposal, loop semantics and invalid input checks.
- `backend/tests/test_pixel_projects.py`: authenticated round trips, ownership, PNG recovery, idempotency/conflicts, payload/storage limits, pagination, migrations, and persistent-database bootstrap.

Pillow animation encoding follows its [official image format documentation](https://pillow.readthedocs.io/en/stable/handbook/image-file-formats.html). The NES palette is an RGB approximation because [the NES PPU generates colors as video signals](https://www.nesdev.org/wiki/PPU_palettes).
