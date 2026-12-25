import { useState } from "react";
import { groupedSchema } from "./generators/core/parameters.js";
import { normalizeStops } from "./generators/background/gradients.js";

function StopEditor({ value, onChange }) {
  const stops = normalizeStops(value);
  const update = (next) => onChange(normalizeStops(next));
  return (
    <div className="pg-stops" role="group" aria-label="Gradient color stops">
      {stops.map((stop, index) => (
        <div className="pg-stop-row" key={`${index}-${stop.position}`}>
          <input
            type="color"
            aria-label={`Stop ${index + 1} color`}
            value={stop.color}
            onChange={(e) =>
              update(
                stops.map((entry, i) =>
                  i === index ? { ...entry, color: e.target.value } : entry,
                ),
              )
            }
          />
          <label>
            Pos
            <input
              type="number"
              min={0}
              max={1}
              step={0.01}
              value={stop.position}
              onChange={(e) =>
                update(
                  stops.map((entry, i) =>
                    i === index
                      ? { ...entry, position: Number(e.target.value) }
                      : entry,
                  ),
                )
              }
            />
          </label>
          <label>
            Alpha
            <input
              type="number"
              min={0}
              max={100}
              value={Math.round(stop.opacity * 100)}
              onChange={(e) =>
                update(
                  stops.map((entry, i) =>
                    i === index
                      ? { ...entry, opacity: Number(e.target.value) }
                      : entry,
                  ),
                )
              }
            />
          </label>
          <button
            type="button"
            aria-label={`Move stop ${index + 1} earlier`}
            disabled={index === 0}
            onClick={() => {
              const next = [...stops];
              [next[index - 1], next[index]] = [next[index], next[index - 1]];
              update(next);
            }}
          >
            ↑
          </button>
          <button
            type="button"
            aria-label={`Move stop ${index + 1} later`}
            disabled={index === stops.length - 1}
            onClick={() => {
              const next = [...stops];
              [next[index + 1], next[index]] = [next[index], next[index + 1]];
              update(next);
            }}
          >
            ↓
          </button>
          <button
            type="button"
            aria-label={`Duplicate stop ${index + 1}`}
            onClick={() =>
              update([
                ...stops,
                {
                  ...stop,
                  position: Math.min(1, stop.position + 0.05),
                },
              ].sort((a, b) => a.position - b.position))
            }
          >
            ⧉
          </button>
          <button
            type="button"
            aria-label={`Remove stop ${index + 1}`}
            disabled={stops.length <= 2}
            onClick={() => update(stops.filter((_, i) => i !== index))}
          >
            ×
          </button>
        </div>
      ))}
      <button
        type="button"
        className="pg-add-stop"
        onClick={() => {
          const last = stops.at(-1);
          update([
            ...stops,
            {
              position: Math.min(1, (last.position + 0.35) % 1),
              color: last.color,
              opacity: 1,
            },
          ]);
        }}
      >
        ＋ Add stop
      </button>
    </div>
  );
}

function VariationEditor({ descriptor, range, onChange }) {
  if (!descriptor || !["range", "number"].includes(descriptor.type)) return null;
  const value = range || {
    min: descriptor.min ?? 0,
    max: descriptor.max ?? 100,
  };
  return (
    <div className="pg-variation">
      <span>Variation range</span>
      <input
        aria-label="Variation minimum"
        type="number"
        step={descriptor.step || 1}
        value={value.min}
        onChange={(e) => onChange({ ...value, min: Number(e.target.value) })}
      />
      <span>–</span>
      <input
        aria-label="Variation maximum"
        type="number"
        step={descriptor.step || 1}
        value={value.max}
        onChange={(e) => onChange({ ...value, max: Number(e.target.value) })}
      />
    </div>
  );
}

