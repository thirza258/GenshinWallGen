import { BUILTIN_TEMPLATES, CHARACTERS, TEMPLATE_CATEGORIES, type WallpaperTemplate } from "@gwg/core";
import { Download, LayoutTemplate, Search, Sparkles, Upload } from "lucide-react";
import { useMemo, useState } from "react";
import { api, errorMessage } from "../lib/api";
import { studio, useStudio } from "../lib/store";
import { TemplateCard } from "../components/cards";
import { TemplateSaveDialog } from "../components/dialogs";
import { Button, EmptyState, SectionTitle, Select } from "../components/ui";

const ALL = "All";

export function TemplatesPage() {
  const state = useStudio();
  const [category, setCategory] = useState(ALL);
  const [query, setQuery] = useState("");
  const [characterId, setCharacterId] = useState("");
  const [saveOpen, setSaveOpen] = useState(false);
  const userTemplates = state.library?.templates ?? [];

  const filtered = useMemo(() => {
    const search = query.trim().toLowerCase();
    return BUILTIN_TEMPLATES.filter((template) => {
      if (category !== ALL && template.category !== category) return false;
      if (!search) return true;
      return `${template.name} ${template.description} ${template.category}`.toLowerCase().includes(search);
    });
  }, [category, query]);

  const useTemplate = (template: WallpaperTemplate) => studio.useTemplate(template, characterId || undefined);

  const useUserTemplate = async (id: string) => {
    try {
      const template = await api.templates.read(id);
      if (!template) throw new Error("That template could not be read.");
      studio.useTemplate(template, characterId || undefined);
    } catch (error) {
      studio.toast(errorMessage(error), "error");
    }
  };

  const importTemplate = async () => {
    try {
      const result = await api.templates.import();
      if (result.canceled) return;
      await studio.refreshLibrary();
      studio.toast("Template imported.", "success");
    } catch (error) {
      studio.toast(errorMessage(error), "error");
    }
  };

  const deleteTemplate = async (id: string, name: string) => {
    if (!window.confirm(`Delete the template “${name}”?`)) return;
    try {
      await api.templates.delete(id);
      await studio.refreshLibrary();
      studio.toast("Template deleted.", "success");
    } catch (error) {
      studio.toast(errorMessage(error), "error");
    }
  };

  const exportTemplate = async (id: string, name: string) => {
    try {
      const result = await api.templates.export(id);
      if (!result.canceled && result.path) studio.toast(`Exported “${name}”.`, "success");
    } catch (error) {
      studio.toast(errorMessage(error), "error");
    }
  };

  return (
    <div className="page templates-page">
      <header className="page-header">
        <div>
          <span className="eyebrow"><LayoutTemplate size={13} /> COMPOSITIONS</span>
          <h1>Template gallery</h1>
          <p>Start from a complete layer stack. Every template is fully editable, and you can save your own compositions back to the library.</p>
        </div>
        <div className="page-actions">
          <Select value={characterId} onChange={setCharacterId} className="compact-select">
            <option value="">Keep template character</option>
            {CHARACTERS.map((character) => (
              <option key={character.id} value={character.id}>
                {character.name} · {character.element}
              </option>
            ))}
          </Select>
          <Button variant="secondary" icon={<Upload size={15} />} onClick={() => void importTemplate()}>
            Import
          </Button>
          <Button variant="gold" icon={<Sparkles size={15} />} onClick={() => setSaveOpen(true)} disabled={!state.project}>
            Save current as template
          </Button>
        </div>
      </header>

      <div className="filter-bar">
        <div className="search-field">
          <Search size={15} />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search templates…" />
        </div>
        <div className="chip-row">
          {[ALL, ...TEMPLATE_CATEGORIES].map((entry) => (
            <button key={entry} type="button" className={category === entry ? "chip is-active" : "chip"} onClick={() => setCategory(entry)}>
              {entry}
            </button>
          ))}
        </div>
      </div>

      <SectionTitle
        title={`${filtered.length} built-in template${filtered.length === 1 ? "" : "s"}`}
        hint={characterId ? `A character override will be applied when you use a template.` : "Pick any card to start a new project."}
      />
      {filtered.length === 0 ? (
        <EmptyState icon={<LayoutTemplate size={28} />} title="No templates match" description="Try a different category or search term." action={<Button onClick={() => { setCategory(ALL); setQuery(""); }}>Clear filters</Button>} />
      ) : (
        <div className="template-grid">
          {filtered.map((template) => (
            <TemplateCard key={template.id} template={template} onUse={() => useTemplate(template)} />
          ))}
        </div>
      )}

      <SectionTitle
        title="Your templates"
        hint="Saved from your own projects. Templates are portable .gwgt archives with their assets embedded."
        action={
          <Button variant="secondary" size="sm" icon={<Download size={14} />} onClick={() => void importTemplate()}>
            Import template
          </Button>
        }
      />
      {userTemplates.length === 0 ? (
        <div className="mini-empty">
          <Sparkles size={20} />
          <span>No custom templates yet. Open a project and choose “Save current as template”.</span>
        </div>
      ) : (
        <div className="template-grid">
          {userTemplates.map((record) => (
            <TemplateCard
              key={record.id}
              template={{
                id: record.id,
                name: record.name,
                description: "",
                category: (record.category as WallpaperTemplate["category"]) ?? "Minimal",
                canvas: { width: 1920, height: 1080, background: "#0b0e14", colorProfile: "srgb" },
                layers: [],
                assets: [],
                accent: "#4cc9f0",
                thumbnailColors: ["#0b0e14", "#4cc9f0"],
                builtin: false,
                version: 1,
              }}
              userRecord={record}
              onUse={() => void useUserTemplate(record.id)}
              onExport={() => void exportTemplate(record.id, record.name)}
              onDelete={() => void deleteTemplate(record.id, record.name)}
            />
          ))}
        </div>
      )}

      <TemplateSaveDialog open={saveOpen} onClose={() => setSaveOpen(false)} />
    </div>
  );
}
