import { BUILTIN_TEMPLATES, CHARACTERS, ELEMENT_COLORS, ELEMENT_GLYPHS, ELEMENTS, getCharacter } from "@gwg/core";
import { ArrowRight, Search, Sparkles, Star, UserPlus } from "lucide-react";
import { useMemo, useState } from "react";
import { api } from "../lib/api";
import { studio, useStudio } from "../lib/store";
import { CharacterCard } from "../components/cards";
import { Badge, Button, EmptyState, Segmented } from "../components/ui";

const SUGGESTED: Record<string, string> = {
  furina: "aurora-furina",
  neuvillette: "neuvillette-minimal",
  raiden: "eternal-euthymia",
  "raiden-shogun": "eternal-euthymia",
  nahida: "akasha-wisdom",
  arlecchino: "noir-balemoon",
  zhongli: "amoled-noir",
  yae: "sakura-reverie",
  "yae-miko": "sakura-reverie",
  lyney: "cinematic-lyney",
  lynette: "noir-balemoon",
  kazuha: "ultrawide-horizon",
  "kaedehara-kazuha": "ultrawide-horizon",
  wanderer: "mobile-focalors",
  "hu-tao": "amoled-noir",
  ganyu: "sakura-reverie",
  nilou: "akasha-wisdom",
};

export function CharactersPage() {
  const state = useStudio();
  const [query, setQuery] = useState("");
  const [element, setElement] = useState<string>("All");
  const [rarity, setRarity] = useState<"all" | "5" | "4">("all");
  const [selectedId, setSelectedId] = useState<string>(CHARACTERS[0]?.id ?? "");
  const selected = getCharacter(selectedId) ?? CHARACTERS[0]!;
  const hasProject = Boolean(state.project);
  const suggestedTemplate = SUGGESTED[selected.id] ?? BUILTIN_TEMPLATES[0]!.id;

  const filtered = useMemo(() => {
    const search = query.trim().toLowerCase();
    return CHARACTERS.filter((character) => {
      if (element !== "All" && character.element !== element) return false;
      if (rarity !== "all" && character.rarity !== Number(rarity)) return false;
      if (!search) return true;
      return `${character.name} ${character.region} ${character.weapon} ${character.element}`.toLowerCase().includes(search);
    });
  }, [query, element, rarity]);

  const createWallpaper = () => {
    const template = BUILTIN_TEMPLATES.find((entry) => entry.id === suggestedTemplate) ?? BUILTIN_TEMPLATES[0];
    studio.newProject({
      name: `${selected.name} Wallpaper`,
      width: 1920,
      height: 1080,
      templateId: template?.id,
      characterId: selected.id,
    });
  };

  return (
    <div className="page characters-page">
      <header className="page-header">
        <div>
          <span className="eyebrow"><UserPlus size={13} /> CHARACTER BROWSER</span>
          <h1>76 portraits, seven elements</h1>
          <p>
            Original abstract character portraits generated for this project — never official game renders. Import your own art
            to replace any portrait in the asset library.
          </p>
        </div>
        <div className="page-actions">
          <Badge tone="teal">{CHARACTERS.length} characters</Badge>
          <Badge tone="gold">placeholder art</Badge>
        </div>
      </header>

      <div className="filter-bar">
        <div className="search-field">
          <Search size={15} />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by name, region, weapon…" />
        </div>
        <div className="chip-row element-chips">
          <button type="button" className={element === "All" ? "chip is-active" : "chip"} onClick={() => setElement("All")}>
            All
          </button>
          {ELEMENTS.map((entry) => (
            <button
              key={entry}
              type="button"
              className={element === entry ? "chip is-active" : "chip"}
              style={element === entry ? { borderColor: ELEMENT_COLORS[entry], color: ELEMENT_COLORS[entry] } : undefined}
              onClick={() => setElement(entry)}
            >
              <span style={{ color: ELEMENT_COLORS[entry] }}>{ELEMENT_GLYPHS[entry]}</span> {entry}
            </button>
          ))}
        </div>
        <Segmented
          size="sm"
          value={rarity}
          onChange={setRarity}
          options={[
            { value: "all", label: "All rarities" },
            { value: "5", label: "5★" },
            { value: "4", label: "4★" },
          ]}
        />
      </div>

      <div className="characters-layout">
        <div className="characters-main">
          {filtered.length === 0 ? (
            <EmptyState icon={<Search size={28} />} title="No characters found" description="Try another name, element, or rarity." action={<Button onClick={() => { setQuery(""); setElement("All"); setRarity("all"); }}>Reset filters</Button>} />
          ) : (
            <div className="character-grid">
              {filtered.map((character) => (
                <CharacterCard
                  key={character.id}
                  character={character}
                  selected={character.id === selected.id}
                  onClick={() => setSelectedId(character.id)}
                />
              ))}
            </div>
          )}
        </div>

        <aside className="character-detail">
          <div className="character-detail-portrait" style={{ background: `radial-gradient(circle at 50% 30%, ${selected.colors.accent}33, transparent 65%)` }}>
            <img src={api.library.assetUrl(selected.assetId)} alt={selected.name} />
            <span className="detail-element" style={{ color: ELEMENT_COLORS[selected.element], borderColor: `${ELEMENT_COLORS[selected.element]}66` }}>
              {ELEMENT_GLYPHS[selected.element]} {selected.element}
            </span>
          </div>
          <div className="character-detail-body">
            <span className="eyebrow">FEATURED CHARACTER</span>
            <h2>{selected.name}</h2>
            <p className="character-title">{selected.title}</p>
            <div className="character-meta-grid">
              <div>
                <span>Element</span>
                <strong style={{ color: ELEMENT_COLORS[selected.element] }}>{selected.element}</strong>
              </div>
              <div>
                <span>Weapon</span>
                <strong>{selected.weapon}</strong>
              </div>
              <div>
                <span>Region</span>
                <strong>{selected.region}</strong>
              </div>
              <div>
                <span>Version</span>
                <strong>{selected.version}</strong>
              </div>
            </div>
            <div className="rarity-row">
              {Array.from({ length: selected.rarity }, (_, index) => (
                <Star key={index} size={15} fill="currentColor" />
              ))}
              <span>{selected.rarity}-star</span>
            </div>
            <div className="palette-row">
              {[selected.colors.deep, selected.colors.accent, selected.colors.light].map((color) => (
                <span key={color} style={{ background: color }} title={color} />
              ))}
            </div>
            <div className="detail-actions">
              <Button variant="gold" icon={<Sparkles size={16} />} onClick={createWallpaper}>
                New wallpaper with {selected.name}
              </Button>
              <Button
                variant="secondary"
                icon={<UserPlus size={16} />}
                onClick={() => {
                  if (hasProject) studio.addCharacter(selected);
                  else createWallpaper();
                }}
              >
                {hasProject ? "Add to current canvas" : "Start a project"}
              </Button>
            </div>
            <button type="button" className="text-action detail-template-link" onClick={() => studio.setPage("templates")}>
              Suggested template: {BUILTIN_TEMPLATES.find((entry) => entry.id === suggestedTemplate)?.name ?? "Aurora Reverie"}
              <ArrowRight size={13} />
            </button>
            <p className="detail-note">
              This portrait is an original abstract placeholder. Use the Library → Assets panel to import licensed artwork and
              replace it without changing the project layout.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
