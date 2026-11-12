/**
 * Cloudflare Pages Function: /api/places-text-search
 * Resolves free-form pasted street addresses, Plus Codes, villas, or raw GPS coordinates
 * in Sri Lanka to exact { lat, lng, name, address, placeId } using Google Maps Places API (New) Text Search.
 */

import {
  MIN_QUERY_LENGTH,
  fetchNearestGooglePlace,
  getGoogleMapsApiKey,
  googleMapsHeaders,
  guardMapsProxyRequest,
  isWithinSriLankaBounds,
  jsonResponse,
  parseRequestParams,
  parseStrictNumber,
  readStringField,
  validateQueryText
} from "./_lib/google-maps.js";

const CMB_AIRPORT = { latitude: 7.1808, longitude: 79.8841 };
const RAW_COORDS_REGEX = /^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/;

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

    const queryKeys = params.isPost ? ["query", "textQuery"] : ["q", "query"];
    const queryField = readStringField(params, queryKeys);
    if (!queryField.ok) {
      return jsonResponse({ error: queryField.error }, { status: 400, allowedOrigin });
    }

    const queryCheck = validateQueryText(queryField.value);
    if (!queryCheck.ok) {
      return jsonResponse({ error: queryCheck.error }, { status: 400, allowedOrigin });
    }
    const query = queryCheck.value;

    if (!query || query.length < MIN_QUERY_LENGTH) {
      return jsonResponse({ error: "Query too short" }, { status: 400, allowedOrigin });
    }

    const coordMatch = query.match(RAW_COORDS_REGEX);
    let parsedCoords = null;
    if (coordMatch) {
      const lat = parseStrictNumber(coordMatch[1]);
      const lng = parseStrictNumber(coordMatch[2]);
      if (!isWithinSriLankaBounds(lat, lng)) {
        return jsonResponse(
          { error: "Coordinates must be inside Sri Lanka" },
          { status: 400, allowedOrigin }
        );
      }
      parsedCoords = { lat, lng };
    }

    const apiKey = getGoogleMapsApiKey(env);
    if (!apiKey) {
      return jsonResponse(
        { error: "Google Maps API key not configured" },
        { status: 503, allowedOrigin }
      );
    }

    // 1. Raw decimal GPS coordinates inside Sri Lanka
    if (parsedCoords) {
      const { lat, lng } = parsedCoords;
      const nearest = await fetchNearestGooglePlace(apiKey, {
        lat,
        lng,
        radiusMeters: 500.0,
        maxResultCount: 1,
        includePlusCode: false
      });

      return jsonResponse(
        {
          lat,
          lng,
          placeId: nearest?.id || "",
          name: nearest?.displayName?.text || `Pinned Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
          address: nearest?.formattedAddress || `${lat.toFixed(5)}, ${lng.toFixed(5)}, Sri Lanka`,
          source: "coordinates"
        },
        { allowedOrigin, cacheControl: "private, max-age=3600" }
      );
    }

    // 2. Append "Sri Lanka" if not already present so street addresses and Plus Codes stay anchored to LK
    const isPickup = params.isPost
      ? Boolean(params.get("isPickup"))
      : params.get("isPickup") === "true";

    const searchText = /sri\s*lanka/i.test(query) ? query : `${query}, Sri Lanka`;

    const requestBody = {
      textQuery: searchText,
      regionCode: "LK",
      languageCode: "en"
    };

    if (isPickup) {
      requestBody.locationBias = {
        circle: {
          center: CMB_AIRPORT,
          radius: 25000.0
        }
      };
    }

    const gmpRes = await fetch("https://places.googleapis.com/v1/places:searchText", {
      method: "POST",
      headers: googleMapsHeaders(apiKey, {
        "Content-Type": "application/json",
        "X-Goog-FieldMask": "places.id,places.displayName,places.formattedAddress,places.location,places.plusCode"
      }),
      body: JSON.stringify(requestBody),
      signal: AbortSignal.timeout(5000)
    });

    const data = await gmpRes.json().catch(() => ({}));
    const topPlace = data.places?.[0];

    if (
      !gmpRes.ok ||
      !topPlace?.location ||
      !Number.isFinite(topPlace.location.latitude) ||
      !Number.isFinite(topPlace.location.longitude)
    ) {
      if (!gmpRes.ok) {
        console.error("Google Places text search failed:", gmpRes.status, data.error?.message);
      }
      return jsonResponse(
        { error: "No matching address found in Sri Lanka" },
        { status: gmpRes.ok ? 404 : (gmpRes.status >= 400 && gmpRes.status < 500 ? 400 : 502), allowedOrigin }
      );
    }

    return jsonResponse(
      {
        lat: topPlace.location.latitude,
        lng: topPlace.location.longitude,
        placeId: topPlace.id || "",
        name: topPlace.displayName?.text || query,
        address: topPlace.formattedAddress || searchText,
        plusCode: topPlace.plusCode?.compoundCode || topPlace.plusCode?.globalCode || "",
        source: "places-text-search"
      },
      { allowedOrigin, cacheControl: "private, max-age=3600" }
    );
  } catch (err) {
    console.error("Places text search exception:", err);
    return jsonResponse(
      { error: "Places text search failed" },
      { status: 500, allowedOrigin }
    );
  }
}
