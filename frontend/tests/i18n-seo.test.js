import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  LANG_CODES,
  LANG_META,
  buildPagePath,
  parseLocation,
  buildSeoHeadData,
  buildJsonLd,
} from "../src/i18n/seo.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const localesDir = path.resolve(__dirname, "../src/i18n/locales");

function flattenKeys(obj, prefix = "") {
  return Object.entries(obj).flatMap(([k, v]) => {
    const key = prefix ? `${prefix}.${k}` : k;
    return v && typeof v === "object" && !Array.isArray(v)
      ? flattenKeys(v, key)
      : [key];
  });
}

test("all 6 locale files have identical keys and match public/locales", () => {
  const en = JSON.parse(fs.readFileSync(path.join(localesDir, "en.json"), "utf8"));
  const enKeys = new Set(flattenKeys(en));
  const publicDir = path.resolve(__dirname, "../public/locales");

  for (const code of LANG_CODES) {
    const srcJson = fs.readFileSync(path.join(localesDir, `${code}.json`), "utf8");
    const pubJson = fs.readFileSync(path.join(publicDir, `${code}.json`), "utf8");
    assert.equal(srcJson, pubJson, `public/locales/${code}.json should match src`);
    const parsed = JSON.parse(srcJson);
    const keys = new Set(flattenKeys(parsed));
    assert.deepEqual([...keys].sort(), [...enKeys].sort(), `key mismatch for ${code}`);
    assert.equal(parsed.pixel_studio.tabs.length, 5);
    assert.equal(parsed.pixel_studio.workspaces.length, 11);
  }
});

test("parseLocation extracts language prefix and workspace route cleanly", () => {
  assert.deepEqual(parseLocation("/", ""), { lang: "en", page: "landing", subPath: "/" });
  assert.deepEqual(parseLocation("/ja/", ""), { lang: "ja", page: "landing", subPath: "/" });
  assert.deepEqual(parseLocation("/id/pixel-studio", ""), {
    lang: "id",
    page: "pixel",
    subPath: "/pixel-studio",
  });
  assert.deepEqual(parseLocation("/zh/generator", ""), {
    lang: "zh",
    page: "generator",
    subPath: "/generator",
  });
  assert.deepEqual(parseLocation("/es/", "#pixel-studio"), {
    lang: "es",
    page: "pixel",
    subPath: "/",
  });
  assert.deepEqual(parseLocation("/ru/privacy", ""), {
    lang: "ru",
    page: "privacy",
    subPath: "/privacy",
  });
});

test("buildPagePath and buildSeoHeadData produce valid canonical and hreflang alternates", () => {
  assert.equal(buildPagePath("en", "landing"), "/");
  assert.equal(buildPagePath("ja", "landing"), "/ja/");
  assert.equal(buildPagePath("zh", "pixel"), "/zh/pixel-studio");

  const jaDict = JSON.parse(fs.readFileSync(path.join(localesDir, "ja.json"), "utf8"));
  const seo = buildSeoHeadData("ja", "landing", jaDict);
  assert.equal(seo.htmlLang, "ja");
  assert.equal(seo.canonicalUrl, "https://genshinwallpaper.nevatal.id/ja/");
  assert.equal(seo.alternates.length, LANG_CODES.length + 1);
  assert.ok(seo.alternates.some((a) => a.hreflang === "x-default" && a.href.endsWith("/")));
  for (const code of LANG_CODES) {
    assert.ok(
      seo.alternates.some((a) => a.hreflang === LANG_META[code].hreflang),
      `missing hreflang for ${code}`,
    );
  }

  const jsonLd = buildJsonLd("ja", "landing", jaDict);
  assert.equal(jsonLd["@graph"].length, 3);
  assert.equal(jsonLd["@graph"][0].inLanguage, "ja");
  assert.ok(jsonLd["@graph"][1].mainEntity.length >= 8);
});
