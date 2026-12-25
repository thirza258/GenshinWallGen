# Pixel Studio

Pixel Studio implements the three creation workflows in the Pixel Studio PRD as a separate, lazy-loaded `/#pixel-studio` page. The wallpaper generator is still available at `/#generator`, with navigation between the workspaces and browser back/forward support.

## Creating artwork

**Pixel sprites:** start with a blank canvas or a sample. Draw with a pencil, erase, fill connected regions, pick colors, draw lines, rectangles, ellipses, and gradients, shade, or paint dithered and repeating patterns. Library includes 15 props and sprites: the original sprout, crystal, and heart, plus potions, a spellbook, a treasure chest, a lantern, coffee, a cat, a bento box, a school bag, flowers, a love letter, an umbrella, and a gift. Right-click the canvas to erase and right-click a palette swatch to select a secondary color. The secondary color is used for dithering and patterns.

**Modular characters:** choose from 24 human characters across Fantasy, Cozy, School life, and Romcom, alongside the original humanoid male/female, knight, goblin, and quadruped bases. The human cast includes adventurers, a mage, café staff, students, and romantic leads with varied skin tones, hair, outfits, and accessories. Every character has a parent/child hierarchy with shared pixel artwork. Hair and accessories follow the head; sleeves, hands, clothing, and footwear remain editable parts. Select bones in Rig or click a limb with the Pose tool. Drag to rotate, change parent or attachment position, and edit its pivot. The selected bone's children follow its rotation. Double-click a limb or choose Edit part pixels to draw locally; the part changes in every frame. The part library provides hair, armor, and a blade replacement.

Duplicate a keyframe, adjust a pose, and set the time to the next pose using Duration. Stepped rotation interpolates poses at discrete 8/12/24 FPS samples; Smooth cutout samples at 24 FPS for baking and updates continuously in preview. Pixel snap rounds bone anchors to integer pixels. All exported poses are rasterized at the project's native pixel resolution without edge smoothing.

**Backgrounds and tiles:** start with a blank canvas, the original parallax example, or one of 16 scenes with three editable parallax layers. Scenes open at 128 × 72 and cover castles, enchanted forests, floating islands, villages, cottage gardens, bookshops, bakeries, seaside towns, classrooms, rooftops, libraries, stations, cherry-blossom paths, cafés, festivals, and sunset boardwalks. Twelve terrain themes include the original Grassland, Dungeon/Cave, Cyberpunk, and Sci-Fi, plus stone, forest, village, café, school, sakura, festival, and coastal patterns. Select Autotile to paint terrain; its neighbors update automatically. The tile rules offer 16 cardinal variants, 47 normalized blob variants with inner corners, or 16 binary Wang edge combinations. Changing the tile size resamples existing occupancy. Right-click removes terrain. Collision data represents occupied terrain cells, separately for each layer and frame. Scene artwork itself does not add collision cells.

Enable Wrap X/Y to paint through opposite edges and connect terrain across them. The 9-slice view repeats the canvas in a 3 × 3 arrangement to inspect seams. The pattern brushes create repeatable brick, stone, or foliage textures; choose dimensions divisible by a pattern's period when an exact repeat is needed. Parallax preview moves visible layers horizontally using their individual scroll ratios; editing pauses while the preview runs.

### Drawing tools and selections

The same tools work on sprite cels, tiles, and single rig parts opened with **Edit part pixels**.

