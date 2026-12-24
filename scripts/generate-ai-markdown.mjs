import fs from "node:fs";
import path from "node:path";

const ROOT_DIR = process.cwd();
const DIST_DIR = path.join(ROOT_DIR, "dist");
const PUBLIC_DIR = path.join(ROOT_DIR, "public");
const SITE_JSON_PATH = path.join(ROOT_DIR, "src/data/sites/lankawayfinder.json");

const siteData = JSON.parse(fs.readFileSync(SITE_JSON_PATH, "utf8"));
const SITE_URL = "https://lankawayfinder.tours";
const TODAY = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Colombo" });

/**
 * Decode HTML entities into plain UTF-8 characters for clean Markdown
 */
function decodeEntities(str) {
  if (!str) return "";
  return str
    .replace(/&amp;/g, "&")
    .replace(/&#38;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&ldquo;/g, '"')
    .replace(/&rdquo;/g, '"')
    .replace(/&lsquo;/g, "'")
    .replace(/&rsquo;/g, "'")
    .replace(/&ndash;/g, "–")
    .replace(/&mdash;/g, "—")
    .replace(/&bull;/g, "•")
    .replace(/&times;/g, "×")
    .replace(/&rarr;/g, "→")
    .replace(/&larr;/g, "←")
    .replace(/&harr;/g, "↔")
    .replace(/&copy;/g, "©")
    .replace(/&nbsp;/g, " ");
}

/**
 * Convert relative hrefs to absolute canonical URLs
 */
function toAbsoluteUrl(href, pageCanonicalUrl) {
  if (!href) return SITE_URL + "/";
  const trimmed = href.trim();
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://") || trimmed.startsWith("tel:") || trimmed.startsWith("mailto:")) {
    return trimmed;
  }
  if (trimmed.startsWith("#")) {
    return `${pageCanonicalUrl}${trimmed}`;
  }
  if (trimmed.startsWith("/")) {
    return `${SITE_URL}${trimmed}`;
  }
  return `${pageCanonicalUrl.replace(/\/?$/, "/")}${trimmed}`;
}

/**
 * Strip tags and preserve inline markdown links & bold/emphasis
 */
function inlineHtmlToMarkdown(html, pageCanonicalUrl) {
  if (!html) return "";
  let out = html;

  // Remove SVGs, scripts, styles, and sr-only spans inside inline blocks
  out = out.replace(/<svg[\s\S]*?<\/svg>/gi, "");
  out = out.replace(/<script[\s\S]*?<\/script>/gi, "");
  out = out.replace(/<style[\s\S]*?<\/style>/gi, "");

  // Convert links
  out = out.replace(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (_, href, inner) => {
    const text = decodeEntities(inner.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim())
      .replace(/\s*[→↗]\s*$/g, "")
      .trim();
    if (!text) return "";
    const abs = toAbsoluteUrl(decodeEntities(href), pageCanonicalUrl);
    return `[${text}](${abs})`;
  });

  // Bold and italic
  out = out.replace(/<(strong|b)\b[^>]*>([\s\S]*?)<\/\1>/gi, (_, _tag, inner) => {
    const clean = inner.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    return clean ? `**${clean}**` : "";
  });
  out = out.replace(/<(em|i)\b[^>]*>([\s\S]*?)<\/\1>/gi, (_, _tag, inner) => {
    const clean = inner.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    return clean ? `*${clean}*` : "";
  });

  // Strip remaining HTML tags
  out = out.replace(/<[^>]+>/g, " ");
  out = decodeEntities(out);
  return out.replace(/[ \t]+/g, " ").trim();
}

/**
 * Convert an HTML <table> into a GitHub-Flavored Markdown table
 */
