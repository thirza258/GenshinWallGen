import {
  ArrowLeft,
  Download,
  Home,
  LayoutTemplate,
  Library,
  Redo2,
  Save,
  Settings,
  Sparkles,
  Undo2,
  Users,
} from "lucide-react";
import { studio, useStudio } from "../lib/store";
import { IconButton } from "./ui";

const NAV = [
  { id: "home", label: "Home", icon: Home },
  { id: "templates", label: "Templates", icon: LayoutTemplate },
  { id: "characters", label: "Characters", icon: Users },
  { id: "library", label: "Library", icon: Library },
  { id: "settings", label: "Settings", icon: Settings },
] as const;

export function TitleBar() {
  const state = useStudio();
  const project = state.project;

  return (
    <header className="titlebar">
      <div className="titlebar-brand" onClick={() => studio.setPage("home")} role="button" tabIndex={0} onKeyDown={(event) => event.key === "Enter" && studio.setPage("home")}>
        <img src="gwg://builtin/icons/tray@2x.png" alt="" className="brand-mark" />
        <span className="brand-name">
          Genshin<span>WallGen</span>
        </span>
        <span className="brand-tag">STUDIO</span>
      </div>

      <nav className="titlebar-nav">
        {state.page === "editor" ? (
          <button type="button" className="nav-back" onClick={() => studio.setPage("home")}>
            <ArrowLeft size={15} />
            Projects
          </button>
        ) : null}
        {NAV.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              className={state.page === item.id ? "is-active" : ""}
              onClick={() => studio.setPage(item.id)}
            >
              <Icon size={15} />
              {item.label}
            </button>
          );
        })}
        {project ? (
          <button type="button" className={state.page === "editor" ? "is-active" : ""} onClick={() => studio.setPage("editor")}>
            <Sparkles size={15} />
            Editor
          </button>
        ) : null}
      </nav>

      <div className="titlebar-actions">
        {project ? (
          <>
            <div className="project-chip" title={state.projectPath ?? "Not saved yet"}>
              <span className="project-chip-name">{project.name}</span>
              {state.dirty ? <span className="dirty-dot" title="Unsaved changes" /> : null}
            </div>
            <IconButton label="Undo (Ctrl+Z)" onClick={() => studio.undoAction()} disabled={state.undo.length === 0}>
              <Undo2 size={17} />
            </IconButton>
            <IconButton label="Redo (Ctrl+Shift+Z)" onClick={() => studio.redoAction()} disabled={state.redo.length === 0}>
              <Redo2 size={17} />
            </IconButton>
            <IconButton label="Save project (Ctrl+S)" onClick={() => void studio.save()} disabled={state.saving}>
              <Save size={17} />
            </IconButton>
            <IconButton label="Export wallpaper (Ctrl+E)" onClick={() => window.dispatchEvent(new CustomEvent("gwg:export"))}>
              <Download size={17} />
            </IconButton>
            <button type="button" className="btn btn-gold btn-sm ai-button" onClick={() => studio.setAiOpen(true)}>
              <Sparkles size={15} />
              AI Studio
            </button>
          </>
        ) : (
          <button type="button" className="btn btn-gold btn-sm" onClick={() => studio.setNewProjectOpen(true)}>
            <Sparkles size={15} />
            New Wallpaper
          </button>
        )}
      </div>
    </header>
  );
}
