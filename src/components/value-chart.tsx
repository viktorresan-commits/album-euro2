import { useState, type PointerEvent } from "react";
import { formatEUR } from "@/data/values";
import { pointValue, type ValuePoint } from "@/lib/album-insights";

function axisEUR(value: number): string {
  return new Intl.NumberFormat("it-IT", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: value >= 100 ? 0 : 2,
    minimumFractionDigits: 0,
  }).format(value);
}

function shortDay(iso: string): string {
  const date = new Date(`${iso.slice(0, 10)}T12:00:00`);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "short" }).format(date);
}

export function Spark({ values, dates }: { values: number[]; dates?: string[] }) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const width = 280;
  const height = 64;
  const x = (index: number) => (index / (values.length - 1)) * (width - 8) + 4;
  const y = (value: number) => height - 10 - ((value - min) / span) * (height - 20);
  const line = values.map((value, index) => `${x(index).toFixed(1)},${y(value).toFixed(1)}`).join(" ");
  const area = `${line} ${x(values.length - 1).toFixed(1)},${height} ${x(0).toFixed(1)},${height}`;
  const first = dates?.[0];
  const last = dates?.[dates.length - 1];
  return (
    <div className="mt-2">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-16 w-full" role="img" aria-label={`Da ${formatEUR(values[0])} a ${formatEUR(values[values.length - 1])}`}>
        <polygon points={area} fill="rgba(243,208,122,0.16)" />
        <polyline fill="none" stroke="#f3d07a" strokeWidth="2" points={line} />
        {values.map((value, index) => (
          <circle key={index} cx={x(index)} cy={y(value)} r={index === 0 || index === values.length - 1 ? 3 : 1.6} fill="#f3d07a" />
        ))}
      </svg>
      <p className="mt-1 flex justify-between text-[11px] text-cream tabular-nums">
        <span>
          {formatEUR(values[0])}
          {first ? ` · ${first}` : ""}
        </span>
        <span>
          {formatEUR(values[values.length - 1])}
          {last ? ` · ${last}` : ""}
        </span>
      </p>
    </div>
  );
}

