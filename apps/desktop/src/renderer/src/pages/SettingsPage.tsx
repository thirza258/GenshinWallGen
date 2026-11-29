import type { AiProvider, Settings } from "@shared/types";
import {
  Check,
  ChevronRight,
  Cpu,
  ExternalLink,
  FolderOpen,
  HardDrive,
  KeyRound,
  Monitor,
  Palette,
  Play,
  RotateCw,
  Save,
  Shield,
  Sparkles,
  Upload,
} from "lucide-react";
import { useEffect, useState } from "react";
import { api, errorMessage } from "../lib/api";
import { studio, useStudio } from "../lib/store";
import { Badge, Button, ColorField, Field, NumberInput, SectionTitle, Segmented, Select, Slider, Spinner, Toggle } from "../components/ui";

const PROVIDER_URLS: Record<AiProvider, string> = {
  openai: "https://api.openai.com/v1",
  openrouter: "https://openrouter.ai/api/v1",
  gemini: "https://generativelanguage.googleapis.com/v1beta",
  ollama: "http://127.0.0.1:11434",
  custom: "",
};

const PROVIDER_MODELS: Record<AiProvider, string> = {
  openai: "gpt-4o-mini",
  openrouter: "openrouter/free",
  gemini: "gemini-2.0-flash",
  ollama: "llama3.2",
  custom: "",
};

type Section = "general" | "rendering" | "wallpaper" | "ai" | "privacy" | "storage" | "about";

const SECTIONS: Array<{ id: Section; label: string; icon: typeof Palette }> = [
  { id: "general", label: "General", icon: Palette },
  { id: "rendering", label: "Rendering", icon: Cpu },
  { id: "wallpaper", label: "Wallpaper", icon: Monitor },
  { id: "ai", label: "AI providers", icon: Sparkles },
  { id: "privacy", label: "Privacy", icon: Shield },
  { id: "storage", label: "Storage", icon: HardDrive },
  { id: "about", label: "About", icon: ChevronRight },
];

function cloneSettings(settings: Settings): Settings {
  return JSON.parse(JSON.stringify(settings)) as Settings;
}

