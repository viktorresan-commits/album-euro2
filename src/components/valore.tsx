import { useMetalAuto } from "@/lib/use-metal-auto";
import { dbStamp } from "@/lib/price-db";
import { useMemo, useState } from "react";
import type { Entry } from "@/data/entries";
import { formatEUR, gradeUnit, isMint, pieceStates, quotedUnit } from "@/data/values";
import { setContribution, setsContaining, type AlbumTotals } from "@/data/album-totals";
import { issueTimeline, priceAt, type TimelinePiece } from "@/lib/issue-timeline";
import { formatIssued } from "@/data/facts";
import { rarityOf } from "@/data/rarity";
import { CompositionBar, CountryBars, HistoryChart, RarityBars, YearBars } from "@/components/value-chart";
import { pointValue, todayISO, topRisers } from "@/lib/album-insights";
import { holdingOf, useCollection, type CoinSet, type Holding } from "@/lib/collection";
import { ordinaryImg } from "@/data/ordinarie-img";
import { albumQuoteCoverage, seriesPoints } from "@/lib/price-history";

type Span = "6m" | "1y" | "all";

function signed(value: number) {
  if (value > 0) return `+${formatEUR(value)}`;
  return formatEUR(value);
}

/** Andamento in piccolo: una linea, senza assi. Verde se sale, rossa se scende. */
function MiniTrend({ values, down }: { values: number[]; down?: boolean }) {
  if (values.length < 2) return <span className="w-14 shrink-0" aria-hidden="true" />;
  const min = Math.min(...values);
  const span = Math.max(...values) - min || 1;
  const falling = down ?? values[values.length - 1] < values[0];
  const points = values.map((value, index) => `${((index / (values.length - 1)) * 52 + 2).toFixed(1)},${(22 - ((value - min) / span) * 18).toFixed(1)}`).join(" ");
  return (
    <svg viewBox="0 0 56 26" className="h-7 w-14 shrink-0" aria-hidden="true">
      <polyline fill="none" stroke={falling ? "#ff9a8a" : "#7fd6a0"} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" points={points} />
    </svg>
  );
}

