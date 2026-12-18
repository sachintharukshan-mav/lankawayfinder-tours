/**
 * Shared helpers for Cloudflare Pages Google Maps proxy endpoints:
 * - Server/public env API key lookup with fail-closed 503 response
 * - Strict Origin / Referer allowlist and per-origin CORS headers
 * - Input parsing, length/character validation, and Sri Lanka coordinate bounds
 * - Shared Google Places (New) Nearby Search helper with authorized Referer
 */

export const GOOGLE_MAPS_REFERER = "https://www.lankawayfinder.tours/";
export const MAX_QUERY_LENGTH = 160;
export const MIN_QUERY_LENGTH = 2;
export const SRI_LANKA_BOUNDS = {
  minLat: 5.7,
  maxLat: 10.1,
  minLng: 79.3,
  maxLng: 82.1
};

const PLACE_ID_REGEX = /^[A-Za-z0-9_-]{2,200}$/;
const SESSION_TOKEN_REGEX = /^[A-Za-z0-9_-]{1,128}$/;
const PAGES_PREVIEW_HOST_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.lankawayfinder-tours\.pages\.dev$/;
const CONTROL_CHARS_REGEX = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/;
const STRICT_NUMBER_REGEX = /^[+-]?(?:\d+\.?\d*|\.\d+)$/;

function isLocalHostname(hostname) {
  const clean = String(hostname || "").toLowerCase();
  return clean === "localhost" || clean === "127.0.0.1" || clean === "::1" || clean === "[::1]";
}

function isAllowedOriginUrl(url, allowLocalhost = false) {
  if (!url || url.username || url.password) {
    return false;
  }

  const host = url.hostname.toLowerCase();

  if (url.protocol === "https:") {
    if (url.port) {
      return false;
    }
    return (
      host === "lankawayfinder.tours" ||
      host === "www.lankawayfinder.tours" ||
      host === "lankawayfinder-tours.pages.dev" ||
      PAGES_PREVIEW_HOST_REGEX.test(host)
    );
  }

  if (url.protocol === "http:") {
    return allowLocalhost && (host === "localhost" || host === "127.0.0.1" || host === "[::1]");
  }

  return false;
}

function parseExactOrigin(originHeader, allowLocalhost = false) {
  const trimmed = originHeader.trim();
  if (!trimmed || trimmed === "null") {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.origin !== trimmed) {
      return null;
    }
    return isAllowedOriginUrl(parsed, allowLocalhost) ? parsed.origin : null;
  } catch {
    return null;
  }
}

function parseRefererOrigin(refererHeader, allowLocalhost = false) {
  const trimmed = refererHeader.trim();
  if (!trimmed) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.origin === "null") {
      return null;
    }
    return isAllowedOriginUrl(parsed, allowLocalhost) ? parsed.origin : null;
  } catch {
    return null;
  }
}

/**
 * Evaluate request Origin, Referer, and Fetch Metadata against the allowlist.
 * Requires at least one valid allowlisted Origin or Referer, and accepts
 * http://localhost / http://127.0.0.1 origins only when requested on a local host.
 */
export function evaluateRequestCors(request) {
  const requestUrl = new URL(request.url);
  const allowLocalhost = isLocalHostname(requestUrl.hostname);

  const secFetchSite = (request.headers.get("Sec-Fetch-Site") || "").trim().toLowerCase();
  if (secFetchSite === "cross-site") {
    return { ok: false, allowedOrigin: null };
  }

  const originHeader = request.headers.get("Origin");
  const refererHeader = request.headers.get("Referer");

  let allowedOrigin = null;
  let hasValidOrigin = false;
  let hasValidReferer = false;

  if (originHeader !== null) {
    allowedOrigin = parseExactOrigin(originHeader, allowLocalhost);
    if (!allowedOrigin) {
      return { ok: false, allowedOrigin: null };
    }
    hasValidOrigin = true;
  }

  if (refererHeader !== null) {
    const refererOrigin = parseRefererOrigin(refererHeader, allowLocalhost);
    if (!refererOrigin) {
      return { ok: false, allowedOrigin: null };
    }
    hasValidReferer = true;
  }

  if (!hasValidOrigin && !hasValidReferer) {
    return { ok: false, allowedOrigin: null };
  }

  return { ok: true, allowedOrigin };
}

export function buildCorsHeaders(allowedOrigin, extraHeaders = {}) {
  const headers = {
    "Vary": "Origin",
    ...extraHeaders
  };
  if (allowedOrigin) {
    headers["Access-Control-Allow-Origin"] = allowedOrigin;
  }
  return headers;
}

