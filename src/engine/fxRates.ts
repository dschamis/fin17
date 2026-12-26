import { toHP12 } from './decimal';
import { getCurrencyIso } from './currency';

export interface FxRatesCache {
  base: 'USD';
  rates: Record<string, number>;
  fetchedAt: number; // epoch ms when fetched on this device
  providerDate?: string; // human-readable provider date if supplied
  source: string;
}

const FX_CACHE_KEY = 'fin17_fx_cache_v1';
export const FX_STALE_MS = 4 * 60 * 60 * 1000; // refresh automatically after 4 hours

export function loadFxCache(): FxRatesCache | null {
  try {
    const raw = localStorage.getItem(FX_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as FxRatesCache;
    if (!parsed || typeof parsed.rates !== 'object' || typeof parsed.fetchedAt !== 'number') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveFxCache(cache: FxRatesCache): void {
  try {
    localStorage.setItem(FX_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // ignore storage quota errors
  }
}

export function isFxCacheStale(cache: FxRatesCache | null, nowMs = Date.now()): boolean {
  if (!cache) return true;
  return nowMs - cache.fetchedAt > FX_STALE_MS;
}

export function computeCrossRate(
  curr1: string,
  curr2: string,
  rates: Record<string, number>
): number | null {
  const iso1 = getCurrencyIso(curr1);
  const iso2 = getCurrencyIso(curr2);
  if (!iso1 || !iso2) return null;
  if (iso1 === iso2) return 1;
  const r1 = rates[iso1];
  const r2 = rates[iso2];
  if (typeof r1 !== 'number' || typeof r2 !== 'number' || r1 <= 0 || r2 <= 0) {
    return null;
  }
  return toHP12(r2 / r1);
}

async function fetchWithTimeout(url: string, timeoutMs = 8000): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: ctrl.signal, cache: 'no-store' });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetches prevailing USD-based FX rates from free, no-key public endpoints:
 * 1) ExchangeRate-API Open Access (covers 160+ global currencies, daily updates)
 * 2) Frankfurter / European Central Bank fallback
 */
export async function fetchLiveFxRates(): Promise<FxRatesCache> {
  // Primary: open.er-api.com (broadest ISO currency coverage)
  try {
    const res = await fetchWithTimeout('https://open.er-api.com/v6/latest/USD', 8000);
    if (res.ok) {
      const data = (await res.json()) as {
        result?: string;
        rates?: Record<string, number>;
        time_last_update_utc?: string;
      };
      if (data.result === 'success' && data.rates && typeof data.rates.EUR === 'number') {
        const cache: FxRatesCache = {
          base: 'USD',
          rates: { USD: 1, ...data.rates },
          fetchedAt: Date.now(),
          providerDate: data.time_last_update_utc,
          source: 'ExchangeRate-API',
        };
        saveFxCache(cache);
        return cache;
      }
    }
  } catch {
    // fall through to backup provider
  }

  // Fallback: Frankfurter (European Central Bank)
  const res2 = await fetchWithTimeout('https://api.frankfurter.app/latest?from=USD', 8000);
  if (!res2.ok) {
    throw new Error(`FX rate service returned HTTP ${res2.status}`);
  }
  const data2 = (await res2.json()) as {
    date?: string;
    rates?: Record<string, number>;
  };
  if (!data2.rates || typeof data2.rates.EUR !== 'number') {
    throw new Error('Unexpected response from FX rate service');
  }
  const cache: FxRatesCache = {
    base: 'USD',
    rates: { USD: 1, ...data2.rates },
    fetchedAt: Date.now(),
    providerDate: data2.date,
    source: 'ECB (Frankfurter)',
  };
  saveFxCache(cache);
  return cache;
}
