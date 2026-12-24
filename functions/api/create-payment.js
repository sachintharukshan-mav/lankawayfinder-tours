/**
 * Cloudflare Pages Function: POST /api/create-payment
 * - Validates customer fields, coordinates, vehicle rates, and trip pricing server-side
 * - Initializes D1 schema once per isolate and fails closed (HTTP 503) if booking insert fails
 * - Creates a Dialog Genie Business IPG session with compact signed `redirectUrl`
 * - Falls back to Sandbox/Direct Voucher mode via in-process dispatch when GENIE_API_KEY is unset
 */

import { getBookingTokenSecret, signBookingToken } from "./_lib/booking-token.js";
import {
  dispatchConfirmedBookingNotifications,
  getGenieBaseHost,
  isValidEmail
} from "./_lib/dispatch.js";
import { resolveUsdToLkrRate } from "./_lib/exchange-rate.js";
import {
  buildCorsHeaders,
  buildMultiStopRouteCacheKey,
  collapseConsecutiveStops,
  computeGoogleMultiStopRoute,
  evaluateRequestCors,
  getGoogleMapsApiKey,
  normalizeCoord,
  readGoogleMapsCache,
  withGoogleMapsCache
} from "./_lib/google-maps.js";

const MULTIDAY_INCLUDED_KM_PER_DAY = 110;
const MULTIDAY_BASE_ZONE_MAX_ROAD_KM = 160;
const MULTIDAY_SHORT_ONEWAY_MAX_ROAD_KM = 120;
const MULTIDAY_SHORT_ONEWAY_MIN_DAYS = 5;
const MULTIDAY_BASE_ZONE_COMBINED_MAX_KM = 180;
const MULTIDAY_MAX_AVG_KM_PER_DAY = 250;
const MULTIDAY_MIN_LEAD_HOURS = 24;
const TRANSFER_NEAR_MIN_LEAD_HOURS = 2;
const TRANSFER_REMOTE_MIN_LEAD_HOURS = 4;
const MAX_ADVANCE_BOOKING_DAYS = 365;
const TRANSFER_LONG_HAUL_BREAK_KM = 200;
const TRANSFER_HILL_COUNTRY_MIN_MINS = 240;
const CMB_LAT = 7.1808;
const CMB_LNG = 79.8841;

const SRI_LANKA_BOUNDS = {
  minLat: 5.7,
  maxLat: 10.1,
  minLng: 79.3,
  maxLng: 82.1
};

const VEHICLE_RATES = {
  compact: {
    label: "Economy Compact Car",
    baseTransferUsd: 18,
    perKmUsd: 0.37,
    longHaulPerKmUsd: 0.5,
    hillCountryBufferUsd: 10,
    dailyMultiDayUsd: 60,
    extraKmUsd: 0.35,
    maxPax: 2,
    maxBags: 2
  },
  sedan: {
    label: "Comfort Hybrid Sedan",
    baseTransferUsd: 20,
    perKmUsd: 0.42,
    longHaulPerKmUsd: 0.56,
    hillCountryBufferUsd: 12,
    dailyMultiDayUsd: 80,
    extraKmUsd: 0.4,
    maxPax: 3,
    maxBags: 3
  },
  minivan: {
    label: "Executive KDH Mini-Van",
    baseTransferUsd: 25,
    perKmUsd: 0.46,
    longHaulPerKmUsd: 0.6,
    hillCountryBufferUsd: 15,
    dailyMultiDayUsd: 115,
    extraKmUsd: 0.5,
    maxPax: 6,
    maxBags: 6
  },
  hiace: {
    label: "Grand High-Roof KDH Van",
    baseTransferUsd: 31,
    perKmUsd: 0.52,
    longHaulPerKmUsd: 0.66,
    hillCountryBufferUsd: 18,
    dailyMultiDayUsd: 130,
    extraKmUsd: 0.55,
    maxPax: 9,
    maxBags: 10
  }
};

function calculateTransferFareUsd(vSpec, distanceKm, durationMins = 0) {
  const band1Km = Math.min(distanceKm, TRANSFER_LONG_HAUL_BREAK_KM);
  const band2Km = Math.max(0, distanceKm - TRANSFER_LONG_HAUL_BREAK_KM);
  const hillBuffer =
    distanceKm <= TRANSFER_LONG_HAUL_BREAK_KM && durationMins >= TRANSFER_HILL_COUNTRY_MIN_MINS
      ? (vSpec.hillCountryBufferUsd || 0)
      : 0;
  return Math.round(
    vSpec.baseTransferUsd + band1Km * vSpec.perKmUsd + band2Km * vSpec.longHaulPerKmUsd + hillBuffer
  );
}

const ALLOWED_AIRPORT_HUBS = {
  "cmb-airport": { label: "Bandaranaike Int'l Airport (CMB) — Katunayake", lat: 7.1808, lng: 79.8841 },
  negombo: { label: "Negombo Beach Resort Zone (~11 km from CMB)", lat: 7.2008, lng: 79.8737 },
  katunayake: { label: "Katunayake Airport Transit Hotels (~3 km from CMB)", lat: 7.1695, lng: 79.8884 },
  waikkal: { label: "Waikkal / Kochchikade Hotels (~18 km from CMB)", lat: 7.2845, lng: 79.8452 },
  "ja-ela": { label: "Ja-Ela / Seeduwa Highway Corridor (~10 km from CMB)", lat: 7.0793, lng: 79.8919 }
};

const CANONICAL_CMB_CORRIDORS = [
  { key: "sigiriya", lat: 7.9570, lng: 80.7603, km: 148, mins: 195 },
  { key: "kandy", lat: 7.2906, lng: 80.6337, km: 114, mins: 165 },
  { key: "ella", lat: 6.8667, lng: 81.0466, km: 208, mins: 315 },
  { key: "galle", lat: 6.0269, lng: 80.2170, km: 152, mins: 130 },
  { key: "mirissa", lat: 5.9483, lng: 80.4716, km: 178, mins: 150 },
  { key: "bentota", lat: 6.4213, lng: 79.9951, km: 108, mins: 95 },
  { key: "yala", lat: 6.2792, lng: 81.2877, km: 288, mins: 245 },
  { key: "udawalawe", lat: 6.4746, lng: 80.8987, km: 225, mins: 215 },
  { key: "colombo-city", lat: 6.9271, lng: 79.8612, km: 34, mins: 40 },
  { key: "negombo", lat: 7.2008, lng: 79.8737, km: 14, mins: 22 }
];

const REQUIRED_MIGRATION_COLUMNS = [
  { name: "is_round_trip", sql: "ALTER TABLE bookings ADD COLUMN is_round_trip INTEGER DEFAULT 0" },
  { name: "return_date", sql: "ALTER TABLE bookings ADD COLUMN return_date TEXT" },
  { name: "return_time", sql: "ALTER TABLE bookings ADD COLUMN return_time TEXT" },
  { name: "flight_number", sql: "ALTER TABLE bookings ADD COLUMN flight_number TEXT" },
  { name: "dropoff_detail", sql: "ALTER TABLE bookings ADD COLUMN dropoff_detail TEXT" },
  { name: "email_sent_at", sql: "ALTER TABLE bookings ADD COLUMN email_sent_at TEXT" }
];

// Isolate-level cache keyed by D1 binding so schema init runs at most once per Worker cold start
const schemaReadyByDb = new WeakMap();

function jsonResponse(data, status = 200, allowedOrigin = null) {
  return new Response(JSON.stringify(data), {
    status,
    headers: buildCorsHeaders(allowedOrigin, {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex, nofollow"
    })
  });
}

function jsonError(error, status = 400, allowedOrigin = null) {
  return jsonResponse({ ok: false, error }, status, allowedOrigin);
}

function formatDuration(mins) {
  const clean = Math.max(15, Math.round(mins));
  const h = Math.floor(clean / 60);
  const m = clean % 60;
  if (h === 0) return `${m} mins`;
  return m > 0 ? `${h} hrs ${m} mins` : `${h} hrs`;
}

function isPresent(val) {
  return val !== undefined && val !== null && String(val).trim() !== "";
}

function parseBoolean(val) {
  if (typeof val === "boolean") return val;
  if (typeof val === "number") return val !== 0;
  const s = String(val || "").trim().toLowerCase();
  return s === "true" || s === "1" || s === "yes" || s === "on";
}

function isValidIsoDate(dateStr) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function addIsoDays(isoDate, offsetDays) {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + offsetDays)).toISOString().slice(0, 10);
}

function diffIsoDaysInclusive(startIso, endIso) {
  const [sy, sm, sd] = startIso.split("-").map(Number);
  const [ey, em, ed] = endIso.split("-").map(Number);
  return Math.round((Date.UTC(ey, em - 1, ed) - Date.UTC(sy, sm - 1, sd)) / 86400000) + 1;
}