export function jsonResponse(body, { status = 200, allowedOrigin = null, cacheControl = "" } = {}) {
  const extra = {
    "Content-Type": "application/json",
    "Cache-Control": cacheControl || "no-store",
    "X-Content-Type-Options": "nosniff",
    "X-Robots-Tag": "noindex, nofollow"
  };
  return new Response(JSON.stringify(body), {
    status,
    headers: buildCorsHeaders(allowedOrigin, extra)
  });
}

/**
 * Enforce Origin/Referer allowlist, handle OPTIONS preflight, and restrict methods to GET/POST.
 * Returns { allowedOrigin } on valid requests or { response } when short-circuiting.
 */
export function guardMapsProxyRequest(request) {
  const cors = evaluateRequestCors(request);
  if (!cors.ok) {
    return {
      response: jsonResponse({ error: "Forbidden origin" }, { status: 403 })
    };
  }

  if (request.method === "OPTIONS") {
    return {
      response: new Response(null, {
        status: 204,
        headers: buildCorsHeaders(cors.allowedOrigin, {
          "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type"
        })
      })
    };
  }

  if (request.method !== "GET" && request.method !== "POST") {
    return {
      response: jsonResponse(
        { error: "Method not allowed" },
        { status: 405, allowedOrigin: cors.allowedOrigin }
      )
    };
  }

  return { allowedOrigin: cors.allowedOrigin };
}

export function getGoogleMapsApiKey(env) {
  const key = env?.GOOGLE_MAPS_SERVER_KEY || env?.PUBLIC_GOOGLE_MAPS_API_KEY || "";
  return typeof key === "string" ? key.trim() : "";
}

export function googleMapsHeaders(apiKey, extra = {}) {
  return {
    "X-Goog-Api-Key": apiKey,
    "Referer": GOOGLE_MAPS_REFERER,
    ...extra
  };
}

/**
 * Parse GET searchParams or POST JSON body uniformly.
 * Returns { ok: true, get(key) } or { ok: false, error }.
 */
export async function parseRequestParams(request) {
  if (request.method === "POST") {
    let rawText = "";
    try {
      rawText = await request.text();
    } catch {
      return { ok: false, error: "Unable to read request body" };
    }

    if (!rawText.trim()) {
      return { ok: true, get: () => undefined, isPost: true };
    }

    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return { ok: false, error: "Invalid JSON request body" };
    }

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { ok: false, error: "Request body must be a JSON object" };
    }

    return {
      ok: true,
      isPost: true,
      get: (key) => parsed[key]
    };
  }

  const url = new URL(request.url);
  return {
    ok: true,
    isPost: false,
    get: (key) => url.searchParams.get(key)
  };
}

export function readStringField(params, keys) {
  let firstValue = "";
  for (const key of keys) {
    const val = params.get(key);
    if (val === undefined || val === null) {
      continue;
    }
    if (typeof val !== "string") {
      return { ok: false, error: `Invalid ${key} parameter` };
    }
    if (!firstValue && val.trim().length > 0) {
      firstValue = val;
    }
  }
  return { ok: true, value: firstValue };
}

export function validateQueryText(rawQuery) {
  if (CONTROL_CHARS_REGEX.test(rawQuery)) {
    return { ok: false, error: "Query contains invalid characters" };
  }
  const normalized = rawQuery.replace(/\s+/g, " ").trim();
  if (normalized.length > MAX_QUERY_LENGTH) {
    return { ok: false, error: `Query must be ${MAX_QUERY_LENGTH} characters or fewer` };
  }
  return { ok: true, value: normalized };
}

export function validatePlaceId(rawPlaceId) {
  if (rawPlaceId === undefined || rawPlaceId === null || rawPlaceId === "") {
    return { ok: false, error: "Missing placeId" };
  }
  if (typeof rawPlaceId !== "string") {
    return { ok: false, error: "Invalid placeId" };
  }
  const trimmed = rawPlaceId.trim();
  if (!trimmed) {
    return { ok: false, error: "Missing placeId" };
  }
  const cleanId = trimmed.startsWith("places/") ? trimmed.slice("places/".length) : trimmed;
  if (!PLACE_ID_REGEX.test(cleanId)) {
    return { ok: false, error: "Invalid placeId format" };
  }
  return { ok: true, placeId: cleanId };
}

