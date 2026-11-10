/**
 * Cloudflare Pages Function: /api/places-nearby
 * Reverse-resolves any clicked or dragged Sri Lanka map pin { lat, lng }
 * to the nearest Google Place (hotel, villa, street, landmark, or Plus Code)
 * using Google Maps Places API (New) Nearby Search with authorized Referer.
 */

const DEFAULT_KEY = "AIzaSyC2vYagaN4E-ic-fYQZeFuVumknfRoB_Hg";

async function queryNearbyPlace(apiKey, lat, lng, radiusMeters) {
  const res = await fetch("https://places.googleapis.com/v1/places:searchNearby", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": apiKey,
      "X-Goog-FieldMask": "places.id,places.displayName,places.formattedAddress,places.location,places.plusCode",
      "Referer": "https://www.lankawayfinder.tours/"
    },
    body: JSON.stringify({
      maxResultCount: 3,
      rankPreference: "DISTANCE",
      languageCode: "en",
      locationRestriction: {
        circle: {
          center: { latitude: lat, longitude: lng },
          radius: radiusMeters
        }
      }
    })
  });

  if (!res.ok) return null;
  const data = await res.json().catch(() => null);
  return data?.places?.[0] || null;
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
    let lat = NaN;
    let lng = NaN;

    if (request.method === "POST") {
      const body = await request.json().catch(() => ({}));
      lat = parseFloat(body.lat);
      lng = parseFloat(body.lng);
    } else {
      const url = new URL(request.url);
      lat = parseFloat(url.searchParams.get("lat") || "");
      lng = parseFloat(url.searchParams.get("lng") || "");
    }

    if (isNaN(lat) || isNaN(lng)) {
      return new Response(JSON.stringify({ error: "Missing or invalid lat/lng coordinates" }), {
        status: 400,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
      });
    }

    if (lat < 5.7 || lat > 10.1 || lng < 79.3 || lng > 82.1) {
      return new Response(JSON.stringify({ error: "Pinned coordinates must be inside Sri Lanka" }), {
        status: 400,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
      });
    }

    const apiKey = (env && env.PUBLIC_GOOGLE_MAPS_API_KEY) || DEFAULT_KEY;

    // 1. Check tight 500m radius first for exact villa/hotel/landmark
    let nearest = await queryNearbyPlace(apiKey, lat, lng, 500.0);

    // 2. Widen to 2,000m for rural beach / hill-country tea estate drops
    if (!nearest) {
      nearest = await queryNearbyPlace(apiKey, lat, lng, 2000.0);
    }

    const coordFallbackName = `Map Pin (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
    const nearestName = nearest?.displayName?.text || "";
    const resolvedName = nearestName || coordFallbackName;
    const resolvedAddress =
      nearest?.formattedAddress ||
      (nearestName ? `${nearestName}, Sri Lanka` : `${lat.toFixed(5)}, ${lng.toFixed(5)}, Sri Lanka`);

    return new Response(
      JSON.stringify({
        lat,
        lng,
        placeId: nearest?.id || "",
        name: resolvedName,
        address: resolvedAddress,
        plusCode: nearest?.plusCode?.compoundCode || nearest?.plusCode?.globalCode || "",
        source: nearest ? "places-nearby" : "coordinates"
      }),
      {
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "public, max-age=1800",
          "Access-Control-Allow-Origin": "*"
        }
      }
    );
  } catch (err) {
    return new Response(JSON.stringify({ error: err?.message || "Nearby lookup failed" }), {
      status: 500,
      headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
    });
  }
}