function YearValue({ rows }: { rows: { year: number; value: number; quoted: number; estimated: number }[] }) {
  const max = Math.max(1, ...rows.map((row) => row.value));
  return (
    <figure className="mt-6">
      <figcaption className="font-display text-xl">Nel corso degli anni</figcaption>
      <p className="mt-1 text-xs leading-relaxed text-muted">
        Valore di oggi delle monete che hai, per anno di emissione. Dove c’è una quotazione uso quella, altrimenti la stima. Non è un prezzo del passato e non riempio gli anni vuoti.
      </p>
      {rows.length === 0 ? (
        <p className="mt-2 text-sm text-cream">Nessuna moneta in album. Lo storico compare quando ne segni una.</p>
      ) : (
        <ul className="mt-2">
          {rows.map((row) => (
            <li key={row.year} className="mt-2">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="tabular-nums">{row.year}</span>
                <span className="tabular-nums text-cream">{formatEUR(row.value)}</span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[#16244a]" aria-hidden="true">
                <div className="h-full rounded-full bg-gold" style={{ width: `${Math.max(4, (row.value / max) * 100)}%` }} />
              </div>
              <p className="text-[11px] text-muted">
                {row.quoted > 0 ? `${row.quoted} con quotazione` : "nessuna quotazione"}
                {row.estimated > 0 ? ` · ${row.estimated} in stima` : ""}
              </p>
            </li>
          ))}
        </ul>
      )}
    </figure>
  );
}

export function Valore({
  entries,
  holdings,
  totals,
  sets,
  onOpen,
  onRanking,
  onHistory,
  onYear,
}: {
  entries: Entry[];
  holdings: Record<string, Holding>;
  totals: AlbumTotals;
  sets: CoinSet[];
  onOpen: (id: string) => void;
  onRanking: () => void;
  onHistory: () => void;
  onYear: (year: number) => void;
}) {
  useMetalAuto();
  const lastRun = useCollection((s) => s.lastPriceRun);
  const [span, setSpan] = useState<Span>("all");
  const [allCountries, setAllCountries] = useState(false);
  const today = todayISO();
  const risers = useMemo(
    () =>
      topRisers(
        entries.map((coin) => ({
          id: coin.id,
          title: coin.title,
          country: coin.country,
          sightings: holdingOf(holdings, coin.id).sightings ?? [],
        })),
        today,
      ),
    [entries, holdings, today],
  );

  // Il valore dalle emissioni a oggi: un punto per anno, con i soli pezzi già usciti.
  const timeline = useMemo(() => {
    const inSets = setsContaining(sets);
    const byId = Object.fromEntries(entries.map((coin) => [coin.id, coin]));
    const pieces: TimelinePiece[] = [];
    for (const coin of entries) {
      const h = holdings[coin.id];
      if (!h || h.qty < 1 || coin.medal || inSets.has(coin.id)) continue;
      const face = coin.face ?? 2;
      const now = quotedUnit(coin, h, h.grade).price;
      const series = coin.custom ? [] : seriesPoints(coin, h, null);
      const market = (date: string) => h.qty * Math.max(face, priceAt(series, date) ?? gradeUnit(coin, "fdc"));
      pieces.push({
        year: coin.year,
        pieces: h.qty,
        sure: h.qty * (coin.custom ? now : face),
        valueAt: isMint(h.grade) && !coin.custom ? (date) => h.qty * Math.max(face, priceAt(series, date) ?? now) : () => h.qty * now,
        marketAt: coin.custom ? () => h.qty * now : market,
      });
    }
    const raw = sets.filter((set) => set.qty >= 1).map((set) => ({ set, value: setContribution(set, { byId, metal: { argento: null, oro: null }, holdings }) ?? 0 }));
    const rawSum = raw.reduce((sum, row) => sum + row.value, 0);
    const scale = rawSum > 0 ? totals.sets.value / rawSum : 0;
    for (const row of raw) {
      const value = row.value * scale;
      if (value <= 0) continue;
      pieces.push({ year: row.set.year > 0 ? row.set.year : Number(today.slice(0, 4)), pieces: row.set.qty, sure: value, valueAt: () => value, marketAt: () => value });
    }
    const points = issueTimeline(pieces, today);
    // L'ultimo punto è il totale che vedi in alto, al centesimo.
    if (points.length > 0) {
      const last = points[points.length - 1];
      points[points.length - 1] = { ...last, nominal: Math.round((totals.nominal + totals.sets.value) * 100) / 100, valued: totals.high, estimated: Math.max(last.estimated, totals.high) };
    }
    return points;
  }, [entries, holdings, sets, totals, today]);
  const timelineShown = span === "all" ? timeline : timeline.slice(-(span === "6m" ? 6 : 11));
  const timelineLast = timeline[timeline.length - 1] ?? { date: today, nominal: 0, estimated: 0, valued: 0, pieces: 0 };

  const contained = useMemo(() => setsContaining(sets), [sets]);
  const yearNow = Number(today.slice(0, 4));
  const yearRows = useMemo(() => {
    const rowsByYear: { year: number; owned: number; all: number }[] = [];
    for (let year = 2004; year <= yearNow; year += 1) {
      const list = entries.filter((coin) => !coin.custom && !coin.ordinary && coin.year === year);
      rowsByYear.push({
        year,
        all: list.length,
        owned: list.filter((coin) => holdingOf(holdings, coin.id).qty > 0 || contained.has(coin.id)).length,
      });
    }
    return rowsByYear;
  }, [contained, entries, holdings, yearNow]);
  const valueByYear = useMemo(() => {
    const map = new Map<number, { value: number; quoted: number; estimated: number }>();
    for (const coin of entries) {
      if (coin.custom || coin.medal || coin.ordinary) continue;
      const holding = holdingOf(holdings, coin.id);
      const inSet = contained.has(coin.id);
      if (holding.qty < 1 && !inSet) continue;
      const quote = quotedUnit(coin, holding.qty > 0 ? holding : null, holding.grade);
      const row = map.get(coin.year) ?? { value: 0, quoted: 0, estimated: 0 };
      row.value += quote.price * (holding.qty > 0 ? holding.qty : 1);
      if (quote.kind === "vista" || quote.kind === "mercato") row.quoted += 1;
      else row.estimated += 1;
      map.set(coin.year, row);
    }
    return [...map.entries()].map(([year, row]) => ({ year, ...row })).sort((a, b) => a.year - b.year);
  }, [contained, entries, holdings]);
  const rarityRows = useMemo(() => {
    return [5, 4, 3, 2, 1].map((stars) => {
      const list = entries.filter((coin) => !coin.custom && !coin.ordinary && rarityOf(coin.mintage) === stars);
      const owned = list.filter((coin) => holdingOf(holdings, coin.id).qty > 0 || contained.has(coin.id)).length;
      return { stars, owned, missing: list.length - owned };
    });
  }, [contained, entries, holdings]);
  const countryRows = useMemo(() => {
    const map = new Map<string, number>();
    for (const coin of entries) {
      if (coin.medal || !coin.country) continue;
      const holding = holdingOf(holdings, coin.id);
      if (holding.qty < 1 || contained.has(coin.id)) continue;
      const quote = quotedUnit(coin, holding, holding.grade);
      map.set(coin.country, (map.get(coin.country) ?? 0) + quote.price * holding.qty);
    }
    for (const set of sets) {
      if (set.qty < 1 || !set.country) continue;
      const value = set.value != null ? set.value * set.qty : set.paid;
      if (value == null) continue;
      map.set(set.country, (map.get(set.country) ?? 0) + value);
    }
    return [...map.entries()]
      .map(([country, value]) => ({ country, value }))
      .sort((a, b) => b.value - a.value);
  }, [contained, entries, holdings, sets]);

  const quoteLine = useMemo(() => albumQuoteCoverage(entries, holdings), [entries, holdings]);

  // Andamento di ogni moneta che hai: tutti i prezzi veri in ordine, e il passo dall'inizio alla fine.
  // Il confronto parte dal primo prezzo di mercato, non dal facciale: altrimenti ogni moneta «sale» del mille per cento.
  const holdingsRows = useMemo(() => {
    const out: { id: string; title: string; country: string; qty: number; unit: number; total: number; series: number[]; dates: string[]; delta: number; pct: number | null }[] = [];
    for (const coin of entries) {
      if (coin.medal) continue;
      const holding = holdingOf(holdings, coin.id);
      if (holding.qty < 1) continue;
      const unit = quotedUnit(coin, holding, holding.grade).price;
      const real = coin.custom ? [] : seriesPoints(coin, holding, null).filter((point) => point.source !== "facciale" && point.price > 0);
      const first = real[0];
      const last = real[real.length - 1];
      const moved = real.length >= 2 && first.price > 0;
      out.push({
        id: coin.id,
        title: coin.title,
        country: coin.country,
        qty: holding.qty,
        unit,
        total: unit * holding.qty,
        series: real.map((point) => point.price),
        dates: real.map((point) => point.date),
        delta: moved ? last.price - first.price : 0,
        pct: moved ? ((last.price - first.price) / first.price) * 100 : null,
      });
    }
    return out.sort((x, y) => y.total - x.total);
  }, [entries, holdings]);
  const top = holdingsRows.slice(0, 6);
  const climbed = holdingsRows.filter((row) => row.delta > 0.005).sort((x, y) => y.delta - x.delta).slice(0, 5);
  const fallen = holdingsRows.filter((row) => row.delta < -0.005).sort((x, y) => x.delta - y.delta).slice(0, 5);
  const market = totals.high;
  const sure = totals.nominal + totals.sets.value;
  const extra = Math.max(0, market - sure);
  // Quanto varrebbero le monete sciolte se fossero tutte fior di conio: è un «se», non entra nel totale.
  const mintCount = entries.reduce((sum, coin) => sum + (!coin.medal && !coin.custom && (holdings[coin.id]?.qty ?? 0) > 0 && isMint(holdings[coin.id].grade) ? 1 : 0), 0);
  const ifMint = entries.reduce((sum, coin) => {
    const h = holdings[coin.id];
    if (!h || h.qty < 1 || coin.medal || coin.custom || isMint(h.grade)) return sum;
    return sum + h.qty * Math.max(0, gradeUnit(coin, "fdc") - (coin.face ?? 2));
  }, 0);
  const slices = [
    { label: "Commemorative", value: totals.commemorative.high, color: "#2979ff" },
    { label: "Ordinarie", value: totals.ordinary.high, color: "#7aa2e3" },
    { label: "Cofanetti", value: totals.sets.value, color: "#f5d076" },
  ];
  const sliceSum = slices.reduce((sum, part) => sum + part.value, 0);

  return (
    <div>
      <h2 className="font-display text-[26px] leading-tight">Il tuo portafoglio</h2>
      <section className="wallet-card relative mt-3 overflow-hidden rounded-3xl p-4" aria-label="Valore della collezione">
        <p className="text-[13px] text-muted">Valore dell'album</p>
        <p className="mt-0.5 font-display text-[40px] leading-none break-words tabular-nums text-gold">{formatEUR(market)}</p>
        <p className="mt-1.5 text-[13px] leading-snug text-muted">Ogni moneta conta 2 euro. Il prezzo di mercato entra solo per quelle che segni fior di conio o fondo specchio{mintCount > 0 ? ` (ora ${mintCount})` : " (ora nessuna)"}, più i cofanetti.</p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <div className="rounded-2xl bg-ink/45 px-3 py-2.5 ring-1 ring-line">
            <p className="text-xs text-muted">Valore sicuro</p>
            <p className="font-display text-[22px] leading-tight tabular-nums text-cream">{formatEUR(sure)}</p>
            <p className="text-[11px] leading-snug text-muted-2">Facciale delle monete{totals.sets.value > 0 ? " più i cofanetti" : ""}: una 2 euro vale sempre 2 euro</p>
          </div>
          <div className="rounded-2xl bg-ink/45 px-3 py-2.5 ring-1 ring-line">
            <p className="text-xs text-muted">Se fossero fior di conio</p>
            <p className={"font-display text-[22px] leading-tight tabular-nums " + (ifMint > 0 ? "text-[#7fd6a0]" : "text-cream")}>{ifMint > 0 ? `+${formatEUR(ifMint)}` : "—"}</p>
            <p className="text-[11px] leading-snug text-muted-2">{extra > 0 ? `Già contati sopra il facciale: ${formatEUR(extra)}. ` : ""}Non entra nel totale</p>
          </div>
        </div>
        {(() => {
          // Conteggio dei tuoi pezzi per stato, commemorative e ordinarie divise.
          const count = (list: typeof entries) =>
            list.reduce(
              (sum, coin) => {
                const h = holdings[coin.id];
                if (!h || h.qty < 1 || coin.medal) return sum;
                const st = pieceStates(h);
                return { circolate: sum.circolate + st.circolate, fdc: sum.fdc + st.fdc, errori: sum.errori + st.errori };
              },
              { circolate: 0, fdc: 0, errori: 0 },
            );
          const rows = [
            ["Commemorative", count(entries.filter((coin) => !coin.ordinary))],
            ["Ordinarie", count(entries.filter((coin) => coin.ordinary))],
          ] as const;
          if (rows.every(([, c]) => c.circolate + c.fdc + c.errori === 0)) return null;
          return (
            <table className="mt-4 w-full text-sm tabular-nums" data-states="1">
              <caption className="pb-1 text-left text-xs text-muted">I tuoi pezzi per stato</caption>
              <thead>
                <tr className="text-xs text-muted">
                  <th className="text-left font-normal" scope="col"></th>
                  <th className="pl-2 text-right text-[11px] font-normal" scope="col">Circolate</th>
                  <th className="pl-2 text-right text-[11px] font-normal" scope="col">Fior di conio</th>
                  <th className="pl-2 text-right text-[11px] font-normal" scope="col">Con errore</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(([label, c]) => (
                  <tr key={label} className="border-t border-line">
                    <th className="py-1.5 text-left font-normal text-cream" scope="row">{label}</th>
                    <td className="text-right">{c.circolate}</td>
                    <td className="text-right text-[#7fd6a0]">{c.fdc}</td>
                    <td className="text-right text-gold">{c.errori}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          );
        })()}
        {sliceSum > 0 ? (
          <div className="mt-4 flex items-center gap-4">
            <svg viewBox="0 0 42 42" className="size-[104px] shrink-0 -rotate-90" role="img" aria-label="Come è diviso il valore">
              <circle cx="21" cy="21" r="15.915" fill="none" stroke="rgba(143,160,196,0.18)" strokeWidth="5.5" />
              {(() => {
                let offset = 0;
                return slices.filter((part) => part.value > 0).map((part) => {
                  const share = (part.value / sliceSum) * 100;
                  const node = <circle key={part.label} cx="21" cy="21" r="15.915" fill="none" stroke={part.color} strokeWidth="5.5" strokeDasharray={`${Math.max(share - 0.8, 0.5)} ${100 - Math.max(share - 0.8, 0.5)}`} strokeDashoffset={-offset} />;
                  offset += share;
                  return node;
                });
              })()}
            </svg>
            <ul className="min-w-0 flex-1">
              {slices.map((part) => (
                <li key={part.label} className="py-1 text-sm">
                  <span className="flex items-center gap-2">
                    <span className="size-2.5 shrink-0 rounded-full" style={{ background: part.color }} aria-hidden="true" />
                    <span className="text-cream">{part.label}</span>
                  </span>
                  <span className="block pl-[18px] text-[13px] tabular-nums text-muted">
                    {part.value > 0 ? `${formatEUR(part.value)} · ${Math.round((part.value / sliceSum) * 100)}%` : "—"}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="button" className="min-h-12 rounded-full bg-gold px-3 text-[15px] font-semibold text-ink" onClick={onHistory}>
          Storico e database
        </button>
        <button type="button" className="min-h-12 rounded-full px-3 text-[15px] text-gold ring-1 ring-gold" onClick={onRanking}>
          Classifica
        </button>
      </div>
      {top.length > 0 ? (
        <section className="mt-5" aria-label="I pezzi che pesano di più">
          <h3 className="font-display text-xl">I pezzi che pesano di più</h3>
          <ul className="mt-2">
            {top.map((row) => (
              <li key={row.id} className="mt-2 min-w-0">
                <button type="button" className="set-card flex w-full min-w-0 items-center gap-3 rounded-2xl p-3 text-left" onClick={() => onOpen(row.id)}>
                  <img src={ordinaryImg(row.id, true) ?? `/coins/sm/${row.id}.webp`} alt="" loading="lazy" className="set-coin size-12 shrink-0 rounded-full bg-cream object-cover" onError={(event) => { event.currentTarget.style.visibility = "hidden"; }} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] text-cream">{row.title}</span>
                    <span className="block text-xs text-muted tabular-nums">
                      {row.country}{row.qty > 1 ? ` · ${row.qty} pezzi` : ""} · {market > 0 ? `${Math.max(1, Math.round((row.total / market) * 100))}% del totale` : ""}
                    </span>
                    <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-[#16244a]" aria-hidden="true">
                      <span className="block h-full rounded-full bg-gold" style={{ width: `${Math.max(3, Math.min(100, (row.total / (top[0].total || 1)) * 100))}%` }} />
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block font-display text-lg leading-tight tabular-nums text-gold">{formatEUR(row.total)}</span>
                    {row.pct != null && Math.abs(row.delta) > 0.005 ? (
                      <span className={"block text-xs tabular-nums " + (row.delta > 0 ? "text-[#7fd6a0]" : "text-[#ff9a8a]")}>{row.delta > 0 ? "+" : ""}{Math.round(row.pct)}%</span>
                    ) : null}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {totals.sets.unpriced > 0 ? (
        <p className="mt-2 text-xs text-muted">{totals.sets.unpriced} cofanetti senza prezzo, fuori dal totale.</p>
      ) : null}
      <div className="mt-2 grid grid-cols-2 gap-2">
        <div className="rounded-2xl bg-raised px-3 py-2">
          <p className="text-[10px] tracking-[0.12em] text-muted uppercase">Speso</p>
          <p className="font-display text-lg tabular-nums">{formatEUR(totals.spent)}</p>
        </div>
        <div className="rounded-2xl bg-raised px-3 py-2">
          <p className="text-[10px] tracking-[0.12em] text-muted uppercase">Guadagno o perdita</p>
          <p
            className={
              "font-display text-lg tabular-nums " +
              (totals.spentOn === 0 || Math.abs(totals.gain) < 0.005 ? "" : totals.gain > 0 ? "text-[#6fd08c]" : "text-[#ff9a8a]")
            }
          >
            {totals.spentOn === 0 ? "—" : (totals.gain > 0 ? "+" : "") + formatEUR(totals.gain)}
          </p>
        </div>
      </div>
      <p className="mt-1 text-xs text-muted">
        Calcolato su {totals.spentOn} {totals.spentOn === 1 ? "pezzo che ha" : "pezzi che hanno"} il prezzo pagato. Gli altri non entrano.
      </p>
      <p className="mt-2 text-sm text-cream">
        {totals.commemorative.types + totals.ordinary.types} monet{totals.commemorative.types + totals.ordinary.types === 1 ? "a" : "e"}
        {" · "}
        {lastRun ? `prezzi aggiornati il ${formatIssued(lastRun.at)}` : `valori di catalogo del ${formatIssued(dbStamp().asOf)}`}
      </p>
      <p className="mt-2 text-sm text-cream">
        Quotazioni: {quoteLine.quoted} su {quoteLine.owned} monet{quoteLine.owned === 1 ? "a" : "e"} in album
        {quoteLine.latest ? `, l'ultima del ${formatIssued(quoteLine.latest)}` : ""}.
      </p>
      {[
        { title: "In salita", rows: climbed, up: true },
        { title: "In discesa", rows: fallen, up: false },
      ].map((block) =>
        block.rows.length > 0 ? (
          <section key={block.title} className="mt-5" aria-label={block.title}>
            <h3 className="font-display text-xl">{block.title}</h3>
            <p className="text-xs text-muted">Dal primo all'ultimo prezzo di mercato che conosco, per una moneta.</p>
            <ul className="mt-1">
              {block.rows.map((row) => (
                <li key={row.id}>
                  <button type="button" className="flex min-h-12 w-full items-center gap-3 border-b border-line/60 py-2 text-left" onClick={() => onOpen(row.id)}>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm text-cream">{row.title}</span>
                      <span className="block text-xs text-muted tabular-nums">
                        da {formatEUR(row.series[0])} a {formatEUR(row.series[row.series.length - 1])}
                      </span>
                    </span>
                    <MiniTrend values={row.series} down={!block.up} />
                    <span className={"w-[4.6rem] shrink-0 text-right text-sm tabular-nums " + (block.up ? "text-[#7fd6a0]" : "text-[#ff9a8a]")}>
                      {block.up ? "+" : "−"}{formatEUR(Math.abs(row.delta))}
                      <span className="block text-xs">{block.up ? "+" : ""}{Math.round(row.pct ?? 0)}%</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : null,
      )}

      <h3 className="mt-6 font-display text-xl">Il valore nel tempo</h3>
      <div className="mt-4 flex gap-2" role="group" aria-label="Periodo">
        {(
          [
            ["6m", "5 anni"],
            ["1y", "10 anni"],
            ["all", "Dall'emissione"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={span === id}
            className={"min-h-11 rounded-full px-3 text-sm " + (span === id ? "bg-gold font-medium text-ink" : "text-cream ring-1 ring-line")}
            onClick={() => setSpan(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {timeline.length < 1 ? (
        <p className="mt-4 text-sm leading-relaxed text-cream">Segna la prima moneta: il grafico parte dal suo anno di emissione.</p>
      ) : (
        <>
          <HistoryChart points={timelineShown} yearly nominalLabel="Valore sicuro" estimateLabel="Se fossero fior di conio" />
          <div className="worth-slab mt-4 rounded-[22px] p-4">
            <p className="text-sm leading-relaxed text-cream">
              Dal {timeline[0].date.slice(0, 4)} a oggi, per i pezzi che hai adesso: {formatEUR(pointValue(timeline[timeline.length - 1]))} nell'album
              {timelineLast.estimated - pointValue(timelineLast) > 0.009 ? `, ${formatEUR(timelineLast.estimated)} se fossero tutti fior di conio` : ""}.
            </p>
            <p className="mt-2 text-xs leading-relaxed text-muted">
              Ogni anno contano solo i pezzi già usciti in quell'anno. Non è la storia dei tuoi acquisti: le date in cui li hai presi non le conosco. I cofanetti e i pezzi più vecchi del primo anno entrano dal primo punto, al valore di oggi.
            </p>
          </div>
        </>
      )}

      <h3 className="mt-6 font-display text-xl">Salite di più</h3>
      {risers.length === 0 ? (
        <p className="mt-2 text-sm text-cream">Nessuna moneta ha due prezzi datati negli ultimi sei mesi.</p>
      ) : (
        <ul className="mt-2">
          {risers.map((row) => {
            const sightings = holdingOf(holdings, row.id).sightings ?? [];
            const last = sightings[sightings.length - 1];
            return (
              <li key={row.id}>
                <button type="button" className="flex min-h-11 w-full items-center justify-between gap-3 py-2 text-left" onClick={() => onOpen(row.id)}>
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{row.title}</span>
                    <span className="block text-xs text-muted">
                      {row.country}
                      {last ? ` · ${last.date} · ${last.source}` : ""}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block font-display text-lg tabular-nums text-gold">{formatEUR(row.now)}</span>
                    <span className="block text-xs tabular-nums text-cream">{signed(row.delta)}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <YearBars rows={yearRows} onYear={onYear} />
      <YearValue rows={valueByYear} />
      <RarityBars rows={rarityRows} />
      <CountryBars rows={countryRows} expanded={allCountries} onToggle={() => setAllCountries((value) => !value)} />
      <CompositionBar
        parts={[
          { label: "Commemorative", value: totals.commemorative.valued, color: "#2979ff" },
          { label: "Ordinarie", value: totals.ordinary.valued, color: "#7aa2e3" },
          { label: "Cofanetti", value: totals.sets.value, color: "#f5d076" },
        ]}
      />


      <p className="mt-4 text-xs leading-relaxed text-muted">
        La linea oro è il valore dell'album: 2 euro a moneta, prezzo di mercato solo per le fior di conio, più i cofanetti. La punteggiata è quanto varrebbero fior di conio: prezzi richiesti dai negozi, non pezzi venduti.
      </p>
    </div>
  );
}
