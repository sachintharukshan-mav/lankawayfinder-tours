import fs from "node:fs";
import path from "node:path";

const DIST_DIR = path.join(process.cwd(), "dist");
const languages = ["en", "de", "fr", "ru", "it", "es"];
const gygLocales = {
  de: "de-DE",
  fr: "fr-FR",
  ru: "ru-RU",
  it: "it-IT",
  es: "es-ES",
};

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

for (const file of htmlFiles) {
  const rel = path.relative(DIST_DIR, file).replace(/\\/g, "/");
  if (rel === "404.html" || rel.startsWith("404/") || rel.startsWith("booking-confirmation/") || rel.startsWith("google")) continue;
  checkedCount++;

  const content = fs.readFileSync(file, "utf8");

  // Determine expected language
  const firstSegment = rel.split("/")[0];
  const isLocalized = languages.includes(firstSegment) && firstSegment !== "en";
  const expectedLang = isLocalized ? firstSegment : "en";

  // 1. Check <html lang="...">
  const langMatch = content.match(/<html[^>]+lang=["']([^"']+)["']/i);
  if (!langMatch || langMatch[1] !== expectedLang) {
    console.error(`[FAIL] ${rel}: Expected <html lang="${expectedLang}">, found "${langMatch ? langMatch[1] : "none"}"`);
    errors++;
  }

  // 2. Check robots + canonical rules
  const robotsMatch = content.match(/<meta[^>]+name=["']robots["'][^>]+content=["']([^"']+)["']/i);
  const canonicalMatch = content.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i);

  if (isLocalized) {
    // Incomplete localized routes must be noindex, follow and never render broken hotel placeholders
    if (!robotsMatch || !/noindex\s*,\s*follow/i.test(robotsMatch[1])) {
      console.error(`[FAIL] ${rel}: Expected robots="noindex, follow" on incomplete localized route, found "${robotsMatch ? robotsMatch[1] : "none"}"`);
      errors++;
    }
    if (/★\s*\(\s*\)/.test(content) || /DÈS\s*<\/span>\s*<span[^>]*>\s*<\/span>\s*<span[^>]*>\/ night/i.test(content)) {
      console.error(`[FAIL] ${rel}: Detected broken hotel card placeholder (★ () or empty / night)`);
      errors++;
    }
  } else {
    // Indexable English routes must have clean self-referencing canonical and index, follow
    if (!robotsMatch || !/index\s*,\s*follow/i.test(robotsMatch[1]) || /noindex/i.test(robotsMatch[1])) {
      console.error(`[FAIL] ${rel}: Expected indexable robots meta on English route, found "${robotsMatch ? robotsMatch[1] : "none"}"`);
      errors++;
    }
    if (!canonicalMatch) {
      console.error(`[FAIL] ${rel}: Missing self-referencing canonical tag`);
      errors++;
    } else {
      const expectedPath = rel === "index.html" ? "/" : `/${rel.replace(/\/index\.html$/, "/")}`;
      const expectedCanonical = `https://lankawayfinder.tours${expectedPath}`;
      if (canonicalMatch[1] !== expectedCanonical) {
        console.error(`[FAIL] ${rel}: Canonical mismatch: expected ${expectedCanonical}, got ${canonicalMatch[1]}`);
        errors++;
      }
    }
    if (/<link[^>]+hreflang=["'](de|fr|ru|it|es)["']/i.test(content)) {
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
}

if (errors === 0) {
  console.log(`[PASS] All ${checkedCount} public routes verified! English canonicals clean, incomplete locales noindex, follow with zero broken stay placeholders, and GetYourGuide locales intact!`);
  process.exit(0);
} else {
  console.error(`[FAILED] Found ${errors} validation errors.`);
  process.exit(1);
}
