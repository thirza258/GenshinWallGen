import { useState, useRef, useEffect } from "react";
import { useI18n, LANG_CODES, LANG_META } from "../i18n/index.js";

export default function LanguageSwitcher({ compact = false, variant = "light" }) {
  const { lang, setLang, pagePath, page, t } = useI18n();
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const current = LANG_META[lang] || LANG_META.en;
  const buttonCls =
    variant === "dark"
      ? "border-white/20 bg-white/10 text-white hover:bg-white/20"
      : "border-black/15 bg-[#151D4D]/5 text-[#151D4D] hover:bg-[#151D4D]/10";

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={t("nav.language")}
        id="language-switcher-btn"
        className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-all cursor-pointer ${buttonCls}`}
      >
        <span aria-hidden="true">🌐</span>
        <span>{compact ? current.short : current.label}</span>
        <span className="text-[10px] opacity-60" aria-hidden="true">
          ▾
        </span>
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={t("nav.language")}
          className="absolute right-0 mt-2 w-48 rounded-xl border border-black/15 bg-[#FFFCF3] p-1.5 shadow-xl z-50"
        >
          {LANG_CODES.map((code) => {
            const meta = LANG_META[code];
            const active = code === lang;
            const href = pagePath(page, code);
            return (
              <a
                key={code}
                href={href}
                hrefLang={meta.hreflang}
                role="option"
                aria-selected={active}
                onClick={(e) => {
                  e.preventDefault();
                  setOpen(false);
                  setLang(code);
                }}
                className={`flex items-center justify-between rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? "bg-[#151D4D] text-[#FFFCF3]"
                    : "text-[#151D4D] hover:bg-[#FDE7CE]/70"
                }`}
              >
                <span>{meta.label}</span>
                <span
                  className={`font-mono text-[10px] ${
                    active ? "text-[#FFE8A3]" : "text-[#151D4D]/50"
                  }`}
                >
                  {meta.short}
                </span>
              </a>
            );
          })}
        </div>
      )}
    </div>
  );
}