export function validateSessionToken(rawToken) {
  if (rawToken === undefined || rawToken === null || rawToken === "") {
    return { ok: true, sessionToken: "" };
  }
  if (typeof rawToken !== "string") {
    return { ok: false, error: "Invalid sessionToken" };
  }
  const trimmed = rawToken.trim();
  if (!trimmed) {
    return { ok: true, sessionToken: "" };
  }
  if (!SESSION_TOKEN_REGEX.test(trimmed)) {
    return { ok: false, error: "Invalid sessionToken format" };
  }
  return { ok: true, sessionToken: trimmed };
}

export function parseStrictNumber(value) {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : NaN;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed || !STRICT_NUMBER_REGEX.test(trimmed)) {
      return NaN;
    }
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : NaN;
  }
  return NaN;
}

export function isWithinSriLankaBounds(lat, lng) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= SRI_LANKA_BOUNDS.minLat &&
    lat <= SRI_LANKA_BOUNDS.maxLat &&
    lng >= SRI_LANKA_BOUNDS.minLng &&
    lng <= SRI_LANKA_BOUNDS.maxLng
  );
}

/**
 * Shared Google Places API (New) Nearby Search lookup anchored to authorized Referer.
 */
export async function fetchNearestGooglePlace(
  apiKey,
  { lat, lng, radiusMeters, maxResultCount = 3, rankPreference = undefined, includePlusCode = true }
) {
  const fieldMask = includePlusCode
    ? "places.id,places.displayName,places.formattedAddress,places.location,places.plusCode"
    : "places.id,places.displayName,places.formattedAddress,places.location";

  const body = {
    maxResultCount,
    languageCode: "en",
    locationRestriction: {
      circle: {
        center: { latitude: lat, longitude: lng },
        radius: radiusMeters
      }
    }
  };
  if (rankPreference) {
    body.rankPreference = rankPreference;
  }

  try {
    const res = await fetch("https://places.googleapis.com/v1/places:searchNearby", {
      method: "POST",
      headers: googleMapsHeaders(apiKey, {
        "Content-Type": "application/json",
        "X-Goog-FieldMask": fieldMask
      }),
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(4500)
    });

    if (!res.ok) {
      return null;
    }
    const data = await res.json().catch(() => null);
    return data?.places?.[0] || null;
  } catch {
    return null;
  }
}

const MAX_TOS_CACHE_SECONDS = 30 * 24 * 60 * 60; // Cap <= 30 days per Google Maps Platform Terms
const MEMORY_CACHE_MAX_ENTRIES = 250;
const memoryMapsCache = new Map();

export function normalizeCoord(value, decimals = 4) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Number(num.toFixed(decimals));
}

function clampCacheTtl(ttlSeconds) {
  const numeric = Number(ttlSeconds);
  if (!Number.isFinite(numeric) || numeric <= 0) return 0;
  return Math.min(Math.floor(numeric), MAX_TOS_CACHE_SECONDS);
}

function getEdgeDefaultCache() {
  try {
    if (typeof caches !== "undefined" && caches && caches.default) {
      return caches.default;
    }
  } catch {
    // Non-Workers environments (e.g., local Node preview) fall back to memoryMapsCache.
  }
  return null;
}

/**
 * Reads cached Google Maps JSON data from isolate memory first, then Cloudflare Cache API.
 * Returns `{ hit: true, data, source }` or `{ hit: false }`.
 */
export async function readGoogleMapsCache(cacheKey, ttlSeconds = MAX_TOS_CACHE_SECONDS) {
  const ttl = clampCacheTtl(ttlSeconds);
  if (!ttl || !cacheKey) return { hit: false };

  const now = Date.now();
  const memHit = memoryMapsCache.get(cacheKey);
  if (memHit && memHit.expiresAt > now) {
    memoryMapsCache.delete(cacheKey);
    memoryMapsCache.set(cacheKey, memHit);
    return { hit: true, data: memHit.data, source: "HIT-MEM" };
  }
  if (memHit) {
    memoryMapsCache.delete(cacheKey);
  }

  const edgeCache = getEdgeDefaultCache();
  if (edgeCache) {
    try {
      const cacheRequest = new Request(`https://www.lankawayfinder.tours/__cache/maps/${encodeURIComponent(cacheKey)}`);
      const matched = await edgeCache.match(cacheRequest);
      if (matched) {
        const cachedPayload = await matched.json().catch(() => null);
        if (cachedPayload !== null) {
          if (memoryMapsCache.size >= MEMORY_CACHE_MAX_ENTRIES) {
            const oldestKey = memoryMapsCache.keys().next().value;
            if (oldestKey !== undefined) memoryMapsCache.delete(oldestKey);
          }
          memoryMapsCache.set(cacheKey, { data: cachedPayload, expiresAt: now + ttl * 1000 });
          return { hit: true, data: cachedPayload, source: "HIT-EDGE" };
        }
      }
    } catch {
      // Ignore edge cache read failures and fetch fresh.
    }
  }

  return { hit: false };
}