- **Select (M):** drag to select, drag inside to move, click outside to deselect. Arrow keys nudge by 1 px and Shift+arrow by 10 px. While something is selected, drawing, filling, and transforms stay inside it.
- **Clipboard:** Ctrl/Cmd+A, C, X, V, and D select all, copy, cut, paste, and deselect. Delete clears the selection. The clipboard belongs to the studio, not to the system, and pasted colors are matched to the current palette.
- **Rectangle (R) and Ellipse (U):** outlined or filled. Hold Shift for squares, circles, and 45° lines, or use the panel toggle on touch screens.
- **Gradient (N):** a dithered blend from the primary to the secondary color with a Bayer 2, 4, or 8 pattern.
- **Shade (O):** steps pixels to the next lighter or darker palette color. Right-drag does the opposite. Colors without a similar neighbour in the palette stay as they are.
- **Brush options:** square or round, pixel-perfect lines, and connected or global fill.
- **Transform:** flip (Shift+H, Shift+V), rotate by 90°, shift with wraparound, outline in the primary color (Shift+O), and replace the primary color with the secondary (Shift+R).

Rotation keeps the canvas size, so non-square cels and parts can lose pixels over the edge. A notice appears when that happens, and undo restores them. Selections and transforms change pixels, not autotile terrain.

## Procedural Character Design Studio 2.0

The **Characters** workspace is a structured anime character-design studio built on the same indexed renderer, rig hierarchy, animation and project format as the rest of Pixel Studio. It replaces the old generic humanoid construction with a deterministic multi-stage pipeline:

1. **Archetype and identity** — 44 original starting archetypes across masculine, feminine, androgynous presentations, including knight, mage, student, rogue, idol, noble, cyberpunk, magical girl/boy, villain, priestess, beastfolk, demon, and angel. Archetypes are starting points; every identity, body, face, hair, outfit, and color control stays editable.
2. **Anatomy** — configurable head-to-body ratio from 1:2 to 1:8 with chibi, super-deformed, anime RPG, standard anime, and tall anime presets. Each preset is a complete set of measurements. Shoulder, chest, waist, hip, torso, arm, leg, neck, hand, foot, muscle, softness, and left/right limb controls feed one shared anchor layout. Clothing, hair, and rig joints derive from that layout, so changing the build does not detach garments.
3. **Face** — silhouette-first anime heads with procedural jaw, cheek, and chin shaping. Eye systems include large, anime, round, narrow, sharp, droopy, happy, sleepy, hunter, and soft styles; iris shapes, heterochromia, highlights, lashes, brows, nose, mouth, blush, freckles, scars, markings, makeup, species ears, horns, tusks, and halos. Expressions cover neutral, happy, sad, angry, surprised, embarrassed, confident, sleepy, tired, determined, crying, and smug.
4. **Hair** — layered back hair, bangs, side locks, ponytails/twin tails, braids, curls, ringlets, afro, wolf cut, undercut, asymmetrical, ahoge, ornamental, and bun silhouettes. Hair uses directional shading, explicit highlight clusters, optional tips, bangs-eye clearance, and hair accessories.
5. **Clothing** — structured garment families (shirt, sailor uniform, knitwear, jacket/coat, armor, robe/dress, overalls, tunic/yukata, vest/corset, tracksuit) with collars, sleeve constructions, belts, scarves, armor pieces, patterns, fits, materials, pleats, cuffs, and trim. Sleeves and legs adapt to the anatomy profile.
6. **Accessories** — hats, helmets, crowns, tiaras, veils, glasses, headphones, earrings, necklaces, brooches, bags, belts, armbands, shoulder pads, wings, tails, weapons, and magic auras. Head, hand, torso, and clothing attachment anchors are preserved as editable rig parts or baked garment details.
7. **Rendering and validation** — a pixel budget that decides which details fit; multi-tone, hue-shifted shading with up to seven colors per material; separate shading for fabric, leather, silk, knit, metal, iron, gold, ice, wood, stone, and glass; outline style/thickness; directional light and contact shadows; cluster and contour cleanup; deterministic quality reports and pixel diagnostics.

### Profiles, sliders and drawn values

Presentation, body frame, age, species, and anime style are **profiles**: named sets of offsets on top of your sliders. The raw choices and the drawn result are kept apart. `resolveEffectiveConfig` in `character-engine/profiles.js` is a pure function that returns the effective values, and nothing writes them back, so generating, changing resolution, or importing a definition never applies a profile twice.

