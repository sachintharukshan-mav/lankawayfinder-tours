/**
 * Cloudflare Pages Function: /api/places-details
 * Fetches place coordinates and address from Google Maps Places API (New) with authorized Referer.
 */

import {
  getGoogleMapsApiKey,
  googleMapsHeaders,
  guardMapsProxyRequest,
  isWithinSriLankaBounds,
  jsonResponse,
  parseRequestParams,
  readStringField,
  validatePlaceId,
  validateSessionToken,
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

    const idField = readStringField(params, ["placeId", "id"]);
    if (!idField.ok) {
      return jsonResponse({ error: idField.error }, { status: 400, allowedOrigin });
    }

    const idCheck = validatePlaceId(idField.value);
    if (!idCheck.ok) {
      return jsonResponse({ error: idCheck.error }, { status: 400, allowedOrigin });
    }
    const cleanId = idCheck.placeId;

    const tokenField = readStringField(params, ["sessionToken"]);
    if (!tokenField.ok) {
      return jsonResponse({ error: tokenField.error }, { status: 400, allowedOrigin });
    }
    const tokenCheck = validateSessionToken(tokenField.value);
    if (!tokenCheck.ok) {
      return jsonResponse({ error: tokenCheck.error }, { status: 400, allowedOrigin });
    }
    const sessionToken = tokenCheck.sessionToken;

    const apiKey = getGoogleMapsApiKey(env);
    if (!apiKey) {
      return jsonResponse(
        { error: "Google Maps API key not configured" },
        { status: 503, allowedOrigin }
      );
    }

    const fetchLivePlaceDetails = async () => {
      let targetUrl = `https://places.googleapis.com/v1/places/${encodeURIComponent(cleanId)}`;
      if (sessionToken) {
        targetUrl += `?sessionToken=${encodeURIComponent(sessionToken)}`;
      }

      // Essentials field mask (id,formattedAddress,location) avoids Place Details Pro SKU billing
      const gmpRes = await fetch(targetUrl, {
        headers: googleMapsHeaders(apiKey, {
          "X-Goog-FieldMask": "id,formattedAddress,location"
        }),
        signal: AbortSignal.timeout(5000)
      });

      const data = await gmpRes.json().catch(() => ({}));

      if (
        !gmpRes.ok ||
        !data.location ||
        !Number.isFinite(data.location.latitude) ||
        !Number.isFinite(data.location.longitude)
      ) {
        if (!gmpRes.ok) {
          console.error("Google Place details failed:", gmpRes.status, data.error?.message);
        }
        return {
          ok: false,
          status: gmpRes.ok ? 404 : (gmpRes.status >= 400 && gmpRes.status < 500 ? 400 : 502),
          error: "Could not resolve place location"
        };
      }

      if (!isWithinSriLankaBounds(data.location.latitude, data.location.longitude)) {
        return {
          ok: false,
          status: 400,
          error: "Selected place is outside Sri Lanka service bounds"
        };
      }

      return {
        ok: true,
        payload: {
          lat: data.location.latitude,
          lng: data.location.longitude,
          name: "",
          address: data.formattedAddress || ""
        }
      };
    };

    // Only reuse/store cache when no Autocomplete sessionToken is attached so billed sessions close cleanly.
    const result = sessionToken
      ? await fetchLivePlaceDetails()
      : (
          await withGoogleMapsCache(
            `placedetails:v1:${cleanId}`,
            604800, // 7 days (<= 30-day Google Maps ToS limit)
            fetchLivePlaceDetails,
            (val) => Boolean(val && val.ok && val.payload)
          )
        ).data;

    if (!result?.ok) {
      return jsonResponse(
        { error: result?.error || "Could not resolve place location" },
        { status: result?.status || 502, allowedOrigin }
      );
    }

    return jsonResponse(
      result.payload,
      { allowedOrigin, cacheControl: "private, max-age=86400" }
    );
  } catch (err) {
    console.error("Place details exception:", err);
    return jsonResponse(
      { error: "Place details lookup failed" },
      { status: 500, allowedOrigin }
    );
  }
}