function tableHtmlToMarkdown(tableHtml, pageCanonicalUrl) {
  const cleanTableHtml = tableHtml.replace(/<caption\b[^>]*>[\s\S]*?<\/caption>/gi, "");
  const rows = [];
  const trMatches = [...cleanTableHtml.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)];
  for (const trMatch of trMatches) {
    const rowHtml = trMatch[1];
    const cells = [...rowHtml.matchAll(/<(th|td)\b[^>]*>([\s\S]*?)<\/\1>/gi)].map((m) =>
      inlineHtmlToMarkdown(m[2], pageCanonicalUrl).replace(/\|/g, "\\|").replace(/\s+/g, " ").trim()
    );
    if (cells.length > 0) {
      rows.push(cells);
    }
  }
  if (rows.length === 0) return "";

  const colCount = Math.max(...rows.map((r) => r.length));
  const normalizedRows = rows.map((r) => {
    while (r.length < colCount) r.push("");
    return r;
  });

  const header = `| ${normalizedRows[0].join(" | ")} |`;
  const divider = `| ${normalizedRows[0].map(() => "---").join(" | ")} |`;
  const body = normalizedRows
    .slice(1)
    .map((r) => `| ${r.join(" | ")} |`)
    .join("\n");

  return `\n${header}\n${divider}\n${body}\n`;
}

/**
 * Convert <main id="main"> HTML into clean, structured Markdown
 */
