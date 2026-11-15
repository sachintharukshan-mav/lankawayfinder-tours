#!/usr/bin/env node
/**
 * scripts/verify-transfers.mjs
 * Programmatic verification suite for LankaWayfinder.tours transfer booking engine migration.
 *
 * Verifies:
 * 1. Zero instances of deprecated domain in source files (src/, scripts/, functions/, public/).
 * 2. All transfer CTA links point to LankaWayfinder.tours booking engine routes:
 *    - /getting-around/#uber-map-booking (or localized /{lang}/getting-around/#uber-map-booking)
 *    - #uber-map-booking (for on-page links on getting-around pages)
 * 3. Zero instances of deprecated domain in built static output (dist/).
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const ROOT_DIR = process.cwd();
const DIST_DIR = path.join(ROOT_DIR, "dist");
const SOURCE_DIRS = ["src", "scripts", "functions", "public"];

// Dynamic string construction to prevent self-matching in verify-transfers.mjs
const FORBIDDEN_DOMAIN = ["lankawayfinder", "com"].join(".");
const FORBIDDEN_HYPHEN = ["lankawayfinder", "com"].join("-");
const FORBIDDEN_REGEX = new RegExp(
  `${FORBIDDEN_DOMAIN.replace(".", "\\.")}|${FORBIDDEN_HYPHEN}`,
  "i"
);

const BINARY_EXTENSIONS = new Set([
  ".png", ".jpg", ".jpeg", ".webp", ".avif", ".gif",
  ".ico", ".woff", ".woff2", ".ttf", ".eot", ".otf",
  ".pdf", ".zip", ".tar", ".gz", ".mp4", ".webm"
]);

let totalChecks = 0;
let passedChecks = 0;
let failedChecks = 0;

function assert(condition, message, details = "") {
  totalChecks++;
  if (condition) {
    passedChecks++;
    console.log(`[PASS] ${message}`);
  } else {
    failedChecks++;
    console.error(`[FAIL] ${message}`);
    if (details) {
      console.error(`       Detail: ${details}`);
    }
  }
}

/**
 * Recursively find all text files in a directory
 */
function findTextFiles(dir, fileList = []) {
  if (!fs.existsSync(dir)) return fileList;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "node_modules" || entry.name === ".git") continue;
      findTextFiles(fullPath, fileList);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (!BINARY_EXTENSIONS.has(ext)) {
        fileList.push(fullPath);
      }
    }
  }
  return fileList;
}

/**
 * Scan files for forbidden domain occurrences
 */
function scanFilesForForbiddenDomain(files) {
  const violations = [];
  for (const filePath of files) {
    try {
      const content = fs.readFileSync(filePath, "utf8");
      if (FORBIDDEN_REGEX.test(content)) {
        const lines = content.split(/\r?\n/);
        lines.forEach((line, idx) => {
          if (FORBIDDEN_REGEX.test(line)) {
            violations.push({
              file: path.relative(ROOT_DIR, filePath).replace(/\\/g, "/"),
              line: idx + 1,
              snippet: line.trim()
            });
          }
        });
      }
    } catch (err) {
      console.warn(`[WARN] Could not read file ${filePath}: ${err.message}`);
    }
  }
  return violations;
}

