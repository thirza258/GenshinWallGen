import { CHARACTERS, ELEMENT_COLORS } from "@gwg/core";
import type { Layer } from "@gwg/core";
import {
  Clock3,
  Copy,
  Eye,
  EyeOff,
  GripVertical,
  Image as ImageIcon,
  Layers,
  Lock,
  Search,
  Shapes,
  Sparkles,
  Square,
  Trash2,
  Type,
  Unlock,
  Upload,
  Users,
} from "lucide-react";
import { useMemo, useState } from "react";
import { api, assetUrl } from "../lib/api";
import { studio, useStudio } from "../lib/store";
import { Badge, Button, EmptyState, IconButton, Tabs } from "./ui";

function layerIcon(layer: Layer) {
  switch (layer.type) {
    case "image":
      return <ImageIcon size={14} />;
    case "text":
      return <Type size={14} />;
    case "shape":
      return <Square size={14} />;
    case "widget":
      return <Clock3 size={14} />;
    case "effect":
      return <Sparkles size={14} />;
    default:
      return <Layers size={14} />;
  }
}

function layerMeta(layer: Layer): string {
  switch (layer.type) {
    case "image":
      return "Image";
    case "text":
      return `Text · ${layer.fontFamily}`;
    case "shape":
      return `Shape · ${layer.shape}`;
    case "widget":
      return `Widget · ${layer.kind}`;
    case "effect":
      return `Effect · ${layer.effect}`;
    default:
      return "Layer";
  }
}

function LayerRow({ layer, index }: { layer: Layer; index: number }) {
  const state = useStudio();
  const selected = state.selection.includes(layer.id);
  const asset = layer.type === "image" ? state.library?.assets.find((entry) => entry.id === layer.assetId) : undefined;
  const [dragging, setDragging] = useState(false);

  return (
    <div
      className={`layer-row ${selected ? "is-selected" : ""} ${!layer.visible ? "is-hidden" : ""} ${dragging ? "is-dragging" : ""}`}
      onClick={(event) => studio.selectLayer(layer.id, event.shiftKey)}
      draggable
      onDragStart={(event) => {
        setDragging(true);
        event.dataTransfer.setData("text/gwg-layer", layer.id);
        event.dataTransfer.effectAllowed = "move";
      }}
      onDragEnd={() => setDragging(false)}
      onDragOver={(event) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
      }}
      onDrop={(event) => {
        event.preventDefault();
        const draggedId = event.dataTransfer.getData("text/gwg-layer");
        if (draggedId && draggedId !== layer.id) studio.moveLayerTo(draggedId, index);
      }}
    >
      <span className="layer-grip" title="Drag to reorder">
        <GripVertical size={13} />
      </span>
      <span className={`layer-thumb layer-thumb-${layer.type}`} style={layer.type === "shape" && typeof layer.fill === "string" ? { background: layer.fill } : undefined}>
        {asset ? <img src={assetUrl(asset.id)} alt="" /> : layer.type === "text" ? <span>T</span> : layerIcon(layer)}
      </span>
      <span className="layer-text">
        <strong>{layer.name}</strong>
        <em>{layerMeta(layer)}</em>
      </span>
      <span className="layer-row-actions">
        <IconButton
          label={layer.visible ? "Hide layer" : "Show layer"}
          onClick={(event) => {
            event.stopPropagation();
            studio.toggleLayerFlag(layer.id, "visible");
          }}
        >
          {layer.visible ? <Eye size={14} /> : <EyeOff size={14} />}
        </IconButton>
        <IconButton
          label={layer.locked ? "Unlock layer" : "Lock layer"}
          onClick={(event) => {
            event.stopPropagation();
            studio.toggleLayerFlag(layer.id, "locked");
          }}
        >
          {layer.locked ? <Lock size={14} /> : <Unlock size={14} />}
        </IconButton>
      </span>
    </div>
  );
}

