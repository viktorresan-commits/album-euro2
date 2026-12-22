import { useMemo, useState } from "react";
import { formatIssued } from "@/data/facts";
import { formatEUR } from "@/data/values";
import type { Holding } from "@/lib/collection";
import { gapIsLong, historyMove, seriesPoints, variantSeries, type SeriesPoint } from "@/lib/price-history";
import { addYears, dateMs, estimateBetween, forecastOf, niceCeil, TREND_MAX_RATE, yearsBetween, yearTicks } from "@/lib/price-trend";

type Coin = { id: string; year: number; face?: number; medal?: boolean };

const chipOn = "bg-gold font-medium text-ink";
const chipOff = "text-cream ring-1 ring-line";
const GOLD = "#00e5ff";
const ESTIMATE = "#a9b8da";
const FORECAST = "#8fb8ff";
const HORIZONS = [3, 5, 10] as const;

export function PriceSeries({
  coin,
  holding,
  letter,
}: {
  coin: Coin;
  holding: Holding;
  letter: string | null;
}) {
  const variants = useMemo(() => variantSeries(coin.id), [coin.id]);
  const [picked, setPicked] = useState<{ id: string; key: string } | null>(null);
  const variant = picked && picked.id === coin.id ? (variants.find((item) => item.key === picked.key) ?? null) : null;
  const points = variant ? variant.points : seriesPoints(coin, holding, letter);
  return (
    <div>
      {variants.length > 0 ? (
        <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Storico di quale versione">
          <button type="button" aria-pressed={!variant} className={"min-h-10 rounded-full px-3 text-[13.5px] " + (!variant ? chipOn : chipOff)} onClick={() => setPicked(null)}>
            {letter ? `Zecca ${letter}` : "Moneta"}
          </button>
          {variants.map((item) => (
            <button
              key={item.key}
              type="button"
              aria-pressed={variant?.key === item.key}
              className={"min-h-10 max-w-full truncate rounded-full px-3 text-[13.5px] " + (variant?.key === item.key ? chipOn : chipOff)}
              onClick={() => setPicked({ id: coin.id, key: item.key })}
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
      <PriceChart key={variant?.key ?? "base"} points={points} />
    </div>
  );
}

function approx(value: number): string {
  const digits = value >= 100 ? 0 : 1;
  return `circa ${value.toLocaleString("it-IT", { maximumFractionDigits: digits })} €`;
}

function axisLabel(value: number): string {
  return value.toLocaleString("it-IT", { maximumFractionDigits: 1 });
}

export function PriceChart({ points }: { points: SeriesPoint[] }) {
  const move = historyMove(points);
  const [active, setActive] = useState<number | null>(null);
  const [showForecast, setShowForecast] = useState(true);
  const [horizon, setHorizon] = useState<(typeof HORIZONS)[number]>(5);
  if (points.length < 2 || !move) {
    return (
      <div className="mt-3">
        <h3 className="text-[11px] tracking-[0.16em] text-gold uppercase">Storico</h3>
        <p className="mt-1 text-sm text-muted">
          {points.length === 1
            ? `Primo prezzo salvato: ${formatEUR(points[0].price)}, ${formatIssued(points[0].date)}. Il grafico parte dal secondo: cerca di nuovo tra qualche settimana.`
            : "Non c'è ancora uno storico."}
        </p>
      </div>
    );
  }
  const result = forecastOf(points);
  const forecast = result.ok ? result.forecast : null;
  const drawn = forecast && showForecast ? forecast : null;

  const width = 320;
  const height = 176;
  const left = 36;
  const right = 10;
  const top = 12;
  const bottom = 22;
  const firstDate = points[0].date;
  const lastDate = points[points.length - 1].date;
  const endDate = drawn ? addYears(drawn.to.date, horizon) : lastDate;
  const t0 = dateMs(firstDate);
  const span = Math.max(dateMs(endDate > lastDate ? endDate : lastDate) - t0, 24 * 60 * 60 * 1000);
  const peak = Math.max(...points.map((point) => point.price), drawn ? drawn.at(horizon).high : 0);
  const yMax = niceCeil(peak * 1.05);
  const xOf = (iso: string) => left + 7 + ((dateMs(iso) - t0) / span) * (width - left - right - 7);
  const yOf = (price: number) => height - bottom - (Math.min(price, yMax) / yMax) * (height - top - bottom);
  const at = (iso: string, price: number) => `${xOf(iso).toFixed(1)} ${yOf(price).toFixed(1)}`;

  const segments: { dashed: boolean; d: string }[] = [];
  for (let index = 1; index < points.length; index += 1) {
    const a = points[index - 1];
    const b = points[index];
    if (!gapIsLong(a.date, b.date)) {
      segments.push({ dashed: false, d: `M${at(a.date, a.price)} L${at(b.date, b.price)}` });
      continue;
    }
    const years = yearsBetween(a.date, b.date);
    const steps = 16;
    let d = "";
    for (let step = 0; step <= steps; step += 1) {
      const iso = step === steps ? b.date : addYears(a.date, (years * step) / steps);
      d += `${step === 0 ? "M" : " L"}${at(iso, estimateBetween(a, b, iso))}`;
    }
    segments.push({ dashed: true, d });
  }
  const estimated = segments.some((segment) => segment.dashed);

  let forecastPath = "";
  let band = "";
  if (drawn) {
    const upper: string[] = [];
    const lower: string[] = [];
    const steps = 12;
    for (let step = 0; step <= steps; step += 1) {
      const years = (horizon * step) / steps;
      const iso = addYears(drawn.to.date, years);
      const value = drawn.at(years);
      forecastPath += `${step === 0 ? "M" : " L"}${at(iso, value.mid)}`;
      upper.push(at(iso, value.high).replace(" ", ","));
      lower.unshift(at(iso, value.low).replace(" ", ","));
    }
    band = [...upper, ...lower].join(" ");
  }

  const shown = active != null ? points[active] : points[points.length - 1];
  const fromYear = firstDate.slice(0, 4);
  const verb = move.up ? "salita" : "discesa";
  const tone = move.up ? "text-[#3d9b74]" : "text-[#d15c56]";
  const pct = Math.abs(move.pct).toLocaleString("it-IT", { maximumFractionDigits: 0 });
  const ticksY = [0, yMax / 2, yMax];
  const ticksX = yearTicks(firstDate, endDate > lastDate ? endDate : lastDate);
  const target = forecast ? forecast.at(horizon) : null;
  const yearly = forecast ? (Math.exp(forecast.rate) - 1) * 100 : 0;
  const yearlyText = `${yearly >= 0 ? "+" : "−"}${Math.abs(yearly).toLocaleString("it-IT", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
  const rising = forecast ? forecast.rate >= 0 : true;

  return (
    <div className="mt-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[11px] tracking-[0.16em] text-gold uppercase">Storico</h3>
        {forecast ? (
          <button type="button" aria-pressed={showForecast} className={"min-h-10 rounded-full px-3 text-[13px] " + (showForecast ? "bg-[#16264f] font-medium text-[#8fb8ff] ring-1 ring-[#8fb8ff]/50" : chipOff)} onClick={() => setShowForecast(!showForecast)}>
            {showForecast ? "Previsione attiva" : "Mostra previsione"}
          </button>
        ) : null}
      </div>
      <p className={"mt-1 text-sm " + tone}>
        Dal {fromYear} a oggi: da {formatEUR(move.from)} a {formatEUR(move.to)}, {verb} del {pct}%
      </p>
      <svg viewBox={`0 0 ${width} ${height}`} className="mt-2 w-full" role="img" aria-label="Storico dei prezzi: punti veri, stime tratteggiate e previsione">
        {ticksY.map((value) => (
          <g key={value}>
            <line x1={left} x2={width - right} y1={yOf(value)} y2={yOf(value)} stroke="rgba(227,184,74,0.16)" strokeWidth="1" />
            <text x={left - 5} y={yOf(value) + 3.5} textAnchor="end" fontSize="10" fill={ESTIMATE}>
              {axisLabel(value)}
            </text>
          </g>
        ))}
        {ticksX.map((year) => (
          <text key={year} x={xOf(`${year}-01-01`)} y={height - 6} textAnchor="middle" fontSize="10" fill={ESTIMATE}>
            {year}
          </text>
        ))}
        {drawn ? (
          <>
            <polygon points={band} fill={FORECAST} fillOpacity="0.18" />
            <line x1={xOf(drawn.to.date)} x2={xOf(drawn.to.date)} y1={top} y2={height - bottom} stroke={ESTIMATE} strokeWidth="1" strokeDasharray="2 3" />
            <path d={forecastPath} fill="none" stroke={FORECAST} strokeWidth="2.5" strokeDasharray="1 5" strokeLinecap="round" />
          </>
        ) : null}
        {segments.map((segment, index) => (
          <path key={index} d={segment.d} fill="none" stroke={segment.dashed ? ESTIMATE : GOLD} strokeWidth="2" strokeDasharray={segment.dashed ? "5 4" : undefined} />
        ))}
        {points.map((point, index) => (
          <circle
            key={`${point.date}-${point.source}-${index}`}
            cx={xOf(point.date)}
            cy={yOf(point.price)}
            r={active === index ? 6 : 4}
            fill={active === index ? "#060d20" : GOLD}
            stroke={GOLD}
            strokeWidth="2"
            onPointerDown={() => setActive(index)}
          />
        ))}
      </svg>
      <p className="text-xs text-cream">
        {formatIssued(shown.date)} · {formatEUR(shown.price)} · {shown.source}
        {shown.note ? ` · ${shown.note}` : ""}
      </p>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <li className="flex items-center gap-1.5">
          <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12">
            <circle cx="6" cy="6" r="4" fill={GOLD} />
          </svg>
          Prezzo vero
        </li>
        {estimated ? (
          <li className="flex items-center gap-1.5">
            <svg aria-hidden="true" width="20" height="12" viewBox="0 0 20 12">
              <line x1="1" x2="19" y1="6" y2="6" stroke={ESTIMATE} strokeWidth="2" strokeDasharray="5 4" />
            </svg>
            Stima tra due prezzi veri
          </li>
        ) : null}
        {drawn ? (
          <li className="flex items-center gap-1.5">
            <svg aria-hidden="true" width="20" height="12" viewBox="0 0 20 12">
              <rect x="0" y="1" width="20" height="10" fill={FORECAST} fillOpacity="0.2" />
              <line x1="1" x2="19" y1="6" y2="6" stroke={FORECAST} strokeWidth="2.5" strokeDasharray="1 5" strokeLinecap="round" />
            </svg>
            Previsione
          </li>
        ) : null}
      </ul>
      {!result.ok && result.reason === "recente" ? <p className="mt-2 text-xs text-muted">Per una previsione servono almeno tre anni di prezzi veri.</p> : null}
      {drawn && target ? (
        <div className="mt-3 rounded-2xl bg-raised p-3 ring-1 ring-line">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-medium text-cream">Previsione</h4>
            <div className="flex gap-1.5" role="group" aria-label="Fra quanti anni">
              {HORIZONS.map((years) => (
                <button key={years} type="button" aria-pressed={horizon === years} className={"min-h-10 rounded-full px-3 text-[13px] tabular-nums " + (horizon === years ? chipOn : chipOff)} onClick={() => setHorizon(years)}>
                  {years} anni
                </button>
              ))}
            </div>
          </div>
          <ul className="mt-2">
            {(
              [
                ["Ottimista", rising ? "Cresce al doppio del ritmo" : "Risale allo stesso ritmo", target.high],
                ["Centrale", "Continua il ritmo degli ultimi anni", target.mid],
                ["Prudente", rising ? "Scende allo stesso ritmo" : "Scende al doppio del ritmo", target.low],
              ] as const
            ).map(([name, note, value]) => (
              <li key={name} className="flex items-center justify-between gap-3 border-t border-line/60 py-2">
                <span className="min-w-0">
                  <span className={"block text-sm " + (name === "Centrale" ? "font-semibold text-[#8fb8ff]" : "text-cream")}>{name}</span>
                  <span className="block text-xs text-muted">{note}</span>
                </span>
                <span className={"shrink-0 text-[15px] tabular-nums " + (name === "Centrale" ? "font-semibold text-[#8fb8ff]" : "text-cream")}>{approx(value)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-1 text-xs leading-snug text-muted">
            Valori attesi nel {addYears(drawn.to.date, horizon).slice(0, 4)}. La previsione prolunga il ritmo dal {drawn.from.date.slice(0, 4)} al {drawn.to.date.slice(0, 4)} ({yearlyText} l'anno). È una proiezione, non una promessa: il mercato può anche scendere.
            {drawn.weak ? " Qui i prezzi veri sono solo due, quindi è poco affidabile." : ""}
            {drawn.capped ? ` Il ritmo vero è più forte: la previsione si ferma al ${Math.round((Math.exp(TREND_MAX_RATE) - 1) * 100)}% l'anno.` : ""}
          </p>
        </div>
      ) : null}
    </div>
  );
}
