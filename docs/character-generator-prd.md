# PRD: Character Generator Configuration & Visual Fidelity

**Status:** Proposed  
**Product:** GenshinWallGen — Pixel Studio / Character Design Studio  
**Primary area:** `frontend/src/pixel/generators/characters/` and `frontend/src/pixel/character-engine/`  
**Document owner:** Product / Engineering  
**Priority:** P0 — correctness and visible parameter behavior

## 1. Executive summary

The Character Design Studio exposes a large number of character controls, but the visible output does not consistently communicate the differences those controls promise. The clearest reported example is gender presentation: changing the character gender/presentation setting can produce sprites that look almost identical. A configuration control is not complete merely because it appears in the UI, is stored in a config object, or slightly changes an internal number. It must have a traceable and measurable effect on the generated pixels, geometry, rig, or metadata.

This project will make the generator configuration **semantically correct, visually observable, internally consistent, deterministic, and testable**. It will audit every exposed parameter, fix the presentation pipeline, establish explicit design profiles, and add automated tests that compare generated output—not just config values.

The target is not to enforce stereotypical gender designs. Gender presentation is an editable visual-design input, not a biological claim or a hard-coded outfit/hairstyle assignment. Users must retain control over every feature, including the ability to create masculine characters with long hair, feminine characters with broad builds, androgynous characters, and any combination they choose.

## 2. Problem statement

Current architecture already contains a structured character pipeline, including identity, proportions, face, hair, clothing, archetypes, rigging, quality checks, and variation. However, several risks remain:

1. **Weak visual separation:** presentation presets can apply small numeric nudges that disappear after rounding, clamping, low-resolution rasterization, or later pipeline stages.
2. **Unclear control semantics:** a UI control may be displayed and persisted without a strong, direct relationship to generated geometry or pixels.
3. **Preset collisions:** different archetypes or presentation values may resolve to nearly identical effective configurations.
4. **Hidden overrides:** derived values, preset application, normalization, or generation order can overwrite a user's chosen values.
5. **Inconsistent anatomy:** changing body shape can leave clothing, joints, pivots, or accessory anchors misaligned.
6. **Insufficient regression coverage:** tests can pass while two visually different configurations still render the same sprite.
7. **Resolution sensitivity:** a parameter may technically change a float but have no visible effect at 16×16, 32×32, or other practical output sizes.

### User impact

Users cannot reliably predict what a setting will do. They lose trust in the generator, spend time repeatedly rolling or manually editing sprites, and cannot use the controls as a dependable character-design workflow.

## 3. Product goals

- Make every visible configuration control either produce a meaningful result or be clearly labelled as metadata/non-rendering.
- Make presentation and body-profile changes visually recognizable at common pixel-art resolutions.
- Keep anatomy, clothing, hair, accessories, rig anchors, and alternate views coherent after every configuration change.
- Preserve user agency: profiles are starting points, never restrictions.
- Make generation reproducible from the same versioned config and seed.
- Provide visual regression tests and a parameter-effect coverage report.
- Keep generated characters editable in the existing Pixel Studio project, rig, animation, and export workflows.

## 4. Non-goals

- Do not infer a person's gender identity from appearance or reference images.
- Do not impose one canonical masculine or feminine body, face, hairstyle, or outfit.
- Do not replace the deterministic pixel renderer with an image-generation API.
- Do not reproduce copyrighted Genshin Impact characters or third-party character art.
- Do not promise anatomically realistic human simulation; the goal is readable, intentional anime/pixel-art design.
- Do not break existing `.pixel.json` projects, saved projects, or character-definition exports.

## 5. Core product principles

### 5.1 Controls must have observable effects

Every parameter must be classified as one of:

- **Direct visual:** changes pixels, geometry, palette, pose, animation, or rig structure.
- **Derived visual:** changes a shared upstream value that affects multiple downstream components.
- **Generation behavior:** changes seed, variation, caching, or generation behavior without necessarily being visible as a standalone feature.
- **Metadata only:** stored/exported for description or compatibility, but does not change rendering.

