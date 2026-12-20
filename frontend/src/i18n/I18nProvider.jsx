import { useMemo, useEffect } from "react";
import {
  I18nContext,
  LANG_META,
  LANG_CODES,
  normalizeLang,
  buildPagePath,
  getDictionary,
  translate,
  applyDocumentSeo,
} from "./core.js";

export default function I18nProvider({
  lang = "en",
  page = "landing",
  onChangeLang,
  children,
}) {
  const safeLang = normalizeLang(lang);
  const dict = getDictionary(safeLang);

  useEffect(() => {
    applyDocumentSeo(safeLang, page);
  }, [safeLang, page]);

  const value = useMemo(
    () => ({
      lang: safeLang,
      page,
      dict,
      t: (key, vars) => translate(safeLang, key, vars),
      setLang: (nextLang) => {
        if (onChangeLang) onChangeLang(normalizeLang(nextLang));
      },
      pagePath: (targetPage, targetLang = safeLang) =>
        buildPagePath(targetLang, targetPage ?? page),
      langMeta: LANG_META,
      langCodes: LANG_CODES,
    }),
    [safeLang, page, dict, onChangeLang],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}
