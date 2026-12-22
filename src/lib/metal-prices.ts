// Prezzo di oro e argento di oggi, in euro al grammo di metallo puro. Fonte: gold-api.com, gratuita e senza chiave,
// che dà il prezzo all'oncia troy in euro. Serve a calcolare il valore del metallo di sterline, marenghi, argenti.
import { createServerFn } from "@tanstack/react-start";

const OUNCE = 31.1034768;

export type MetalPrices = { ok: true; oro: number; argento: number; date: string; source: string } | { ok: false };

/** Legge la risposta del servizio: prezzo in euro all'oncia. Esportata per i test. */
export function gramPrice(json: unknown): number | null {
  const row = json as { currency?: unknown; price?: unknown } | null;
  const price = typeof row?.price === "number" ? row.price : NaN;
  if (row?.currency !== "EUR" || !Number.isFinite(price) || price <= 0) return null;
  return Math.round((price / OUNCE) * 1000) / 1000;
}

let cache: { at: number; value: MetalPrices } | null = null;

async function ask(symbol: "XAU" | "XAG"): Promise<number | null> {
  try {
    const res = await fetch(`https://api.gold-api.com/price/${symbol}/EUR`, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    return gramPrice(await res.json());
  } catch {
    return null;
  }
}

export const metalPrices = createServerFn({ method: "GET" }).handler(async (): Promise<MetalPrices> => {
  // Un prezzo ogni mezz'ora basta: è un riferimento, non una quotazione di borsa.
  if (cache && Date.now() - cache.at < 30 * 60_000 && cache.value.ok) return cache.value;
  const [oro, argento] = await Promise.all([ask("XAU"), ask("XAG")]);
  if (oro == null || argento == null) return { ok: false };
  const value: MetalPrices = { ok: true, oro, argento, date: new Date().toISOString().slice(0, 10), source: "gold-api.com" };
  cache = { at: Date.now(), value };
  return value;
});
