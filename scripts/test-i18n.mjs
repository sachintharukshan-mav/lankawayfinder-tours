import fs from "node:fs";
import path from "node:path";

const DIST_DIR = path.join(process.cwd(), "dist");
const INDEXABLE_LOCALES_PATH = path.join(process.cwd(), "src/data/guides/indexable-locales.json");
const indexableLocales = JSON.parse(fs.readFileSync(INDEXABLE_LOCALES_PATH, "utf8"));

const languages = ["en", "de", "fr", "ru", "it", "es"];
const gygLocales = {
  de: "de-DE",
  fr: "fr-FR",
  ru: "ru-RU",
  it: "it-IT",
  es: "es-ES",
};

const indexableLocalizedRels = new Set();
const englishToLocalizedLangs = new Map();

for (const lang of indexableLocales.hubs || []) {
  indexableLocalizedRels.add(`${lang}/travel-guide/index.html`);
  if (!englishToLocalizedLangs.has("travel-guide/index.html")) {
    englishToLocalizedLangs.set("travel-guide/index.html", []);
  }
  englishToLocalizedLangs.get("travel-guide/index.html").push(lang);
}

for (const [lang, slugs] of Object.entries(indexableLocales.guides || {})) {
  for (const slug of slugs) {
    indexableLocalizedRels.add(`${lang}/travel-guide/${slug}/index.html`);
    const enRel = `travel-guide/${slug}/index.html`;
    if (!englishToLocalizedLangs.has(enRel)) {
      englishToLocalizedLangs.set(enRel, []);
    }
    englishToLocalizedLangs.get(enRel).push(lang);
  }
}

function getFiles(dir, fileList = []) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const filePath = path.join(dir, file);
    if (fs.statSync(filePath).isDirectory()) {
      getFiles(filePath, fileList);
    } else if (file.endsWith(".html")) {
      fileList.push(filePath);
    }
  }
  return fileList;
}

const htmlFiles = getFiles(DIST_DIR);
console.log(`Found ${htmlFiles.length} HTML files to verify.`);

let errors = 0;
let checkedCount = 0;
let indexableLocalizedCount = 0;

