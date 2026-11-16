export const DEFAULT_USD_TO_LKR = 332.6;

export interface LiveFxRate {
  rate: number;
  date: string;
  provider: string;
  isFallback: boolean;
}

const FX_WINDOW_KEY = "__lwfFxPromise";

/**
 * Fetches `/api/exchange-rate` once per page session (memoized across Astro islands)
 * and falls back cleanly to `DEFAULT_USD_TO_LKR` when offline or invalid.
 */
export function getLiveUsdToLkrRate(): Promise<LiveFxRate> {
  const g = globalThis as Record<string, any>;
  if (g[FX_WINDOW_KEY]) {
    return g[FX_WINDOW_KEY] as Promise<LiveFxRate>;
  }

  const promise = (async (): Promise<LiveFxRate> => {
    try {
      const res = await fetch("/api/exchange-rate", {
        headers: { Accept: "application/json" }
      });
      if (res.ok) {
        const data = await res.json().catch(() => null);
        const rate = Number(data?.rate);
        if (data?.ok && Number.isFinite(rate) && rate >= 150 && rate <= 600) {
          return {
            rate,
            date: typeof data.date === "string" ? data.date : "",
            provider: String(data.provider || "frankfurter-v2"),
            isFallback: Boolean(data.isFallback)
          };
        }
      }
    } catch {
      // Safe fallback handled below
    }

    return {
      rate: DEFAULT_USD_TO_LKR,
      date: "",
      provider: "fallback-fixed",
      isFallback: true
    };
  })();

  g[FX_WINDOW_KEY] = promise;
  return promise;
}

/**
 * Updates any declarative `[data-usd-lkr]` elements on the page (e.g. reference rate tables)
 * so displayed LKR equivalents match the active USD -> LKR rate.
 */
export function syncStaticUsdLkrElements(rate: number): void {
  if (!Number.isFinite(rate) || rate <= 0 || typeof document === "undefined") return;
  document.querySelectorAll<HTMLElement>("[data-usd-lkr]").forEach((el) => {
    const usd = Number(el.dataset.usdLkr);
    if (!Number.isFinite(usd) || usd <= 0) return;
    const prefix = el.dataset.lkrPrefix ?? "(";
    const suffix = el.dataset.lkrSuffix ?? ")";
    const lkrFormatted = Math.round(usd * rate).toLocaleString();
    el.textContent = `${prefix}LKR ${lkrFormatted}${suffix}`;
  });
}
