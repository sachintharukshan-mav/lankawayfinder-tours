/**
 * Multi-Day Private Chauffeur (3–14 Days) State, Caching & Route Sync Module
 *
 * Strictly isolated from Point-to-Point Transfer logic.
 * Designed for Google Maps Platform Free Tier conservation:
 * - Curated Sri Lanka hub catalog & 3 starter circuits require 0 Google API calls
 * - "Same stay as Day N-1" and map click/drag pins require 0 Google API calls
 * - Places Autocomplete (>= 3 chars, 420ms debounce, AbortController, UUID sessionToken)
 * - In-memory Map caches ONLY (no localStorage persistence of raw Google predictions)
 * - Consecutive identical coordinates collapsed before debounced (450ms) POST /api/route-directions
 */

export const SRI_LANKA_BOUNDS = {
  minLat: 5.7,
  maxLat: 10.1,
  minLng: 79.3,
  maxLng: 82.1
} as const;

export const SRI_LANKA_PIN_BOUNDS = {
  minLat: 5.75,
  maxLat: 9.95,
  minLng: 79.45,
  maxLng: 81.95
} as const;

export const PICKUP_SLOT_INDEX = -1;

export interface SriLankaHub {
  key: string;
  label: string;
  shortLabel: string;
  fullLabel: string;
  sub: string;
  region: string;
  lat: number;
  lng: number;
  isAirportZone?: boolean;
  aliases: string[];
}

export interface MultidayDayStop {
  day: number;
  date: string;
  name: string;
  shortLabel: string;
  placeId?: string;
  lat: number | null;
  lng: number | null;
  source: "empty" | "hub" | "places" | "map-pin" | "same-as-prev";
}

export interface MultidayLegMetric {
  distanceKm: number;
  durationMins: number;
  fromDay: number;
  toDay: number;
  sameBase: boolean;
}

export interface MultidayRouteTelemetry {
  routeKey: string;
  distanceKm: number;
  durationMins: number;
  provider: string;
  coordinates: [number, number][];
  legs: Array<{ distanceKm: number; durationMins: number }>;
  dayLegs: Array<MultidayLegMetric | null>;
  returnLeg: MultidayLegMetric | null;
  roundTripClosed: boolean;
  isRoadPolyline: boolean;
  collapsedStopCount: number;
  apiCallsMade: number;
  isEstimated?: boolean;
  cacheHit?: boolean;
  routeError?: string;
}

export interface MultidayApiCallStats {
  placesCalls: number;
  detailsCalls: number;
  routesCalls: number;
  placesCacheHits: number;
  detailsCacheHits: number;
  routesCacheHits: number;
}

export interface MultidayPreset {
  id: string;
  label: string;
  badge: string;
  description: string;
  pickupHubKey?: string;
  hubKeys: string[];
}

export interface PlacePrediction {
  placeId: string;
  mainText: string;
  secondaryText: string;
  fullText: string;
}

export interface PlaceDetailsResult {
  lat: number;
  lng: number;
  name: string;
  address: string;
}

export interface MultidayPlacesSearchResult {
  localHubs: SriLankaHub[];
  predictions: PlacePrediction[];
  loading: boolean;
  error?: string;
  fromCache?: boolean;
}

export interface MultidayStateSnapshot {
  startDate: string;
  endDate: string;
  hasStartDate: boolean;
  hasEndDate: boolean;
  hasDates: boolean;
  minStartDate: string;
  maxStartDate: string;
  minEndDate: string;
  maxEndDate: string;
  tourDays: number;
  pickupStop: MultidayDayStop;
  hasPickup: boolean;
  days: MultidayDayStop[];
  activeDayIndex: number;
  activePresetId: string | null;
  includeRoundTripReturn: boolean;
  route: MultidayRouteTelemetry | null;
  isComplete: boolean;
  isPickupMissing: boolean;
  incompleteDayNumber: number | null;
  filledCount: number;
  collapsedStopCount: number;
  dateNotice?: string;
  apiCallStats: MultidayApiCallStats;
}

export interface MultidayControllerOptions {
  minDays?: number;
  maxDays?: number;
  todayColombo?: string;
  initialStartDate?: string;
  initialDaysCount?: number;
  includeRoundTripReturn?: boolean;
  fetcher?: typeof fetch;
  onStateChange: (snapshot: MultidayStateSnapshot) => void;
  onRequestMapPickDay?: (dayIndex: number) => void;
}

