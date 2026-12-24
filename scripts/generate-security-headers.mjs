import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const ROOT_DIR = process.cwd();
const DIST_DIR = path.join(ROOT_DIR, "dist");
const PUBLIC_DIR = path.join(ROOT_DIR, "public");

const SKIP_SCRIPT_TYPES = new Set(["application/ld+json", "application/json"]);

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

function getScriptType(attrs) {
  const match = attrs.match(/\btype\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
  if (!match) return "";
  return (match[1] ?? match[2] ?? match[3] ?? "").trim().toLowerCase();
}

function hasSrcAttribute(attrs) {
  return /\bsrc\s*=/i.test(attrs);
}

function assertNoInlineEventHandlers(distDir) {
  const htmlFiles = findHtmlFiles(distDir);
  const violations = [];
  const attrRegex = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  const tagRegex = /<([a-zA-Z][a-zA-Z0-9:-]*)\b((?:[^>"']|"[^"]*"|'[^']*')*)>/g;

  for (const { fullPath, relPath } of htmlFiles) {
    const rawHtml = fs.readFileSync(fullPath, "utf8");
    const htmlOnly = rawHtml
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "");

    for (const tagMatch of htmlOnly.matchAll(tagRegex)) {
      const tagName = tagMatch[1].toLowerCase();
      const attrs = tagMatch[2] || "";
      if (!attrs) continue;
      for (const attrMatch of attrs.matchAll(attrRegex)) {
        const attrName = (attrMatch[1] || "").toLowerCase();
        const attrVal = (attrMatch[2] ?? attrMatch[3] ?? attrMatch[4] ?? "").trim();
        if (/^on[a-z]{2,}$/.test(attrName)) {
          violations.push(`${relPath}: <${tagName} ${attrName}=...>`);
        } else if (
          (attrName === "href" || attrName === "src" || attrName === "action" || attrName === "formaction") &&
          /^(?:javascript|vbscript):/i.test(attrVal.replace(/[\u0000-\u0020]+/g, ""))
        ) {
          violations.push(`${relPath}: <${tagName} ${attrName}="${attrVal.slice(0, 40)}">`);
        }
      }
    }
  }

  if (violations.length > 0) {
    console.error("Error: Inline event handlers or javascript: URIs violate strict CSP:");
    for (const v of violations.slice(0, 20)) console.error(`  - ${v}`);
    if (violations.length > 20) console.error(`  ... and ${violations.length - 20} more.`);
    process.exit(1);
  }
}

function collectInlineScriptHashes(distDir) {
  const hashes = new Map(); // token -> Set<relPath>
  const htmlFiles = findHtmlFiles(distDir);

  const scriptRegex = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  for (const { fullPath, relPath } of htmlFiles) {
    const html = fs.readFileSync(fullPath, "utf8");
    for (const match of html.matchAll(scriptRegex)) {
      const attrs = match[1] || "";
      const body = match[2] || "";
      if (hasSrcAttribute(attrs)) continue;

      const mime = getScriptType(attrs);
      if (mime && SKIP_SCRIPT_TYPES.has(mime)) continue;

      const digest = crypto.createHash("sha256").update(body, "utf8").digest("base64");
      const token = `'sha256-${digest}'`;
      if (!hashes.has(token)) {
        hashes.set(token, new Set());
      }
      hashes.get(token).add(relPath);
    }
  }

  return hashes;
}

function buildContentSecurityPolicy(scriptHashTokens) {
  const scriptSrcParts = [
    "'self'",
    ...scriptHashTokens,
    "https://widget.getyourguide.com",
    "https://us-assets.i.posthog.com",
    "https://static.cloudflareinsights.com",
    "https://www.googletagmanager.com",
    "https://www.googleadservices.com",
    "https://*.doubleclick.net",
    "https://pagead2.googlesyndication.com"
  ];

  const directives = [
    "default-src 'self'",
    `script-src ${scriptSrcParts.join(" ")}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: https://images.unsplash.com https://*.getyourguide.com https://*.google.com https://google.com https://www.google.co.uk https://www.google.ca https://www.google.com.au https://www.google.lk https://www.google.de https://www.google.fr https://www.googletagmanager.com https://*.googleadservices.com https://*.doubleclick.net https://*.google-analytics.com https://pagead2.googlesyndication.com https://*.basemaps.cartocdn.com https://hatscripts.github.io https://flagcdn.com",
    "media-src 'self'",
    "connect-src 'self' https://formsubmit.co https://us.i.posthog.com https://us-assets.i.posthog.com https://*.getyourguide.com https://cloudflareinsights.com https://www.googletagmanager.com https://*.googleadservices.com https://*.doubleclick.net https://www.google.com https://www.google.co.uk https://www.google.ca https://www.google.com.au https://www.google.lk https://*.google-analytics.com https://*.analytics.google.com https://pagead2.googlesyndication.com",
    "frame-src https://www.googletagmanager.com https://*.doubleclick.net",
    "object-src 'none'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'"
  ];

  return directives.join("; ");
}

function buildHeadersFile(cspValue) {
  return `# Cloudflare Pages Security, Privacy & Caching Headers (auto-generated by scripts/generate-security-headers.mjs)
/*
  Strict-Transport-Security: max-age=31536000; includeSubDomains; preload
  Content-Security-Policy: ${cspValue}
  X-Frame-Options: DENY
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=(), focus-without-user-activation=()
  Cross-Origin-Opener-Policy: same-origin-allow-popups
  Cross-Origin-Resource-Policy: same-origin
  X-Permitted-Cross-Domain-Policies: none
  Link: <https://lankawayfinder.tours/llms.txt>; rel="describedby"; type="text/plain", <https://lankawayfinder.tours/llms-full.txt>; rel="describedby"; type="text/plain", <https://lankawayfinder.tours/ai.txt>; rel="describedby"; type="text/plain"

/booking-confirmation
  X-Robots-Tag: noindex, nofollow
  Cache-Control: no-store

/booking-confirmation/*
  X-Robots-Tag: noindex, nofollow
  Cache-Control: no-store

/api/*
  X-Robots-Tag: noindex, nofollow
  Cache-Control: no-store

/*.md
  Content-Type: text/markdown; charset=utf-8
  X-Robots-Tag: noindex, follow
  Access-Control-Allow-Origin: *
  ! Cross-Origin-Resource-Policy
  Cross-Origin-Resource-Policy: cross-origin
  Cache-Control: public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400

/llms.txt
  Content-Type: text/plain; charset=utf-8
  Access-Control-Allow-Origin: *
  ! Cross-Origin-Resource-Policy
  Cross-Origin-Resource-Policy: cross-origin
  Cache-Control: public, max-age=3600, s-maxage=86400

/llms-full.txt
  Content-Type: text/plain; charset=utf-8
  Access-Control-Allow-Origin: *
  ! Cross-Origin-Resource-Policy
  Cross-Origin-Resource-Policy: cross-origin
  Cache-Control: public, max-age=3600, s-maxage=86400

/ai.txt
  Content-Type: text/plain; charset=utf-8
  Access-Control-Allow-Origin: *
  ! Cross-Origin-Resource-Policy
  Cross-Origin-Resource-Policy: cross-origin
  Cache-Control: public, max-age=3600, s-maxage=86400

/_astro/*
  Cache-Control: public, max-age=31536000, immutable

/assets/*
  Cache-Control: public, max-age=2592000

/assets/telemetry.js
  ! Cache-Control
  Cache-Control: public, max-age=3600, must-revalidate

/assets/google-ads.js
  ! Cache-Control
  Cache-Control: public, max-age=3600, must-revalidate

/videos/*
  Cache-Control: public, max-age=31536000, immutable
`;
}

function main() {
  if (!fs.existsSync(DIST_DIR)) {
    console.error("Error: dist/ directory not found. Run `astro build` first.");
    process.exit(1);
  }

  for (const legacyPath of [path.join(PUBLIC_DIR, ".htaccess"), path.join(DIST_DIR, ".htaccess")]) {
    if (fs.existsSync(legacyPath)) {
      console.error(`Error: Legacy .htaccess file must not exist: ${legacyPath}`);
      process.exit(1);
    }
  }

  for (const forbiddenMd of [
    path.join(DIST_DIR, "booking-confirmation.md"),
    path.join(DIST_DIR, "booking-confirmation/index.md")
  ]) {
    if (fs.existsSync(forbiddenMd)) {
      console.error(`Error: Sensitive route must not be exported as markdown: ${forbiddenMd}`);
      process.exit(1);
    }
  }

  assertNoInlineEventHandlers(DIST_DIR);

  const hashMap = collectInlineScriptHashes(DIST_DIR);
  const sortedHashes = [...hashMap.keys()].sort();
  const cspValue = buildContentSecurityPolicy(sortedHashes);

  const scriptSrcDirective = cspValue
    .split(";")
    .map((d) => d.trim())
    .find((d) => d.startsWith("script-src "));

  if (!scriptSrcDirective || scriptSrcDirective.includes("'unsafe-inline'") || scriptSrcDirective.includes("'unsafe-eval'")) {
    console.error("Error: Invalid script-src policy generated (unsafe token detected).");
    process.exit(1);
  }

  if (cspValue.length >= 1900) {
    console.error(`Error: CSP header value is ${cspValue.length} chars (must stay < 1900 for Cloudflare Pages limits).`);
    process.exit(1);
  }

  const headersContent = buildHeadersFile(cspValue);
  fs.writeFileSync(path.join(PUBLIC_DIR, "_headers"), headersContent, "utf8");
  fs.writeFileSync(path.join(DIST_DIR, "_headers"), headersContent, "utf8");

  console.log(
    `Generated security _headers (${sortedHashes.length} inline script SHA-256 hash(es), CSP length ${cspValue.length} chars) -> public/_headers & dist/_headers`
  );
}

main();