function formatMultidayWaypointLabel(tourDays, stops, includeRoundTripReturn = false, pickupStop = null) {
  const waypoints = [
    ...(pickupStop && typeof pickupStop === "object" ? [pickupStop] : []),
    ...(Array.isArray(stops) ? stops : [])
  ];
  if (waypoints.length === 0) {
    return "Custom Multi-Day Circuit Stops Included";
  }
  const chain = [];
  for (const stop of waypoints) {
    const label = String(stop.shortLabel || stop.name || "").replace(/\s+/g, " ").trim();
    if (!label) continue;
    const prev = chain[chain.length - 1];
    if (!prev || prev.toLowerCase() !== label.toLowerCase()) {
      chain.push(label);
    }
  }
  if (chain.length === 0) {
    return "Custom Multi-Day Circuit Stops Included";
  }
  let suffix = "";
  if (includeRoundTripReturn && chain.length >= 2) {
    const first = chain[0];
    const last = chain[chain.length - 1];
    if (first.toLowerCase() !== last.toLowerCase()) {
      chain.push(first);
    }
    suffix = " (Round Trip)";
  }
  const formatted = `${tourDays}-Day Circuit${suffix}: ${chain.join(" -> ")}`;
  if (formatted.length <= 220) return formatted;
  return `${formatted.slice(0, 217).trimEnd()}...`;
}

function formatMultidaySpecialNotes(
  pickupDate,
  endDate,
  tourDays,
  stops,
  rawUserNotes,
  includeRoundTripReturn = false,
  mileageSummary = null,
  pickupStop = null,
  logistics = null
) {
  const cleanNotes = String(rawUserNotes || "").trim();
  if (!Array.isArray(stops) || stops.length === 0) {
    return cleanNotes.slice(0, 2000);
  }
  const pickupTimeStr = logistics?.pickupTime ? ` at ${logistics.pickupTime}` : "";
  const header = `[Multi-Day Itinerary: ${pickupDate} to ${endDate} (${tourDays} Days)]`;
  const dayLines = [];
  if (pickupStop && typeof pickupStop === "object" && pickupStop.name) {
    dayLines.push(`Day 1 Pickup (${pickupDate}${pickupTimeStr}): ${pickupStop.name}`);
  } else if (pickupTimeStr) {
    dayLines.push(`Day 1 Pickup Time (${pickupDate}): ${logistics.pickupTime}`);
  }
  for (const s of stops) {
    dayLines.push(`Day ${s.day} (${s.date}): ${s.name}`);
  }
  const returnAnchor = pickupStop && typeof pickupStop === "object" && pickupStop.name ? pickupStop : stops[0];
  if (includeRoundTripReturn && stops.length >= 2 && returnAnchor) {
    const last = stops[stops.length - 1];
    const sameEnd =
      Math.abs(Number(returnAnchor.lat) - Number(last.lat)) < 1e-4 &&
      Math.abs(Number(returnAnchor.lng) - Number(last.lng)) < 1e-4;
    if (!sameEnd) {
      const returnLabel = pickupStop ? "Day 1 Pickup" : "Day 1 Base";
      dayLines.push(`Return (${endDate} End of Tour): Back to ${returnLabel} (${returnAnchor.name}) [Round Trip]`);
    }
  }
  if (logistics && typeof logistics === "object") {
    if (logistics.returnTime) {
      dayLines.push(`Final-Day Target Time (${endDate}): ${logistics.returnTime}`);
    }
    const bagSeatParts = [];
    if (logistics.luggageCount !== null && logistics.luggageCount !== undefined) {
      const nBags = Number(logistics.luggageCount);
      bagSeatParts.push(`${nBags} Large Suitcase${nBags === 1 ? "" : "s"}`);
    }
    if (logistics.childSeat) {
      bagSeatParts.push(`Safety Seat: ${logistics.childSeat}`);
    }
    if (bagSeatParts.length > 0) {
      dayLines.push(`Luggage & Child Seats: ${bagSeatParts.join(" • ")}`);
    }
  }
  const blocks = [header, ...dayLines];
  if (mileageSummary) {
    const { includedKm, plannedKm, excessKm, extraKmUsd } = mileageSummary;
    const prepaidKm = Math.max(includedKm, plannedKm || 0);
    const rateStr = Number(extraKmUsd || 0.4).toFixed(2);
    blocks.push(
      excessKm > 0
        ? `Verified Route: ~${plannedKm} km across ${tourDays} consecutive days (Exact ${prepaidKm} km pickup-to-dropoff odometer limit; excess beyond ${prepaidKm} km billed at $${rateStr}/km by joint Day 1 & final odometer photo).`
        : `Verified Route: ~${plannedKm} km within ${includedKm} km pooled (${tourDays} x ${MULTIDAY_INCLUDED_KM_PER_DAY} km/day, consecutive days; exact ${prepaidKm} km pickup-to-dropoff odometer limit; excess beyond ${prepaidKm} km billed at $${rateStr}/km by joint Day 1 & final odometer photo).`
    );
    blocks.push(
      `Included: Fuel (for booked route up to ${prepaidKm} km), driver's food & accommodation, tolls, and vehicle parking charges. Standard duty up to 12h/day ($5/hr or LKR 1,500/hr overtime subject to driver safety rest). Unbooked drop-offs >${MULTIDAY_BASE_ZONE_MAX_ROAD_KM} km from Katunayake require dispatch approval and incur odometer excess plus return-to-Katunayake km at $${rateStr}/km. Driver name, WhatsApp & car photo sent at least 24h before departure. Hotels, tickets & safaris excluded.`
    );
  } else {
    blocks.push(
      `Included: Fuel (for booked route up to ${tourDays * MULTIDAY_INCLUDED_KM_PER_DAY} km), driver's food & accommodation, tolls, and vehicle parking charges. Standard duty up to 12h/day ($5/hr or LKR 1,500/hr overtime subject to driver safety rest). Unbooked drop-offs >${MULTIDAY_BASE_ZONE_MAX_ROAD_KM} km from Katunayake require dispatch approval and incur odometer excess plus return-to-Katunayake km. Driver name, WhatsApp & car photo sent at least 24h before departure. Hotels, tickets & safaris excluded.`
    );
  }
  const MAX_SPECIAL_NOTES_CHARS = 4000;
  const baseText = blocks.join("\n");
  let noteLine = "";
  if (cleanNotes && !cleanNotes.startsWith("[Multi-Day Itinerary")) {
    noteLine = `Passenger Notes: ${cleanNotes}`;
  } else if (cleanNotes) {
    const markerIdx = cleanNotes.indexOf("Passenger Notes:");
    if (markerIdx !== -1) {
      noteLine = cleanNotes.slice(markerIdx);
    }
  }
  if (!noteLine) {
    return baseText.slice(0, MAX_SPECIAL_NOTES_CHARS);
  }
  const remaining = MAX_SPECIAL_NOTES_CHARS - baseText.length - 1;
  if (remaining <= 0) {
    return baseText.slice(0, MAX_SPECIAL_NOTES_CHARS);
  }
  return `${baseText}\n${noteLine.slice(0, remaining)}`;
}

function parseTimeMinutes(timeStr) {
  const m = String(timeStr || "").trim().match(/^([01]\d|2[0-3]):([0-5]\d)$/);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

function getColomboNow() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Colombo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).formatToParts(new Date());
  const map = {};
  for (const p of parts) map[p.type] = p.value;
  const hr = Number(map.hour === "24" ? "0" : map.hour || "0");
  const min = Number(map.minute || "0");
  return {
    todayStr: `${map.year}-${map.month}-${map.day}`,
    nowMinutes: hr * 60 + min
  };
}

function isWithinSriLankaBounds(lat, lng) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= SRI_LANKA_BOUNDS.minLat &&
    lat <= SRI_LANKA_BOUNDS.maxLat &&
    lng >= SRI_LANKA_BOUNDS.minLng &&
    lng <= SRI_LANKA_BOUNDS.maxLng
  );
}

function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function matchCanonicalCmbCorridor(oLat, oLng, dLat, dLng) {
  const aNearCmb = haversineKm(oLat, oLng, CMB_LAT, CMB_LNG) <= 3.5;
  const bNearCmb = haversineKm(dLat, dLng, CMB_LAT, CMB_LNG) <= 3.5;
  if (!aNearCmb && !bNearCmb) return null;
  for (const c of CANONICAL_CMB_CORRIDORS) {
    if (aNearCmb && haversineKm(dLat, dLng, c.lat, c.lng) <= 3.5) {
      return c;
    }
    if (bNearCmb && haversineKm(oLat, oLng, c.lat, c.lng) <= 3.5) {
      return c;
    }
  }
  return null;
}

/**
 * Resolves road km from Katunayake (CMB) for Multi-Day base-zone validation only.
 * Uses 0 upstream calls for CMB, canonical hubs, <= 45 km straight-line, and > 160 km straight-line.
 */
