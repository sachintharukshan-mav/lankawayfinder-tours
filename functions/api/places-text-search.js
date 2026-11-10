/**
 * Cloudflare Pages Function: /api/places-text-search
 * Resolves free-form pasted street addresses, Plus Codes, villas, or raw GPS coordinates
 * in Sri Lanka to exact { lat, lng, name, address, placeId } using Google Maps Places API (New) Text Search.
 */

const DEFAULT_KEY = "AIzaSyC2vYagaN4E-ic-fYQZeFuVumknfRoB_Hg";
const CMB_AIRPORT = { latitude: 7.1808, longitude: 79.8841 };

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
    let query = "";
    let isPickup = false;

    if (request.method === "POST") {
      const body = await request.json().catch(() => ({}));
      query = (body.query || body.textQuery || "").trim();
      isPickup = Boolean(body.isPickup);
    } else {
      const url = new URL(request.url);
      query = (url.searchParams.get("q") || url.searchParams.get("query") || "").trim();
      isPickup = url.searchParams.get("isPickup") === "true";
    }

    if (!query || query.length < 2) {
      return new Response(JSON.stringify({ error: "Query too short" }), {
        status: 400,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
      });
    }

    const apiKey = env.PUBLIC_GOOGLE_MAPS_API_KEY || DEFAULT_KEY;

    // 1. Check if the user pasted raw decimal GPS coordinates (e.g. "7.2355, 79.8412")
    const coordMatch = query.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
    if (coordMatch) {
      const lat = parseFloat(coordMatch[1]);
      const lng = parseFloat(coordMatch[2]);
      if (lat >= 5.8 && lat <= 10.0 && lng >= 79.4 && lng <= 82.0) {
        // Resolve nearest landmark/address around those coordinates via Nearby Search
        const nearbyRes = await fetch("https://places.googleapis.com/v1/places:searchNearby", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": apiKey,
            "X-Goog-FieldMask": "places.id,places.displayName,places.formattedAddress,places.location",
            "Referer": "https://www.lankawayfinder.tours/"
          },
          body: JSON.stringify({
            maxResultCount: 1,
            locationRestriction: {
              circle: {
                center: { latitude: lat, longitude: lng },
                radius: 500.0
              }
            }
          })
        });
        const nearbyData = await nearbyRes.json().catch(() => ({}));
        const nearest = nearbyData.places?.[0];
        return new Response(
          JSON.stringify({
            lat,
            lng,
            placeId: nearest?.id || "",
            name: nearest?.displayName?.text || `Pinned Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
            address: nearest?.formattedAddress || `${lat.toFixed(5)}, ${lng.toFixed(5)}, Sri Lanka`,
            source: "coordinates"
          }),
          {
            headers: {
              "Content-Type": "application/json",
              "Cache-Control": "public, max-age=3600",
              "Access-Control-Allow-Origin": "*"
            }
          }
        );
      }
    }

    // 2. Append "Sri Lanka" if not already present so street addresses and Plus Codes stay anchored to LK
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
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": "places.id,places.displayName,places.formattedAddress,places.location,places.plusCode",
        "Referer": "https://www.lankawayfinder.tours/"
      },
      body: JSON.stringify(requestBody)
    });

    const data = await gmpRes.json();
    const topPlace = data.places?.[0];

    if (!gmpRes.ok || !topPlace?.location) {
      return new Response(
        JSON.stringify({
          error: data.error?.message || "No matching address found in Sri Lanka"
        }),
        {
          status: gmpRes.ok ? 404 : gmpRes.status,
          headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
        }
      );
    }

    return new Response(
      JSON.stringify({
        lat: topPlace.location.latitude,
        lng: topPlace.location.longitude,
        placeId: topPlace.id || "",
        name: topPlace.displayName?.text || query,
        address: topPlace.formattedAddress || searchText,
        plusCode: topPlace.plusCode?.compoundCode || topPlace.plusCode?.globalCode || "",
        source: "places-text-search"
      }),
      {
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "public, max-age=3600",
          "Access-Control-Allow-Origin": "*"
        }
      }
    );
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
    });
  }
}