export const SRI_LANKA_MULTIDAY_HUBS: SriLankaHub[] = [
  {
    key: "cmb-airport",
    label: "Bandaranaike Int'l Airport (CMB)",
    shortLabel: "CMB Airport",
    fullLabel: "Bandaranaike International Airport (CMB), Katunayake, Sri Lanka",
    sub: "Arrivals Terminal / Katunayake Airport Pickup",
    region: "Airport & West",
    lat: 7.1808,
    lng: 79.8841,
    isAirportZone: true,
    aliases: ["cmb", "airport", "bandaranaike", "katunayake", "colombo airport", "bia"]
  },
  {
    key: "negombo",
    label: "Negombo Beach Resort Zone",
    shortLabel: "Negombo",
    fullLabel: "Negombo Beach Resort Zone, Negombo, Sri Lanka",
    sub: "First/Last Night Coastal Base near CMB Airport",
    region: "Airport & West",
    lat: 7.2008,
    lng: 79.8737,
    isAirportZone: true,
    aliases: ["negombo", "ethukala", "browns beach", "lagoon"]
  },
  {
    key: "colombo",
    label: "Colombo City (Galle Face / Fort)",
    shortLabel: "Colombo",
    fullLabel: "Colombo City, Western Province, Sri Lanka",
    sub: "Galle Face / Cinnamon Gardens / Colombo Fort",
    region: "Airport & West",
    lat: 6.9271,
    lng: 79.8612,
    aliases: ["colombo", "galle face", "fort", "kollupitiya", "cinnamon gardens", "mount lavinia"]
  },
  {
    key: "sigiriya",
    label: "Sigiriya (Lion Rock)",
    shortLabel: "Sigiriya",
    fullLabel: "Sigiriya, Matale District, Sri Lanka",
    sub: "Lion Rock / Pidurangala / Cultural Triangle",
    region: "Cultural Triangle",
    lat: 7.957,
    lng: 80.7603,
    aliases: ["sigiriya", "lion rock", "pidurangala"]
  },
  {
    key: "dambulla",
    label: "Dambulla Cave Temple",
    shortLabel: "Dambulla",
    fullLabel: "Dambulla, Matale District, Sri Lanka",
    sub: "Golden Cave Temple / Cultural Triangle Crossroads",
    region: "Cultural Triangle",
    lat: 7.8567,
    lng: 80.6492,
    aliases: ["dambulla", "cave temple", "kandalama"]
  },
  {
    key: "habarana",
    label: "Habarana (Minneriya Safari Hub)",
    shortLabel: "Habarana",
    fullLabel: "Habarana, North Central Province, Sri Lanka",
    sub: "Minneriya & Kaudulla Elephant Gathering Base",
    region: "Cultural Triangle",
    lat: 8.0362,
    lng: 80.7544,
    aliases: ["habarana", "minneriya", "kaudulla", "hurulu"]
  },
  {
    key: "polonnaruwa",
    label: "Polonnaruwa Ancient City",
    shortLabel: "Polonnaruwa",
    fullLabel: "Polonnaruwa, North Central Province, Sri Lanka",
    sub: "UNESCO Medieval Capital & Parakrama Samudra",
    region: "Cultural Triangle",
    lat: 7.9403,
    lng: 81.0188,
    aliases: ["polonnaruwa", "gal vihara", "ancient city"]
  },
  {
    key: "anuradhapura",
    label: "Anuradhapura Sacred City",
    shortLabel: "Anuradhapura",
    fullLabel: "Anuradhapura, North Central Province, Sri Lanka",
    sub: "UNESCO Sacred Stupas & Wilpattu Safari Access",
    region: "Cultural Triangle",
    lat: 8.3114,
    lng: 80.4037,
    aliases: ["anuradhapura", "mihintale", "wilpattu", "ruwanwelisaya"]
  },
  {
    key: "kandy",
    label: "Kandy (Temple of the Tooth)",
    shortLabel: "Kandy",
    fullLabel: "Kandy, Central Province, Sri Lanka",
    sub: "Sacred Tooth Relic / Kandy Lake / Hill Capital",
    region: "Hill Country",
    lat: 7.2906,
    lng: 80.6337,
    aliases: ["kandy", "tooth temple", "kandy lake", "knuckles"]
  },
  {
    key: "peradeniya",
    label: "Peradeniya Botanical Gardens",
    shortLabel: "Peradeniya",
    fullLabel: "Peradeniya, Kandy District, Sri Lanka",
    sub: "Royal Botanical Gardens & Scenic Rail Hub",
    region: "Hill Country",
    lat: 7.269,
    lng: 80.5966,
    aliases: ["peradeniya", "botanical gardens", "kandy gardens"]
  },
  {
    key: "nuwara-eliya",
    label: "Nuwara Eliya (Tea Country)",
    shortLabel: "Nuwara Eliya",
    fullLabel: "Nuwara Eliya, Central Province, Sri Lanka",
    sub: "Highland Tea Estates / Gregory Lake / Horton Plains",
    region: "Hill Country",
    lat: 6.9497,
    lng: 80.7891,
    aliases: ["nuwara eliya", "gregory lake", "horton plains", "pedro tea"]
  },
  {
    key: "nanu-oya",
    label: "Nanu Oya Railway Station",
    shortLabel: "Nanu Oya",
    fullLabel: "Nanu Oya Railway Station, Nuwara Eliya, Sri Lanka",
    sub: "Scenic Highland Train Boarding & Driver Drop/Meet",
    region: "Hill Country",
    lat: 6.9402,
    lng: 80.7445,
    aliases: ["nanu oya", "nanuoya", "train station"]
  },
  {
    key: "hatton",
    label: "Hatton / Castlereagh (Adam's Peak)",
    shortLabel: "Hatton",
    fullLabel: "Hatton, Nuwara Eliya District, Sri Lanka",
    sub: "Tea Trails / Castlereagh Reservoir / Sri Pada",
    region: "Hill Country",
    lat: 6.8916,
    lng: 80.5955,
    aliases: ["hatton", "castlereagh", "adams peak", "sri pada", "tea trails"]
  },
  {
    key: "ella",
    label: "Ella (Nine Arch Bridge)",
    shortLabel: "Ella",
    fullLabel: "Ella, Badulla District, Sri Lanka",
    sub: "Nine Arch Bridge / Little Adam's Peak / Ravana Falls",
    region: "Hill Country",
    lat: 6.8667,
    lng: 81.0466,
    aliases: ["ella", "nine arch", "little adams peak", "ella rock"]
  },
  {
    key: "haputale",
    label: "Haputale / Lipton's Seat",
    shortLabel: "Haputale",
    fullLabel: "Haputale, Badulla District, Sri Lanka",
    sub: "Dambatenne Tea Factory / Lipton's Seat Ridge",
    region: "Hill Country",
    lat: 6.7686,
    lng: 80.9598,
    aliases: ["haputale", "liptons seat", "dambatenne", "bandarawela"]
  },
  {
    key: "udawalawe",
    label: "Udawalawe National Park",
    shortLabel: "Udawalawe",
    fullLabel: "Udawalawe National Park, Ratnapura District, Sri Lanka",
    sub: "Wild Elephant Safari & Elephant Transit Home",
    region: "Wildlife & Safaris",
    lat: 6.4746,
    lng: 80.8987,
    aliases: ["udawalawe", "udawalawa", "embilipitiya", "elephant transit"]
  },
  {
    key: "yala",
    label: "Yala / Tissamaharama",
    shortLabel: "Yala / Tissa",
    fullLabel: "Tissamaharama / Yala National Park, Sri Lanka",
    sub: "Yala Leopard Safari Gate & Kataragama Base",
    region: "Wildlife & Safaris",
    lat: 6.2792,
    lng: 81.2877,
    aliases: ["yala", "tissamaharama", "tissa", "kirinda", "palatupana"]
  },
  {
    key: "tangalle",
    label: "Tangalle Bay",
    shortLabel: "Tangalle",
    fullLabel: "Tangalle, Hambantota District, Sri Lanka",
    sub: "Goyambokka / Rekawa Turtle Beach / Quiet Coves",
    region: "South Coast",
    lat: 6.024,
    lng: 80.7941,
    aliases: ["tangalle", "goyambokka", "rekawa", "marakolliya"]
  },
  {
    key: "hiriketiya",
    label: "Hiriketiya Bay (Dikwella)",
    shortLabel: "Hiriketiya",
    fullLabel: "Hiriketiya Beach, Dikwella, Sri Lanka",
    sub: "Horseshoe Surf Cove & Boutique Beach Cafes",
    region: "South Coast",
    lat: 5.9639,
    lng: 80.7068,
    aliases: ["hiriketiya", "dikwella", "dickwella", "pehembiya"]
  },
  {
    key: "mirissa",
    label: "Mirissa Whale Coast",
    shortLabel: "Mirissa",
    fullLabel: "Mirissa, Matara District, Sri Lanka",
    sub: "Coconut Tree Hill / Whale Watching Harbour",
    region: "South Coast",
    lat: 5.9483,
    lng: 80.4716,
    aliases: ["mirissa", "coconut tree hill", "matara", "kamburugamuwa"]
  },
  {
    key: "weligama",
    label: "Weligama Surf Bay",
    shortLabel: "Weligama",
    fullLabel: "Weligama, Matara District, Sri Lanka",
    sub: "Beginner Surf Bay / Midigama & Ahangama",
    region: "South Coast",
    lat: 5.975,
    lng: 80.4297,
    aliases: ["weligama", "ahangama", "midigama", "taprobane"]
  },
  {
    key: "unawatuna",
    label: "Unawatuna Beach",
    shortLabel: "Unawatuna",
    fullLabel: "Unawatuna, Galle District, Sri Lanka",
    sub: "Jungle Beach / Thalpe / Dalawella Swing",
    region: "South Coast",
    lat: 6.0102,
    lng: 80.2496,
    aliases: ["unawatuna", "thalpe", "dalawella", "habaraduwa"]
  },
  {
    key: "galle-fort",
    label: "Galle Fort (UNESCO)",
    shortLabel: "Galle Fort",
    fullLabel: "Galle Fort, Galle, Sri Lanka",
    sub: "UNESCO Dutch Ramparts & Southern Expressway Gateway",
    region: "South Coast",
    lat: 6.0269,
    lng: 80.217,
    aliases: ["galle", "galle fort", "lighthouse", "dutch fort"]
  },
  {
    key: "bentota",
    label: "Bentota Beach Resorts",
    shortLabel: "Bentota",
    fullLabel: "Bentota, Southern Province, Sri Lanka",
    sub: "Bentota River / Beruwala / Welipenna E01 Exit",
    region: "Airport & West",
    lat: 6.4213,
    lng: 79.9951,
    aliases: ["bentota", "beruwala", "aluthgama", "induruwa", "kosgoda"]
  },
  {
    key: "trincomalee",
    label: "Trincomalee / Nilaveli",
    shortLabel: "Trincomalee",
    fullLabel: "Trincomalee / Nilaveli, Eastern Province, Sri Lanka",
    sub: "Nilaveli & Uppuveli Beaches / Pigeon Island",
    region: "East Coast",
    lat: 8.5874,
    lng: 81.2152,
    aliases: ["trincomalee", "trinco", "nilaveli", "uppuveli", "pigeon island"]
  }
];

export const MULTIDAY_STARTER_PRESETS: MultidayPreset[] = [
  {
    id: "5-day-hills-heritage",
    label: "5-Day Hills & Heritage",
    badge: "5 Days",
    description: "Pickup CMB → Sigiriya → Kandy → Tea Country → Ella → Galle Fort",
    pickupHubKey: "cmb-airport",
    hubKeys: ["sigiriya", "kandy", "nuwara-eliya", "ella", "galle-fort"]
  },
  {
    id: "7-day-classic-loop",
    label: "7-Day Classic Loop",
    badge: "7 Days",
    description: "Pickup CMB → 2N Sigiriya → Kandy → Nuwara Eliya → Ella → Yala → Galle Fort",
    pickupHubKey: "cmb-airport",
    hubKeys: ["sigiriya", "sigiriya", "kandy", "nuwara-eliya", "ella", "yala", "galle-fort"]
  },
  {
    id: "10-day-island-explorer",
    label: "10-Day Island Explorer",
    badge: "10 Days",
    description: "Pickup CMB → Negombo → Sigiriya → Polonnaruwa → Kandy → Nuwara Eliya → Ella → Yala → Mirissa → Galle → Bentota",
    pickupHubKey: "cmb-airport",
    hubKeys: [
      "negombo",
      "sigiriya",
      "polonnaruwa",
      "kandy",
      "nuwara-eliya",
      "ella",
      "yala",
      "mirissa",
      "galle-fort",
      "bentota"
    ]
  }
];

const HUB_BY_KEY = new Map<string, SriLankaHub>(SRI_LANKA_MULTIDAY_HUBS.map((h) => [h.key, h]));

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function getColomboTodayStr(offsetDays = 0): string {
  return new Date(Date.now() + offsetDays * 86400000).toLocaleDateString("en-CA", {
    timeZone: "Asia/Colombo"
  });
}

