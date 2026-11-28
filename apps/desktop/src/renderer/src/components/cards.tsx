import {
  ELEMENT_COLORS,
  ELEMENT_GLYPHS,
  getCharacter,
  type AssetRecord,
  type CharacterProfile,
  type WallpaperTemplate,
} from "@gwg/core";
import type { ProjectRecord, UserTemplateRecord, WallpaperRecord } from "@shared/types";
import {
  Download,
  Eye,
  Heart,
  ImageOff,
  Layers,
  Monitor,
  MoreHorizontal,
  Package,
  Star,
  Trash2,
  Upload,
} from "lucide-react";
import { assetUrl, builtinUrl, fileUrl, formatBytes, formatDate, timeAgo } from "../lib/api";
import { Badge, IconButton } from "./ui";

export function TemplateCard({
  template,
  userRecord,
  onUse,
  onDelete,
  onExport,
  compact = false,
}: {
  template: WallpaperTemplate;
  userRecord?: UserTemplateRecord;
  onUse: () => void;
  onDelete?: () => void;
  onExport?: () => void;
  compact?: boolean;
}) {
  const preview = userRecord?.preview
    ? fileUrl(userRecord.preview)
    : template.builtin
      ? builtinUrl(`template-previews/${template.id}.png`)
      : undefined;
  return (
    <article className={`template-card ${compact ? "is-compact" : ""}`}>
      <button type="button" className="card-media template-media" onClick={onUse} aria-label={`Use ${template.name}`}>
        {preview ? <img src={preview} alt="" loading="lazy" /> : <div className="media-fallback"><Layers size={26} /></div>}
        <span className="media-overlay">
          <span className="btn btn-gold btn-sm">Use template</span>
        </span>
        <span className="media-badges">
          <Badge tone={template.builtin ? "teal" : "violet"}>{template.builtin ? "Built-in" : "Custom"}</Badge>
        </span>
      </button>
      <div className="card-body">
        <div className="card-title-row">
          <h3>{template.name}</h3>
          {onExport ? (
            <IconButton label="Export template" onClick={onExport}>
              <Download size={14} />
            </IconButton>
          ) : null}
          {onDelete ? (
            <IconButton label="Delete template" onClick={onDelete}>
              <Trash2 size={14} />
            </IconButton>
          ) : null}
        </div>
        <p className="card-sub">
          {template.category} · {template.canvas.width}×{template.canvas.height}
        </p>
        <div className="card-tags">
          <span>{template.layers.length} layers</span>
          {userRecord ? <span>{formatDate(userRecord.createdAt)}</span> : null}
        </div>
      </div>
    </article>
  );
}

export function ProjectCard({
  record,
  onOpen,
  onFavorite,
  onDelete,
  onPackage,
}: {
  record: ProjectRecord;
  onOpen: () => void;
  onFavorite: () => void;
  onDelete: () => void;
  onPackage: () => void;
}) {
  return (
    <article className="project-card">
      <button type="button" className="card-media project-media" onClick={onOpen} aria-label={`Open ${record.name}`}>
        {record.thumbnail ? (
          <img src={fileUrl(record.thumbnail)} alt="" loading="lazy" />
        ) : (
          <div className="media-fallback project-fallback">
            <span>{record.name.slice(0, 2).toUpperCase()}</span>
          </div>
        )}
        <span className="media-overlay">
          <span className="btn btn-gold btn-sm">Open project</span>
        </span>
        {record.missingAssets && record.missingAssets.length > 0 ? (
          <span className="missing-badge">
            <ImageOff size={12} /> {record.missingAssets.length} missing
          </span>
        ) : null}
      </button>
      <div className="card-body">
        <div className="card-title-row">
          <h3>{record.name}</h3>
          <IconButton label={record.favorite ? "Unfavorite" : "Favorite"} active={record.favorite} onClick={onFavorite}>
            <Heart size={15} fill={record.favorite ? "currentColor" : "none"} />
          </IconButton>
        </div>
        <p className="card-sub">
          {record.canvas.width}×{record.canvas.height} · edited {timeAgo(record.updatedAt)}
        </p>
        <div className="card-actions">
          <button type="button" className="text-action" onClick={onPackage}>
            <Package size={13} /> Package
          </button>
          <button type="button" className="text-action danger" onClick={onDelete}>
            <Trash2 size={13} /> Delete
          </button>
        </div>
      </div>
    </article>
  );
}

