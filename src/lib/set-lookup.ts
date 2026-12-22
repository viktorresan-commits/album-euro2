// Ricerca dei prezzi dal server, senza chiavi e senza intelligenza artificiale: si leggono le pagine e basta.
// - catalogo euro-coins.tv (scheda della moneta, o pagina dei cofanetti di quell'anno);
// - annunci eBay che la scheda del catalogo riporta;
// - MA-Shops, il portale dei negozi di numismatica.
// La cache vale per questa istanza del processo.
import { createServerFn } from "@tanstack/react-start";
import { COINS } from "@/data/coins";
import { codeForCountry } from "@/data/entries";
import { PRICE_DB_URL } from "@/data/price-db";
import { coinPageUrl, parseCoinPage } from "@/lib/coin-page";
import { catalogEbay, maShopsCoinUrl, maShopsForCoin, maShopsForSet, italianShopWords, maShopsFree, maShopsFreeUrl, maShopsSetUrl, parseMaShops, parseVaresina, varesinaUrl } from "@/lib/open-listings";
import { dbBase, dbRows, VARIANT_LABEL } from "@/lib/price-db";
import { AUTO_KINDS, catalogSetsUrl, parseSetsPage, rankCatalog, summarize, type AutoKind, type CatalogItem, type Listing, type PriceSummary } from "@/lib/set-match";

export type PricesResult =
  | {
      ok: true;
      asOf: string;
      catalog: CatalogItem[];
      listings: Listing[];
      summary: PriceSummary;
      /** Quali strade hanno risposto, per dirlo a chi guarda. */
      tried: { catalog: "trovato" | "assente" | "errore" | "saltato"; web: "trovato" | "vuoto" | "errore" | "spento" };
      /** Perché gli annunci non sono arrivati, detto in chiaro. Vuoto se sono arrivati. */
      webNote: string;
    }
  | { ok: false; error: string };

const CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const cache = new Map<string, { at: number; value: PricesResult }>();

async function fetchText(url: string, timeoutMs: number, charset: "utf-8" | "latin1" = "utf-8"): Promise<{ status: number; text: string } | null> {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "AlbumEuro2/1 (ricerca prezzi per un collezionista)", Accept: "text/html" },
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (res.status !== 200) return { status: res.status, text: "" };
    const text = charset === "latin1" ? new TextDecoder("latin1").decode(await res.arrayBuffer()) : await res.text();
    return { status: 200, text: text.slice(0, 500_000) };
  } catch {
    return null;
  }
}

/** Le righe della scheda di una moneta, con il nome della versione preso dalla tiratura. La «moneta normale» va in testa. */
function coinCatalog(id: string, slug: string, html: string): CatalogItem[] {
  const url = coinPageUrl(slug);
  const base = dbBase(id);
  const known = dbRows(id);
  const items = parseCoinPage(html).rows.map((row, index) => {
    const same = known.find((item) => item.m === row.mintage);
    const name = same ? (same.v.length === 1 ? `Zecca ${same.v}` : (VARIANT_LABEL[same.v] ?? same.v) + (same.l ? ` — ${same.l}` : "")) : "Versione non riconosciuta";
    return { title: name, price: row.price, mintage: row.mintage, info: "", url: `${url}#${index + 1}`, main: Boolean(base && same === base) };
  });
  // Senza la riga della moneta normale non c'è un prezzo sicuro da usare da solo: restano da scegliere a mano.
  if (items.length > 1 && !items.some((item) => item.main)) return [];
  return items.sort((a, b) => Number(b.main) - Number(a.main)).map(({ main: _main, ...item }) => item);
}

