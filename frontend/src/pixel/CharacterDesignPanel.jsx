import { useMemo } from "react";
import CharacterDetailPanel from "./CharacterDetailPanel";
import CharacterProfiles from "./CharacterProfiles";
import ParameterControls from "./ParameterControls";
import { parameterInfo, parameterStatus } from "./character-engine/contract.js";
import { detailResolution } from "./character-engine/detail.js";
import { resolveEffectiveConfig } from "./character-engine/profiles.js";
import { CHARACTER_DESIGN_SECTIONS } from "./character-engine/variation.js";
import { styleById } from "./generators/core/styles.js";

function schemaForSection(schema, section) {
  const definition = CHARACTER_DESIGN_SECTIONS.find((entry) => entry.id === section);
  if (!definition) return schema;
  if (definition.onlyColors)
    return schema.filter((descriptor) => descriptor.type === "color");
  const keys = new Set(definition.keys || []);
  return schema.filter((descriptor) => {
    if (keys.size && keys.has(descriptor.key)) return true;
    return definition.groups.includes(descriptor.group);
  });
}

export default function CharacterDesignPanel({
  schema,
  config,
  tier,
  section,
  onSectionChange,
  onChange,
  onStyle,
  onLock,
  onRandomize,
  onReset,
  onVariation,
  onRandomizeSection,
  onOpenLibrary,
  onApplyArchetype,
  onResetProfile,
  onResetSection,
}) {
  const active = CHARACTER_DESIGN_SECTIONS.find((entry) => entry.id === section) || CHARACTER_DESIGN_SECTIONS[0];
  const filtered = schemaForSection(schema, active.id);
  const locked = config.locked || [];
  const { effective, sources } = useMemo(
    () => resolveEffectiveConfig(config.params, {}, { direction: styleById(config.style).character, locked: config.locked }),
    [config.params, config.style, config.locked],
  );
  const resolution = detailResolution(config.width, config.height);
  // Raw sliders and drawn values are different things once a profile is active.
  // Showing both explains why a slider at 50 can look like 74.
  const describe = (descriptor) => {
    const { key } = descriptor;
    const info = parameterInfo(key);
    const status = parameterStatus(key, config.params, resolution);
    const conflicts = (info?.conflicts || []).map((id) => schema.find((entry) => entry.key === id)?.label || id);
    const hint = {
      title: [
        info?.description,
        info && (info.minResolution > 16 ? `Shows from ${info.minResolution}px height.` : "Works at every size."),
        conflicts.length ? `Can be covered by ${conflicts.join(" or ")}.` : "",
      ].filter(Boolean).join(" "),
      disabled: !status.active,
      note: status.reason,
    };
    const raw = Number(config.params[key]);
    const drawn = Number(effective[key]);
    if (sources[key] && Number.isFinite(drawn) && Math.abs(drawn - raw) >= (descriptor.step || 1) / 2) {
      hint.effective = descriptor.step < 1 ? drawn.toFixed(1) : Math.round(drawn);
      hint.sources = sources[key].map(({ source, delta }) => `${source} ${delta > 0 ? "+" : ""}${delta}`).join(", ");
    }
    return hint;
  };
  const lockedInSection = filtered.filter((descriptor) => locked.includes(descriptor.key)).length;
  return (
    <div className="pg-character-design">
      <div className="pg-design-heading">
        <div>
          <span className="pg-eyebrow">CHARACTER DESIGN STUDIO</span>
          <h3>{active.label}</h3>
        </div>
        <button
          type="button"
          className="pg-library-open"
          onClick={onOpenLibrary}
          title="Browse 110 original starter characters"
        >
          ▤ Library
        </button>
      </div>
      <div className="pg-design-sections" role="tablist" aria-label="Character design sections">
        {CHARACTER_DESIGN_SECTIONS.map((entry) => (
          <button
            key={entry.id}
            type="button"
            role="tab"
            aria-selected={active.id === entry.id}
            className={active.id === entry.id ? "active" : ""}
            onClick={() => onSectionChange(entry.id)}
          >
            <span aria-hidden="true">{entry.icon}</span>
            {entry.label}
          </button>
        ))}
      </div>
      <div className="pg-design-tools">
        <button
          type="button"
          className="pg-section-roll"
          onClick={() => onRandomizeSection(active.id)}
          title={`Randomize unlocked ${active.label.toLowerCase()} parameters without changing the seed`}
        >
          ⚄ Regenerate {active.label.toLowerCase()}
        </button>
        <span>
          {lockedInSection
            ? `${lockedInSection} locked here · ${locked.length} total`
            : `${locked.length} locked parameter${locked.length === 1 ? "" : "s"}`}
        </span>
      </div>
      <div className="pg-reset-row">
        {active.id === "anatomy" && (
          <button
            type="button"
            onClick={onResetProfile}
            title="Return the anatomy sliders to the proportion preset. Face, hair and clothing stay."
          >
            ↺ Reset to profile
          </button>
        )}
        <button
          type="button"
          onClick={() => onResetSection(filtered.map((descriptor) => descriptor.key), active.label)}
          title={`Return every unlocked ${active.label.toLowerCase()} parameter to this template's defaults`}
        >
          ↺ Reset {active.label.toLowerCase()}
        </button>
      </div>
      {(active.id === "identity" || active.id === "anatomy") && (
        <CharacterProfiles config={config} onChange={onChange} />
      )}
      {active.id === "style" && (
        <CharacterDetailPanel config={config} onChange={onChange} onStyle={onStyle} />
      )}
      {active.id === "identity" && (
        <div className="pg-archetype-row">
          <span>Archetype is a starting point, never a restriction.</span>
          <button
            type="button"
            onClick={() => onApplyArchetype(config.params.archetype)}
            title="Reload this archetype's original defaults while keeping the canvas, palette and seed"
          >
            ↺ Apply archetype defaults
          </button>
        </div>
      )}
      {active.id === "colors" && (
        <p className="pg-small">
          Color controls are grouped here for coordinated palettes. Each color
          has its own lock and randomize button; hair highlights, cloth trim and
          metal are rendered from these values.
        </p>
      )}
      <ParameterControls
        schema={filtered}
        values={config.params}
        locked={locked}
        variations={config.variations}
        onChange={onChange}
        onLock={onLock}
        onRandomize={onRandomize}
        onReset={onReset}
        onVariation={onVariation}
        tier={tier}
        describe={describe}
      />
      <div className="pg-component-actions">
        <span>Quick component rolls</span>
        <div>
          {["face", "eyes", "hair", "outfit", "accessories", "colors"].map((component) => (
            <button
              key={component}
              type="button"
              onClick={() => onRandomizeSection(component)}
              title={`Randomize unlocked ${component} parameters`}
            >
              ⚄ {component}
            </button>
          ))}
        </div>
      </div>
      <p className="pg-small">
        Lock a parameter with ○ to keep it through every roll. Section rolls
        never change the master seed, so anatomy, face and clothing remain
        reproducible.
      </p>
    </div>
  );
}