import ParameterControls from "./ParameterControls";
import { CHARACTER_DESIGN_SECTIONS } from "./character-engine/variation.js";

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
  onLock,
  onRandomize,
  onReset,
  onVariation,
  onRandomizeSection,
  onOpenLibrary,
  onApplyArchetype,
}) {
  const active = CHARACTER_DESIGN_SECTIONS.find((entry) => entry.id === section) || CHARACTER_DESIGN_SECTIONS[0];
  const filtered = schemaForSection(schema, active.id);
  const locked = config.locked || [];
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