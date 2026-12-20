import { createContext, useContext } from "react";
import en from "./locales/en.json";
import id from "./locales/id.json";
import zh from "./locales/zh.json";
import ja from "./locales/ja.json";
import es from "./locales/es.json";
import ru from "./locales/ru.json";
import {
  LANG_META,
  LANG_CODES,
  normalizeLang,
  buildPagePath,
  parseLocation,
  buildSeoHeadData,
  buildJsonLd,
} from "./seo.js";

const DICTIONARIES = { en, id, zh, ja, es, ru };

export function getDictionary(lang) {
  const safe = normalizeLang(lang);
  return DICTIONARIES[safe] || DICTIONARIES.en;
}

function getNestedValue(obj, path) {
  if (!obj || !path) return undefined;
  const parts = path.split(".");
  let current = obj;
  for (const part of parts) {
    if (current == null || typeof current !== "object") return undefined;
    current = current[part];
  }
  return current;
}

export function interpolate(str, vars) {
  if (typeof str !== "string" || !vars) return str;
  return str.replace(/\{(\w+)\}/g, (_, k) =>
    vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : `{${k}}`,
  );
}

export function translate(lang, key, vars) {
  const dict = getDictionary(lang);
  let val = getNestedValue(dict, key);
  if (val === undefined) {
    val = getNestedValue(DICTIONARIES.en, key);
  }
  if (typeof val === "string") {
    return interpolate(val, vars);
  }
  return val !== undefined ? val : key;
}

function upsertMeta(attrName, attrValue, content) {
  if (typeof document === "undefined" || !content) return;
  let el = document.head.querySelector(`meta[${attrName}="${attrValue}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function upsertLink(rel, extraAttrs, href) {
  if (typeof document === "undefined" || !href) return;
  const selectorParts = [`link[rel="${rel}"]`];
  for (const [k, v] of Object.entries(extraAttrs || {})) {
    selectorParts.push(`[${k}="${v}"]`);
  }
  let el = document.head.querySelector(selectorParts.join(""));
  if (!el) {
    el = document.createElement("link");
    el.setAttribute("rel", rel);
    for (const [k, v] of Object.entries(extraAttrs || {})) {
      el.setAttribute(k, v);
    }
    document.head.appendChild(el);
  }
  el.setAttribute("href", href);
}

export function applyDocumentSeo(lang, page) {
  if (typeof document === "undefined") return;
  const dict = getDictionary(lang);
  const seo = buildSeoHeadData(lang, page, dict);

  document.documentElement.lang = seo.htmlLang;
  document.title = seo.title;

  upsertMeta("name", "title", seo.title);
  upsertMeta("name", "description", seo.description);
  if (seo.keywords) upsertMeta("name", "keywords", seo.keywords);

  upsertMeta("property", "og:url", seo.og.url);
  upsertMeta("property", "og:title", seo.og.title);
  upsertMeta("property", "og:description", seo.og.description);
  upsertMeta("property", "og:locale", seo.og.locale);
  upsertMeta("property", "og:image:alt", seo.og.imageAlt);

  upsertMeta("name", "twitter:url", seo.og.url);
  upsertMeta("name", "twitter:title", seo.og.title);
  upsertMeta("name", "twitter:description", seo.og.description);
  upsertMeta("name", "twitter:image:alt", seo.og.imageAlt);

  upsertLink("canonical", {}, seo.canonicalUrl);
  for (const alt of seo.alternates) {
    upsertLink("alternate", { hreflang: alt.hreflang }, alt.href);
  }

  const jsonLdScript = document.head.querySelector(
    'script[type="application/ld+json"]',
  );
  if (jsonLdScript) {
    jsonLdScript.textContent = JSON.stringify(buildJsonLd(lang, page, dict));
  }
}

export const I18nContext = createContext({
  lang: "en",
  page: "landing",
  dict: en,
  t: (key, vars) => translate("en", key, vars),
  setLang: () => {},
  pagePath: (p) => buildPagePath("en", p),
  langMeta: LANG_META,
  langCodes: LANG_CODES,
});

export function useI18n() {
  return useContext(I18nContext);
}

export {
  LANG_META,
  LANG_CODES,
  normalizeLang,
  buildPagePath,
  parseLocation,
  buildSeoHeadData,
  buildJsonLd,
};
