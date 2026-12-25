import { useMemo, useState } from "react";
import CharacterPreview from "./CharacterPreview";
import { figureArea, useCharacterPreviews } from "./characterPreviews.js";
import { CHARACTER_COMPARISONS, samePictures } from "./character-engine/comparisons.js";

// Tall enough to judge, small enough for several figures in a row.
const DISPLAY_HEIGHT = 256;
const naturalScale = (area) => Math.max(1, Math.floor(DISPLAY_HEIGHT / area.height));

function ComparisonGrid({ comparison, config, locked, onApply }) {
  const { width, height } = config;
  const cells = useMemo(() => comparison.cells({ width, height }), [comparison, width, height]);
  const { images, pending } = useCharacterPreviews(config, cells);
  const active = comparison.active?.(config);
  // Figures drawn on the same canvas share one frame; other sizes get their own.
  const shared = useMemo(() => figureArea(cells.filter((cell) => !cell.height).map((cell) => images[cell.id])), [cells, images]);
  // One note reserves its line in every cell, so all figures stand level.
  const noted = cells.some((cell) => cell.note);
  const twins = useMemo(() => samePictures(cells, images), [cells, images]);
  const twinned = Object.keys(twins).length > 0;
  const areaFor = (cell, image) => (cell.crop === "head" ? image.head : cell.height ? figureArea([image], 1) : shared);
  return (
    <>
      <p className="pg-small">{comparison.help}</p>
      <div className="pg-compare-grid" aria-busy={pending}>
        {cells.map((cell) => {
          const image = images[cell.id];
          const area = image && areaFor(cell, image);
          const blocked = Object.keys(cell.apply?.params || {}).some((key) => locked.includes(key));
          return (
            <figure key={cell.id} className={active === cell.id ? "active" : ""}>
              <div className="pg-compare-image">
                {image ? (
                  <CharacterPreview
                    image={image}
                    mode={cell.mode}
                    crop={area}
                    scale={cell.scale || naturalScale(area || image)}
                    label={`${comparison.label}: ${cell.label}`}
                  />
                ) : (
                  <span>{image === null ? "Not available" : "Drawing…"}</span>
                )}
              </div>
              <figcaption>
                <strong>{cell.label}</strong>
                {noted && <small>{cell.note || "\u00a0"}</small>}
                {twinned && <small className="pg-compare-twin">{twins[cell.id] ? `Looks the same as ${twins[cell.id]} here` : "\u00a0"}</small>}
              </figcaption>
              {cell.apply &&
                (active === cell.id ? (
                  <span className="pg-compare-current">In use</span>
                ) : (
                  <button type="button" disabled={blocked} title={blocked ? "This parameter is locked" : undefined} onClick={() => onApply(cell.apply)}>
                    Use {cell.label}
                  </button>
                ))}
            </figure>
          );
        })}
      </div>
    </>
  );
}

// Same seed, same pose, one difference at a time. Nothing is drawn until the
// panel is opened.
export default function CharacterCompare({ config, onApply }) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(CHARACTER_COMPARISONS[0].id);
  const comparison = CHARACTER_COMPARISONS.find((entry) => entry.id === selected);
  return (
    <details className="pg-compare" open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>Compare this character</summary>
      {open && (
        <>
          <div className="pg-compare-tabs" role="tablist" aria-label="Comparisons">
            {CHARACTER_COMPARISONS.map((entry) => (
              <button
                key={entry.id}
                type="button"
                role="tab"
                aria-selected={entry.id === selected}
                className={entry.id === selected ? "active" : ""}
                onClick={() => setSelected(entry.id)}
              >
                {entry.label}
              </button>
            ))}
          </div>
          <ComparisonGrid key={comparison.id} comparison={comparison} config={config} locked={config.locked || []} onApply={onApply} />
        </>
      )}
    </details>
  );
}
