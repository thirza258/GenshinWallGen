import { AlertTriangle, CheckCircle2, Cloud, HardDrive, Loader2, WifiOff } from "lucide-react";
import { formatDate } from "../lib/api";
import { useStudio } from "../lib/store";

export function StatusBar() {
  const state = useStudio();
  const project = state.project;
  const autosaveSeconds = state.library?.settings.general.autosaveSeconds ?? 30;

  return (
    <footer className="statusbar">
      <div className="statusbar-group">
        <span className="status-app">GenshinWallGen Desktop</span>
        <span className="status-sep" />
        <span className="status-muted">v{state.library?.app.version ?? "0.1.0"}</span>
        {state.library?.app.isPackaged ? null : <span className="badge badge-teal">dev</span>}
      </div>

      <div className="statusbar-group statusbar-center">
        {project ? (
          <>
            <span>
              {project.canvas.width} × {project.canvas.height}
            </span>
            <span className="status-sep" />
            <span>{project.layers.length} layers</span>
            <span className="status-sep" />
            <span className={state.dirty ? "status-dirty" : "status-ok"}>
              {state.dirty ? (
                <>
                  <AlertTriangle size={12} /> Unsaved
                </>
              ) : (
                <>
                  <CheckCircle2 size={12} /> Saved
                </>
              )}
            </span>
            <span className="status-sep" />
            <span>
              {state.lastAutosaveAt ? `Autosaved ${formatDate(state.lastAutosaveAt)}` : `Autosave every ${autosaveSeconds}s`}
            </span>
          </>
        ) : (
          <span className="status-muted">
            {state.library?.projects.length ?? 0} projects · {state.library?.wallpapers.length ?? 0} wallpapers ·{" "}
            {state.library?.assets.length ?? 0} assets
          </span>
        )}
      </div>

      <div className="statusbar-group">
        {state.exporting ? (
          <span className="status-render">
            <Loader2 size={12} className="spin" />
            {state.exportMessage ?? "Rendering"} {state.exportProgress !== null ? `${Math.round(state.exportProgress * 100)}%` : ""}
          </span>
        ) : null}
        <span className="status-muted">
          <HardDrive size={12} /> local-first
        </span>
        <span className="status-sep" />
        <span className={state.online ? "status-muted" : "status-offline"}>
          {state.online ? <Cloud size={12} /> : <WifiOff size={12} />}
          {state.online ? "online" : "offline"}
        </span>
      </div>
    </footer>
  );
}