export function HistoryChart({ points, yearly = false, estimateLabel = "Stima, senza quotazione", nominalLabel = "Facciale" }: { points: ValuePoint[]; yearly?: boolean; estimateLabel?: string; nominalLabel?: string }) {
  const shortDate = yearly ? (iso: string) => iso.slice(0, 4) : shortDay;
  const [index, setIndex] = useState<number | null>(null);
  if (points.length < 1) return null;
  const valued = points.map(pointValue);
  const estimated = points.map((point) => point.estimated);
  const nominal = points.map((point) => point.nominal);
  const showEstimate = valued.some((value, i) => Math.abs(value - estimated[i]) > 0.009);
  const series = showEstimate ? [...valued, ...estimated, ...nominal] : [...valued, ...nominal];
  const min = Math.min(...series);
  const max = Math.max(...series);
  const span = max - min || 1;
  const width = 360;
  const height = 196;
  const left = 58;
  const right = 8;
  const top = 14;
  const bottom = 28;
  const single = points.length === 1;
  const x = (i: number) => (single ? (left + width - right) / 2 : left + (i / (points.length - 1)) * (width - left - right));
  const y = (value: number) => top + (1 - (value - min) / span) * (height - top - bottom);
  const line = (rows: number[]) => rows.map((value, i) => `${x(i).toFixed(1)},${y(value).toFixed(1)}`).join(" ");
  const area = single
    ? ""
    : `${line(valued)} ${x(points.length - 1).toFixed(1)},${y(min).toFixed(1)} ${x(0).toFixed(1)},${y(min).toFixed(1)}`;
  const ticks = [max, min + span / 2, min];
  const labelAt = single ? [0] : points.length <= 5 ? points.map((_, i) => i) : [0, Math.floor(points.length / 3), Math.floor((2 * points.length) / 3), points.length - 1];
  const active = index == null ? null : points[index];

  function pick(event: PointerEvent<SVGSVGElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const svgX = ((event.clientX - rect.left) / rect.width) * width;
    let best = 0;
    let bestDist = Number.POSITIVE_INFINITY;
    for (let i = 0; i < points.length; i += 1) {
      const dist = Math.abs(x(i) - svgX);
      if (dist < bestDist) {
        bestDist = dist;
        best = i;
      }
    }
    setIndex(best);
  }

  return (
    <figure className="mt-3">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-52 w-full touch-none"
        role="img"
        aria-label={
          single
            ? `Un solo punto, ${formatEUR(valued[0])} il ${shortDate(points[0].date)}. Il grafico parte dal secondo giorno.`
            : `Valore da ${formatEUR(valued[0])} a ${formatEUR(valued[valued.length - 1])}. ${nominalLabel} tratteggiato${showEstimate ? `. Linea punteggiata: ${estimateLabel.toLowerCase()}` : ""}`
        }
        onPointerDown={pick}
        onPointerMove={(event) => {
          if (event.buttons) pick(event);
        }}
      >
        {ticks.map((tick) => (
          <g key={tick}>
            <line x1={left} x2={width - right} y1={y(tick)} y2={y(tick)} stroke="rgba(143,160,196,0.28)" strokeWidth="1" />
            <text x={left - 6} y={y(tick) + 3} textAnchor="end" fill="#a9b8da" fontSize="11">
              {axisEUR(tick)}
            </text>
          </g>
        ))}
        {area ? <polygon points={area} fill="rgba(243,208,122,0.18)" /> : null}
        {showEstimate && !single ? <polyline points={line(estimated)} fill="none" stroke="#8fa0c4" strokeWidth="1.4" strokeDasharray="2 3" /> : null}
        {!single ? <polyline points={line(nominal)} fill="none" stroke="#7aa2e3" strokeWidth="1.6" strokeDasharray="5 4" /> : null}
        {!single ? <polyline points={line(valued)} fill="none" stroke="#f3d07a" strokeWidth="2.5" /> : null}
        {valued.map((value, i) =>
          yearly && points.length > 14 && i !== index && i !== points.length - 1 ? null : (
            <circle key={points[i].date + i} cx={x(i)} cy={y(value)} r={i === index ? 5 : 3} fill="#f3d07a" />
          ),
        )}
        {index != null ? <line x1={x(index)} x2={x(index)} y1={top} y2={height - bottom} stroke="#f3d07a" strokeWidth="1" /> : null}
        {labelAt.map((i) => (
          <text key={points[i].date + i} x={x(i)} y={height - 8} textAnchor={!single && i === points.length - 1 ? "end" : "middle"} fill="#F2EDE3" fontSize="10">
            {shortDate(points[i].date)}
          </text>
        ))}
      </svg>
      {single ? <p className="mt-2 text-sm text-cream">Il grafico parte dal secondo giorno</p> : null}
      {active ? (
        <p className="worth-slab mt-2 rounded-2xl px-3 py-2 text-sm tabular-nums text-cream">
          {shortDate(active.date)} · {formatEUR(pointValue(active))}
          {yearly && Math.abs(active.estimated - pointValue(active)) > 0.009 ? ` · fior di conio ${formatEUR(active.estimated)}` : ""}
          {yearly ? ` · ${active.pieces} pezzi` : ""}
        </p>
      ) : (
        <p className="mt-2 text-xs text-muted">Tocca il grafico: escono la data e la cifra.</p>
      )}
      <figcaption className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-cream">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-4 bg-gold" /> Valore
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-0 w-4 border-t border-dashed border-[#7aa2e3]" /> {nominalLabel}
        </span>
        {showEstimate ? (
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0 w-4 border-t border-dotted border-[#8fa0c4]" /> {estimateLabel}
          </span>
        ) : null}
      </figcaption>
    </figure>
  );
}

export function YearBars({
  rows,
  onYear,
}: {
  rows: { year: number; owned: number; all: number }[];
  onYear: (year: number) => void;
}) {
  const width = Math.max(rows.length * 16, 16);
  const height = 132;
  const label = rows.map((row) => `${row.year}: ${row.owned} su ${row.all}`).join(", ");
  return (
    <figure className="mt-6">
      <figcaption className="font-display text-xl">Completamento per anno</figcaption>
      <svg viewBox={`0 0 ${width} ${height}`} className="mt-2 h-36 w-full" role="img" aria-label={`Commemorative possedute per anno. ${label}`}>
        {rows.map((row, index) => {
          const h = row.all ? (row.owned / row.all) * 100 : 0;
          return (
            <g key={row.year} onClick={() => onYear(row.year)} className="cursor-pointer">
              <rect x={index * 16 + 2} y={8} width="12" height="100" rx="2" fill="#16244a" />
              <rect x={index * 16 + 2} y={108 - h} width="12" height={h} rx="2" fill="#f3d07a" />
            </g>
          );
        })}
      </svg>
      <div className="flex justify-between text-[11px] text-cream tabular-nums">
        <span>{rows[0]?.year}</span>
        <span>{rows[rows.length - 1]?.year}</span>
      </div>
    </figure>
  );
}

export function RarityBars({ rows }: { rows: { stars: number; owned: number; missing: number }[] }) {
  const max = Math.max(1, ...rows.map((row) => row.owned + row.missing));
  const label = rows.map((row) => `${row.stars} stelle, ${row.owned} possedute e ${row.missing} mancanti`).join(". ");
  return (
    <figure className="mt-6">
      <figcaption className="font-display text-xl">Rarità</figcaption>
      <div className="mt-3" role="img" aria-label={label}>
        {rows.map((row) => (
          <div key={row.stars} className="mt-2">
            <div className="flex justify-between text-xs text-cream">
              <span>{row.stars} stelle</span>
              <span className="tabular-nums">
                {row.owned} possedute · {row.missing} mancanti
              </span>
            </div>
            <div className="mt-1 flex h-3 overflow-hidden rounded-full bg-[#16244a]">
              <span className="h-full bg-gold" style={{ width: `${(row.owned / max) * 100}%` }} />
              <span className="h-full bg-[#31456f]" style={{ width: `${(row.missing / max) * 100}%` }} />
            </div>
          </div>
        ))}
      </div>
    </figure>
  );
}

export function CountryBars({
  rows,
  expanded,
  onToggle,
}: {
  rows: { country: string; value: number }[];
  expanded: boolean;
  onToggle: () => void;
}) {
  const shown = expanded ? rows : rows.slice(0, 10);
  const max = Math.max(1, ...shown.map((row) => row.value));
  const label = shown.map((row) => `${row.country} ${formatEUR(row.value)}`).join(", ");
  return (
    <figure className="mt-6">
      <figcaption className="font-display text-xl">Valore per paese</figcaption>
      <ul className="mt-3" role="img" aria-label={label || "Nessun valore per paese"}>
        {shown.length === 0 ? <li className="text-sm text-muted">Niente in album.</li> : null}
        {shown.map((row) => (
          <li key={row.country} className="mt-2 min-w-0">
            <div className="flex justify-between gap-2 text-xs text-cream">
              <span className="min-w-0 truncate">{row.country}</span>
              <span className="shrink-0 tabular-nums">{formatEUR(row.value)}</span>
            </div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-[#16244a]">
              <div className="h-full bg-gold" style={{ width: `${(row.value / max) * 100}%` }} />
            </div>
          </li>
        ))}
      </ul>
      {rows.length > 10 ? (
        <button type="button" className="mt-3 min-h-11 text-sm text-gold" onClick={onToggle}>
          {expanded ? "Mostra i primi dieci" : "Mostra tutti"}
        </button>
      ) : null}
    </figure>
  );
}

export function CompositionBar({ parts }: { parts: { label: string; value: number; color: string }[] }) {
  const total = parts.reduce((sum, part) => sum + Math.max(0, part.value), 0);
  const label = parts.map((part) => `${part.label} ${formatEUR(part.value)}`).join(", ");
  return (
    <figure className="mt-6">
      <figcaption className="font-display text-xl">Composizione</figcaption>
      <div
        className="mt-3 flex h-4 overflow-hidden rounded-full bg-[#16244a]"
        role="img"
        aria-label={total > 0 ? label : "Nessun valore da ripartire"}
      >
        {total > 0
          ? parts.map((part) => (
              <span key={part.label} style={{ width: `${(Math.max(0, part.value) / total) * 100}%`, background: part.color }} />
            ))
          : null}
      </div>
      <ul className="mt-2">
        {parts.map((part) => (
          <li key={part.label} className="flex justify-between gap-2 text-sm text-cream">
            <span className="min-w-0">{part.label}</span>
            <span className="shrink-0 tabular-nums">{formatEUR(part.value)}</span>
          </li>
        ))}
      </ul>
    </figure>
  );
}
