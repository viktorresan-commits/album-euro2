// Il tetto di 20 chiamate l'ora e la cache valgono solo per questa istanza del processo.
// Su hosting serverless ogni istanza riparte da zero e non condivide la Map: non è un limite globale.
import { createServerFn } from "@tanstack/react-start";
import { COINS } from "@/data/coins";
import { PRICE_DB_URL } from "@/data/price-db";
import { coinPageUrl, parseCoinPage, pickRow } from "@/lib/coin-page";
import { dbBase, dbRows } from "@/lib/price-db";
import { htmlToText, nearCatalogPrice, pageDate, pageHasPrice } from "@/lib/price-match";

export type PriceLookup =
  | { ok: true; price: number; source: string; asOf: string; note: string }
  | { ok: false; error: string; retryInMs?: number };

const HOST = "euro-muenzen.tv";
const CAP = 20;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const CACHE_MAX = 200;
const hits: number[] = [];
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

function allowCall(): boolean {
  const now = Date.now();
  const fresh = hits.filter((at) => now - at < 60 * 60 * 1000);
  hits.splice(0, hits.length, ...fresh);
  if (hits.length >= CAP) return false;
  hits.push(now);
  return true;
}

function retryInMs(): number {
  if (hits.length === 0) return 60 * 60 * 1000;
  return Math.max(0, 60 * 60 * 1000 - (Date.now() - hits[0]));
}

function hostOk(raw: string): URL | null {
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:") return null;
    if (url.hostname !== HOST && !url.hostname.endsWith(`.${HOST}`)) return null;
    return url;
  } catch {
    return null;
  }
}

function readJson(text: string): { found?: boolean; price?: number; url?: string } | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1)) as { found?: boolean; price?: number; url?: string };
  } catch {
    return null;
  }
}

function outputText(body: { output?: { type?: string; content?: { text?: string }[] }[] }): string {
  const messages = (body.output ?? []).filter((item) => item.type === "message");
  const last = messages.at(-1);
  return (last?.content ?? []).map((part) => part.text ?? "").join("\n");
}

/** La scheda della moneta si legge direttamente dal catalogo: non serve nessuna chiave. */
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

    const apiKey = process.env.XAI_API_KEY;
    if (!apiKey) return { ok: false, error: "Il catalogo non ha risposto. Riprova tra poco: la stima resta quella." };
    if (!allowCall()) {
      return { ok: false, error: "Hai già fatto troppe ricerche. Riprova più tardi.", retryInMs: retryInMs() };
    }

    let body: { output?: { type?: string; content?: { text?: string }[] }[] };
    try {
      const res = await fetch("https://api.x.ai/v1/responses", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model: "grok-4.5",
          max_output_tokens: 3000,
          input: [
            {
              role: "user",
              content: `Apri la scheda su euro-muenzen.tv della moneta da 2 euro commemorativa sfusa, non il blister e non la coincard. Paese: ${data.country}. Anno: ${data.year}. Titolo: «${data.title}». Prendi solo il Katalogpreis, il numero subito prima di «Auflage» e «Katalogpreis». Non usare i prezzi degli annunci. Rispondi solo JSON: {"found":true,"price":5.89,"url":"https://www.euro-muenzen.tv/pagina.php"} oppure {"found":false}. price con il punto decimale. Non stimare.`,
            },
          ],
          tools: [{ type: "web_search", filters: { allowed_domains: [HOST] } }],
        }),
        signal: AbortSignal.timeout(40_000),
      });
      if (!res.ok) return { ok: false, error: "La ricerca non ha risposto. La stima resta quella." };
      body = (await res.json()) as typeof body;
    } catch {
      return { ok: false, error: "La ricerca non ha risposto. La stima resta quella." };
    }

    const parsed = readJson(outputText(body));
    const url = parsed?.found && typeof parsed.url === "string" ? hostOk(parsed.url) : null;
    const price = parsed?.price;
    if (!url || typeof price !== "number" || price < 2 || price > 20000) {
      const miss: PriceLookup = {
        ok: false,
        error: "Non ho trovato un prezzo scritto su euro-muenzen.tv. La stima resta una stima.",
      };
      rememberLookup(key, miss);
      return miss;
    }

    let page = "";
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": "AlbumEuro2/1", Accept: "text/html" },
        signal: AbortSignal.timeout(12000),
      });
      if (!res.ok) throw new Error("pagina");
      page = htmlToText((await res.text()).slice(0, 400_000));
    } catch {
      return { ok: false, error: "Non sono riuscito a rileggere la pagina. Non compilo il prezzo." };
    }

    if (!pageHasPrice(page, price) || !nearCatalogPrice(page, price)) {
      const miss: PriceLookup = {
        ok: false,
        error: pageHasPrice(page, price)
          ? "Quel numero non è il prezzo di catalogo della pagina. Non lo compilo."
          : "La pagina non contiene quel numero. Non lo compilo.",
      };
      rememberLookup(key, miss);
      return miss;
    }

    const found: PriceLookup = {
      ok: true,
      price: Math.round(price * 100) / 100,
      source: HOST,
      asOf: pageDate(page) ?? new Date().toISOString().slice(0, 10),
      note: "Media dei prezzi richiesti scritta sulla pagina, non un pezzo venduto. Se la pagina è un blister, non è la moneta sfusa. Controlla e segna solo se ti torna.",
    };
    rememberLookup(key, found);
    return found;
  });
