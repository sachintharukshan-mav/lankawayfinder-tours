/**
 * Cloudflare Pages Function: /api/places-details
 * Fetches place coordinates and address from Google Maps Places API (New) with authorized Referer.
 */

const DEFAULT_KEY = "AIzaSyC2vYagaN4E-ic-fYQZeFuVumknfRoB_Hg";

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
    let placeId = "";
    let sessionToken = "";

    if (request.method === "POST") {
      const body = await request.json().catch(() => ({}));
      placeId = (body.placeId || body.id || "").trim();
      sessionToken = body.sessionToken || "";
    } else {
      const url = new URL(request.url);
      placeId = (url.searchParams.get("placeId") || url.searchParams.get("id") || "").trim();
      sessionToken = url.searchParams.get("sessionToken") || "";
    }

    if (!placeId) {
      return new Response(JSON.stringify({ error: "Missing placeId" }), {
        status: 400,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
      });
    }

    // Clean up placeId if prefixed with places/
    const cleanId = placeId.startsWith("places/") ? placeId.replace("places/", "") : placeId;
    const apiKey = env.PUBLIC_GOOGLE_MAPS_API_KEY || DEFAULT_KEY;

    let targetUrl = `https://places.googleapis.com/v1/places/${encodeURIComponent(cleanId)}`;
    if (sessionToken) {
      targetUrl += `?sessionToken=${encodeURIComponent(sessionToken)}`;
    }

    const gmpRes = await fetch(targetUrl, {
      headers: {
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": "id,displayName,formattedAddress,location",
        "Referer": "https://www.lankawayfinder.tours/"
      }
    });

    const data = await gmpRes.json();

    if (!gmpRes.ok || !data.location) {
      return new Response(JSON.stringify({ error: data.error?.message || "Could not resolve place location" }), {
        status: gmpRes.status,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
      });
    }

    return new Response(
      JSON.stringify({
        lat: data.location.latitude,
        lng: data.location.longitude,
        name: data.displayName?.text || "",
        address: data.formattedAddress || ""
      }),
      {
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "public, max-age=86400",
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