export function SettingsPage() {
  const state = useStudio();
  const settings = state.library?.settings;
  const [section, setSection] = useState<Section>("general");
  const [draft, setDraft] = useState<Settings | null>(settings ? cloneSettings(settings) : null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [apiKey, setApiKey] = useState("");
  const [keyBusy, setKeyBusy] = useState(false);
  const [testBusy, setTestBusy] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string; models?: string[] } | null>(null);
  const [rotationStatus, setRotationStatus] = useState<{ enabled: boolean; paused: boolean; nextAt?: string } | null>(null);

  useEffect(() => {
    if (settings) {
      setDraft(cloneSettings(settings));
      setDirty(false);
    }
  }, [settings]);

  useEffect(() => {
    void api.wallpapers.rotationStatus().then(setRotationStatus).catch(() => undefined);
  }, [settings?.wallpaper.rotation]);

  if (!draft) {
    return (
      <div className="page settings-page">
        <Spinner label="Loading settings" />
      </div>
    );
  }

  const patch = (mutator: (next: Settings) => void) => {
    const next = cloneSettings(draft);
    mutator(next);
    setDraft(next);
    setDirty(true);
  };

  const save = async () => {
    setSaving(true);
    await studio.updateSettings(draft);
    setSaving(false);
    setDirty(false);
    studio.toast("Settings saved.", "success");
    const status = await api.wallpapers.rotationStatus().catch(() => null);
    setRotationStatus(status);
  };

  const saveKey = async () => {
    if (!apiKey.trim()) return;
    setKeyBusy(true);
    try {
      await api.ai.setKey(apiKey.trim());
      setApiKey("");
      await studio.refreshLibrary();
      studio.toast("API key stored with OS encryption.", "success");
    } catch (error) {
      studio.toast(errorMessage(error), "error");
    } finally {
      setKeyBusy(false);
    }
  };

  const testProvider = async () => {
    setTestBusy(true);
    setTestResult(null);
    try {
      if (dirty) await studio.updateSettings(draft);
      const result = await api.ai.test();
      setTestResult(result);
    } catch (error) {
      setTestResult({ ok: false, message: errorMessage(error) });
    } finally {
      setTestBusy(false);
    }
  };

  return (
    <div className="page settings-page">
      <header className="page-header">
        <div>
          <span className="eyebrow"><Palette size={13} /> PREFERENCES</span>
          <h1>Settings</h1>
          <p>Appearance, rendering, wallpaper behavior, optional AI providers, privacy, and local storage.</p>
        </div>
        <div className="page-actions">
          {dirty ? <Badge tone="gold">Unsaved changes</Badge> : <Badge tone="success"><Check size={11} /> Saved</Badge>}
          <Button variant="ghost" onClick={() => { setDraft(cloneSettings(settings!)); setDirty(false); }} disabled={!dirty}>
            Reset
          </Button>
          <Button variant="gold" icon={<Save size={15} />} onClick={() => void save()} disabled={saving || !dirty}>
            {saving ? "Saving…" : "Save settings"}
          </Button>
        </div>
      </header>

      <div className="settings-layout">
        <nav className="settings-nav">
          {SECTIONS.map((entry) => {
            const Icon = entry.icon;
            return (
              <button key={entry.id} type="button" className={section === entry.id ? "is-active" : ""} onClick={() => setSection(entry.id)}>
                <Icon size={16} />
                {entry.label}
              </button>
            );
          })}
          <div className="settings-nav-note">
            <Shield size={16} />
            <p>No telemetry is collected. AI calls only happen when you explicitly generate with a configured provider.</p>
          </div>
        </nav>

        <div className="settings-content">
          {section === "general" ? (
            <>
              <SectionTitle title="General" hint="App-wide appearance and defaults." />
              <div className="settings-card">
                <Field label="Theme" hint="The theme applies immediately after saving.">
                  <Segmented
                    value={draft.general.theme}
                    onChange={(value) => patch((next) => { next.general.theme = value; })}
                    options={[
                      { value: "dark", label: "Dark" },
                      { value: "light", label: "Light" },
                      { value: "system", label: "System" },
                    ]}
                  />
                </Field>
                <Field label="Interface language" hint="The current build ships an English interface. Localization hooks are in place for a later release.">
                  <Select value={draft.general.language} onChange={(value) => patch((next) => { next.general.language = value as Settings["general"]["language"]; })}>
                    <option value="en">English</option>
                    <option value="id">Bahasa Indonesia (preview)</option>
                    <option value="ja">日本語 (preview)</option>
                    <option value="zh">简体中文 (preview)</option>
                  </Select>
                </Field>
                <div className="settings-grid-2">
                  <Field label="Autosave interval" hint="Recovery snapshots are written in the background while editing.">
                    <NumberInput
                      value={draft.general.autosaveSeconds}
                      min={10}
                      max={600}
                      step={5}
                      suffix="sec"
                      onChange={(value) => patch((next) => { next.general.autosaveSeconds = value; })}
                    />
                  </Field>
                  <Field label="Default export format">
                    <Select value={draft.general.defaultExportFormat} onChange={(value) => patch((next) => { next.general.defaultExportFormat = value as Settings["general"]["defaultExportFormat"]; })}>
                      <option value="png">PNG · lossless</option>
                      <option value="jpeg">JPEG · small</option>
                      <option value="webp">WebP · balanced</option>
                    </Select>
                  </Field>
                </div>
                <Slider
                  label="Default export quality"
                  value={draft.general.defaultQuality}
                  min={0.3}
                  max={1}
                  step={0.01}
                  format={(value) => `${Math.round(value * 100)}%`}
                  onChange={(value) => patch((next) => { next.general.defaultQuality = value; })}
                />
              </div>
            </>
          ) : null}

          {section === "rendering" ? (
            <>
              <SectionTitle title="Rendering" hint="The Canvas2D renderer runs in a background utility process for exports." />
              <div className="settings-card">
                <Toggle
                  checked={draft.rendering.cacheEnabled}
                  onChange={(value) => patch((next) => { next.rendering.cacheEnabled = value; })}
                  label="Cache rendered wallpapers"
                  hint="Identical project + asset hashes reuse the previous render. Cache files live in the app data folder."
                />
                <div className="settings-grid-2">
                  <Field label="Cache limit">
                    <NumberInput value={draft.rendering.cacheMaxMb} min={128} max={51200} step={128} suffix="MB" onChange={(value) => patch((next) => { next.rendering.cacheMaxMb = value; })} />
                  </Field>
                  <Field label="Undo history">
                    <NumberInput value={draft.rendering.maxUndoStates} min={20} max={500} step={10} suffix="states" onChange={(value) => patch((next) => { next.rendering.maxUndoStates = value; })} />
                  </Field>
                </div>
                <div className="settings-info-row">
                  <Cpu size={18} />
                  <div>
                    <strong>Deterministic renderer · gwg-canvas-1</strong>
                    <p>Layer documents are rendered at full canvas resolution. Preview quality is scaled for the viewport; export always uses the project’s native size unless a monitor target is selected.</p>
                  </div>
                </div>
              </div>
            </>
          ) : null}

          {section === "wallpaper" ? (
            <>
              <SectionTitle title="Wallpaper & rotation" hint="How generated images are applied to your desktop." />
              <div className="settings-card">
                <Field label="Default target">
                  <Segmented
                    value={draft.wallpaper.defaultTarget}
                    onChange={(value) => patch((next) => { next.wallpaper.defaultTarget = value; })}
                    options={[
                      { value: "primary", label: "Primary display" },
                      { value: "all", label: "Span all displays" },
                    ]}
                  />
                </Field>
                <Toggle checked={draft.wallpaper.minimizeToTray} onChange={(value) => patch((next) => { next.wallpaper.minimizeToTray = value; })} label="Minimize to system tray on close" hint="Keeps wallpaper rotation running in the background." />
                <Toggle checked={draft.wallpaper.startMinimized} onChange={(value) => patch((next) => { next.wallpaper.startMinimized = value; })} label="Start minimized" hint="Launch directly into the tray. Useful with rotation enabled at login." />
                <Toggle checked={draft.wallpaper.launchAtLogin} onChange={(value) => patch((next) => { next.wallpaper.launchAtLogin = value; })} label="Launch at login" hint="Registers GenshinWallGen with the operating system. Supported on Windows and macOS." />

                <div className="settings-divider" />
                <Toggle
                  checked={draft.wallpaper.rotation.enabled}
                  onChange={(value) => patch((next) => { next.wallpaper.rotation.enabled = value; })}
                  label="Wallpaper rotation"
                  hint="Periodically applies a wallpaper from your library."
                />
                <div className="settings-grid-2">
                  <Field label="Interval">
                    <NumberInput value={draft.wallpaper.rotation.intervalMinutes} min={1} max={1440} step={5} suffix="min" onChange={(value) => patch((next) => { next.wallpaper.rotation.intervalMinutes = value; })} />
                  </Field>
                  <Field label="Order">
                    <Select value={draft.wallpaper.rotation.mode} onChange={(value) => patch((next) => { next.wallpaper.rotation.mode = value as Settings["wallpaper"]["rotation"]["mode"]; })}>
                      <option value="random">Random</option>
                      <option value="sequential">Sequential</option>
                    </Select>
                  </Field>
                </div>
                <Field label="Collection">
                  <Segmented
                    value={draft.wallpaper.rotation.collection}
                    onChange={(value) => patch((next) => { next.wallpaper.rotation.collection = value; })}
                    options={[
                      { value: "favorites", label: "Favorites only" },
                      { value: "all", label: "All wallpapers" },
                    ]}
                  />
                </Field>
                <div className="rotation-status">
                  <RotateCw size={16} />
                  <div>
                    <strong>{rotationStatus?.enabled ? (rotationStatus.paused ? "Rotation paused" : "Rotation active") : "Rotation off"}</strong>
                    <span>{rotationStatus?.nextAt ? `Next change: ${new Date(rotationStatus.nextAt).toLocaleString()}` : "Save settings to update the schedule."}</span>
                  </div>
                  <Button variant="secondary" size="sm" icon={<Play size={14} />} onClick={() => void studio.nextRotation()}>
                    Next now
                  </Button>
                </div>
              </div>
            </>
          ) : null}

          {section === "ai" ? (
            <>
              <SectionTitle title="AI providers" hint="Optional. The local design engine works without any network or API key." />
              <div className="settings-card">
                <Field label="Provider">
                  <Select
                    value={draft.ai.provider}
                    onChange={(value) => {
                      const provider = value as AiProvider;
                      patch((next) => {
                        next.ai.provider = provider;
                        next.ai.baseUrl = PROVIDER_URLS[provider];
                        next.ai.model = PROVIDER_MODELS[provider];
                        next.ai.hasKey = false;
                      });
                      setTestResult(null);
                    }}
                  >
                    <option value="openai">OpenAI</option>
                    <option value="openrouter">OpenRouter</option>
                    <option value="gemini">Google Gemini</option>
                    <option value="ollama">Ollama (local)</option>
                    <option value="custom">Custom OpenAI-compatible</option>
                  </Select>
                </Field>
                <Field label="Base URL">
                  <input className="text-input" value={draft.ai.baseUrl} onChange={(event) => patch((next) => { next.ai.baseUrl = event.target.value; })} placeholder="https://api.example.com/v1" />
                </Field>
                <Field label="Model">
                  <input className="text-input" value={draft.ai.model} onChange={(event) => patch((next) => { next.ai.model = event.target.value; })} placeholder={PROVIDER_MODELS[draft.ai.provider] || "model-id"} />
                </Field>
                <div className="ai-key-row">
                  <Field label="API key" hint={settings?.ai.hasKey ? "A key is stored locally. Saving a new key replaces it." : "Keys are encrypted with the OS keychain via Electron safeStorage when available."}>
                    <div className="input-with-button">
                      <span className="input-icon"><KeyRound size={15} /></span>
                      <input
                        className="text-input"
                        type="password"
                        value={apiKey}
                        onChange={(event) => setApiKey(event.target.value)}
                        placeholder={settings?.ai.hasKey ? "•••••••••••• stored" : "sk-…"}
                      />
                      <Button variant="secondary" size="sm" onClick={() => void saveKey()} disabled={keyBusy || !apiKey.trim()}>
                        {keyBusy ? "Saving…" : "Save key"}
                      </Button>
                    </div>
                  </Field>
                  <Badge tone={settings?.ai.hasKey ? "success" : "neutral"}>{settings?.ai.hasKey ? "key configured" : "no key"}</Badge>
                </div>
                <div className="settings-actions-row">
                  <Button variant="secondary" icon={<Sparkles size={15} />} onClick={() => void testProvider()} disabled={testBusy}>
                    {testBusy ? "Testing…" : "Test connection"}
                  </Button>
                  {testResult ? (
                    <div className={testResult.ok ? "test-result ok" : "test-result error"}>
                      <strong>{testResult.ok ? "Connected" : "Connection failed"}</strong>
                      <span>{testResult.message}</span>
                      {testResult.models && testResult.models.length > 0 ? <em>{testResult.models.slice(0, 6).join(" · ")}</em> : null}
                    </div>
                  ) : null}
                </div>
                <div className="settings-info-row">
                  <Sparkles size={18} />
                  <div>
                    <strong>What the AI can do</strong>
                    <p>It returns a JSON layer plan that is validated against the local project schema. Unknown assets, filesystem paths, HTML, and scripts are rejected. Nothing is rendered by the provider.</p>
                  </div>
                </div>
              </div>
            </>
          ) : null}

          {section === "privacy" ? (
            <>
              <SectionTitle title="Privacy" hint="Local-first is the default. Network features are strictly opt-in." />
              <div className="settings-card">
                <Toggle checked={draft.privacy.telemetry} onChange={(value) => patch((next) => { next.privacy.telemetry = value; })} label="Anonymous usage telemetry" hint="Not implemented in this build. The switch is reserved for a future opt-in pipeline." />
                <Toggle checked={draft.privacy.crashReports} onChange={(value) => patch((next) => { next.privacy.crashReports = value; })} label="Automatic crash reports" hint="Not implemented in this build. Errors stay in local logs." />
                <Toggle checked={draft.privacy.cloudFeatures} onChange={(value) => patch((next) => { next.privacy.cloudFeatures = value; })} label="Cloud features" hint="When enabled, AI generation may send your prompt to the configured provider." />
                <div className="settings-info-row">
                  <Shield size={18} />
                  <div>
                    <strong>Your project never leaves this machine unless you ask</strong>
                    <p>Assets, projects, renders, recovery files, and API keys live in the app data folder. AI requests contain your prompt, canvas size, and a catalog of local asset names — not image data.</p>
                  </div>
                </div>
              </div>
            </>
          ) : null}

          {section === "storage" ? (
            <>
              <SectionTitle title="Storage" hint="Everything is plain files in a single app data directory." />
              <div className="settings-card">
                <div className="path-list">
                  {state.library ? (
                    Object.entries(state.library.paths).map(([key, value]) => (
                      <div key={key} className="path-row">
                        <span>{key}</span>
                        <code>{value}</code>
                      </div>
                    ))
                  ) : null}
                </div>
                <div className="settings-actions-row">
                  <Button variant="secondary" icon={<FolderOpen size={15} />} onClick={() => void api.app.openPath(state.library?.paths.root ?? "")}>
                    Open data folder
                  </Button>
                  <Button variant="ghost" icon={<Upload size={15} />} onClick={() => void studio.importFonts()}>
                    Import fonts
                  </Button>
                </div>
                <div className="settings-info-row">
                  <HardDrive size={18} />
                  <div>
                    <strong>Portable by design</strong>
                    <p>Projects are zip archives containing <code>project.json</code>, <code>metadata.json</code>, a preview, and referenced assets. The library index can be rebuilt from disk in a future storage adapter.</p>
                  </div>
                </div>
              </div>
            </>
          ) : null}

          {section === "about" ? (
            <>
              <SectionTitle title="About this build" hint="GenshinWallGen Desktop is an unofficial fan tool." />
              <div className="settings-card about-card">
                <div className="about-dialog">
                  <img src="gwg://builtin/icons/icon-256.png" alt="" className="about-icon" />
                  <div>
                    <h3>GenshinWallGen Desktop {state.library?.app.version}</h3>
                    <p>Structured, local-first wallpaper studio for Windows, macOS, and Linux.</p>
                  </div>
                </div>
                <div className="about-meta">
                  <div><span>Electron</span><strong>{state.library?.app.electron}</strong></div>
                  <div><span>Chromium</span><strong>{state.library?.app.chrome}</strong></div>
                  <div><span>Node</span><strong>{state.library?.app.node}</strong></div>
                  <div><span>Platform</span><strong>{state.library?.app.platform} {state.library?.app.arch}</strong></div>
                </div>
                <div className="about-links">
                  <Button variant="ghost" size="sm" icon={<ExternalLink size={14} />} onClick={() => void api.app.openExternal("https://github.com/thirza258/GenshinWallGen")}>
                    Project repository
                  </Button>
                  <Button variant="ghost" size="sm" icon={<ExternalLink size={14} />} onClick={() => void api.app.openExternal("https://openfontlicense.org")}>
                    Font licenses (OFL)
                  </Button>
                </div>
                <p className="about-note">
                  Bundled fonts: Inter, Cinzel, and Noto Sans SC under the SIL Open Font License. Character portraits and backgrounds are original procedural placeholders, not official Genshin Impact artwork. Genshin Impact is a trademark of HoYoverse.
                </p>
                <div className="settings-info-row">
                  <ColorField value="#4cc9f0" onChange={() => undefined} allowAlpha={false} />
                  <div>
                    <strong>Design tokens</strong>
                    <p>Deep navy surfaces, gold hierarchy, element-colored accents. Change the theme to compare light and dark rendering.</p>
                  </div>
                </div>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
