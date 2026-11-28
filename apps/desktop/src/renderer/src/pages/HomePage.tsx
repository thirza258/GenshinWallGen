import { BUILTIN_TEMPLATES, CHARACTERS } from "@gwg/core";
import {
  ArrowRight,
  Clock3,
  Download,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  LayoutTemplate,
  Monitor,
  Palette,
  Play,
  Plus,
  ShieldCheck,
  Sparkles,
  Users,
  Wand2,
} from "lucide-react";
import { api, builtinUrl, errorMessage, formatDate, timeAgo } from "../lib/api";
import { studio, useStudio } from "../lib/store";
import { ProjectCard, TemplateCard } from "../components/cards";
import { Badge, Button, SectionTitle } from "../components/ui";

export function HomePage() {
  const state = useStudio();
  const library = state.library;
  const projects = library?.projects ?? [];
  const wallpapers = library?.wallpapers ?? [];
  const assets = library?.assets ?? [];
  const templates = library?.templates ?? [];
  const recent = (library?.recentProjects ?? [])
    .map((id) => projects.find((record) => record.id === id))
    .filter((record): record is NonNullable<typeof record> => Boolean(record))
    .slice(0, 3);
  const featured = BUILTIN_TEMPLATES[0]!;
  const featuredPreview = builtinUrl(`template-previews/${featured.id}.png`);
  const project = state.project;
  const characterCount = assets.filter((asset) => asset.category === "characters").length;

  const packageProject = async (id: string) => {
    try {
      const result = await api.projects.package(id);
      if (!result.canceled && result.path) studio.toast("Project packaged.", "success");
    } catch (error) {
      studio.toast(errorMessage(error), "error");
    }
  };

  return (
    <div className="page home-page">
      {state.recovery.length > 0 && state.recoveryPrompt === null ? (
        <button type="button" className="recovery-banner" onClick={() => studio.openRecoveryPrompt()}>
          <Clock3 size={17} />
          <span>
            <strong>{state.recovery.length} autosaved snapshot{state.recovery.length === 1 ? "" : "s"}</strong> from a previous session. Recover your work.
          </span>
          <ArrowRight size={16} />
        </button>
      ) : null}

      <section className="home-hero">
        <div className="hero-copy">
          <span className="eyebrow">
            <ShieldCheck size={13} /> LOCAL-FIRST WALLPAPER STUDIO
          </span>
          <h1>
            Craft Teyvat,
            <br />
            <em>layer by layer.</em>
          </h1>
          <p>
            A structured wallpaper editor for desktop. Compose original art, typography, widgets, and effects — then export
            pixel-perfect images or set them straight to your displays. No cloud required.
          </p>
          <div className="hero-actions">
            <Button variant="gold" size="lg" icon={<Plus size={17} />} onClick={() => studio.setNewProjectOpen(true)}>
              New wallpaper
            </Button>
            <Button variant="secondary" size="lg" icon={<FolderOpen size={17} />} onClick={() => void studio.openProject()}>
              Open project
            </Button>
            {project ? (
              <Button variant="ghost" size="lg" icon={<Play size={17} />} onClick={() => studio.setPage("editor")}>
                Resume “{project.name}”
              </Button>
            ) : null}
          </div>
          <div className="hero-stats">
            <div>
              <strong>{projects.length}</strong>
              <span>projects</span>
            </div>
            <div>
              <strong>{wallpapers.length}</strong>
              <span>renders</span>
            </div>
            <div>
              <strong>{characterCount || CHARACTERS.length}</strong>
              <span>portraits</span>
            </div>
            <div>
              <strong>{BUILTIN_TEMPLATES.length + templates.length}</strong>
              <span>templates</span>
            </div>
          </div>
        </div>

        <div className="hero-visual">
          <div className="hero-frame">
            <img src={featuredPreview} alt={`${featured.name} template preview`} />
            <div className="hero-frame-caption">
              <div>
                <span>FEATURED TEMPLATE</span>
                <strong>{featured.name}</strong>
              </div>
              <button type="button" className="btn btn-gold btn-sm" onClick={() => studio.useTemplate(featured)}>
                Use template
              </button>
            </div>
          </div>
          <div className="hero-float hero-float-top">
            <Layers size={16} />
            <div>
              <strong>Structured layers</strong>
              <span>Every element stays editable</span>
            </div>
          </div>
          <div className="hero-float hero-float-bottom">
            <Monitor size={16} />
            <div>
              <strong>{state.monitors.length || 1} display{state.monitors.length === 1 ? "" : "s"} detected</strong>
              <span>Spanning &amp; per-monitor export</span>
            </div>
          </div>
        </div>
      </section>

      <section className="home-stats-row">
        <div className="stat-card">
          <span className="stat-icon"><Palette size={18} /></span>
          <div>
            <strong>Structured projects</strong>
            <p>Layer documents, not flattened PNGs. Save, reopen, and remix forever.</p>
          </div>
        </div>
        <div className="stat-card">
          <span className="stat-icon"><ShieldCheck size={18} /></span>
          <div>
            <strong>Offline by default</strong>
            <p>Local asset library, autosave recovery, and a deterministic renderer.</p>
          </div>
        </div>
        <div className="stat-card">
          <span className="stat-icon"><Wand2 size={18} /></span>
          <div>
            <strong>Optional AI</strong>
            <p>Bring your own provider key, or use the offline design engine.</p>
          </div>
        </div>
      </section>

      {recent.length > 0 ? (
        <section className="home-section">
          <SectionTitle
            title="Continue creating"
            hint="Recently opened projects, autosaved and ready."
            action={
              <Button variant="ghost" size="sm" icon={<ArrowRight size={15} />} onClick={() => studio.setPage("library")}>
                All projects
              </Button>
            }
          />
          <div className="card-grid project-grid">
            {recent.map((record) => (
              <ProjectCard
                key={record.id}
                record={record}
                onOpen={() => void studio.openProjectRecord(record)}
                onFavorite={() => void studio.toggleProjectFavorite(record)}
                onDelete={() => void studio.deleteProject(record)}
                onPackage={() => void packageProject(record.id)}
              />
            ))}
            <button type="button" className="new-project-tile" onClick={() => studio.setNewProjectOpen(true)}>
              <Plus size={24} />
              <strong>New wallpaper</strong>
              <span>Blank canvas or curated template</span>
            </button>
          </div>
        </section>
      ) : (
        <section className="home-section">
          <SectionTitle title="Start your first project" hint="Three ways in — pick whichever fits your flow." />
          <div className="starter-grid">
            <button type="button" className="starter-card" onClick={() => studio.setNewProjectOpen(true)}>
              <span className="starter-icon"><Sparkles size={22} /></span>
              <strong>Start from a template</strong>
              <p>13 curated compositions, from AMOLED minimal to dual-monitor cinematic.</p>
              <span className="text-action">Create wallpaper <ArrowRight size={13} /></span>
            </button>
            <button type="button" className="starter-card" onClick={() => studio.setPage("characters")}>
              <span className="starter-icon"><Users size={22} /></span>
              <strong>Pick a character</strong>
              <p>Browse {CHARACTERS.length} original placeholder portraits across seven elements.</p>
              <span className="text-action">Open character browser <ArrowRight size={13} /></span>
            </button>
            <button type="button" className="starter-card" onClick={() => void studio.openProject()}>
              <span className="starter-icon"><FolderOpen size={22} /></span>
              <strong>Open a project</strong>
              <p>Load a portable <code>.gwg</code> archive, including its embedded assets.</p>
              <span className="text-action">Browse files <ArrowRight size={13} /></span>
            </button>
          </div>
        </section>
      )}

      <section className="home-section">
        <SectionTitle
          title="Template gallery"
          hint="Every template is a real layer stack you can edit, remix, and save as your own."
          action={
            <Button variant="ghost" size="sm" icon={<LayoutTemplate size={15} />} onClick={() => studio.setPage("templates")}>
              Browse all
            </Button>
          }
        />
        <div className="template-rail">
          {BUILTIN_TEMPLATES.slice(0, 6).map((template) => (
            <TemplateCard key={template.id} template={template} compact onUse={() => studio.useTemplate(template)} />
          ))}
        </div>
      </section>

      <section className="home-section home-split">
        <div>
          <SectionTitle title="Character browser" hint="Original abstract portraits with element palettes. Swap in your own licensed art anytime." action={<Button variant="ghost" size="sm" onClick={() => studio.setPage("characters")}>View all</Button>} />
          <div className="character-rail">
            {CHARACTERS.slice(0, 8).map((character) => (
              <button key={character.id} type="button" className="mini-character" onClick={() => studio.setPage("characters")}>
                <img src={api.library.assetUrl(character.assetId)} alt={character.name} loading="lazy" />
                <span style={{ color: character.colors.accent }}>{character.name}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="recent-renders">
          <SectionTitle title="Recent renders" hint="Wallpapers generated from this library." action={<Button variant="ghost" size="sm" onClick={() => studio.setPage("library")}>Library</Button>} />
          {wallpapers.length === 0 ? (
            <div className="mini-empty">
              <ImageIcon size={20} />
              <span>No renders yet. Export a project or set it as your wallpaper.</span>
            </div>
          ) : (
            <div className="render-list">
              {wallpapers.slice(0, 4).map((record) => (
                <button key={record.id} type="button" className="render-row" onClick={() => void studio.applyStoredWallpaper(record.id)}>
                  {record.thumbnail ? <img src={api.library.fileUrl(record.thumbnail)} alt="" loading="lazy" /> : <span className="render-fallback"><ImageIcon size={16} /></span>}
                  <span>
                    <strong>{record.projectName}</strong>
                    <em>
                      {record.width}×{record.height} · {record.format.toUpperCase()} · {timeAgo(record.createdAt)}
                    </em>
                  </span>
                  <Badge tone="gold">{record.target === "wallpaper-all" ? "span" : "primary"}</Badge>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="home-section how-section">
        <SectionTitle title="Built like a studio, not a generator" hint="The renderer is isolated from the UI and shared by the live canvas, export worker, tests, and CLI." />
        <div className="how-grid">
          <div className="how-card">
            <span className="how-number">01</span>
            <Layers size={20} />
            <strong>Compose</strong>
            <p>Backgrounds, character art, text, shapes, widgets, and effects stack in a predictable, schema-validated document.</p>
          </div>
          <div className="how-card">
            <span className="how-number">02</span>
            <Download size={20} />
            <strong>Render</strong>
            <p>The same Canvas2D engine powers previews and full-resolution exports in a background process, so the UI stays responsive.</p>
          </div>
          <div className="how-card">
            <span className="how-number">03</span>
            <Monitor size={20} />
            <strong>Apply</strong>
            <p>Detect displays, render spanning art for multi-monitor setups, set the desktop wallpaper, and schedule rotations.</p>
          </div>
        </div>
      </section>

      <footer className="home-footer">
        <span>GenshinWallGen Desktop · local-first · unofficial fan tool</span>
        <span>
          {library?.app.platform} {library?.app.arch} · Electron {library?.app.electron} · saved {library ? formatDate(new Date().toISOString()) : ""}
        </span>
      </footer>
    </div>
  );
}