function LayersPanel() {
  const state = useStudio();
  const project = state.project;
  if (!project) return null;
  const reversed = [...project.layers].reverse();
  return (
    <div className="layers-panel">
      <div className="panel-header">
        <div>
          <h3>Layers</h3>
          <span>{project.layers.length} total · top renders last</span>
        </div>
        <div className="panel-header-actions">
          <IconButton label="Add text layer" onClick={() => studio.addTextLayer()}>
            <Type size={15} />
          </IconButton>
          <IconButton label="Add shape layer" onClick={() => studio.addShapeLayer("rect")}>
            <Square size={15} />
          </IconButton>
          <IconButton label="Add widget" onClick={() => studio.addWidgetLayer("clock")}>
            <Clock3 size={15} />
          </IconButton>
          <IconButton label="Add effect" onClick={() => studio.addEffectLayer("vignette")}>
            <Sparkles size={15} />
          </IconButton>
        </div>
      </div>
      <div className="layer-list">
        {reversed.length === 0 ? (
          <EmptyState icon={<Layers size={24} />} title="Empty canvas" description="Add a background, character, text, or widget." />
        ) : (
          reversed.map((layer, reversedIndex) => (
            <LayerRow key={layer.id} layer={layer} index={project.layers.length - 1 - reversedIndex} />
          ))
        )}
      </div>
      <div className="panel-footer">
        <Button
          variant="ghost"
          size="sm"
          icon={<Copy size={14} />}
          disabled={state.selection.length === 0}
          onClick={() => studio.duplicateSelected()}
        >
          Duplicate
        </Button>
        <Button
          variant="ghost"
          size="sm"
          icon={<Trash2 size={14} />}
          disabled={state.selection.length === 0}
          onClick={() => studio.removeSelected()}
        >
          Delete
        </Button>
      </div>
    </div>
  );
}

