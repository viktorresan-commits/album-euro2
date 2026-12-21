import { useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from "react";
import { Check, ChevronRight, CircleDot, Euro, ListChecks, Plus, Search, Star } from "lucide-react";
import { COIN_YEARS } from "@/data/coins";
import type { Entry } from "@/data/entries";
import { formatEUR, quotedUnit } from "@/data/values";
import { albumTotals } from "@/data/album-totals";
import { Flag } from "@/components/flags";
import { fold, groupSearch, minutesFor, planPriceRun, todayISO } from "@/lib/album-insights";
import { holdingOf, useCollection, type Holding, type PriceJob } from "@/lib/collection";
import { mintPlan } from "@/lib/mint-variants";
import { lookupAskingPrice, type PriceLookup } from "@/lib/price-lookup";

type OwnFilter = "tutto" | "mancanti" | "album";
type Phase = "attesa" | "cerco" | "ok" | "vuoto";
type QueueRow = {
  id: string;
  phase: Phase;
  oldPrice: number | null;
  newPrice: number | null;
  date: string;
  source: string;
};

const EXAMPLES = ["Grace Kelly", "Erasmus", "Slovenia 2022", "sotto 5 €", "Francia 1999"];

/** Miniatura nel risultato: l'immagine di catalogo, o la sigla se non c'è. */
function Thumb({ coin, owned }: { coin: Entry; owned: boolean }) {
  const [failed, setFailed] = useState(coin.custom || coin.ordinary === true);
  const code = coin.code || coin.country.slice(0, 2).toUpperCase();
  return (
    <span
      className={
        "grid size-11 shrink-0 place-items-center overflow-hidden rounded-full " +
        (owned ? "coin-well bg-cream" : "coin-ghost")
      }
      aria-hidden="true"
    >
      {failed ? (
        <span className={"font-display text-xs font-semibold " + (owned ? "!text-ink" : "")}>{code}</span>
      ) : (
        <img
          src={`/coins/sm/${coin.id}.webp`}
          alt=""
          loading="lazy"
          decoding="async"
          className="size-full object-cover"
          onError={() => setFailed(true)}
        />
      )}
    </span>
  );
}

function passes(qty: number, filter: OwnFilter) {
  if (filter === "mancanti") return qty < 1;
  if (filter === "album") return qty > 0;
  return true;
}

function Highlight({ text, query }: { text: string; query: string }) {
  const tokens = fold(query)
    .split(/\s+/)
    .filter((token) => token.length >= 2 && !/^\d+$/.test(token));
  const chars = [...text];
  if (tokens.length === 0 || chars.some((ch) => fold(ch).length !== 1)) return <>{text}</>;
  const folded = chars.map((ch) => fold(ch)).join("");
  const marks = chars.map(() => false);
  for (const token of tokens) {
    let from = 0;
    while (from <= folded.length - token.length) {
      const at = folded.indexOf(token, from);
      if (at < 0) break;
      for (let i = at; i < at + token.length && i < marks.length; i += 1) marks[i] = true;
      from = at + token.length;
    }
  }
  const nodes = [];
  let i = 0;
  while (i < chars.length) {
    const on = marks[i];
    let j = i + 1;
    while (j < chars.length && marks[j] === on) j += 1;
    const slice = chars.slice(i, j).join("");
    nodes.push(
      on ? (
        <mark key={i} className="rounded-sm bg-gold/35 text-cream">
          {slice}
        </mark>
      ) : (
        <span key={i}>{slice}</span>
      ),
    );
    i = j;
  }
  return <>{nodes}</>;
}

function capHit(result: PriceLookup): number | null {
  if (result.ok) return null;
  if (result.retryInMs != null || /troppe ricerche/i.test(result.error)) return result.retryInMs ?? 60 * 60 * 1000;
  return null;
}

type ExploreTab = "paesi" | "anni" | "mappa";

/**
 * Due usi dello stesso catalogo. «esplora»: scorciatoie, paesi, anni, mappa e il giro dei prezzi.
 * «cerca»: solo la ricerca con il + accanto a ogni risultato, aperta dal + in basso.
 */
export function Trova({
  mode,
  entries,
  holdings,
  canSearch,
  tab = "paesi",
  setTab,
  onOpen,
  onYear,
  onCountry,
  onAlmost,
  onRare,
  onCheap,
  onZecca,
  map,
}: {
  mode: "esplora" | "cerca";
  entries: Entry[];
  holdings: Record<string, Holding>;
  canSearch: boolean;
  tab?: ExploreTab;
  setTab?: (tab: ExploreTab) => void;
  onOpen: (id: string) => void;
  onYear?: (year: number) => void;
  onCountry?: (country: string) => void;
  onAlmost?: () => void;
  onRare?: () => void;
  onCheap?: () => void;
  onZecca?: () => void;
  map?: ReactNode;
}) {
  const setQty = useCollection((s) => s.setQty);
  const addSighting = useCollection((s) => s.addSighting);
  const recordSnapshot = useCollection((s) => s.recordSnapshot);
  const priceJob = useCollection((s) => s.priceJob);
  const setPriceJob = useCollection((s) => s.setPriceJob);
  const setLastPriceRun = useCollection((s) => s.setLastPriceRun);
  const [query, setQuery] = useState("");
  const [own, setOwn] = useState<OwnFilter>("tutto");
  const [rows, setRows] = useState<QueueRow[]>([]);
  const [running, setRunning] = useState(false);
  const [capNote, setCapNote] = useState("");
  const [freshNote, setFreshNote] = useState("");
  const runningRef = useRef(false);
  const cancelRef = useRef(false);
  const entriesRef = useRef(entries);
  entriesRef.current = entries;

  const serieComplete = useMemo(() => {
    let count = 0;
    for (const coin of entries) {
      const plan = mintPlan(coin.id);
      if (!plan) continue;
      const ownedLetters = plan.filter((row) => (holdingOf(holdings, coin.id).variants?.[row.letter]?.qty ?? 0) > 0).length;
      if (ownedLetters > 0 && ownedLetters === plan.length) count += 1;
    }
    return count;
  }, [entries, holdings]);
  const years = useMemo(() => [...COIN_YEARS].sort((a, b) => b - a), []);
  const found = useMemo(() => groupSearch(entries, query), [entries, query]);
  const typing = query.trim().length > 0;
  const countries = useMemo(() => {
    const map = new Map<string, { country: string; code: string; owned: number; all: number; ordinaryOwned: number; ordinaryAll: number }>();
    for (const coin of entries) {
      if (coin.custom || !coin.code) continue;
      const row = map.get(coin.code) ?? { country: coin.country, code: coin.code, owned: 0, all: 0, ordinaryOwned: 0, ordinaryAll: 0 };
      const owned = holdingOf(holdings, coin.id).qty > 0;
      if (coin.ordinary) {
        row.ordinaryAll += 1;
        if (owned) row.ordinaryOwned += 1;
      } else {
        row.all += 1;
        if (owned) row.owned += 1;
      }
      map.set(coin.code, row);
    }
    return [...map.values()].sort((a, b) => a.country.localeCompare(b.country, "it"));
  }, [entries, holdings]);
  const yearBars = useMemo(() => {
    return years.map((year) => {
      const list = entries.filter((coin) => !coin.custom && !coin.ordinary && coin.year === year);
      const owned = list.filter((coin) => holdingOf(holdings, coin.id).qty > 0).length;
      return { year, all: list.length, owned };
    });
  }, [entries, holdings, years]);

  function visibleOf(list: Entry[]) {
    return list.filter((coin) => passes(holdingOf(holdings, coin.id).qty, own));
  }

  const priced =
    found.priceMax == null
      ? []
      : entries.filter((coin) => {
          if (coin.medal) return false;
          const holding = holdingOf(holdings, coin.id);
          if (!passes(holding.qty, own)) return false;
          return quotedUnit(coin, holding, holding.grade).price < (found.priceMax ?? 0);
        });
  const exact = found.priceMax == null ? visibleOf(found.exact) : priced;
  const fuzzy = found.priceMax == null ? visibleOf(found.fuzzy) : [];
  const related = found.priceMax == null ? visibleOf(found.related) : [];
  const shown = [...exact, ...fuzzy, ...related];

  function snapshotNow() {
    const live = useCollection.getState();
    const totals = albumTotals(entriesRef.current, live.holdings, live.sets ?? []);
    recordSnapshot({
      date: todayISO(),
      nominal: totals.nominal,
      estimated: totals.estimated,
      valued: totals.valued,
      pieces: totals.pieces,
    });
  }

  async function run(ids: string[], meta: { total: number; skippedFresh: number; full: boolean }) {
    if (runningRef.current) return;
    runningRef.current = true;
    cancelRef.current = false;
    setRunning(true);
    setCapNote("");
    const jobBase: PriceJob = { ids, total: meta.total, skippedFresh: meta.skippedFresh, source: "euro-muenzen.tv", full: meta.full };
    let left = [...ids];
    setPriceJob(jobBase);
    for (const id of ids) {
      if (cancelRef.current) {
        setPriceJob(left.length ? { ...jobBase, ids: left } : null);
        break;
      }
      const coin = entriesRef.current.find((item) => item.id === id);
      left = left.filter((item) => item !== id);
      if (!coin || coin.ordinary || coin.custom || coin.medal) {
        setPriceJob(left.length ? { ...jobBase, ids: left } : null);
        continue;
      }
      const holding = holdingOf(useCollection.getState().holdings, id);
      const oldPrice = holding.qty > 0 ? quotedUnit(coin, holding, holding.grade).price : null;
      setRows((current) => [{ id, phase: "cerco" as const, oldPrice, newPrice: null, date: "", source: "" }, ...current.filter((row) => row.id !== id)].slice(0, 8));
      let result: PriceLookup;
      try {
        result = await lookupAskingPrice({ data: { title: coin.title, country: coin.country, year: coin.year } });
      } catch {
        result = { ok: false, error: "La ricerca non è riuscita." };
      }
      const wait = capHit(result);
      if (wait != null) {
        setCapNote("Hai già fatto troppe ricerche. Il giro si ferma qui e non riparte da solo.");
        setPriceJob({ ...jobBase, ids: [id, ...left] });
        break;
      }
      if (result.ok) {
        addSighting(id, { price: result.price, date: result.asOf, source: result.source || "euro-muenzen.tv" });
        setRows((current) =>
          current.map((row) => (row.id === id ? { ...row, phase: "ok", newPrice: result.ok ? result.price : null, date: result.ok ? result.asOf : "", source: result.ok ? result.source : "" } : row)),
        );
      } else {
        setRows((current) => current.map((row) => (row.id === id ? { ...row, phase: "vuoto" } : row)));
      }
      setPriceJob(left.length ? { ...jobBase, ids: left } : null);
    }
    if (!cancelRef.current && left.length === 0) {
      if (meta.full) setLastPriceRun({ at: todayISO(), source: "euro-muenzen.tv" });
      setPriceJob(null);
      snapshotNow();
    }
    runningRef.current = false;
    setRunning(false);
  }

  function begin(ids: string[], full: boolean, kept?: { total: number; skippedFresh: number }) {
    if (!canSearch) {
      setCapNote("La ricerca online non è disponibile.");
      return;
    }
    const searchable = ids.filter((id) => {
      const coin = entriesRef.current.find((item) => item.id === id);
      return Boolean(coin && !coin.ordinary && !coin.custom && !coin.medal);
    });
    const plan = planPriceRun(searchable, useCollection.getState().holdings, todayISO());
    const freshCount = (kept?.skippedFresh ?? 0) + plan.fresh.length;
    setFreshNote(freshCount > 0 ? `${freshCount} già aggiornate di recente` : "");
    if (plan.todo.length === 0) {
      if (full) setLastPriceRun({ at: todayISO(), source: "euro-muenzen.tv" });
      setPriceJob(null);
      snapshotNow();
      return;
    }
    void run(plan.todo, {
      total: kept?.total ?? searchable.length,
      skippedFresh: kept?.skippedFresh ?? plan.fresh.length,
      full,
    });
  }

  useEffect(() => {
    return () => {
      cancelRef.current = true;
    };
  }, []);

  const ownedIds = entries.filter((coin) => !coin.custom && !coin.medal && !coin.ordinary && holdingOf(holdings, coin.id).qty > 0).map((coin) => coin.id);
  const albumPlan = planPriceRun(ownedIds, holdings, todayISO());

  function ResultList({ title, list }: { title: string; list: Entry[] }) {
    if (list.length === 0) return null;
    return (
      <section className="mt-5">
        <h3 className="text-[11px] tracking-[0.16em] text-gold uppercase">{title}</h3>
        <ul>
          {list.slice(0, 40).map((coin) => {
            const holding = holdingOf(holdings, coin.id);
            const owned = holding.qty > 0;
            return (
              <li key={coin.id} className="flex items-center gap-3 border-b border-line py-2">
                <Thumb coin={coin} owned={owned} />
                <button type="button" className="min-w-0 flex-1 text-left" onClick={() => onOpen(coin.id)}>
                  <span className="block truncate font-medium">
                    <Highlight text={coin.title} query={query} />
                  </span>
                  <span className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
                    <Flag code={coin.code} className="h-3 w-4" />
                    {coin.country} · <span className="tabular-nums">{coin.year}</span>
                    {coin.ordinary ? " · ordinaria" : ""}
                    {" · "}
                    {formatEUR(quotedUnit(coin, holding, holding.grade).price)}
                  </span>
                </button>
                <button
                  type="button"
                  className="grid size-11 shrink-0 place-items-center rounded-full bg-raised text-cream ring-1 ring-line"
                  aria-label={owned ? `Togli ${coin.title}` : `Segna ${coin.title}`}
                  onClick={() => setQty(coin.id, owned ? 0 : 1)}
                >
                  {owned ? <Check className="size-4 text-gold" /> : <Plus className="size-4" />}
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    );
  }

  const searchBlock = (
    <>
      <label className="relative block">
        <span className="sr-only">Cerca una moneta</span>
        <Search className="pointer-events-none absolute top-3.5 left-4 size-5 text-gold" aria-hidden="true" />
        <input
          autoFocus
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Titolo, paese, anno"
          className="h-12 w-full rounded-full bg-ink pr-4 pl-12 text-base text-cream ring-1 ring-gold outline-none placeholder:text-muted"
        />
      </label>
      <div className="mt-3 flex gap-1.5" role="group" aria-label="Possesso">
        {(
          [
            ["tutto", "Tutto"],
            ["mancanti", "Mancanti"],
            ["album", "In album"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={own === id}
            className={"min-h-10 flex-1 rounded-full px-3 text-sm " + (own === id ? "bg-gold font-medium text-ink" : "bg-ink text-cream ring-1 ring-line")}
            onClick={() => setOwn(id)}
          >
            {label}
          </button>
        ))}
      </div>
      {typing ? (
        <>
          <ResultList title="Monete" list={exact} />
          <ResultList title="Forse cercavi" list={fuzzy.slice(0, 5)} />
          <ResultList title="Cerca anche per" list={related} />
          {shown.length === 0 ? <p className="mt-4 text-sm text-muted">Niente con queste parole.</p> : null}
        </>
      ) : (
        <>
          <p className="mt-5 text-[12px] tracking-[0.12em] text-gold uppercase">Prova con</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {EXAMPLES.map((example) => (
              <button key={example} type="button" className="min-h-10 rounded-full bg-ink px-3.5 text-sm text-cream ring-1 ring-line" onClick={() => setQuery(example)}>
                {example}
              </button>
            ))}
          </div>
        </>
      )}
    </>
  );

  if (mode === "cerca") return <div>{searchBlock}</div>;

  const shortcuts: { icon: ComponentType<{ className?: string }>; title: string; text: string; go?: () => void }[] = [
    { icon: ListChecks, title: "Quasi complete", text: "Annate a cui manca poco", go: onAlmost },
    { icon: Star, title: "Le più rare", text: "Tirature basse, che non hai", go: onRare },
    { icon: Euro, title: "Sotto i 5 €", text: "Mancanti facili da trovare", go: onCheap },
    { icon: CircleDot, title: "Manca una zecca", text: `Serie complete: ${serieComplete}`, go: onZecca },
  ];

  return (
    <div>
      <h2 className="font-display text-[26px] leading-tight">Esplora</h2>
      <div className="mt-3 grid grid-cols-2 gap-2.5">
        {shortcuts.map((item) => {
          const Icon = item.icon;
          return (
            <button key={item.title} type="button" className="flex flex-col items-start gap-1 rounded-2xl bg-surface px-3.5 py-3 text-left ring-1 ring-line" onClick={item.go}>
              <Icon className="size-5 text-gold" aria-hidden="true" />
              <span className="mt-0.5 text-[15px] font-medium">{item.title}</span>
              <span className="text-[13px] leading-snug text-muted">{item.text}</span>
            </button>
          );
        })}
      </div>
      <div className="mt-4 flex gap-0.5 rounded-[13px] bg-ink p-[3px] ring-1 ring-line" role="group" aria-label="Come esplorare">
        {(
          [
            ["paesi", "Paesi"],
            ["anni", "Anni"],
            ["mappa", "Mappa"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={tab === id}
            className={"min-h-10 flex-1 rounded-[10px] text-sm " + (tab === id ? "bg-[#16264f] font-semibold text-gold" : "text-muted")}
            onClick={() => setTab?.(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "mappa" ? (
        <div className="mt-3">{map}</div>
      ) : tab === "anni" ? (
        <div className="mt-3 grid grid-cols-3 gap-2">
          {yearBars.map((bar) => (
            <button key={bar.year} type="button" className="rounded-2xl bg-surface px-3 py-2.5 text-left ring-1 ring-line" onClick={() => onYear?.(bar.year)}>
              <span className="flex items-baseline justify-between gap-2">
                <span className="font-display text-lg leading-none tabular-nums">{bar.year}</span>
                <span className={"text-xs tabular-nums " + (bar.owned > 0 ? "text-gold" : "text-muted")}>
                  {bar.owned}/{bar.all}
                </span>
              </span>
              <span className="mt-2 block h-1 overflow-hidden rounded-full bg-[#24376b]">
                <span className="block h-1 rounded-full bg-gold" style={{ width: `${bar.all ? Math.round((bar.owned / bar.all) * 100) : 0}%` }} />
              </span>
            </button>
          ))}
        </div>
      ) : (
        <ul className="mt-1">
          {countries.map((row) => (
            <li key={row.code}>
              <button type="button" className="flex min-h-14 w-full items-center gap-3 border-b border-line/60 py-2 text-left" onClick={() => onCountry?.(row.country)}>
                <Flag code={row.code} className="h-[18px] w-[26px] shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-[15px]">{row.country}</span>
                    <span className="shrink-0 text-[13px] tabular-nums text-muted">
                      <span className={row.owned > 0 ? "text-gold" : ""}>
                        {row.owned} di {row.all}
                      </span>
                      {" · "}ord. {row.ordinaryOwned}/{row.ordinaryAll}
                    </span>
                  </span>
                  <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-[#24376b]">
                    <span className="block h-1 rounded-full bg-gold" style={{ width: `${row.all ? Math.round((row.owned / row.all) * 100) : 0}%` }} />
                  </span>
                </span>
                <ChevronRight className="size-[18px] shrink-0 text-muted" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <section id="prezzi" className="mt-6 scroll-mt-20 rounded-3xl bg-surface p-4 ring-1 ring-line">
        <h3 className="font-display text-xl">Aggiorna i prezzi</h3>
        <p className="mt-1 text-sm text-muted">
          Una moneta alla volta, solo commemorative. Con l'app chiusa il giro si ferma.
          {albumPlan.todo.length > 0 ? ` Circa ${minutesFor(albumPlan.todo.length)} minut${minutesFor(albumPlan.todo.length) === 1 ? "o" : "i"} per quelle in album.` : ""}
        </p>
        {!canSearch ? <p className="mt-2 text-sm text-cream">La ricerca online non è attiva su questa installazione.</p> : null}
        {freshNote ? <p className="mt-2 text-xs text-cream">{freshNote}</p> : null}
        {capNote ? <p className="mt-2 text-sm text-gold">{capNote}</p> : null}
        {priceJob && !running ? (
          <button type="button" className="mt-3 min-h-11 w-full rounded-full bg-gold text-sm font-medium text-ink" onClick={() => begin(priceJob.ids, Boolean(priceJob.full), { total: priceJob.total, skippedFresh: priceJob.skippedFresh })}>
            Riprendi: ne restano {priceJob.ids.length}
          </button>
        ) : (
          <button
            type="button"
            className="mt-3 min-h-11 w-full rounded-full bg-gold text-sm font-medium text-ink disabled:opacity-40"
            disabled={!canSearch || running || ownedIds.length === 0}
            onClick={() => begin(ownedIds, true)}
          >
            {running ? "Cerco…" : "Aggiorna i prezzi in album"}
          </button>
        )}
        {running ? (
          <button
            type="button"
            className="mt-2 min-h-11 text-sm text-muted"
            onClick={() => {
              cancelRef.current = true;
            }}
          >
            Interrompi
          </button>
        ) : null}
        <ul className="mt-3">
          {rows.map((row) => {
            const coin = entries.find((item) => item.id === row.id);
            return (
              <li key={row.id} className="border-b border-line py-2 text-sm">
                <span className="block truncate">{coin?.title ?? row.id}</span>
                <span className="text-xs text-muted">
                  {row.phase === "cerco" ? "Cerco…" : row.phase === "ok" ? `${row.date} · ${formatEUR(row.newPrice ?? 0)} · ${row.source}` : "Nessun prezzo verificato, non l’ho scritto"}
                </span>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
