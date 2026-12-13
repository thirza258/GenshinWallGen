import { useEffect, useMemo, useRef, useState } from "react";
import { Modal } from "./Dialogs";
import {
  CHARACTER_LIBRARY,
  CHARACTER_LIBRARY_CATEGORIES,
  filterCharacterLibrary,
  generateStarter,
} from "./character-engine/library.js";
import { rasterizeRig } from "./generators/animation/keyframes.js";
import { pixelCanvas } from "./render.js";

const PAGE_SIZE = 18;

function StarterThumb({ entry, delay = 0 }) {
  const ref = useRef(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      try {
        const result = generateStarter(entry, { width: 40, height: 40, style: entry.style });
        if (cancelled) return;
        const pixels = rasterizeRig(result.rig, result.frames[0].pose, result.width, result.height, {
          pixelSnap: true,
        });
        const source = pixelCanvas(pixels, result.width, result.height, result.palette);
        const canvas = ref.current;
        if (!canvas) return;
        canvas.width = result.width;
        canvas.height = result.height;
        canvas.getContext("2d").drawImage(source, 0, 0);
      } catch (problem) {
        if (!cancelled) setError(problem.message);
      }
    }, delay);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [entry, delay]);
  return (
    <div className="pg-library-thumb">
      {error ? <span className="pg-error">{error}</span> : <canvas ref={ref} aria-hidden="true" />}
    </div>
  );
}

export default function CharacterLibraryDialog({ onClose, onLoad }) {
  const [category, setCategory] = useState("all");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const filtered = useMemo(
    () => filterCharacterLibrary({ category, query }),
    [category, query],
  );
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount - 1);
  const visible = filtered.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);

  return (
    <Modal
      title="Character starter library"
      onClose={onClose}
      className="pg-library-dialog"
    >
      <div className="pg-library-intro">
        <p className="pg-small">
          {CHARACTER_LIBRARY.length} original starter designs across the requested
          production categories. Each card loads a complete, editable procedural
          character — anatomy, face, hair, clothing, palette and animation are all
          still adjustable after it opens.
        </p>
        <div className="pg-library-summary">
          {CHARACTER_LIBRARY_CATEGORIES.filter((entry) => entry.id !== "all").map((entry) => (
            <span key={entry.id}>
              {entry.label}: {CHARACTER_LIBRARY.filter((item) => item.category === entry.id).length}
            </span>
          ))}
        </div>
      </div>
      <div className="pg-library-controls">
        <label>
          Search
          <input
            type="search"
            value={query}
            placeholder="Name, archetype, hairstyle or outfit"
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(0);
            }}
          />
        </label>
        <div className="pg-library-categories" role="tablist" aria-label="Starter category">
          {CHARACTER_LIBRARY_CATEGORIES.map((entry) => (
            <button
              key={entry.id}
              type="button"
              role="tab"
              aria-selected={category === entry.id}
              className={category === entry.id ? "active" : ""}
              onClick={() => {
                setCategory(entry.id);
                setPage(0);
              }}
            >
              {entry.label}
            </button>
          ))}
        </div>
      </div>
      <div className="pg-library-grid">
        {visible.map((entry, index) => (
          <article className="pg-library-card" key={entry.id}>
            <StarterThumb entry={entry} delay={index * 12} />
            <div className="pg-library-card-body">
              <div className="pg-library-card-heading">
                <h3>{entry.name}</h3>
                <span>{entry.categoryLabel}</span>
              </div>
              <p>{entry.description}</p>
              <div className="pg-library-tags">
                {entry.tags.slice(0, 4).map((tag) => (
                  <span key={tag}>{tag}</span>
                ))}
              </div>
              <button type="button" className="pg-primary" onClick={() => onLoad(entry)}>
                Load starter
              </button>
            </div>
          </article>
        ))}
      </div>
      {!visible.length && (
        <div className="pg-preview-empty">
          <strong>No starters match</strong>
          <p>Try a different category or clear the search.</p>
        </div>
      )}
      {pageCount > 1 && (
        <div className="pg-library-pagination">
          <button type="button" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>
            ← Previous
          </button>
          <span>
            Page {currentPage + 1} of {pageCount} · {filtered.length} designs
          </span>
          <button
            type="button"
            disabled={currentPage >= pageCount - 1}
            onClick={() => setPage(currentPage + 1)}
          >
            Next →
          </button>
        </div>
      )}
    </Modal>
  );
}