async function resolveMultidayRoadKmFromCmb(lat, lng, env) {
  const straightKm = haversineKm(CMB_LAT, CMB_LNG, lat, lng);
  if (straightKm <= 1.5) {
    return { roadKm: 0, exact: true };
  }
  for (const c of CANONICAL_CMB_CORRIDORS) {
    if (haversineKm(lat, lng, c.lat, c.lng) <= 4.0) {
      return { roadKm: c.km, exact: true };
    }
  }
  if (straightKm > MULTIDAY_BASE_ZONE_MAX_ROAD_KM) {
    return { roadKm: Math.ceil(straightKm), exact: false };
  }
  if (straightKm <= 45) {
    return { roadKm: Math.round(straightKm * 1.25), exact: false };
  }

  const nOLat = normalizeCoord(CMB_LAT);
  const nOLng = normalizeCoord(CMB_LNG);
  const nDLat = normalizeCoord(lat);
  const nDLng = normalizeCoord(lng);
  const cacheKey = `route-metrics:v1:${nOLat},${nOLng}->${nDLat},${nDLng}`;

  try {
    const cached = await readGoogleMapsCache(cacheKey, 604800);
    if (cached.hit && Number(cached.data?.distanceKm) > 0) {
      return { roadKm: Math.round(Number(cached.data.distanceKm)), exact: true };
    }
    const mapsApiKey = getGoogleMapsApiKey(env);
    if (mapsApiKey) {
      const { data: liveMetrics } = await withGoogleMapsCache(
        cacheKey,
        604800,
        async () => {
          const gmpRes = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-Goog-Api-Key": mapsApiKey,
              "X-Goog-FieldMask": "routes.distanceMeters,routes.duration",
              Referer: "https://www.lankawayfinder.tours/"
            },
            body: JSON.stringify({
              origin: { location: { latLng: { latitude: CMB_LAT, longitude: CMB_LNG } } },
              destination: { location: { latLng: { latitude: lat, longitude: lng } } },
              travelMode: "DRIVE",
              routingPreference: "TRAFFIC_UNAWARE"
            }),
            signal: AbortSignal.timeout(5000)
          });
          if (!gmpRes.ok) return null;
          const gmpData = await gmpRes.json().catch(() => null);
          const route = gmpData?.routes?.[0];
          const meters = Number(route?.distanceMeters);
          if (!Number.isFinite(meters) || meters <= 0) return null;
          const distanceKm = clampDistanceKm(meters / 1000);
          const durationSec = parseInt(String(route?.duration || "0").replace("s", ""), 10) || 0;
          const durationMins =
            durationSec > 0 ? Math.max(15, Math.round(durationSec / 60)) : Math.max(20, Math.round((distanceKm / 52) * 60));
          return { distanceKm, durationMins };
        },
        (val) => Boolean(val && Number(val.distanceKm) > 0)
      );
      if (liveMetrics && Number(liveMetrics.distanceKm) > 0) {
        return { roadKm: Math.round(Number(liveMetrics.distanceKm)), exact: true };
      }
    }
  } catch {
    // Fall back cleanly to calibrated road-distance estimate
  }

  return { roadKm: Math.round(straightKm * 1.28), exact: false };
}

function clampDistanceKm(km) {
  return Math.min(3500, Math.max(5, Math.round(km)));
}

function generateSixDigitCode() {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return 100000 + (buf[0] % 900000);
}

async function ensureD1Table(db) {
  if (!db) return;
  const cached = schemaReadyByDb.get(db);
  if (cached) return cached;

  const initPromise = (async () => {
    await db
      .prepare(
        `CREATE TABLE IF NOT EXISTS bookings (
          booking_id TEXT PRIMARY KEY,
          invoice_id TEXT NOT NULL,
          status TEXT NOT NULL,
          payment_plan TEXT NOT NULL,
          trip_mode TEXT NOT NULL,
          origin_name TEXT NOT NULL,
          dest_name TEXT NOT NULL,
          waypoint_label TEXT,
          tour_days INTEGER,
          vehicle_tier TEXT NOT NULL,
          vehicle_label TEXT NOT NULL,
          distance_km INTEGER,
          duration_text TEXT,
          total_usd INTEGER NOT NULL,
          total_lkr INTEGER NOT NULL,
          charge_usd INTEGER NOT NULL,
          charge_lkr INTEGER NOT NULL,
          customer_name TEXT NOT NULL,
          customer_email TEXT NOT NULL,
          customer_phone TEXT NOT NULL,
          pickup_date TEXT NOT NULL,
          pickup_time TEXT NOT NULL,
          is_round_trip INTEGER DEFAULT 0,
          return_date TEXT,
          return_time TEXT,
          flight_number TEXT,
          flight_or_hotel TEXT,
          dropoff_detail TEXT,
          passengers_summary TEXT,
          special_notes TEXT,
          genie_transaction_id TEXT,
          email_sent_at TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )`
      )
      .run();

    const tableInfo = await db.prepare("PRAGMA table_info(bookings)").all().catch(() => null);
    const existingColumns = new Set((tableInfo?.results || []).map((col) => col.name));
    if (existingColumns.size > 0) {
      for (const col of REQUIRED_MIGRATION_COLUMNS) {
        if (!existingColumns.has(col.name)) {
          await db.prepare(col.sql).run();
        }
      }
    }
  })().catch((err) => {
    schemaReadyByDb.delete(db);
    throw err;
  });

  schemaReadyByDb.set(db, initPromise);
  return initPromise;
}

/**
 * Computes driving distance (km) and duration (minutes) server-side via Google Routes v2
 * or OSRM, returning null if both external services fail or time out.
 */
async function fetchServerRouteMetrics(oLat, oLng, dLat, dLng, env) {
  const nOLat = normalizeCoord(oLat);
  const nOLng = normalizeCoord(oLng);
  const nDLat = normalizeCoord(dLat);
  const nDLng = normalizeCoord(dLng);
  const CACHE_TTL_SECONDS = 604800; // 7 days (<= 30-day Google Maps ToS limit)

  // Reuse route metrics already computed & cached by /api/route-directions when available.
  const cachedRoute = await readGoogleMapsCache(
    `routes:v1:${nOLat},${nOLng}->${nDLat},${nDLng}`,
    CACHE_TTL_SECONDS
  );
  if (cachedRoute.hit && Number(cachedRoute.data?.distanceKm) > 0) {
    const distanceKm = clampDistanceKm(cachedRoute.data.distanceKm);
    const rawMins = Number(cachedRoute.data.durationMins);
    const durationMins =
      Number.isFinite(rawMins) && rawMins > 0
        ? rawMins
        : Math.max(20, Math.round((distanceKm / 52) * 60));
    return { distanceKm, durationMins };
  }

  const mapsApiKey = String(env?.GOOGLE_MAPS_SERVER_KEY || env?.PUBLIC_GOOGLE_MAPS_API_KEY || "").trim();

  if (mapsApiKey) {
    try {
      const { data: gmpMetrics } = await withGoogleMapsCache(
        `route-metrics:v1:${nOLat},${nOLng}->${nDLat},${nDLng}`,
        CACHE_TTL_SECONDS,
        async () => {
          const gmpRes = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-Goog-Api-Key": mapsApiKey,
              "X-Goog-FieldMask": "routes.distanceMeters,routes.duration",
              Referer: "https://www.lankawayfinder.tours/"
            },
            body: JSON.stringify({
              origin: { location: { latLng: { latitude: oLat, longitude: oLng } } },
              destination: { location: { latLng: { latitude: dLat, longitude: dLng } } },
              travelMode: "DRIVE",
              routingPreference: "TRAFFIC_UNAWARE"
            }),
            signal: AbortSignal.timeout(5000)
          });

          if (gmpRes.ok) {
            const gmpData = await gmpRes.json().catch(() => null);
            const route = gmpData?.routes?.[0];
            const meters = Number(route?.distanceMeters);
            if (Number.isFinite(meters) && meters > 0) {
              const distanceKm = clampDistanceKm(meters / 1000);
              const durationSec = parseInt(String(route?.duration || "0").replace("s", ""), 10) || 0;
              const durationMins =
                durationSec > 0 ? Math.max(15, Math.round(durationSec / 60)) : Math.max(20, Math.round((distanceKm / 52) * 60));
              return { distanceKm, durationMins };
            }
          }
          return null;
        },
        (val) => Boolean(val && Number(val.distanceKm) > 0)
      );

      if (gmpMetrics) {
        return gmpMetrics;
      }
    } catch {}
  }

  try {
    const osrmRes = await fetch(
      `https://router.project-osrm.org/route/v1/driving/${oLng},${oLat};${dLng},${dLat}?overview=false`,
      { signal: AbortSignal.timeout(5000) }
    );
    if (osrmRes.ok) {
      const osrmData = await osrmRes.json().catch(() => null);
      const route = osrmData?.routes?.[0];
      const meters = Number(route?.distance);
      if (Number.isFinite(meters) && meters > 0) {
        const distanceKm = clampDistanceKm(meters / 1000);
        const durationSec = Number(route?.duration);
        const durationMins =
          Number.isFinite(durationSec) && durationSec > 0
            ? Math.max(15, Math.round(durationSec / 60))
            : Math.max(20, Math.round((distanceKm / 52) * 60));
        return { distanceKm, durationMins };
      }
    }
  } catch {}

  return null;
}

/**
 * Resolves and validates transfer destination coordinates, distanceKm, and driving duration,
 * rejecting omitted transfer coordinates or tampered client distances below Haversine distance.
 */
