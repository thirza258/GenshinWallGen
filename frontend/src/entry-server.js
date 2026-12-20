import { createElement } from "react";
import { renderToString } from "react-dom/server";
import App from "./App.jsx";
import {
  getDictionary,
  buildSeoHeadData,
  buildJsonLd,
  buildPagePath,
  LANG_CODES,
} from "./i18n/index.js";

function escapeHtml(str) {
  return String(str || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function renderRoute(lang, page) {
  const dict = getDictionary(lang);
  const seo = buildSeoHeadData(lang, page, dict);
  const jsonLd = buildJsonLd(lang, page, dict);
  let appHtml;
  if (page === "landing" || page === "privacy" || page === "terms") {
    appHtml = renderToString(
      createElement(App, { initialLang: lang, initialPage: page }),
    );
  } else {
    appHtml = `<main style="min-height:100vh;padding:2rem;font-family:sans-serif;background:#FDE7CE;color:#151D4D"><h1>${escapeHtml(
      seo.title,
    )}</h1><p>${escapeHtml(seo.description)}</p></main>`;
  }

  return { appHtml, seo, jsonLd };
}

export { LANG_CODES, buildPagePath };
