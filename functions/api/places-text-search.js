/**
 * Cloudflare Pages Function: /api/places-text-search
 * Resolves free-form pasted street addresses, Plus Codes, villas, or raw GPS coordinates
 * in Sri Lanka to exact { lat, lng, name, address, placeId } using Google Maps Places API (New) Text Search.
 */

import {
  MIN_QUERY_LENGTH,
  SRI_LANKA_BOUNDS,
  getGoogleMapsApiKey,
  googleMapsHeaders,
  guardMapsProxyRequest,
  isWithinSriLankaBounds,
  jsonResponse,
  normalizeCoord,
  parseRequestParams,
  parseStrictNumber,
  readStringField,
  reverseGeocodeGoogleCoords,
  validateQueryText,
  withGoogleMapsCache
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
      const nLat = normalizeCoord(lat);
      const nLng = normalizeCoord(lng);

      const { data: resolved } = await withGoogleMapsCache(
        `revgeo:v1:${nLat},${nLng}`,
        604800, // 7 days (<= 30-day Google Maps ToS limit)
        () => reverseGeocodeGoogleCoords(apiKey, nLat, nLng),
        (val) => Boolean(val && val.source && val.source !== "coordinates")
      );

      return jsonResponse(
        {
          lat,
          lng,
          placeId: resolved?.placeId || "",
          name: resolved?.name || `Pinned Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
          address: resolved?.address || `${lat.toFixed(5)}, ${lng.toFixed(5)}, Sri Lanka`,
          source: "coordinates"
        },
        { allowedOrigin, cacheControl: "private, max-age=3600" }
      );
    }

    // 2. Append "Sri Lanka" if not already present so street addresses and Plus Codes stay anchored to LK
    const searchText = /sri\s*lanka/i.test(query) ? query : `${query}, Sri Lanka`;
    const normalizedQueryKey = `textsearch:v1:${query.toLowerCase().replace(/\s+/g, " ").trim()}`;

    const { data: searchResult } = await withGoogleMapsCache(
      normalizedQueryKey,
      604800, // 7 days (<= 30-day Google Maps ToS limit)
      async () => {
        const requestBody = {
          textQuery: searchText,
          regionCode: "LK",
          languageCode: "en",
          locationRestriction: {
            rectangle: {
              low: { latitude: SRI_LANKA_BOUNDS.minLat, longitude: SRI_LANKA_BOUNDS.minLng },
              high: { latitude: SRI_LANKA_BOUNDS.maxLat, longitude: SRI_LANKA_BOUNDS.maxLng }
            }
          }
        };

        let gmpRes;
        try {
          gmpRes = await fetch("https://places.googleapis.com/v1/places:searchText", {
            method: "POST",
            headers: googleMapsHeaders(apiKey, {
              "Content-Type": "application/json",
              "X-Goog-FieldMask": "places.id,places.displayName,places.formattedAddress,places.location,places.plusCode"
            }),
            body: JSON.stringify(requestBody),
            signal: AbortSignal.timeout(6500)
          });
        } catch (fetchErr) {
          console.warn("Google Places text search upstream timeout/network:", fetchErr?.message || fetchErr);
          return {
            ok: false,
            status: fetchErr?.name === "TimeoutError" ? 504 : 502
          };
        }

        const data = await gmpRes.json().catch(() => ({}));
        const topPlace = data.places?.[0];

        if (
          !gmpRes.ok ||
          !topPlace?.location ||
          !Number.isFinite(topPlace.location.latitude) ||
          !Number.isFinite(topPlace.location.longitude) ||
          !isWithinSriLankaBounds(topPlace.location.latitude, topPlace.location.longitude)
        ) {
          if (!gmpRes.ok) {
            console.error("Google Places text search failed:", gmpRes.status, data.error?.message);
          }
          return {
            ok: false,
            status: gmpRes.ok ? 404 : (gmpRes.status >= 400 && gmpRes.status < 500 ? 400 : 502)
          };
        }

        return {
          ok: true,
          payload: {
            lat: topPlace.location.latitude,
            lng: topPlace.location.longitude,
            placeId: topPlace.id || "",
            name: topPlace.displayName?.text || query,
            address: topPlace.formattedAddress || searchText,
            plusCode: topPlace.plusCode?.compoundCode || topPlace.plusCode?.globalCode || "",
            source: "places-text-search"
          }
        };
      },
      (val) => Boolean(val && val.ok && val.payload)
    );

    if (!searchResult?.ok) {
      return jsonResponse(
        { error: "No matching address found in Sri Lanka" },
        { status: searchResult?.status || 404, allowedOrigin }
      );
    }

    return jsonResponse(
      searchResult.payload,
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