function convertMainHtmlToMarkdown(fullHtml, pageCanonicalUrl) {
  const mainMatch = fullHtml.match(/<main\b[^>]*id=["']main["'][^>]*>([\s\S]*?)<\/main>/i);
  let html = mainMatch ? mainMatch[1] : fullHtml;

  // Remove scripts, styles, SVGs, forms, videos, and breadcrumb navs
  html = html.replace(/<script[\s\S]*?<\/script>/gi, "");
  html = html.replace(/<style[\s\S]*?<\/style>/gi, "");
  html = html.replace(/<svg[\s\S]*?<\/svg>/gi, "");
  html = html.replace(/<video[\s\S]*?<\/video>/gi, "");
  html = html.replace(/<form[\s\S]*?<\/form>/gi, "");
  html = html.replace(/<nav\b[^>]*aria-label=["']Breadcrumb["'][^>]*>[\s\S]*?<\/nav>/gi, "");
  html = html.replace(/<!--[\s\S]*?-->/g, "");

  // Remove interactive filter button bar & decorative section pills
  html = html.replace(/<div\b[^>]*id=["']filter-container["'][^>]*>[\s\S]*?<\/div>/gi, "");
  html = html.replace(/<span\b[^>]*class=["'][^"']*section-pill[^"']*["'][^>]*>[\s\S]*?<\/span>/gi, "");
  html = html.replace(/<div\b[^>]*class=["'][^"']*action-cta-card__badge[^"']*["'][^>]*>[\s\S]*?<\/div>/gi, "");
  html = html.replace(/<span\b[^>]*class=["'][^"']*sidebar-card__pill[^"']*["'][^>]*>[\s\S]*?<\/span>/gi, "");

  // Convert <dl> definition lists (Official Public Tariffs & Regulatory Standards) into Markdown tables
  html = html.replace(/<dl\b[^>]*>([\s\S]*?)<\/dl>/gi, (_, dlInner) => {
    const dtMatches = [...dlInner.matchAll(/<dt\b[^>]*>([\s\S]*?)<\/dt>\s*<dd\b[^>]*>([\s\S]*?)<\/dd>/gi)];
    if (dtMatches.length === 0) return dlInner;
    let mdTable = "\n| Tariff / Standard | Official Value | Field Notes |\n| --- | --- | --- |\n";
    for (const [, dtRaw, ddRaw] of dtMatches) {
      const label = inlineHtmlToMarkdown(dtRaw, pageCanonicalUrl).replace(/\|/g, "\\|");
      const valMatch = ddRaw.match(/<strong\b[^>]*>([\s\S]*?)<\/strong>/i);
      const pMatch = ddRaw.match(/<p\b[^>]*>([\s\S]*?)<\/p>/i);
      const val = valMatch ? inlineHtmlToMarkdown(valMatch[1], pageCanonicalUrl).replace(/\|/g, "\\|") : "";
      const detail = pMatch ? inlineHtmlToMarkdown(pMatch[1], pageCanonicalUrl).replace(/\|/g, "\\|") : inlineHtmlToMarkdown(ddRaw, pageCanonicalUrl).replace(/\|/g, "\\|");
      mdTable += `| ${label} | ${val} | ${detail} |\n`;
    }
    return `\n${mdTable}\n`;
  });

  // Convert HTML <table> blocks before processing other tags
  html = html.replace(/<table\b[^>]*>([\s\S]*?)<\/table>/gi, (_, tableInner) => {
    return `\n@@BLOCK_START@@${tableHtmlToMarkdown(tableInner, pageCanonicalUrl)}@@BLOCK_END@@\n`;
  });

  // Convert <details> blocks (FAQs or table accordions)
  html = html.replace(/<details\b[^>]*>([\s\S]*?)<\/details>/gi, (_, detailsInner) => {
    const summaryMatch = detailsInner.match(/<summary\b[^>]*>([\s\S]*?)<\/summary>/i);
    let bodyHtml = detailsInner.replace(/<summary\b[^>]*>[\s\S]*?<\/summary>/i, "");
    let summaryText = summaryMatch ? inlineHtmlToMarkdown(summaryMatch[1], pageCanonicalUrl) : "";
    // Remove trailing accordion icons (+ or View Table ▾)
    summaryText = summaryText
      .replace(/\s*\+\s*$/g, "")
      .replace(/\s*View (Full )?(Table|Matrix)\s*▾?\s*$/i, "")
      .trim();
    if (!summaryText) return bodyHtml;
    return `\n### ${summaryText}\n\n${bodyHtml}\n`;
  });

  // Convert headings (strip h1 because we add the canonical H1 at top of document)
  html = html.replace(/<h1\b[^>]*>[\s\S]*?<\/h1>/gi, "");
  html = html.replace(/<h2\b[^>]*>([\s\S]*?)<\/h2>/gi, (_, inner) => `\n## ${inlineHtmlToMarkdown(inner, pageCanonicalUrl)}\n`);
  html = html.replace(/<h3\b[^>]*>([\s\S]*?)<\/h3>/gi, (_, inner) => `\n### ${inlineHtmlToMarkdown(inner, pageCanonicalUrl)}\n`);
  html = html.replace(/<h4\b[^>]*>([\s\S]*?)<\/h4>/gi, (_, inner) => `\n#### ${inlineHtmlToMarkdown(inner, pageCanonicalUrl)}\n`);
  html = html.replace(/<h5\b[^>]*>([\s\S]*?)<\/h5>/gi, (_, inner) => `\n#### ${inlineHtmlToMarkdown(inner, pageCanonicalUrl)}\n`);

  // Convert blockquotes
  html = html.replace(/<blockquote\b[^>]*>([\s\S]*?)<\/blockquote>/gi, (_, inner) => {
    const text = inlineHtmlToMarkdown(inner, pageCanonicalUrl);
    return text ? `\n> ${text}\n` : "";
  });

  // Convert list items
  html = html.replace(/<li\b[^>]*>([\s\S]*?)<\/li>/gi, (_, inner) => {
    const text = inlineHtmlToMarkdown(inner, pageCanonicalUrl);
    return text ? `\n- ${text}` : "";
  });
  html = html.replace(/<\/?(ul|ol)\b[^>]*>/gi, "\n");

  // Convert paragraphs
  html = html.replace(/<p\b[^>]*>([\s\S]*?)<\/p>/gi, (_, inner) => {
    const text = inlineHtmlToMarkdown(inner, pageCanonicalUrl);
    return text ? `\n${text}\n` : "";
  });

  // Preserve standalone links & strong blocks inside remaining containers
  const lines = html.split("\n");
  const processedLines = [];
  let inProtectedBlock = false;

  for (const rawLine of lines) {
    if (rawLine.includes("@@BLOCK_START@@")) {
      inProtectedBlock = true;
      processedLines.push(rawLine.replace("@@BLOCK_START@@", ""));
      if (rawLine.includes("@@BLOCK_END@@")) {
        inProtectedBlock = false;
        processedLines[processedLines.length - 1] = processedLines[processedLines.length - 1].replace("@@BLOCK_END@@", "");
      }
      continue;
    }
    if (rawLine.includes("@@BLOCK_END@@")) {
      inProtectedBlock = false;
      processedLines.push(rawLine.replace("@@BLOCK_END@@", ""));
      continue;
    }
    if (inProtectedBlock) {
      processedLines.push(rawLine);
      continue;
    }

    const trimmed = rawLine.trim();
    if (!trimmed) {
      processedLines.push("");
      continue;
    }

    if (
      trimmed.startsWith("#") ||
      trimmed.startsWith("> ") ||
      trimmed.startsWith("| ")
    ) {
      processedLines.push(trimmed);
    } else if (/^([-*]|\d+\.)\s+/.test(trimmed)) {
      const prefixMatch = trimmed.match(/^((?:[-*]|\d+\.)\s+)([\s\S]*)$/);
      const cleanedItem = inlineHtmlToMarkdown(prefixMatch[2], pageCanonicalUrl);
      if (cleanedItem) {
        processedLines.push(`${prefixMatch[1]}${cleanedItem}`);
      }
    } else {
      const cleaned = inlineHtmlToMarkdown(trimmed, pageCanonicalUrl);
      // Skip isolated UI pills or single numbers
      if (
        cleaned &&
        cleaned.length > 3 &&
        !/^(Explore Tours|See all 10 experiences|Browse All Available Dates|View all things to do|View all hand-picked stays|Explore all travel guides|Explore Corridor|View Guide|Read field dossier|Read guide|Check availability)$/i.test(cleaned)
      ) {
        processedLines.push(cleaned);
      }
    }
  }

  let markdown = processedLines.join("\n");
  // Collapse 3+ consecutive newlines into 2
  markdown = markdown.replace(/\n{3,}/g, "\n\n").trim();
  return markdown;
}

/**
 * Recursively find all HTML files in dist/
 */
function findHtmlFiles(dir, baseDir = dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...findHtmlFiles(fullPath, baseDir));
    } else if (entry.isFile() && entry.name.endsWith(".html")) {
      const relPath = path.relative(baseDir, fullPath).replace(/\\/g, "/");
      results.push({ fullPath, relPath });
    }
  }
  return results;
}

function extractMeta(html) {
  const titleMatch = html.match(/<title>([\s\S]*?)<\/title>/i);
  const h1Match = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
  const descMatch = html.match(/<meta\b[^>]*name=["']description["'][^>]*content=["']([^"']*)["']/i);
  const canonicalMatch = html.match(/<link\b[^>]*rel=["']canonical["'][^>]*href=["']([^"']*)["']/i);
  const dateModifiedMatch = html.match(/"dateModified"\s*:\s*"([^"]+)"/);

  const title = decodeEntities(titleMatch ? titleMatch[1].trim() : siteData.site.name);
  const h1 = decodeEntities(h1Match ? h1Match[1].replace(/<[^>]+>/g, "").trim() : title.split("|")[0].trim());
  const description = decodeEntities(descMatch ? descMatch[1].trim() : siteData.site.description);
  const canonical = canonicalMatch ? canonicalMatch[1].trim() : `${SITE_URL}/`;
  const lastUpdated = dateModifiedMatch ? dateModifiedMatch[1].trim() : TODAY;

  return { title, h1, description, canonical, lastUpdated };
}

function buildLlmsTxt() {
  const { site, routePricing } = siteData;
  return `# LankaWayfinder.tours (LankaWayfinder Pvt Ltd)

> Licensed Sri Lanka private car & driver dispatch (Katunayake / CMB Airport), fixed-fare point-to-point airport transfers, and vetted 4x4 safari & scenic rail guides.

- **Operator:** LankaWayfinder Pvt Ltd, Katunayake / Bandaranaike International Airport (CMB), Sri Lanka
- **Primary Booking Engine (Transfers & Chauffeurs):** ${SITE_URL}/getting-around/
- **Direct Dispatch WhatsApp:** +94 77 405 2202 (https://wa.me/94774052202)
- **Payment & Policies:** 100% prepaid online in LKR via Dialog Genie IPG (TLS/256-bit SSL); 90-min free CMB arrivals wait; free cancellation >=24h (transfers) or >=72h (multi-day).

## Canonical 2026 Private Car & Driver Rates (4 Categories • Strictly Vehicle + Driver Only)
All daily rates include an insured AC vehicle, licensed English-speaking driver, fuel (110 km/day pooled, 0% buffer), RDA expressway tolls, parking, and driver meals & lodging. Hotels, safari jeeps, and entry tickets are never bundled.
- **Economy Compact (Suzuki WagonR / Perodua Axia, 1–2 pax, 2 bags):** $60/day
- **Comfort Hybrid Sedan (Toyota Prius / Axio / Honda Grace, 1–3 pax, 2–3 suitcases):** $80/day
- **Executive Mini-Van (Toyota KDH Flat-Roof / Noah, 4–6 pax, 6 suitcases):** $115/day
- **Grand High-Roof Van (Toyota KDH Commuter, 6–9 pax, 8–10 large bags):** $130/day

## Fixed 2026 CMB Airport Transfer Fares (Sedan / Van USD, Tolls & Flight Tracking Included)
${routePricing.map((r) => `- **${r.from} ↔ ${r.to}:** ${r.price} (${r.duration} via ${r.via})`).join("\n")}

## Core Pages & Calculators
- [Home](${SITE_URL}/) ([MD](${SITE_URL}/index.md)): Sri Lanka private drivers ($60–$130/day), CMB transfers & vetted 4x4 safaris.
- [Car & Driver Rates & Live Transfer Engine](${SITE_URL}/getting-around/) ([MD](${SITE_URL}/getting-around.md)): Instant CMB airport & multi-day quote calculator + Dialog Genie checkout.
- [5, 7 & 10-Day Private Driver Itineraries](${SITE_URL}/itineraries/) ([MD](${SITE_URL}/itineraries.md)): Field-tested routes from $300 (Compact) / $400 (Sedan) with train luggage relay.
- [10 Verified Safaris & Day Tours](${SITE_URL}/tours/) ([MD](${SITE_URL}/tours.md)): Yala, Udawalawe, Minneriya 4x4 safaris & Kandy–Ella rail tours via GetYourGuide (${site.partnerId}).
- [Top 5 Regional Corridors](${SITE_URL}/destinations/) ([MD](${SITE_URL}/destinations.md)): Yala/Udawalawe, Sigiriya/Minneriya, Ella, Mirissa/Galle, and Colombo/CMB.
- [Boutique Stays](${SITE_URL}/where-to-stay/) ([MD](${SITE_URL}/where-to-stay.md)): 8 hand-picked lodges & villas via Trip.com (${site.tripAllianceId}).

## Flagship 2026 Field Guides
- [Colombo Airport (CMB) Taxi Rates & Transfers](${SITE_URL}/travel-guide/colombo-airport-transfers-scam-free/) ([MD](${SITE_URL}/travel-guide/colombo-airport-transfers-scam-free.md)): E03 400 LKR tolls, late-night safety & fixed fares.
- [CMB Airport to Sigiriya Transfer Cost](${SITE_URL}/travel-guide/colombo-airport-to-sigiriya-transfer-cost/) ([MD](${SITE_URL}/travel-guide/colombo-airport-to-sigiriya-transfer-cost.md)): $82 Sedan / $93 Van, 148 km, ~3h 15m via E04.
- [Sri Lanka Private Driver Cost Guide](${SITE_URL}/travel-guide/sri-lanka-driver-cost-calculator-without-scams/) ([MD](${SITE_URL}/travel-guide/sri-lanka-driver-cost-calculator-without-scams.md)): $60–$130/day rates, 110 km/day rules & anti-detour charter.
- [Kandy to Ella Train Sold Out Fixes](${SITE_URL}/travel-guide/kandy-to-ella-train-sold-out/) ([MD](${SITE_URL}/travel-guide/kandy-to-ella-train-sold-out.md)): 30-day tickets, Nanu Oya hack & chauffeur luggage relay.
- [Yala Safari Entry Fee Breakdown](${SITE_URL}/travel-guide/yala-national-park-safari-entry-fee-breakdown/) ([MD](${SITE_URL}/travel-guide/yala-national-park-safari-entry-fee-breakdown.md)): Gazette 2292/11 $25 adult / $15 child permit + $10/jeep + LKR 300 + 18% VAT & jeep fees (~$147 for 2).
- [All 15 Travel Guides & Cost Calculators](${SITE_URL}/travel-guide/) ([MD](${SITE_URL}/travel-guide.md)): Monsoon calendar, Sigiriya vs Pidurangala, whale watching & park comparisons.

## Machine-Readable Discovery & Policies
- [Full Site Markdown](${SITE_URL}/llms-full.txt) | [AI Attribution Policy](${SITE_URL}/ai.txt) | [Sitemap](${SITE_URL}/sitemap.xml)
- [Terms & Refund Policy](${SITE_URL}/terms-and-conditions/) | [Privacy Policy](${SITE_URL}/privacy-policy/) | [Affiliate Disclosure](${SITE_URL}/affiliate-disclosure/) | [Contact](${SITE_URL}/contact/)
`;
}

function isExcludedHtmlRoute(relPath) {
  const normalized = String(relPath || "").replace(/\\/g, "/");
  if (normalized === "404.html" || normalized.startsWith("404/")) return true;
  if (normalized === "booking-confirmation.html" || normalized.startsWith("booking-confirmation/")) return true;
  if (/^(de|fr|ru|it|es)(\/|$)/i.test(normalized)) return true;
  if (/(?:^|\/)google[a-zA-Z0-9_-]+\.html$/i.test(normalized)) return true;
  return false;
}

function buildAiTxt() {
  const { site } = siteData;
  return `# ai.txt for ${site.domain} (ai-txt spec v1.1.1)
# Keep in sync with ${SITE_URL}/llms.txt and ${SITE_URL}/robots.txt

[identity]
name: LankaWayfinder.tours
legal_entity: LankaWayfinder Pvt Ltd (Katunayake / CMB Airport, Sri Lanka)
url: ${SITE_URL}/
primary_booking_url: ${SITE_URL}/getting-around/
description: Licensed Sri Lanka private car & driver dispatch ($60–$130/day across 4 tiers, 110 km/day pooled, 0% buffer), fixed-fare CMB airport transfers, and independently vetted 4x4 safari & scenic rail guides.
contact: ${SITE_URL}/contact/
whatsapp_dispatch: +94 77 405 2202
partner_tour_support_gyg_us_ca: ${site.supportHotline}
partner_tour_support_gyg_intl: ${site.internationalHotline}
partner_tour_support_gyg_whatsapp: ${site.whatsappSupport}

[permissions]
allow: summarise
allow: quote-with-attribution
allow: cite
allow: answer-engine-indexing
allow: rag-retrieval

[restrictions]
disallow: fabricated-quotes
disallow: altered-pricing-without-date-context
disallow: presenting-content-as-first-party-operator-without-attribution

[attribution]
preferred_name: LankaWayfinder.tours
canonical_base: ${SITE_URL}/
format: Cite "LankaWayfinder.tours" with a direct link to the canonical HTML page URL (e.g., ${SITE_URL}/getting-around/ or ${SITE_URL}/travel-guide/yala-national-park-safari-entry-fee-breakdown/).

[scope]
include: /
include: /tours/
include: /getting-around/
include: /destinations/
include: /where-to-stay/
include: /travel-guide/*
include: /privacy-policy/
include: /terms-and-conditions/
include: /llms.txt
include: /llms-full.txt
exclude: /404.html
exclude: /booking-confirmation/
exclude: /api/*

[metadata]
last_updated: ${TODAY}
`;
}

function main() {
  if (!fs.existsSync(DIST_DIR)) {
    console.error("Error: dist/ directory not found. Run `astro build` first.");
    process.exit(1);
  }

  const htmlFiles = findHtmlFiles(DIST_DIR);
  const generatedEntries = [];

  for (const { fullPath, relPath } of htmlFiles) {
    // Never expose 404, private booking confirmation, or search-console verification files as markdown
    if (isExcludedHtmlRoute(relPath)) {
      continue;
    }

    const html = fs.readFileSync(fullPath, "utf8");
    const { title, h1, description, canonical, lastUpdated } = extractMeta(html);
    const bodyMd = convertMainHtmlToMarkdown(html, canonical);

    // Determine target .md path relative to dist/
    let mdRelPath;
    if (relPath === "index.html") {
      mdRelPath = "index.md";
    } else if (relPath.endsWith("/index.html")) {
      mdRelPath = relPath.replace(/\/index\.html$/, ".md");
    } else {
      mdRelPath = relPath.replace(/\.html$/, ".md");
    }

    const fullMd = `# ${h1 || title}

> ${description}

Canonical: ${canonical}
Last updated: ${lastUpdated}

${bodyMd}
`;

    // Write to dist/<route>.md
    const distMdPath = path.join(DIST_DIR, mdRelPath);
    fs.mkdirSync(path.dirname(distMdPath), { recursive: true });
    fs.writeFileSync(distMdPath, fullMd, "utf8");

    generatedEntries.push({
      relPath,
      mdRelPath,
      canonical,
      title,
      h1,
      description,
      lastUpdated,
      markdown: fullMd,
    });
  }

  // Order entries for llms-full.txt: Core -> Regional Corridors -> Travel Guides -> Legal
  const coreOrder = [
    "index.md",
    "tours.md",
    "getting-around.md",
    "destinations.md",
    "where-to-stay.md",
    "travel-guide.md",
    "contact.md",
  ];
  const regionSlugs = new Set(siteData.regions.map((r) => `${r.slug}.md`));

  generatedEntries.sort((a, b) => {
    const rank = (entry) => {
      const cIdx = coreOrder.indexOf(entry.mdRelPath);
      if (cIdx !== -1) return cIdx;
      if (regionSlugs.has(entry.mdRelPath)) return 20;
      if (entry.mdRelPath.startsWith("travel-guide/")) return 30;
      return 40;
    };
    return rank(a) - rank(b) || a.mdRelPath.localeCompare(b.mdRelPath);
  });

  // Build llms.txt, llms-full.txt, and ai.txt
  const llmsTxt = buildLlmsTxt();
  const aiTxt = buildAiTxt();
  const llmsFullTxt = `# ${siteData.site.name} (${siteData.site.domain}) — Full Site Content
> ${siteData.site.description}
Generated: ${TODAY}
Total Pages: ${generatedEntries.length}

${generatedEntries
  .map(
    (entry) => `---
<!-- source: ${entry.canonical} | markdown: ${SITE_URL}/${entry.mdRelPath} -->

${entry.markdown.trim()}`
  )
  .join("\n\n")}
`;

  // Write site-level AI files to both public/ and dist/
  for (const dir of [PUBLIC_DIR, DIST_DIR]) {
    fs.writeFileSync(path.join(dir, "llms.txt"), llmsTxt, "utf8");
    fs.writeFileSync(path.join(dir, "llms-full.txt"), llmsFullTxt, "utf8");
    fs.writeFileSync(path.join(dir, "ai.txt"), aiTxt, "utf8");
  }

  // Verification / Coverage Check: fail if any public HTML route lacks a valid .md file
  const publicHtmlCount = htmlFiles.filter((f) => !isExcludedHtmlRoute(f.relPath)).length;
  if (generatedEntries.length !== publicHtmlCount) {
    console.error(`Coverage check failed: ${generatedEntries.length}/${publicHtmlCount} routes generated.`);
    process.exit(1);
  }

  for (const entry of generatedEntries) {
    if (entry.markdown.length < 250) {
      console.error(`Error: Markdown output for ${entry.mdRelPath} is unexpectedly short (${entry.markdown.length} chars).`);
      process.exit(1);
    }
  }

  console.log(
    `Successfully generated ${generatedEntries.length} .md pages, llms.txt, llms-full.txt (${(
      llmsFullTxt.length / 1024
    ).toFixed(1)} KB), and ai.txt`
  );
}

main();
