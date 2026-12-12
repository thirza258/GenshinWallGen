import { useEffect, useState } from "react";
import {
  createCollection,
  deleteCollection,
  deleteGeneratedAsset,
  duplicateGeneratedAsset,
  listCollections,
  listGeneratedAssets,
  restoreAssetVersion,
  setAssetCollections,
  updateCollection,
  updateGeneratedAsset,
} from "./generatorStore.js";
import { createGenerationClient } from "./workers/generationClient.js";
import { projectFromGeneration } from "./generators/apply.js";
import { download } from "./export.js";
import { renderFrame } from "./render.js";

const KIND_FILTERS = [
  ["all", "Everything"],
  ["background", "Backgrounds"],
  ["object", "Objects"],
  ["character", "Characters"],
  ["tileset", "Tilesets"],
  ["map", "Maps"],
  ["effect", "VFX"],
  ["ui", "UI"],
  ["reference", "References"],
];

export default function GeneratedLibrary({
  notify,
  onOpenProject,
  onApplyResult,
  onEditConfig,
}) {
  const [assets, setAssets] = useState([]);
  const [collections, setCollections] = useState([]);
  const [kind, setKind] = useState("all");
  const [query, setQuery] = useState("");
  const [favorite, setFavorite] = useState(false);
  const [collectionId, setCollectionId] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [collectionName, setCollectionName] = useState("");
  const [draft, setDraft] = useState(null);
  const [client] = useState(() => createGenerationClient());

  useEffect(() => {
    void refresh();
    return () => {
      client.terminate();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function refresh(selectId = null) {
    try {
      const [nextAssets, nextCollections] = await Promise.all([
        listGeneratedAssets({ kind, query, favorite, collectionId }),
        listCollections(),
      ]);
      setAssets(nextAssets);
      setCollections(nextCollections);
      const chosen =
        nextAssets.find((asset) => asset.id === (selectId || selectedId)) ||
        nextAssets[0] ||
        null;
      setSelectedId(chosen?.id || "");
      setDraft(
        chosen
          ? {
              name: chosen.name,
              description: chosen.description || "",
              tags: (chosen.tags || []).join(", "),
            }
          : null,
      );
    } catch (problem) {
      setError(problem.message);
    }
  }

  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, favorite, collectionId]);

  const selected = assets.find((asset) => asset.id === selectedId) || null;

  function selectAsset(asset) {
    setSelectedId(asset.id);
    setDraft({
      name: asset.name,
      description: asset.description || "",
      tags: (asset.tags || []).join(", "),
    });
    setError("");
  }

  async function generateAssetResult(asset) {
    setBusyId(asset.id);
    setError("");
    try {
      const result = await client.run(
        { type: "single", config: asset.config },
        { onProgress: () => {} },
      );
      return result;
    } finally {
      setBusyId("");
    }
  }

  async function openAsset(asset) {
    try {
      const result = await generateAssetResult(asset);
      const project = projectFromGeneration(result, { name: asset.name });
      onOpenProject(project, `${asset.name} opened as an editable project.`);
    } catch (problem) {
      setError(problem.message);
    }
  }

  async function applyAsset(asset) {
    try {
      const result = await generateAssetResult(asset);
      onApplyResult(result);
      notify(`${asset.name} added to the current project.`);
    } catch (problem) {
      setError(problem.message);
    }
  }

  async function regeneratePreview(asset) {
    try {
      const result = await generateAssetResult(asset);
      const project = projectFromGeneration(result, { name: asset.name });
      const frame = renderFrame(project, 0);
      const target = document.createElement("canvas");
      const scale = Math.max(1, Math.min(4, Math.floor(192 / Math.max(frame.width, frame.height))));
      target.width = frame.width * scale;
      target.height = frame.height * scale;
      const ctx = target.getContext("2d");
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(frame, 0, 0, target.width, target.height);
      await updateGeneratedAsset(asset.id, {
        thumbnail: target.toDataURL("image/png"),
        config: asset.config,
      });
      await refresh(asset.id);
      notify("Preview regenerated from the saved configuration.");
    } catch (problem) {
      setError(problem.message);
    }
  }

  async function saveDraft() {
    if (!selected || !draft) return;
    try {
      await updateGeneratedAsset(selected.id, {
        name: draft.name,
        description: draft.description,
        tags: draft.tags,
      });
      await refresh(selected.id);
      notify("Asset details updated.");
    } catch (problem) {
      setError(problem.message);
    }
  }

  async function toggleFavorite(asset) {
    try {
      await updateGeneratedAsset(asset.id, { favorite: !asset.favorite });
      await refresh(asset.id);
    } catch (problem) {
      setError(problem.message);
    }
  }

  async function duplicateAsset(asset) {
    try {
      const copy = await duplicateGeneratedAsset(asset.id);
      await refresh(copy.id);
      notify("Asset duplicated.");
    } catch (problem) {
      setError(problem.message);
    }
  }

  async function removeAsset(asset) {
    try {
      await deleteGeneratedAsset(asset.id);
      await refresh();
      notify("Asset deleted.");
    } catch (problem) {
      setError(problem.message);
    }
  }

  async function assignCollection(asset, id, checked) {
    const next = checked
      ? [...new Set([...(asset.collectionIds || []), id])]
      : (asset.collectionIds || []).filter((entry) => entry !== id);
    try {
      await setAssetCollections(asset.id, next);
      await refresh(asset.id);
    } catch (problem) {
      setError(problem.message);
    }
  }

  async function addCollection() {
    if (!collectionName.trim()) return;
    try {
      const collection = await createCollection(collectionName.trim());
      setCollectionName("");
      await refresh();
      setCollectionId(collection.id);
    } catch (problem) {
      setError(problem.message);
    }
  }

  async function renameCollection(collection) {
    const name = window.prompt("Collection name", collection.name);
    if (!name) return;
    try {
      await updateCollection(collection.id, { name });
      await refresh();
    } catch (problem) {
      setError(problem.message);
    }
  }

  async function removeCollection(collection) {
    if (!window.confirm(`Delete the collection "${collection.name}"? Assets are kept.`))
      return;
    try {
      await deleteCollection(collection.id);
      if (collectionId === collection.id) setCollectionId("");
      await refresh();
    } catch (problem) {
      setError(problem.message);
    }
  }

  function exportConfig(asset) {
    download(
      new Blob(
        [
          JSON.stringify(
            {
              app: "Pixel Studio Generated Asset",
              version: 1,
              metadata: {
                asset_id: asset.id,
                asset_type: asset.kind,
                generator: asset.generator,
                generator_version: asset.generatorVersion,
                seed: asset.seed,
                style_id: asset.style,
                palette_id: asset.palette,
                tags: asset.tags,
                description: asset.description,
              },
              config: asset.config,
            },
            null,
            2,
          ),
        ],
        { type: "application/json" },
      ),
      `${asset.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-asset.json`,
    );
  }

  async function restoreVersion(asset, index) {
    try {
      await restoreAssetVersion(asset.id, index);
      await refresh(asset.id);
      notify("Previous configuration restored.");
    } catch (problem) {
      setError(problem.message);
    }
  }

  return (
    <div className="pg-studio pg-library-studio">
      <aside className="pg-left">
        <div className="pg-panel-heading">
          <div>
            <span className="pg-eyebrow">ASSET LIBRARY</span>
            <h2>Generated assets</h2>
          </div>
          <span className="pg-badge">{assets.length}</span>
        </div>
        <label>
          Search
          <input
            type="search"
            value={query}
            placeholder="Name, tag, style…"
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void refresh();
            }}
          />
        </label>
        <div className="pg-library-kinds" role="group" aria-label="Asset kind">
          {KIND_FILTERS.map(([value, label]) => (
            <button
              type="button"
              key={value}
              className={kind === value ? "active" : ""}
              onClick={() => setKind(value)}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="pg-check">
          <input
            type="checkbox"
            checked={favorite}
            onChange={(e) => setFavorite(e.target.checked)}
          />
          Favorites only
        </label>
        <div className="pg-section-heading">
          <h3>Collections</h3>
          <button type="button" onClick={() => void addCollection()} title="Add collection">
            ＋
          </button>
        </div>
        <div className="pg-inline-row">
          <input
            type="text"
            placeholder="New collection"
            value={collectionName}
            onChange={(e) => setCollectionName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void addCollection();
            }}
          />
        </div>
        <div className="pg-collection-list">
          <button
            type="button"
            className={!collectionId ? "active" : ""}
            onClick={() => setCollectionId("")}
          >
            All assets
          </button>
          {collections.map((collection) => (
            <div key={collection.id} className="pg-collection-row">
              <button
                type="button"
                className={collectionId === collection.id ? "active" : ""}
                onClick={() => setCollectionId(collection.id)}
              >
                {collection.name}
              </button>
              <button type="button" aria-label="Rename collection" onClick={() => void renameCollection(collection)}>
                ✎
              </button>
              <button type="button" aria-label="Delete collection" onClick={() => void removeCollection(collection)}>
                ×
              </button>
            </div>
          ))}
        </div>
      </aside>

      <section className="pg-center">
        <div className="pg-toolbar">
          <div className="pg-toolbar-status">
            <span className="pg-status-dot ready" />
            {assets.length} saved asset{assets.length === 1 ? "" : "s"}
            {collectionId
              ? ` · ${collections.find((entry) => entry.id === collectionId)?.name || ""}`
              : ""}
          </div>
          <div className="pg-toolbar-actions">
            <button type="button" onClick={() => void refresh()}>
              ⟳ Refresh
            </button>
          </div>
        </div>
        {error && <p className="pg-error" role="alert">{error}</p>}
        {assets.length ? (
          <div className="pg-library-grid">
            {assets.map((asset) => (
              <button
                type="button"
                key={asset.id}
                className={`pg-library-card ${asset.id === selectedId ? "active" : ""}`}
                onClick={() => selectAsset(asset)}
              >
                <div className="pg-library-thumb">
                  {asset.thumbnail ? (
                    <img src={asset.thumbnail} alt="" />
                  ) : (
                    <span>{asset.kind}</span>
                  )}
                  {asset.favorite && <i className="pg-favorite">★</i>}
                </div>
                <strong>{asset.name}</strong>
                <small>
                  {asset.kind} · seed {asset.seed}
                </small>
                {(asset.tags || []).length > 0 && (
                  <span className="pg-tag-row">
                    {asset.tags.slice(0, 3).map((tag) => (
                      <i key={tag}>{tag}</i>
                    ))}
                  </span>
                )}
              </button>
            ))}
          </div>
        ) : (
          <div className="pg-preview-empty">
            <strong>No generated assets match</strong>
            <p>
              Generate a background, object, character, map, VFX or UI asset and
              save it from its studio.
            </p>
          </div>
        )}
      </section>

      <aside className="pg-right">
        {selected ? (
          <>
            <section className="pg-panel">
              <div className="pg-panel-heading">
                <div>
                  <span className="pg-eyebrow">{selected.kind.toUpperCase()}</span>
                  <h3>{selected.name}</h3>
                </div>
                <button
                  type="button"
                  className={selected.favorite ? "active" : ""}
                  onClick={() => void toggleFavorite(selected)}
                  title="Toggle favorite"
                >
                  ★
                </button>
              </div>
              <div className="pg-library-detail-thumb">
                {selected.thumbnail ? (
                  <img src={selected.thumbnail} alt={`${selected.name} preview`} />
                ) : (
                  <div className="pg-preview-empty">
                    <p>No saved preview yet.</p>
                    <button type="button" onClick={() => void regeneratePreview(selected)}>
                      Generate preview
                    </button>
                  </div>
                )}
              </div>
              <div className="pg-preview-meta">
                <span>{selected.generator}</span>
                <span>seed {selected.seed}</span>
                <span>{selected.style || "custom style"}</span>
                <span>{selected.palette || "indexed"}</span>
              </div>
              {busyId === selected.id && <p className="pg-small">Regenerating from configuration…</p>}
              <div className="pg-action-stack">
                <button
                  type="button"
                  className="pg-primary"
                  onClick={() => void openAsset(selected)}
                  disabled={busyId === selected.id}
                >
                  Open as project
                </button>
                <button
                  type="button"
                  onClick={() => void applyAsset(selected)}
                  disabled={busyId === selected.id}
                >
                  Add to current project
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (onEditConfig) onEditConfig(selected);
                  }}
                >
                  ✎ Edit configuration
                </button>
                <button type="button" onClick={() => void regeneratePreview(selected)}>
                  ⟳ Regenerate preview
                </button>
                <button type="button" onClick={() => exportConfig(selected)}>
                  ↓ Export config
                </button>
              </div>
            </section>
            <section className="pg-panel">
              <h3>Details</h3>
              {draft && (
                <>
                  <label>
                    Name
                    <input
                      type="text"
                      value={draft.name}
                      onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    />
                  </label>
                  <label>
                    Tags (comma separated)
                    <input
                      type="text"
                      value={draft.tags}
                      onChange={(e) => setDraft({ ...draft, tags: e.target.value })}
                    />
                  </label>
                  <label>
                    Description
                    <textarea
                      rows={3}
                      value={draft.description}
                      onChange={(e) =>
                        setDraft({ ...draft, description: e.target.value })
                      }
                    />
                  </label>
                  <button type="button" onClick={() => void saveDraft()}>
                    Save details
                  </button>
                </>
              )}
              <div className="pg-section-heading">
                <h3>Collections</h3>
              </div>
              <div className="pg-collection-checks">
                {collections.map((collection) => (
                  <label className="pg-check" key={collection.id}>
                    <input
                      type="checkbox"
                      checked={(selected.collectionIds || []).includes(collection.id)}
                      onChange={(e) =>
                        void assignCollection(selected, collection.id, e.target.checked)
                      }
                    />
                    {collection.name}
                  </label>
                ))}
                {!collections.length && (
                  <p className="pg-small">Create a collection from the left panel.</p>
                )}
              </div>
            </section>
            <section className="pg-panel">
              <div className="pg-section-heading">
                <h3>Version history</h3>
                <span className="pg-badge">{selected.versions?.length || 0}</span>
              </div>
              <div className="pg-history">
                {(selected.versions || []).slice().reverse().map((version, index) => (
                  <button
                    type="button"
                    key={`${version.savedAt}-${index}`}
                    className="pg-history-row"
                    onClick={() =>
                      void restoreVersion(selected, selected.versions.length - 1 - index)
                    }
                  >
                    <span>{version.label || "Previous version"}</span>
                    <small>{new Date(version.savedAt).toLocaleString()}</small>
                  </button>
                ))}
                {!selected.versions?.length && (
                  <p className="pg-small">Saving new configurations creates versions.</p>
                )}
              </div>
              <div className="pg-inline-actions">
                <button type="button" onClick={() => void duplicateAsset(selected)}>
                  Duplicate
                </button>
                <button
                  type="button"
                  className="pg-danger"
                  onClick={() => void removeAsset(selected)}
                >
                  Delete
                </button>
              </div>
            </section>
          </>
        ) : (
          <section className="pg-panel">
            <p className="pg-small">Select an asset to see its details.</p>
          </section>
        )}
      </aside>
    </div>
  );
}