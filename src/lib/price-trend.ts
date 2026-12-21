/**
 * Conti sullo storico: quanto tempo passa tra due prezzi, la stima fra due prezzi veri e la previsione.
 * Niente di quello che esce da qui è un prezzo vero: la scheda lo disegna tratteggiato e lo dice.
 */
export type TrendPoint = { date: string; price: number; source: string };

const YEAR_MS = 365.25 * 24 * 60 * 60 * 1000;

export function dateMs(iso: string): number {
  return Date.parse(`${iso}T12:00:00Z`);
}

export function yearsBetween(a: string, b: string): number {
  return (dateMs(b) - dateMs(a)) / YEAR_MS;
}

export function addYears(iso: string, years: number): string {
  return new Date(dateMs(iso) + years * YEAR_MS).toISOString().slice(0, 10);
}

/**
 * Stima fra due prezzi veri: crescita costante anno su anno (la stessa percentuale ogni anno).
 * Se uno dei due prezzi è zero la percentuale non esiste: allora la stima va in linea retta.
 */
export function estimateBetween(a: TrendPoint, b: TrendPoint, date: string): number {
  const span = yearsBetween(a.date, b.date);
  if (!(span > 0)) return b.price;
  const part = Math.min(1, Math.max(0, yearsBetween(a.date, date) / span));
  if (a.price > 0 && b.price > 0) return a.price * Math.pow(b.price / a.price, part);
  return a.price + (b.price - a.price) * part;
}

/** Il ritmo si misura su almeno questi anni: due prezzi vicini direbbero una percentuale assurda. */
export const TREND_MIN_YEARS = 3;
/** Quanto indietro si guarda per il ritmo «degli ultimi anni». */
export const TREND_WINDOW_YEARS = 5;
/** Oltre il 15% l'anno la previsione non si spinge: nessuna moneta lo tiene a lungo. */
export const TREND_MAX_RATE = Math.log(1.15);

export type Forecast = {
  /** Ritmo annuo usato, già limitato. 0,024 = +2,4% l'anno. */
  rate: number;
  /** Vero se il ritmo misurato era più alto del limite ed è stato tagliato. */
  capped: boolean;
  /** Vero se di prezzi veri ce ne sono solo due: il ritmo è una linea fra emissione e oggi. */
  weak: boolean;
  from: TrendPoint;
  to: TrendPoint;
  /** Prezzo previsto dopo `years` anni dall'ultimo prezzo vero. */
  at: (years: number) => { low: number; mid: number; high: number };
};

export type ForecastResult = { ok: true; forecast: Forecast } | { ok: false; reason: "pochi" | "recente" };

/**
 * Previsione: prolunga il ritmo degli ultimi anni con prezzi veri.
 * Il ritmo va dall'ultimo prezzo vero al più recente che lo precede di almeno cinque anni
 * (se non c'è, al più vecchio). Il prezzo pagato da te non è una quotazione e non conta.
 * Ottimista: il doppio del ritmo. Prudente: lo stesso ritmo, ma al contrario.
 */
export function forecastOf(points: TrendPoint[]): ForecastResult {
  const real = points.filter((point) => point.source !== "pagato" && point.price > 0);
  if (real.length < 2) return { ok: false, reason: "pochi" };
  const to = real[real.length - 1];
  let from = real[0];
  for (const point of real) {
    if (yearsBetween(point.date, to.date) >= TREND_WINDOW_YEARS) from = point;
  }
  const span = yearsBetween(from.date, to.date);
  if (span < TREND_MIN_YEARS) return { ok: false, reason: "recente" };
  const measured = Math.log(to.price / from.price) / span;
  const rate = Math.max(-TREND_MAX_RATE, Math.min(TREND_MAX_RATE, measured));
  const dates = new Set(real.map((point) => point.date));
  const at = (years: number) => {
    const mid = to.price * Math.exp(rate * years);
    const double = to.price * Math.exp(rate * 2 * years);
    const reverse = to.price * Math.exp(-rate * years);
    return { low: Math.min(double, reverse), mid, high: Math.max(double, reverse) };
  };
  return { ok: true, forecast: { rate, capped: rate !== measured, weak: dates.size <= 2, from, to, at } };
}

/** Il primo numero «tondo» non sotto il valore: 1, 2, 2,5, 5 per una potenza di dieci. */
export function niceCeil(value: number): number {
  if (!(value > 0)) return 1;
  const pow = Math.pow(10, Math.floor(Math.log10(value)));
  for (const step of [1, 2, 2.5, 5, 10]) {
    if (value <= step * pow * (1 + 1e-9)) return step * pow;
  }
  return 10 * pow;
}

/** Anni da scrivere sotto il grafico: al massimo cinque etichette, a passo tondo. */
export function yearTicks(fromIso: string, toIso: string): number[] {
  const first = Number(fromIso.slice(0, 4)) + 1;
  const last = Number(toIso.slice(0, 4));
  const span = Math.max(1, last - first);
  const step = [1, 2, 5, 10, 20].find((size) => span / size <= 4) ?? 20;
  const out: number[] = [];
  for (let year = Math.ceil(first / step) * step; year <= last; year += step) out.push(year);
  return out;
}
