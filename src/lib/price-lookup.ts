// Il tetto di 20 chiamate l'ora e la cache valgono solo per questa istanza del processo.
// Su hosting serverless ogni istanza riparte da zero e non condivide la Map: non è un limite globale.
import { createServerFn } from "@tanstack/react-start";
import { COINS } from "@/data/coins";
import { PRICE_DB_URL } from "@/data/price-db";
import { coinPageUrl, parseCoinPage, pickRow } from "@/lib/coin-page";
import { dbBase, dbRows } from "@/lib/price-db";

export type PriceLookup =
  | { ok: true; price: number; source: string; asOf: string; note: string }
  | { ok: false; error: string; retryInMs?: number };

const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const CACHE_MAX = 200;
const cache = new Map<string, { at: number; value: PriceLookup }>();

function cachedLookup(key: string): PriceLookup | undefined {
  const row = cache.get(key);
  if (!row) return undefined;
  if (Date.now() - row.at > CACHE_TTL_MS) {
    cache.delete(key);
    return undefined;
  }
  return row.value;
}

function rememberLookup(key: string, value: PriceLookup) {
  cache.delete(key);
  cache.set(key, { at: Date.now(), value });
  while (cache.size > CACHE_MAX) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

export const priceSearchAvailable = createServerFn({ method: "GET" }).handler(async () => {
  return true;
});

const DIRECT_NOTE = "Prezzo di catalogo letto adesso dalla scheda della moneta: media di negozi, portali e aste, per monete non circolate. Non è un pezzo venduto.";

/**
 * Strada principale: l'app conosce già l'indirizzo della scheda di ogni moneta, quindi la apre e legge il prezzo.
 * Niente intelligenza artificiale in mezzo: non c'è una chiave che scade, né un modello che ci mette un minuto.
 */
async function directLookup(data: { title: string; country: string; year: number }): Promise<PriceLookup | null> {
  // La scheda manda «Titolo zecca A» quando si cerca una zecca tedesca: la lettera sceglie la riga con quella tiratura.
  const letter = data.title.match(/ zecca ([ADFGJ])$/)?.[1] ?? null;
  const title = letter ? data.title.replace(/ zecca [ADFGJ]$/, "") : data.title;
  const coin = COINS.find((item) => item.year === data.year && item.country === data.country && item.title === title);
  const slug = coin ? PRICE_DB_URL[coin.id] : undefined;
  if (!coin || !slug) return null;
  try {
    const res = await fetch(coinPageUrl(slug), {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; AlbumEuro2/1; ricerca prezzi per un collezionista)", Accept: "text/html" },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return null;
    const page = parseCoinPage(await res.text());
    const asOf = page.asOf ?? new Date().toISOString().slice(0, 10);
    const mints = dbRows(coin.id).filter((item) => item.v.length === 1);
    if (mints.length > 0) {
      // Germania: la scheda del catalogo riporta una zecca sola. Si riconosce dalla tiratura, mai a occhio.
      const onPage = page.rows.map((row) => ({ row, mint: mints.find((item) => item.m === row.mintage) })).filter((item) => item.mint);
      const hit = letter ? onPage.find((item) => item.mint?.v === letter) : onPage[0];
      if (hit) return { ok: true, price: hit.row.price, source: "euro-coins.tv", asOf, note: `${DIRECT_NOTE} È il prezzo della zecca ${hit.mint?.v}.` };
      if (letter && onPage.length > 0) {
        return { ok: false, error: `La scheda del catalogo riporta solo la zecca ${onPage.map((item) => item.mint?.v).join(", ")}, non la ${letter}. Non compilo il prezzo.` };
      }
      return null;
    }
    const row = pickRow(page, dbBase(coin.id)?.m);
    if (!row) return null;
    return { ok: true, price: row.price, source: "euro-coins.tv", asOf, note: DIRECT_NOTE };
  } catch {
    return null;
  }
}

export const lookupAskingPrice = createServerFn({ method: "POST" })
  .validator((input: { title: string; country: string; year: number }) => {
    const title = String(input?.title ?? "").trim().slice(0, 160);
    const country = String(input?.country ?? "").trim().slice(0, 80);
    const year = Number(input?.year);
    if (!title || !country || !Number.isInteger(year) || year < 1999 || year > 2100) {
      throw new Error("Moneta non cercabile.");
    }
    return { title, country, year };
  })
  .handler(async ({ data }): Promise<PriceLookup> => {
    const key = `${data.country}|${data.year}|${data.title}`;
    const cached = cachedLookup(key);
    if (cached) return cached;

    const direct = await directLookup(data);
    if (direct) {
      rememberLookup(key, direct);
      return direct;
    }

    return { ok: false, error: "Il catalogo non ha risposto. Riprova tra poco: la stima resta quella." };
  });
