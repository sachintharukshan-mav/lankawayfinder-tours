/**
 * Cloudflare Pages Function: /api/route-directions
 * Calls Google Maps Routes API (v2) computeRoutes with authorized Referer
 * to fetch real traffic-aware distance, duration, and road polyline across Sri Lanka.
 */

import {
  buildMultiStopRouteCacheKey,
  collapseConsecutiveStops,
  computeGoogleMultiStopRoute,
  decodePolyline,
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

const ROUTE_CACHE_TTL_SECONDS = 604800; // 7 days (<= 30-day Google Maps ToS limit)

function validateMultiStopInput(rawStops) {
  let stopsList = rawStops;
  if (typeof rawStops === "string") {
    try {
      stopsList = JSON.parse(rawStops);
    } catch {
      return { ok: false, error: "Invalid stops JSON payload" };
    }
  }

  // Supports Day 1 Pickup + up to 14 daily overnight bases + optional Round-Trip return = 16 waypoints.
  if (!Array.isArray(stopsList) || stopsList.length < 2 || stopsList.length > 16) {
    return { ok: false, error: "stops must be an array of 2 to 16 waypoints" };
  }

  const validated = [];
  for (const item of stopsList) {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      return { ok: false, error: "Each stop must be an object with lat and lng" };
    }
    const lat = parseStrictNumber(item.lat);
    const lng = parseStrictNumber(item.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || !isWithinSriLankaBounds(lat, lng)) {
      return { ok: false, error: "All stops must be valid coordinates inside Sri Lanka" };
    }
    validated.push({ lat, lng });
  }

  return { ok: true, stops: validated };
}

async function computeOsrmMultiStopRoute(collapsed) {
  const waypoints = collapsed.map((s) => `${s.lng},${s.lat}`).join(";");
  const osrmRes = await fetch(
    `https://router.project-osrm.org/route/v1/driving/${waypoints}?overview=full&geometries=geojson`,
    { signal: AbortSignal.timeout(6000) }
  );
  const osrmData = await osrmRes.json().catch(() => ({}));
  const osrmRoute = osrmData.routes?.[0];
  if (!osrmRes.ok || !osrmRoute || typeof osrmRoute.distance !== "number") {
    return null;
  }

  const distanceKm = osrmRoute.distance > 0 ? Math.max(1, Math.round(osrmRoute.distance / 1000)) : 0;
  const durationMins =
    Number(osrmRoute.duration) > 0 ? Math.max(1, Math.round(Number(osrmRoute.duration) / 60)) : 0;

  let coordinates;
  if (typeof osrmRoute.geometry === "string") {
    coordinates = decodePolyline(osrmRoute.geometry);
  } else if (Array.isArray(osrmRoute.geometry?.coordinates)) {
    coordinates = osrmRoute.geometry.coordinates.map(([lng, lat]) => [lat, lng]);
  } else {
    return null;
  }
  if (!Array.isArray(coordinates) || coordinates.length < 2) {
    return null;
  }

  const legs =
    Array.isArray(osrmRoute.legs) && osrmRoute.legs.length > 0
      ? osrmRoute.legs.map((leg) => ({
          distanceKm: Math.round((Number(leg?.distance) || 0) / 1000),
          durationMins: Math.round((Number(leg?.duration) || 0) / 60)
        }))
      : [{ distanceKm, durationMins }];

  return {
    provider: "osrm-fallback",
    batches: 1,
    collapsedStopCount: collapsed.length,
    distanceKm,
    durationMins,
    coordinates,
    legs
  };
}

async function handleMultiStopRoute(rawStops, env, allowedOrigin) {
  const check = validateMultiStopInput(rawStops);
  if (!check.ok) {
    return jsonResponse({ error: check.error }, { status: 400, allowedOrigin });
  }

  const collapsed = collapseConsecutiveStops(check.stops, 4);
  if (collapsed.length < 2) {
    const anchor = collapsed[0] || check.stops[0];
    return jsonResponse(
      {
        ok: true,
        provider: "same-base-local",
        cacheStatus: "SKIP",
        batches: 0,
        collapsedStopCount: 1,
        distanceKm: 0,
        durationMins: 0,
        coordinates: [
          [anchor.lat, anchor.lng],
          [anchor.lat, anchor.lng]
        ],
        legs: []
      },
      { allowedOrigin, cacheControl: "private, max-age=1800" }
    );
  }

  const apiKey = getGoogleMapsApiKey(env);
  const cacheKey = await buildMultiStopRouteCacheKey(collapsed);

  const { data: computedRoute, cacheStatus } = await withGoogleMapsCache(
    cacheKey,
    ROUTE_CACHE_TTL_SECONDS,
    async () => {
      if (apiKey) {
        try {
          const gmpRoute = await computeGoogleMultiStopRoute(apiKey, collapsed);
          if (gmpRoute) {
            return gmpRoute;
          }
        } catch (gmpErr) {
          console.warn("Google multi-stop Routes v2 fallback to OSRM:", gmpErr?.message || gmpErr);
        }
      }

      try {
        const osrmRoute = await computeOsrmMultiStopRoute(collapsed);
        if (osrmRoute) {
          return osrmRoute;
        }
      } catch (osrmErr) {
        console.warn("OSRM multi-stop route fallback failed:", osrmErr?.message || osrmErr);
      }

      return null;
    },
    (val) =>
      Boolean(
        val &&
          Array.isArray(val.coordinates) &&
          val.coordinates.length > 1 &&
          (val.provider === "google-routes-v2" || !apiKey)
      )
  );

  if (computedRoute) {
    const normalizedStatus = String(cacheStatus || "").startsWith("HIT") ? "HIT" : "MISS";
    return jsonResponse(
      {
        ok: true,
        ...computedRoute,
        cacheStatus: normalizedStatus
      },
      { allowedOrigin, cacheControl: "private, max-age=1800" }
    );
  }

  return jsonResponse({ error: "Could not compute route" }, { status: 502, allowedOrigin });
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

    const rawStops = params.get("stops");
    if (rawStops !== undefined && rawStops !== null) {
      return handleMultiStopRoute(rawStops, env, allowedOrigin);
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
