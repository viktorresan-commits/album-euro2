import { useMemo, useState } from "react";
import { Check, ExternalLink, Search } from "lucide-react";
import { AutoPrices } from "@/components/auto-prices";
import { BottomSheet } from "@/components/album-chrome";
import { CoinThumb } from "@/components/coin-thumb";
import { formatIssued } from "@/data/facts";
import type { Entry } from "@/data/entries";
import { PRICE_DB_URL } from "@/data/price-db";
import { MARKET } from "@/data/quotes";
import { formatMintage } from "@/data/rarity";
import { formatEUR } from "@/data/values";
import { todayISO } from "@/lib/album-insights";
import type { Holding, Sighting } from "@/lib/collection";
import { dbRows, dbStamp, VARIANT_LABEL } from "@/lib/price-db";

type Source = { id: string; name: string; text: string; url: (query: string) => string };

const q = (value: string) => encodeURIComponent(value);

/** Fonti che si aprono con la ricerca già scritta. Il prezzo lo leggi tu e lo segni qui: resta nello storico. */
const SOURCES: Source[] = [
  { id: "ebay", name: "eBay", text: "Oggetti venduti: prezzi pagati davvero", url: (s) => `https://www.ebay.it/sch/i.html?_nkw=${q(s)}&LH_Sold=1&LH_Complete=1` },
  { id: "ebay-ora", name: "eBay, in vendita ora", text: "Annunci aperti: prezzi richiesti", url: (s) => `https://www.ebay.it/sch/i.html?_nkw=${q(s)}` },
  { id: "catawiki", name: "Catawiki", text: "Aste", url: (s) => `https://www.catawiki.com/it/s?q=${q(s)}` },
  { id: "mashops", name: "MA-Shops", text: "Negozi numismatici", url: (s) => `https://www.ma-shops.com/shops/search.php?searchstr=${q(s)}` },
  { id: "delcampe", name: "Delcampe", text: "Collezionisti e negozi", url: (s) => `https://www.delcampe.net/it/collezionismo/search?term=${q(s)}` },
  { id: "numista", name: "Numista", text: "Catalogo e scambi", url: (s) => `https://it.numista.com/catalogue/index.php?r=${q(s)}&ct=coin` },
  { id: "subito", name: "Subito", text: "Annunci di privati in Italia", url: (s) => `https://www.subito.it/annunci-italia/vendita/usato/?q=${q(s)}` },
  { id: "historia", name: "Historia Hamburg", text: "Negozio tedesco, prezzi fissi", url: (s) => `https://www.historia-hamburg.de/catalogsearch/result/?q=${q(s)}` },
  { id: "engel", name: "Münzen Engel", text: "Negozio tedesco, prezzi fissi", url: (s) => `https://www.muenzen-engel.de/search/?qs=${q(s)}` },
];

function median(values: number[]): number {
  const list = [...values].sort((a, b) => a - b);
  const mid = Math.floor(list.length / 2);
  return list.length % 2 ? list[mid] : (list[mid - 1] + list[mid]) / 2;
}