export function WallpaperCard({
  record,
  onApply,
  onReveal,
  onFavorite,
  onDelete,
}: {
  record: WallpaperRecord;
  onApply: () => void;
  onReveal: () => void;
  onFavorite: () => void;
  onDelete: () => void;
}) {
  return (
    <article className="wallpaper-card">
      <div className="card-media wallpaper-media">
        {record.thumbnail ? <img src={fileUrl(record.thumbnail)} alt="" loading="lazy" /> : <div className="media-fallback"><Monitor size={26} /></div>}
        <span className="media-overlay">
          <button type="button" className="btn btn-gold btn-sm" onClick={onApply}>
            <Monitor size={14} /> Set wallpaper
          </button>
        </span>
        <span className="media-badges">
          <Badge tone="gold">{record.format.toUpperCase()}</Badge>
        </span>
      </div>
      <div className="card-body">
        <div className="card-title-row">
          <h3>{record.projectName}</h3>
          <IconButton label={record.favorite ? "Unfavorite" : "Favorite"} active={record.favorite} onClick={onFavorite}>
            <Heart size={15} fill={record.favorite ? "currentColor" : "none"} />
          </IconButton>
        </div>
        <p className="card-sub">
          {record.width}×{record.height} · {record.target === "wallpaper-all" ? "all displays" : "primary"} · {timeAgo(record.createdAt)}
        </p>
        <div className="card-actions">
          <button type="button" className="text-action" onClick={onReveal}>
            <Eye size={13} /> Reveal
          </button>
          <button type="button" className="text-action danger" onClick={onDelete}>
            <Trash2 size={13} /> Delete
          </button>
        </div>
      </div>
    </article>
  );
}

export function CharacterCard({
  character,
  selected,
  onClick,
}: {
  character: CharacterProfile;
  selected?: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" className={`character-card ${selected ? "is-selected" : ""}`} onClick={onClick}>
      <span className="character-portrait">
        <img src={assetUrl(character.assetId)} alt={character.name} loading="lazy" />
        <span className="character-element" style={{ color: ELEMENT_COLORS[character.element], borderColor: `${ELEMENT_COLORS[character.element]}55` }}>
          {ELEMENT_GLYPHS[character.element]} {character.element}
        </span>
        <span className="character-rarity">
          {Array.from({ length: character.rarity }, (_, index) => (
            <Star key={index} size={10} fill="currentColor" />
          ))}
        </span>
      </span>
      <span className="character-info">
        <strong>{character.name}</strong>
        <em>{character.region} · {character.weapon}</em>
      </span>
    </button>
  );
}

export function AssetCard({
  asset,
  onAdd,
  onFavorite,
  onDelete,
  onLocate,
}: {
  asset: AssetRecord;
  onAdd: () => void;
  onFavorite: () => void;
  onDelete: () => void;
  onLocate: () => void;
}) {
  const character = asset.characterId ? getCharacter(asset.characterId) : undefined;
  return (
    <article className="asset-card">
      <button type="button" className="asset-media" onClick={onAdd} aria-label={`Add ${asset.name}`}>
        {asset.mime.startsWith("image/") ? (
          <img src={assetUrl(asset.id)} alt="" loading="lazy" />
        ) : (
          <div className="media-fallback">
            <Upload size={22} />
          </div>
        )}
      </button>
      <div className="asset-meta">
        <div className="asset-name-row">
          <strong title={asset.name}>{asset.name}</strong>
          <IconButton label={asset.favorite ? "Unfavorite" : "Favorite"} active={asset.favorite} onClick={onFavorite}>
            <Heart size={13} fill={asset.favorite ? "currentColor" : "none"} />
          </IconButton>
        </div>
        <span>
          {character ? `${character.name} placeholder` : asset.category}
          {asset.width ? ` · ${asset.width}×${asset.height}` : ""} · {formatBytes(asset.size)}
        </span>
        <div className="asset-actions">
          <button type="button" className="text-action" onClick={onAdd}>
            <Download size={12} /> Add
          </button>
          {asset.source === "imported" ? (
            <>
              <button type="button" className="text-action" onClick={onLocate}>
                <MoreHorizontal size={12} /> Locate
              </button>
              <button type="button" className="text-action danger" onClick={onDelete}>
                <Trash2 size={12} /> Delete
              </button>
            </>
          ) : null}
        </div>
      </div>
    </article>
  );
}
