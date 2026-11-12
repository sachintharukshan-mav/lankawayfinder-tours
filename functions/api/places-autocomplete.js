/**
 * Cloudflare Pages Function: /api/places-autocomplete
 * Proxy to Google Maps Places API (New) with authorized Referer and origin restrictions.
 */

import {
  MIN_QUERY_LENGTH,
  getGoogleMapsApiKey,
  googleMapsHeaders,
  guardMapsProxyRequest,
  jsonResponse,
  parseRequestParams,
  readStringField,
  validateQueryText,
  validateSessionToken
} from "./_lib/google-maps.js";

const CMB_AIRPORT_COORDS = { lat: 7.1808, lng: 79.8841 };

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
      return jsonResponse({ suggestions: [], error: params.error }, { status: 400, allowedOrigin });
    }

    const queryKeys = params.isPost ? ["query", "q", "input"] : ["query", "q"];
    const queryField = readStringField(params, queryKeys);
    if (!queryField.ok) {
      return jsonResponse({ suggestions: [], error: queryField.error }, { status: 400, allowedOrigin });
    }

    const queryCheck = validateQueryText(queryField.value);
    if (!queryCheck.ok) {
      return jsonResponse({ suggestions: [], error: queryCheck.error }, { status: 400, allowedOrigin });
    }
    const query = queryCheck.value;

    const tokenField = readStringField(params, ["sessionToken"]);
    if (!tokenField.ok) {
      return jsonResponse({ suggestions: [], error: tokenField.error }, { status: 400, allowedOrigin });
    }
    const tokenCheck = validateSessionToken(tokenField.value);
    if (!tokenCheck.ok) {
      return jsonResponse({ suggestions: [], error: tokenCheck.error }, { status: 400, allowedOrigin });
    }
    const sessionToken = tokenCheck.sessionToken;

    if (!query || query.length < MIN_QUERY_LENGTH) {
      return jsonResponse({ suggestions: [] }, { allowedOrigin });
    }

    const apiKey = getGoogleMapsApiKey(env);
    if (!apiKey) {
      return jsonResponse(
        { error: "Google Maps API key not configured" },
        { status: 503, allowedOrigin }
      );
    }

    const isPickup = params.isPost
      ? Boolean(params.get("isPickup"))
      : params.get("isPickup") === "true" || params.get("type") === "from";

    const payload = {
      input: query,
      includedRegionCodes: ["lk"],
      languageCode: "en"
    };

    if (sessionToken) {
      payload.sessionToken = sessionToken;
    }

    if (isPickup) {
      payload.locationBias = {
        circle: {
          center: { latitude: CMB_AIRPORT_COORDS.lat, longitude: CMB_AIRPORT_COORDS.lng },
          radius: 25000.0 // Google Maps Places API (New) max radius is 50,000m
        }
      };
    }

    const gmpRes = await fetch("https://places.googleapis.com/v1/places:autocomplete", {
      method: "POST",
      headers: googleMapsHeaders(apiKey, { "Content-Type": "application/json" }),
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(5000)
    });

    const data = await gmpRes.json().catch(() => ({}));

    if (!gmpRes.ok) {
      console.error("Google Places autocomplete failed:", gmpRes.status, data.error?.message);
      return jsonResponse(
        { suggestions: [], error: "Google Places lookup failed" },
        { status: gmpRes.status >= 400 && gmpRes.status < 500 ? 400 : 502, allowedOrigin }
      );
    }

    if (!Array.isArray(data.suggestions)) {
      return jsonResponse(
        { suggestions: [] },
        { allowedOrigin, cacheControl: "private, max-age=300" }
      );
    }

    const suggestions = data.suggestions.map((s) => {
      const pred = s.placePrediction || {};
      const placeId = pred.placeId || pred.place?.replace("places/", "") || "";
      const mainText = pred.structuredFormat?.mainText?.text || pred.text?.text || query;
      const secondaryText = pred.structuredFormat?.secondaryText?.text || "";
      const fullText = pred.text?.text || `${mainText}${secondaryText ? `, ${secondaryText}` : ""}`;
      return {
        placeId,
        mainText,
        secondaryText,
        fullText
      };
    });

    return jsonResponse(
      { suggestions },
      { allowedOrigin, cacheControl: "private, max-age=300" }
    );
  } catch (err) {
    console.error("Autocomplete exception:", err);
    return jsonResponse(
      { suggestions: [], error: "Autocomplete request failed" },
      { status: 500, allowedOrigin }
    );
  }
}
