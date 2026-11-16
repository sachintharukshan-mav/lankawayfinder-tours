import { readGoogleMapsCache, withGoogleMapsCache } from "./google-maps.js";

export const FRANKFURTER_USD_LKR_URL = "https://api.frankfurter.dev/v2/rates?base=USD&quotes=LKR";
export const DEFAULT_USD_TO_LKR = 332.6;
export const FX_CACHE_KEY = "fx:v1:USD:LKR";
export const FX_CACHE_TTL_SECONDS = 43200; // 12 hours

const MIN_PLAUSIBLE_USD_LKR = 150;
const MAX_PLAUSIBLE_USD_LKR = 600;

/**
 * Validates that an upstream USD->LKR quote stays within plausible bounds
 * so transient upstream glitches cannot zero out or inflate local LKR settlements.
 */
export function isPlausibleUsdLkrRate(value) {
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric >= MIN_PLAUSIBLE_USD_LKR && numeric <= MAX_PLAUSIBLE_USD_LKR;
}

export async function fetchLiveFrankfurterUsdToLkr() {
  try {
    const res = await fetch(FRANKFURTER_USD_LKR_URL, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(2500)
    });
    if (!res.ok) return null;

    const raw = await res.json().catch(() => null);
    const entries = Array.isArray(raw) ? raw : raw && typeof raw === "object" ? [raw] : [];
    const data = entries.find((item) => item && item.base === "USD" && item.quote === "LKR");
    if (!data || !isPlausibleUsdLkrRate(data.rate)) {
      return null;
    }

    return {
      base: "USD",
      quote: "LKR",
      rate: Number(Number(data.rate).toFixed(2)),
      date: typeof data.date === "string" ? data.date : "",
      provider: "frankfurter-v2"
    };
  } catch {
    return null;
  }
}

/**
 * Resolves the active USD->LKR rate from Cloudflare edge/isolate cache first,
 * falling back to Frankfurter v2 and finally a safe fixed floor so checkout never stalls.
 */
export async function resolveUsdToLkrRate({ cacheOnly = false } = {}) {
  try {
    const existing = await readGoogleMapsCache(FX_CACHE_KEY, FX_CACHE_TTL_SECONDS);
    if (existing.hit && isPlausibleUsdLkrRate(existing.data?.rate)) {
      return {
        ...existing.data,
        cacheStatus: existing.source,
        isFallback: false
      };
    }
  } catch {
    // Proceed to live fetch or fallback
  }

  if (!cacheOnly) {
    try {
      const { data, cacheStatus } = await withGoogleMapsCache(
        FX_CACHE_KEY,
        FX_CACHE_TTL_SECONDS,
        () => fetchLiveFrankfurterUsdToLkr(),
        (val) => Boolean(val && isPlausibleUsdLkrRate(val.rate))
      );
      if (data && isPlausibleUsdLkrRate(data.rate)) {
        return {
          ...data,
          cacheStatus: cacheStatus || "MISS",
          isFallback: false
        };
      }
    } catch {
      // Proceed to safe fallback
    }
  }

  return {
    base: "USD",
    quote: "LKR",
    rate: DEFAULT_USD_TO_LKR,
    date: "",
    provider: "fallback-fixed",
    cacheStatus: "FALLBACK",
    isFallback: true
  };
}