/**
 * Shared Cloudflare edge + isolate memory cache with strict <=30-day ToS TTL cap.
 * Stores plain JSON payloads so dynamic CORS/Vary headers stay request-scoped.
 */
export async function withGoogleMapsCache(
  cacheKey,
  ttlSeconds,
  fetcher,
  shouldCache = (val) => Boolean(val)
) {
  const ttl = clampCacheTtl(ttlSeconds);
  if (!ttl || !cacheKey) {
    return { data: await fetcher(), cacheStatus: "BYPASS" };
  }

  const existing = await readGoogleMapsCache(cacheKey, ttl);
  if (existing.hit) {
    return { data: existing.data, cacheStatus: existing.source };
  }

  const fresh = await fetcher();
  if (fresh !== null && fresh !== undefined && shouldCache(fresh)) {
    const now = Date.now();
    if (memoryMapsCache.size >= MEMORY_CACHE_MAX_ENTRIES) {
      const oldestKey = memoryMapsCache.keys().next().value;
      if (oldestKey !== undefined) memoryMapsCache.delete(oldestKey);
    }
    memoryMapsCache.set(cacheKey, { data: fresh, expiresAt: now + ttl * 1000 });

    const edgeCache = getEdgeDefaultCache();
    if (edgeCache) {
      try {
        const cacheRequest = new Request(`https://www.lankawayfinder.tours/__cache/maps/${encodeURIComponent(cacheKey)}`);
        await edgeCache.put(
          cacheRequest,
          new Response(JSON.stringify(fresh), {
            headers: {
              "Content-Type": "application/json; charset=utf-8",
              "Cache-Control": `public, max-age=${ttl}`
            }
          })
        );
      } catch {
        // Ignore non-fatal cache write errors.
      }
    }
  }

  return { data: fresh, cacheStatus: "MISS" };
}

function pickCleanReverseGeocodeResult(results) {
  if (!Array.isArray(results) || results.length === 0) return null;
  const nonPlusNonCountry = results.find(
    (item) =>
      item?.formattedAddress &&
      Array.isArray(item.types) &&
      !item.types.includes("plus_code") &&
      !(item.types.length === 1 && item.types[0] === "country") &&
      !(item.types.includes("country") && item.types.includes("political") && item.types.length <= 2)
  );
  if (nonPlusNonCountry) return nonPlusNonCountry;

  const nonPlus = results.find(
    (item) =>
      item?.formattedAddress &&
      (!Array.isArray(item.types) || !item.types.includes("plus_code"))
  );
  return nonPlus || results[0] || null;
}