async function resolveTransferRouteMetrics(body, originCoords, env) {
  const hasDestLat = isPresent(body.destLat);
  const hasDestLng = isPresent(body.destLng);
  if (!hasDestLat || !hasDestLng) {
    return { error: "Destination coordinates (destLat and destLng) are required for transfer bookings." };
  }

  const hasClientDist = isPresent(body.distanceKm);
  let clientDistKm = null;
  if (hasClientDist) {
    const parsedDist = Number(body.distanceKm);
    if (!Number.isFinite(parsedDist) || parsedDist < 5 || parsedDist > 3500) {
      return { error: "Invalid distanceKm: must be a finite number between 5 and 3500." };
    }
    clientDistKm = Math.round(parsedDist);
  }

  const dLat = Number(body.destLat);
  const dLng = Number(body.destLng);
  if (!isWithinSriLankaBounds(dLat, dLng)) {
    return { error: "Destination coordinates must be within Sri Lanka service bounds." };
  }

  const straightKm = haversineKm(originCoords.lat, originCoords.lng, dLat, dLng);
  const minStraightKm = Math.max(5, Math.round(straightKm * 1.0));
  if (clientDistKm !== null && clientDistKm < minStraightKm) {
    return { error: "Supplied distanceKm is below the minimum straight-line distance for this route." };
  }

  const canonicalRoute = matchCanonicalCmbCorridor(originCoords.lat, originCoords.lng, dLat, dLng);
  if (canonicalRoute) {
    return {
      distanceKm: canonicalRoute.km,
      durationMins: canonicalRoute.mins
    };
  }

  const serverMetrics = await fetchServerRouteMetrics(originCoords.lat, originCoords.lng, dLat, dLng, env);
  if (serverMetrics !== null) {
    return {
      distanceKm: Math.max(minStraightKm, serverMetrics.distanceKm),
      durationMins: serverMetrics.durationMins
    };
  }

  const haversineFloorKm = clampDistanceKm(straightKm * 1.34);
  const finalKm = clientDistKm !== null ? clampDistanceKm(Math.max(clientDistKm, haversineFloorKm)) : haversineFloorKm;
  const estDurationMins = Math.max(20, Math.round((finalKm / 52) * 60));
  return { distanceKm: finalKm, durationMins: estDurationMins };
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const cors = evaluateRequestCors(request);
  if (!cors.ok) {
    return jsonError("Forbidden origin.", 403);
  }
  const { allowedOrigin } = cors;

  const url = new URL(request.url);
  const siteOrigin = url.origin || "https://lankawayfinder.tours";

  try {
    let body = {};
    const contentType = request.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      try {
        body = await request.json();
      } catch {
        return jsonError("Invalid JSON request payload.", 400, allowedOrigin);
      }
    } else {
      const formData = await request.formData();
      body = Object.fromEntries(formData.entries());
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return jsonError("Request payload must be a JSON object.", 400, allowedOrigin);
    }

    const customerName = String(body.customerName || "").trim();
    const customerEmail = String(body.customerEmail || "").replace(/[\s\u00A0\u200B-\u200D\uFEFF]+/g, "");
    const customerPhone = String(body.customerPhone || "").trim();
    const pickupDate = String(body.pickupDate || "").trim();
    const pickupTime = String(body.pickupTime || "09:00").trim() || "09:00";

    if (!customerName || !customerEmail || !customerPhone || !pickupDate) {
      return jsonError("Please complete your Full Name, Email, WhatsApp Number, and Pickup Date.", 400, allowedOrigin);
    }

    if (!isValidEmail(customerEmail)) {
      return jsonError("Please enter a valid email address.", 400, allowedOrigin);
    }

    if (!isValidIsoDate(pickupDate)) {
      return jsonError("Please enter a valid pickup date in YYYY-MM-DD format.", 400, allowedOrigin);
    }

    const tripMode = body.tripMode === "multiday" ? "multiday" : "transfer";

    const { todayStr: colomboTodayStr, nowMinutes: colomboNowMinutes } = getColomboNow();
    if (pickupDate < colomboTodayStr) {
      return jsonError("Pickup date cannot be in the past (Sri Lanka time).", 400, allowedOrigin);
    }
    const maxBookingDateStr = addIsoDays(colomboTodayStr, MAX_ADVANCE_BOOKING_DAYS);
    if (pickupDate > maxBookingDateStr) {
      return jsonResponse(
        {
          ok: false,
          code: "BOOKING_TOO_FAR_AHEAD",
          error:
            "Instant online checkout is available up to 12 months in advance. Please request a custom quote via WhatsApp (+94 77 405 2202) or Email for later dates.",
          maxBookingDate: maxBookingDateStr
        },
        400,
        allowedOrigin
      );
    }
    const pickupMins = parseTimeMinutes(pickupTime);
    if (pickupMins === null) {
      return jsonError("Invalid pickup time format (expected HH:MM).", 400, allowedOrigin);
    }
    if (pickupDate === colomboTodayStr && pickupMins < colomboNowMinutes - 30) {
      return jsonError("Selected pickup time has already passed today in Sri Lanka time.", 400, allowedOrigin);
    }
    if (tripMode === "multiday") {
      const pickupUtcMs = Date.parse(`${pickupDate}T${pickupTime}:00+05:30`);
      const minLeadMs = Date.now() + MULTIDAY_MIN_LEAD_HOURS * 60 * 60 * 1000 - 60000;
      if (Number.isFinite(pickupUtcMs) && pickupUtcMs < minLeadMs) {
        return jsonResponse(
          {
            ok: false,
            code: "SHORT_NOTICE_MULTIDAY",
            error:
              "Online multi-day chauffeur bookings require at least 24 hours notice before Day 1 pickup. Message us on WhatsApp (+94 77 405 2202) to check immediate driver availability."
          },
          400,
          allowedOrigin
        );
      }
    }

    // Validate pickup & drop-off coordinates / Airport-Connected 35 km CMB zone geoblock
    const originKey = String(body.originKey || "cmb-airport").trim();
    const hubInfo = Object.hasOwn(ALLOWED_AIRPORT_HUBS, originKey) ? ALLOWED_AIRPORT_HUBS[originKey] : null;
    let originCoords = hubInfo ? { lat: hubInfo.lat, lng: hubInfo.lng } : { lat: CMB_LAT, lng: CMB_LNG };
    let isPickupWithin35km = Boolean(hubInfo);

    const hasPickupLat = isPresent(body.pickupLat);
    const hasPickupLng = isPresent(body.pickupLng);
    if (hasPickupLat !== hasPickupLng) {
      return jsonError("Both pickupLat and pickupLng must be provided together.", 400, allowedOrigin);
    }

    if (hasPickupLat && hasPickupLng) {
      const pLat = Number(body.pickupLat);
      const pLng = Number(body.pickupLng);
      if (!isWithinSriLankaBounds(pLat, pLng)) {
        return jsonError("Pickup coordinates must be within Sri Lanka service bounds.", 400, allowedOrigin);
      }
      originCoords = { lat: pLat, lng: pLng };
      const distFromCmbKm = haversineKm(CMB_LAT, CMB_LNG, pLat, pLng);
      isPickupWithin35km = distFromCmbKm <= 35.0;
    }

    const destKey = String(body.destKey || "").trim();
    const destHubInfo = Object.hasOwn(ALLOWED_AIRPORT_HUBS, destKey) ? ALLOWED_AIRPORT_HUBS[destKey] : null;
    let isDestWithin35km = Boolean(destHubInfo);
    if (isPresent(body.destLat) && isPresent(body.destLng)) {
      const dLat = Number(body.destLat);
      const dLng = Number(body.destLng);
      if (isWithinSriLankaBounds(dLat, dLng)) {
        const destDistFromCmbKm = haversineKm(CMB_LAT, CMB_LNG, dLat, dLng);
        isDestWithin35km = destDistFromCmbKm <= 35.0;
      }
    }

    const isAirportConnected = isPickupWithin35km || isDestWithin35km;

    if (tripMode === "transfer" && !isAirportConnected) {
      return jsonError(
        "Point-to-Point transfers must start or end within 35 km of Bandaranaike International Airport (CMB / Katunayake / Negombo / Colombo). For transfers outside this 35 km airport zone, please choose Multi-Day Chauffeur Hire or contact dispatch on WhatsApp.",
        400,
        allowedOrigin
      );
    }

    if (tripMode === "transfer") {
      const transferLeadHours = isPickupWithin35km ? TRANSFER_NEAR_MIN_LEAD_HOURS : TRANSFER_REMOTE_MIN_LEAD_HOURS;
      const transferPickupUtcMs = Date.parse(`${pickupDate}T${pickupTime}:00+05:30`);
      const transferMinLeadMs = Date.now() + transferLeadHours * 60 * 60 * 1000 - 60000;
      if (Number.isFinite(transferPickupUtcMs) && transferPickupUtcMs < transferMinLeadMs) {
        return jsonResponse(
          {
            ok: false,
            code: "SHORT_NOTICE_TRANSFER",
            requiredLeadHours: transferLeadHours,
            error: isPickupWithin35km
              ? `Online transfers starting near CMB / Colombo require at least ${TRANSFER_NEAR_MIN_LEAD_HOURS} hours notice. Message us on WhatsApp (+94 77 405 2202) for immediate car availability.`
              : `Online transfers picking up outside the 35 km CMB zone require at least ${TRANSFER_REMOTE_MIN_LEAD_HOURS} hours notice for driver positioning. Message us on WhatsApp (+94 77 405 2202) to check immediate availability.`
          },
          400,
          allowedOrigin
        );
      }
    }

    const rawOriginName = String(body.originName || "").trim();
    const verifiedOriginName = rawOriginName || hubInfo?.label || "Bandaranaike Int'l Airport (CMB)";

    // Validate vehicle tier using own-property check
    const requestedTier = String(body.vehicleTier || "sedan").toLowerCase().trim();
    if (requestedTier === "suv") {
      return jsonError(
        "This vehicle category is not available in the booking engine. Please select Economy Compact, Comfort Hybrid Sedan, Executive KDH Mini-Van, or Grand High-Roof KDH Van.",
        400,
        allowedOrigin
      );
    }
    if (!Object.hasOwn(VEHICLE_RATES, requestedTier)) {
      return jsonError("Invalid vehicle category selected.", 400, allowedOrigin);
    }
    const vehicleTier = requestedTier;
    const vSpec = VEHICLE_RATES[vehicleTier];

    // Enforce server-side passenger capacity per vehicle tier (1–9 passengers)
    const rawPax = isPresent(body.passengers) ? Number(body.passengers) : 2;
    if (!Number.isFinite(rawPax) || !Number.isInteger(rawPax) || rawPax < 1 || rawPax > 9) {
      return jsonError("Passenger count must be a whole number between 1 and 9.", 400, allowedOrigin);
    }
    if (rawPax > vSpec.maxPax) {
      return jsonError(
        `Selected vehicle (${vSpec.label}) supports at most ${vSpec.maxPax} passengers. Please select a larger vehicle tier.`,
        400,
        allowedOrigin
      );
    }
    const passengers = rawPax;

    // Enforce server-side luggage capacity across both Transfer and Multi-Day when luggageCount/bags is supplied
    let validatedLuggageCount = null;
    const rawLuggageInput = isPresent(body.luggageCount)
      ? body.luggageCount
      : isPresent(body.bags)
      ? body.bags
      : null;
    if (rawLuggageInput !== null) {
      const parsedBags = Number(rawLuggageInput);
      if (!Number.isFinite(parsedBags) || !Number.isInteger(parsedBags) || parsedBags < 0 || parsedBags > 20) {
        return jsonError("Luggage count must be a whole number between 0 and 20.", 400, allowedOrigin);
      }
      if (parsedBags > vSpec.maxBags) {
        return jsonResponse(
          {
            ok: false,
            code: "LUGGAGE_EXCEEDS_CAPACITY",
            maxBags: vSpec.maxBags,
            error: `Selected vehicle (${vSpec.label}) safely holds at most ${vSpec.maxBags} large suitcase${vSpec.maxBags === 1 ? "" : "s"}. Please select a larger vehicle category before checkout.`
          },
          400,
          allowedOrigin
        );
      }
      if (tripMode === "multiday") {
        validatedLuggageCount = parsedBags;
      }
    }

    // Safe numeric parsing for tourDays (transfer bookings store 1 day; multi-day validates 3..14 days & endDate)
    let tourDays = 1;
    let returnDate = "";
    let returnTime = "";
    let isRoundTrip = false;
    let validatedChildSeat = "";
    let validatedMultidayPickup = null;
    let validatedMultidayStops = [];
    const multidayRoundTripReturn =
      tripMode === "multiday" &&
      (body.roundTripReturnToStart === undefined || parseBoolean(body.roundTripReturnToStart));

    if (tripMode === "transfer") {
      if (isPresent(body.tourDays)) {
        const parsedDays = Number(body.tourDays);
        if (!Number.isFinite(parsedDays) || !Number.isInteger(parsedDays) || parsedDays < 1 || parsedDays > 21) {
          return jsonError("Invalid tourDays: must be a whole number between 1 and 21.", 400, allowedOrigin);
        }
      }

      isRoundTrip = parseBoolean(body.isRoundTrip);
      if (isRoundTrip) {
        returnDate = String(body.returnDate || "").trim();
        returnTime = String(body.returnTime || "12:00").trim() || "12:00";
        if (!returnDate || !isValidIsoDate(returnDate) || returnDate < pickupDate) {
          return jsonError("Round-trip transfers require a valid returnDate on or after pickupDate.", 400, allowedOrigin);
        }
        const maxReturnDateStr = addIsoDays(maxBookingDateStr, 90);
        if (returnDate > maxReturnDateStr) {
          return jsonResponse(
            {
              ok: false,
              code: "BOOKING_TOO_FAR_AHEAD",
              error:
                "Round-trip transfer return date is too far in advance for instant online checkout. Message us on WhatsApp (+94 77 405 2202) for a custom quote.",
              maxReturnDate: maxReturnDateStr
            },
            400,
            allowedOrigin
          );
        }
        const returnMins = parseTimeMinutes(returnTime);
        if (returnMins === null) {
          return jsonError("Invalid return pickup time format (expected HH:MM).", 400, allowedOrigin);
        }
        if (returnDate === pickupDate && pickupMins !== null && returnMins < pickupMins + 60) {
          return jsonError(
            "For same-day round trips, return pickup time must be at least 1 hour after outbound pickup time.",
            400,
            allowedOrigin
          );
        }
      }
    } else {
      const rawEndDate = isPresent(body.endDate) ? String(body.endDate).trim() : "";
      const rawReturnDate = isPresent(body.returnDate) ? String(body.returnDate).trim() : "";
      if (rawEndDate && rawReturnDate && rawEndDate !== rawReturnDate) {
        return jsonError("endDate and returnDate must match for multi-day tours.", 400, allowedOrigin);
      }

      const effectiveEndDate = rawEndDate || rawReturnDate;
      if (effectiveEndDate) {
        if (!isValidIsoDate(effectiveEndDate)) {
          return jsonError("Please enter a valid tour endDate in YYYY-MM-DD format.", 400, allowedOrigin);
        }
        if (effectiveEndDate < pickupDate) {
          return jsonError("Tour endDate cannot be earlier than pickupDate.", 400, allowedOrigin);
        }
        const derivedDays = diffIsoDaysInclusive(pickupDate, effectiveEndDate);
        if (derivedDays < 3 || derivedDays > 14) {
          return jsonError("Multi-day chauffeur tours must be between 3 and 14 days inclusive.", 400, allowedOrigin);
        }
        if (isPresent(body.tourDays)) {
          const parsedDays = Number(body.tourDays);
          if (!Number.isFinite(parsedDays) || !Number.isInteger(parsedDays) || parsedDays !== derivedDays) {
            return jsonError(
              "tourDays does not match the inclusive day count between pickupDate and endDate.",
              400,
              allowedOrigin
            );
          }
        }
        tourDays = derivedDays;
        returnDate = effectiveEndDate;
      } else {
        if (body.tourDays === null || body.tourDays === "") {
          return jsonError("Invalid tourDays: must be a whole number between 3 and 14.", 400, allowedOrigin);
        }
        if (isPresent(body.tourDays)) {
          const parsedDays = Number(body.tourDays);
          if (!Number.isFinite(parsedDays) || !Number.isInteger(parsedDays) || parsedDays < 3 || parsedDays > 14) {
            return jsonError("Invalid tourDays: must be a whole number between 3 and 14.", 400, allowedOrigin);
          }
          tourDays = parsedDays;
        } else {
          tourDays = 7;
        }
        returnDate = addIsoDays(pickupDate, tourDays - 1);
      }

      if (isPresent(body.returnTime)) {
        const rawMdReturnTime = String(body.returnTime).trim();
        if (parseTimeMinutes(rawMdReturnTime) === null) {
          return jsonError("Invalid final-day target time format (expected HH:MM).", 400, allowedOrigin);
        }
        returnTime = rawMdReturnTime;
      }

      if (isPresent(body.childSeat)) {
        const normalizedSeat = String(body.childSeat).replace(/[\r\n\t]+/g, " ").replace(/\s+/g, " ").trim();
        if (normalizedSeat.length > 80) {
          return jsonError("Child/booster seat selection must be 80 characters or fewer.", 400, allowedOrigin);
        }
        validatedChildSeat = /^(none|0|no)$/i.test(normalizedSeat) ? "" : normalizedSeat;
      }

      if (body.multidayPickup !== undefined && body.multidayPickup !== null) {
        const rawPickup = body.multidayPickup;
        if (!rawPickup || typeof rawPickup !== "object" || Array.isArray(rawPickup)) {
          return jsonError("Invalid Day 1 Pickup Point entry.", 400, allowedOrigin);
        }
        const pickupName = String(rawPickup.name || "").replace(/\s+/g, " ").trim();
        if (!pickupName) {
          return jsonError("Please select a valid Sri Lanka Day 1 Pickup Point.", 400, allowedOrigin);
        }
        if (!isPresent(rawPickup.lat) || !isPresent(rawPickup.lng)) {
          return jsonError(`Missing coordinates for Day 1 Pickup Point (${pickupName}).`, 400, allowedOrigin);
        }
        const pLat = Number(rawPickup.lat);
        const pLng = Number(rawPickup.lng);
        if (!isWithinSriLankaBounds(pLat, pLng)) {
          return jsonError(
            `Day 1 Pickup coordinates (${pickupName}) must be within Sri Lanka service bounds.`,
            400,
            allowedOrigin
          );
        }
        const shortLabel = String(rawPickup.shortLabel || pickupName).replace(/\s+/g, " ").trim().slice(0, 48);
        validatedMultidayPickup = {
          name: pickupName.slice(0, 140),
          shortLabel,
          lat: pLat,
          lng: pLng
        };
      }

      if (!Array.isArray(body.multidayStops) || body.multidayStops.length !== tourDays) {
        return jsonError(
          `Multi-day itineraries must include exactly ${tourDays} daily stops matching tourDays.`,
          400,
          allowedOrigin
        );
      }
      for (let idx = 0; idx < body.multidayStops.length; idx++) {
        const rawStop = body.multidayStops[idx];
        if (!rawStop || typeof rawStop !== "object" || Array.isArray(rawStop)) {
          return jsonError(`Invalid stop entry for Day ${idx + 1}.`, 400, allowedOrigin);
        }
        const stopName = String(rawStop.name || "").replace(/\s+/g, " ").trim();
        if (!stopName) {
          return jsonError(`Please select a valid Sri Lanka location name for Day ${idx + 1}.`, 400, allowedOrigin);
        }
        if (!isPresent(rawStop.lat) || !isPresent(rawStop.lng)) {
          return jsonError(`Missing coordinates for Day ${idx + 1} (${stopName}).`, 400, allowedOrigin);
        }
        const sLat = Number(rawStop.lat);
        const sLng = Number(rawStop.lng);
        if (!isWithinSriLankaBounds(sLat, sLng)) {
          return jsonError(
            `Day ${idx + 1} coordinates (${stopName}) must be within Sri Lanka service bounds.`,
            400,
            allowedOrigin
          );
        }
        const expectedDay = idx + 1;
        if (isPresent(rawStop.day) && Number(rawStop.day) !== expectedDay) {
          return jsonError(`Stop day index mismatch at Day ${expectedDay}.`, 400, allowedOrigin);
        }
        const expectedDate = addIsoDays(pickupDate, idx);
        const rawStopDate = isPresent(rawStop.date) ? String(rawStop.date).trim() : expectedDate;
        if (!isValidIsoDate(rawStopDate) || rawStopDate !== expectedDate) {
          return jsonError(`Day ${expectedDay} stop date must match ${expectedDate}.`, 400, allowedOrigin);
        }
        const shortLabel = String(rawStop.shortLabel || stopName).replace(/\s+/g, " ").trim().slice(0, 48);
        validatedMultidayStops.push({
          day: expectedDay,
          date: expectedDate,
          name: stopName.slice(0, 140),
          shortLabel,
          lat: sLat,
          lng: sLng
        });
      }

      // Strictly Multi-Day Base-Zone Road Guard: <= 160 km road per end, <= 180 km combined from Katunayake (CMB),
      // and 121-160 km one-way starts/ends require >= 5 tour days for instant online checkout.
      const mdStartAnchor = validatedMultidayPickup || validatedMultidayStops[0] || null;
      const mdEndAnchor = multidayRoundTripReturn
        ? mdStartAnchor
        : validatedMultidayStops[validatedMultidayStops.length - 1] || mdStartAnchor;
      if (mdStartAnchor && mdEndAnchor) {
        const pickupRoad = await resolveMultidayRoadKmFromCmb(mdStartAnchor.lat, mdStartAnchor.lng, env);
        const sameEndAsStart =
          normalizeCoord(mdStartAnchor.lat, 4) === normalizeCoord(mdEndAnchor.lat, 4) &&
          normalizeCoord(mdStartAnchor.lng, 4) === normalizeCoord(mdEndAnchor.lng, 4);
        const dropoffRoad = sameEndAsStart
          ? pickupRoad
          : await resolveMultidayRoadKmFromCmb(mdEndAnchor.lat, mdEndAnchor.lng, env);
        const combinedRoadKm = pickupRoad.roadKm + dropoffRoad.roadKm;
        if (
          pickupRoad.roadKm > MULTIDAY_BASE_ZONE_MAX_ROAD_KM ||
          dropoffRoad.roadKm > MULTIDAY_BASE_ZONE_MAX_ROAD_KM ||
          combinedRoadKm > MULTIDAY_BASE_ZONE_COMBINED_MAX_KM
        ) {
          return jsonResponse(
            {
              ok: false,
              code: "OUTSIDE_MULTIDAY_BASE_ZONE",
              error:
                "Instant online multi-day checkout covers starts and ends within 160 km by road of Katunayake (max 180 km combined repositioning). Please request an exact quote via WhatsApp (+94 77 405 2202) or Email.",
              pickupRoadKm: pickupRoad.roadKm,
              dropoffRoadKm: dropoffRoad.roadKm,
              combinedRoadKm
            },
            400,
            allowedOrigin
          );
        }
        const maxEndRoadKm = Math.max(pickupRoad.roadKm, dropoffRoad.roadKm);
        if (tourDays < MULTIDAY_SHORT_ONEWAY_MIN_DAYS && maxEndRoadKm > MULTIDAY_SHORT_ONEWAY_MAX_ROAD_KM) {
          return jsonResponse(
            {
              ok: false,
              code: "REMOTE_SHORT_ONEWAY_MULTIDAY",
              error:
                "One-way multi-day starts or ends 121–160 km from Katunayake (e.g., Galle or Sigiriya) require at least 5 tour days for instant online checkout. For 3–4 day tours, request an exact quote via WhatsApp (+94 77 405 2202) or Email.",
              pickupRoadKm: pickupRoad.roadKm,
              dropoffRoadKm: dropoffRoad.roadKm,
              combinedRoadKm,
              tourDays
            },
            400,
            allowedOrigin
          );
        }
      }
    }

    // Safe numeric parsing + coordinate verification for distanceKm and server-computed duration
    let distanceKm = 0;
    let routeDurationMins = 0;
    let multidayCachedDurationMins = 0;
    let multidayHasVerifiedRoadKm = false;
    const multidayIncludedKm = tourDays * MULTIDAY_INCLUDED_KM_PER_DAY;
    if (tripMode === "transfer") {
      const distResult = await resolveTransferRouteMetrics(body, originCoords, env);
      if (distResult.error) {
        return jsonError(distResult.error, 400, allowedOrigin);
      }
      distanceKm = distResult.distanceKm;
      routeDurationMins = distResult.durationMins;
    } else {
      distanceKm = multidayIncludedKm;
      const routeSequence = [
        ...(validatedMultidayPickup ? [validatedMultidayPickup] : []),
        ...validatedMultidayStops
      ];
      if (routeSequence.length >= 2) {
        if (multidayRoundTripReturn) {
          const firstStop = routeSequence[0];
          const lastStop = routeSequence[routeSequence.length - 1];
          const sameReturnAnchor =
            normalizeCoord(firstStop.lat, 4) === normalizeCoord(lastStop.lat, 4) &&
            normalizeCoord(firstStop.lng, 4) === normalizeCoord(lastStop.lng, 4);
          if (!sameReturnAnchor) {
            routeSequence.push({ lat: firstStop.lat, lng: firstStop.lng });
          }
        }
        const collapsedStops = collapseConsecutiveStops(routeSequence, 4);
        if (collapsedStops.length < 2) {
          distanceKm = 0;
        } else {
          try {
            const routeCacheKey = await buildMultiStopRouteCacheKey(collapsedStops);
            const cachedRoute = await readGoogleMapsCache(routeCacheKey, 604800);
            let verifiedRoute =
              cachedRoute.hit && Number.isFinite(Number(cachedRoute.data?.distanceKm))
                ? cachedRoute.data
                : null;
            if (!verifiedRoute) {
              const mapsApiKey = getGoogleMapsApiKey(env);
              if (mapsApiKey) {
                try {
                  const { data: liveRoute } = await withGoogleMapsCache(
                    routeCacheKey,
                    604800,
                    async () => computeGoogleMultiStopRoute(mapsApiKey, collapsedStops),
                    (val) =>
                      Boolean(
                        val &&
                          val.provider === "google-routes-v2" &&
                          Array.isArray(val.coordinates) &&
                          val.coordinates.length > 1
                      )
                  );
                  if (liveRoute && Number.isFinite(Number(liveRoute.distanceKm))) {
                    verifiedRoute = liveRoute;
                  }
                } catch {
                  // Non-blocking: fall through to bounded client distance / included km fallback
                }
              }
            }
            let haversineTotalKm = 0;
            for (let idx = 1; idx < collapsedStops.length; idx++) {
              haversineTotalKm += haversineKm(
                collapsedStops[idx - 1].lat,
                collapsedStops[idx - 1].lng,
                collapsedStops[idx].lat,
                collapsedStops[idx].lng
              );
            }
            const haversineFloorKm = haversineTotalKm > 0 ? Math.round(haversineTotalKm * 1.25) : 0;

            if (verifiedRoute) {
              distanceKm = Math.max(0, Math.round(Number(verifiedRoute.distanceKm)));
              multidayHasVerifiedRoadKm = true;
              const rawMins = Number(verifiedRoute.durationMins);
              if (Number.isFinite(rawMins) && rawMins > 0) {
                multidayCachedDurationMins = Math.round(rawMins);
              }
            } else {
              const rawClientKm = isPresent(body.distanceKm) ? Math.round(Number(body.distanceKm)) : 0;
              const boundedClientKm =
                Number.isFinite(rawClientKm) && rawClientKm > 0 && rawClientKm <= 4500 ? rawClientKm : 0;
              const safeEstimatedKm = Math.max(boundedClientKm, haversineFloorKm);
              if (safeEstimatedKm > 0) {
                distanceKm = safeEstimatedKm;
                multidayHasVerifiedRoadKm = true;
              }
            }
          } catch {
            // Non-blocking: fall back cleanly to default included distance
          }
        }
      }
      if (multidayHasVerifiedRoadKm && distanceKm > tourDays * MULTIDAY_MAX_AVG_KM_PER_DAY) {
        return jsonResponse(
          {
            ok: false,
            code: "MARATHON_ROUTE_MULTIDAY",
            error: `This itinerary averages ${Math.round(distanceKm / tourDays)} km/day (${distanceKm} km over ${tourDays} days), exceeding our ${MULTIDAY_MAX_AVG_KM_PER_DAY} km/day driver-safety limit for instant checkout. Please request a custom quote via WhatsApp (+94 77 405 2202) or Email.`,
            distanceKm,
            tourDays,
            maxDailyAvgKm: MULTIDAY_MAX_AVG_KM_PER_DAY
          },
          400,
          allowedOrigin
        );
      }
    }

    // Fail closed before booking insert if payment gateway is unconfigured outside explicit sandbox mode
    // or if BOOKING_TOKEN_SECRET is missing (so redirect confirmation signatures are never unsigned).
    const hasGenieKey = Boolean(env?.GENIE_API_KEY && String(env.GENIE_API_KEY).trim());
    const isExplicitSandbox = String(env?.GENIE_ENV || "").trim().toLowerCase() === "sandbox";
    if (!hasGenieKey && !isExplicitSandbox) {
      return jsonError(
        "Online payment gateway is temporarily unavailable. Please try again later or reserve via WhatsApp dispatch.",
        503,
        allowedOrigin
      );
    }

    const tokenSecret = getBookingTokenSecret(env);
    if (!tokenSecret) {
      return jsonError(
        "Booking verification service is temporarily unavailable. Your card was not charged; please contact WhatsApp dispatch.",
        503,
        allowedOrigin
      );
    }

    // Server-side fare calculation (synced 1:1 with frontend UI to prevent tampering)
    const multidayExcessKm =
      tripMode === "multiday" && multidayHasVerifiedRoadKm ? Math.max(0, distanceKm - multidayIncludedKm) : 0;
    const multidayExtraKmFeeUsd =
      multidayExcessKm > 0 ? Math.round(multidayExcessKm * (vSpec.extraKmUsd || 0.4)) : 0;

    let totalUsd = 0;
    if (tripMode === "multiday") {
      totalUsd = Math.round(tourDays * vSpec.dailyMultiDayUsd) + multidayExtraKmFeeUsd;
    } else {
      totalUsd = calculateTransferFareUsd(vSpec, distanceKm, routeDurationMins);
      if (isRoundTrip) {
        totalUsd = Math.round(totalUsd * 1.9);
      }
    }

    const fxQuote = await resolveUsdToLkrRate({ cacheOnly: Boolean(env?.DISABLE_LIVE_FX) });
    const usdToLkr = fxQuote.rate;
    const totalLkr = Math.round(totalUsd * usdToLkr);
    if (body.paymentPlan === "deposit25" || parseBoolean(body.payDepositOnly)) {
      return jsonError(
        "Partial 25% deposits are not accepted. Full 100% online payment is required to confirm your reservation.",
        400,
        allowedOrigin
      );
    }

    const clientRequestedUsd = Number(body.chargeUsd);
    if (
      isPresent(body.chargeUsd) &&
      Number.isFinite(clientRequestedUsd) &&
      clientRequestedUsd > 0 &&
      Math.abs(totalUsd - Math.round(clientRequestedUsd)) > 3
    ) {
      return jsonResponse(
        {
          ok: false,
          code: "FARE_UPDATED",
          error: `Route distance verified at ${distanceKm} km ($${totalUsd} USD). Please review the updated fare and click Pay again.`,
          updatedUsd: totalUsd,
          updatedLkr: totalLkr,
          updatedDistanceKm: distanceKm,
          updatedDurationMins: tripMode === "multiday" ? multidayCachedDurationMins : routeDurationMins
        },
        409,
        allowedOrigin
      );
    }

    const paymentPlan = "full";
    const chargeUsd = totalUsd;
    const chargeLkr = totalLkr;

    const year = new Date().getUTCFullYear();
    const randCode = generateSixDigitCode();
    const bookingId = `LWF-${year}-${randCode}`;
    const invoiceId = `INV-${bookingId}`;
    const nowIso = new Date().toISOString();

    const rawFlight = String(body.flightNumber || body.flightNo || "").trim();
    const multidayLeadStop = validatedMultidayPickup || validatedMultidayStops[0] || null;
    const effectiveOriginCoords =
      tripMode === "multiday" && multidayLeadStop
        ? { lat: multidayLeadStop.lat, lng: multidayLeadStop.lng }
        : originCoords;
    const effectiveOriginName =
      tripMode === "multiday" && multidayLeadStop
        ? multidayLeadStop.name
        : verifiedOriginName;
    const effectiveDestName =
      tripMode === "multiday" && validatedMultidayStops.length > 0
        ? multidayRoundTripReturn && multidayLeadStop
          ? multidayLeadStop.name
          : validatedMultidayStops[validatedMultidayStops.length - 1].name
        : String(body.destName || "Sigiriya").trim();

    const rawPickupDetail = String(body.pickupDetail || body.flightOrHotel || "").trim().slice(0, 120);
    const isCmbAirportOrigin = (() => {
      const normalizedOrigin = String(effectiveOriginName || "").trim();
      if (
        /\b(hotel|hotels|resort|resorts|villa|villas|inn|guest|transit|hostel|lodge|apartments|bungalow|homestay|motel|suites|retreat|beach|negombo|seeduwa|minuwangoda)\b/i.test(
          normalizedOrigin
        )
      ) {
        return false;
      }
      if (/(?:bandaranaike|\bcmb\b|\bbia\b|colombo\s+(?:int'?l\s+|international\s+)?airport)/i.test(normalizedOrigin)) {
        return true;
      }
      return haversineKm(CMB_LAT, CMB_LNG, effectiveOriginCoords.lat, effectiveOriginCoords.lng) <= 1.1;
    })();
    const defaultTransferFlightLabel = isCmbAirportOrigin
      ? "Flight TBA (Meet at Arrivals)"
      : !isPickupWithin35km && isDestWithin35km
      ? "Airport Drop-off (No Flight)"
      : "Hotel Pickup (No Flight)";
    const defaultMultidayFlightLabel = isCmbAirportOrigin
      ? "Flight TBA (Meet at Arrivals)"
      : "Hotel Pickup (No Flight)";
    const flightNumber = (
      rawFlight || (tripMode === "transfer" ? defaultTransferFlightLabel : defaultMultidayFlightLabel)
    ).slice(0, 40);
    const isGenericOriginEcho =
      !rawPickupDetail ||
      rawPickupDetail.toLowerCase() === effectiveOriginName.toLowerCase() ||
      effectiveOriginName.toLowerCase().startsWith(rawPickupDetail.toLowerCase()) ||
      (isCmbAirportOrigin && /^bandaranaike|^cmb\b|^colombo airport/i.test(rawPickupDetail));
    const pickupDetail = isGenericOriginEcho
      ? isCmbAirportOrigin
        ? "BIA Arrival Lounge — Meet & Greet (Paging Area)"
        : effectiveOriginName
      : rawPickupDetail;
    const rawDropoffDetail = String(body.dropoffDetail || "").trim();
    const dropoffDetail =
      tripMode === "multiday" && validatedMultidayStops.length > 0
        ? rawDropoffDetail ||
          (multidayRoundTripReturn && multidayLeadStop
            ? `${effectiveDestName} (Return to Day 1 Pickup)`
            : effectiveDestName)
        : rawDropoffDetail || String(body.destName || "Sigiriya").trim();
    const basePaxSummary = `${passengers} Passenger${passengers > 1 ? "s" : ""}`;
    const defaultMdSummary = [
      basePaxSummary,
      validatedLuggageCount !== null
        ? `${validatedLuggageCount} Large Suitcase${validatedLuggageCount === 1 ? "" : "s"}`
        : "",
      validatedChildSeat
    ]
      .filter(Boolean)
      .join(" • ");
    const rawPaxSummary = String(body.passengersSummary || "").replace(/[\r\n\t]+/g, " ").replace(/\s+/g, " ").trim();
    const shouldUpgradeMdSummary =
      tripMode === "multiday" &&
      (validatedLuggageCount !== null || Boolean(validatedChildSeat)) &&
      (!rawPaxSummary || !/suitcase/i.test(rawPaxSummary));
    const passengersSummary = (
      shouldUpgradeMdSummary ? defaultMdSummary : rawPaxSummary || (tripMode === "multiday" ? defaultMdSummary : basePaxSummary)
    ).slice(0, 140);
    const rawUserNotes = String(body.specialNotes || body.specialRequests || "").trim();
    const specialNotes =
      tripMode === "multiday"
        ? formatMultidaySpecialNotes(
            pickupDate,
            returnDate,
            tourDays,
            validatedMultidayStops,
            rawUserNotes,
            multidayRoundTripReturn,
            {
              includedKm: multidayIncludedKm,
              plannedKm: distanceKm,
              excessKm: multidayExcessKm,
              extraKmFeeUsd: multidayExtraKmFeeUsd,
              extraKmUsd: vSpec.extraKmUsd || 0.4
            },
            validatedMultidayPickup,
            {
              pickupTime,
              returnTime,
              luggageCount: validatedLuggageCount,
              childSeat: validatedChildSeat
            }
          )
        : rawUserNotes;

    const serverWaypointLabel =
      tripMode === "multiday"
        ? formatMultidayWaypointLabel(tourDays, validatedMultidayStops, multidayRoundTripReturn, validatedMultidayPickup)
        : "Direct Express Transfer";
    const serverDurationText =
      tripMode === "multiday"
        ? multidayCachedDurationMins > 0
          ? `${tourDays} Days / ${tourDays - 1} Nights (~${formatDuration(multidayCachedDurationMins)} drive)`
          : `${tourDays} Days / ${tourDays - 1} Nights`
        : formatDuration(routeDurationMins);

    const sandboxTxId = hasGenieKey ? null : `GENIE-READY-${randCode}`;

    const bookingRecord = {
      bookingId,
      invoiceId,
      status: hasGenieKey ? "PENDING_PAYMENT" : "CONFIRMED",
      paymentPlan,
      tripMode,
      originName: effectiveOriginName,
      destName: effectiveDestName,
      waypointLabel: serverWaypointLabel,
      tourDays,
      vehicleTier,
      vehicleLabel: vSpec.label,
      distanceKm,
      durationText: serverDurationText,
      totalUsd,
      totalLkr,
      chargeUsd,
      chargeLkr,
      customerName,
      customerEmail,
      customerPhone,
      pickupDate,
      pickupTime,
      isRoundTrip,
      returnDate,
      returnTime,
      flightNumber,
      flightOrHotel: pickupDetail,
      dropoffDetail,
      passengersSummary,
      specialNotes,
      genieTransactionId: sandboxTxId,
      createdAt: nowIso
    };

    // 1. Save to Cloudflare D1 Database if bound (`env.DB`) — fail closed with HTTP 503 on error
    if (env?.DB) {
      try {
        await ensureD1Table(env.DB);
        await env.DB.prepare(
          `INSERT INTO bookings (
            booking_id, invoice_id, status, payment_plan, trip_mode,
            origin_name, dest_name, waypoint_label, tour_days,
            vehicle_tier, vehicle_label, distance_km, duration_text,
            total_usd, total_lkr, charge_usd, charge_lkr,
            customer_name, customer_email, customer_phone,
            pickup_date, pickup_time, is_round_trip, return_date, return_time,
            flight_number, flight_or_hotel, dropoff_detail, passengers_summary, special_notes,
            genie_transaction_id, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
          .bind(
            bookingRecord.bookingId,
            bookingRecord.invoiceId,
            bookingRecord.status,
            bookingRecord.paymentPlan,
            bookingRecord.tripMode,
            bookingRecord.originName,
            bookingRecord.destName,
            bookingRecord.waypointLabel,
            bookingRecord.tourDays,
            bookingRecord.vehicleTier,
            bookingRecord.vehicleLabel,
            bookingRecord.distanceKm,
            bookingRecord.durationText,
            bookingRecord.totalUsd,
            bookingRecord.totalLkr,
            bookingRecord.chargeUsd,
            bookingRecord.chargeLkr,
            bookingRecord.customerName,
            bookingRecord.customerEmail,
            bookingRecord.customerPhone,
            bookingRecord.pickupDate,
            bookingRecord.pickupTime,
            bookingRecord.isRoundTrip ? 1 : 0,
            bookingRecord.returnDate,
            bookingRecord.returnTime,
            bookingRecord.flightNumber,
            bookingRecord.flightOrHotel,
            bookingRecord.dropoffDetail,
            bookingRecord.passengersSummary,
            bookingRecord.specialNotes,
            bookingRecord.genieTransactionId,
            nowIso,
            nowIso
          )
          .run();
      } catch (dbErr) {
        console.error("D1 insert failed:", dbErr);
        return jsonError(
          "Booking database is temporarily unavailable. Your card was not charged; please retry or message WhatsApp dispatch.",
          503,
          allowedOrigin
        );
      }
    }

    const sig = await signBookingToken(bookingRecord.bookingId, bookingRecord.invoiceId, tokenSecret);

    // 2. Live Dialog Genie Business IPG Session
    if (hasGenieKey) {
      const genieBaseUrl = `${getGenieBaseHost(env)}/public/v2/transactions`;
      const genieCurrency = env.GENIE_CURRENCY || "LKR";
      const genieAmountCents =
        genieCurrency === "USD" ? Math.round(bookingRecord.chargeUsd * 100) : Math.round(bookingRecord.chargeLkr * 100);

      // Compact redirectUrl strictly ?id=...&inv=...&status=VERIFYING&sig=... (<= 175 chars, under Genie 200-char limit)
      const genieRedirectParams = new URLSearchParams({
        id: bookingRecord.bookingId,
        inv: bookingRecord.invoiceId,
        status: "VERIFYING",
        sig
      });

      const redirectUrl = `${siteOrigin}/booking-confirmation/?${genieRedirectParams.toString()}`;
      const webhookUrl = `${siteOrigin}/api/genie-webhook`;

      const genieRes = await fetch(genieBaseUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          Authorization: env.GENIE_API_KEY.trim()
        },
        body: JSON.stringify({
          amount: genieAmountCents,
          currency: genieCurrency,
          localId: bookingRecord.bookingId,
          customerReference: `${bookingRecord.customerName} • ${bookingRecord.flightNumber} • ${bookingRecord.bookingId}`.slice(
            0,
            120
          ),
          redirectUrl,
          webhook: webhookUrl
        }),
        signal: AbortSignal.timeout(8000)
      });

      const genieData = await genieRes.json().catch(() => ({}));
      if (genieRes.ok && genieData && genieData.url) {
        if (env?.DB && genieData.id) {
          try {
            await env.DB.prepare(`UPDATE bookings SET genie_transaction_id = ? WHERE booking_id = ?`)
              .bind(String(genieData.id), bookingRecord.bookingId)
              .run();
          } catch {}
        }
        return jsonResponse(
          {
            ok: true,
            bookingId: bookingRecord.bookingId,
            invoiceId: bookingRecord.invoiceId,
            sig,
            transactionId: genieData.id || "",
            paymentUrl: genieData.url
          },
          200,
          allowedOrigin
        );
      }

      console.error("Genie IPG session creation failed:", genieRes.status, genieData?.message || genieData?.error);
      return jsonError(
        "Unable to initialize payment gateway session. Please try again or contact WhatsApp dispatch.",
        422,
        allowedOrigin
      );
    }

    // 3. Explicit Sandbox Instant Voucher Fallback (`GENIE_ENV === "sandbox"` when GENIE_API_KEY is unset)
    let dispatchOutcome = { emailChannel: "none" };
    try {
      dispatchOutcome = await dispatchConfirmedBookingNotifications(env, bookingRecord, { siteOrigin });
    } catch (dispatchErr) {
      console.warn("Sandbox dispatch error:", dispatchErr);
    }

    const confirmParams = new URLSearchParams({
      id: bookingRecord.bookingId,
      inv: bookingRecord.invoiceId,
      status: "CONFIRMED_VOUCHER",
      sig
    });
    if (dispatchOutcome.emailChannel) {
      confirmParams.set("mail", dispatchOutcome.emailChannel);
    }

    const fallbackUrl = `${siteOrigin}/booking-confirmation/?${confirmParams.toString()}`;

    return jsonResponse(
      {
        ok: true,
        bookingId: bookingRecord.bookingId,
        invoiceId: bookingRecord.invoiceId,
        sig,
        usdToLkr,
        fxDate: fxQuote.date || "",
        transactionId: sandboxTxId,
        paymentUrl: fallbackUrl,
        emailChannel: dispatchOutcome.emailChannel || "none"
      },
      200,
      allowedOrigin
    );
  } catch (err) {
    console.error("create-payment unhandled error:", err);
    return jsonError("Payment gateway initialization failed.", 500, allowedOrigin);
  }
}