- Presentation strength 0 draws exactly what the sliders say. 50 is halfway and 100 is the full profile. Profiles shift anatomy and facial construction only; hair, clothing, and colors stay as set.
- The Identity and Anatomy sections show a silhouette for every presentation and body frame, colored by what it adds to or removes from a neutral average build, and a before/after of the current character.
- A slider that a profile changes shows **Drawn as** with the resulting value and where the offset comes from.
- Choosing the **custom** body frame writes the current shape into the sliders and turns automatic anatomy changes off, so the figure does not jump.
- **Reset to profile** returns the anatomy to its proportion preset. **Reset (section)** returns every unlocked control of that section to the template defaults.

### Detail, resolution and the pixel budget

A sprite only has so many pixels, so more detail has to mean more information and not more noise. `character-engine/detail.js` computes a **pixel budget** from the canvas, the size of head, eyes, torso, and limbs, the detail preset, the sliders, the art style, and whether the sprite moves. Every optional feature, from the iris gradient to embroidered borders, has a minimum size and a pixel cost. A feature is drawn in full, simplified, or left out, and the reason is kept. **Style & detail > Pixel budget** lists all of them with that reason and the canvas height from which the full form fits. That height is planned for your settings, not estimated.

| Tier | Canvas | What to expect |
|---|---|---|
| Micro | 16×16 to 24×24 | Iconic silhouette with simplified features |
| Tiny | 24×32 to 32×48 | Readable pose and outfit blocks with a compact face |
| Standard | 48×64 to 64×96 | Distinct eyes and mouth, hair groups and garment forms |
| Detailed | 96×128 to 128×192 | Layered face, hair clusters, seams and folds |
| Showcase | 192×256 and larger | Fine decoration, nuanced materials and controlled texture |

![The same characters drawn for each resolution tier](../frontend/tests/fixtures/characters/sheet-tiers.png)

The tier follows the canvas height, because the figure is scaled to it. A canvas narrower than half its height counts by its width. Portrait canvases give the same figure more rows than a square of equal width.

**Detail presets** are Minimal, Classic, Refined, Highly Detailed, Showcase, and Custom. They work like the body profiles: offsets on top of your sliders, shown as **Drawn as**. Refined changes nothing. Switching to Custom writes the current values into the sliders, so the picture stays the same. Presets do not move locked sliders, and neither does the switch. Because the budget has the last word, Showcase on a 24×48 canvas draws far fewer features than on 128×192. Below about 48 px the presets mainly differ in colors per material, cluster size, and contact shadows.

| Control | Effect |
|---|---|
| Face, hair, clothing, accessory detail | How many features that region may draw. Each is a budget for its region. |
| Decoration density | Trim, embroidery, motifs, and extra effect particles. Reduced while an animation is selected. |
| Texture density | Knit ribs, wood grain, leather creases, and similar surface marks. Never changes the silhouette or the face. |
| Silhouette detail | Lock tips, cuffs, and hems that break the contour. Low values give a rounder, calmer outline. |
| Shading | Flat, cel, soft, or dithered. Auto follows the art style. Dithering only appears where two shades meet. |
| Colors per material | 3 to 7 shades per ramp. Fewer shades merge neighbors, so the figure keeps its form. |
| Shadow hue shift, value contrast | How far shadows cool down and highlights warm up, and how far the shades lie apart. |
| Contact shadows | Shade under bangs, collars, belts, and armor edges. |
| Cluster scale | How large a shade must be to stay. Single accents such as catchlights are protected. |
| Outline style, thickness | Dark, tinted by the material, only on the shaded side, or none. Auto follows the art style. |