function deriveShortLocationName(result, lat, lng) {
  const line0 = String(result?.postalAddress?.addressLines?.[0] || "").trim();
  const locality = String(result?.postalAddress?.locality || "").trim();
  const formatted = String(result?.formattedAddress || "").trim();

  const plusCodePrefix = /^[23456789CFGHJMPQRVWX]{4,8}\+[23456789CFGHJMPQRVWX]{2,4},?\s*/i;
  if (line0 && !plusCodePrefix.test(line0)) {
    return line0;
  }
  if (formatted) {
    const cleaned = formatted.replace(plusCodePrefix, "").trim();
    const firstPart = cleaned.split(",")[0]?.trim() || "";
    if (firstPart && firstPart.toLowerCase() !== "sri lanka") {
      return firstPart;
    }
  }
  if (locality) return locality;
  return `Map Pin (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
}

/**
 * Reverse geocode coordinates using Google Geocoding API v4 (Essentials SKU),
 * falling back to a single 1,500m Places Nearby Search only if v4 returns nothing useful.
 */
export async function reverseGeocodeGoogleCoords(apiKey, lat, lng) {
  const coordFallbackName = `Map Pin (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
  const coordFallbackAddr = `${lat.toFixed(5)}, ${lng.toFixed(5)}, Sri Lanka`;

  try {
    const geoRes = await fetch(
      `https://geocode.googleapis.com/v4/geocode/location/${lat},${lng}?languageCode=en`,
      {
        headers: googleMapsHeaders(apiKey, {
          "X-Goog-FieldMask": "results.placeId,results.formattedAddress,results.postalAddress,results.types"
        }),
        signal: AbortSignal.timeout(4500)
      }
    );

    if (geoRes.ok) {
      const geoData = await geoRes.json().catch(() => null);
      const picked = pickCleanReverseGeocodeResult(geoData?.results);
      const pickedTypes = Array.isArray(picked?.types) ? picked.types : [];
      const isOnlyPlusOrCountry =
        pickedTypes.includes("plus_code") ||
        (pickedTypes.includes("country") && pickedTypes.length <= 2);

      if (picked && picked.formattedAddress && !isOnlyPlusOrCountry) {
        return {
          placeId: String(picked.placeId || ""),
          name: deriveShortLocationName(picked, lat, lng),
          address: String(picked.formattedAddress),
          source: "google-geocode-v4"
        };
      }
    }
  } catch {
    // Fall through to single Nearby Search fallback
  }

  const nearest = await fetchNearestGooglePlace(apiKey, {
    lat,
    lng,
    radiusMeters: 1500.0,
    maxResultCount: 1,
    rankPreference: "DISTANCE",
    includePlusCode: false
  });

  if (nearest) {
    const nearestName = nearest.displayName?.text || "";
    return {
      placeId: nearest.id || "",
      name: nearestName || coordFallbackName,
      address: nearest.formattedAddress || (nearestName ? `${nearestName}, Sri Lanka` : coordFallbackAddr),
      source: "places-nearby-fallback"
    };
  }

  return {
    placeId: "",
    name: coordFallbackName,
    address: coordFallbackAddr,
    source: "coordinates"
  };
}

/**
 * Collapses consecutive stops whose coordinates match at `precision` decimal places.
 * Non-adjacent returns to an earlier base are preserved.
 */
export function collapseConsecutiveStops(stops, precision = 4) {
  if (!Array.isArray(stops) || stops.length === 0) return [];
  const decimals = Number.isInteger(precision) && precision >= 0 && precision <= 8 ? precision : 4;
  const result = [];
  let prevKey = "";

  for (const stop of stops) {
    if (!stop || typeof stop !== "object") continue;
    const lat = Number(stop.lat);
    const lng = Number(stop.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const key = `${normalizeCoord(lat, decimals).toFixed(decimals)},${normalizeCoord(lng, decimals).toFixed(decimals)}`;
    if (key === prevKey) continue;
    prevKey = key;
    result.push({ lat, lng });
  }
  return result;
}

/**
 * Computes a deterministic route cache key (`routes:v2:<32-char sha256 hex>`)
 * from stop coordinates normalized to 4 decimal places using Web Crypto.
 */
export async function buildMultiStopRouteCacheKey(stops) {
  const canonical = (Array.isArray(stops) ? stops : [])
    .filter((s) => s && Number.isFinite(Number(s.lat)) && Number.isFinite(Number(s.lng)))
    .map((s) => `${normalizeCoord(s.lat, 4).toFixed(4)},${normalizeCoord(s.lng, 4).toFixed(4)}`)
    .join("|");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonical));
  const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
  return `routes:v2:${hex.slice(0, 32)}`;
}

/**
 * Partitions a stop sequence into overlapping segments of at most `maxStops` stops
 * (so `intermediates.length <= maxStops - 2`, staying within Routes Essentials' 10-intermediate limit).
 */
export function partitionMultiStopSegments(stops, maxStops = 12) {
  if (!Array.isArray(stops) || stops.length < 2) return [];
  const cap = Math.max(2, Math.floor(maxStops));
  if (stops.length <= cap) {
    return [stops.slice()];
  }
  const segments = [];
  let start = 0;
  while (start < stops.length - 1) {
    const end = Math.min(stops.length, start + cap);
    segments.push(stops.slice(start, end));
    if (end >= stops.length) break;
    start = end - 1;
  }
  return segments;
}

const MULTI_STOP_ROUTE_FIELD_MASK =
  "routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline,routes.legs.distanceMeters,routes.legs.duration";

export function decodePolyline(encoded) {
  const points = [];
  let index = 0;
  const len = encoded.length;
  let lat = 0;
  let lng = 0;

  while (index < len) {
    let b;
    let shift = 0;
    let result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    const dlat = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
    lat += dlat;

    shift = 0;
    result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    const dlng = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
    lng += dlng;

    points.push([lat / 1e5, lng / 1e5]);
  }
  return points;
}

