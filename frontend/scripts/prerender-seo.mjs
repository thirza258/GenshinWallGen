import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendDir = path.resolve(__dirname, "..");
const distDir = path.join(frontendDir, "dist");
const ssrTempDir = path.join(frontendDir, ".ssr-temp");

function escapeHtml(str) {
  return String(str || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function escapeAttr(str) {
  return escapeHtml(str);
}

function outputFileFor(lang, page, buildPagePath) {
  const urlPath = buildPagePath(lang, page); // e.g., "/", "/id/", "/pixel-studio", "/ja/pixel-studio"
  const trimmed = urlPath.replace(/^\/+/, "").replace(/\/+$/, "");
  if (!trimmed) {
    return path.join(distDir, "index.html");
  }
  return path.join(distDir, trimmed, "index.html");
}

function injectSeoAndHtml(templateHtml, { appHtml, seo, jsonLd }) {
  let html = templateHtml;

  // 1. Update <html lang="...">
  html = html.replace(
    /<html\s+lang="[^"]*"/i,
    `<html lang="${escapeAttr(seo.htmlLang)}"`,
  );

  // 2. Update <title>
  html = html.replace(
    /<title>[\s\S]*?<\/title>/i,
    `<title>${escapeHtml(seo.title)}</title>`,
  );

  // 3. Update primary meta tags
  html = html.replace(
    /<meta\s+name="title"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="title" content="${escapeAttr(seo.title)}" />`,
  );
  html = html.replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="description" content="${escapeAttr(seo.description)}" />`,
  );
  if (seo.keywords) {
    html = html.replace(
      /<meta\s+name="keywords"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="keywords" content="${escapeAttr(seo.keywords)}" />`,
    );
  }

  // 4. Update canonical & inject hreflang alternates
  const hreflangTags = seo.alternates
    .map(
      (alt) =>
        `    <link rel="alternate" hreflang="${escapeAttr(alt.hreflang)}" href="${escapeAttr(alt.href)}" />`,
    )
    .join("\n");

  html = html.replace(
    /<!--\s*HREFLANG_START\s*-->[\s\S]*?<!--\s*HREFLANG_END\s*-->/i,
    `<!-- HREFLANG_START -->\n${hreflangTags}\n    <!-- HREFLANG_END -->`,
  );
  html = html.replace(
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
    `<link rel="canonical" href="${escapeAttr(seo.canonicalUrl)}" />`,
  );

  // 5. Update Open Graph tags
  html = html.replace(
    /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:url" content="${escapeAttr(seo.og.url)}" />`,
  );
  html = html.replace(
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:title" content="${escapeAttr(seo.og.title)}" />`,
  );
  html = html.replace(
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:description" content="${escapeAttr(seo.og.description)}" />`,
  );
  html = html.replace(
    /<meta\s+property="og:image:alt"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:image:alt" content="${escapeAttr(seo.og.imageAlt)}" />`,
  );
  const ogAltLocales = seo.og.alternateLocales
    .map(
      (loc) =>
        `    <meta property="og:locale:alternate" content="${escapeAttr(loc)}" />`,
    )
    .join("\n");
  html = html.replace(
    /<meta\s+property="og:locale"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:locale" content="${escapeAttr(seo.og.locale)}" />\n${ogAltLocales}`,
  );

  // 6. Update Twitter tags
  html = html.replace(
    /<meta\s+name="twitter:url"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:url" content="${escapeAttr(seo.og.url)}" />`,
  );
  html = html.replace(
    /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:title" content="${escapeAttr(seo.og.title)}" />`,
  );
  html = html.replace(
    /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:description" content="${escapeAttr(seo.og.description)}" />`,
  );
  html = html.replace(
    /<meta\s+name="twitter:image:alt"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:image:alt" content="${escapeAttr(seo.og.imageAlt)}" />`,
  );

  // 7. Update JSON-LD
  const safeJsonLd = JSON.stringify(jsonLd).replaceAll("</script>", "<\\/script>");
  html = html.replace(
    /<script\s+type="application\/ld\+json">[\s\S]*?<\/script>/i,
    `<script type="application/ld+json">${safeJsonLd}</script>`,
  );

  // 8. Inject SSR HTML into <div id="root"></div>
  html = html.replace(
    '<div id="root"></div>',
    `<div id="root">${appHtml}</div>`,
  );

  return html;
}

async function main() {
  const templateHtml = fs.readFileSync(
    path.join(distDir, "index.html"),
    "utf8",
  );
  const entryPath = fs.existsSync(path.join(ssrTempDir, "entry-server.mjs"))
    ? path.join(ssrTempDir, "entry-server.mjs")
    : path.join(ssrTempDir, "entry-server.js");

  const { renderRoute, LANG_CODES, buildPagePath } = await import(
    pathToFileURL(entryPath).href
  );

  const pages = ["landing", "generator", "pixel", "privacy", "terms"];
  let generatedCount = 0;

  for (const lang of LANG_CODES) {
    for (const page of pages) {
      const rendered = renderRoute(lang, page);
      const outHtml = injectSeoAndHtml(templateHtml, rendered);
      const outFile = outputFileFor(lang, page, buildPagePath);
      fs.mkdirSync(path.dirname(outFile), { recursive: true });
      fs.writeFileSync(outFile, outHtml, "utf8");
      generatedCount += 1;
    }
  }

  fs.rmSync(ssrTempDir, { recursive: true, force: true });
  console.log(
    `Pre-rendered ${generatedCount} SEO-indexable HTML pages across ${LANG_CODES.length} languages.`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
