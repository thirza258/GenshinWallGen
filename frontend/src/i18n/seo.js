export const SITE_ORIGIN = "https://genshinwallpaper.nevatal.id";

export const LANG_META = {
  en: {
    code: "en",
    label: "English",
    short: "EN",
    hreflang: "en",
    htmlLang: "en",
    ogLocale: "en_US",
    prefix: "",
  },
  id: {
    code: "id",
    label: "Bahasa Indonesia",
    short: "ID",
    hreflang: "id",
    htmlLang: "id",
    ogLocale: "id_ID",
    prefix: "/id",
  },
  zh: {
    code: "zh",
    label: "简体中文",
    short: "中文",
    hreflang: "zh",
    htmlLang: "zh-CN",
    ogLocale: "zh_CN",
    prefix: "/zh",
  },
  ja: {
    code: "ja",
    label: "日本語",
    short: "日本語",
    hreflang: "ja",
    htmlLang: "ja",
    ogLocale: "ja_JP",
    prefix: "/ja",
  },
  es: {
    code: "es",
    label: "Español",
    short: "ES",
    hreflang: "es",
    htmlLang: "es",
    ogLocale: "es_ES",
    prefix: "/es",
  },
  ru: {
    code: "ru",
    label: "Русский",
    short: "RU",
    hreflang: "ru",
    htmlLang: "ru",
    ogLocale: "ru_RU",
    prefix: "/ru",
  },
};

export const LANG_CODES = Object.keys(LANG_META);

export const PAGE_SLUGS = {
  landing: "",
  generator: "/generator",
  pixel: "/pixel-studio",
  privacy: "/privacy",
  terms: "/terms",
};

export function normalizeLang(code) {
  if (!code) return "en";
  const lower = String(code).toLowerCase();
  return LANG_META[lower] ? lower : "en";
}

export function buildPagePath(lang, page = "landing") {
  const safeLang = normalizeLang(lang);
  const prefix = LANG_META[safeLang].prefix;
  const slug = PAGE_SLUGS[page] ?? "";
  if (!slug) {
    return prefix ? `${prefix}/` : "/";
  }
  return `${prefix}${slug}`;
}

export function parseLocation(pathname = "/", hash = "") {
  const cleanPathname = (pathname || "/").replace(/\/+$/, "") || "/";
  const segments = cleanPathname.split("/").filter(Boolean);

  let lang = "en";
  let restSegments = segments;

  if (segments.length > 0 && LANG_META[segments[0].toLowerCase()]) {
    lang = segments[0].toLowerCase();
    restSegments = segments.slice(1);
  }

  const subPath = "/" + restSegments.join("/");
  const cleanHash = (hash || "").toLowerCase();

  let page = "landing";
  if (cleanHash.startsWith("#pixel-studio") || subPath === "/pixel-studio") {
    page = "pixel";
  } else if (cleanHash.startsWith("#generator") || subPath === "/generator") {
    page = "generator";
  } else if (cleanHash.startsWith("#privacy") || subPath === "/privacy") {
    page = "privacy";
  } else if (cleanHash.startsWith("#terms") || subPath === "/terms") {
    page = "terms";
  }

  return { lang, page, subPath };
}

export function buildSeoHeadData(lang, page, dict) {
  const safeLang = normalizeLang(lang);
  const meta = LANG_META[safeLang];
  const seo = dict?.seo || {};

  let title = seo.title || "GenshinWallCraft";
  let description = seo.description || "";
  if (page === "pixel") {
    title = seo.pixel_title || title;
    description = seo.pixel_description || description;
  } else if (page === "generator") {
    title = seo.generator_title || title;
    description = seo.generator_description || description;
  } else if (page === "privacy") {
    title = seo.privacy_title || title;
    description = seo.privacy_description || description;
  } else if (page === "terms") {
    title = seo.terms_title || title;
    description = seo.terms_description || description;
  }

  const canonicalPath = buildPagePath(safeLang, page);
  const canonicalUrl = `${SITE_ORIGIN}${canonicalPath}`;

  const alternates = [
    {
      hreflang: "x-default",
      href: `${SITE_ORIGIN}${buildPagePath("en", page)}`,
    },
    ...LANG_CODES.map((code) => ({
      hreflang: LANG_META[code].hreflang,
      href: `${SITE_ORIGIN}${buildPagePath(code, page)}`,
    })),
  ];

  const ogTitle = page === "landing" ? seo.og_title || title : title;
  const ogDescription =
    page === "landing" ? seo.og_description || description : description;

  return {
    lang: safeLang,
    htmlLang: meta.htmlLang,
    title,
    description,
    keywords: seo.keywords || "",
    canonicalUrl,
    alternates,
    og: {
      url: canonicalUrl,
      title: ogTitle,
      description: ogDescription,
      locale: meta.ogLocale,
      alternateLocales: LANG_CODES.filter((c) => c !== safeLang).map(
        (c) => LANG_META[c].ogLocale,
      ),
      imageAlt: seo.og_image_alt || ogTitle,
    },
  };
}

export function buildJsonLd(lang, page, dict) {
  const safeLang = normalizeLang(lang);
  const meta = LANG_META[safeLang];
  const canonicalUrl = `${SITE_ORIGIN}${buildPagePath(safeLang, page)}`;
  const seo = dict?.seo || {};
  const faqItems = dict?.faq?.items || [];
  const featureList = [
    dict?.features?.feature1?.title,
    dict?.features?.feature2?.title,
    dict?.features?.feature3?.title,
    dict?.features?.feature4?.title,
    dict?.features?.feature5?.title,
    dict?.features?.feature6?.title,
  ].filter(Boolean);

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebApplication",
        "@id": `${SITE_ORIGIN}${buildPagePath(safeLang, "landing")}#webapp`,
        name: "GenshinWallCraft",
        url: canonicalUrl,
        inLanguage: meta.htmlLang,
        description: seo.webapp_desc || seo.description,
        applicationCategory: "ProductivityApplication",
        operatingSystem: "All (Windows, macOS, Linux, ChromeOS)",
        browserRequirements: "Requires JavaScript. Requires HTML5.",
        offers: {
          "@type": "Offer",
          price: "0",
          priceCurrency: "USD",
        },
        featureList,
      },
      {
        "@type": "FAQPage",
        "@id": `${SITE_ORIGIN}${buildPagePath(safeLang, "landing")}#faq`,
        inLanguage: meta.htmlLang,
        mainEntity: faqItems.map((item) => ({
          "@type": "Question",
          name: item.question,
          acceptedAnswer: {
            "@type": "Answer",
            text: item.answer,
          },
        })),
      },
      {
        "@type": "WebSite",
        "@id": `${SITE_ORIGIN}${buildPagePath(safeLang, "landing")}#website`,
        url: `${SITE_ORIGIN}${buildPagePath(safeLang, "landing")}`,
        name: "GenshinWallCraft",
        description: seo.website_desc || seo.title,
        inLanguage: meta.htmlLang,
      },
    ],
  };
}