export function parseRouteDurationSeconds(rawDuration) {
  if (typeof rawDuration === "number") {
    return Number.isFinite(rawDuration) ? rawDuration : 0;
  }
  const parsed = Number.parseFloat(String(rawDuration || "0").replace(/s$/i, ""));
  return Number.isFinite(parsed) ? parsed : 0;
}

function appendStitchedCoordinates(allCoords, segCoords) {
  if (!Array.isArray(segCoords) || segCoords.length === 0) return;
  if (allCoords.length > 0) {
    const prev = allCoords[allCoords.length - 1];
    const first = segCoords[0];
    if (Math.abs(prev[0] - first[0]) < 5e-5 && Math.abs(prev[1] - first[1]) < 5e-5) {
      for (let i = 1; i < segCoords.length; i++) {
        allCoords.push(segCoords[i]);
      }
      return;
    }
  }
  allCoords.push(...segCoords);
}

async function fetchGoogleMultiStopBatch(apiKey, segment) {
  const originStop = segment[0];
  const destStop = segment[segment.length - 1];
  const intermediateStops = segment.slice(1, -1);

  const payload = {
    origin: { location: { latLng: { latitude: originStop.lat, longitude: originStop.lng } } },
    destination: { location: { latLng: { latitude: destStop.lat, longitude: destStop.lng } } },
    travelMode: "DRIVE",
    routingPreference: "TRAFFIC_UNAWARE",
    polylineQuality: "HIGH_QUALITY"
  };

  if (intermediateStops.length > 0) {
    payload.intermediates = intermediateStops.map((s) => ({
      location: { latLng: { latitude: s.lat, longitude: s.lng } }
    }));
  }

  const gmpRes = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
    method: "POST",
    headers: googleMapsHeaders(apiKey, {
      "Content-Type": "application/json",
      "X-Goog-FieldMask": MULTI_STOP_ROUTE_FIELD_MASK
    }),
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(7000)
  });

  const gmpData = await gmpRes.json().catch(() => ({}));
  const route = gmpData.routes?.[0];
  if (!gmpRes.ok || !route || typeof route.distanceMeters !== "number" || route.distanceMeters < 0) {
    return null;
  }

  const encoded = route.polyline?.encodedPolyline || "";
  if (!encoded) {
    return null;
  }
  const coordinates = decodePolyline(encoded);
  if (!Array.isArray(coordinates) || coordinates.length < 2) {
    return null;
  }
  const legs =
    Array.isArray(route.legs) && route.legs.length > 0
      ? route.legs.map((leg) => ({
          distanceKm: Math.round((Number(leg?.distanceMeters) || 0) / 1000),
          durationMins: Math.round(parseRouteDurationSeconds(leg?.duration) / 60)
        }))
      : [
          {
            distanceKm: Math.round(route.distanceMeters / 1000),
            durationMins: Math.round(parseRouteDurationSeconds(route.duration) / 60)
          }
        ];

  return {
    distanceMeters: route.distanceMeters,
    durationSec: parseRouteDurationSeconds(route.duration),
    coordinates,
    legs
  };
}

/**
 * Computes a batched Google Routes API v2 multi-stop route (<= 10 intermediates per batch)
 * matching the canonical `routes:v2:*` cache payload shape shared by route-directions & create-payment.
 */
export async function computeGoogleMultiStopRoute(apiKey, collapsed) {
  const segments = partitionMultiStopSegments(collapsed, 12);
  let totalMeters = 0;
  let totalDurationSec = 0;
  const allCoords = [];
  const allLegs = [];

  for (const segment of segments) {
    const batch = await fetchGoogleMultiStopBatch(apiKey, segment);
    if (!batch) {
      return null;
    }
    totalMeters += batch.distanceMeters;
    totalDurationSec += batch.durationSec;
    appendStitchedCoordinates(allCoords, batch.coordinates);
    allLegs.push(...batch.legs);
  }

  return {
    provider: "google-routes-v2",
    batches: segments.length,
    collapsedStopCount: collapsed.length,
    distanceKm: totalMeters > 0 ? Math.max(1, Math.round(totalMeters / 1000)) : 0,
    durationMins: totalDurationSec > 0 ? Math.max(1, Math.round(totalDurationSec / 60)) : 0,
    coordinates: allCoords,
    legs: allLegs
  };
}
