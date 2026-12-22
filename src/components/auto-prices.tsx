import { useEffect, useRef, useState } from "react";
import { Check, ExternalLink, Search } from "lucide-react";
import { formatEUR } from "@/data/values";
import { findPrices, type PricesResult } from "@/lib/set-lookup";
import type { AutoKind } from "@/lib/set-match";

/** `id` è il codice della moneta nel catalogo: con quello la scheda si apre direttamente, senza cercarla. */
export type AutoSubject = { kind: AutoKind | "moneta"; country: string; year: number; title: string; extras?: string; id?: string; search?: string };

export type FoundPrice = { price: number; source: string; date: string };

type Found = Extract<PricesResult, { ok: true }>;

function sourcesOf(found: Found): string {
  const pool = found.listings.filter((row) => (found.summary.basis === "annunci" ? true : row.verified));
  const names = [...new Set((pool.length ? pool : found.listings).map((row) => row.site))];
  return names.slice(0, 2).join(", ") + (names.length > 2 ? ` e altri ${names.length - 2}` : "");
}

function basisText(found: Found): string {
  const n = found.summary.used;
  switch (found.summary.basis) {
    case "catalogo":
      return "prezzo di catalogo, euro-coins.tv";
    case "venduti":
      return `mediana di ${n} venduti`;
    case "annunci controllati":
      return `mediana di ${n} annunci riletti`;
    case "annunci":
      return `mediana di ${n} annunci, non riletti`;
    default:
      return "";
  }
}

/**
 * Ricerca automatica dei prezzi: catalogo, mercati e negozi in un colpo solo.
 * `run` che sale fa partire la ricerca da sola (dopo il riconoscimento dalla foto).
 */
