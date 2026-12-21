// Riconoscimento del cofanetto dalla foto e ricerca dei prezzi su più siti, tutto dal server.
// Il tetto orario e la cache valgono per questa istanza del processo, come in price-lookup.ts.
import { createServerFn } from "@tanstack/react-start";
import { COINS } from "@/data/coins";
import { ORDINARY_FACES } from "@/data/ordinarie";
import { codeForCountry } from "@/data/entries";
import { PRICE_DB_URL } from "@/data/price-db";
import { coinPageUrl, parseCoinPage } from "@/lib/coin-page";
import { catalogEbay, maShopsCoinUrl, maShopsForCoin, parseMaShops } from "@/lib/open-listings";
import { dbBase, dbRows, VARIANT_LABEL } from "@/lib/price-db";
import {
  AUTO_KINDS,
  catalogSetsUrl,
  listingOnPage,
  parseSetsPage,
  rankCatalog,
  readGuess,
  readListings,
  searchPhrase,
  summarize,
  type AutoKind,
  type CatalogItem,
  type Listing,
  type PriceSummary,
  type SetGuess,
} from "@/lib/set-match";

export type GuessResult = { ok: true; guess: SetGuess } | { ok: false; error: string };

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

const COUNTRIES = [...new Set([...COINS.map((coin) => coin.country), ...ORDINARY_FACES.map((face) => face.country)])];
const MARKETS = ["ebay.it", "ebay.de", "catawiki.com", "ma-shops.com", "delcampe.net"];
const MODEL = "grok-4.5";
const CAP = 40;
const CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const hits: number[] = [];
const cache = new Map<string, { at: number; value: PricesResult }>();

function allow(cost: number): boolean {
  const now = Date.now();
  const fresh = hits.filter((at) => now - at < 60 * 60 * 1000);
  hits.splice(0, hits.length, ...fresh);
  if (hits.length + cost > CAP) return false;
  for (let i = 0; i < cost; i += 1) hits.push(now);
  return true;
}

type XaiBody = { output?: { type?: string; content?: { text?: string }[] }[] };

function outputText(body: XaiBody): string {
  const messages = (body.output ?? []).filter((item) => item.type === "message");
  return (messages.at(-1)?.content ?? []).map((part) => part.text ?? "").join("\n");
}

type Why = "" | "chiave" | "limite" | "rifiutata" | "tempo" | "server" | "rete";
type Ask = { text: string | null; why: Why };

const WHY_TEXT: Record<Exclude<Why, "">, string> = {
  chiave: "La chiave del servizio di ricerca non è valida o è scaduta: va rinnovata nelle impostazioni del progetto.",
  limite: "Il servizio di ricerca ha finito il credito o riceve troppe richieste. Riprova più tardi.",
  rifiutata: "Il servizio di ricerca ha rifiutato la richiesta.",
  tempo: "La ricerca sugli annunci ci ha messo troppo e l'ho fermata.",
  server: "Il servizio di ricerca ha un guasto dal suo lato. Riprova più tardi.",
  rete: "Il servizio di ricerca non è raggiungibile.",
};

function whyOf(status: number): Why {
  if (status === 401 || status === 403) return "chiave";
  if (status === 429) return "limite";
  if (status >= 500) return "server";
  return "rifiutata";
}

/** Lo stesso filtro di siti nella forma vecchia, per un servizio che non accetta ancora quella nuova. */
function legacyTools(tools: unknown): unknown {
  if (!Array.isArray(tools)) return tools;
  return tools.map((tool) => {
    const { filters, ...rest } = tool as { filters?: Record<string, unknown> };
    return { ...rest, ...(filters ?? {}) };
  });
}

/**
 * Chiede a Grok e dice perché, se non va. Una richiesta rifiutata (400) si riprova in forme via via più semplici:
 * prima senza il livello di ragionamento e con il filtro dei siti scritto alla vecchia maniera, poi senza filtro.
 * Tutti i tentativi stanno dentro lo stesso tempo massimo.
 */
