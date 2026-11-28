import { AlertTriangle, RefreshCw, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { AboutDialog, AiPanel, ExportDialog, NewProjectDialog, PreviewDialog, RecoveryDialog } from "./components/dialogs";
import { StatusBar } from "./components/StatusBar";
import { TitleBar } from "./components/TitleBar";
import { Toasts } from "./components/Toasts";
import { Button } from "./components/ui";
import { ensureFonts } from "./lib/render";
import { studio, useStudio } from "./lib/store";
import { CharactersPage } from "./pages/CharactersPage";
import { EditorPage } from "./pages/EditorPage";
import { HomePage } from "./pages/HomePage";
import { LibraryPage } from "./pages/LibraryPage";
import { SettingsPage } from "./pages/SettingsPage";
import { TemplatesPage } from "./pages/TemplatesPage";

function BootScreen() {
  const state = useStudio();
  if (state.fatalError) {
    return (
      <div className="boot-screen">
        <div className="boot-card">
          <span className="boot-icon is-error">
            <AlertTriangle size={26} />
          </span>
          <h1>GenshinWallGen could not start</h1>
          <p>{state.fatalError}</p>
          <Button variant="gold" icon={<RefreshCw size={15} />} onClick={() => window.location.reload()}>
            Retry
          </Button>
        </div>
      </div>
    );
  }
  return (
    <div className="boot-screen">
      <div className="boot-card">
        <span className="boot-icon">
          <Sparkles size={26} />
        </span>
        <h1>GenshinWallGen</h1>
        <p>Preparing your local studio…</p>
        <div className="boot-progress">
          <span />
        </div>
      </div>
    </div>
  );
}

export function App() {
  const state = useStudio();
  const [exportOpen, setExportOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);

  useEffect(() => {
    void studio.initialize();
  }, []);

  useEffect(() => {
    document.documentElement.dataset.platform = state.library?.app.platform ?? "linux";
  }, [state.library?.app.platform]);

  useEffect(() => {
    if (state.ready) void ensureFonts(state.fonts);
  }, [state.ready, state.fonts]);

  useEffect(() => {
    const openExport = () => setExportOpen(true);
    window.addEventListener("gwg:export", openExport);
    return () => window.removeEventListener("gwg:export", openExport);
  }, []);

  useEffect(() => {
    const seconds = state.library?.settings.general.autosaveSeconds ?? 30;
    const timer = window.setInterval(() => void studio.autosave(), Math.max(10, seconds) * 1000);
    return () => window.clearInterval(timer);
  }, [state.library?.settings.general.autosaveSeconds]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const snapshot = studio.getSnapshot();
      if (!snapshot.project || snapshot.page !== "editor") return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
      if (event.key === "Escape") {
        studio.select([]);
        return;
      }
      const step = event.shiftKey ? 10 : 1;
      const delta: Record<string, [number, number]> = {
        ArrowLeft: [-step, 0],
        ArrowRight: [step, 0],
        ArrowUp: [0, -step],
        ArrowDown: [0, step],
      };
      const offset = delta[event.key];
      if (offset && snapshot.selection.length > 0) {
        event.preventDefault();
        studio.nudgeSelected(offset[0], offset[1]);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    return window.gwg.menu.onAction((action) => {
      const snapshot = studio.getSnapshot();
      switch (action) {
        case "new-project":
          studio.setNewProjectOpen(true);
          break;
        case "open-project":
          void studio.openProject();
          break;
        case "save-project":
          void studio.save();
          break;
        case "save-project-as":
          void studio.save(true);
          break;
        case "export-wallpaper":
          setExportOpen(true);
          break;
        case "open-preview":
          if (snapshot.project) studio.setPreviewOpen(true);
          break;
        case "open-settings":
          studio.setPage("settings");
          break;
        case "open-home":
          studio.setPage("home");
          break;
        case "open-templates":
          studio.setPage("templates");
          break;
        case "open-characters":
          studio.setPage("characters");
          break;
        case "open-library":
          studio.setPage("library");
          break;
        case "undo":
          studio.undoAction();
          break;
        case "redo":
          studio.redoAction();
          break;
        case "duplicate-layer":
          studio.duplicateSelected();
          break;
        case "delete-layer":
          studio.removeSelected();
          break;
        case "zoom-in":
          studio.setZoom(snapshot.zoom * 1.2);
          break;
        case "zoom-out":
          studio.setZoom(snapshot.zoom / 1.2);
          break;
        case "zoom-fit":
          studio.setZoom(1, true);
          break;
        case "set-wallpaper":
          void studio.setWallpaper(
            snapshot.library?.settings.wallpaper.defaultTarget === "primary" ? "wallpaper-primary" : "wallpaper-all",
          );
          break;
        case "next-wallpaper":
          void studio.nextRotation();
          break;
        case "open-ai":
          studio.setAiOpen(true);
          break;
        case "about":
          setAboutOpen(true);
          break;
        default:
          break;
      }
    });
  }, []);

  if (!state.ready) {
    return (
      <div className={`app-shell platform-${state.library?.app.platform ?? "linux"}`}>
        <BootScreen />
      </div>
    );
  }

  const page =
    state.page === "editor" ? (
      <EditorPage />
    ) : state.page === "templates" ? (
      <TemplatesPage />
    ) : state.page === "characters" ? (
      <CharactersPage />
    ) : state.page === "library" ? (
      <LibraryPage />
    ) : state.page === "settings" ? (
      <SettingsPage />
    ) : (
      <HomePage />
    );

  return (
    <div className={`app-shell platform-${state.library?.app.platform ?? "linux"} page-${state.page}`}>
      <TitleBar />
      <main className="app-main">{page}</main>
      <StatusBar />
      <NewProjectDialog />
      <ExportDialog open={exportOpen} onClose={() => setExportOpen(false)} />
      <PreviewDialog
        open={state.previewOpen}
        onClose={() => studio.setPreviewOpen(false)}
        onExport={() => {
          studio.setPreviewOpen(false);
          setExportOpen(true);
        }}
      />
      <AiPanel />
      <RecoveryDialog />
      <AboutDialog open={aboutOpen} onClose={() => setAboutOpen(false)} />
      <Toasts />
    </div>
  );
}
