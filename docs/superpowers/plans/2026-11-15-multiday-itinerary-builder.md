# Multi-Day Private Chauffeur (3–14 Days) Itinerary & Route Sync Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans (or the approved `/swarm` multi-agent team) to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Upgrade the **Multi-Day Private Chauffeur (`Island-Wide (3–14 Days)`)** booking engine inside `UberMapBookingEngine` so users enter a **Start Date** and **Tour End Date** (3–14 days inclusive), set a **location for each Day (`Day 1..Day N`)** backed by the existing **Google Places & Routes proxies**, keep every Day row **bidirectionally synced** with numbered pins and routed highway polylines on the Leaflet map, and **minimize Google Maps Platform API calls** to stay well inside the monthly free tier — while leaving **Point-to-Point Transfer** (`data-mode="transfer"`) 100% untouched.

**Architecture:** Extract all Multi-Day state management, date clamping (`Start Date` ↔ `Tour End Date`), Day-by-Day Google Places autocomplete + session caching, curated zero-API hubs/presets, and Leaflet multi-stop layer sync into a standalone bundled module (`src/scripts/multiday-itinerary.ts`). Wire it into `#uber-multiday-banner`, `updateBookingState`, `initInteractiveSriLankaMap`, and checkout submission in `src/components/UberMapBookingEngine.astro` strictly inside `tripMode === "multiday"` branches. On the backend, extend `POST /api/route-directions` to compute multi-stop routes while guaranteeing `<= 10` `intermediates` per upstream Google `computeRoutes` request (never triggering the higher-cost Routes Pro SKU), share a 7-day edge cache key (`routes:v2:...`) with `POST /api/create-payment`, and store the `End Date` and Day-by-Day schedule in existing `bookings` D1 columns (`return_date`, `waypoint_label`, `special_notes`) with zero schema migrations.

**Tech Stack:** Astro 5 (`UberMapBookingEngine.astro`, `booking-confirmation.astro`), TypeScript (`src/scripts/multiday-itinerary.ts`), Leaflet `1.9.4`, Cloudflare Pages Functions + Cache API (`functions/api/route-directions.js`, `functions/api/_lib/google-maps.js`, `functions/api/create-payment.js`, `functions/api/_lib/dispatch.js`), Node `node:sqlite` + local Pages middleware (`scripts/local-pages-api-middleware.mjs`).

