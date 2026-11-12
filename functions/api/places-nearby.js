/**
 * Cloudflare Pages Function: /api/places-nearby
 * Reverse-resolves any clicked or dragged Sri Lanka map pin { lat, lng }
 * to the nearest Google Place (hotel, villa, street, landmark, or Plus Code)
 * using Google Maps Places API (New) Nearby Search with authorized Referer.
 */

import {
  fetchNearestGooglePlace,
  getGoogleMapsApiKey,
  guardMapsProxyRequest,
  isWithinSriLankaBounds,
  jsonResponse,
  parseRequestParams,
  parseStrictNumber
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

    // 1. Check tight 500m radius first for exact villa/hotel/landmark
    let nearest = await fetchNearestGooglePlace(apiKey, {
      lat,
      lng,
      radiusMeters: 500.0,
      maxResultCount: 3,
      rankPreference: "DISTANCE",
      includePlusCode: true
    });

    // 2. Widen to 2,000m for rural beach / hill-country tea estate drops
    if (!nearest) {
      nearest = await fetchNearestGooglePlace(apiKey, {
        lat,
        lng,
        radiusMeters: 2000.0,
        maxResultCount: 3,
        rankPreference: "DISTANCE",
        includePlusCode: true
      });
    }

    const coordFallbackName = `Map Pin (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
    const nearestName = nearest?.displayName?.text || "";
    const resolvedName = nearestName || coordFallbackName;
    const resolvedAddress =
      nearest?.formattedAddress ||
      (nearestName ? `${nearestName}, Sri Lanka` : `${lat.toFixed(5)}, ${lng.toFixed(5)}, Sri Lanka`);

    return jsonResponse(
      {
        lat,
        lng,
        placeId: nearest?.id || "",
        name: resolvedName,
        address: resolvedAddress,
        plusCode: nearest?.plusCode?.compoundCode || nearest?.plusCode?.globalCode || "",
        source: nearest ? "places-nearby" : "coordinates"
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