export function PriceCompare({
  coin,
  holding,
  onSighting,
  onDropSighting,
  onClose,
}: {
  coin: Entry;
  holding: Holding;
  onSighting: (id: string, sighting: Sighting & { mint?: string | null }) => void;
  onDropSighting: (id: string, index: number) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState(`2 euro ${coin.country} ${coin.year}`);
  const [opened, setOpened] = useState<string | null>(null);
  const [price, setPrice] = useState("");
  const [saved, setSaved] = useState("");
  const stamp = dbStamp();
  const rows = dbRows(coin.id);
  const hand = MARKET[coin.id];
  const page = PRICE_DB_URL[coin.id];
  const known = useMemo(() => {
    const list: { price: number; source: string; date: string; what: string }[] = [];
    for (const row of dbRows(coin.id)) {
      if (row.v === "set" || row.v === "errore") continue;
      list.push({ price: row.p, source: stamp.source, date: stamp.asOf, what: row.v.length === 1 ? `Zecca ${row.v}` : (VARIANT_LABEL[row.v] ?? row.v) });
    }
    if (hand) list.push({ price: hand.price, source: hand.source, date: hand.asOf, what: hand.quality });
    for (const seen of holding.sightings ?? []) list.push({ price: seen.price, source: seen.source || "vista da te", date: seen.date, what: "Vista da te" });
    return list;
  }, [coin.id, hand, holding.sightings, stamp.asOf, stamp.source]);
  const prices = known.map((row) => row.price);
  const sourcesWithPrice = new Set(known.map((row) => row.source)).size;
  const low = prices.length ? Math.min(...prices) : 0;
  const high = prices.length ? Math.max(...prices) : 0;
  const mid = prices.length ? median(prices) : 0;
  const spot = high > low ? ((mid - low) / (high - low)) * 100 : 50;

  function save(source: Source) {
    const n = Number(price.trim().replace(",", "."));
    if (!Number.isFinite(n) || n <= 0 || n > 100000) return;
    onSighting(coin.id, { price: Math.round(n * 100) / 100, date: todayISO(), source: source.name });
    setSaved(`${formatEUR(n)} da ${source.name}: segnato nello storico.`);
    setPrice("");
    setOpened(null);
  }

  return (
    <BottomSheet title="Confronta prezzi" onClose={onClose} tall>
      <div className="flex items-center gap-3">
        <CoinThumb id={coin.id} code={coin.code} owned className="size-16" />
        <div className="min-w-0">
          <p className="text-[12px] tracking-[0.12em] text-gold uppercase">
            {coin.country} · {coin.year}
          </p>
          <p className="font-display text-[17px] leading-tight">{coin.title}</p>
          <p className="text-[13px] tabular-nums text-muted">{coin.mintage ? `${formatMintage(coin.mintage)} pezzi` : "Tiratura non pubblicata"}</p>
        </div>
      </div>

      <div className="worth-slab mt-3.5 rounded-[18px] p-3.5">
        {prices.length > 0 ? (
          <>
            <p className="text-[13px] text-muted">
              {prices.length} prezz{prices.length === 1 ? "o" : "i"} da {sourcesWithPrice} font{sourcesWithPrice === 1 ? "e" : "i"}
            </p>
            <p className="font-display text-[26px] leading-tight tabular-nums text-gold">{low === high ? formatEUR(low) : `da ${formatEUR(low)} a ${formatEUR(high)}`}</p>
            {high > low ? (
              <div className="relative mt-3 mb-1 h-1.5 rounded-full bg-[#24376b]" aria-hidden="true">
                <span className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-gold ring-[3px] ring-ink" style={{ left: `${Math.min(96, Math.max(4, spot))}%` }} />
              </div>
            ) : null}
            <p className="mt-1.5 text-sm tabular-nums">
              Valore centrale {formatEUR(mid)} <span className="text-muted">· tra tutte le varianti</span>
            </p>
          </>
        ) : (
          <p className="text-sm text-muted">Nessun prezzo con fonte e data. Apri una fonte qui sotto e segna quello che vedi.</p>
        )}
      </div>

      {known.length > 0 ? (
        <>
          <h3 className="mt-5 text-[12px] tracking-[0.12em] text-gold uppercase">Prezzi che ho già</h3>
          <ul>
            {known.map((row, index) => {
              const own = row.what === "Vista da te";
              const at = own ? (holding.sightings ?? []).findIndex((seen) => seen.price === row.price && seen.date === row.date) : -1;
              return (
                <li key={`${row.source}-${row.what}-${row.price}-${index}`} className="flex min-h-[52px] items-center gap-3 border-b border-line/60 py-1.5">
                  <span className="grid size-[26px] shrink-0 place-items-center rounded-full bg-gold text-ink">
                    <Check className="size-3.5" strokeWidth={3} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px]">{row.what}</span>
                    <span className="block truncate text-[13px] text-muted">
                      {row.source} · {formatIssued(row.date)}
                    </span>
                  </span>
                  <span className="shrink-0 text-[15px] font-semibold tabular-nums text-gold">{formatEUR(row.price)}</span>
                  {own && at >= 0 ? (
                    <button type="button" className="min-h-11 shrink-0 px-1 text-[13px] text-muted" onClick={() => onDropSighting(coin.id, at)}>
                      Togli
                    </button>
                  ) : null}
                </li>
              );
            })}
          </ul>
          {page ? (
            <a href={`https://www.euro-coins.tv/${page}`} target="_blank" rel="noreferrer" className="mt-1 inline-flex min-h-11 items-center gap-1.5 text-sm text-gold">
              Controlla su {stamp.source}
              <ExternalLink className="size-4" aria-hidden="true" />
            </a>
          ) : null}
        </>
      ) : null}

      <AutoPrices
        subject={{ kind: "moneta", country: coin.country, year: coin.year, title: coin.title, id: coin.id }}
        label="Cerca da solo su tutti i siti"
        onUse={(found) => {
          onSighting(coin.id, { price: found.price, date: found.date, source: found.source });
          setSaved(`${formatEUR(found.price)} da ${found.source}: segnato nello storico.`);
        }}
      />

      <h3 className="mt-4 text-[12px] tracking-[0.12em] text-gold uppercase">Oppure apri tu un sito</h3>
      <label className="relative mt-2 block">
        <span className="sr-only">Parole da cercare</span>
        <Search className="pointer-events-none absolute top-3.5 left-3.5 size-4 text-muted" aria-hidden="true" />
        <input value={query} onChange={(event) => setQuery(event.target.value)} className="min-h-11 w-full rounded-full bg-ink pr-4 pl-10 text-[15px] text-cream ring-1 ring-line outline-none focus:ring-gold" />
      </label>
      <p className="mt-1.5 text-[13px] text-muted">Aggiungi una parola del soggetto se i risultati sono troppi.</p>
      {saved ? (
        <p className="mt-2 text-sm text-cream" role="status">
          {saved}
        </p>
      ) : null}
      <ul className="mt-1">
        {SOURCES.map((source) => (
          <li key={source.id} className="border-b border-line/60 py-1.5">
            <div className="flex min-h-[52px] items-center gap-3">
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-medium">{source.name}</span>
                <span className="block truncate text-[13px] text-muted">{source.text}</span>
              </span>
              <a
                href={source.url(query.trim() || `2 euro ${coin.country} ${coin.year}`)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full bg-ink px-3.5 text-sm text-cream ring-1 ring-line"
                onClick={() => {
                  setOpened(source.id);
                  setPrice("");
                  setSaved("");
                }}
              >
                Apri
                <ExternalLink className="size-4" aria-hidden="true" />
              </a>
            </div>
            {opened === source.id ? (
              <form
                className="mt-1 mb-1.5 flex items-center gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  save(source);
                }}
              >
                <input inputMode="decimal" value={price} onChange={(event) => setPrice(event.target.value)} placeholder="Prezzo visto, in euro" aria-label={`Prezzo visto su ${source.name}`} className="min-h-11 min-w-0 flex-1 rounded-full bg-ink px-4 text-[15px] tabular-nums ring-1 ring-gold outline-none placeholder:text-muted-2" />
                <button type="submit" className="min-h-11 shrink-0 rounded-full bg-gold px-4 text-sm font-semibold text-ink">
                  Segna
                </button>
              </form>
            ) : null}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[13px] leading-relaxed text-muted">
        I valori di catalogo sono già una media di negozi, portali e aste. Le altre fonti non si lasciano leggere in automatico: si aprono con la ricerca pronta e il prezzo che segni entra nello storico di questa moneta{rows.length > 0 ? "" : ", che per ora parte dal facciale"}.
      </p>
    </BottomSheet>
  );
}
