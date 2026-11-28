import { Download, Eye, Monitor, PanelLeft, PanelRight, Save, Sparkles } from "lucide-react";
import { studio, useStudio } from "../lib/store";
import { CanvasStage } from "../components/CanvasStage";
import { EditorSidebar } from "../components/EditorSidebar";
import { Inspector } from "../components/Inspector";
import { Button, Spinner } from "../components/ui";

export function EditorPage() {
  const state = useStudio();
  const project = state.project;

  if (!project) {
    return (
      <div className="page editor-empty">
        <div className="editor-empty-card">
          <span className="empty-icon"><Sparkles size={28} /></span>
          <h1>No project open</h1>
          <p>Create a wallpaper or open a .gwg archive to start editing.</p>
          <div className="inline-buttons">
            <Button variant="gold" onClick={() => studio.setNewProjectOpen(true)}>New wallpaper</Button>
            <Button variant="secondary" onClick={() => void studio.openProject()}>Open project</Button>
            <Button variant="ghost" onClick={() => studio.setPage("templates")}>Browse templates</Button>
          </div>
        </div>
      </div>
    );
  }

  const defaultTarget = state.library?.settings.wallpaper.defaultTarget ?? "all";

  return (
    <div className={`editor-page ${state.sidebarCollapsed ? "sidebar-collapsed" : ""} ${state.inspectorCollapsed ? "inspector-collapsed" : ""}`}>
      <div className="editor-topbar">
        <div className="editor-title">
          <input
            className="project-name-input"
            value={project.name}
            onChange={(event) => studio.renameProject(event.target.value)}
            aria-label="Project name"
          />
          <span className={`save-state ${state.dirty ? "is-dirty" : ""}`}>
            {state.saving ? "Saving…" : state.dirty ? "Unsaved changes" : state.lastSavedAt ? "Saved" : "Draft"}
          </span>
        </div>
        <div className="editor-topbar-actions">
          <button type="button" className="toolbar-toggle" onClick={() => studio.setSidebarCollapsed(!state.sidebarCollapsed)} title="Toggle layers panel">
            <PanelLeft size={16} />
          </button>
          <Button variant="ghost" size="sm" icon={<Eye size={15} />} onClick={() => studio.setPreviewOpen(true)}>
            Preview
          </Button>
          <Button
            variant="secondary"
            size="sm"
            icon={<Monitor size={15} />}
            onClick={() => void studio.setWallpaper(defaultTarget === "primary" ? "wallpaper-primary" : "wallpaper-all")}
            disabled={state.exporting}
          >
            Set wallpaper
          </Button>
          <Button variant="secondary" size="sm" icon={<Download size={15} />} onClick={() => window.dispatchEvent(new CustomEvent("gwg:export"))} disabled={state.exporting}>
            Export
          </Button>
          <Button variant="gold" size="sm" icon={<Save size={15} />} onClick={() => void studio.save()} disabled={state.saving}>
            {state.saving ? "Saving…" : "Save"}
          </Button>
          <button type="button" className="toolbar-toggle" onClick={() => studio.setInspectorCollapsed(!state.inspectorCollapsed)} title="Toggle inspector">
            <PanelRight size={16} />
          </button>
        </div>
      </div>

      <div className="editor-body">
        <EditorSidebar />
        <CanvasStage />
        <Inspector />
      </div>

      {state.exporting ? (
        <div className="render-overlay">
          <div className="render-card">
            <Spinner label={state.exportMessage ?? "Rendering wallpaper"} />
            <div className="progress-track">
              <div style={{ width: `${Math.round((state.exportProgress ?? 0) * 100)}%` }} />
            </div>
            <span>{Math.round((state.exportProgress ?? 0) * 100)}%</span>
            <Button variant="ghost" size="sm" onClick={() => void studio.cancelExport()}>Cancel</Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