for (const file of htmlFiles) {
  const rel = path.relative(DIST_DIR, file).replace(/\\/g, "/");
  if (rel === "404.html" || rel.startsWith("404/") || rel.startsWith("booking-confirmation/") || rel.startsWith("google")) continue;
  checkedCount++;

  const content = fs.readFileSync(file, "utf8");

  // Determine expected language
  const firstSegment = rel.split("/")[0];
  const isLocalized = languages.includes(firstSegment) && firstSegment !== "en";
  const expectedLang = isLocalized ? firstSegment : "en";
  const isIndexableLocalized = isLocalized && indexableLocalizedRels.has(rel);

  // 1. Check <html lang="...">
  const langMatch = content.match(/<html[^>]+lang=["']([^"']+)["']/i);
  if (!langMatch || langMatch[1] !== expectedLang) {
    console.error(`[FAIL] ${rel}: Expected <html lang="${expectedLang}">, found "${langMatch ? langMatch[1] : "none"}"`);
    errors++;
  }

  // 2. Check robots + canonical + hreflang rules
  const robotsMatch = content.match(/<meta[^>]+name=["']robots["'][^>]+content=["']([^"']+)["']/i);
  const canonicalMatch = content.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i);
  const hreflangMatches = [...content.matchAll(/<link[^>]+rel=["']alternate["'][^>]+hreflang=["']([^"']+)["'][^>]+href=["']([^"']+)["']/gi)];
  const hreflangMap = Object.fromEntries(hreflangMatches.map((m) => [m[1], m[2]]));

  if (isIndexableLocalized) {
    indexableLocalizedCount++;
    if (!robotsMatch || !/index\s*,\s*follow/i.test(robotsMatch[1]) || /noindex/i.test(robotsMatch[1])) {
      console.error(`[FAIL] ${rel}: Expected index, follow on fully translated localized route, found "${robotsMatch ? robotsMatch[1] : "none"}"`);
      errors++;
    }
    const expectedPath = `/${rel.replace(/\/index\.html$/, "/")}`;
    const expectedCanonical = `https://lankawayfinder.tours${expectedPath}`;
    if (!canonicalMatch || canonicalMatch[1] !== expectedCanonical) {
      console.error(`[FAIL] ${rel}: Canonical mismatch on indexable localized route: expected ${expectedCanonical}, got ${canonicalMatch ? canonicalMatch[1] : "none"}`);
      errors++;
    }
    const enPath = expectedPath.replace(new RegExp(`^/${expectedLang}`), "");
    const expectedEnUrl = `https://lankawayfinder.tours${enPath}`;
    if (hreflangMap.en !== expectedEnUrl || hreflangMap[expectedLang] !== expectedCanonical || hreflangMap["x-default"] !== expectedEnUrl) {
      console.error(`[FAIL] ${rel}: Reciprocal hreflang mismatch: ${JSON.stringify(hreflangMap)}`);
      errors++;
    }
    if (/<link[^>]+type=["']text\/markdown["']/i.test(content)) {
      console.error(`[FAIL] ${rel}: Localized page must not emit broken text/markdown alternate link`);
      errors++;
    }
    const title = (content.match(/<title>([\s\S]*?)<\/title>/i) || [])[1]?.trim() || "";
    const desc = (content.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i) || [])[1] || "";
    if (title.length < 15 || title.length > 70) {
      console.error(`[FAIL] ${rel}: Title length ${title.length} outside 15..70 ("${title}")`);
      errors++;
    }
    if (desc.length < 25 || desc.length > 160) {
      console.error(`[FAIL] ${rel}: Description length ${desc.length} outside 25..160 ("${desc}")`);
      errors++;
    }
    if (/\|\s*---\s*\|/.test(content)) {
      console.error(`[FAIL] ${rel}: Detected unrendered raw Markdown table syntax`);
      errors++;
    }
    if (expectedLang === "de") {
      const forbiddenEn = [
        "Verified Community Friction",
        "Official Public Tariffs",
        "Key Tactical Takeaways",
        "Frequently Asked Questions",
        "Interactive Cost Engines",
        "Critical Route Friction Solvers",
        "Real-World Cost Engine",
        "Strictly Vehicle &amp; Driver Only",
      ];
      for (const phrase of forbiddenEn) {
        if (content.includes(phrase)) {
          console.error(`[FAIL] ${rel}: Found untranslated English UI phrase "${phrase}" on indexable DE route`);
          errors++;
        }
      }
    }
  } else if (isLocalized) {
    // Incomplete localized routes must stay noindex, follow and never render broken hotel placeholders or raw tables
    if (!robotsMatch || !/noindex\s*,\s*follow/i.test(robotsMatch[1])) {
      console.error(`[FAIL] ${rel}: Expected robots="noindex, follow" on incomplete localized route, found "${robotsMatch ? robotsMatch[1] : "none"}"`);
      errors++;
    }
    if (hreflangMatches.length > 0) {
      console.error(`[FAIL] ${rel}: Incomplete noindex localized route must not emit hreflang links`);
      errors++;
    }
    if (/★\s*\(\s*\)/.test(content) || /DÈS\s*<\/span>\s*<span[^>]*>\s*<\/span>\s*<span[^>]*>\/ night/i.test(content)) {
      console.error(`[FAIL] ${rel}: Detected broken hotel card placeholder (★ () or empty / night)`);
      errors++;
    }
    if (rel.includes("/travel-guide/") && /\|\s*---\s*\|/.test(content)) {
      console.error(`[FAIL] ${rel}: Detected unrendered raw Markdown table syntax on localized guide`);
      errors++;
    }
  } else {
    // Indexable English routes must have clean self-referencing canonical and index, follow
    if (!robotsMatch || !/index\s*,\s*follow/i.test(robotsMatch[1]) || /noindex/i.test(robotsMatch[1])) {
      console.error(`[FAIL] ${rel}: Expected indexable robots meta on English route, found "${robotsMatch ? robotsMatch[1] : "none"}"`);
      errors++;
    }
    const expectedPath = rel === "index.html" ? "/" : `/${rel.replace(/\/index\.html$/, "/")}`;
    const expectedCanonical = `https://lankawayfinder.tours${expectedPath}`;
    if (!canonicalMatch) {
      console.error(`[FAIL] ${rel}: Missing self-referencing canonical tag`);
      errors++;
    } else if (canonicalMatch[1] !== expectedCanonical) {
      console.error(`[FAIL] ${rel}: Canonical mismatch: expected ${expectedCanonical}, got ${canonicalMatch[1]}`);
      errors++;
    }

    const expectedLocLangs = englishToLocalizedLangs.get(rel) || [];
    if (expectedLocLangs.length > 0) {
      if (hreflangMap.en !== expectedCanonical || hreflangMap["x-default"] !== expectedCanonical) {
        console.error(`[FAIL] ${rel}: Expected en & x-default hreflang pointing to ${expectedCanonical}, got ${JSON.stringify(hreflangMap)}`);
        errors++;
      }
      for (const l of expectedLocLangs) {
        const expectedLocUrl = `https://lankawayfinder.tours/${l}${expectedPath}`;
        if (hreflangMap[l] !== expectedLocUrl) {
          console.error(`[FAIL] ${rel}: Expected hreflang="${l}" -> ${expectedLocUrl}, got ${hreflangMap[l] || "none"}`);
          errors++;
        }
      }
      for (const l of ["de", "fr", "ru", "it", "es"]) {
        if (!expectedLocLangs.includes(l) && hreflangMap[l]) {
          console.error(`[FAIL] ${rel}: Emitted hreflang="${l}" pointing to noindex locale`);
          errors++;
        }
      }
    } else if (/<link[^>]+hreflang=["'](de|fr|ru|it|es)["']/i.test(content)) {
      console.error(`[FAIL] ${rel}: English route must not emit hreflang pointing to noindex locales`);
      errors++;
    }
  }

  // 3. Check GetYourGuide locale query parameter on localized pages
  if (isLocalized && gygLocales[expectedLang]) {
    const gygLinks = [...content.matchAll(/href=["'](https:\/\/[^"']*getyourguide\.com[^"']*)["']/gi)];
    const expectedGygLocale = gygLocales[expectedLang];
    for (const match of gygLinks) {
      const gygUrl = match[1];
      if (!gygUrl.includes(`locale=${expectedGygLocale}`)) {
        console.error(`[FAIL] ${rel}: GetYourGuide URL missing locale=${expectedGygLocale}: ${gygUrl.slice(0, 80)}...`);
        errors++;
      }
    }
  }

  // 3b. Never emit dead localized /colombo-airport-* 404 links
  const deadCmbLinks = [...content.matchAll(/href=["']([^"']*\/(?:de|fr|ru|it|es)\/colombo-airport[^"']*)["']/gi)];
  for (const m of deadCmbLinks) {
    console.error(`[FAIL] ${rel}: Dead localized CMB transfer 404 link detected: ${m[1]}`);
    errors++;
  }
}

// 4. Verify sitemap-0.xml includes all indexable localized URLs and excludes all noindex localized URLs
const sitemapPath = path.join(DIST_DIR, "sitemap-0.xml");
if (fs.existsSync(sitemapPath)) {
  const sm = fs.readFileSync(sitemapPath, "utf8");
  const urls = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const expectedLocUrls = new Set(
    [...indexableLocalizedRels].map((r) => `https://lankawayfinder.tours/${r.replace(/\/index\.html$/, "/")}`)
  );
  for (const expUrl of expectedLocUrls) {
    if (!urls.includes(expUrl)) {
      console.error(`[FAIL] sitemap-0.xml missing indexable localized URL: ${expUrl}`);
      errors++;
    }
  }
  for (const u of urls) {
    const p = new URL(u).pathname;
    if (/^\/(de|fr|ru|it|es)(\/|$)/.test(p) && !expectedLocUrls.has(u)) {
      console.error(`[FAIL] sitemap-0.xml unexpectedly includes noindex localized URL: ${u}`);
      errors++;
    }
  }
  console.log(`Verified sitemap-0.xml (${urls.length} total URLs, including ${expectedLocUrls.size} fully translated localized URLs).`);
} else {
  console.error("[FAIL] dist/sitemap-0.xml not found");
  errors++;
}

if (indexableLocalizedCount !== indexableLocalizedRels.size) {
  console.error(`[FAIL] Expected ${indexableLocalizedRels.size} indexable localized pages in dist/, checked ${indexableLocalizedCount}`);
  errors++;
}

if (errors === 0) {
  console.log(`[PASS] All ${checkedCount} public routes verified! (${indexableLocalizedCount} indexable localized DE pages with clean canonicals, reciprocal hreflang, rendered Markdown tables, and zero untranslated UI leaks; incomplete locales strictly noindex, follow; GetYourGuide locales intact!)`);
  process.exit(0);
} else {
  console.error(`[FAILED] Found ${errors} validation errors.`);
  process.exit(1);
}
