import { UPCOMING_YEAR } from "@/data/values";
import { useMemo } from "react";
import { ChevronRight, Compass, Map as MapIcon, TrendingUp } from "lucide-react";
import { Flag } from "@/components/flags";
import type { Entry } from "@/data/entries";
import { formatEUR } from "@/data/values";
import { holdingOf, type Holding } from "@/lib/collection";
import { nearestGoal } from "@/lib/home-goal";

type Goal = { kind: "anno" | "paese"; label: string; code?: string; owned: number; all: number; value: string };

export function HomeHero({
  entries,
  holdings,
  low,
  high,
  onOpen,
  onYear,
  onCountry,
  onMap,
  onExplore,
  onValue,
  boxes = [],
  onBoxes,
}: {
  entries: Entry[];
  holdings: Record<string, Holding>;
  low: number;
  high: number;
  onOpen: (id: string) => void;
  onYear: (year: string) => void;
  onCountry: (country: string) => void;
  onMap: () => void;
  onExplore: () => void;
  onValue: () => void;
  boxes?: { id: string; title: string; year: number; cover: string | null; value: number | null }[];
  onBoxes?: () => void;
}) {
  const data = useMemo(() => {
    const coins = entries.filter((coin) => !coin.ordinary && !coin.custom && !coin.medal);
    const years = new Map<string, { key: string; owned: number; all: number }>();
    const countries = new Map<string, { key: string; owned: number; all: number; code: string }>();
    const recent: { id: string; title: string; at: string }[] = [];
    let owned = 0;
    let counted = 0;
    for (const coin of coins) {
      const holding = holdingOf(holdings, coin.id);
      const has = holding.qty > 0;
      // Le annunciate e non ancora uscite non contano come mancanti.
      if (coin.year >= UPCOMING_YEAR && !has) continue;
      counted += 1;
      if (has) {
        owned += 1;
        if (holding.addedAt) recent.push({ id: coin.id, title: coin.title, at: holding.addedAt });
      }
      const y = years.get(String(coin.year)) ?? { key: String(coin.year), owned: 0, all: 0 };
      y.all += 1;
      if (has) y.owned += 1;
      years.set(y.key, y);
      const c = countries.get(coin.country) ?? { key: coin.country, owned: 0, all: 0, code: coin.code };
      c.all += 1;
      if (has) c.owned += 1;
      countries.set(c.key, c);
    }
    recent.sort((a, b) => b.at.localeCompare(a.at));
    const year = nearestGoal([...years.values()]);
    const country = nearestGoal([...countries.values()]);
    const goals: Goal[] = [];
    if (year) goals.push({ kind: "anno", label: year.key, owned: year.owned, all: year.all, value: year.key });
    if (country) goals.push({ kind: "paese", label: country.key, code: countries.get(country.key)?.code, owned: country.owned, all: country.all, value: country.key });
    return {
      total: counted,
      owned,
      touched: [...countries.values()].filter((row) => row.owned > 0).length,
      countries: countries.size,
      doneYears: [...years.values()].filter((row) => row.owned >= row.all).length,
      recent: recent.slice(0, 10),
      goals,
    };
  }, [entries, holdings]);

  const share = data.total > 0 ? data.owned / data.total : 0;
  const pct = share > 0 && share < 0.01 ? "<1" : String(Math.round(share * 100));
  const ring = 2 * Math.PI * 52;
  const worth = low === 0 && high === 0 ? "—" : Math.abs(low - high) < 0.005 ? formatEUR(high) : `${formatEUR(low)} – ${formatEUR(high)}`;

  return (
    <section className="home-hero mb-4" aria-label="La tua collezione">
      <div className="home-card relative overflow-hidden rounded-3xl p-4 ring-1 ring-line">
        <div className="flex items-center gap-4">
          <div className="holo-gauge relative size-[136px] shrink-0">
            <svg viewBox="0 0 136 136" className="size-full" aria-hidden="true">
              <defs>
                <linearGradient id="home-ring" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0" stopColor="#2979ff" />
                  <stop offset="0.5" stopColor="#00b0ff" />
                  <stop offset="1" stopColor="#00e5ff" />
                </linearGradient>
                <radialGradient id="home-halo">
                  <stop offset="0" stopColor="rgba(0,229,255,0.17)" />
                  <stop offset="1" stopColor="rgba(0,229,255,0)" />
                </radialGradient>
              </defs>
              <circle cx="68" cy="68" r="58" fill="url(#home-halo)" />
              {/* Anello esterno tratteggiato e tacche da cronometro */}
              <circle cx="68" cy="68" r="61" fill="none" stroke="rgba(0,229,255,0.2)" strokeWidth="1" strokeDasharray="4.8 5.85" />
              {Array.from({ length: 36 }, (_, i) => {
                const angle = (i * 10 * Math.PI) / 180;
                const major = i % 3 === 0;
                // Le due tacche orizzontali finirebbero sotto la scritta «completo».
                if (i === 0 || i === 18) return null;
                const from = 43;
                const to = 52 - (major ? 14.5 : 12);
                return <line key={i} x1={68 + from * Math.cos(angle)} y1={68 + from * Math.sin(angle)} x2={68 + to * Math.cos(angle)} y2={68 + to * Math.sin(angle)} stroke={major ? "rgba(0,229,255,0.45)" : "rgba(142,164,200,0.22)"} strokeWidth={major ? 1.5 : 1} strokeLinecap="round" />;
              })}
              <circle cx="68" cy="68" r="52" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="10" />
              {share > 0 ? (
                <g transform="rotate(-90 68 68)">
                  <circle className="home-ring-glow" cx="68" cy="68" r="52" fill="none" stroke="rgba(0,229,255,0.53)" strokeWidth="13" strokeLinecap="round" strokeDasharray={ring} strokeDashoffset={ring * (1 - share)} style={{ ["--ring" as string]: String(ring) }} />
                  <circle className="home-ring" cx="68" cy="68" r="52" fill="none" stroke="url(#home-ring)" strokeWidth="10" strokeLinecap="round" strokeDasharray={ring} strokeDashoffset={ring * (1 - share)} style={{ ["--ring" as string]: String(ring) }} />
                  <circle className="home-ring-tip" cx={68 + 52 * Math.cos(2 * Math.PI * share)} cy={68 + 52 * Math.sin(2 * Math.PI * share)} r="3.8" fill="#f4f8ff" />
                </g>
              ) : null}
            </svg>
            <div className="absolute inset-0 grid place-items-center text-center">
              <div>
                <div className="holo-gauge-value text-[26px] leading-none font-bold tracking-[-0.5px] text-cream tabular-nums">{pct}%</div>
                <div className="mt-[5px] text-[9px] font-bold tracking-[1.3px] text-cyan uppercase">completo</div>
              </div>
            </div>
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-[22px] leading-tight text-cream">La tua collezione</h2>
            <p className="mt-1 text-sm text-muted">
              <span className="tabular-nums text-cream">{data.owned}</span> di <span className="tabular-nums">{data.total}</span> commemorative
            </p>
            <button type="button" className="mt-2 flex min-h-11 w-full items-center justify-between gap-2 rounded-2xl bg-ink/50 px-3 py-1.5 text-left ring-1 ring-line" onClick={onValue}>
              <span className="min-w-0">
                <span className="block text-[11px] tracking-[0.14em] text-muted uppercase">Valore</span>
                <span className="block text-[14px] leading-snug font-medium text-gold tabular-nums">{worth}</span>
              </span>
              <TrendingUp className="size-4 shrink-0 text-gold" aria-hidden="true" />
            </button>
          </div>
        </div>
        <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
          {(
            [
              ["Paesi", `${data.touched}/${data.countries}`],
              ["Annate complete", String(data.doneYears)],
              ["Mancanti", String(data.total - data.owned)],
            ] as const
          ).map(([label, value]) => (
            <div key={label} className="rounded-2xl bg-ink/40 px-2 py-2.5 ring-1 ring-line/70">
              <dd className="font-display text-xl leading-none text-cream tabular-nums">{value}</dd>
              <dt className="mt-1 text-[11px] text-muted">{label}</dt>
            </div>
          ))}
        </dl>
      </div>

      {data.owned === 0 ? (
        <p className="mt-3 rounded-2xl bg-surface px-4 py-3 text-sm text-cream ring-1 ring-line">Tocca il + su una moneta qui sotto per metterla in album. Parte da lì.</p>
      ) : null}

      {data.goals.length > 0 ? (
        <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-2">
          <h3 className="text-[11px] tracking-[0.16em] text-cyan uppercase">Prossimi traguardi</h3>
          {data.goals.map((goal) => {
            const left = goal.all - goal.owned;
            return (
              <button key={goal.kind} type="button" className="flex min-h-14 w-full min-w-0 items-center gap-3 rounded-2xl bg-raised px-3 py-2 text-left ring-1 ring-line" onClick={() => (goal.kind === "anno" ? onYear(goal.value) : onCountry(goal.value))}>
                {goal.code ? <Flag code={goal.code} className="h-5 w-7 shrink-0 rounded-[3px]" /> : <span className="font-display w-7 shrink-0 text-center text-sm text-gold tabular-nums">{goal.label.slice(2)}</span>}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] text-cream">
                    {goal.kind === "anno" ? `Annata ${goal.label}` : goal.label}: {left === 1 ? "te ne manca 1" : `te ne mancano ${left}`}
                  </span>
                  <span className="group-bar mt-1.5" aria-hidden="true">
                    <span style={{ width: `${Math.round((goal.owned / goal.all) * 100)}%` }} />
                  </span>
                </span>
                <span className="shrink-0 text-xs text-muted tabular-nums">
                  {goal.owned}/{goal.all}
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden="true" />
              </button>
            );
          })}
        </div>
      ) : null}

      {data.recent.length > 0 ? (
        <div className="mt-3">
          <h3 className="text-[11px] tracking-[0.16em] text-cyan uppercase">Ultime aggiunte</h3>
          <ul className="home-strip -mx-4 mt-1 flex gap-3 overflow-x-auto px-4 pt-2.5 pb-2">
            {data.recent.map((coin) => (
              <li key={coin.id} className="w-[72px] shrink-0">
                <button type="button" className="block w-full text-center" onClick={() => onOpen(coin.id)} aria-label={`Apri ${coin.title}`}>
                  <span className="coin-well mx-auto grid size-[64px] overflow-hidden rounded-full">
                    <img src={`/coins/sm/${coin.id}.webp`} alt="" width="256" height="256" loading="lazy" decoding="async" className="size-full object-cover" />
                  </span>
                  <span className="mt-1 line-clamp-2 text-[11px] leading-tight text-muted">{coin.title}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {boxes.length > 0 && onBoxes ? (
        <div className="mt-4">
          <button type="button" className="flex min-h-11 w-full items-center justify-between gap-3 text-left" onClick={onBoxes}>
            <h3 className="font-display text-[20px] leading-tight text-cream">Cofanetti e pezzi speciali</h3>
            <span className="flex shrink-0 items-center gap-1 text-sm text-gold tabular-nums">
              {boxes.some((box) => box.value != null) ? formatEUR(boxes.reduce((sum, box) => sum + (box.value ?? 0), 0)) : `${boxes.length}`}
              <ChevronRight className="size-4" aria-hidden="true" />
            </span>
          </button>
          <ul className="home-strip -mx-4 mt-1 flex gap-2.5 overflow-x-auto px-4 pt-1 pb-2">
            {boxes.slice(0, 12).map((box) => (
              <li key={box.id} className="w-[132px] shrink-0">
                <button type="button" className="set-card block w-full rounded-2xl p-3 text-left" onClick={onBoxes} aria-label={`Apri i cofanetti: ${box.title}`}>
                  {box.cover ? (
                    <img src={box.cover} alt="" loading="lazy" className="set-coin size-14 rounded-full bg-cream object-cover" />
                  ) : (
                    <span className="grid size-14 place-items-center rounded-full bg-ink/60 font-display text-lg text-gold ring-1 ring-line">{String(box.year).slice(-2)}</span>
                  )}
                  <span className="mt-2 line-clamp-2 block min-h-[2.4em] text-[13px] leading-tight text-cream">{box.title}</span>
                  <span className="mt-1 flex items-baseline justify-between gap-1 text-xs text-muted tabular-nums">
                    {box.year}
                    <span className="text-[13px] font-medium text-gold">{box.value != null ? formatEUR(box.value) : "—"}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="button" className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-raised text-sm text-cream ring-1 ring-line" onClick={onMap}>
          <MapIcon className="size-4 text-gold" aria-hidden="true" /> Mappa
        </button>
        <button type="button" className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-raised text-sm text-cream ring-1 ring-line" onClick={onExplore}>
          <Compass className="size-4 text-gold" aria-hidden="true" /> Esplora
        </button>
      </div>
    </section>
  );
}