**Art style** (Visual style in the output panel) is a complete art direction: outline policy, shading, contrast, hue shift, facial grammar, gloss, and how early details are simplified. It shifts the detail sliders you have not locked and never changes identity, anatomy, or locked values. Some styles paint colors calmer or stronger than you picked them; lock a color to keep exactly that shade. A palette with fixed colors, such as PICO-8, still picks its nearest one. When all its colors share one hue, as on GameBoy, they are used by brightness instead: dark hair stays dark and fair skin light. Sixteen-bit RPG, Modern RPG, Cute / chibi, Anime pixel art, Dark fantasy, Cozy pixel art, Pastel fantasy, and High-contrast arcade are good starting points.

**Materials** differ in how they answer to light, not only in tint. Metal has hard value breaks and reflected light, gold a warm ramp, silk narrow highlights, leather compact highlights and dark creases, knit ribs or stitches, ice cool facets, glass bright edges, wood grain, stone broad patches. **Weapon material** changes the held item separately. Below about 48 px there is no room for surface marks, and materials mostly differ in color and contrast; on the smallest canvases neighbors such as fabric and knit can look the same. With **Top material** on fabric, armor is still drawn as metal, and sweaters and cardigans as knit.

**There is no downscaler.** Changing the resolution redraws the figure for that size from the same settings, which keeps eyes, outlines, and clusters on whole pixels. On very small canvases the head is drawn slightly larger than its proportions ask for, so the face keeps enough rows; the panel says when that happens. Poses adapt too: where a spread arm or a long stride would leave a narrow canvas, the limb folds inward, and the face stays clear. Held items stay visible the same way: the hand turns the item, the arm folds, or the hand slides along a staff or spear. In a clip the limbs follow an even path instead of jumping from one correction to the next, which can leave a pixel or two of a hand outside. A held item keeps one turn for the whole clip, so a wide swing may still leave the canvas. Hair, capes, and tails are cut to the space there is: twintails swing less beside a large head, side spikes get shorter, and whatever hangs ends above the ground, also when the figure sits or kneels. Seen from the front, a creature tail can still be cut off at the side of a very narrow canvas such as 24×48, because drawing it in would hide it behind the arm. After posing, single open pixels between two parts are closed. Previews and exports are always enlarged with nearest-neighbor scaling.

### Comparing and checking a character

- **Compare this character** draws the current character again with one difference: detail presets, art styles, resolutions, native and zoomed views, silhouette and values, shading, materials, or views. Seed, pose, and size stay equal. When two versions come out alike, for example Showcase and Highly Detailed on a small canvas, the view says so. **Use** applies a version; locked parameters cannot be applied.
- **Pixel diagnostics** in the quality report look at the finished pixels: loose pixels and pinholes, crumbs of a shade, density, number of colors, weak ramps, merging garments, light from the wrong side, covered or faint eyes, flat hair, flat garments, and flicker in the clip. Findings are errors, warnings, or notes. Limits depend on the size of the figure and on the budget, so a Minimal sprite is not marked down for what it leaves out. What a palette with few fixed colors cannot show is a note, not a warning. Advice only names sliders that are switched on and still have room. The check runs in the preview worker and does not block the controls. **Show** jumps to the control that helps.
- `npm run metrics:characters` (in `frontend/`) prints the same measurements for all archetypes on nine canvas sizes, together with the share of pixels each detail preset changes, repeatability, the size of a saved project, and time per character. Add `-- --palette=GameBoy` to measure another palette than Storybook.

### What each control does

