# Pixel Art Detail and Rendering Quality PRD

**Project:** GenshinWallGen — Pixel Studio  
**Status:** Proposed | **Priority:** High  
**Scope:** Procedural pixel-art generation, especially character sprites.

## 1. Vision

Generate pixel art that looks deliberately authored at native resolution—not a simplified drawing, blurry miniature, or large image reduced to a small canvas. More detail must mean more useful visual information, not more random pixels, colors, or noise.

Output must have readable silhouettes, intentional clusters, controlled palettes, coherent lighting, material-specific shading, and detail appropriate to the pixel budget. Keep the renderer deterministic and editable, compatible with indexed palettes, layers, modular parts, rigging, animation, project files, and exports. Do not replace it with opaque AI raster generation.

## 2. Problems to Solve

- Faces collapse into generic dots even when resolution supports more features.
- Hair appears as a flat mass without bangs, locks, highlights, or volume.
- Clothing is a flat region rather than a constructed garment.
- Materials share nearly identical shading.
- Limbs and garments merge because silhouettes, overlaps, and value separation are weak.
- Highlights/shadows are scattered pixels rather than deliberate clusters.
- High-detail settings add noise, not recognizable features.
- Larger canvases merely enlarge simple output; smaller canvases become cluttered.
- Different configurations still produce visually similar characters.

## 3. User Outcomes

Users can choose resolution and understand its detail limits; choose a detail preset with a meaningful visual effect; generate readable faces, layered hair, garment construction, and material shading; compare outputs at the same seed/pose/size; and animate or change views without flicker or detached pixels.

## 4. Detail Controls

### Presets

| Preset | Intended result |
|---|---|
| Minimal | Iconic silhouette, few colors, minimal interior marks |
| Classic | Clean retro sprite, deliberate clusters, limited ramps |
| Refined | Expressive face, layered hair, garment folds, material shading |
| Highly Detailed | More clusters, highlights, seams, accessories, richer materials |
| Showcase | Maximum detail appropriate to resolution, strict anti-noise checks |
| Custom | Independent advanced controls |

Presets must be resolution-aware: Showcase at 24×48 has a smaller budget than Showcase at 128×256.

### Independent dimensions

| Dimension | Controls |
|---|---|
| Silhouette | Shape subdivisions and contour articulation |
| Clusters | Cluster scale, edge cleanup, isolated-pixel tolerance |
| Palette | Colors per material ramp, hue shifts, value steps |
| Shading | Shadow/highlight bands, ambient occlusion, light direction |
| Texture | Material patterns and selective dithering |
| Face | Eye construction, brows, nose, mouth, expression, markings |
| Hair | Layer separation, strand groups, highlights, tips |
| Clothing | Collars, cuffs, seams, folds, pleats, trim, fasteners |
| Accessories | Shape segmentation, highlights, attachment details |
| Outline | Thickness, hue, selective contour |
| Decoration | Embroidery, motifs, runes, particles |

A resolution-aware pixel budget is calculated from canvas dimensions, character bounds, region size, preset, style, and output use. A feature renders only if it can remain recognizable; otherwise simplify or omit it rather than creating noise.

## 5. Resolution Tiers

| Tier | Example canvas | Expected treatment |
|---|---:|---|
| Micro | 16×16–24×24 | Iconic silhouette, simplified features |
| Tiny | 24×32–32×48 | Readable pose/outfit blocks, compact face |
| Standard | 48×64–64×96 | Distinct eyes/mouth, hair groups, garment forms |
| Detailed | 96×128–128×192 | Layered face, hair clusters, seams, folds |
| Showcase | 192×256+ | Fine decoration, nuanced materials, controlled texture |

Larger tiers reveal real detail, not mere enlargement. Smaller tiers preserve identity, silhouette, pose, and primary colors. Use pixel-art-aware downscaling and nearest-neighbor display scaling. Keep native-size preview and explain when a feature is simplified or omitted.

## 6. Rendering Requirements

### Silhouette and clusters
Build the silhouette before interior shading. Preserve useful negative space. Avoid accidental protrusions, gaps, and stray pixels. Prefer connected clusters with deliberate horizontal, vertical, and diagonal rhythm. Use selective outlines and consistent edge cadence. Preserve intentional single-pixel accents; do not indiscriminately delete them.

### Palette and lighting
Use coherent material ramps (base, shadow, deep shadow, highlight, optional specular). Apply controlled hue shifts and value separation. Define a global light direction and apply it consistently to every part. Use ambient occlusion at contact points such as bangs, collars, sleeves, belts, and armor overlaps. Avoid anti-aliased gradients and excessive internal outlines.

### Material language

| Material | Visual cues |
|---|---|
| Skin | Soft transitions, restrained highlights |
| Hair | Directional masses, grouped highlights, lock separation |
| Fabric | Broad folds, seams, hems |
| Knitwear | Stitch/rib cues only when resolution supports them |
| Silk | Narrow highlights, stronger value contrast |
| Leather | Firm contour, compact highlights, dark creases |
| Metal | Sharp value breaks, hard highlights, reflected light |
| Gold | Warm highlight ramp |
| Ice/crystal | Cool facets, selective bright pixels |
| Wood/stone | Restrained grain or broad patches; form first |
| Glass | Edge highlights, limited reflection cues |