Metadata-only controls must be explicitly labelled and must not be presented as visual customization.

### 5.2 No fake differentiation

A setting must not be considered implemented because it changes a config number by 1–2 units if the renderer quantizes the result to the same pixels. The engine must measure the final output at supported resolutions and use resolution-aware thresholds or discrete shape choices where needed.

### 5.3 Preserve explicit user choices

Applying a profile should initialize a coherent set of values. After that, individual controls must remain authoritative. Re-generating, changing resolution, changing view, or changing an unrelated section must not silently re-apply profile defaults over user edits.

### 5.4 Deterministic output

Same generator version + normalized configuration + seed + resolution + view must produce the same output. Randomization must only affect the selected unlocked parameter groups.

## 6. Functional requirements

### FR-1. Configuration inventory and parameter contract

Create a machine-readable parameter contract (or equivalent typed metadata) for all character schema fields.

Each parameter must define:

- Stable key and schema version.
- User-facing label, group, tier, valid range/options, and default.
- Semantic description and expected visual effect.
- Pipeline owner: identity, anatomy, face, hair, clothing, accessories, style, pose, or animation.
- Whether it is direct, derived, behavior-only, or metadata-only.
- Dependencies and conflicts with other parameters.
- Whether it affects the front, side, back, animation, rig, or export.
- Minimum supported resolution where the effect is expected to be visible.

**Acceptance criteria**
- Every key in the character schema is accounted for exactly once.
- No UI control is silently ignored by the generation pipeline.
- No renderer input is undocumented.
- Unknown or invalid values are normalized with a visible, testable fallback rather than silently producing malformed output.

### FR-2. Presentation profiles with real visual differentiation

Rework `genderPresentation` and `presentationStrength` so they control a coordinated, coherent visual profile rather than a few weak nudges.

Supported presentation options remain: feminine, masculine, neutral, androgynous, and nonbinary. These are **presentation profiles**, not restrictions. A profile may influence:

- **Silhouette:** shoulder slope and width, torso/chest contour, waist transition, hip contour, neck thickness, limb taper, and overall build balance.
- **Face:** jaw/chin contour, cheek shape, brow geometry, eye shape/tilt/spacing, and other style-appropriate facial cues.
- **Body proportions:** torso/leg balance, arm and hand scale, neck-to-shoulder transition, and posture defaults.
- **Optional styling suggestions:** hair and wardrobe defaults may be offered as profile presets, but must not be forced by changing presentation.
- **Rig layout:** anchors and pivots must follow the resulting anatomy.

Use profile-specific parameter bundles with sensible defaults and a tunable strength. Do not implement this as a single global multiplier over a handful of sliders. Each profile should produce a recognizable, coherent shape at common resolutions while retaining overlap and customization freedom.

At 0 strength, the presentation profile must not modify anatomy or face values. At 100 strength, its profile deltas should be clearly visible without producing broken anatomy. At intermediate strengths, interpolation should be stable and monotonic.

**Acceptance criteria**
- With identical seed, archetype, palette, art style, resolution, and all other inputs, changing presentation from feminine to masculine produces a visibly different silhouette and at least one additional face/anatomy feature.
- Neutral and androgynous/nonbinary profiles have intentional, distinct behavior rather than all falling through to the same generic defaults.
- A profile change does not automatically change hairstyle, clothing, skin tone, or other unrelated user-selected details.
- Strength 0 is a true no-op; strength 50 is intermediate; strength 100 is clearly differentiated.
- User overrides survive regeneration and resolution changes.
- Differences are visible in rendered output, not only in serialized configuration.

### FR-3. Explicit body-frame profiles

Body build options (slim, average, stocky, athletic, muscular, custom) must be implemented as coordinated anatomy profiles.

Each profile should define a consistent relationship between shoulders, chest, waist, hips, arms, legs, muscle/softness, neck, and stance. Custom must preserve the user's manual values and must not re-apply automatic deltas.

