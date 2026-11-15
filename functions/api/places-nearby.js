/**
 * Cloudflare Pages Function: /api/places-nearby
 * Reverse-resolves any clicked or dragged Sri Lanka map pin { lat, lng }
 * to the nearest Google address/place using Geocoding API v4 (Essentials) with
 * single Nearby Search fallback and 7-day edge+memory caching.
 */

import {
  getGoogleMapsApiKey,
  guardMapsProxyRequest,
  isWithinSriLankaBounds,
  jsonResponse,
  normalizeCoord,
  parseRequestParams,
  parseStrictNumber,
  reverseGeocodeGoogleCoords,
  withGoogleMapsCache
} from "./_lib/google-maps.js";

export async function onRequest(context) {
  const { request, env } = context;

  const guard = guardMapsProxyRequest(request);
  if (guard.response) {
    return guard.response;
  }
  const { allowedOrigin } = guard;

  try {
    const params = await parseRequestParams(request);
    if (!params.ok) {
      return jsonResponse({ error: params.error }, { status: 400, allowedOrigin });
    }

    const lat = parseStrictNumber(params.get("lat"));
    const lng = parseStrictNumber(params.get("lng"));

    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return jsonResponse(
        { error: "Missing or invalid lat/lng coordinates" },
        { status: 400, allowedOrigin }
      );
    }

    if (!isWithinSriLankaBounds(lat, lng)) {
      return jsonResponse(
        { error: "Pinned coordinates must be inside Sri Lanka" },
        { status: 400, allowedOrigin }
      );
    }

    const apiKey = getGoogleMapsApiKey(env);
    if (!apiKey) {
      return jsonResponse(
        { error: "Google Maps API key not configured" },
        { status: 503, allowedOrigin }
      );
    }

    const nLat = normalizeCoord(lat);
    const nLng = normalizeCoord(lng);

    const { data: resolved } = await withGoogleMapsCache(
      `revgeo:v1:${nLat},${nLng}`,
      604800, // 7 days (<= 30-day Google Maps ToS limit)
      () => reverseGeocodeGoogleCoords(apiKey, nLat, nLng),
      (val) => Boolean(val && val.source && val.source !== "coordinates")
    );

    const coordFallbackName = `Map Pin (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
    const coordFallbackAddr = `${lat.toFixed(5)}, ${lng.toFixed(5)}, Sri Lanka`;

    return jsonResponse(
      {
        lat,
        lng,
        placeId: resolved?.placeId || "",
        name: resolved?.name || coordFallbackName,
        address: resolved?.address || coordFallbackAddr,
        plusCode: "",
        source: resolved?.source || "coordinates"
      },
      { allowedOrigin, cacheControl: "private, max-age=1800" }
    );
  } catch (err) {
    console.error("Places nearby exception:", err);
    return jsonResponse(
      { error: "Nearby lookup failed" },
      { status: 500, allowedOrigin }
    );
  }
}
