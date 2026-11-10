/**
 * Cloudflare Pages Function: /api/route-directions
 * Calls Google Maps Routes API (v2) computeRoutes with authorized Referer
 * to fetch real traffic-aware distance, duration, and road polyline across Sri Lanka.
 */

const DEFAULT_KEY = "AIzaSyC2vYagaN4E-ic-fYQZeFuVumknfRoB_Hg";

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

  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type"
      }
    });
  }

  try {
    let oLat, oLng, dLat, dLng;

    if (request.method === "POST") {
      const body = await request.json().catch(() => ({}));
      oLat = parseFloat(body.originLat);
      oLng = parseFloat(body.originLng);
      dLat = parseFloat(body.destLat);
      dLng = parseFloat(body.destLng);
    } else {
      const url = new URL(request.url);
      oLat = parseFloat(url.searchParams.get("originLat") || "");
      oLng = parseFloat(url.searchParams.get("originLng") || "");
      dLat = parseFloat(url.searchParams.get("destLat") || "");
      dLng = parseFloat(url.searchParams.get("destLng") || "");
    }

    if ([oLat, oLng, dLat, dLng].some((v) => Number.isNaN(v))) {
      return new Response(JSON.stringify({ error: "Missing valid coordinates" }), {
        status: 400,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
      });
    }

    const apiKey = env.PUBLIC_GOOGLE_MAPS_API_KEY || DEFAULT_KEY;

    // 1. Primary: Google Maps Routes API v2
    const gmpRes = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": "routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline",
        "Referer": "https://www.lankawayfinder.tours/"
      },
      body: JSON.stringify({
        origin: { location: { latLng: { latitude: oLat, longitude: oLng } } },
        destination: { location: { latLng: { latitude: dLat, longitude: dLng } } },
        travelMode: "DRIVE",
        routingPreference: "TRAFFIC_AWARE"
      })
    });

    const gmpData = await gmpRes.json().catch(() => ({}));
    const route = gmpData.routes?.[0];

    if (gmpRes.ok && route && route.distanceMeters) {
      const distanceKm = Math.max(5, Math.round(route.distanceMeters / 1000));
      const durationSec = parseInt(String(route.duration || "0").replace("s", ""), 10) || 0;
      const durationMins = Math.max(15, Math.round(durationSec / 60));
      const encoded = route.polyline?.encodedPolyline || "";
      const coordinates = encoded ? decodePolyline(encoded) : [[oLat, oLng], [dLat, dLng]];

      return new Response(
        JSON.stringify({
          provider: "google_routes",
          distanceKm,
          durationMins,
          coordinates
        }),
        {
          headers: {
            "Content-Type": "application/json",
            "Cache-Control": "public, max-age=1800",
            "Access-Control-Allow-Origin": "*"
          }
        }
      );
    }

    // 2. Fallback: OSRM public driving engine
    const osrmRes = await fetch(
      `https://router.project-osrm.org/route/v1/driving/${oLng},${oLat};${dLng},${dLat}?overview=full&geometries=geojson`
    );
    const osrmData = await osrmRes.json().catch(() => ({}));
    const osrmRoute = osrmData.routes?.[0];

    if (osrmRes.ok && osrmRoute) {
      const distanceKm = Math.max(5, Math.round(osrmRoute.distance / 1000));
      const durationMins = Math.max(15, Math.round(osrmRoute.duration / 60));
      const coordinates = (osrmRoute.geometry?.coordinates || []).map(([lng, lat]) => [lat, lng]);

      return new Response(
        JSON.stringify({
          provider: "osrm_fallback",
          distanceKm,
          durationMins,
          coordinates
        }),
        {
          headers: {
            "Content-Type": "application/json",
            "Cache-Control": "public, max-age=1800",
            "Access-Control-Allow-Origin": "*"
          }
        }
      );
    }

    return new Response(JSON.stringify({ error: "Could not compute route" }), {
      status: 502,
      headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
    });
  }
}