**Acceptance criteria**
- Every body-frame option produces a distinct, testable silhouette at 64×64 and 128×128.
- Athletic and muscular are distinguishable from each other and from stocky.
- Switching to custom does not unexpectedly reset the current shape.
- Clothing and rig anchors remain attached and do not expose gaps or detached limbs.

### FR-4. Anatomy propagation

All anatomy changes must flow through one canonical body-layout representation.

- Recalculate torso, shoulder, waist, hip, limb, hand, foot, neck, and head anchors once.
- Derive clothing contours and sleeve/leg dimensions from the same layout.
- Derive rig joints, pivots, attachment positions, and pose constraints from the updated layout.
- Recompute hair/head attachments when head or neck dimensions change.
- Avoid independent, duplicated geometry calculations in body, clothing, and rig modules.

**Acceptance criteria**
- No detached sleeves, floating hands, disconnected legs, or accessory-anchor drift in the supported test matrix.
- Front, side, and back views use the same normalized anatomy inputs and coherent proportions.
- Rigging and animation remain valid after extreme-but-valid anatomy settings.

### FR-5. Face feature fidelity

Face controls must map to explicit pixel geometry. This includes face shape, jaw width, chin length, cheek fullness, eye style/shape/size/spacing/tilt, iris and pupil settings, eyebrows, nose, mouth, expression, ears, markings, and makeup.

- Distinguish discrete styles with different pixel masks or construction rules, not only color tweaks.
- Ensure facial features remain legible at low resolutions.
- Define graceful simplification for features that cannot fit at a given canvas size.
- Keep asymmetry deterministic and seed-based.

**Acceptance criteria**
- Each discrete face option has a visual test or a documented reason for sharing a renderer path.
- Changing a feature changes the appropriate region, not unrelated anatomy.
- No eye, eyebrow, nose, or mouth is clipped or misplaced across supported head shapes.

### FR-6. Hair and clothing fidelity

Hair and wardrobe selectors must change actual silhouettes, construction, or details.

- Hair families must have distinguishable masks: buzz, bob, layered, wolf cut, long, ponytail, twin tails, braids, curls, afro, bun, undercut, and other supported options.
- Length, volume, thickness, texture, bangs, side locks, back hair, ahoge, accessories, and facial hair must be applied consistently.
- Clothing families must have different garment construction: shirt, sailor uniform, sweater, dress, armor, robe, hoodie, coat, overalls, jacket, tunic, vest, blazer, tracksuit, yukata, suit, and other supported options.
- Sleeve, collar, fit, material, pattern, outerwear, footwear, gloves, socks, armor, and trim must affect the correct garment component.
- Incompatible combinations should be resolved predictably and surfaced in the quality report where appropriate.

**Acceptance criteria**
- No two distinct style options are implemented as aliases unless the UI explicitly communicates that they are variants of the same family.
- Hair and clothing geometry remains aligned after anatomy changes.
- Hair accessories, headwear, weapons, wings, tails, and auras use stable attachment points and do not disappear silently.

### FR-7. Archetypes and starter configurations

Archetypes and starter-library entries must be real, complete starting configurations—not just different labels.

- Audit all 44 archetypes and 110 starter designs for distinct effective configuration and rendered output.
- Archetypes should intentionally define identity, anatomy, face, hair, wardrobe, accessories, and palette where appropriate.
- Starter entries must have stable IDs, metadata, and valid versioned definitions.
- Avoid making all archetypes differ only by colors or names.

**Acceptance criteria**
- Every archetype has a meaningful design rationale and a visual fixture.
- Duplicate or near-duplicate presets are either differentiated or consolidated.
- Loading a starter opens the expected complete editable configuration.

### FR-8. Randomization, locks, and variation

- Complete roll changes the master seed and may change all unlocked design sections.
- Section roll changes only that section.
- Per-parameter roll changes only that parameter and its documented dependent geometry.
- Locked values never change.
- Variation ranges are respected.
- Randomization must not cause a different presentation profile to be applied implicitly.
- Compare selected must report actual effective configuration differences; visual preview should be available side by side.

