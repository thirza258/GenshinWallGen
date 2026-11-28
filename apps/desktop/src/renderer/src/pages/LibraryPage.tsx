import type { AssetRecord, ProjectRecord, WallpaperRecord } from "@shared/types";
import {
  ArchiveRestore,
  Clock3,
  Download,
  FolderOpen,
  HardDrive,
  Image as ImageIcon,
  Layers,
  Library,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { useMemo, useState } from "react";
import { api, errorMessage, formatBytes } from "../lib/api";
import { studio, useStudio } from "../lib/store";
import { AssetCard, ProjectCard, WallpaperCard } from "../components/cards";
import { Badge, Button, EmptyState, Segmented, Tabs } from "../components/ui";

type LibraryTab = "projects" | "wallpapers" | "assets";
type AssetFilter = "all" | "characters" | "backgrounds" | "uploads" | "fonts" | "favorites";

export function LibraryPage() {
  const state = useStudio();
  const [tab, setTab] = useState<LibraryTab>("projects");
  const [query, setQuery] = useState("");
  const [assetFilter, setAssetFilter] = useState<AssetFilter>("all");
  const library = state.library;
  const projects = library?.projects ?? [];
  const wallpapers = library?.wallpapers ?? [];
  const assets = library?.assets ?? [];

  const filteredProjects = useMemo(() => {
    const search = query.trim().toLowerCase();
    return projects.filter((record) => !search || record.name.toLowerCase().includes(search));
  }, [projects, query]);

  const filteredWallpapers = useMemo(() => {
    const search = query.trim().toLowerCase();
    return wallpapers.filter((record) => !search || record.projectName.toLowerCase().includes(search));
  }, [wallpapers, query]);

  const filteredAssets = useMemo(() => {
    const search = query.trim().toLowerCase();
    return assets.filter((asset) => {
      if (assetFilter === "favorites" && !asset.favorite) return false;
      if (assetFilter === "characters" && asset.category !== "characters") return false;
      if (assetFilter === "backgrounds" && asset.category !== "backgrounds") return false;
      if (assetFilter === "uploads" && !["user", "imported"].includes(asset.category)) return false;
      if (assetFilter === "fonts" && asset.category !== "fonts") return false;
      if (!search) return true;
      return `${asset.name} ${asset.category}`.toLowerCase().includes(search);
    });
  }, [assets, assetFilter, query]);

  const totalBytes = assets.reduce((sum, asset) => sum + asset.size, 0);

  const packageProject = async (id: string) => {
    try {
      const result = await api.projects.package(id);
      if (!result.canceled && result.path) studio.toast("Project packaged.", "success");
    } catch (error) {
      studio.toast(errorMessage(error), "error");
    }
  };

  const deleteWallpaper = async (record: WallpaperRecord) => {
    if (!window.confirm(`Delete the render “${record.projectName}”? The image file will be removed.`)) return;
    try {
      await api.wallpapers.delete(record.id);
      await studio.refreshLibrary();
      studio.toast("Wallpaper deleted.", "success");
    } catch (error) {
      studio.toast(errorMessage(error), "error");
    }
  };

  const revealWallpaper = async (record: WallpaperRecord) => {
    try {
      await api.wallpapers.reveal(record.path);
    } catch (error) {
      studio.toast(errorMessage(error), "error");
    }
  };

  const toggleWallpaperFavorite = async (record: WallpaperRecord) => {
    try {
      await api.wallpapers.favorite(record.id, !record.favorite);
      await studio.refreshLibrary();
    } catch (error) {
      studio.toast(errorMessage(error), "error");
    }
  };

  const addAsset = (asset: AssetRecord) => {
    if (!state.project) {
      studio.newProject({ name: `${asset.name} Composition`, width: 1920, height: 1080 });
      studio.addAssetLayer(asset.id);
      return;
    }
    studio.addAssetLayer(asset.id);
  };

  const deleteAsset = async (asset: AssetRecord) => {
    if (!window.confirm(`Delete “${asset.name}” from the local asset library?`)) return;
    try {
      await api.assets.delete(asset.id);
      await studio.refreshLibrary();
      studio.toast("Asset deleted.", "success");
    } catch (error) {
      studio.toast(errorMessage(error), "error");
    }
  };

  const locateAsset = async (asset: AssetRecord) => {
    try {
      const result = await api.assets.locate(asset.id);
      if (result.canceled) return;
      await studio.refreshLibrary();
      studio.toast("Asset relocated.", "success");
    } catch (error) {
      studio.toast(errorMessage(error), "error");
    }
  };

  const toggleAssetFavorite = async (asset: AssetRecord) => {
    try {
      await api.assets.favorite(asset.id, !asset.favorite);
      await studio.refreshLibrary();
    } catch (error) {
      studio.toast(errorMessage(error), "error");
    }
  };

  return (
    <div className="page library-page">
      <header className="page-header">
        <div>
          <span className="eyebrow"><Library size={13} /> LOCAL LIBRARY</span>
          <h1>Your studio library</h1>
          <p>Projects, rendered wallpapers, imported assets, and recovery snapshots — all stored on this machine.</p>
        </div>
        <div className="page-actions">
          <Button variant="secondary" icon={<Upload size={15} />} onClick={() => void studio.importAssets()}>
            Import assets
          </Button>
          <Button variant="gold" icon={<FolderOpen size={15} />} onClick={() => void studio.openProject()}>
            Open project
          </Button>
        </div>
      </header>

      <div className="library-summary">
        <div><Layers size={16} /><strong>{projects.length}</strong><span>projects</span></div>
        <div><ImageIcon size={16} /><strong>{wallpapers.length}</strong><span>renders</span></div>
        <div><HardDrive size={16} /><strong>{assets.length}</strong><span>assets · {formatBytes(totalBytes)}</span></div>
        <div><ArchiveRestore size={16} /><strong>{state.recovery.length}</strong><span>recovery snapshots</span></div>
      </div>

      {state.recovery.length > 0 ? (
        <button type="button" className="recovery-banner compact" onClick={() => studio.openRecoveryPrompt()}>
          <Clock3 size={16} />
          <span>
            <strong>Unsaved work available.</strong> {state.recovery.length} autosaved snapshot{state.recovery.length === 1 ? "" : "s"} can be recovered.
          </span>
          <Badge tone="gold">Recover</Badge>
        </button>
      ) : null}

      <div className="library-toolbar">
        <Tabs
          value={tab}
          onChange={setTab}
          options={[
            { value: "projects", label: "Projects", count: projects.length, icon: <Layers size={14} /> },
            { value: "wallpapers", label: "Wallpapers", count: wallpapers.length, icon: <ImageIcon size={14} /> },
            { value: "assets", label: "Assets", count: assets.length, icon: <HardDrive size={14} /> },
          ]}
        />
        <div className="search-field">
          <Search size={15} />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search library…" />
        </div>
      </div>

      {tab === "assets" ? (
        <div className="filter-bar compact">
          <Segmented
            size="sm"
            value={assetFilter}
            onChange={setAssetFilter}
            options={[
              { value: "all", label: "All" },
              { value: "characters", label: "Characters" },
              { value: "backgrounds", label: "Backgrounds" },
              { value: "uploads", label: "Uploads" },
              { value: "fonts", label: "Fonts" },
              { value: "favorites", label: "Favorites" },
            ]}
          />
          <div className="asset-toolbar-actions">
            <Button variant="secondary" size="sm" icon={<Upload size={14} />} onClick={() => void studio.importAssets()}>
              Import images
            </Button>
            <Button variant="ghost" size="sm" icon={<Download size={14} />} onClick={() => void studio.importFonts()}>
              Import fonts
            </Button>
          </div>
        </div>
      ) : null}

      {tab === "projects" ? (
        filteredProjects.length === 0 ? (
          <EmptyState
            icon={<Layers size={28} />}
            title={query ? "No projects match" : "No projects yet"}
            description={query ? "Try another search." : "Create a wallpaper or open an existing .gwg archive."}
            action={<Button variant="gold" onClick={() => studio.setNewProjectOpen(true)}>New wallpaper</Button>}
          />
        ) : (
          <div className="card-grid project-grid">
            {filteredProjects.map((record: ProjectRecord) => (
              <ProjectCard
                key={record.id}
                record={record}
                onOpen={() => void studio.openProjectRecord(record)}
                onFavorite={() => void studio.toggleProjectFavorite(record)}
                onDelete={() => void studio.deleteProject(record)}
                onPackage={() => void packageProject(record.id)}
              />
            ))}
          </div>
        )
      ) : null}

      {tab === "wallpapers" ? (
        filteredWallpapers.length === 0 ? (
          <EmptyState
            icon={<ImageIcon size={28} />}
            title={query ? "No wallpapers match" : "No rendered wallpapers yet"}
            description="Use “Set wallpaper” or export a project to generate full-resolution renders."
            action={state.project ? <Button variant="gold" onClick={() => studio.setPage("editor")}>Open editor</Button> : undefined}
          />
        ) : (
          <div className="card-grid wallpaper-grid">
            {filteredWallpapers.map((record) => (
              <WallpaperCard
                key={record.id}
                record={record}
                onApply={() => void studio.applyStoredWallpaper(record.id)}
                onReveal={() => void revealWallpaper(record)}
                onFavorite={() => void toggleWallpaperFavorite(record)}
                onDelete={() => void deleteWallpaper(record)}
              />
            ))}
          </div>
        )
      ) : null}

      {tab === "assets" ? (
        filteredAssets.length === 0 ? (
          <EmptyState icon={<HardDrive size={28} />} title="No assets in this view" description="Import PNG, JPEG, WebP, GIF, SVG, TTF, OTF, or WOFF files." action={<Button onClick={() => void studio.importAssets()}>Import assets</Button>} />
        ) : (
          <div className="asset-grid">
            {filteredAssets.map((asset) => (
              <AssetCard
                key={asset.id}
                asset={asset}
                onAdd={() => addAsset(asset)}
                onFavorite={() => void toggleAssetFavorite(asset)}
                onDelete={() => void deleteAsset(asset)}
                onLocate={() => void locateAsset(asset)}
              />
            ))}
          </div>
        )
      ) : null}

      <div className="library-footer">
        <div>
          <strong>Storage location</strong>
          <span>{library?.paths.root}</span>
        </div>
        <div className="library-footer-actions">
          <Button variant="ghost" size="sm" onClick={() => void api.app.openPath(library?.paths.root ?? "")}>
            Open data folder
          </Button>
          <Button
            variant="ghost"
            size="sm"
            icon={<Trash2 size={14} />}
            onClick={() => {
              if (!window.confirm("Clear all recovery snapshots? Unsaved projects will be lost.")) return;
              void Promise.all(state.recovery.map((entry) => api.projects.recoveryDelete(entry.id)))
                .then(() => studio.refreshRecovery())
                .then(() => studio.toast("Recovery snapshots cleared.", "success"))
                .catch((error) => studio.toast(errorMessage(error), "error"));
            }}
            disabled={state.recovery.length === 0}
          >
            Clear recovery
          </Button>
        </div>
      </div>
    </div>
  );
}