Changing a material must change shading behavior, not just its label.

### Face, hair, clothing
- **Face:** distinguish head/jaw, hairline, eyes, brows, nose, mouth, expression, and optional markings when resolution allows. Eye styles differ in geometry and construction. Expressions change actual pixels. Features follow head geometry. Small faces simplify while retaining identity.
- **Hair:** separate back hair, main mass, bangs, side locks, and tied sections. Shade along volume; group highlights into locks; support straight, wavy, curly, braided, and coiled forms. Preserve eye clearance and anchors.
- **Clothing:** use garment-specific silhouettes and layers. Render collars, cuffs, hems, seams, pleats, folds, belts, fasteners, and armor boundaries when possible. Apply material-aware shading. Prioritize construction before decoration.

## 7. Styles and UI

Candidate styles: Classic 16-bit, Modern RPG, Cute/Chibi, Anime Pixel Illustration, Dark Fantasy, Cozy/Pastel, High-Contrast Arcade. Each defines palette/value rules, outline policy, cluster scale, shading, texture, facial grammar, materials, and resolution simplification. Styles must not overwrite identity, anatomy, custom colors, or locked values.

Main controls: resolution, detail preset, art style, shading, palette depth, texture density, outline, light direction, face detail, clothing detail, hair detail. Advanced controls may expose cluster scale, shadow/highlight bands, ambient occlusion, dithering, motif density, and per-region budgets.

Provide same-seed comparisons: preset, native/zoomed, silhouette/color, flat/shaded, materials, and front/side/back. Explain every control and its resolution limits.

## 8. Pipeline and Diagnostics

Pipeline: resolve configuration → compute pixel budget → build geometry → resolve layer/occlusion → assign semantic palette → apply lighting → refine clusters/contours → apply material texture → render focal details → validate → export.

Fixed seed/configuration must produce pixel-identical output. Repeated rendering must not compound shading. Rigging must not smooth pixels; baked detail stays aligned with its part; export dimensions are exact.

Diagnostics cover silhouette, cluster noise, palette/value separation, lighting, material distinction, face/hair readability, garment structure, density, animation flicker, and resolution limits. Classify findings as **Error**, **Warning**, or **Information**. Do not penalize intentional minimalism.

## 9. Acceptance Criteria

- [ ] Every preset visibly changes output where representable.
- [ ] Higher presets add useful features, not random noise.
- [ ] Larger tiers reveal detail; smaller tiers preserve identity.
- [ ] Face, hair, clothing, and materials are distinguishable at supported sizes.
- [ ] Light direction and outline settings measurably affect pixels.
- [ ] Texture does not damage silhouette or facial readability.
- [ ] Views and animation remain consistent.
- [ ] Fixed inputs produce identical output; repeated renders do not compound effects.
- [ ] Native dimensions, palette, transparency, rig anchors, timing, and metadata are preserved.
- [ ] Existing projects load; hand edits are not overwritten without explicit regeneration.
- [ ] Every visual control maps to a documented parameter and test, or a resolution exception.

## 10. Test Plan

- Unit-test preset mapping, pixel budgets, palette ramps, material differences, lighting, cluster refinement, resolution thresholds, and deterministic seeds.
- For each control, render a fixed baseline, change one value, rerender, and assert the expected region/property changes while unrelated regions remain stable. Pixel-difference count alone is insufficient.
- Maintain reviewed golden images for multiple presentations/body proportions, hairstyles, materials, styles, Micro/Standard/Detailed/Showcase tiers, views, and animation frames.
- Human-review at native size and 4×/8× nearest-neighbor zoom for readability, clusters, material distinction, noise, and flicker.

## 11. Delivery Plan

**P0 — Audit:** capture baseline outputs, map renderer modules, identify flat regions/noise/material collisions, establish golden images and performance baselines.

**P1 — Core quality:** resolution budgets, silhouettes, clusters, palette ramps, lighting, improved face/hair/clothing, deterministic diagnostics.

**P2 — Materials/styles:** distinct material and art-direction profiles, texture policy, presets, explainable controls.

**P3 — Consistency:** Micro/Tiny simplification, Showcase expansion, view/animation stability, comparison UI.

**P4 — Release:** regression coverage, performance profiling, docs, sample assets, compatibility/export tests.

## 12. Success Metrics and Definition of Done

Track visual-control test coverage, diagnostic pass rates, accidental isolated pixels, face readability by tier, material distinguishability, animation flicker, deterministic render rate, latency/memory, and human scores for readability and useful detail.

Done means presets have testable mappings; resolution budgets govern detail; high detail adds useful information without noise; low resolution preserves identity; all regions/views/frames remain coherent; diagnostics are actionable without penalizing minimalism; fixed inputs are deterministic; existing projects and hand edits are protected; and golden-image/performance checks pass.

**Core rule:** spend the pixel budget on readable form, identity, material, lighting, and intentional decoration. Fewer, better-organized clusters are preferable to more colors and scattered pixels.