**Acceptance criteria**
- Automated tests prove that locked values and unrelated sections remain unchanged.
- Same seed and same config reproduce identical output.
- A section roll does not mutate another section's effective values.
- Breed operations preserve valid schema and do not violate locks.

### FR-9. Preview and configuration feedback

Improve the design panel so users can understand what a control changes.

- Show a compact profile preview or silhouette thumbnail for presentation and body-frame selection.
- Show a live before/after comparison when changing presentation or body frame.
- Display the effective values after profile application, not only the raw user inputs.
- Add a reset-to-profile action that is distinct from reset-all.
- Indicate when a control is resolution-limited or overridden by a dependency.
- Keep advanced controls available without making the basic workflow overwhelming.

**Acceptance criteria**
- Users can compare two profiles without losing current edits.
- The preview updates after a relevant change and does not require a full page reload.
- The UI makes it clear which settings are profile defaults and which are user overrides.

### FR-10. Quality report

Extend the quality report to include configuration integrity and visual-effect checks:

- Schema completeness and invalid values.
- Parameter-to-renderer mapping coverage.
- Anatomy consistency and rig attachment integrity.
- Face feature visibility at selected resolution.
- Silhouette differentiation for profile presets.
- Clipping, overlap, disconnected pixels, and palette readability.
- Resolution-specific simplification warnings.

Do not claim that heuristic scores objectively measure artistic quality. Keep structural failures separate from subjective style guidance.

## 7. UX requirements

1. Keep the existing Identity, Anatomy, Face, Hair, Clothing, Accessories, Colors, Style, Pose, and Animation organization unless usability testing shows a better structure.
2. Put presentation and body-frame controls near the top of the basic workflow.
3. Use visual swatches/silhouette thumbnails where the difference is primarily visual.
4. Provide a clear distinction between **Apply profile**, **Reset section**, **Roll section**, and **Complete roll**.
5. Preserve locks and custom values when navigating between sections.
6. Make the selected profile and strength visible in the preview.
7. Ensure keyboard, touch, and narrow-screen interaction remains supported.

## 8. Technical design direction

### 8.1 Pipeline stages

Adopt or document a predictable order:

1. Load schema defaults and selected archetype/starter config.
2. Normalize and validate raw user configuration.
3. Resolve explicit profile defaults only when the user applies/selects a profile.
4. Apply profile deltas to a derived/effective configuration without mutating raw user input.
5. Resolve anatomy into a canonical layout.
6. Generate face, hair, body, clothing, accessories, and rig from that layout.
7. Render at the requested native resolution.
8. Run structural and visual-effect validation.
9. Store the raw config, effective config, seed, generator version, and quality report in the versioned character definition.

The distinction between raw config and effective config is important: derived profile values must not overwrite user intent or compound every time generation runs.

### 8.2 Avoid cumulative profile deltas

Current-style adjustment helpers that nudge values in place can compound when called more than once or when a normalized config is re-used. Profile resolution must be pure and idempotent:

`resolveEffectiveConfig(rawConfig, profile, strength) -> effectiveConfig`

Calling it twice with the same inputs must return the same result. Applying a profile must never add its deltas repeatedly to already-derived values.

### 8.3 Parameter effect coverage

Build a test helper that:
- Generates a baseline sprite with a fixed seed.
- Changes one parameter to a valid alternate value.
- Generates a second sprite under identical conditions.
- Compares pixel masks, bounding boxes, component masks, palette usage, rig metadata, or animation output depending on the parameter's contract.
- Fails when a parameter marked visual has no measurable effect.
- Allows explicit exceptions for resolution-limited features with documented thresholds.

Use semantic region comparisons where possible (head, hair, torso, arms, legs, accessories) so unrelated changes are detected.

### 8.4 Versioning and compatibility

- Keep existing character definition and project readers backward-compatible.
- Add a schema/generator version when effective-config semantics change.
- Existing saved projects must render as saved unless the user explicitly upgrades/regenerates them.
- New exports should include enough information to reproduce the design.
- Add migration tests for old character definitions and starter configs.

## 9. Test strategy and acceptance gates

