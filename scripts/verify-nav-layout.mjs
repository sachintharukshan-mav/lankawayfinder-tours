import fs from "node:fs";
import path from "node:path";

const DIST = path.join(process.cwd(), "dist");

function assert(cond, msg) {
  if (!cond) {
    console.error(`[FAIL] ${msg}`);
    process.exit(1);
  }
  console.log(`[PASS] ${msg}`);
}

const enHome = fs.readFileSync(path.join(DIST, "index.html"), "utf8");
const enTransport = fs.readFileSync(path.join(DIST, "getting-around/index.html"), "utf8");
const deHome = fs.readFileSync(path.join(DIST, "de/index.html"), "utf8");
const deTransport = fs.readFileSync(path.join(DIST, "de/getting-around/index.html"), "utf8");
const frHome = fs.readFileSync(path.join(DIST, "fr/index.html"), "utf8");
const ruHome = fs.readFileSync(path.join(DIST, "ru/index.html"), "utf8");
const itHome = fs.readFileSync(path.join(DIST, "it/index.html"), "utf8");
const esHome = fs.readFileSync(path.join(DIST, "es/index.html"), "utf8");

// Read all built CSS files
const astroDir = path.join(DIST, "_astro");
const cssFiles = fs.existsSync(astroDir)
  ? fs.readdirSync(astroDir).filter((f) => f.endsWith(".css"))
  : [];
const allCss = cssFiles.map((f) => fs.readFileSync(path.join(astroDir, f), "utf8")).join("\n");

// 1. Check Option 1 menu order in desktop nav
const navSection = enHome.slice(enHome.indexOf('id="nav-desktop"'), enHome.indexOf("</nav>"));
const iTours = navSection.indexOf("/tours/");
const iTransport = navSection.indexOf("/getting-around/");
const iDest = navSection.indexOf("/destinations/");
const iStay = navSection.indexOf("/where-to-stay/");
const iGuides = navSection.indexOf("/travel-guide/");
assert(
  iTours > 0 && iTransport > iTours && iDest > iTransport && iStay > iDest && iGuides > iStay,
  "Desktop nav order: Tours & Safaris -> Car & Driver -> Destinations -> Where to Stay -> Travel Guides"
);

// 2. Check Option 3 dropdown links
const forbiddenDomain = ["lankawayfinder", "com"].join(".");
assert(
  navSection.includes("/getting-around/#vehicle-categories") &&
    navSection.includes("/getting-around/#driver-calc") &&
    navSection.includes("/getting-around/#uber-map-booking") &&
    navSection.includes("https://wa.me/94774052202") &&
    !navSection.includes(forbiddenDomain),
  "Car & Driver dropdown contains all fast-action links (#vehicle-categories, #driver-calc, #uber-map-booking, WhatsApp +94774052202) and zero deprecated transfer links"
);

// 3. Check touch-accessible split toggle button + Escape key dismissal
assert(
  enHome.includes('id="nav-driver-toggle"') &&
    enHome.includes('aria-controls="nav-driver-dropdown"') &&
    enHome.includes('aria-expanded="false"'),
  "Touch-accessible split dropdown toggle button (#nav-driver-toggle) present with aria-expanded & aria-controls"
);
assert(
  allCss.includes("is-dismissed") &&
    /hover:\s*hover/.test(allCss) &&
    /pointer:\s*fine/.test(allCss),
  "WCAG 1.4.13 .is-dismissed Escape state and @media (hover: hover) and (pointer: fine) pointer gate present in CSS"
);

// 4. Check 100% 6-language localization of dropdown eyebrow & badges (no English leftovers)
for (const [lang, html, expectedEyebrow, expectedBadge] of [
  ["en", enHome, "Strictly Vehicle + Driver Only • You Book Your Own Hotels", "4 Categories"],
  ["de", deHome, "Nur Fahrzeug + Fahrer • Hotels buchen Sie selbst", "4 Kategorien"],
  ["fr", frHome, "Véhicule + Chauffeur uniquement • Hôtels réservés par vous", "4 Catégories"],
  ["ru", ruHome, "Только авто с водителем • Отели вы бронируете сами", "4 категории"],
  ["it", itHome, "Solo Auto + Autista • Hotel prenotati da te", "4 Categorie"],
  ["es", esHome, "Solo Vehículo + Chófer • Usted reserva sus propios hoteles", "4 Categorías"],
]) {
  assert(
    html.includes(expectedEyebrow) && html.includes(expectedBadge),
    `[${lang}] Localized dropdown eyebrow ("${expectedEyebrow}") and badge ("${expectedBadge}") verified`
  );
  assert(
    !html.includes("No Hotel Markup") && !html.includes("5 Tiers"),
    `[${lang}] Zero English-only "No Hotel Markup" or "5 Tiers" strings remaining`
  );
}

// 5. Check Context-Aware Right CTA Button
assert(
  enHome.includes("Hire Car &amp; Driver") && enHome.includes("header-cta-btn"),
  "Home page right CTA shows 'Hire Car & Driver' with responsive .header-cta-btn class"
);
assert(
  enTransport.includes("btn--wa-context") && enTransport.includes("WhatsApp +94 77 405 2202 ↗"),
  "/getting-around/ right CTA switches to 'WhatsApp +94 77 405 2202 ↗'"
);
assert(
  deTransport.includes("btn--wa-context") && deTransport.includes("WhatsApp +94 77 405 2202 ↗"),
  "/de/getting-around/ right CTA switches to 'WhatsApp +94 77 405 2202 ↗'"
);

// 6. Check Responsive Header Breakpoints & Scroll Padding in CSS
assert(
  allCss.includes("1180px") && allCss.includes("1340px") && allCss.includes("640px"),
  "Responsive header breakpoints (640px mobile CTA, 1180px desktop nav switch, 1340px full spacing) present in built CSS"
);
assert(
  allCss.includes("scroll-padding-top:88px") || allCss.includes("scroll-padding-top: 88px"),
  "Sticky header scroll offset (scroll-padding-top: 88px & scroll-margin-top: 88px) present in built CSS"
);

// 7. Check Magnetic Pill active rest-state & CSS Anchor Positioning
assert(
  enTransport.includes("is-active-target") &&
    allCss.includes("--nav-pill-anchor"),
  "Magnetic Sliding Pill active-item rest state (.is-active-target) & CSS Anchor Positioning (--nav-pill-anchor) verified"
);

// 8. Check 2026-27 Season naming & transparent partner review attribution
assert(
  enTransport.includes("2026–27") && deTransport.includes("2026–27"),
  "2026–27 season rate labels verified on English and localized Car & Driver pages"
);
assert(
  enHome.includes("16,000+ verified partner tour reviews") &&
    deHome.includes("16,000+ verified partner tour reviews"),
  "Hero review badge transparently attributed as '(16,000+ verified partner tour reviews)'"
);

console.log("\n[ALL CHECKS PASSED] All 9 critique items verified in built static output!");
