/**
 * Cloudflare Pages Function: GET /api/exchange-rate
 * Returns the daily-cached USD -> LKR rate from Frankfurter v2 API
 * with safe fallback so booking UIs never fail on upstream outages.
 */

import { guardMapsProxyRequest, jsonResponse } from "./_lib/google-maps.js";
import { resolveUsdToLkrRate } from "./_lib/exchange-rate.js";

export async function onRequest(context) {
  const { request } = context;
  const guard = guardMapsProxyRequest(request);
  if (guard.response) {
    return guard.response;
  }

  if (request.method !== "GET") {
    return jsonResponse(
      { ok: false, error: "Method not allowed" },
      { status: 405, allowedOrigin: guard.allowedOrigin }
    );
  }

  const fx = await resolveUsdToLkrRate();
  return jsonResponse(
    {
      ok: true,
      base: fx.base,
      quote: fx.quote,
      rate: fx.rate,
      date: fx.date,
      provider: fx.provider,
      isFallback: fx.isFallback,
      cacheStatus: fx.cacheStatus
    },
    {
      status: 200,
      allowedOrigin: guard.allowedOrigin,
      cacheControl: fx.isFallback ? "no-store" : "public, max-age=3600"
    }
  );
}
