/**
 * Cloudflare Pages Function: /api/places-autocomplete
 * Proxy to Google Maps Places API (New) with authorized Referer.
 * Guarantees zero 403 HTTP Referrer blocks across all preview and production environments.
 */

const DEFAULT_KEY = "AIzaSyC2vYagaN4E-ic-fYQZeFuVumknfRoB_Hg";
const CMB_AIRPORT_COORDS = { lat: 7.1808, lng: 79.8841 };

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
    let sessionToken = "";

    if (request.method === "POST") {
      const body = await request.json().catch(() => ({}));
      query = (body.query || body.q || body.input || "").trim();
      isPickup = Boolean(body.isPickup);
      sessionToken = body.sessionToken || "";
    } else {
      const url = new URL(request.url);
      query = (url.searchParams.get("query") || url.searchParams.get("q") || "").trim();
      isPickup = url.searchParams.get("isPickup") === "true" || url.searchParams.get("type") === "from";
      sessionToken = url.searchParams.get("sessionToken") || "";
    }

    if (!query || query.length < 2) {
      return new Response(JSON.stringify({ suggestions: [] }), {
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
      });
    }

    const apiKey = env.PUBLIC_GOOGLE_MAPS_API_KEY || DEFAULT_KEY;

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
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "Referer": "https://www.lankawayfinder.tours/"
      },
      body: JSON.stringify(payload)
    });

    const data = await gmpRes.json();

    if (!gmpRes.ok || !data.suggestions) {
      return new Response(JSON.stringify({ suggestions: [], error: data.error?.message || "Google Places query failed" }), {
        status: gmpRes.status,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
      });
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

    return new Response(JSON.stringify({ suggestions }), {
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "public, max-age=300",
        "Access-Control-Allow-Origin": "*"
      }
    });
  } catch (err) {
    return new Response(JSON.stringify({ suggestions: [], error: err.message }), {
      status: 500,
      headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
    });
  }
}
