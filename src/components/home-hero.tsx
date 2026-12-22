import { UPCOMING_YEAR } from "@/data/values";
import { useMemo } from "react";
import { ChevronRight, Compass, Map as MapIcon, TrendingUp } from "lucide-react";
import { Flag } from "@/components/flags";
import type { Entry } from "@/data/entries";
import { formatEUR } from "@/data/values";
import { holdingOf, type Holding } from "@/lib/collection";
import { nearestGoal } from "@/lib/home-goal";

type Goal = { kind: "anno" | "paese"; label: string; code?: string; owned: number; all: number; value: string };

/**
 * La teca di vetro in prospettiva: parete di fondo, spigoli, pavimento, lampada in alto,
 * fascio di luce che si allarga fino agli anelli del piedistallo. La moneta sta sopra, al centro.
 */
function CaseArt() {
  return (
    <svg className="case-art" viewBox="0 0 142 112" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="case-beam" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff3c0" stopOpacity="0.85" />
          <stop offset="0.55" stopColor="#ffe08a" stopOpacity="0.32" />
          <stop offset="1" stopColor="#ffe08a" stopOpacity="0.1" />
        </linearGradient>
        <linearGradient id="case-wall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3f78bf" stopOpacity="0.42" />
          <stop offset="1" stopColor="#1d4682" stopOpacity="0.4" />
        </linearGradient>
        <radialGradient id="case-floor" cx="0.5" cy="0.4" r="0.7">
          <stop offset="0" stopColor="#ffe9a6" stopOpacity="0.4" />
          <stop offset="1" stopColor="#5d9fe0" stopOpacity="0.16" />
        </radialGradient>
        <filter id="case-soft" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="2.2" />
        </filter>
        <filter id="case-glow" x="-40%" y="-200%" width="180%" height="500%">
          <feGaussianBlur stdDeviation="1.8" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      {/* parete di fondo e pavimento */}
      <rect x="20" y="13" width="102" height="71" fill="url(#case-wall)" stroke="#a6d8fb" strokeOpacity="0.55" strokeWidth="0.8" />
      <polygon points="20,84 122,84 142,108 0,108" fill="url(#case-floor)" stroke="#c3e6ff" strokeOpacity="0.7" strokeWidth="0.8" />
      {/* spigoli della scatola */}
      <g stroke="#a6d8fb" strokeOpacity="0.6" strokeWidth="0.8">
        <line x1="0" y1="0" x2="20" y2="13" />
        <line x1="142" y1="0" x2="122" y2="13" />
      </g>
      <line x1="0" y1="108" x2="142" y2="108" stroke="#d6efff" strokeOpacity="0.9" strokeWidth="1" />
      {/* fascio di luce */}
      <polygon points="58,6 84,6 116,98 26,98" fill="url(#case-beam)" filter="url(#case-soft)" />
      {/* anelli del piedistallo sul pavimento */}
      <g filter="url(#case-glow)" fill="none">
        <ellipse cx="71" cy="96" rx="40" ry="7.5" stroke="#f6d675" strokeWidth="1.6" />
        <ellipse cx="71" cy="96" rx="27" ry="5" stroke="#ffe9a6" strokeWidth="1.2" />
        <ellipse cx="71" cy="96" rx="13" ry="2.4" fill="#fff6d6" fillOpacity="0.85" stroke="none" />
      </g>
      {/* lampada */}
      <g filter="url(#case-glow)">
        <ellipse cx="71" cy="5.5" rx="21" ry="4.2" fill="#fff8dc" fillOpacity="0.95" stroke="#f6d675" strokeWidth="1.2" />
      </g>
    </svg>
  );
}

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
      <div className="home-card relative overflow-hidden rounded-[18px] p-4">
        <div className="flex items-center gap-3.5">
          <div className="holo-gauge relative size-[124px] shrink-0">
            <svg viewBox="0 0 136 136" className="size-full" aria-hidden="true">
              <defs>
                <linearGradient id="home-ring" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0" stopColor="#fff0b8" />
                  <stop offset="0.5" stopColor="#f5d076" />
                  <stop offset="1" stopColor="#e3b84a" />
                </linearGradient>
                <radialGradient id="home-halo">
                  <stop offset="0.55" stopColor="rgba(12,30,60,0.75)" />
                  <stop offset="1" stopColor="rgba(20,48,92,0.55)" />
                </radialGradient>
              </defs>
              {/* Come nel render: anello esterno sottile, arco giallo del completamento, due tratti gialli a sinistra, disco interno */}
              <circle cx="68" cy="68" r="64" fill="none" stroke="rgba(130,196,245,0.4)" strokeWidth="1" />
              <circle cx="68" cy="68" r="58" fill="none" stroke="rgba(120,180,235,0.22)" strokeWidth="5" />
              <path d="M 17.8 97 A 58 58 0 0 1 10.9 58" fill="none" stroke="#f5d076" strokeOpacity="0.9" strokeWidth="5" strokeLinecap="round" />
              <path d="M 13.5 48 A 58 58 0 0 1 22 32.5" fill="none" stroke="#f5d076" strokeOpacity="0.9" strokeWidth="5" strokeLinecap="round" />
              {share > 0 ? (
                <g transform="rotate(-90 68 68)">
                  <circle className="home-ring-glow" cx="68" cy="68" r="58" fill="none" stroke="rgba(245,208,118,0.6)" strokeWidth="8" strokeLinecap="round" strokeDasharray={2 * Math.PI * 58} strokeDashoffset={2 * Math.PI * 58 * (1 - share)} />
                  <circle cx="68" cy="68" r="58" fill="none" stroke="url(#home-ring)" strokeWidth="5" strokeLinecap="round" strokeDasharray={2 * Math.PI * 58} strokeDashoffset={2 * Math.PI * 58 * (1 - share)} />
                </g>
              ) : null}
              <circle cx="68" cy="68" r="49" fill="url(#home-halo)" stroke="rgba(150,205,245,0.7)" strokeWidth="1.5" />
              <circle cx="68" cy="68" r="44" fill="none" stroke="rgba(150,205,245,0.25)" strokeWidth="1" />
            </svg>
            <div className="absolute inset-0 grid place-items-center text-center">
              <div>
                <div className="holo-gauge-value text-[25px] leading-none font-bold tracking-[-0.5px] tabular-nums">{pct}%</div>
                <div className="mt-[4px] text-[9.5px] font-semibold tracking-[0.6px] text-white uppercase">completo</div>
              </div>
            </div>
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-[19px] leading-tight font-bold tracking-[-0.3px] whitespace-nowrap text-cream">La tua collezione</h2>
            <p className="mt-0.5 text-[12.5px] text-muted">
              <span className="tabular-nums text-cream">{data.owned}</span> di <span className="tabular-nums">{data.total}</span> commemorative
            </p>
            <button type="button" className="hud-tile mt-2.5 flex min-h-12 w-full items-center justify-between gap-2 rounded-xl px-3 py-1.5 text-left" onClick={onValue}>
              <span className="min-w-0">
                <span className="block text-[10px] font-semibold tracking-[0.08em] text-muted uppercase">Valore</span>
                <span className="block text-[15px] leading-snug font-bold text-cream tabular-nums">{worth}</span>
              </span>
              <TrendingUp className="size-5 shrink-0 text-cyan" aria-hidden="true" />
            </button>
          </div>
        </div>
        <dl className="mt-3 grid grid-cols-3 gap-2.5 text-center">
          {(
            [
              ["Paesi", `${data.touched}/${data.countries}`],
              ["Annate complete", String(data.doneYears)],
              ["Mancanti", String(data.total - data.owned)],
            ] as const
          ).map(([label, value]) => (
            <div key={label} className="hud-tile rounded-lg px-2 py-2">
              <dd className="text-[19px] leading-none font-bold text-[#4fd4ff] tabular-nums">{value}</dd>
              <dt className="mt-1 text-[11px] whitespace-nowrap text-muted">{label}</dt>
            </div>
          ))}
        </dl>
      </div>

      {data.owned === 0 ? (
        <p className="mt-3 rounded-2xl bg-surface px-4 py-3 text-sm text-cream ring-1 ring-line">Tocca il + su una moneta qui sotto per metterla in album. Parte da lì.</p>
      ) : null}

      {data.goals.length > 0 ? (
        <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-2">
          <h3 className="text-[11px] font-bold tracking-[0.05em] text-[#58b4f5] uppercase">Prossimi traguardi</h3>
          {data.goals.map((goal) => {
            const left = goal.all - goal.owned;
            return (
              <button key={goal.kind} type="button" className="hud-row flex min-h-[46px] w-full min-w-0 items-center gap-3 rounded-xl px-3 py-1.5 text-left" onClick={() => (goal.kind === "anno" ? onYear(goal.value) : onCountry(goal.value))}>
                {goal.code ? <Flag code={goal.code} className="h-5 w-7 shrink-0 rounded-[3px]" /> : <span className="w-7 shrink-0 text-center text-[17px] font-bold text-gold tabular-nums">{goal.label.slice(2)}</span>}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] text-cream">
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
          <h3 className="text-[11px] font-bold tracking-[0.05em] text-[#58b4f5] uppercase">Ultime aggiunte</h3>
          <ul className="home-strip -mx-4 mt-1 flex gap-1.5 overflow-x-auto px-4 pt-2.5 pb-2">
            {data.recent.map((coin) => (
              <li key={coin.id} className="w-[84px] shrink-0">
                <button type="button" className="holo-item block w-full text-center" onClick={() => onOpen(coin.id)} aria-label={`Apri ${coin.title}`}>
                  <span className="holo-coin mx-auto grid size-[70px] overflow-hidden rounded-full">
                    <img src={`/coins/sm/${coin.id}.webp`} alt="" width="256" height="256" loading="lazy" decoding="async" className="size-full object-cover" />
                  </span>
                  <span className="holo-base" aria-hidden="true"><i /></span>
                  <span className="holo-caption"><span className="line-clamp-2">{coin.title}</span></span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {boxes.length > 0 && onBoxes ? (
        <div className="mt-2">
          <button type="button" className="flex min-h-10 w-full items-center justify-between gap-3 text-left" onClick={onBoxes}>
            <h3 className="text-[18px] leading-tight font-bold tracking-[-0.3px] text-cream">Cofanetti e pezzi speciali</h3>
            <span className="gold-pill flex shrink-0 items-center gap-1 text-[14px] font-bold text-gold tabular-nums">
              {boxes.some((box) => box.value != null) ? formatEUR(boxes.reduce((sum, box) => sum + (box.value ?? 0), 0)) : `${boxes.length}`}
              <ChevronRight className="size-4" aria-hidden="true" />
            </span>
          </button>
          <ul className="home-strip -mx-4 mt-1 flex gap-2 overflow-x-auto px-4 pt-1 pb-2">
            {boxes.slice(0, 12).map((box) => (
              <li key={box.id} className="w-[142px] shrink-0">
                <button type="button" className="glass-case flex h-full w-full flex-col justify-start rounded-xl text-left" onClick={onBoxes} aria-label={`Apri i cofanetti: ${box.title}`}>
                  <span className="glass-case-stage">
                    <CaseArt />
                    {box.cover ? (
                      <img src={box.cover} alt="" loading="lazy" className="size-[72px] rounded-full bg-cream object-cover" />
                    ) : (
                      <span className="grid size-[72px] place-items-center rounded-full bg-ink/60 text-xl font-bold text-cyan ring-1 ring-line">{String(box.year).slice(-2)}</span>
                    )}
                  </span>
                  <span className="flex flex-1 flex-col px-2.5 pt-1.5 pb-2">
                    <span className="line-clamp-3 block min-h-[3.6em] text-[12px] leading-[1.2] font-medium text-white hyphens-auto [overflow-wrap:break-word]">{box.title}</span>
                    <span className="mt-auto flex min-h-6 flex-wrap items-center justify-between gap-1 pt-1 text-[11.5px] text-muted tabular-nums">
                      {box.year}
                      {box.value != null ? <span className="gold-pill !px-2 !py-0.5 text-[11.5px] font-bold text-gold">{formatEUR(box.value)}</span> : null}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="button" className="hud-row flex min-h-[38px] items-center justify-center gap-2 rounded-lg text-[14px] font-medium text-cream" onClick={onMap}>
          <MapIcon className="size-[18px] text-cyan" aria-hidden="true" /> Mappa
        </button>
        <button type="button" className="hud-row flex min-h-[38px] items-center justify-center gap-2 rounded-lg text-[14px] font-medium text-cream" onClick={onExplore}>
          <Compass className="size-[18px] text-cyan" aria-hidden="true" /> Esplora
        </button>
      </div>
    </section>
  );
}