function AssetsPanel() {
  const state = useStudio();
  const [query, setQuery] = useState("");
  const tab = state.assetTab;
  const assets = state.library?.assets ?? [];
  const search = query.trim().toLowerCase();

  const characters = useMemo(
    () => CHARACTERS.filter((character) => !search || `${character.name} ${character.element} ${character.region}`.toLowerCase().includes(search)),
    [search],
  );
  const backgrounds = useMemo(
    () => assets.filter((asset) => asset.category === "backgrounds" && (!search || asset.name.toLowerCase().includes(search))),
    [assets, search],
  );
  const uploads = useMemo(
    () =>
      assets.filter(
        (asset) =>
          ["user", "imported"].includes(asset.category) &&
          asset.mime.startsWith("image/") &&
          (!search || asset.name.toLowerCase().includes(search)),
      ),
    [assets, search],
  );

  const selectedImage = state.project?.layers.find((layer) => layer.id === state.selection[0] && layer.type === "image");

  return (
    <div className="assets-panel">
      <div className="panel-header">
        <div>
          <h3>Assets</h3>
          <span>{selectedImage ? "Select an asset to replace the image layer" : "Select an asset to add it to the canvas"}</span>
        </div>
        <Button variant="secondary" size="sm" icon={<Upload size={13} />} onClick={() => void studio.importAssets()}>
          Import
        </Button>
      </div>
      <div className="assets-tabs">
        <Tabs
          value={tab}
          onChange={studio.setAssetTab}
          options={[
            { value: "characters", label: "Characters", icon: <Users size={13} />, count: characters.length },
            { value: "backgrounds", label: "Backdrops", icon: <ImageIcon size={13} />, count: backgrounds.length },
            { value: "uploads", label: "Uploads", icon: <Upload size={13} />, count: uploads.length },
          ]}
        />
      </div>
      <div className="assets-search">
        <Search size={14} />
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search assets…" />
      </div>

      <div className="assets-scroll">
        {tab === "characters" ? (
          characters.length === 0 ? (
            <EmptyState icon={<Users size={24} />} title="No characters match" />
          ) : (
            <div className="asset-mini-grid characters-mini">
              {characters.map((character) => (
                <button key={character.id} type="button" className="asset-mini character-mini" onClick={() => studio.addCharacter(character)} title={`Add ${character.name}`}>
                  <img src={api.library.assetUrl(character.assetId)} alt={character.name} loading="lazy" />
                  <span>{character.name}</span>
                  <em style={{ color: ELEMENT_COLORS[character.element] }}>{character.element}</em>
                </button>
              ))}
            </div>
          )
        ) : null}

        {tab === "backgrounds" ? (
          backgrounds.length === 0 ? (
            <EmptyState icon={<ImageIcon size={24} />} title="No backgrounds" description="Import your own backdrop images." />
          ) : (
            <div className="asset-mini-grid">
              {backgrounds.map((asset) => (
                <button key={asset.id} type="button" className="asset-mini" onClick={() => studio.addAssetLayer(asset.id)} title={`Add ${asset.name}`}>
                  <img src={assetUrl(asset.id)} alt={asset.name} loading="lazy" />
                  <span>{asset.name}</span>
                  <em>{asset.width}×{asset.height}</em>
                </button>
              ))}
            </div>
          )
        ) : null}

        {tab === "uploads" ? (
          uploads.length === 0 ? (
            <EmptyState
              icon={<Upload size={24} />}
              title="No uploads yet"
              description="PNG, JPEG, WebP, GIF, and SVG images can be imported."
              action={<Button size="sm" onClick={() => void studio.importAssets()}>Import images</Button>}
            />
          ) : (
            <div className="asset-mini-grid">
              {uploads.map((asset) => (
                <button key={asset.id} type="button" className="asset-mini" onClick={() => studio.addAssetLayer(asset.id)} title={`Add ${asset.name}`}>
                  <img src={assetUrl(asset.id)} alt={asset.name} loading="lazy" />
                  <span>{asset.name}</span>
                  <em>{asset.width}×{asset.height}</em>
                </button>
              ))}
            </div>
          )
        ) : null}
      </div>

      <div className="panel-footer assets-footer">
        <span>
          <Badge tone="teal">{assets.length}</Badge> local assets
        </span>
        <button
          type="button"
          className="text-action"
          onClick={() => studio.setPage("characters")}
        >
          Full character browser
        </button>
      </div>
    </div>
  );
}

export function EditorSidebar() {
  const state = useStudio();
  return (
    <aside className={`editor-sidebar ${state.sidebarCollapsed ? "is-collapsed" : ""}`}>
      {state.sidebarCollapsed ? (
        <div className="collapsed-rail">
          <IconButton label="Show layers" onClick={() => studio.setSidebarCollapsed(false)} active={state.leftTab === "layers"} onClickCapture={() => studio.setLeftTab("layers")}>
            <Layers size={17} />
          </IconButton>
          <IconButton label="Show assets" onClick={() => { studio.setLeftTab("assets"); studio.setSidebarCollapsed(false); }} active={state.leftTab === "assets"}>
            <Shapes size={17} />
          </IconButton>
        </div>
      ) : (
        <>
          <div className="sidebar-tabs">
            <button type="button" className={state.leftTab === "layers" ? "is-active" : ""} onClick={() => studio.setLeftTab("layers")}>
              <Layers size={15} /> Layers
            </button>
            <button type="button" className={state.leftTab === "assets" ? "is-active" : ""} onClick={() => studio.setLeftTab("assets")}>
              <ImageIcon size={15} /> Assets
            </button>
            <IconButton label="Collapse panel" className="sidebar-collapse" onClick={() => studio.setSidebarCollapsed(true)}>
              <GripVertical size={15} />
            </IconButton>
          </div>
          {state.leftTab === "layers" ? <LayersPanel /> : <AssetsPanel />}
        </>
      )}
    </aside>
  );
}