export function AutoPrices({
  subject,
  run = 0,
  local = null,
  autoUse = false,
  pick = "median",
  onUse,
  label = "Cerca i prezzi online",
}: {
  /** Quale prezzo applicare da solo: la mediana degli annunci, o il più basso (per l'oro, dove gli annunci alti sono esemplari scelti). */
  pick?: "median" | "lowest";
  subject: AutoSubject;
  run?: number;
  /** Prezzo già nell'archivio dell'app per questo oggetto: si vede subito, senza rete. */
  local?: { price: number; label: string; date: string; sure: boolean } | null;
  autoUse?: boolean;
  onUse: (found: FoundPrice) => void;
  label?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [found, setFound] = useState<Found | null>(null);
  const [used, setUsed] = useState<number | null>(null);
  const token = useRef(0);
  // Sicuro solo quando la confezione è per forza quella moneta (folder, coincard). Un fondo specchio può essere anche la serie intera.
  const certain = local?.sure ? local : null;
  const ready = subject.year > 0 && (subject.country.trim() !== "" || subject.title.trim() !== "");

  function apply(price: number, source: string, date: string) {
    onUse({ price, source, date });
    setUsed(price);
  }

  async function search() {
    if (!ready || busy) return;
    const mine = ++token.current;
    setBusy(true);
    setError("");
    setFound(null);
    setUsed(null);
    if (certain && autoUse) apply(certain.price, "euro-coins.tv", certain.date);
    try {
      const result = await findPrices({
        data: { kind: subject.kind, country: subject.country, year: subject.year, title: subject.title, extras: subject.extras ?? "", id: subject.id ?? "", search: subject.search ?? "" },
      });
      if (mine !== token.current) return;
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setFound(result);
      if (autoUse && !certain && result.summary.price != null) {
        const lowest = pick === "lowest" && result.summary.basis !== "catalogo" && result.summary.low != null;
        apply(lowest ? (result.summary.low as number) : result.summary.price, result.summary.basis === "catalogo" ? "euro-coins.tv" : `${sourcesOf(result)}${lowest ? ", annuncio più basso" : ""}`, result.asOf);
      }
    } catch {
      if (mine === token.current) setError("La ricerca non ha risposto. Riprova tra poco.");
    } finally {
      if (mine === token.current) setBusy(false);
    }
  }

  useEffect(() => {
    if (run > 0) void search();
    // Parte solo quando il contatore sale: il soggetto è già quello nuovo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run]);

  const nothing = found != null && found.catalog.length === 0 && found.listings.length === 0;

  return (
    <div className="mt-3 rounded-2xl bg-raised p-3 ring-1 ring-line" data-auto-prices>
      <p className="text-[11px] tracking-[0.16em] text-gold uppercase">Prezzi online</p>
      <button
        type="button"
        className="mt-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-gold text-sm font-medium text-ink disabled:opacity-50"
        disabled={busy || !ready}
        onClick={() => void search()}
      >
        <Search className="size-4" aria-hidden="true" />
        {busy ? "Cerco…" : found ? "Cerca di nuovo" : label}
      </button>
      {!ready ? <p className="mt-2 text-xs text-muted">Servono almeno paese e anno.</p> : null}
      {busy ? (
        <p className="mt-2 text-sm text-cream" role="status">
          Leggo il catalogo e cerco su eBay, Catawiki, MA-Shops, Delcampe e negozi di numismatica. Il catalogo arriva subito, gli annunci in meno di un minuto.
        </p>
      ) : null}
      {error ? <p className="mt-2 text-sm text-[#ff9a8a]">{error}</p> : null}

      {local ? (
        <div className="mt-3 flex items-center justify-between gap-3">
          <span className="min-w-0 text-sm">
            <span className="block">{local.label}</span>
            <span className="block text-xs text-muted">euro-coins.tv · {local.date}</span>
          </span>
          <UseButton price={local.price} done={used === local.price} onClick={() => apply(local.price, "euro-coins.tv", local.date)} />
        </div>
      ) : null}

      {found && found.summary.price != null && !certain ? (
        <div className="mt-3 flex items-center justify-between gap-3">
          <span className="min-w-0">
            <span className="block font-display text-2xl tabular-nums text-gold">{formatEUR(found.summary.price)}</span>
            <span className="block text-xs text-muted">
              {basisText(found)}
              {found.summary.low != null && found.summary.high != null && found.summary.high > found.summary.low
                ? ` · annunci da ${formatEUR(found.summary.low)} a ${formatEUR(found.summary.high)}`
                : ""}
            </span>
          </span>
          <UseButton
            price={found.summary.price}
            done={used === found.summary.price}
            onClick={() => apply(found.summary.price as number, found.summary.basis === "catalogo" ? "euro-coins.tv" : sourcesOf(found), found.asOf)}
          />
        </div>
      ) : null}

      {found && found.summary.price == null && !nothing && !certain ? (
        <p className="mt-3 text-sm text-cream">Ho trovato pochi prezzi per fare una media. Guardali qui sotto e scegli tu.</p>
      ) : null}
      {nothing ? (
        <p className="mt-3 text-sm text-cream">
          {found.tried.web === "spento"
            ? "Dalla descrizione non ricavo abbastanza parole per cercare. Tocca Modifica e scrivi nel titolo paese, valore e anno, per esempio «Italia 500 lire 1958»."
            : found.tried.web === "errore"
              ? found.webNote || "I siti non hanno risposto in tempo. Riprova tra poco."
              : "Non ho trovato annunci di questo pezzo nei negozi che riesco a leggere: MA-Shops, Numismatica Varesina (italiano) ed euro-coins.tv. Se il titolo è impreciso, correggilo in Modifica."}
        </p>
      ) : null}

      {found && found.catalog.length > 0 ? (
        <>
          <p className="mt-3 text-xs text-muted">
            {subject.kind === "moneta"
              ? `Catalogo euro-coins.tv, scheda della moneta letta adesso${found.catalog.length > 1 ? `: ${found.catalog.length} versioni` : ""}`
              : `Catalogo euro-coins.tv, ${found.catalog.length === 1 ? "una confezione" : `${found.catalog.length} confezioni`} di quell'anno`}
          </p>
          <ul>
            {found.catalog.slice(0, 6).map((item) => (
              <li key={item.url} className="flex items-center justify-between gap-3 border-b border-line/60 py-2 last:border-0">
                <a href={item.url} target="_blank" rel="noreferrer" className="min-w-0 text-sm">
                  <span className="block">{item.title}</span>
                  <span className="block text-xs text-muted">
                    {item.mintage ? `${String(item.mintage).replace(/\B(?=(\d{3})+(?!\d))/g, ".")} pezzi` : "tiratura non scritta"}
                  </span>
                </a>
                <UseButton price={item.price} done={used === item.price} onClick={() => apply(item.price, "euro-coins.tv", found.asOf)} />
              </li>
            ))}
          </ul>
        </>
      ) : null}

      {found && !nothing && found.listings.length === 0 && found.webNote ? <p className="mt-3 text-xs text-muted">Annunci non arrivati. {found.webNote}</p> : null}

      {found && found.listings.length > 0 ? (
        <>
          <p className="mt-3 text-xs text-muted">
            Annunci trovati: {found.listings.length}. «Riletto» vuol dire che il prezzo l'ho letto io dalla pagina. Possono essere versioni diverse (coincard, fondo specchio): guarda il titolo.
          </p>
          <ul>
            {found.listings.map((row) => (
              <li key={row.url} className="flex items-center justify-between gap-3 border-b border-line/60 py-2 last:border-0">
                <a href={row.url} target="_blank" rel="noreferrer" className="min-w-0 text-sm">
                  <span className="flex items-center gap-1.5 font-medium">
                    {row.site}
                    <ExternalLink className="size-3.5 text-muted" aria-hidden="true" />
                  </span>
                  <span className="block truncate text-xs text-muted">{row.title || "senza titolo"}</span>
                  <span className="block text-xs text-muted">
                    {row.sold ? "venduto" : "in vendita"} · {row.verified ? "riletto" : "da controllare"}
                  </span>
                </a>
                <UseButton price={row.price} done={used === row.price} onClick={() => apply(row.price, row.site, found.asOf)} />
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {used != null ? (
        <p className="mt-2 text-xs text-muted" role="status">
          {formatEUR(used)} in uso, con fonte e data.
        </p>
      ) : null}
    </div>
  );
}

function UseButton({ price, done, onClick }: { price: number; done: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      className={`flex min-h-11 shrink-0 items-center gap-1 rounded-full px-3 text-sm tabular-nums ring-1 ${done ? "bg-gold/15 text-gold ring-gold/50" : "ring-line"}`}
      onClick={onClick}
      aria-label={done ? `${formatEUR(price)}, in uso` : `Usa ${formatEUR(price)}`}
    >
      {done ? <Check className="size-4" aria-hidden="true" /> : null}
      {done ? formatEUR(price) : `Usa ${formatEUR(price)}`}
    </button>
  );
}
