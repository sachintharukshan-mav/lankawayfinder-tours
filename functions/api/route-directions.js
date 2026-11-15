/**
 * Cloudflare Pages Function: /api/route-directions
 * Calls Google Maps Routes API (v2) computeRoutes with authorized Referer
 * to fetch real traffic-aware distance, duration, and road polyline across Sri Lanka.
 */

import {
  getGoogleMapsApiKey,
  googleMapsHeaders,
  guardMapsProxyRequest,
  isWithinSriLankaBounds,
  jsonResponse,
  normalizeCoord,
  parseRequestParams,
  parseStrictNumber,
  withGoogleMapsCache
} from "./_lib/google-maps.js";

// Standard Google Encoded Polyline decoder
function decodePolyline(encoded) {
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

    const oLat = parseStrictNumber(params.get("originLat"));
    const oLng = parseStrictNumber(params.get("originLng"));
    const dLat = parseStrictNumber(params.get("destLat"));
    const dLng = parseStrictNumber(params.get("destLng"));

    if ([oLat, oLng, dLat, dLng].some((v) => !Number.isFinite(v))) {
      return jsonResponse(
        { error: "Missing valid coordinates" },
        { status: 400, allowedOrigin }
      );
    }

    if (!isWithinSriLankaBounds(oLat, oLng) || !isWithinSriLankaBounds(dLat, dLng)) {
      return jsonResponse(
        { error: "Origin and destination coordinates must be inside Sri Lanka" },
        { status: 400, allowedOrigin }
      );
    }

    const apiKey = getGoogleMapsApiKey(env);
    const routeCacheKey = `routes:v1:${normalizeCoord(oLat)},${normalizeCoord(oLng)}->${normalizeCoord(dLat)},${normalizeCoord(dLng)}`;
    const ROUTE_CACHE_TTL_SECONDS = 604800; // 7 days (<= 30-day Google Maps ToS limit)

    // 1. Primary: Cached / Google Maps Routes API v2 (Essentials: TRAFFIC_UNAWARE)
    if (apiKey) {
      try {
        const { data: cachedOrLiveRoute } = await withGoogleMapsCache(
          routeCacheKey,
          ROUTE_CACHE_TTL_SECONDS,
          async () => {
            const gmpRes = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
              method: "POST",
              headers: googleMapsHeaders(apiKey, {
                "Content-Type": "application/json",
                "X-Goog-FieldMask": "routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline"
              }),
              body: JSON.stringify({
                origin: { location: { latLng: { latitude: oLat, longitude: oLng } } },
                destination: { location: { latLng: { latitude: dLat, longitude: dLng } } },
                travelMode: "DRIVE",
                routingPreference: "TRAFFIC_UNAWARE"
              }),
              signal: AbortSignal.timeout(6500)
            });

            const gmpData = await gmpRes.json().catch(() => ({}));
            const route = gmpData.routes?.[0];

            if (gmpRes.ok && route && typeof route.distanceMeters === "number" && route.distanceMeters >= 0) {
              const distanceKm = Math.max(5, Math.round(route.distanceMeters / 1000));
              const durationSec = parseInt(String(route.duration || "0").replace("s", ""), 10) || 0;
              const durationMins = Math.max(15, Math.round(durationSec / 60));
              const encoded = route.polyline?.encodedPolyline || "";
              const coordinates = encoded ? decodePolyline(encoded) : [[oLat, oLng], [dLat, dLng]];

              return {
                provider: "google_routes",
                distanceKm,
                durationMins,
                coordinates
              };
            }
            return null;
          },
          (val) => Boolean(val && val.provider === "google_routes" && Array.isArray(val.coordinates) && val.coordinates.length > 1)
        );

        if (cachedOrLiveRoute) {
          return jsonResponse(cachedOrLiveRoute, { allowedOrigin, cacheControl: "private, max-age=1800" });
        }
      } catch (gmpErr) {
        console.warn("Google Routes v2 fallback to OSRM:", gmpErr?.message || gmpErr);
      }
    }

    // 2. Fallback: OSRM public driving engine
    try {
      const osrmRes = await fetch(
        `https://router.project-osrm.org/route/v1/driving/${oLng},${oLat};${dLng},${dLat}?overview=full&geometries=geojson`,
        { signal: AbortSignal.timeout(5000) }
      );
      const osrmData = await osrmRes.json().catch(() => ({}));
      const osrmRoute = osrmData.routes?.[0];

      if (osrmRes.ok && osrmRoute && typeof osrmRoute.distance === "number") {
        const distanceKm = Math.max(5, Math.round(osrmRoute.distance / 1000));
        const durationMins = Math.max(15, Math.round((osrmRoute.duration || 0) / 60));
        const coordinates = (osrmRoute.geometry?.coordinates || []).map(([lng, lat]) => [lat, lng]);

        return jsonResponse(
          {
            provider: "osrm_fallback",
            distanceKm,
            durationMins,
            coordinates
          },
          { allowedOrigin, cacheControl: "private, max-age=1800" }
        );
      }
    } catch (osrmErr) {
      console.warn("OSRM route fallback failed:", osrmErr?.message || osrmErr);
    }

    return jsonResponse({ error: "Could not compute route" }, { status: 502, allowedOrigin });
  } catch (err) {
    console.error("Route directions exception:", err);
    return jsonResponse(
      { error: "Route calculation failed" },
      { status: 500, allowedOrigin }
    );
  }
}