async function askGrok(apiKey: string, payload: Record<string, unknown>, timeoutMs: number): Promise<Ask> {
  const deadline = Date.now() + timeoutMs;
  const { reasoning: _reasoning, ...plain } = payload;
  const ladder: Record<string, unknown>[] = [payload];
  if (payload.reasoning !== undefined || payload.tools !== undefined) {
    ladder.push({ ...plain, tools: legacyTools(plain.tools) });
    if (Array.isArray(plain.tools)) ladder.push({ ...plain, tools: plain.tools.map((tool) => ({ type: (tool as { type: string }).type })) });
  }
  let why: Why = "rete";
  for (const body of ladder) {
    const left = deadline - Date.now();
    if (left < 2000) return { text: null, why: "tempo" };
    try {
      // XAI_API_BASE serve solo alle prove in locale; in produzione resta l'indirizzo vero.
      const res = await fetch(`${process.env.XAI_API_BASE ?? "https://api.x.ai/v1"}/responses`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({ model: MODEL, ...body }),
        signal: AbortSignal.timeout(left),
      });
      if (res.ok) return { text: outputText((await res.json()) as XaiBody), why: "" };
      why = whyOf(res.status);
      console.error(`[prezzi] il servizio di ricerca ha risposto ${res.status}`);
      if (res.status !== 400 && res.status !== 422) return { text: null, why };
    } catch (error) {
      const name = error instanceof Error ? error.name : "";
      return { text: null, why: name === "TimeoutError" || name === "AbortError" ? "tempo" : "rete" };
    }
  }
  return { text: null, why };
}

const GUESS_PROMPT = `Guarda la foto: è una confezione di monete in euro (o un foglio d'album). Dimmi che cos'è leggendo le scritte e contando le monete.
Rispondi SOLO con JSON, senza altro testo:
{"found":true,"kind":"divisionale","country":"Italia","year":2016,"title":"Serie divisionale Italia 2016 fior di conio, 9 monete","pieces":9,"twoEuro":"2200 anni dalla morte di Plauto","extras":"5 euro argento","common":false,"confidence":"alta"}
Regole:
- kind: "divisionale" = serie ufficiale dell'anno, dal centesimo ai 2 euro, fior di conio; "proof" = cofanetto ufficiale fondo specchio; "folder" = una 2 euro commemorativa nel suo cartoncino o libretto ufficiale; "coincard" = una moneta in tessera plastificata; "rotolino" = rotolo di monete; "serie" = foglio o pagina d'album con le monete di più paesi (per esempio un'emissione comune); "altro" = il resto.
- country: in italiano (Italia, Città del Vaticano, San Marino, Germania…). Per un foglio con più paesi lascia "" e metti "common":true.
- year: l'anno scritto sulla confezione o sulle monete.
- title: breve, in italiano, come lo scriverebbe un collezionista.
- pieces: quante monete si vedono. twoEuro: il tema della 2 euro commemorativa, se c'è. extras: monete in più in argento o oro, con il valore (per esempio "20 euro argento"), oppure "".
- confidence: "alta" se anno e paese si leggono, "bassa" se li stai indovinando.
- Se non è una confezione di monete in euro o non si capisce: {"found":false}. Non inventare.`;

export const identifySet = createServerFn({ method: "POST" })
  .validator((input: { image: string }) => {
    const image = String(input?.image ?? "");
    if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(image) || image.length > 2_800_000) {
      throw new Error("Foto non leggibile.");
    }
    return { image };
  })
  .handler(async ({ data }): Promise<GuessResult> => {
    const apiKey = process.env.XAI_API_KEY;
    if (!apiKey) return { ok: false, error: "Il riconoscimento dalla foto non è attivo su questa installazione." };
    if (!allow(1)) return { ok: false, error: "Troppe richieste in un'ora. Riprova più tardi." };
    const { text } = await askGrok(
      apiKey,
      {
        max_output_tokens: 500,
        input: [
          {
            role: "user",
            content: [
              { type: "input_image", image_url: data.image, detail: "high" },
              { type: "input_text", text: GUESS_PROMPT },
            ],
          },
        ],
      },
      45_000,
    );
    if (text == null) return { ok: false, error: "Il riconoscimento non ha risposto. Riprova, oppure compila a mano." };
    const guess = readGuess(text, COUNTRIES, new Date().getFullYear());
    if (!guess) return { ok: false, error: "Dalla foto non ho capito che confezione è. Prova con una foto del fronte, con le scritte leggibili." };
    return { ok: true, guess };
  });