**Spec & Scope Boundaries (Derived from User Requests #9 & #10):**
1. **Strict Non-Regression Boundary:** Do **NOT** modify `data-mode="transfer"` UI, 25 km CMB Airport geoblock (`isRouteAirportConnected` / `isCmbAirportTerminalPlace`), transfer pricing, single-leg `GET /api/route-directions`, or transfer booking confirmation/email formatting.
2. **Start Date & Tour End Date (3–14 Days Inclusive):** Users select Start Date (`>= today` in `Asia/Colombo`) and Tour End Date (`Start + 2 days` to `Start + 13 days`, giving `3..14` inclusive days). Changing dates preserves already-entered Day `1..K` stops when expanding/trimming days.
3. **Day-by-Day Location Inputs via Google Maps API:** Each Day (`Day 1 .. Day N`) shows its calendar date and location selector powered by `/api/places-autocomplete` + `/api/places-details`, a zero-API local Sri Lanka hub shortlist, a `"Same stay as Day N-1"` shortcut, and `"Pin on map"`.
4. **Bidirectional Day ↔ Map Sync:** Adding, editing, reordering/reusing, dragging, or clicking pins on the Leaflet map updates the corresponding Day row and debounced multi-stop highway route immediately; clicking a Day pin on the map highlights and scrolls to that Day's row.
5. **Google Maps Free Tier Conservation:**
   - **Routes Essentials (`10,000` free calls/month):** `routingPreference: "TRAFFIC_UNAWARE"`, `intermediates.length <= 10` (max 12 stops per upstream call; auto-chunk only when unique collapsed stops exceed 12), minimal FieldMask (`routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline,routes.legs.distanceMeters,routes.legs.duration`), consecutive identical stays collapsed before routing, 450 ms client debounce + in-memory cache + 7-day Cloudflare edge cache (`<= 30` days per ToS).
   - **Places API (New) + Essentials Details:** `>= 3` char threshold, `420 ms` debounce + `AbortController`, in-session LRU `Map` caches (no persistent `localStorage` of raw predictions per ToS), UUID `sessionToken` closed by `/api/places-details` (`id,formattedAddress,location`), and `0` API calls for curated hubs, 1-click preset circuits, `"Same stay as Day N-1"`, and map click/drag pinning.
6. **Approved Business & UX Decisions (Confirmed by User):**
   - **Updated Daily Rates (`$60 / $80 / $115 / $130`):** Multi-Day rates set to `compact: $60/day`, `sedan: $80/day`, `minivan: $115/day`, `hiace: $130/day` online AND synchronized across `/getting-around/`, vehicle cards, fare calculator, nav copy, guides, and itineraries (Point-to-Point Transfer pricing remains untouched). Show live Google-routed `km` beside `tourDays * 150 km` included allowance with clean informational guidance if a planned circuit exceeds included km (no online surcharge).
   - **Zero-API Shortcuts:** Include `"Same stay as Day N-1"` row button + 3 optional 1-click starter circuits (`5-Day`, `7-Day`, `10-Day`) prefilled locally with `0` API calls.
   - **`#vehicle-categories` Funnel Alignment:** Connect Cards 1–4 (`compact`, `sedan`, `minivan`, `hiace`) in `ChauffeurBookingGrid.astro` directly into `#uber-map-booking` with `Multi-Day` mode and the chosen tier pre-selected (keeping WhatsApp in `DriverFareCalculator.astro` + checkout fallback, and leaving Card 5 Point-to-Point Transfer untouched).

**Global Constraints:**
- Never persist raw Google Places Autocomplete predictions across browser sessions (`localStorage`); use in-memory `Map` + existing worker edge cache (`<= 7` days for geocoded coords/routes).
- Never exceed `10` `intermediates` per upstream `https://routes.googleapis.com/directions/v2:computeRoutes` request so billing stays strictly on **Routes: Compute Routes Essentials**.
- Preserve all existing D1 `bookings` schema columns (`schema.sql`); do not introduce `ALTER TABLE` or breaking payload changes.
- Verify no forbidden legacy domain (`lankawayfinder.com`) references are introduced (`scripts/verify-transfers.mjs`).

**Review Focus:**
- **Transfer Regression Isolation:** Switching `transfer` -> `multiday` -> `transfer` must cleanly hide multi-day map layers, restore the 25 km CMB circle + green/red transfer markers + transfer polyline, and leave CMB pickup/dropoff state uncorrupted.
- **API Call Budget Leaks:** Typing fast across multiple days, selecting a curated hub, clicking `"Same stay as previous day"`, dragging a map pin, or switching tabs back and forth without changing stops must fire **zero** redundant Places/Details/Routes requests.
- **Routes Essentials Pro-SKU Boundary:** A 14-day itinerary with `<= 12` distinct collapsed stops must trigger **at most 1** upstream `computeRoutes` call; `13–14` distinct stops must chunk into **at most 2** `<= 12`-stop calls (`<= 10` intermediates each) and stitch `distanceKm`, `durationMins`, `legs[]`, and decoded `coordinates[]` smoothly.
- **Date Range & Clock Edge Cases:** Start Date in Sri Lanka timezone (`Asia/Colombo`), leap-year/month rollovers (`addDays`), clamping `Tour End Date` to `3..14` inclusive days without losing filled stops on Days `1..K`, and server-side validation rejecting `< 3` or `> 14` day payloads on `POST /api/create-payment`.
- **Unfilled Day Guard & Checkout Persistence:** Clicking checkout when an intermediate Day row has no resolved coordinates scrolls/focuses that Day row cleanly rather than submitting missing coordinates; valid submissions persist `endDate` (`return_date`) and every Day's stop cleanly on both D1, customer/admin emails, and `booking-confirmation.astro`.

---

## File Structure & Disjoint Swarm Ownership Map

To enable conflict-free parallel execution under `/swarm` (3 parallel authors using `workspace: "share"` + `verifier` & `monitor` using `workspace: "inherit"`):

- **Worker 1 (`backend-api`, `workspace: "share"`):**
  - Modify `functions/api/_lib/google-maps.js` (shared stop normalization & `routes:v2:<hash>` cache key helper)
  - Modify `functions/api/route-directions.js` (multi-stop `stops[]` handler with `<= 12`-stop Essentials batching, consecutive collapse, 7d edge cache, OSRM multi-waypoint fallback; `GET ?originLat...` path unchanged)
  - Modify `functions/api/create-payment.js` (`VEHICLE_RATES` multi-day daily rates updated to `60 / 80 / 115 / 130`, server validation for `multiday` `endDate`, `tourDays` `3..14`, `multidayStops[]`, shared `routes:v2` cache read, structured `waypointLabel` / `specialNotes` persistence)
  - Modify `functions/api/_lib/dispatch.js` (render `Tour End Date` & structured Day-by-Day itinerary cleanly in email HTML/JSON for `tripMode === "multiday"` only)
  - Create `scripts/verify-multiday-api.mjs` (unit + Miniflare/middleware contract tests for collapsing, `<= 10` intermediate chunking, `3..14` day validation, `$60/$80/$115/$130` totals, `transfer` non-regression)
- **Worker 2 (`frontend-engine`, `workspace: "share"`):**
  - Create `src/scripts/multiday-itinerary.ts` (isolated Multi-Day state controller, Colombo date math, 25 Sri Lanka curated hubs & optional presets, Places session+cache autocomplete helper, Day row DOM builder, Leaflet `L.layerGroup` Day `D1..Dn` marker + drag/click pin sync)
  - Modify `src/components/UberMapBookingEngine.astro` (`VEHICLE_TIERS` multi-day rates updated to `60 / 80 / 115 / 130`, expand `#uber-multiday-banner`, mount Day-by-Day builder & date pickers inside `multiday` UI, handle `lwf:open-multiday-tier` event, integrate `multiday-itinerary.ts` hooks into `modeBtns`, `updateBookingState`, `initInteractiveSriLankaMap`, `submitPayBtn`, and scoped CSS — zero changes to `transfer` behavior)
  - Modify `src/pages/booking-confirmation.astro` (display `Tour End Date` in `#inv-return-row` when `tripMode === "multiday" && returnDate`, and preserve line breaks in `#inv-notes-text` for Day 1..N itineraries)
- **Worker 3 (`rate-sync-funnel`, `workspace: "share"`):**
  - Sync displayed Multi-Day daily rates & estimates to **`$60 / $80 / $115 / $130`** (`$60–$130/day`) across `src/components/ChauffeurBookingGrid.astro` (plus wire Cards 1–4 `#vehicle-categories` CTA via `#uber-map-booking` + `lwf:open-multiday-tier` event while leaving Card 5 Transfer intact), `src/components/DriverFareCalculator.astro`, `src/components/RedditDriverAeoSection.astro`, `src/pages/getting-around.astro`, `src/pages/[lang]/getting-around.astro`, `src/pages/[slug].astro`, `src/pages/[lang]/[slug].astro`, `src/data/itinerariesData.ts`, `src/data/guidesData.ts`, and `src/i18n/ui.ts`.
- **Verify Only (Do Not Modify):** `functions/api/places-autocomplete.js`, `functions/api/places-details.js`, `schema.sql`, `scripts/verify-transfers.mjs`

---

### Task 1: Backend Multi-Stop Routes Conservation, Checkout Validation & Dispatch Formatting

**Files:**
- Modify: `functions/api/_lib/google-maps.js` (`L350-450` approx. — inspect exact tail before editing)
- Modify: `functions/api/route-directions.js` (`L1-180`)
- Modify: `functions/api/create-payment.js` (`L257-330`, `L545-625`, `L700-740`)
- Modify: `functions/api/_lib/dispatch.js` (`L432-475`, `L636-645`)
- Create: `scripts/verify-multiday-api.mjs`

**Interfaces & Contracts:**
```js
// functions/api/_lib/google-maps.js (new shared helpers)
export function collapseConsecutiveStops(stops, precision = 4);
// returns Array<{ lat: number, lng: number }> dropping consecutive points with equal lat/lng at `precision` decimals
export async function buildMultiStopRouteCacheKey(stops);
// returns "routes:v2:<32-char sha256 hex of 'lat,lng|lat,lng|...'>"
```

```jsonc
// POST /api/route-directions request (new multi-stop branch; existing GET/POST origin/dest unchanged)
{
  "stops": [
    { "lat": 7.1808, "lng": 79.8841 },
    { "lat": 7.9570, "lng": 80.7603 }
  ]
}
// Response 200 OK
{
  "ok": true,
  "provider": "google-routes-v2", // or "osrm-fallback"
  "cacheStatus": "HIT" | "MISS",
  "batches": 1,
  "collapsedStopCount": 2,
  "distanceKm": 148,
  "durationMins": 195,
  "coordinates": [[7.1808, 79.8841], ...],
  "legs": [{ "distanceKm": 148, "durationMins": 195 }]
}
```

```jsonc
// POST /api/create-payment additions when tripMode === "multiday"
{
  "tripMode": "multiday",
  "pickupDate": "2026-12-01",
  "endDate": "2026-12-05",      // validated inclusive -> tourDays = 5 (must be 3..14)
  "tourDays": 5,
  "multidayStops": [
    { "day": 1, "date": "2026-12-01", "name": "Bandaranaike Int'l Airport (CMB)", "lat": 7.1808, "lng": 79.8841 },
    // ... exactly tourDays items, all lat/lng within SRI_LANKA_BOUNDS
  ]
}
```

**Steps:**
- [ ] **Step 1: Read tail of `functions/api/_lib/google-maps.js` and route call helper in `functions/api/create-payment.js` (`L275-350`)**
  Inspect exact cache helpers and string sanitization utilities (`cleanText` / length caps) before writing edits so no logic is duplicated.

- [ ] **Step 2: Write failing API contract test script `scripts/verify-multiday-api.mjs` first (TDD)**
  Cover:
  1. `collapseConsecutiveStops` deduplicates consecutive same-hotel/same-city coordinates (`7.95701` & `7.95702` -> 1 stop), preserves non-adjacent returns (Day 1 CMB -> Day 2 Sigiriya -> Day 5 CMB -> 3 stops).
  2. Multi-stop chunker splits 14 distinct points (`0..13`) into `batch 1 = [0..11]` (`10` intermediates) and `batch 2 = [11..13]` (`1` intermediate), never exceeding `10` intermediates, and preserves continuous coordinates without duplicate seam vertex.
  3. `POST /api/route-directions` returns 400 on out-of-bounds coordinates or `< 2` / `> 14` stops, and still serves existing `GET /api/route-directions?originLat=7.1808&originLng=79.8841&destLat=7.9570&destLng=80.7603` identically.
  4. `POST /api/create-payment` (via `onRequestPost` handler against in-memory D1 mock) rejects `tripMode: "multiday"` when `tourDays < 3` or `tourDays > 14`, `endDate < startDate`, mismatched `endDate` vs `tourDays`, or missing coordinates; accepts valid 5-day itinerary and writes `return_date = endDate`, `tour_days = 5`, structured Day 1..5 stops in `special_notes`, and preserves `transfer` 25 km CMB validation unchanged.
  Run `node scripts/verify-multiday-api.mjs` -> expect FAIL (helpers and multi-stop handlers not implemented yet).

- [ ] **Step 3: Add `collapseConsecutiveStops` & `buildMultiStopRouteCacheKey` to `functions/api/_lib/google-maps.js`**
  Export both helpers using `SRI_LANKA_BOUNDS`, `normalizeCoord(v, 4)`, and Web Crypto `crypto.subtle.digest("SHA-256", ...)` (Cloudflare Workers compatible).

- [ ] **Step 4: Implement multi-stop Essentials batching in `functions/api/route-directions.js`**
  Keep existing `GET`/single-pair `(originLat, originLng, destLat, destLng)` branch verbatim.
  When `params.get("stops")` is an array (`2..14` items):
  1. Validate every `{ lat, lng }` inside `SRI_LANKA_BOUNDS`.
  2. Collapse consecutive duplicates with `collapseConsecutiveStops(stops, 4)`. If `< 2` collapsed stops remain (all days at same place), return instant `distanceKm: 0`, `durationMins: 0`, `coordinates: [stops[0], stops[0]]`, `legs: []`, `provider: "same-base-local"` with **`0` Google API calls**.
  3. Wrap upstream fetch inside `withGoogleMapsCache(await buildMultiStopRouteCacheKey(collapsed), 604800, ...)`:
     - Partition `collapsed` into overlapping segments of max `12` points (`slice(0, 12)`, `slice(11, 23)`, etc. -> `intermediates.length <= 10` strictly).
     - Call `https://routes.googleapis.com/directions/v2:computeRoutes` per batch with `travelMode: "DRIVE"`, `routingPreference: "TRAFFIC_UNAWARE"`, and `X-Goog-FieldMask: routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline,routes.legs.distanceMeters,routes.legs.duration`.
     - Fallback to public OSRM `route/v1/driving/<lon,lat;...>?overview=full&geometries=polyline` if Google key missing or upstream non-200.

- [ ] **Step 5: Extend `POST /api/create-payment` and `functions/api/_lib/dispatch.js` for Multi-Day end dates & daily stops**
  - In `create-payment.js`:
    - When `tripMode === "multiday"`:
      - Validate `endDate` (`isValidIsoDate(endDate)` and `endDate >= pickupDate`) if provided, computing inclusive days `((Date.parse(endDate) - Date.parse(pickupDate)) / 86400000) + 1`, enforcing `3 <= tourDays <= 14`.
      - Validate optional/expected `multidayStops[]` (all valid Sri Lanka coords) -> set `originName = stops[0].name`, `destName = stops[stops.length - 1].name`, check cached `routes:v2:<hash>` via `readGoogleMapsCache` to record accurate circuit driving `distanceKm` / `durationText` when cached (never blocking checkout if uncached; pricing stays flat `tourDays * vSpec.dailyMultiDayUsd`).
      - Format concise `waypointLabel` (`"5-Day Circuit: CMB Airport -> Sigiriya -> Kandy -> Ella -> Galle"` capped `<= 220` chars) and structured `specialNotes` (`"[Multi-Day Itinerary: 2026-12-01 to 2026-12-05 (5 Days)]\nDay 1 (2026-12-01): ...\n..."` + user notes, capped cleanly `<= 2000` chars). Store `endDate` into `return_date` (`is_round_trip = 0`).
  - In `functions/api/_lib/dispatch.js`:
    - Check `b.tripMode === "multiday" && b.returnDate` -> show row label **`Tour End Date:`** (keeping `b.isRoundTrip && b.returnDate` as **`Return Pickup:`**), and show **`Tour Circuit:`** instead of `Stopover / Addon:` when `b.tripMode === "multiday"`. Add `white-space:pre-line` on `Special Instructions` cell so Day 1..N breaks read clearly.

- [ ] **Step 6: Verify Task 1 contract suite passes**
  Run `node scripts/verify-multiday-api.mjs` -> expect **100% PASS** (`0` failures), including explicit assertions checking `transfer` mode remains untouched.

---

### Task 2: Isolated Multi-Day State, Date Clamping, Day-by-Day Google Places Caching & Minimal-Call Strategy

**Files:**
- Create: `src/scripts/multiday-itinerary.ts`
- Test: add frontend unit assertions or import pure helpers in `scripts/verify-multiday-api.mjs` (Node ESM compatible pure functions exported separately or bundled cleanly without browser-only globals crashing Node tests)

**Interfaces & Contracts:**
```ts
// src/scripts/multiday-itinerary.ts
export interface SriLankaHub {
  key: string;
  label: string;
  shortLabel: string;
  region: string;
  lat: number;
  lng: number;
}

export interface MultidayDayStop {
  day: number;           // 1..14
  date: string;          // YYYY-MM-DD (derived sequentially from startDate)
  name: string;          // Display name in Day input & map tooltip
  shortLabel: string;    // Compact pill badge label (<= 22 chars)
  placeId?: string;
  lat: number | null;
  lng: number | null;
  source: "empty" | "hub" | "places" | "map-pin" | "same-as-prev";
}

export interface MultidayRouteTelemetry {
  routeKey: string;
  distanceKm: number;
  durationMins: number;
  provider: string;
  coordinates: [number, number][];
  legs: Array<{ distanceKm: number; durationMins: number }>;
  apiCallsMade: number; // telemetry counter for test & UI verification
}

export interface MultidayControllerOptions {
  minDays?: number; // default 3
  maxDays?: number; // default 14
  todayColombo: string;
  onStateChange: (snapshot: {
    startDate: string;
    endDate: string;
    tourDays: number;
    days: MultidayDayStop[];
    activeDayIndex: number;
    route: MultidayRouteTelemetry | null;
    isComplete: boolean;
    incompleteDayNumber: number | null;
  }) => void;
  onRequestMapPickDay: (dayIndex: number) => void;
}
```

**Steps:**
- [ ] **Step 1: Define Sri Lanka date arithmetic, range clamping (`3..14` days), and curated Sri Lanka hub/preset catalog in `src/scripts/multiday-itinerary.ts`**
  - Implement UTC-safe ISO date helpers (`addIsoDays`, `diffIsoDaysInclusive`, `formatShortDayDate`) so Colombo dates never shift across local browser DST/timezones.
  - Export `SRI_LANKA_MULTIDAY_HUBS` (~25 tourist bases: CMB Airport, Negombo, Colombo, Sigiriya, Dambulla, Habarana, Polonnaruwa, Anuradhapura, Kandy, Peradeniya, Nuwara Eliya, Nanu Oya, Hatton, Ella, Haputale, Udawalawe, Yala / Tissamaharama, Tangalle, Hiriketiya, Mirissa, Weligama, Unawatuna, Galle Fort, Bentota, Trincomalee).
  - Export 3 zero-API optional starter circuits (`"5-Day Cultural & Hills"`, `"7-Day Classic Island Loop"`, `"10-Day Wildlife & South Coast"`) that auto-set `tourDays` + `endDate` and fill every Day cleanly with **`0` Google Maps API calls**.

- [ ] **Step 2: Build minimal-call Google Places Autocomplete + Details client cache inside `MultidayItineraryController`**
  - Enforce:
    - Always rank matching local `SRI_LANKA_MULTIDAY_HUBS` first (showing up to 5 local instant suggestions even at `0–2` typed chars -> `0` API calls).
    - Trigger `GET /api/places-autocomplete` ONLY if `query.trim().length >= 3`, no exact high-confidence local hub match satisfies an explicit `"Search Google Maps for exact hotel/address..."` OR generic hotel query, AND after a **`420 ms` debounce**.
    - Abort stale autocomplete requests with `AbortController`.
    - Cache Autocomplete predictions per trimmed lowercase query inside an in-memory `Map<string, Prediction[]>` (capped at 60 entries, session-scoped only).
    - Reuse a single per-row editing UUID `sessionToken` (`crypto.randomUUID()`), passed to `places-autocomplete` and closed once on selection via `GET /api/places-details?placeId=...&sessionToken=...`.
    - Cache resolved coordinates in an in-memory `Map<string, { label, lat, lng }>` (`placeDetailsCache`) so reusing or switching back to any picked `placeId` triggers **`0` extra Place Details calls**.

- [ ] **Step 3: Build collapsed multi-stop route fetcher (`450 ms` debounce + client `routeCache` Map)**
  - Collect resolved coordinates `[lat, lng]` across filled Days `1..N`.
  - If `< 2` distinct collapsed stops exist (`collapseClientStops`), synthesize immediate local telemetry (`distanceKm: 0` if all days in same town, no fetch).
  - Compute normalized signature (`coords.map(c => `${c.lat.toFixed(4)},${c.lng.toFixed(4)}`).join("|")`):
    - If `routeCache.has(signature)` -> apply synchronously (`0` API calls!).
    - Else debounce `450 ms`, cancel prior `AbortController`, `POST /api/route-directions` with `{ stops }`, save response into `routeCache` (`max 40` entries), and increment session telemetry counter (`apiCallStats.routesCalls`).
    - Provide crisp client fallback metrics (chained leg Haversine `km`) immediately while route loads, then swap smoothly on response without flashing/re-fetching if signature didn't change.

- [ ] **Step 4: Expose bidirectional helper methods on `MultidayItineraryController`**
  - `setDates({ startDate?, endDate? })`: clamps `startDate >= todayColombo`, clamps `endDate` to `[addDays(startDate, 2), addDays(startDate, 13)]`, preserves `days[0..k]` when length changes, updates each Day's `date` string cleanly.
  - `setDayFromSameAsPrevious(dayIndex)`: copies Day `dayIndex - 1` (`source: "same-as-prev"`, `0` API calls).
  - `setDayFromMapCoords(dayIndex, lat, lng)`: clamps coords to `SRI_LANKA_BOUNDS`; snaps to nearest `SRI_LANKA_MULTIDAY_HUBS` if within `2.0 km` (e.g. `"Near Sigiriya Rock"` or hub name) else `"Map Pin (lat, lng)"`; updates input value cleanly with **`0` Geocoding API calls** and schedules debounced route sync.
  - `focusDay(dayIndex)`: updates `activeDayIndex` cleanly for UI + map pin emphasis.

- [ ] **Step 5: Unit-test pure controller/date/cache logic**
  Verify date rollover, `3..14` clamping, hub matching, consecutive collapse, and `apiCallStats` stay `0` for presets/same-day copies and `1` for batched route sync.

---

### Task 3: UI Integration in `UberMapBookingEngine.astro` & Bidirectional Day ↔ Map Pin Sync

**Files:**
- Modify: `src/components/UberMapBookingEngine.astro` (`L299-325` banner HTML, `L1125-1205` refs, `L2437-2505` mode switchers, `L2550-2645` pricing/telemetry, `L2897-2930` checkout open guard, `L3945-3985` submit payload, `L4160-4550` Leaflet map layer sync, and scoped `<style>` additions)

**Interfaces & Contracts:**
- Keep **Point-to-Point (`data-mode="transfer"`)** top search bar (`#bar-seg-from`, `#bar-seg-to`, `#bar-seg-return`, `#bar-geoblock-alert`) and Leaflet transfer markers (`pickupMarker`, `dropoffMarker`, `airportZoneCircle`) untouched when `currentTripMode === "transfer"`.
- In `#uber-multiday-banner` (visible ONLY when `currentTripMode === "multiday"`):
  - **Tour Dates Bar:** `#uber-multiday-start-date` (`type="date"`), `#uber-multiday-end-date` (`type="date"`), derived badge **`#uber-multiday-days-badge`** (e.g. `"5 Days / 4 Nights"`), and fallback/synced hidden `<select id="uber-tour-days">` so any existing reference stays safe.
  - **Quick Starter Presets Row:** 3–4 optional pills (`Custom Blank`, `5-Day Hills & Heritage`, `7-Day Classic Loop`, `10-Day Island Explorer`) — strictly **0 API calls**.
  - **Day-by-Day Itinerary List (`#uber-multiday-days-list`):** Compact scrollable/expandable list of `Day 1 .. Day N` rows:
    - Day badge (`Day 1 • Dec 01`) + clickable focus selector
    - Autocomplete location text input (`aria-label="Day 1 location"`, autocomplete dropdown powered by `MultidayItineraryController`)
    - Per-day quick action buttons: **`Same as Day N-1`** (days `>= 2`), **`📍 Map`** (`onRequestMapPickDay(dayIndex)` -> enters one-click map pin mode!), **`✕` clear**
    - Inline subtle leg hint (`↗ 148 km · ~3h 15m from Day 1`) shown cleanly when computed.
  - **Free-Tier Budget / Status Indicator:** Subtle status pill inside map footer/panel (e.g. `"Synced via Google Routes • Multi-day stops collapsed for minimal API calls"`).

**Steps:**
- [ ] **Step 1: Expand `#uber-multiday-banner` markup inside `src/components/UberMapBookingEngine.astro` (`L299-321`)**
  Replace the static `<select id="uber-tour-days">` block with the compact Start Date / Tour End Date controls, derived days pill, starter circuit chips, and `#uber-multiday-days-list` mount container inside `#uber-multiday-banner` (`hidden` by default when `transfer` is active). Keep accessibility labels, contrast, and responsive stacking on mobile (`<= 768px`).

- [ ] **Step 2: Synchronize mode switching (`transfer` ↔ `multiday`) cleanly**
  In `modeBtns` handler (`L2437-2475`):
  - When switching to `multiday`:
    - Hide transfer-only geoblock (`geoblockAlert.hidden = true`) and transfer return toggle cleanly (do **not** overwrite saved transfer `originCoords`/`destCoords` or `isRoundTripActive`!).
    - Sync top search bar visual summary (`fromInput` / `toInput` show Day 1 base -> Day N base or circuit summary, or collapse/dim cleanly when `#uber-multiday-banner` owns the Multi-Day planner) and trigger `multidayController.activate()`.
  - When switching back to `transfer`:
    - Restore `fromInput`, `toInput`, `isOriginSelected`, `isDestSelected`, transfer dates, `geoblockAlert`, and call `updateBookingState(true)` so Point-to-Point resumes from its exact previous state with zero lost selections and zero extra API calls.

- [ ] **Step 3: Implement dedicated Leaflet `multidayLayerGroup` bidirectional sync inside `initInteractiveSriLankaMap()`**
  - Create `const multidayLayerGroup = L.layerGroup()` inside `initInteractiveSriLankaMap()`.
  - When `currentTripMode === "multiday"`:
    - Remove `airportZoneCircle`, `pickupMarker`, `dropoffMarker` from map (without destroying their state), add `multidayLayerGroup` to map.
    - Render numbered draggable Leaflet `L.marker` badges (`D1`, `D2`, ... `Dn` or grouped `"D2–D3"` pill if adjacent stops share identical coords, preventing unreadable pin stacking!).
    - Clicking a pin selects/focuses that Day row (`document.querySelector('[data-multiday-row="' + idx + '"]')?.scrollIntoView(...)` + focuses input).
    - Dragging a pin calls `multidayController.setDayFromMapCoords(idx, lat, lng)` -> updates the Day input + triggers debounced route redraw.
    - Clicking `"📍 Map"` on a Day row sets `activeMapPickDayIndex = idx`, updates `#map-pick-hint` (`"Click Sri Lanka map to place Day 3 stop (Esc cancels)"`), and clicking map places that Day's pin directly with `0` Geocoding API calls.
    - Draw multi-stop polyline on existing `routeCasing` + `routeLine` (`route.coordinates`) and `map.fitBounds(..., { padding: [46, 46], maxZoom: 10 })` cleanly ONLY when stops change (skip redundant re-zoom if user just clicked to focus a row).
    - Update `#map-badge-origin` (`"Day 1: <Day1 short>"`) and `#map-badge-dest` (`"Day N: <DayN short> • X stops"`).
  - When `currentTripMode === "transfer"`:
    - Remove `multidayLayerGroup`, restore `airportZoneCircle`, `pickupMarker`, `dropoffMarker`, and run normal transfer `updateMapRoute()` untouched.

- [ ] **Step 4: Wire Multi-Day Telemetry, Pricing & Checkout Validation (`updateBookingState`, `openCheckoutBtn`, `submitPayBtn`)**
  - In `updateBookingState`: when `tripMode === "multiday"`, use `tourDays` from `multidayController`, keep `totalUsd = Math.round(spec.dailyMultiDayUsd * tourDays)`, display **`<actualRoutedKm> km planned • <tourDays * 150> km included`** in `#uber-out-distance` (and `#uber-out-corridor`), and update `#modal-recap-title` / `#modal-recap-meta` cleanly (`"5-Day Private Chauffeur: Dec 1 – Dec 5 • 4 stops • 512 km planned"`).
  - In `openCheckoutBtn` click handler (`L2898`): if `currentTripMode === "multiday"` and any Day row (`1..tourDays`) lacks resolved coordinates, focus + scroll to that Day row and display an inline prompt (`"Please select or pin a Sri Lanka location for Day X before checkout"`) instead of opening checkout with incomplete stops.
  - In `paymentForm` submit handler (`L3945`): populate `pickupDate: startDate`, `returnDate: endDate`, `tourDays`, `originName`, `pickupLat/Lng`, `destName`, `destLat/Lng`, `distanceKm: multidayRouteKm`, `multidayStops`, and formatted itinerary summary while leaving all `transfer` fields identical when `tripMode === "transfer"`.

---

### Task 4: Confirmation Page (`booking-confirmation.astro`) Multi-Day Display

**Files:**
- Modify: `src/pages/booking-confirmation.astro` (`L195-199`, `L460-515` approx., `L655-685`)

**Steps:**
- [ ] **Step 1: Read `booking-confirmation.astro` `L441-520` and `L630-680` lines carefully to verify exact DOM selectors**
  Check `#inv-return-row`, `#inv-return-datetime`, `#inv-route-desc`, `#inv-waypoint-desc`, `#inv-notes-text` HTML structure.

- [ ] **Step 2: Render `Tour End Date` & formatted Day-by-Day Itinerary cleanly on verified Multi-Day invoices**
  - When `state.tripMode === "multiday" && state.returnDate`:
    - Reveal `#inv-return-row`, set its left label text to `"Tour End Date:"` (vs `"Return Pickup:"` when `isRoundTrip`), and set `#inv-return-datetime` to `state.returnDate`.
    - Preserve newlines in `#inv-notes-text` (`white-space: pre-line`) so `[Multi-Day Itinerary ...] Day 1 ... Day 2 ...` prints legibly on HTML invoice and Print/PDF voucher.
  - Leave `state.tripMode === "transfer"` invoice rendering **100% unchanged**.

---

### Task 5: End-to-End Verification, Non-Regression & Free-Tier API Call Proof

**Files:**
- Modify / Run: `scripts/verify-multiday-api.mjs`
- Run existing suite: `npm run build && npm run verify`
- Run live interactive browser + local middleware check against `npm run preview`

**Steps:**
- [ ] **Step 1: Build & run all existing verification scripts (Transfer non-regression baseline)**
  ```powershell
  npm run build
  npm run verify
  ```
  Expect exit code `0` across `verify-all.mjs`, `verify-nav-layout.mjs`, `test-i18n.mjs`, and `verify-transfers.mjs`.

- [ ] **Step 2: Run backend unit & API contract tests (`scripts/verify-multiday-api.mjs`)**
  ```powershell
  node scripts/verify-multiday-api.mjs
  ```
  Expect all assertions PASS:
  - Consecutive stop collapse (`<= 12` vs `13–14` split -> max `10` `intermediates` per batch, Routes Essentials compliant)
  - Multi-stop `POST /api/route-directions` cache HIT on repeat signature (`0` duplicate upstream fetches)
  - Existing `GET /api/route-directions` Point-to-Point contract intact
  - `POST /api/create-payment` rejects invalid `endDate`/`tourDays` (`<3` / `>14` / `endDate < startDate`), persists valid 5-day booking to D1 + returns signed confirmation link + formats `Tour End Date` & Day 1..N schedule cleanly while leaving `transfer` bookings intact.

- [ ] **Step 3: Live interactive E2E & Network API-Budget Audit on local preview server**
  Start `npm run preview` (with `local-pages-api-middleware.mjs`) and inspect in headless browser / `browser` subagent:
  1. Switch to **`Multi-Day Private Chauffeur`** (`data-mode="multiday"`). Verify **0 Google Places/Routes calls** occur on tab open or selecting a preset circuit (`7-Day Classic Island Loop`).
  2. Edit `Start Date` and `Tour End Date` to create a 5-day tour; type `< 3` chars in Day 2 -> assert **0 `/api/places-autocomplete` requests**; type `"Dambulla"` -> assert **1 debounced autocomplete** + pick -> **1 `/api/places-details`**; select `"Same as Day 2"` on Day 3 -> assert **0 Places/Details requests** and **`<= 1` batched `/api/route-directions` request**.
  3. Click **`📍 Map`** on Day 4 and drop a pin near Kandy, drag pin `D4` slightly -> assert Day 4 label & coordinates update immediately (`0` Geocoding calls), numbered markers `D1..D5` and gold road polyline appear on Leaflet map; click pin `D2` -> assert Day 2 row focuses & scrolls into view.
  4. Re-save without changing stops -> confirm **0** extra `/api/route-directions` calls (client cache HIT).
  5. Complete sandbox checkout -> verify `/booking-confirmation` displays **`5-Day Private Chauffeur`**, **`Tour End Date`**, planned distance, and full **Day 1..5 Itinerary**, then test **Cancel Booking** works cleanly.
  6. Switch back to **`Point-to-Point Transfer`** (`data-mode="transfer"`) and verify green CMB ring + CMB→Sigiriya/Negombo→Galle transfer calculation, geoblock, and polyline remain 100% unaffected.

---

## Plan Self-Review Checklist
- [x] Every user requirement covered: Start Date + Tour End Date (`3..14` days), per-Day location lookup via Google Maps API, bidirectional Day ↔ Leaflet map sync, minimal Google Maps API usage for Free Tier, and strict Point-to-Point Transfer isolation.
- [x] Zero D1 schema breaking changes (`schema.sql` `return_date`, `waypoint_label`, `special_notes`, `tour_days`, `distance_km` already exist).
- [x] Zero ambiguity on SKU limits (`Compute Routes Essentials` = `10,000` free/mo strictly `TRAFFIC_UNAWARE` + `<= 10` `intermediates`; `Place Details Essentials` = `id,formattedAddress,location`; ToS `<= 7d` edge cache + session-only in-memory client Map).
- [x] Disjoint file ownership ready for `/swarm` parallel execution without two workers editing the same file.

---

## Execution Status

**Approved by user (`Go ahead`)** with `$60 / $80 / $115 / $130` daily rates, 0-API starter presets + `"Same stay as Day N-1"` shortcuts, sitewide multi-day rate sync, and `#vehicle-categories` Multi-Day online planner integration. Executing via `/swarm`.