export const findPrices = createServerFn({ method: "POST" })
  .validator((input: { kind: string; country: string; year: number; title: string; extras?: string; id?: string; search?: string }) => {
    const kind = (input?.kind === "moneta" || AUTO_KINDS.includes(input?.kind as AutoKind) ? input.kind : "altro") as AutoKind | "moneta";
    const country = String(input?.country ?? "").trim().slice(0, 80);
    const title = String(input?.title ?? "").replace(/\s+/g, " ").trim().slice(0, 160);
    const extras = String(input?.extras ?? "").replace(/\s+/g, " ").trim().slice(0, 120);
    const year = Number(input?.year);
    if (!Number.isInteger(year) || year < 1 || year > 2100 || (!country && !title)) throw new Error("Mancano paese, anno o titolo.");
    const search = String(input?.search ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
    const id = /^[a-z]{2}-\d{4}-\d+$/.test(String(input?.id ?? "")) ? String(input.id) : "";
    return { kind, country, year, title, extras, id, search };
  })
  .handler(async ({ data }): Promise<PricesResult> => {
    const key = JSON.stringify(data);
    const cached = cache.get(key);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.value;

    const code = codeForCountry(data.country);
    const coin = data.kind === "moneta" && data.id ? COINS.find((item) => item.id === data.id) : undefined;
    const coinSlug = coin ? PRICE_DB_URL[coin.id] : undefined;
    const setsUrl = data.kind === "moneta" || data.kind === "serie" || data.kind === "rotolino" || data.year < 1999 ? null : catalogSetsUrl(code, data.year);
    const setKind = data.kind === "divisionale" || data.kind === "proof" ? data.kind : null;

    const coinPagePromise = coinSlug ? fetchText(coinPageUrl(coinSlug), 12_000) : Promise.resolve(undefined);
    // MA-Shops si interroga una volta sola: per la moneta servono le parole del soggetto, che arrivano dalla scheda del catalogo.
    const openPromise: Promise<{ listings: Listing[]; asked: boolean; answered: boolean }> = coin
      ? coinPagePromise.then(async (fetched) => {
          const own = coin.id.slice(0, 2);
          const ebay = fetched?.status === 200 ? catalogEbay(fetched.text, coin.year) : { listings: [], words: [] };
          const maUrl = maShopsCoinUrl(own, coin.year);
          const maPage = maUrl ? await fetchText(maUrl, 10_000) : null;
          const alone = COINS.filter((item) => item.year === coin.year && item.id.slice(0, 2) === own).length === 1;
          const ma = maPage?.status === 200 ? maShopsForCoin(parseMaShops(maPage.text), { code: own, year: coin.year, words: ebay.words, alone }) : [];
          return { listings: [...ebay.listings, ...ma], asked: true, answered: fetched?.status === 200 || maPage?.status === 200 };
        })
      : setKind && code
        ? (async () => {
            const maUrl = maShopsSetUrl(code, data.year, setKind);
            const maPage = maUrl ? await fetchText(maUrl, 10_000) : null;
            return {
              listings: maPage?.status === 200 ? maShopsForSet(parseMaShops(maPage.text), { code, year: data.year, kind: setKind }) : [],
              asked: Boolean(maUrl),
              answered: maPage?.status === 200,
            };
          })()
        : data.search
          ? (async () => {
              // Pezzi fuori catalogo: ricerca libera con le parole arrivate dal riconoscimento della foto.
              const year = data.year > 0 ? data.year : null;
              const maUrl = maShopsFreeUrl(data.search);
              // Negozio italiano, in parallelo: solo per lire e monete italiane antiche, con parole italiane.
              const itUrl = varesinaUrl(italianShopWords({ title: data.title, extras: data.extras, year }));
              const itPromise = itUrl ? fetchText(itUrl, 10_000, "latin1") : Promise.resolve(null);
              let maPage = maUrl ? await fetchText(maUrl, 10_000) : null;
              let listings = maPage?.status === 200 ? maShopsFree(parseMaShops(maPage.text), year, /kursm/i.test(data.search), data.search) : [];
              // Troppe parole danno spesso zero risultati: seconda prova con le prime quattro (paese, valore, anno).
              const shortUrl = listings.length === 0 ? maShopsFreeUrl(data.search.split(" ").slice(0, 4).join(" ")) : null;
              if (shortUrl && shortUrl !== maUrl) {
                const again = await fetchText(shortUrl, 10_000);
                if (again?.status === 200) {
                  maPage = again;
                  listings = maShopsFree(parseMaShops(again.text), year, /kursm/i.test(data.search), data.search);
                }
              }
              const itPage = await itPromise;
              const italian = itPage?.status === 200 ? parseVaresina(itPage.text, year) : [];
              return { listings: [...listings, ...italian], asked: Boolean(maUrl || itUrl), answered: maPage?.status === 200 || itPage?.status === 200 };
            })()
          : Promise.resolve({ listings: [], asked: false, answered: false });

    const [page, coinPage, open] = await Promise.all([
      setsUrl ? fetchText(setsUrl, 12_000) : Promise.resolve(undefined),
      coinPagePromise,
      openPromise.catch(() => ({ listings: [] as Listing[], asked: true, answered: false })),
    ]);

    let catalog = page?.status === 200 ? rankCatalog(parseSetsPage(page.text), data as { kind: AutoKind; title: string; extras: string }) : [];
    if (coin && coinSlug && coinPage?.status === 200) catalog = coinCatalog(coin.id, coinSlug, coinPage.text);
    const listings = [...open.listings].sort((a, b) => a.price - b.price);
    const summary = summarize(catalog[0]?.price ?? null, listings);

    const result: PricesResult = {
      ok: true,
      asOf: new Date().toISOString().slice(0, 10),
      catalog,
      listings,
      summary,
      tried: {
        catalog: !setsUrl && !coinSlug ? "saltato" : (coinSlug ? coinPage : page) == null ? "errore" : catalog.length > 0 ? "trovato" : "assente",
        web: listings.length > 0 ? "trovato" : !open.asked ? "spento" : open.answered ? "vuoto" : "errore",
      },
      webNote: listings.length === 0 && open.asked && !open.answered ? "I siti degli annunci non hanno risposto. Riprova tra poco." : "",
    };
    // Si tiene in memoria solo una risposta con qualcosa dentro: una ricerca andata a vuoto si può ripetere subito.
    if (catalog.length > 0 || listings.length > 0) {
      if (cache.size >= 200) cache.delete(cache.keys().next().value as string);
      cache.set(key, { at: Date.now(), value: result });
    }
    return result;
  });