async function runVerification() {
  const isSourceOnly = process.argv.includes("--source-only");

  console.log("================================================================");
  console.log("   LANKAWAYFINDER.TOURS — TRANSFER MIGRATION VERIFICATION SUITE ");
  console.log("================================================================\n");

  // -------------------------------------------------------------
  // SUITE 1: Source Files Zero-Domain Cleanliness
  // -------------------------------------------------------------
  console.log("--- 1. SOURCE CODE ZERO-DOMAIN VERIFICATION (src/, scripts/, functions/, public/) ---");
  const sourceFiles = [];
  for (const dir of SOURCE_DIRS) {
    findTextFiles(path.join(ROOT_DIR, dir), sourceFiles);
  }

  const sourceViolations = scanFilesForForbiddenDomain(sourceFiles);
  assert(
    sourceViolations.length === 0,
    `Zero instances of ${FORBIDDEN_DOMAIN} or ${FORBIDDEN_HYPHEN} in source files (${sourceFiles.length} text files scanned)`,
    sourceViolations.map((v) => `${v.file}:${v.line} -> ${v.snippet}`).join("\n       ")
  );

  // -------------------------------------------------------------
  // SUITE 2: Transfer CTA Wiring in Core Source Components
  // -------------------------------------------------------------
  console.log("\n--- 2. TRANSFER CTA LINK INTEGRITY IN SOURCE CODE ---");

  // 2.1 Navigation Component Check
  const navPath = path.join(ROOT_DIR, "src/components/Navigation.astro");
  if (fs.existsSync(navPath)) {
    const navContent = fs.readFileSync(navPath, "utf8");
    const hasTransferRoute = navContent.includes("/getting-around/#uber-map-booking");
    const hasInternalTransfer = /href:\s*getLocalizedUrl\(currentLang,\s*["']\/getting-around\/#uber-map-booking["']\),\s*external:\s*false/s.test(navContent);
    assert(
      hasTransferRoute,
      "Navigation.astro links transfer item to /getting-around/#uber-map-booking"
    );
    assert(
      hasInternalTransfer,
      "Navigation.astro transfer link is marked internal (external: false)"
    );
  } else {
    assert(false, "src/components/Navigation.astro exists");
  }

  // 2.2 Footer Component Check
  const footerPath = path.join(ROOT_DIR, "src/components/Footer.astro");
  if (fs.existsSync(footerPath)) {
    const footerContent = fs.readFileSync(footerPath, "utf8");
    assert(
      footerContent.includes("/getting-around/#uber-map-booking"),
      "Footer.astro airport transfer link points to /getting-around/#uber-map-booking"
    );
  } else {
    assert(false, "src/components/Footer.astro exists");
  }

  // 2.3 Chauffeur Booking Grid Check
  const gridPath = path.join(ROOT_DIR, "src/components/ChauffeurBookingGrid.astro");
  if (fs.existsSync(gridPath)) {
    const gridContent = fs.readFileSync(gridPath, "utf8");
    assert(
      gridContent.includes('href="#uber-map-booking"'),
      "ChauffeurBookingGrid.astro transfer card & banner point to #uber-map-booking"
    );
  } else {
    assert(false, "src/components/ChauffeurBookingGrid.astro exists");
  }

  // 2.4 Driver Fare Calculator Check
  const calcPath = path.join(ROOT_DIR, "src/components/DriverFareCalculator.astro");
  if (fs.existsSync(calcPath)) {
    const calcContent = fs.readFileSync(calcPath, "utf8");
    assert(
      calcContent.includes('getLocalizedUrl(lang, "/getting-around/#uber-map-booking")') &&
        calcContent.includes("href={transferBookingHref}"),
      "DriverFareCalculator.astro secondary transfer CTA uses localized /getting-around/#uber-map-booking route"
    );
  } else {
    assert(false, "src/components/DriverFareCalculator.astro exists");
  }

  // 2.5 Reddit / AEO Bridge Section Check
  const redditPath = path.join(ROOT_DIR, "src/components/RedditDriverAeoSection.astro");
  if (fs.existsSync(redditPath)) {
    const redditContent = fs.readFileSync(redditPath, "utf8");
    assert(
      redditContent.includes('href="#uber-map-booking"'),
      "RedditDriverAeoSection.astro transfer CTA points to #uber-map-booking"
    );
  } else {
    assert(false, "src/components/RedditDriverAeoSection.astro exists");
  }

  // 2.6 Telemetry Check
  const telemetryPath = path.join(ROOT_DIR, "public/assets/telemetry.js");
  if (fs.existsSync(telemetryPath)) {
    const telemetryContent = fs.readFileSync(telemetryPath, "utf8");
    assert(
      telemetryContent.includes("#uber-map-booking") && telemetryContent.includes("uber_map_booking"),
      "public/assets/telemetry.js tracks internal #uber-map-booking clicks with uber_map_booking channel"
    );
  } else {
    assert(false, "public/assets/telemetry.js exists");
  }

  // 2.7 AI Markdown Generator Check
  const aiGenPath = path.join(ROOT_DIR, "scripts/generate-ai-markdown.mjs");
  if (fs.existsSync(aiGenPath)) {
    const aiGenContent = fs.readFileSync(aiGenPath, "utf8");
    assert(
      !FORBIDDEN_REGEX.test(aiGenContent),
      `scripts/generate-ai-markdown.mjs contains zero ${FORBIDDEN_DOMAIN} template references`
    );
  } else {
    assert(false, "scripts/generate-ai-markdown.mjs exists");
  }

  // -------------------------------------------------------------
  // SUITE 3: Built Static Artifacts Verification (dist/)
  // -------------------------------------------------------------
  console.log("\n--- 3. STATIC BUILD ARTIFACTS VERIFICATION (dist/) ---");

  if (isSourceOnly) {
    console.log("[SKIP] dist/ verification skipped (--source-only flag provided).");
  } else if (!fs.existsSync(DIST_DIR)) {
    assert(
      false,
      "dist/ directory exists",
      "Run 'npm run build' first to generate and verify static production artifacts."
    );
  } else {
    const distFiles = findTextFiles(DIST_DIR);
    const distViolations = scanFilesForForbiddenDomain(distFiles);

    assert(
      distViolations.length === 0,
      `Zero instances of ${FORBIDDEN_DOMAIN} or ${FORBIDDEN_HYPHEN} in dist/ (${distFiles.length} build artifact files scanned)`,
      distViolations.map((v) => `${v.file}:${v.line} -> ${v.snippet}`).join("\n       ")
    );

    // Specific build artifact checks
    const indexHtmlPath = path.join(DIST_DIR, "index.html");
    if (fs.existsSync(indexHtmlPath)) {
      const indexHtml = fs.readFileSync(indexHtmlPath, "utf8");
      assert(
        indexHtml.includes("/getting-around/#uber-map-booking"),
        "dist/index.html includes desktop nav link to /getting-around/#uber-map-booking"
      );
      assert(
        /href=["']\/getting-around\/#uber-map-booking["']/.test(indexHtml),
        "dist/index.html includes footer link to /getting-around/#uber-map-booking"
      );
    }

    const gettingAroundPath = path.join(DIST_DIR, "getting-around/index.html");
    if (fs.existsSync(gettingAroundPath)) {
      const gaHtml = fs.readFileSync(gettingAroundPath, "utf8");
      assert(
        gaHtml.includes('id="uber-map-booking"'),
        "dist/getting-around/index.html mounts booking engine anchor #uber-map-booking"
      );
      assert(
        gaHtml.includes('href="#uber-map-booking"'),
        "dist/getting-around/index.html contains on-page CTA links to #uber-map-booking"
      );
    }

    // Dead in-page anchor audit across all built HTML files
    const distHtmlFiles = distFiles.filter((f) => f.endsWith(".html"));
    const deadAnchorFiles = [];
    for (const htmlPath of distHtmlFiles) {
      const html = fs.readFileSync(htmlPath, "utf8");
      if (html.includes('href="#uber-map-booking"') && !html.includes('id="uber-map-booking"')) {
        deadAnchorFiles.push(path.relative(ROOT_DIR, htmlPath).replace(/\\/g, "/"));
      }
    }
    assert(
      deadAnchorFiles.length === 0,
      `Zero dead in-page #uber-map-booking anchors across ${distHtmlFiles.length} HTML pages`,
      deadAnchorFiles.join(", ")
    );

    // Trailing-slash fragment audit across all dist artifacts
    const trailingSlashFragmentFiles = [];
    for (const filePath of distFiles) {
      const content = fs.readFileSync(filePath, "utf8");
      if (content.includes("#uber-map-booking/")) {
        trailingSlashFragmentFiles.push(path.relative(ROOT_DIR, filePath).replace(/\\/g, "/"));
      }
    }
    assert(
      trailingSlashFragmentFiles.length === 0,
      `Zero malformed #uber-map-booking/ trailing-slash fragments across ${distFiles.length} dist files`,
      trailingSlashFragmentFiles.join(", ")
    );

    // AI txt files check
    for (const txtFile of ["llms.txt", "llms-full.txt", "ai.txt"]) {
      const txtPath = path.join(DIST_DIR, txtFile);
      if (fs.existsSync(txtPath)) {
        const txtContent = fs.readFileSync(txtPath, "utf8");
        assert(
          !FORBIDDEN_REGEX.test(txtContent),
          `dist/${txtFile} contains zero ${FORBIDDEN_DOMAIN} references`
        );
        if (txtFile === "llms-full.txt") {
          const hasInvalidTransferPath =
            txtContent.includes("/travel-guide/#uber-map-booking") ||
            txtContent.includes("/itineraries/#uber-map-booking");
          assert(
            !hasInvalidTransferPath,
            "dist/llms-full.txt contains zero /travel-guide/#uber-map-booking or /itineraries/#uber-map-booking dead transfer links"
          );
        }
      } else {
        assert(false, `dist/${txtFile} exists`);
      }
    }
  }

  // -------------------------------------------------------------
  // Summary & Exit
  // -------------------------------------------------------------
  console.log("\n================================================================");
  console.log(`TOTAL CHECKS: ${totalChecks} | PASSED: ${passedChecks} | FAILED: ${failedChecks}`);
  console.log("================================================================");

  if (failedChecks > 0) {
    console.error(`\n[VERIFICATION FAILED] ${failedChecks} check(s) did not meet requirements.`);
    process.exit(1);
  } else {
    console.log("\n[ALL CHECKS PASSED] Point-to-point transfer booking engine migration 100% verified!");
    process.exit(0);
  }
}

runVerification();
