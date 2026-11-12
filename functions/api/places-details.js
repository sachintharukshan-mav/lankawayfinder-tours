/**
 * Cloudflare Pages Function: /api/places-details
 * Fetches place coordinates and address from Google Maps Places API (New) with authorized Referer.
 */

import {
  getGoogleMapsApiKey,
  googleMapsHeaders,
  guardMapsProxyRequest,
  jsonResponse,
  parseRequestParams,
  readStringField,
  validatePlaceId,
  validateSessionToken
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

    let targetUrl = `https://places.googleapis.com/v1/places/${encodeURIComponent(cleanId)}`;
    if (sessionToken) {
      targetUrl += `?sessionToken=${encodeURIComponent(sessionToken)}`;
    }

    const gmpRes = await fetch(targetUrl, {
      headers: googleMapsHeaders(apiKey, {
        "X-Goog-FieldMask": "id,displayName,formattedAddress,location"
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
      return jsonResponse(
        { error: "Could not resolve place location" },
        { status: gmpRes.ok ? 404 : (gmpRes.status >= 400 && gmpRes.status < 500 ? 400 : 502), allowedOrigin }
      );
    }

    return jsonResponse(
      {
        lat: data.location.latitude,
        lng: data.location.longitude,
        name: data.displayName?.text || "",
        address: data.formattedAddress || ""
      },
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