### Unit tests
- Profile resolution at strength 0, 25, 50, 75, and 100.
- Idempotency and non-mutation of raw config.
- Body-frame and anatomy calculations.
- Parameter dependencies and conflict resolution.
- Locks, variation ranges, seed determinism, and section isolation.
- Schema completeness and invalid-value handling.

### Visual regression tests
Create paired fixtures for:
- Feminine / masculine / neutral / androgynous / nonbinary presentation.
- Presentation strength 0 / 50 / 100.
- Slim / average / stocky / athletic / muscular body frame.
- Child / teen / young adult / adult / elder appearance profiles.
- Chibi / anime RPG / standard anime / tall anime proportions.
- Face shape and eye-style families.
- Short / medium / long and tied/curly/braided hair families.
- Representative clothing families and accessories.
- Front / side / back views.
- Low (32×32), standard (64×64), and high (128×128) resolutions.

Fixtures must use controlled seeds and stable configs. Intentional visual changes require explicit fixture updates and review. Pixel diffs should be supplemented by silhouette and semantic-region metrics to avoid false confidence from tiny color-only changes.

### Integration tests
- Generate a character, open it as a Pixel Studio project, edit a part, pose it, animate it, save/reopen it, and export PNG/project/sprite sheet.
- Verify rig and attachment validity after profile changes.
- Verify worker cancellation and progress behavior.
- Verify definition export/import round trips.

### Release gates
A release is blocked if:
- Any exposed visual control has no verified effect or documented resolution exception.
- Presentation profiles render indistinguishably under the controlled acceptance fixture.
- Profile application compounds or overwrites user edits.
- Anatomy changes break rig or garment attachments.
- Existing project/definition compatibility tests fail.
- Visual fixtures change without an explained and reviewed baseline update.

## 10. Success metrics

- **100%** of character schema fields have a documented effect contract.
- **100%** of visual controls have automated effect coverage or an explicit, tested resolution exception.
- **0** silent no-op controls in the character studio.
- **0** unintended mutations to locked or unrelated parameters during randomization.
- **100%** deterministic output for fixed config/seed/version/resolution/view.
- Presentation profiles are distinguishable in silhouette metrics and reviewed visual fixtures at 64×64 and 128×128.
- No regression in project load/save, rigging, animation, or export workflows.

## 11. Delivery phases

### Phase 0 — Audit and baseline
- Inventory all schema fields, UI controls, defaults, and generator reads.
- Trace each parameter from UI → normalized config → effective config → generator → renderer.
- Generate baseline visual matrix and identify dead, overwritten, or imperceptible controls.
- Document current behavior and regressions before changing output.

### Phase 1 — Presentation and body-profile correctness (P0)
- Implement pure profile resolution and strength semantics.
- Make presentation and body-frame presets produce coordinated geometry.
- Ensure explicit user values and custom mode are preserved.
- Add paired visual fixtures and deterministic tests.

### Phase 2 — Full parameter fidelity (P1)
- Audit face, hair, clothing, accessory, style, pose, and animation parameters.
- Fix ignored, aliased, clamped, or overwritten controls.
- Consolidate anatomy calculations and attachment anchors.
- Add parameter-effect coverage.

### Phase 3 — Archetypes and UX (P1)
- Audit archetypes and starter library for meaningful differences.
- Add profile previews, before/after compare, effective-value feedback, and quality warnings.
- Improve compare/breed behavior and randomization isolation.

### Phase 4 — Compatibility and release hardening (P0)
- Verify legacy definitions and saved projects.
- Run frontend test, lint, build, and visual fixture suites.
- Update Pixel Studio documentation and migration notes.
- Release only after all acceptance gates pass.

## 12. Definition of done

The work is complete only when a user can select two different presentation profiles with the same seed and settings and immediately see a meaningful, coherent difference in the generated character; can adjust the strength and observe a predictable change; can freely override individual features; and can trust that every other exposed generator setting actually controls the output it describes.

A change to the config object alone is not completion. The rendered character, rig, project data, and tests must all agree.