`character-engine/contract.js` lists every parameter once: its class (direct, derived, behavior, or metadata), the module that draws it, a description, the views it affects, what it requires, and the smallest canvas on which it shows. The studio uses it for explanations (click a control's name), to disable controls that cannot change anything, and to say why ("Needs Hair accessory other than none", "Shows from 96px"). The tests change every control and fail if the finished pixels stay the same, or if a control that is switched off still changes more than a few of them.

`archetype` is metadata: it records the starting point, and choosing another archetype loads that archetype's defaults. Older hairstyle names such as `short`, `ponytail`, and `twintails` still load but are not offered, because they draw the same cut as `short-layered`, `ponytail-high`, and `twintails-long`.

### Character Design Studio controls

The left panel is grouped into **Identity, Anatomy, Face, Hair, Clothing, Accessories, Colors, Style & detail, Pose, and Animation**. Every parameter has a lock (○), per-parameter roll (⚄), reset (↺), and numeric variation range. The active section can be regenerated as a unit without changing the master seed. Section rolls never touch locked values or unrelated sections, and every press gives a new result. The dice next to the workspace title rolls a complete character with a new master seed; view, animation, and rendering style stay. Rolls follow coherent wardrobes and color schemes and keep rare features rare. Variation strength sets how far a roll may move away from the current design.

Other studio features:

- **Front / Side / Back** preview buttons generate real alternate views rather than mirroring or scaling the front sprite. Side view uses a profile head and one visible eye; back view replaces the face with the back of the head and hair silhouette.
- **Character quality report** shows Anatomy, Face, Silhouette, Clothing, Palette, Pixel quality, and Rig checks. It also warns about details too small for the canvas, pixels cut off by the canvas edge, and presentation settings that change less than two pixels. Scores are deterministic geometric heuristics, not an objective artistic judgment. Structural errors are reported separately.
- **Compare selected** compares two batch variants side by side and lists the drawn values that differ, profiles included. **Breed selected** uses the existing genetic variation system for related characters; parameter locks and variation ranges apply.
- **Export character definition** downloads the versioned design document (identity, anatomy, face, hair, outfit, accessories, rendering, animation, palette, quality). It includes the raw parameters, locks, color mode, and any palette of your own, so importing it through **Import** in the preset panel rebuilds the same character. The same document is stored in generated project metadata; the editable rig and frames remain the source of truth.
- Resolution presets cover square and portrait canvases from 16×16 to 256×384, grouped by tier and starting at 128×128; custom canvases remain available up to 512. Detail is rebuilt at each native resolution.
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

Traits are shown as editable controls before generation. Applying them produces an original interpretation using the extracted palette, not a traced copy. Choosing another palette in the output panel replaces the extracted colors. All processing is local and deterministic; no external AI API or upload is required.

### Rigging, animation and export

Generated characters keep the existing modular rig, now with torso → neck → head and left/right arm and leg chains, plus optional hair tails, cape, mantle, bag, wings, tail, weapon, and aura parts. Every generated result stays within the 32-part editor limit. Static poses include standing, relaxed, heroic, hand on hip, arms crossed, guard, shy, waving, sitting, walking, running, jumping, attacking, kneeling, casting, and victory. Side views use their own poses and clips, so a character walks, runs, and strikes in the direction it faces. Smooth interpolation adds in-between frames; turning Loop off holds the final pose. Animation presets include idle, walk, run, jump, fall, land, attack, cast, block, dodge, hurt, victory, defeat, wave, and emote (wave, laugh, dance, cheer, salute, shy). Hair tails, cape, skirt, wings, and tail receive secondary motion from the same rig; frames are not independently regenerated characters. Sprite-sheet, GIF, APNG, WebP, PNG, `.pixel.json`, Godot, and Unity exports continue to work with the generated rig.

### Character-engine files

- `frontend/src/pixel/character-engine/archetypes.js`: 44 original archetype definitions and presentation metadata.
- `character-engine/quality.js`: structural validation and geometric quality metrics.
- `character-engine/definition.js`: versioned character design document and round-trip helpers.
- `character-engine/import.js`: turns such a document back into generator settings.
- `character-engine/variation.js`: design sections, component groups, locks, and component-level randomization.
- `character-engine/library.js`: 110 starter designs, category counts, filters, and starter configs.
- `character-engine/reference.js`: local trait extraction and config application.
- `character-engine/profiles.js`: presentation, body frame, age, species, and art style profiles and the effective configuration.
- `character-engine/contract.js`: the parameter contract, availability rules, and resolution limits.
- `character-engine/detail.js`: resolution tiers, detail presets, optional features, and the pixel budget.
- `character-engine/palette.js`: color ramps with hue-shifted shadows, palette depth, and palette compaction.
- `character-engine/shading.js`: light direction, material shaders, contact shadows, cluster and contour cleanup, and outlines.
- `character-engine/diagnostics.js`: classified findings about a finished sprite and the measurements behind them.
- `character-engine/comparisons.js`: the variations the comparison view can draw.
- `generators/core/styles.js`: art styles, including the rules for characters.
- `generators/characters/`: the artwork, one module per part of the figure. `proportions.js` is the anatomy layout, `rig.js` assembles the parts, `gaps.js` closes single open pixels between them, `index.js` is the entry point, and `draw.js` holds the shared shape helpers.
  - Head: `head-geometry.js` says where skull, eyes, brows, and ears lie, and `hair-shape.js` holds the hairstyles, their volume, and the edge of the fringe. `face.js`, `mouth.js`, `hair.js`, and `headwear.js` draw from them. `body.js` draws neck, trunk, and limbs.
  - Clothing: `garment-recipes.js` says what each top is made of, and `garment-details.js` has one entry per front, back, or trim that a recipe can name. A new top usually needs only a recipe. `cloth.js` and `limb-cloth.js` hold folds, seams, and prints; `torso-clothing.js`, `arm-clothing.js`, `leg-clothing.js`, and `skirts.js` paint the parts.
  - Gear: `weapons.js`, `capes.js`, `wings.js`, `auras.js`, `accessories.js`, and their shared `gear-tools.js`.
- `generators/animation/`: poses, clips, inverse kinematics, sprite sheets, and `fit.js`, which keeps limbs and held items on narrow canvases.
- `CharacterDesignPanel.jsx`, `CharacterDetailPanel.jsx`, `CharacterProfiles.jsx`, `CharacterCompare.jsx`, `CharacterPreview.jsx`, `CharacterLibraryDialog.jsx`, `CharacterQualityReport.jsx`: design studio UI. `characterPreviews.js` renders their small previews in a separate worker.
- `ReferenceDialog.jsx`: shared pixelization plus editable character-trait extraction.
- `frontend/tests/character-engine.test.js`, `tests/fixtures/character-visual.json`, `tests/fixtures/characters/`: 100-character sweep, archetypes, anatomy, faces, hair, clothing, accessories, locks, seeds, library, reference, definition, animation, resolution and visual-regression fixtures. Regenerate intentional visual changes with `npm run fixtures:characters`.
- `frontend/tests/character-fidelity.test.js`, `tests/fixtures/character-matrix.json`: the checks from `docs/character-generator-prd.md`, including parameter effects, profile strength, distinct options, section isolation, definition migration, and fixtures for every archetype, tier, detail preset, art style, material, and view, plus the frames of a walk. The `sheet-*.png` contact sheets next to the fixtures are for visual review.
- `frontend/tests/character-contract.test.js`: every control changes the picture from the canvas size stated in the studio, and not already one size below. When artwork changes, the message names the control and both sizes; correct `SHOWS_FROM` in `contract.js`. The second half checks regions: every control repaints the part it is responsible for and leaves the others alone. A new control needs an entry in its region table.
- `frontend/tests/character-detail.test.js`: tiers, presets, budgets, ramps, fixed palettes, materials, light, outlines, noise, gaps, stability, diagnostics and their advice, and project round trips. Controls are checked per rig part: the right region has to change and the others have to stay.
- `frontend/tests/character-studio.test.js`: loading older settings, locks, definitions, rolls, exact colors, what the studio says about a design, and how poses, hair, capes, and tails fit the canvas.

### Reviewing golden images

The tests only prove that pictures did not change by accident. Whether they are good is a decision for a person:

1. Run `npm run fixtures:characters` and open the changed `sheet-*.png` files at 100%. Can you tell who the character is, what they wear, and what they do?
2. Open the same character in the studio under **Compare this character > Native and zoomed**. At 4× and 8×, look for shades that end in stray pixels, bands without a purpose, and materials you would confuse.
3. Play the walk clip once at 8 fps. Marks that blink are noise, even if a single frame looks fine.
4. Give readability and useful detail a score from 1 to 5 for each tier and note both in the pull request. Compare with the numbers from `npm run metrics:characters` before and after the change.

### Migration notes for character revision 4

- Saved projects keep their own pixels, rig, and poses. They are not redrawn when opened, and nothing is overwritten until you generate and apply a character again.
- Presets, history entries, and definitions from earlier revisions still load, and every old option is still accepted. Generating them again uses the new budget, shading, and artwork, so the picture differs from the original.
- New parameters start at neutral values: `detailPreset: refined`, sliders at their middle, `shadingStyle: auto`, `paletteDepth: 6`.
- `outlineStyle` now defaults to `auto`, which follows the art style. Older configurations name an outline style and keep it.
- `detailLevel` (Pixel detail) still works and now scales the budget of every region. 68 is neutral.
- `topMaterial` gains wood, stone, and glass. `weaponMaterial` is new and defaults to `auto`.
- Different left and right leg lengths now shorten one leg visibly. The shorter leg ends above the ground line instead of being stretched to it.
- In side view, a weapon in the far hand trails behind the body instead of disappearing behind it. Held items also turn in the grip, or slide through it, when the canvas is too narrow for their usual angle.
- From behind, the body hides hands that are held before it, such as crossed arms. They used to be drawn on the back.
- Hands and feet on narrow canvases no longer jump between two frames of a clip.
- Broad or very long hair, capes, and creature tails used to run past the edge of the canvas or below the ground. They are now fitted, so such figures look different when they are generated again. Only creature tails seen from the front may still be cut off on very narrow canvases.
- On GameBoy and other palettes of a single hue, colors are chosen by brightness, so brown hair, fair skin, and dark clothes get different tones.
- Grayscale now also applies to characters with an adaptive palette such as Storybook.
- In clips, the trunk and head hold one angle when their sway would be smaller than about 1.5 pixels. The fall and block clips no longer rock the trunk. Both changes keep faces and folds from flickering.
- Definitions record height, art style, tier, and detail settings under `rendering`. Older definitions without a height are opened as squares, as before.
- Generated projects record `characterRevision: 4`.

### Migration notes for character revision 3

- Saved projects keep their own pixels, rig, and poses. They are not regenerated when opened.
- Presets, history entries, and definitions from earlier revisions still load, and every old option is still accepted. Generating them again draws the character with the revision 3 anatomy, shading, and garments, so the picture differs from the original.
- Character definitions stay at version 2 and add `revision`, `params`, and `effective`. Definitions without `params` are imported from their summary fields, as before.
- Generated projects record `characterRevision: 3`. Projects without the field come from revision 2 or earlier.
- New options default to `auto` for collar, belt, and bangs. Older configurations name a value and keep it.

### Known limitations

- Quality scores are heuristic geometry checks, not a substitute for an artist's review.
- Reference analysis extracts broad, editable traits; it cannot infer exact garment construction or hidden design details from every image style. Cropping a clean, full-body reference works best.
- Side and back views are generated from the same parameter set but use simplified profile/back construction; they are not full three-view turnarounds.
- Up to about 64 px, Highly Detailed and Showcase often look like Refined, because their extra features do not fit. The studio says when that is the case.
- Small facial details need pixels. Lash length, cheek fullness, and mouth position show from about 96 px, and nose or mole settings move only a few pixels even at 128 px. The pixel budget lists what a canvas leaves out.
- On strict palettes such as GameBoy, hair and skin of similar brightness can share shades.
- At 512 px, very long hair, staffs, and cloaks stop growing at the 256 px part limit.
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
