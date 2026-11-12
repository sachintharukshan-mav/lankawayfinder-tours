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

  const res = await fetch("https://places.googleapis.com/v1/places:searchNearby", {
    method: "POST",
    headers: googleMapsHeaders(apiKey, {
      "Content-Type": "application/json",
      "X-Goog-FieldMask": fieldMask
    }),
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(5000)
  });

  if (!res.ok) {
    return null;
  }
  const data = await res.json().catch(() => null);
  return data?.places?.[0] || null;
}
