import { dbStamp } from "@/lib/price-db";
import { useMemo, useState } from "react";
import type { Entry } from "@/data/entries";
import { formatEUR, quotedUnit } from "@/data/values";
import { setsContaining, type AlbumTotals } from "@/data/album-totals";
import { formatIssued } from "@/data/facts";
import { rarityOf } from "@/data/rarity";
import { CompositionBar, CountryBars, HistoryChart, RarityBars, YearBars } from "@/components/value-chart";
import { addDays, addedValueOf, decomposeValue, pointValue, sliceHistory, todayISO, topRisers } from "@/lib/album-insights";
import { holdingOf, useCollection, type CoinSet, type Holding } from "@/lib/collection";
import { mintPlan } from "@/lib/mint-variants";
import { albumQuoteCoverage, seriesPoints } from "@/lib/price-history";

type Span = "6m" | "1y" | "all";

function signed(value: number) {
  if (value > 0) return `+${formatEUR(value)}`;
  return formatEUR(value);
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
  const history = useCollection((s) => s.valueHistory ?? []);
  const lastRun = useCollection((s) => s.lastPriceRun);
  const [span, setSpan] = useState<Span>("1y");
  const [allCountries, setAllCountries] = useState(false);
  const today = todayISO();
  const window = useMemo(() => sliceHistory(history, today, span), [history, today, span]);
  const rows = useMemo(
    () =>
      entries.map((coin) => {
        const holding = holdingOf(holdings, coin.id);
        return {
          qty: holding.qty,
          medal: coin.medal,
          estimated: quotedUnit(coin, holding, holding.grade).price,
          addedAt: holding.addedAt,
        };
      }),
    [entries, holdings],
  );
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

  const then = window[0];
  const baseline = then ? pointValue(then) : 0;
  const split = then ? decomposeValue(baseline, totals.valued, addedValueOf(rows, then.date)) : null;
  const cut = span === "6m" ? addDays(today, -183) : span === "1y" ? addDays(today, -366) : (history[0]?.date ?? today);
  const covered = Boolean(then && then.date <= cut);
  const where = !then
    ? ""
    : !covered
      ? `Dal ${formatIssued(then.date)}`
      : span === "6m"
        ? "In sei mesi"
        : span === "1y"
          ? "In un anno"
          : "Da quando registri il valore";
  const deltaLine =
    split == null
      ? ""
      : split.delta > 0
        ? `${where} il valore è salito di ${signed(split.delta)}`
        : split.delta < 0
          ? `${where} il valore è sceso di ${formatEUR(Math.abs(split.delta))}`
          : `${where} il valore è fermo.`;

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

  const moves = useMemo(() => {
    const rows: { id: string; title: string; pct: number }[] = [];
    for (const coin of entries) {
      if (coin.custom || coin.medal) continue;
      const holding = holdingOf(holdings, coin.id);
      const letters: (string | null)[] = [null, ...(mintPlan(coin.id)?.map((row) => row.letter) ?? [])];
      for (const letter of letters) {
        const points = seriesPoints(coin, holding, letter);
        const later = points.slice(1).filter((point) => point.source !== "facciale");
        if (later.length === 0 || points[0].price <= 0) continue;
        const to = later[later.length - 1].price;
        rows.push({
          id: letter ? `${coin.id}@${letter}` : coin.id,
          title: letter ? `${coin.title} ${letter}` : coin.title,
          pct: ((to - points[0].price) / points[0].price) * 100,
        });
      }
    }
    return rows;
  }, [entries, holdings]);
  const climbed = [...moves].filter((row) => row.pct > 0).sort((a, b) => b.pct - a.pct).slice(0, 5);
  const fallen = [...moves].filter((row) => row.pct < 0).sort((a, b) => a.pct - b.pct).slice(0, 5);

  return (
    <div>
      <h2 className="font-display text-[26px] leading-tight">Valore</h2>
      <p className="mt-2 font-display text-4xl leading-tight break-words tabular-nums text-gold">
        da {formatEUR(totals.low)} a {formatEUR(totals.high)}
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="button" className="min-h-12 rounded-full bg-gold px-3 text-[15px] font-semibold text-ink" onClick={onHistory}>
          Storico e database
        </button>
        <button type="button" className="min-h-12 rounded-full px-3 text-[15px] text-gold ring-1 ring-gold" onClick={onRanking}>
          Classifica
        </button>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {[
          { label: "Commemorative", value: totals.commemorative.high },
          { label: "Ordinarie", value: totals.ordinary.high },
          { label: "Cofanetti", value: totals.sets.value },
        ].map((tile) => (
          <div key={tile.label} className="min-w-0 rounded-2xl bg-surface px-2.5 py-2 ring-1 ring-line">
            <p className="truncate text-[10px] tracking-[0.04em] text-muted uppercase">{tile.label}</p>
            <p className={"truncate font-display text-lg tabular-nums " + (tile.value > 0 ? "text-cream" : "text-muted-2")}>
              {tile.value > 0 ? formatEUR(tile.value) : "—"}
            </p>
          </div>
        ))}
      </div>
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
      {climbed.length > 0 ? (
        <div className="mt-4">
          <h3 className="text-[11px] tracking-[0.16em] text-gold uppercase">Salite di più</h3>
          <ul>
            {climbed.map((row) => (
              <li key={row.id}>
                <button type="button" className="flex min-h-11 w-full items-center justify-between gap-2 text-left" onClick={() => onOpen(row.id.split("@")[0])}>
                  <span className="truncate text-sm">{row.title}</span>
                  <span className="text-sm text-[#3d9b74] tabular-nums">+{Math.round(row.pct).toLocaleString("it-IT")}%</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {fallen.length > 0 ? (
        <div className="mt-4">
          <h3 className="text-[11px] tracking-[0.16em] text-gold uppercase">Scese di più</h3>
          <ul>
            {fallen.map((row) => (
              <li key={row.id}>
                <button type="button" className="flex min-h-11 w-full items-center justify-between gap-2 text-left" onClick={() => onOpen(row.id.split("@")[0])}>
                  <span className="truncate text-sm">{row.title}</span>
                  <span className="text-sm text-[#d15c56] tabular-nums">{Math.round(row.pct).toLocaleString("it-IT")}%</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="mt-4 flex gap-2" role="group" aria-label="Periodo">
        {(
          [
            ["6m", "6 mesi"],
            ["1y", "1 anno"],
            ["all", "Sempre"],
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

      {history.length < 1 || window.length < 1 ? (
        <p className="mt-4 text-sm leading-relaxed text-cream">Il primo punto si scrive quando apri l’app.</p>
      ) : (
        <HistoryChart points={window.length > 0 ? window : history.slice(-1)} />
      )}

      {history.length >= 2 && window.length >= 2 && split ? (
        <div className="worth-slab mt-4 rounded-[22px] p-4">
          <p className="text-sm leading-relaxed text-cream">{deltaLine}</p>
          {split.added == null ? (
            <p className="mt-3 text-sm leading-relaxed text-cream">
              La scomposizione parte dalle monete aggiunte da ora in poi. Quelle già in album non hanno una data, e non la invento.
            </p>
          ) : (
            <div className="mt-3 grid grid-cols-2 gap-2">
              <div className="rounded-2xl bg-ink/40 p-3">
                <p className="text-[11px] text-cream">Monete aggiunte dopo</p>
                <p className="mt-1 font-display text-xl tabular-nums">{formatEUR(split.added)}</p>
              </div>
              <div className="rounded-2xl bg-ink/40 p-3">
                <p className="text-[11px] text-cream">Movimento dei prezzi</p>
                <p className="mt-1 font-display text-xl tabular-nums">{signed(split.movement ?? 0)}</p>
              </div>
            </div>
          )}
        </div>
      ) : null}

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
          { label: "Commemorative", value: totals.commemorative.valued, color: "#f3d07a" },
          { label: "Ordinarie", value: totals.ordinary.valued, color: "#7aa2e3" },
          { label: "Cofanetti", value: totals.sets.value, color: "#e7d7b1" },
        ]}
      />


      <p className="mt-4 text-xs leading-relaxed text-muted">
        {history[0]
          ? `La linea oro è il valore: quotazione importata dove c’è, stima dove non c’è. Parte dal ${formatIssued(history[0].date)}. La blu tratteggiata è il facciale. Sono prezzi richiesti, non pezzi venduti.`
          : "Non c’è ancora una linea. Il primo punto si scrive quando apri l’app."}
      </p>
    </div>
  );
}