export function isValidIsoDate(dateStr: string): boolean {
  const m = String(dateStr || "").trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

export function addIsoDays(isoDate: string, deltaDays: number): string {
  if (!isValidIsoDate(isoDate)) return getColomboTodayStr(deltaDays);
  const [y, m, d] = isoDate.split("-").map((n) => parseInt(n, 10));
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

export function diffIsoDaysInclusive(startIso: string, endIso: string): number {
  if (!isValidIsoDate(startIso) || !isValidIsoDate(endIso)) return 0;
  const [sy, sm, sd] = startIso.split("-").map((n) => parseInt(n, 10));
  const [ey, em, ed] = endIso.split("-").map((n) => parseInt(n, 10));
  const tStart = Date.UTC(sy, sm - 1, sd);
  const tEnd = Date.UTC(ey, em - 1, ed);
  return Math.round((tEnd - tStart) / 86400000) + 1;
}

export function formatShortIsoDate(isoDate: string): string {
  if (!isValidIsoDate(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split("-").map((n) => parseInt(n, 10));
  const dt = new Date(Date.UTC(y, m - 1, d));
  return `${DAY_NAMES[dt.getUTCDay()]}, ${MONTH_NAMES[dt.getUTCMonth()]} ${dt.getUTCDate()}`;
}

export function formatCompactDayDate(isoDate: string): string {
  if (!isValidIsoDate(isoDate)) return isoDate;
  const [, m, d] = isoDate.split("-").map((n) => parseInt(n, 10));
  return `${MONTH_NAMES[m - 1]} ${String(d).padStart(2, "0")}`;
}

export function clampMultidayDates(
  startDateInput: string,
  endDateInput: string,
  todayColombo: string,
  minDays = 3,
  maxDays = 14
): {
  startDate: string;
  endDate: string;
  minEndDate: string;
  maxEndDate: string;
  tourDays: number;
} {
  const safeToday = isValidIsoDate(todayColombo) ? todayColombo : getColomboTodayStr(0);
  const startDate =
    isValidIsoDate(startDateInput) && startDateInput >= safeToday ? startDateInput : safeToday;
  const minEndDate = addIsoDays(startDate, minDays - 1);
  const maxEndDate = addIsoDays(startDate, maxDays - 1);

  let endDate = isValidIsoDate(endDateInput) ? endDateInput : addIsoDays(startDate, 6);
  if (endDate < minEndDate) endDate = minEndDate;
  if (endDate > maxEndDate) endDate = maxEndDate;

  const tourDays = Math.min(maxDays, Math.max(minDays, diffIsoDaysInclusive(startDate, endDate)));
  return { startDate, endDate, minEndDate, maxEndDate, tourDays };
}

export function isWithinSriLankaBounds(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= SRI_LANKA_BOUNDS.minLat &&
    lat <= SRI_LANKA_BOUNDS.maxLat &&
    lng >= SRI_LANKA_BOUNDS.minLng &&
    lng <= SRI_LANKA_BOUNDS.maxLng
  );
}

export function clampToSriLankaPinBounds(lat: number, lng: number): { lat: number; lng: number } {
  const clampedLat = Math.min(SRI_LANKA_PIN_BOUNDS.maxLat, Math.max(SRI_LANKA_PIN_BOUNDS.minLat, lat));
  const clampedLng = Math.min(SRI_LANKA_PIN_BOUNDS.maxLng, Math.max(SRI_LANKA_PIN_BOUNDS.minLng, lng));
  return {
    lat: Number(clampedLat.toFixed(6)),
    lng: Number(clampedLng.toFixed(6))
  };
}

export function straightLineKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s1 =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((a.lat * Math.PI) / 180) *
      Math.cos((b.lat * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(s1), Math.sqrt(1 - s1));
}

export function haversineRoadKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const straight = straightLineKm(a, b);
  if (straight < 0.15) return 0;
  return Math.max(5, Math.round(straight * 1.34));
}

export function coordsEqualAtPrecision(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
  precision = 4
): boolean {
  return a.lat.toFixed(precision) === b.lat.toFixed(precision) && a.lng.toFixed(precision) === b.lng.toFixed(precision);
}

export function collapseConsecutiveStops<T extends { lat: number; lng: number }>(
  stops: T[],
  precision = 4
): T[] {
  const collapsed: T[] = [];
  for (const stop of stops) {
    if (!stop || !Number.isFinite(stop.lat) || !Number.isFinite(stop.lng)) continue;
    const prev = collapsed[collapsed.length - 1];
    if (prev && coordsEqualAtPrecision(prev, stop, precision)) {
      continue;
    }
    collapsed.push(stop);
  }
  return collapsed;
}

export function buildStopsSignature(stops: Array<{ lat: number; lng: number }>, precision = 4): string {
  return stops.map((s) => `${s.lat.toFixed(precision)},${s.lng.toFixed(precision)}`).join("|");
}

export function compactShortLabel(raw: string, maxLen = 22): string {
  const base = String(raw || "").split(",")[0].trim();
  if (/bandaranaike/i.test(base)) return "CMB Airport";
  if (base.length <= maxLen) return base;
  return `${base.slice(0, maxLen - 1).trim()}…`;
}

export function matchCuratedMultidayHubs(query: string, limit = 6): SriLankaHub[] {
  const q = String(query || "").trim().toLowerCase();
  if (!q) {
    return SRI_LANKA_MULTIDAY_HUBS.slice(0, limit);
  }

  const scored = SRI_LANKA_MULTIDAY_HUBS.map((hub) => {
    const labelLow = hub.label.toLowerCase();
    const shortLow = hub.shortLabel.toLowerCase();
    const regionLow = hub.region.toLowerCase();
    let score = 0;

    if (shortLow === q || labelLow === q || hub.aliases.some((a) => a === q)) {
      score += 140;
    } else if (shortLow.startsWith(q) || labelLow.startsWith(q)) {
      score += 100;
    } else if (hub.aliases.some((a) => a.startsWith(q))) {
      score += 80;
    } else if (shortLow.includes(q) || labelLow.includes(q)) {
      score += 60;
    } else if (hub.aliases.some((a) => a.includes(q) || (q.length >= 4 && q.includes(a)))) {
      score += 45;
    } else if (regionLow.includes(q)) {
      score += 25;
    }

    return { hub, score };
  })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, limit).map((item) => item.hub);
}

export function matchExactCuratedHub(query: string): SriLankaHub | null {
  const q = String(query || "").trim().toLowerCase();
  if (!q) return null;
  return (
    SRI_LANKA_MULTIDAY_HUBS.find((hub) => {
      const base = hub.label.split(",")[0].trim().toLowerCase();
      return (
        q === hub.label.toLowerCase() ||
        q === hub.shortLabel.toLowerCase() ||
        q === hub.fullLabel.toLowerCase() ||
        q === base ||
        hub.aliases.some((a) => a === q)
      );
    }) || null
  );
}

export function formatPinDisplayName(
  lat: number,
  lng: number,
  snapRadiusKm = 2.0
): { name: string; shortLabel: string; matchedHub: SriLankaHub | null } {
  let closestHub: SriLankaHub | null = null;
  let minKm = Infinity;

  for (const hub of SRI_LANKA_MULTIDAY_HUBS) {
    const d = straightLineKm({ lat, lng }, { lat: hub.lat, lng: hub.lng });
    if (d <= snapRadiusKm && d < minKm) {
      minKm = d;
      closestHub = hub;
    }
  }

  if (closestHub) {
    return {
      name: closestHub.label,
      shortLabel: closestHub.shortLabel,
      matchedHub: closestHub
    };
  }

  return {
    name: `Map Pin (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
    shortLabel: `Pin (${lat.toFixed(2)}, ${lng.toFixed(2)})`,
    matchedHub: null
  };
}

function makeEmptyDayStop(dayNumber: number, date: string): MultidayDayStop {
  return {
    day: dayNumber,
    date,
    name: "",
    shortLabel: "",
    lat: null,
    lng: null,
    source: "empty"
  };
}

function makeHubDayStop(dayNumber: number, date: string, hub: SriLankaHub): MultidayDayStop {
  return {
    day: dayNumber,
    date,
    name: hub.label,
    shortLabel: hub.shortLabel,
    lat: hub.lat,
    lng: hub.lng,
    source: "hub"
  };
}

function getBoundedMap<K, V>(map: Map<K, V>, key: K): V | undefined {
  if (!map.has(key)) return undefined;
  const val = map.get(key) as V;
  map.delete(key);
  map.set(key, val);
  return val;
}

function setBoundedMap<K, V>(map: Map<K, V>, key: K, value: V, maxEntries: number): void {
  if (map.has(key)) map.delete(key);
  map.set(key, value);
  if (map.size > maxEntries) {
    const oldestKey = map.keys().next().value;
    if (oldestKey !== undefined) map.delete(oldestKey);
  }
}

function createUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

interface CachedRouteEntry {
  distanceKm: number;
  durationMins: number;
  provider: string;
  coordinates: [number, number][];
  legs: Array<{ distanceKm: number; durationMins: number }>;
  collapsedStopCount: number;
  isRoadPolyline: boolean;
}

export class MultidayItineraryController {
  private readonly minDays: number;
  private readonly maxDays: number;
  private readonly todayColombo: string;
  private readonly earliestStartDate: string;
  private readonly defaultStartDate: string;
  private readonly defaultDaysCount: number;
  private readonly defaultIncludeRoundTrip: boolean;
  private readonly defaultPickupHub: SriLankaHub;
  private readonly fetcher: typeof fetch;
  private readonly onStateChange: (snapshot: MultidayStateSnapshot) => void;
  private readonly onRequestMapPickDay?: (dayIndex: number) => void;

  private startDate = "";
  private endDate = "";
  private minStartDate: string;
  private maxStartDate = "";
  private minEndDate: string;
  private maxEndDate = "";
  private tourDays = 0;
  private pickupStop: MultidayDayStop;
  private days: MultidayDayStop[] = [];
  private preservedDays: MultidayDayStop[] = [];
  private preservedPresetId: string | null = null;
  private activeDayIndex = 0;
  private activePresetId: string | null = null;
  private includeRoundTripReturn: boolean;
  private activeRouteSignature = "";
  private currentRoute: MultidayRouteTelemetry | null = null;
  private isActivated = false;
  private dateNotice = "";

  // Session-only in-memory caches (never stored in localStorage)
  private readonly predictionsCache = new Map<string, PlacePrediction[]>();
  private readonly placeDetailsCache = new Map<string, PlaceDetailsResult>();
  private readonly routeCache = new Map<string, CachedRouteEntry>();

  // Per-row Places autocomplete debounce, session token & reverse-geocode sequence tracking
  private readonly daySessionTokens = new Map<number, string>();
  private readonly dayDebounceTimers = new Map<number, ReturnType<typeof setTimeout>>();
  private readonly dayAbortControllers = new Map<number, AbortController>();
  private readonly daySearchSeq = new Map<number, number>();
  private readonly slotPinResolveSeq = new Map<number, number>();

  // Route debounce & abort control
  private routeDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  private routeAbortController: AbortController | null = null;
  private routeRequestSeq = 0;
  private routePendingWaiters: Array<() => void> = [];
  private routeFlushFn: (() => void) | null = null;

  private readonly apiCallStats: MultidayApiCallStats = {
    placesCalls: 0,
    detailsCalls: 0,
    routesCalls: 0,
    placesCacheHits: 0,
    detailsCacheHits: 0,
    routesCacheHits: 0
  };

  constructor(options: MultidayControllerOptions) {
    this.minDays = options.minDays ?? 3;
    this.maxDays = options.maxDays ?? 14;
    this.todayColombo =
      options.todayColombo && isValidIsoDate(options.todayColombo)
        ? options.todayColombo
        : getColomboTodayStr(0);
    // Online multi-day bookings require >= 24h lead time, so tomorrow (Colombo) is the earliest selectable start date
    this.earliestStartDate = addIsoDays(this.todayColombo, 1);
    this.fetcher = options.fetcher ?? ((...args) => fetch(...args));
    this.includeRoundTripReturn = options.includeRoundTripReturn ?? true;
    this.onStateChange = options.onStateChange;
    this.onRequestMapPickDay = options.onRequestMapPickDay;

    const requestedDays = options.initialDaysCount ?? 0;
    const rawInitialStart =
      options.initialStartDate && isValidIsoDate(options.initialStartDate) && options.initialStartDate >= this.earliestStartDate
        ? options.initialStartDate
        : "";
    this.minStartDate = this.earliestStartDate;
    this.minEndDate = addIsoDays(this.earliestStartDate, this.minDays - 1);

    const cmbHub = HUB_BY_KEY.get("cmb-airport") || SRI_LANKA_MULTIDAY_HUBS[0];
    this.defaultPickupHub = cmbHub;

    if (requestedDays >= this.minDays && requestedDays <= this.maxDays) {
      const initialDays = Math.min(this.maxDays, Math.max(this.minDays, requestedDays));
      const defaultStart = rawInitialStart || this.earliestStartDate;
      const defaultEnd = addIsoDays(defaultStart, initialDays - 1);
      const clamped = clampMultidayDates(defaultStart, defaultEnd, this.earliestStartDate, this.minDays, this.maxDays);
      this.startDate = clamped.startDate;
      this.endDate = clamped.endDate;
      this.minEndDate = clamped.minEndDate;
      this.maxEndDate = clamped.maxEndDate;
      this.tourDays = clamped.tourDays;
      this.defaultStartDate = clamped.startDate;
      this.defaultDaysCount = clamped.tourDays;
      this.pickupStop = makeHubDayStop(0, this.startDate, cmbHub);
      this.days = Array.from({ length: this.tourDays }, (_, idx) => {
        const dayDate = addIsoDays(this.startDate, idx);
        return makeEmptyDayStop(idx + 1, dayDate);
      });
    } else {
      this.startDate = rawInitialStart;
      this.endDate = "";
      this.tourDays = 0;
      this.maxStartDate = "";
      this.minEndDate = addIsoDays(this.startDate || this.earliestStartDate, this.minDays - 1);
      this.maxEndDate = this.startDate ? addIsoDays(this.startDate, this.maxDays - 1) : "";
      this.defaultStartDate = this.startDate;
      this.defaultDaysCount = 0;
      this.pickupStop = makeHubDayStop(0, this.startDate, cmbHub);
      this.days = [];
    }
    this.defaultIncludeRoundTrip = this.includeRoundTripReturn;
  }

  public activate(): void {
    this.isActivated = true;
    this.syncRouteAndEmit();
  }

  public getApiCallStats(): MultidayApiCallStats {
    return { ...this.apiCallStats };
  }

  public setRoundTripReturn(enabled: boolean): void {
    const next = Boolean(enabled);
    if (this.includeRoundTripReturn === next) return;
    this.includeRoundTripReturn = next;
    this.syncRouteAndEmit();
  }

  public retryRouteFetch(): void {
    if (!this.isActivated) {
      this.isActivated = true;
    }
    this.activeRouteSignature = "";
    this.syncRouteAndEmit();
  }

  public getDefaults(): {
    startDate: string;
    endDate: string;
    tourDays: number;
    includeRoundTripReturn: boolean;
    pickupLat: number;
    pickupLng: number;
    pickupName: string;
  } {
    return {
      startDate: this.defaultStartDate,
      endDate:
        this.defaultDaysCount >= this.minDays && this.defaultStartDate
          ? addIsoDays(this.defaultStartDate, this.defaultDaysCount - 1)
          : "",
      tourDays: this.defaultDaysCount,
      includeRoundTripReturn: this.defaultIncludeRoundTrip,
      pickupLat: this.defaultPickupHub.lat,
      pickupLng: this.defaultPickupHub.lng,
      pickupName: this.defaultPickupHub.label
    };
  }

  public reset(): void {
    this.cancelAllDayAutocompletes();
    this.cancelPendingRoute();
    this.daySessionTokens.clear();
    this.slotPinResolveSeq.clear();
    this.activeRouteSignature = "";
    this.currentRoute = null;
    this.activePresetId = null;
    this.preservedDays = [];
    this.preservedPresetId = null;
    this.activeDayIndex = 0;
    this.dateNotice = "";
    this.includeRoundTripReturn = this.defaultIncludeRoundTrip;

    if (this.defaultDaysCount >= this.minDays && this.defaultDaysCount <= this.maxDays) {
      const baseStart = this.defaultStartDate || this.earliestStartDate;
      const defaultEnd = addIsoDays(baseStart, this.defaultDaysCount - 1);
      const clamped = clampMultidayDates(
        baseStart,
        defaultEnd,
        this.earliestStartDate,
        this.minDays,
        this.maxDays
      );
      this.startDate = clamped.startDate;
      this.endDate = clamped.endDate;
      this.minStartDate = this.earliestStartDate;
      this.maxStartDate = "";
      this.minEndDate = clamped.minEndDate;
      this.maxEndDate = clamped.maxEndDate;
      this.tourDays = clamped.tourDays;
      this.pickupStop = makeHubDayStop(0, this.startDate, this.defaultPickupHub);
      this.days = Array.from({ length: this.tourDays }, (_, idx) => {
        const dayDate = addIsoDays(this.startDate, idx);
        return makeEmptyDayStop(idx + 1, dayDate);
      });
    } else {
      this.startDate = this.defaultStartDate;
      this.endDate = "";
      this.tourDays = 0;
      this.minStartDate = this.earliestStartDate;
      this.maxStartDate = "";
      this.minEndDate = addIsoDays(this.startDate || this.earliestStartDate, this.minDays - 1);
      this.maxEndDate = this.startDate ? addIsoDays(this.startDate, this.maxDays - 1) : "";
      this.pickupStop = makeHubDayStop(0, this.startDate, this.defaultPickupHub);
      this.days = [];
    }

    this.syncRouteAndEmit();
  }

  public getSnapshot(): MultidayStateSnapshot {
    const filledPickup = this.getFilledPickup();
    const filledDays = this.getFilledDays();
    const routeWaypoints = this.getRouteWaypoints();
    const rawStops = routeWaypoints.map((d) => ({ lat: d.lat, lng: d.lng }));
    if (
      this.includeRoundTripReturn &&
      filledDays.length >= 2 &&
      routeWaypoints.length >= 2 &&
      !coordsEqualAtPrecision(rawStops[0], rawStops[rawStops.length - 1], 4)
    ) {
      rawStops.push({ lat: rawStops[0].lat, lng: rawStops[0].lng });
    }
    const collapsed = collapseConsecutiveStops(rawStops, 4);
    const firstEmptyIdx = this.days.findIndex((d) => d.lat === null || d.lng === null);
    const hasStartDate = Boolean(this.startDate && isValidIsoDate(this.startDate));
    const hasEndDate = Boolean(this.endDate && isValidIsoDate(this.endDate));
    const hasDates = hasStartDate && hasEndDate && this.tourDays >= this.minDays;
    return {
      startDate: this.startDate,
      endDate: this.endDate,
      hasStartDate,
      hasEndDate,
      hasDates,
      minStartDate: this.minStartDate,
      maxStartDate: this.maxStartDate,
      minEndDate: this.minEndDate,
      maxEndDate: this.maxEndDate,
      tourDays: this.tourDays,
      pickupStop: { ...this.pickupStop },
      hasPickup: Boolean(filledPickup),
      days: this.days.map((d) => ({ ...d })),
      activeDayIndex: this.activeDayIndex,
      activePresetId: this.activePresetId,
      includeRoundTripReturn: this.includeRoundTripReturn,
      route: this.currentRoute
        ? {
            ...this.currentRoute,
            coordinates: this.currentRoute.coordinates.map((pt) => [pt[0], pt[1]]),
            legs: this.currentRoute.legs.map((leg) => ({ ...leg })),
            dayLegs: this.currentRoute.dayLegs.map((leg) => (leg ? { ...leg } : null)),
            returnLeg: this.currentRoute.returnLeg ? { ...this.currentRoute.returnLeg } : null
          }
        : null,
      isComplete: Boolean(filledPickup) && hasDates && this.days.length >= this.minDays && firstEmptyIdx === -1,
      isPickupMissing: !filledPickup,
      incompleteDayNumber: hasDates ? (firstEmptyIdx === -1 ? null : firstEmptyIdx + 1) : null,
      filledCount: filledDays.length,
      collapsedStopCount: collapsed.length,
      dateNotice: this.dateNotice || undefined,
      apiCallStats: this.getApiCallStats()
    };
  }

  public clearDateNotice(): void {
    this.dateNotice = "";
  }

  private applyDateState(nextStart: string, nextEnd: string): void {
    const prevLen = this.days.length;
    this.startDate = nextStart;
    this.endDate = nextEnd;

    if (this.startDate && this.endDate) {
      const clamped = clampMultidayDates(this.startDate, this.endDate, this.earliestStartDate, this.minDays, this.maxDays);
      this.startDate = clamped.startDate;
      this.endDate = clamped.endDate;
      this.minStartDate = this.earliestStartDate;
      this.maxStartDate = "";
      this.minEndDate = clamped.minEndDate;
      this.maxEndDate = clamped.maxEndDate;
      this.tourDays = clamped.tourDays;
      this.pickupStop = { ...this.pickupStop, day: 0, date: this.startDate };

      const restoringPreserved = this.days.length === 0 && this.preservedDays.length > 0;
      const sourceDays = restoringPreserved ? this.preservedDays : this.days;
      const sourceLen = sourceDays.length;
      const resized: MultidayDayStop[] = [];
      for (let i = 0; i < this.tourDays; i++) {
        const date = addIsoDays(this.startDate, i);
        const existing = i < sourceLen ? sourceDays[i] : null;
        if (existing) {
          resized.push({ ...existing, day: i + 1, date });
        } else {
          resized.push(makeEmptyDayStop(i + 1, date));
        }
      }

      for (let i = this.tourDays; i < prevLen; i++) {
        this.cancelDayAutocomplete(i);
      }

      this.days = resized;
      if (restoringPreserved && !this.activePresetId && this.preservedPresetId) {
        this.activePresetId = this.preservedPresetId;
      }
      this.preservedDays = [];
      this.preservedPresetId = null;
      if (this.activeDayIndex >= this.tourDays) {
        this.activeDayIndex = Math.max(0, this.tourDays - 1);
      }
      if (this.activePresetId && this.activePresetId !== "blank") {
        const preset = MULTIDAY_STARTER_PRESETS.find((p) => p.id === this.activePresetId);
        if (preset && preset.hubKeys.length !== this.tourDays) {
          this.activePresetId = null;
        }
      }
    } else {
      if (this.getFilledDays().length > 0 && this.days.length >= this.minDays) {
        this.preservedDays = this.days.map((d) => ({ ...d }));
        this.preservedPresetId = this.activePresetId;
      }
      for (let i = 0; i < prevLen; i++) {
        this.cancelDayAutocomplete(i);
      }
      this.days = [];
      this.tourDays = 0;
      this.activeDayIndex = 0;
      if (this.activePresetId && this.activePresetId !== "blank") {
        this.activePresetId = null;
      }
      this.pickupStop = { ...this.pickupStop, day: 0, date: this.startDate };
      if (this.startDate) {
        this.minStartDate = this.earliestStartDate;
        this.maxStartDate = "";
        this.minEndDate = addIsoDays(this.startDate, this.minDays - 1);
        this.maxEndDate = addIsoDays(this.startDate, this.maxDays - 1);
      } else if (this.endDate) {
        const earliestFromEnd = addIsoDays(this.endDate, -(this.maxDays - 1));
        this.minStartDate = earliestFromEnd > this.earliestStartDate ? earliestFromEnd : this.earliestStartDate;
        this.maxStartDate = addIsoDays(this.endDate, -(this.minDays - 1));
        this.minEndDate = addIsoDays(this.earliestStartDate, this.minDays - 1);
        this.maxEndDate = "";
      } else {
        this.minStartDate = this.earliestStartDate;
        this.maxStartDate = "";
        this.minEndDate = addIsoDays(this.earliestStartDate, this.minDays - 1);
        this.maxEndDate = "";
      }
    }

    this.syncRouteAndEmit();
  }

  public setDates(next: { startDate?: string | null; endDate?: string | null }): void {
    const hasStartProp = Object.prototype.hasOwnProperty.call(next, "startDate");
    const hasEndProp = Object.prototype.hasOwnProperty.call(next, "endDate");
    this.dateNotice = "";

    let candidateStart = hasStartProp ? String(next.startDate ?? "").trim() : this.startDate;
    let candidateEnd = hasEndProp ? String(next.endDate ?? "").trim() : this.endDate;
    let globalMinEndClamped = false;
    let startMinClamped = false;

    if (candidateStart) {
      if (!isValidIsoDate(candidateStart)) {
        candidateStart = "";
      } else if (candidateStart < this.earliestStartDate) {
        candidateStart = this.earliestStartDate;
        startMinClamped = true;
      }
    }

    if (candidateEnd) {
      if (!isValidIsoDate(candidateEnd)) {
        candidateEnd = "";
      } else {
        const globalMinEnd = addIsoDays(this.earliestStartDate, this.minDays - 1);
        if (candidateEnd < globalMinEnd) {
          candidateEnd = globalMinEnd;
          globalMinEndClamped = true;
        }
      }
    }

    if (candidateStart && candidateEnd) {
      const diff = diffIsoDaysInclusive(candidateStart, candidateEnd);
      if (hasStartProp && !hasEndProp && this.endDate) {
        if (diff < this.minDays || diff > this.maxDays) {
          const savedDays =
            this.getFilledDays().length > 0 && this.tourDays >= this.minDays
              ? this.days
              : this.preservedDays;
          if (savedDays.length >= this.minDays) {
            candidateEnd = addIsoDays(candidateStart, savedDays.length - 1);
            this.dateNotice = `Kept your ${savedDays.length}-day itinerary intact — Tour End Date shifted to ${formatCompactDayDate(candidateEnd)}.`;
          } else {
            candidateEnd = "";
          }
        }
      } else if (diff < this.minDays || diff > this.maxDays) {
        const clamped = clampMultidayDates(candidateStart, candidateEnd, this.earliestStartDate, this.minDays, this.maxDays);
        candidateStart = clamped.startDate;
        candidateEnd = clamped.endDate;
        this.dateNotice =
          diff < this.minDays
            ? `Minimum multi-day hire is ${this.minDays} days — Tour End Date adjusted to ${formatCompactDayDate(candidateEnd)}.`
            : `Maximum online multi-day hire is ${this.maxDays} days — Tour End Date adjusted to ${formatCompactDayDate(candidateEnd)}.`;
      } else if (globalMinEndClamped) {
        this.dateNotice = `Minimum multi-day hire is ${this.minDays} days — Tour End Date adjusted to ${formatCompactDayDate(candidateEnd)}.`;
      }
    }

    if (startMinClamped && !this.dateNotice) {
      this.dateNotice = `Online multi-day tours require at least 24 hours notice — Start Date adjusted to ${formatCompactDayDate(candidateStart)} (or message WhatsApp for same-day availability).`;
    }

    this.applyDateState(candidateStart, candidateEnd);
  }

  public applyPreset(presetId: string): void {
    this.cancelAllDayAutocompletes();
    this.slotPinResolveSeq.clear();
    this.dateNotice = "";
    this.preservedDays = [];
    this.preservedPresetId = null;

    if (presetId === "blank") {
      this.activePresetId = "blank";
      this.days = this.days.map((d, idx) => makeEmptyDayStop(idx + 1, d.date));
      this.activeDayIndex = 0;
      this.syncRouteAndEmit();
      return;
    }

    const preset = MULTIDAY_STARTER_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;

    const baseStart =
      this.startDate && isValidIsoDate(this.startDate) && this.startDate >= this.earliestStartDate
        ? this.startDate
        : addIsoDays(this.todayColombo, 2);
    const targetEnd = addIsoDays(baseStart, preset.hubKeys.length - 1);
    const clamped = clampMultidayDates(baseStart, targetEnd, this.earliestStartDate, this.minDays, this.maxDays);
    this.startDate = clamped.startDate;
    this.endDate = clamped.endDate;
    this.minStartDate = this.earliestStartDate;
    this.maxStartDate = "";
    this.minEndDate = clamped.minEndDate;
    this.maxEndDate = clamped.maxEndDate;
    this.tourDays = clamped.tourDays;
    this.activePresetId = preset.id;

    const pickupHub = HUB_BY_KEY.get(preset.pickupHubKey || "cmb-airport") || this.defaultPickupHub;
    this.pickupStop = makeHubDayStop(0, this.startDate, pickupHub);
    this.days = preset.hubKeys.slice(0, this.tourDays).map((hubKey, idx) => {
      const date = addIsoDays(this.startDate, idx);
      const hub = HUB_BY_KEY.get(hubKey);
      return hub ? makeHubDayStop(idx + 1, date, hub) : makeEmptyDayStop(idx + 1, date);
    });
    this.activeDayIndex = 0;
    this.syncRouteAndEmit();
  }

  private isValidSlot(slotIndex: number): boolean {
    return slotIndex === PICKUP_SLOT_INDEX || (slotIndex >= 0 && slotIndex < this.tourDays);
  }

  private getSlotStop(slotIndex: number): MultidayDayStop | null {
    if (slotIndex === PICKUP_SLOT_INDEX) return this.pickupStop;
    if (slotIndex >= 0 && slotIndex < this.days.length) return this.days[slotIndex];
    return null;
  }

  private setSlotStop(slotIndex: number, nextStop: MultidayDayStop): void {
    if (slotIndex === PICKUP_SLOT_INDEX) {
      this.pickupStop = { ...nextStop, day: 0, date: this.startDate };
      return;
    }
    if (slotIndex >= 0 && slotIndex < this.days.length) {
      this.days[slotIndex] = { ...nextStop, day: slotIndex + 1, date: this.days[slotIndex].date };
    }
  }

  public focusSlot(slotIndex: number): void {
    if (!this.isValidSlot(slotIndex)) return;
    if (this.activeDayIndex === slotIndex) return;
    this.activeDayIndex = slotIndex;
    this.emitSnapshot();
  }

  public focusDay(dayIndex: number): void {
    this.focusSlot(dayIndex);
  }

  public focusPickup(): void {
    this.focusSlot(PICKUP_SLOT_INDEX);
  }

  public requestMapPickForSlot(slotIndex: number): void {
    if (!this.isValidSlot(slotIndex)) return;
    this.activeDayIndex = slotIndex;
    this.emitSnapshot();
    this.onRequestMapPickDay?.(slotIndex);
  }

  public requestMapPickForDay(dayIndex: number): void {
    this.requestMapPickForSlot(dayIndex);
  }

  public requestMapPickForPickup(): void {
    this.requestMapPickForSlot(PICKUP_SLOT_INDEX);
  }

  private bumpSlotPinSeq(slotIndex: number): number {
    const nextSeq = (this.slotPinResolveSeq.get(slotIndex) ?? 0) + 1;
    this.slotPinResolveSeq.set(slotIndex, nextSeq);
    return nextSeq;
  }

  public setSlotFromHub(slotIndex: number, hub: SriLankaHub): void {
    if (!this.isValidSlot(slotIndex)) return;
    this.cancelDayAutocomplete(slotIndex);
    this.bumpSlotPinSeq(slotIndex);
    this.daySessionTokens.delete(slotIndex);
    this.activePresetId = null;
    this.activeDayIndex = slotIndex;

    const existing = this.getSlotStop(slotIndex);
    const dayNum = slotIndex === PICKUP_SLOT_INDEX ? 0 : slotIndex + 1;
    this.setSlotStop(slotIndex, makeHubDayStop(dayNum, existing?.date || this.startDate, hub));
    this.syncRouteAndEmit();
  }

  public setDayFromHub(dayIndex: number, hub: SriLankaHub): void {
    this.setSlotFromHub(dayIndex, hub);
  }

  public setPickupFromHub(hub: SriLankaHub): void {
    this.setSlotFromHub(PICKUP_SLOT_INDEX, hub);
  }

  public setDayFromSameAsPrevious(dayIndex: number): boolean {
    if (dayIndex < 1 || dayIndex >= this.tourDays) return false;
    const prev = this.days[dayIndex - 1];
    if (!prev || prev.lat === null || prev.lng === null) return false;

    this.cancelDayAutocomplete(dayIndex);
    this.bumpSlotPinSeq(dayIndex);
    this.daySessionTokens.delete(dayIndex);
    this.activePresetId = null;
    this.activeDayIndex = dayIndex;

    const current = this.days[dayIndex];
    this.days[dayIndex] = {
      day: dayIndex + 1,
      date: current.date,
      name: prev.name,
      shortLabel: prev.shortLabel,
      placeId: prev.placeId,
      lat: prev.lat,
      lng: prev.lng,
      source: "same-as-prev"
    };
    this.syncRouteAndEmit();
    return true;
  }

  public setSlotFromMapCoords(slotIndex: number, rawLat: number, rawLng: number): void {
    if (!this.isValidSlot(slotIndex)) return;
    if (!Number.isFinite(rawLat) || !Number.isFinite(rawLng)) return;

    this.cancelDayAutocomplete(slotIndex);
    const pinSeq = this.bumpSlotPinSeq(slotIndex);
    this.daySessionTokens.delete(slotIndex);
    this.activePresetId = null;
    this.activeDayIndex = slotIndex;

    const { lat, lng } = clampToSriLankaPinBounds(rawLat, rawLng);
    const resolved = formatPinDisplayName(lat, lng, 2.0);
    const current = this.getSlotStop(slotIndex);

    this.setSlotStop(slotIndex, {
      day: slotIndex === PICKUP_SLOT_INDEX ? 0 : slotIndex + 1,
      date: current?.date || this.startDate,
      name: resolved.name,
      shortLabel: resolved.shortLabel,
      lat,
      lng,
      source: "map-pin"
    });
    this.syncRouteAndEmit();

    // Reverse-geocode custom pins >2 km from preset hubs so invoices & driver briefs show real town/hotel names
    if (!resolved.matchedHub) {
      void this.resolveMapPinLabel(slotIndex, pinSeq, lat, lng);
    }
  }

  private async resolveMapPinLabel(
    slotIndex: number,
    pinSeq: number,
    lat: number,
    lng: number
  ): Promise<void> {
    try {
      const res = await this.fetcher("/api/places-nearby", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lat, lng })
      });
      if (!res || !res.ok) return;
      const data = await res.json().catch(() => null);
      const resolvedName = String(data?.name || "").replace(/\s+/g, " ").trim();
      if (!resolvedName || /^Map Pin\s*\(/i.test(resolvedName)) return;
      if (this.slotPinResolveSeq.get(slotIndex) !== pinSeq) return;
      const latestStop = this.getSlotStop(slotIndex);
      if (
        !latestStop ||
        latestStop.source !== "map-pin" ||
        latestStop.lat === null ||
        latestStop.lng === null ||
        !coordsEqualAtPrecision({ lat: latestStop.lat, lng: latestStop.lng }, { lat, lng }, 4)
      ) {
        return;
      }
      this.setSlotStop(slotIndex, {
        ...latestStop,
        name: resolvedName.slice(0, 140),
        shortLabel: compactShortLabel(resolvedName),
        placeId: typeof data?.placeId === "string" && data.placeId ? data.placeId : latestStop.placeId
      });
      this.emitSnapshot();
    } catch {
      // Non-blocking: keep coordinate fallback label on offline/network failure
    }
  }

  public setDayFromMapCoords(dayIndex: number, rawLat: number, rawLng: number): void {
    this.setSlotFromMapCoords(dayIndex, rawLat, rawLng);
  }

  public setPickupFromMapCoords(rawLat: number, rawLng: number): void {
    this.setSlotFromMapCoords(PICKUP_SLOT_INDEX, rawLat, rawLng);
  }

  public clearSlot(slotIndex: number): void {
    if (!this.isValidSlot(slotIndex)) return;
    this.cancelDayAutocomplete(slotIndex);
    this.bumpSlotPinSeq(slotIndex);
    this.daySessionTokens.delete(slotIndex);
    this.activePresetId = null;
    this.activeDayIndex = slotIndex;
    const current = this.getSlotStop(slotIndex);
    this.setSlotStop(
      slotIndex,
      makeEmptyDayStop(slotIndex === PICKUP_SLOT_INDEX ? 0 : slotIndex + 1, current?.date || this.startDate)
    );
    this.syncRouteAndEmit();
  }

  public clearDay(dayIndex: number): void {
    this.clearSlot(dayIndex);
  }

  public clearPickup(): void {
    this.clearSlot(PICKUP_SLOT_INDEX);
  }

  public updateSlotQueryText(slotIndex: number, rawValue: string): void {
    if (!this.isValidSlot(slotIndex)) return;
    const current = this.getSlotStop(slotIndex);
    if (!current) return;
    const trimmed = rawValue.trim();

    if (current.lat !== null && current.lng !== null && trimmed === current.name.trim()) {
      return;
    }

    this.bumpSlotPinSeq(slotIndex);
    this.activePresetId = null;
    const hadCoords = current.lat !== null || current.lng !== null;
    this.setSlotStop(slotIndex, {
      day: slotIndex === PICKUP_SLOT_INDEX ? 0 : slotIndex + 1,
      date: current.date,
      name: rawValue,
      shortLabel: trimmed ? compactShortLabel(trimmed) : "",
      lat: null,
      lng: null,
      source: "empty"
    });

    if (hadCoords) {
      this.syncRouteAndEmit();
    } else {
      this.emitSnapshot();
    }
  }

  public updateDayQueryText(dayIndex: number, rawValue: string): void {
    this.updateSlotQueryText(dayIndex, rawValue);
  }

  public updatePickupQueryText(rawValue: string): void {
    this.updateSlotQueryText(PICKUP_SLOT_INDEX, rawValue);
  }

  public searchPlacesForSlot(
    slotIndex: number,
    rawQuery: string,
    onResults: (res: MultidayPlacesSearchResult) => void
  ): void {
    if (!this.isValidSlot(slotIndex)) return;
    this.cancelDayAutocomplete(slotIndex);

    const q = rawQuery.trim();
    const localHubs = matchCuratedMultidayHubs(q, q.length === 0 ? 8 : 5);

    if (q.length < 3) {
      onResults({ localHubs, predictions: [], loading: false });
      return;
    }

    // Multi-Day allows Day 1 Pickup up to 160 km from Katunayake (Colombo, Bentota, Kandy, Galle, Sigiriya),
    // so search Sri Lanka-wide (isPickup=false) instead of 35 km CMB airport bias & Negombo re-sorting.
    const isPickupFlag = "false";
    const cacheKey = `${isPickupFlag}:${q.toLowerCase()}`;
    const cachedPredictions = getBoundedMap(this.predictionsCache, cacheKey);
    if (cachedPredictions !== undefined) {
      this.apiCallStats.placesCacheHits += 1;
      onResults({
        localHubs,
        predictions: cachedPredictions,
        loading: false,
        fromCache: true
      });
      return;
    }

    onResults({ localHubs, predictions: [], loading: true });

    const seq = (this.daySearchSeq.get(slotIndex) ?? 0) + 1;
    this.daySearchSeq.set(slotIndex, seq);

    const timer = setTimeout(async () => {
      this.dayDebounceTimers.delete(slotIndex);
      if (this.daySearchSeq.get(slotIndex) !== seq) return;
      if (this.getSlotStop(slotIndex)?.name.trim() !== q) return;

      const latestCached = getBoundedMap(this.predictionsCache, cacheKey);
      if (latestCached !== undefined) {
        this.apiCallStats.placesCacheHits += 1;
        onResults({
          localHubs,
          predictions: latestCached,
          loading: false,
          fromCache: true
        });
        return;
      }

      const controller = new AbortController();
      this.dayAbortControllers.set(slotIndex, controller);
      const token = this.getOrCreateDaySessionToken(slotIndex);
      this.apiCallStats.placesCalls += 1;

      try {
        const res = await this.fetcher(
          `/api/places-autocomplete?q=${encodeURIComponent(q)}&isPickup=${isPickupFlag}&sessionToken=${encodeURIComponent(token)}`,
          { signal: controller.signal }
        );
        if (controller.signal.aborted || this.daySearchSeq.get(slotIndex) !== seq) return;

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          onResults({
            localHubs,
            predictions: [],
            loading: false,
            error: data?.error || `HTTP ${res.status}`
          });
          return;
        }

        const predictions: PlacePrediction[] = Array.isArray(data?.suggestions)
          ? data.suggestions.map((s: any) => ({
              placeId: String(s?.placeId || ""),
              mainText: String(s?.mainText || s?.fullText || q),
              secondaryText: String(s?.secondaryText || ""),
              fullText: String(s?.fullText || s?.mainText || q)
            }))
          : [];

        setBoundedMap(this.predictionsCache, cacheKey, predictions, 60);
        onResults({ localHubs, predictions, loading: false });
      } catch (err: any) {
        if (err?.name === "AbortError") return;
        onResults({
          localHubs,
          predictions: [],
          loading: false,
          error: err?.message || "Network error"
        });
      } finally {
        if (this.dayAbortControllers.get(slotIndex) === controller) {
          this.dayAbortControllers.delete(slotIndex);
        }
      }
    }, 420);

    this.dayDebounceTimers.set(slotIndex, timer);
  }

  public searchPlacesForDay(
    dayIndex: number,
    rawQuery: string,
    onResults: (res: MultidayPlacesSearchResult) => void
  ): void {
    this.searchPlacesForSlot(dayIndex, rawQuery, onResults);
  }

  public searchPlacesForPickup(
    rawQuery: string,
    onResults: (res: MultidayPlacesSearchResult) => void
  ): void {
    this.searchPlacesForSlot(PICKUP_SLOT_INDEX, rawQuery, onResults);
  }

  public async selectPredictionForSlot(slotIndex: number, pred: PlacePrediction): Promise<boolean> {
    if (!this.isValidSlot(slotIndex)) return false;
    this.cancelDayAutocomplete(slotIndex);

    const placeId = String(pred.placeId || "").trim();
    const displayLabel = pred.mainText || pred.fullText;

    if (placeId) {
      const cached = getBoundedMap(this.placeDetailsCache, placeId);
      if (cached) {
        this.apiCallStats.detailsCacheHits += 1;
        this.daySessionTokens.delete(slotIndex);
        this.commitResolvedPlace(slotIndex, displayLabel, cached.lat, cached.lng, placeId);
        return true;
      }

      const sessionToken = this.daySessionTokens.get(slotIndex) || "";
      this.daySessionTokens.delete(slotIndex);
      this.apiCallStats.detailsCalls += 1;

      try {
        const tokenPart = sessionToken ? `&sessionToken=${encodeURIComponent(sessionToken)}` : "";
        const res = await this.fetcher(
          `/api/places-details?placeId=${encodeURIComponent(placeId)}${tokenPart}`
        );
        if (res.ok) {
          const data = await res.json().catch(() => null);
          if (
            data &&
            typeof data.lat === "number" &&
            typeof data.lng === "number" &&
            isWithinSriLankaBounds(data.lat, data.lng)
          ) {
            const detail: PlaceDetailsResult = {
              lat: data.lat,
              lng: data.lng,
              name: String(data.name || displayLabel),
              address: String(data.address || pred.fullText || displayLabel)
            };
            setBoundedMap(this.placeDetailsCache, placeId, detail, 80);
            this.commitResolvedPlace(slotIndex, displayLabel, detail.lat, detail.lng, placeId);
            return true;
          }
        }
      } catch {
        // Fallback to curated local hub match below
      }
    }

    const fallbackHub = matchExactCuratedHub(pred.mainText) || matchExactCuratedHub(pred.fullText);
    if (fallbackHub) {
      this.setSlotFromHub(slotIndex, fallbackHub);
      return true;
    }

    return false;
  }

  public selectPredictionForDay(dayIndex: number, pred: PlacePrediction): Promise<boolean> {
    return this.selectPredictionForSlot(dayIndex, pred);
  }

  public selectPredictionForPickup(pred: PlacePrediction): Promise<boolean> {
    return this.selectPredictionForSlot(PICKUP_SLOT_INDEX, pred);
  }

  public destroy(): void {
    this.cancelAllDayAutocompletes();
    this.cancelPendingRoute();
  }

  private commitResolvedPlace(
    slotIndex: number,
    name: string,
    lat: number,
    lng: number,
    placeId?: string
  ): void {
    this.bumpSlotPinSeq(slotIndex);
    this.activePresetId = null;
    this.activeDayIndex = slotIndex;
    const current = this.getSlotStop(slotIndex);
    this.setSlotStop(slotIndex, {
      day: slotIndex === PICKUP_SLOT_INDEX ? 0 : slotIndex + 1,
      date: current?.date || this.startDate,
      name,
      shortLabel: compactShortLabel(name),
      placeId,
      lat,
      lng,
      source: "places"
    });
    this.syncRouteAndEmit();
  }

  private getOrCreateDaySessionToken(dayIndex: number): string {
    const existing = this.daySessionTokens.get(dayIndex);
    if (existing) return existing;
    const next = createUuid();
    this.daySessionTokens.set(dayIndex, next);
    return next;
  }

  private cancelDayAutocomplete(dayIndex: number): void {
    const timer = this.dayDebounceTimers.get(dayIndex);
    if (timer !== undefined) {
      clearTimeout(timer);
      this.dayDebounceTimers.delete(dayIndex);
    }
    const controller = this.dayAbortControllers.get(dayIndex);
    if (controller) {
      controller.abort();
      this.dayAbortControllers.delete(dayIndex);
    }
    this.daySearchSeq.set(dayIndex, (this.daySearchSeq.get(dayIndex) ?? 0) + 1);
  }

  private cancelAllDayAutocompletes(): void {
    for (const dayIdx of Array.from(this.dayDebounceTimers.keys())) {
      this.cancelDayAutocomplete(dayIdx);
    }
    for (const dayIdx of Array.from(this.dayAbortControllers.keys())) {
      this.cancelDayAutocomplete(dayIdx);
    }
  }

  private resolveRouteWaiters(): void {
    if (this.routePendingWaiters.length === 0) return;
    const waiters = this.routePendingWaiters.splice(0);
    for (const resolve of waiters) {
      resolve();
    }
  }

  private cancelPendingRoute(): void {
    if (this.routeDebounceTimer !== null) {
      clearTimeout(this.routeDebounceTimer);
      this.routeDebounceTimer = null;
    }
    this.routeFlushFn = null;
    if (this.routeAbortController) {
      this.routeAbortController.abort();
      this.routeAbortController = null;
    }
    this.resolveRouteWaiters();
  }

  public waitForPendingRoute(timeoutMs = 8000): Promise<void> {
    if (this.routeFlushFn) {
      this.routeFlushFn();
    }
    if (this.routeDebounceTimer === null && !this.routeAbortController) {
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(() => {
        const idx = this.routePendingWaiters.indexOf(finish);
        if (idx >= 0) this.routePendingWaiters.splice(idx, 1);
        finish();
      }, Math.max(250, timeoutMs));
      this.routePendingWaiters.push(finish);
    });
  }

  private getFilledDays(): Array<MultidayDayStop & { lat: number; lng: number }> {
    return this.days.filter(
      (d): d is MultidayDayStop & { lat: number; lng: number } =>
        typeof d.lat === "number" &&
        typeof d.lng === "number" &&
        Number.isFinite(d.lat) &&
        Number.isFinite(d.lng)
    );
  }

  private getFilledPickup(): (MultidayDayStop & { lat: number; lng: number }) | null {
    if (
      typeof this.pickupStop.lat === "number" &&
      typeof this.pickupStop.lng === "number" &&
      Number.isFinite(this.pickupStop.lat) &&
      Number.isFinite(this.pickupStop.lng)
    ) {
      return {
        ...this.pickupStop,
        day: 0,
        date: this.startDate,
        lat: this.pickupStop.lat,
        lng: this.pickupStop.lng
      };
    }
    return null;
  }

  private getRouteWaypoints(): Array<MultidayDayStop & { lat: number; lng: number }> {
    const filledPickup = this.getFilledPickup();
    const filledDays = this.getFilledDays();
    return filledPickup ? [filledPickup, ...filledDays] : filledDays;
  }

  private buildFallbackMetrics(
    _routeWaypoints: Array<MultidayDayStop & { lat: number; lng: number }>,
    collapsed: Array<{ lat: number; lng: number }>
  ): CachedRouteEntry {
    const legs: Array<{ distanceKm: number; durationMins: number }> = [];
    let totalKm = 0;
    let totalMins = 0;

    for (let i = 1; i < collapsed.length; i++) {
      const km = haversineRoadKm(collapsed[i - 1], collapsed[i]);
      const mins = km > 0 ? Math.max(20, Math.round((km / 48) * 60)) : 0;
      legs.push({ distanceKm: km, durationMins: mins });
      totalKm += km;
      totalMins += mins;
    }

    // Never emit fake straight-line map polylines — keep coordinates empty until real roads load
    return {
      distanceKm: totalKm,
      durationMins: totalMins,
      provider: "haversine-preview",
      coordinates: [],
      legs,
      collapsedStopCount: collapsed.length,
      isRoadPolyline: false
    };
  }

  private mapDayLegs(
    routeWaypoints: Array<MultidayDayStop & { lat: number; lng: number }>,
    collapsedLegs: Array<{ distanceKm: number; durationMins: number }>
  ): {
    dayLegs: Array<MultidayLegMetric | null>;
    nextLegCursor: number;
  } {
    const byDayIndex: Array<MultidayLegMetric | null> = Array.from({ length: this.tourDays }, () => null);
    let collapsedLegCursor = 0;

    for (let i = 1; i < routeWaypoints.length; i++) {
      const prev = routeWaypoints[i - 1];
      const curr = routeWaypoints[i];
      if (curr.day < 1) continue;
      const targetIdx = curr.day - 1;
      if (coordsEqualAtPrecision(prev, curr, 4)) {
        byDayIndex[targetIdx] = {
          distanceKm: 0,
          durationMins: 0,
          fromDay: prev.day,
          toDay: curr.day,
          sameBase: true
        };
      } else {
        const leg = collapsedLegs[collapsedLegCursor];
        collapsedLegCursor += 1;
        if (leg) {
          byDayIndex[targetIdx] = {
            distanceKm: leg.distanceKm,
            durationMins: leg.durationMins,
            fromDay: prev.day,
            toDay: curr.day,
            sameBase: false
          };
        } else {
          const km = haversineRoadKm(prev, curr);
          const mins = km > 0 ? Math.max(20, Math.round((km / 48) * 60)) : 0;
          byDayIndex[targetIdx] = {
            distanceKm: km,
            durationMins: mins,
            fromDay: prev.day,
            toDay: curr.day,
            sameBase: false
          };
        }
      }
    }

    return { dayLegs: byDayIndex, nextLegCursor: collapsedLegCursor };
  }

  private applyRouteEntry(
    routeKey: string,
    entry: CachedRouteEntry,
    routeWaypoints: Array<MultidayDayStop & { lat: number; lng: number }>,
    opts: {
      isEstimated?: boolean;
      cacheHit?: boolean;
      appendedReturn?: boolean;
      roundTripClosed?: boolean;
      routeError?: string;
    } = {}
  ): void {
    const { dayLegs, nextLegCursor } = this.mapDayLegs(routeWaypoints, entry.legs);
    let returnLeg: MultidayLegMetric | null = null;
    if (opts.appendedReturn && routeWaypoints.length >= 2) {
      const first = routeWaypoints[0];
      const last = routeWaypoints[routeWaypoints.length - 1];
      const rawReturn = entry.legs[nextLegCursor];
      if (rawReturn) {
        returnLeg = {
          distanceKm: rawReturn.distanceKm,
          durationMins: rawReturn.durationMins,
          fromDay: last.day,
          toDay: first.day,
          sameBase: false
        };
      } else {
        const km = haversineRoadKm(last, first);
        returnLeg = {
          distanceKm: km,
          durationMins: km > 0 ? Math.max(20, Math.round((km / 48) * 60)) : 0,
          fromDay: last.day,
          toDay: first.day,
          sameBase: false
        };
      }
    }

    this.currentRoute = {
      routeKey,
      distanceKm: entry.distanceKm,
      durationMins: entry.durationMins,
      provider: entry.provider,
      coordinates: entry.coordinates,
      legs: entry.legs,
      dayLegs,
      returnLeg,
      roundTripClosed: Boolean(opts.roundTripClosed),
      isRoadPolyline: entry.isRoadPolyline,
      collapsedStopCount: entry.collapsedStopCount,
      apiCallsMade: this.apiCallStats.routesCalls,
      isEstimated: opts.isEstimated,
      cacheHit: opts.cacheHit,
      routeError: opts.routeError
    };
  }

  private syncRouteAndEmit(): void {
    const filledDays = this.getFilledDays();
    const routeWaypoints = this.getRouteWaypoints();
    const first = routeWaypoints[0];
    const last = routeWaypoints[routeWaypoints.length - 1];
    const canCloseLoop = filledDays.length >= 2 && routeWaypoints.length >= 2;
    const alreadyReturnsToStart = canCloseLoop && coordsEqualAtPrecision(first, last, 4);
    const appendedReturn = this.includeRoundTripReturn && canCloseLoop && !alreadyReturnsToStart;
    const roundTripClosed = canCloseLoop && (alreadyReturnsToStart || appendedReturn);

    const routeStops: Array<{ lat: number; lng: number }> = routeWaypoints.map((d) => ({
      lat: d.lat,
      lng: d.lng
    }));
    if (appendedReturn) {
      routeStops.push({ lat: first.lat, lng: first.lng });
    }

    const collapsed = collapseConsecutiveStops(routeStops, 4);

    if (routeWaypoints.length === 0) {
      this.cancelPendingRoute();
      this.activeRouteSignature = "";
      this.currentRoute = null;
      this.emitSnapshot();
      return;
    }

    const signature = buildStopsSignature(collapsed, 4);

    if (collapsed.length < 2) {
      this.cancelPendingRoute();
      this.activeRouteSignature = signature;
      const entry: CachedRouteEntry = {
        distanceKm: 0,
        durationMins: 0,
        provider: filledDays.length >= 2 ? "same-base-local" : "single-stop",
        coordinates: [],
        legs: [],
        collapsedStopCount: collapsed.length,
        isRoadPolyline: false
      };
      this.applyRouteEntry(signature, entry, routeWaypoints, {
        isEstimated: false,
        appendedReturn: false,
        roundTripClosed: filledDays.length >= 2
      });
      this.emitSnapshot();
      return;
    }

    const cached = getBoundedMap(this.routeCache, signature);
    if (cached) {
      this.cancelPendingRoute();
      if (this.activeRouteSignature !== signature) {
        this.apiCallStats.routesCacheHits += 1;
      }
      this.activeRouteSignature = signature;
      this.applyRouteEntry(signature, cached, routeWaypoints, {
        isEstimated: false,
        cacheHit: true,
        appendedReturn,
        roundTripClosed
      });
      this.emitSnapshot();
      return;
    }

    // Immediate numeric estimate while debounced Google/OSRM road geometry loads (no straight-line map polyline)
    this.activeRouteSignature = signature;
    const previewEntry = this.buildFallbackMetrics(routeWaypoints, collapsed);
    this.applyRouteEntry(signature, previewEntry, routeWaypoints, {
      isEstimated: true,
      appendedReturn,
      roundTripClosed
    });
    this.emitSnapshot();

    if (!this.isActivated) {
      return;
    }

    this.cancelPendingRoute();
    const reqSeq = ++this.routeRequestSeq;

    const runRouteFetch = async () => {
      if (this.activeRouteSignature !== signature || reqSeq !== this.routeRequestSeq) {
        if (this.routeDebounceTimer === null && !this.routeAbortController) {
          this.resolveRouteWaiters();
        }
        return;
      }

      const recheckCached = getBoundedMap(this.routeCache, signature);
      if (recheckCached) {
        this.apiCallStats.routesCacheHits += 1;
        this.applyRouteEntry(signature, recheckCached, this.getRouteWaypoints(), {
          isEstimated: false,
          cacheHit: true,
          appendedReturn,
          roundTripClosed
        });
        this.emitSnapshot();
        if (this.routeDebounceTimer === null && !this.routeAbortController) {
          this.resolveRouteWaiters();
        }
        return;
      }

      const controller = new AbortController();
      this.routeAbortController = controller;
      this.apiCallStats.routesCalls += 1;

      try {
        const res = await this.fetcher("/api/route-directions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ stops: collapsed }),
          signal: controller.signal
        });
        if (controller.signal.aborted || reqSeq !== this.routeRequestSeq) return;

        const data = await res.json().catch(() => null);
        if (
          !res.ok ||
          !data ||
          typeof data.distanceKm !== "number" ||
          !Array.isArray(data.coordinates) ||
          data.coordinates.length < 2
        ) {
          this.applyRouteEntry(signature, previewEntry, this.getRouteWaypoints(), {
            isEstimated: true,
            appendedReturn,
            roundTripClosed,
            routeError: data?.error || `Road route unavailable (HTTP ${res.status})`
          });
          this.emitSnapshot();
          return;
        }

        const resolvedEntry: CachedRouteEntry = {
          distanceKm: Math.max(0, Math.round(data.distanceKm)),
          durationMins: Math.max(0, Math.round(Number(data.durationMins) || 0)),
          provider: String(data.provider || "google-routes-v2"),
          coordinates: data.coordinates,
          legs: Array.isArray(data.legs)
            ? data.legs.map((l: any) => ({
                distanceKm: Math.max(0, Math.round(Number(l?.distanceKm) || 0)),
                durationMins: Math.max(0, Math.round(Number(l?.durationMins) || 0))
              }))
            : previewEntry.legs,
          collapsedStopCount: Number(data.collapsedStopCount) || collapsed.length,
          isRoadPolyline: true
        };

        setBoundedMap(this.routeCache, signature, resolvedEntry, 40);

        if (this.activeRouteSignature === signature) {
          this.applyRouteEntry(signature, resolvedEntry, this.getRouteWaypoints(), {
            isEstimated: false,
            cacheHit: String(data.cacheStatus || "").toUpperCase() === "HIT",
            appendedReturn,
            roundTripClosed
          });
          this.emitSnapshot();
        }
      } catch (err: any) {
        if (err?.name === "AbortError") return;
        this.applyRouteEntry(signature, previewEntry, this.getRouteWaypoints(), {
          isEstimated: true,
          appendedReturn,
          roundTripClosed,
          routeError: err?.message || "Could not load road route"
        });
        this.emitSnapshot();
      } finally {
        if (this.routeAbortController === controller) {
          this.routeAbortController = null;
        }
        if (this.routeDebounceTimer === null && !this.routeAbortController) {
          this.resolveRouteWaiters();
        }
      }
    };

    this.routeFlushFn = () => {
      if (this.routeDebounceTimer !== null) {
        clearTimeout(this.routeDebounceTimer);
        this.routeDebounceTimer = null;
        this.routeFlushFn = null;
        void runRouteFetch();
      }
    };

    this.routeDebounceTimer = setTimeout(() => {
      this.routeDebounceTimer = null;
      this.routeFlushFn = null;
      void runRouteFetch();
    }, 500);
  }

  private emitSnapshot(): void {
    this.onStateChange(this.getSnapshot());
  }
}