async function fetchText(url: string, timeoutMs: number): Promise<{ status: number; text: string } | null> {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "AlbumEuro2/1 (ricerca prezzi per un collezionista)", Accept: "text/html" },
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (res.status !== 200) return { status: res.status, text: "" };
    return { status: 200, text: (await res.text()).slice(0, 500_000) };
  } catch {
    return null;
  }
}

function listingsPrompt(phrase: string, where: string): string {
  return `Cerca quanto costa oggi questo oggetto da collezione: ${phrase}.
${where}
Mi servono annunci o vendite dello STESSO oggetto: stesso paese, stesso anno, stessa confezione, stessi pezzi. Scarta lotti di più oggetti, monete singole tolte dalla confezione, confezioni di altri anni, copie e oggetti rovinati.
Per ognuno: il prezzo in euro di UN pezzo, senza spedizione, e l'indirizzo esatto della pagina dove quel prezzo si legge. Se la pagina dice che è stato venduto, "sold":true.
Rispondi SOLO con JSON: {"listings":[{"title":"…","price":38.5,"url":"https://…","sold":false}]} con al massimo 6 righe, price con il punto decimale.
Se non trovi niente di sicuro: {"listings":[]}. Non stimare e non inventare indirizzi.`;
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

async function verify(listings: Listing[]): Promise<Listing[]> {
  return Promise.all(
    listings.map(async (row) => {
      const page = await fetchText(row.url, 7000);
      return page?.status === 200 && listingOnPage(page.text, row.price) ? { ...row, verified: true } : row;
    }),
  );
}

export const findPrices = createServerFn({ method: "POST" })
  .validator((input: { kind: string; country: string; year: number; title: string; extras?: string; id?: string }) => {
    const kind = (input?.kind === "moneta" || AUTO_KINDS.includes(input?.kind as AutoKind) ? input.kind : "altro") as AutoKind | "moneta";
    const country = String(input?.country ?? "").trim().slice(0, 80);
    const title = String(input?.title ?? "").replace(/\s+/g, " ").trim().slice(0, 160);
    const extras = String(input?.extras ?? "").replace(/\s+/g, " ").trim().slice(0, 120);
    const year = Number(input?.year);
    if (!Number.isInteger(year) || year < 1999 || year > 2100 || (!country && !title)) throw new Error("Mancano paese, anno o titolo.");
    const id = /^[a-z]{2}-\d{4}-\d+$/.test(String(input?.id ?? "")) ? String(input.id) : "";
    return { kind, country, year, title, extras, id };
  })
  .handler(async ({ data }): Promise<PricesResult> => {
    const key = JSON.stringify(data);
    const cached = cache.get(key);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.value;

    const apiKey = process.env.XAI_API_KEY;
    const catalogUrl = data.kind === "moneta" || data.kind === "serie" || data.kind === "rotolino" ? null : catalogSetsUrl(codeForCountry(data.country), data.year);
    const phrase = searchPhrase(data);
    const capped = Boolean(apiKey) && !allow(2);
    const web = Boolean(apiKey) && !capped;
    // Una moneta ha la sua scheda nel catalogo: si legge direttamente, senza passare dalla ricerca sugli annunci.
    const coinSlug = data.kind === "moneta" && data.id ? PRICE_DB_URL[data.id] : undefined;
    const none: Ask = { text: null, why: "" };

    // Annunci letti direttamente, senza chiavi: eBay dalla scheda del catalogo, MA-Shops dalla sua pagina di ricerca.
    const coinPagePromise = coinSlug ? fetchText(coinPageUrl(coinSlug), 12_000) : Promise.resolve(undefined);
    const coin = data.kind === "moneta" && data.id ? COINS.find((item) => item.id === data.id) : undefined;
    const openPromise: Promise<Listing[]> = coin
      ? coinPagePromise.then(async (fetched) => {
          const code = coin.id.slice(0, 2);
          const ebay = fetched?.status === 200 ? catalogEbay(fetched.text, coin.year) : { listings: [], words: [] };
          const maUrl = maShopsCoinUrl(code, coin.year);
          const maPage = maUrl ? await fetchText(maUrl, 10_000) : null;
          const alone = COINS.filter((item) => item.year === coin.year && item.id.slice(0, 2) === code).length === 1;
          const ma = maPage?.status === 200 ? maShopsForCoin(parseMaShops(maPage.text), { code, year: coin.year, words: ebay.words, alone }) : [];
          return [...ebay.listings, ...ma];
        })
      : Promise.resolve([]);

    const [page, coinPage, open, markets, shops] = await Promise.all([
      catalogUrl ? fetchText(catalogUrl, 12_000) : Promise.resolve(undefined),
      coinPagePromise,
      openPromise.catch(() => [] as Listing[]),
      web
        ? askGrok(
            apiKey as string,
            {
              max_output_tokens: 4000,
              reasoning: { effort: "low" },
              input: [{ role: "user", content: listingsPrompt(phrase, "Cerca su eBay (meglio gli oggetti venduti), Catawiki, MA-Shops e Delcampe.") }],
              tools: [{ type: "web_search", filters: { allowed_domains: MARKETS } }],
            },
            42_000,
          )
        : Promise.resolve(none),
      web
        ? askGrok(
            apiKey as string,
            {
              max_output_tokens: 4000,
              reasoning: { effort: "low" },
              input: [
                {
                  role: "user",
                  content: listingsPrompt(phrase, "Cerca nei negozi di numismatica online e nei cataloghi con i prezzi (italiani e tedeschi), non su eBay."),
                },
              ],
              tools: [{ type: "web_search", filters: { excluded_domains: MARKETS } }],
            },
            42_000,
          )
        : Promise.resolve(none),
    ]);

    let catalog = page?.status === 200 ? rankCatalog(parseSetsPage(page.text), data.kind === "moneta" ? { ...data, kind: "altro" } : (data as { kind: AutoKind; title: string; extras: string })) : [];
    if (coinSlug && coinPage?.status === 200) catalog = coinCatalog(data.id, coinSlug, coinPage.text);
    const found = readListings(`{"listings":${JSON.stringify([...readListings(markets.text ?? ""), ...readListings(shops.text ?? "")])}}`);
    const direct = new Set(open.map((row) => row.url.split("?")[0]));
    const listings = [...open, ...(await verify(found)).filter((row) => !direct.has(row.url.split("?")[0]))].sort((a, b) => Number(b.verified) - Number(a.verified) || Number(b.sold) - Number(a.sold) || a.price - b.price);
    const summary = summarize(catalog[0]?.price ?? null, listings);

    const result: PricesResult = {
      ok: true,
      asOf: new Date().toISOString().slice(0, 10),
      catalog,
      listings,
      summary,
      tried: {
        catalog: !catalogUrl && !coinSlug ? "saltato" : (coinSlug ? coinPage : page) == null ? "errore" : catalog.length > 0 ? "trovato" : "assente",
        web: listings.length > 0 ? "trovato" : !apiKey ? (coin ? "vuoto" : "spento") : !web || (markets.text == null && shops.text == null) ? "errore" : "vuoto",
      },
      webNote: !apiKey
        ? ""
        : capped
          ? "Hai fatto troppe ricerche in un'ora: gli annunci tornano tra poco."
          : markets.text == null && shops.text == null
            ? WHY_TEXT[(markets.why || shops.why || "rete") as Exclude<Why, "">]
            : "",
    };
    if (catalog.length > 0 || listings.length > 0) {
      cache.set(key, { at: Date.now(), value: result });
      if (cache.size > 200) cache.delete(cache.keys().next().value as string);
    }
    return result;
  });