export default function ParameterControls({
  schema,
  values,
  locked = [],
  variations = {},
  onChange,
  onLock,
  onRandomize,
  onReset,
  onVariation,
  tier = "basic",
  // Optional per-parameter hints: { title, disabled, note, effective, sources }.
  describe = null,
}) {
  const [expandedVariation, setExpandedVariation] = useState(null);
  const [explained, setExplained] = useState(null);
  const groups = groupedSchema(schema, tier);
  const lockSet = new Set(locked);
  return (
    <div className="pg-parameters">
      {groups.map((group, groupIndex) => (
        <details
          className="pg-param-group"
          key={group.name}
          open={groupIndex < 2 || group.parameters.some((p) => lockSet.has(p.key))}
        >
          <summary>
            <span>{group.name}</span>
            <small>{group.parameters.length}</small>
          </summary>
          {group.parameters.map((descriptor) => {
            const value = values[descriptor.key];
            const locked = lockSet.has(descriptor.key);
            const hint = describe?.(descriptor) || {};
            const disabled = !!hint.disabled;
            return (
              <div
                className={`pg-param ${locked ? "locked" : ""} ${disabled ? "inactive" : ""}`}
                data-parameter={descriptor.key}
                key={descriptor.key}
              >
                <div className="pg-param-label">
                  {hint.title ? (
                    <button
                      type="button"
                      className="pg-param-name"
                      title={hint.title}
                      aria-expanded={explained === descriptor.key}
                      onClick={() => setExplained(explained === descriptor.key ? null : descriptor.key)}
                    >
                      {descriptor.label}
                    </button>
                  ) : (
                    <span title={descriptor.help || ""}>{descriptor.label}</span>
                  )}
                  <div className="pg-param-actions">
                    <button
                      type="button"
                      className={locked ? "active" : ""}
                      aria-pressed={locked}
                      title={locked ? "Unlock parameter" : "Lock parameter"}
                      onClick={() => onLock(descriptor.key)}
                    >
                      {locked ? "●" : "○"}
                    </button>
                    <button
                      type="button"
                      title="Randomize this parameter"
                      disabled={disabled}
                      onClick={() => onRandomize(descriptor.key)}
                    >
                      ⚄
                    </button>
                    {["range", "number"].includes(descriptor.type) && (
                      <button
                        type="button"
                        className={expandedVariation === descriptor.key ? "active" : ""}
                        title="Configure variation range"
                        onClick={() =>
                          setExpandedVariation(
                            expandedVariation === descriptor.key ? null : descriptor.key,
                          )
                        }
                      >
                        ↔
                      </button>
                    )}
                    <button
                      type="button"
                      title="Reset to default"
                      onClick={() => onReset(descriptor.key)}
                    >
                      ↺
                    </button>
                  </div>
                </div>
                {hint.title && explained === descriptor.key && <p className="pg-param-help">{hint.title}</p>}
                {descriptor.type === "range" && (
                  <div className="pg-range-row">
                    <input
                      type="range"
                      disabled={disabled}
                      min={descriptor.min}
                      max={descriptor.max}
                      step={descriptor.step}
                      value={value ?? descriptor.default}
                      onChange={(e) =>
                        onChange(descriptor.key, Number(e.target.value))
                      }
                      aria-label={descriptor.label}
                    />
                    <input
                      type="number"
                      className="pg-number"
                      disabled={disabled}
                      min={descriptor.min}
                      max={descriptor.max}
                      step={descriptor.step}
                      value={value ?? descriptor.default}
                      onChange={(e) =>
                        onChange(descriptor.key, Number(e.target.value))
                      }
                      aria-label={`${descriptor.label} value`}
                    />
                    {descriptor.unit && <small>{descriptor.unit}</small>}
                  </div>
                )}
                {descriptor.type === "number" && (
                  <input
                    type="number"
                    disabled={disabled}
                    min={descriptor.min}
                    max={descriptor.max}
                    step={descriptor.step}
                    value={value ?? descriptor.default}
                    onChange={(e) => onChange(descriptor.key, Number(e.target.value))}
                    aria-label={descriptor.label}
                  />
                )}
                {descriptor.type === "select" && (
                  <select
                    disabled={disabled}
                    value={value ?? descriptor.default}
                    onChange={(e) => onChange(descriptor.key, e.target.value)}
                    aria-label={descriptor.label}
                  >
                    {descriptor.options.filter((option) => !descriptor.aliases?.[option] || option === value).map((option) => (
                      <option key={option} value={option}>
                        {descriptor.aliases?.[option] ? `${option} (same as ${descriptor.aliases[option]})` : option}
                      </option>
                    ))}
                  </select>
                )}
                {descriptor.type === "boolean" && (
                  <label className="pg-check">
                    <input
                      type="checkbox"
                      disabled={disabled}
                      checked={!!value}
                      onChange={(e) => onChange(descriptor.key, e.target.checked)}
                    />
                    {value ? "On" : "Off"}
                  </label>
                )}
                {descriptor.type === "color" && (
                  <div className="pg-color-row">
                    <input
                      type="color"
                      disabled={disabled}
                      value={value || descriptor.default}
                      onChange={(e) => onChange(descriptor.key, e.target.value)}
                      aria-label={descriptor.label}
                    />
                    <code>{value || descriptor.default}</code>
                  </div>
                )}
                {descriptor.type === "text" && (
                  <input
                    type="text"
                    value={value ?? descriptor.default}
                    onChange={(e) => onChange(descriptor.key, e.target.value)}
                    aria-label={descriptor.label}
                  />
                )}
                {descriptor.type === "stops" && (
                  <StopEditor
                    value={value || []}
                    onChange={(stops) => onChange(descriptor.key, stops)}
                  />
                )}
                {hint.effective !== undefined && (
                  <p className="pg-param-effective" title={hint.sources}>
                    Drawn as <strong>{hint.effective}</strong> <span>{hint.sources}</span>
                  </p>
                )}
                {hint.note && <p className="pg-param-note">{hint.note}</p>}
                {expandedVariation === descriptor.key && (
                  <VariationEditor
                    descriptor={descriptor}
                    range={variations[descriptor.key]}
                    onChange={(range) =>
                      onVariation(descriptor.key, range)
                    }
                  />
                )}
              </div>
            );
          })}
        </details>
      ))}
    </div>
  );
}