/**
 * Prezzo medio dell'oro fino, anno per anno, in euro al grammo. Calcolato il 22 dicembre 2026 da due fonti libere:
 * il prezzo mensile in dollari all'oncia (raccolta «gold-prices» di datahub.io, dominio pubblico) e il cambio
 * medio mensile euro/dollaro della Banca centrale europea (via frankfurter.dev). Parte dal 1999: prima l'euro non esisteva.
 */
export const GOLD_EUR_GRAM: Record<number, number> = {
  1999: 8.41,
  2000: 9.72,
  2001: 9.73,
  2002: 10.56,
  2003: 10.34,
  2004: 10.58,
  2005: 11.53,
  2006: 15.47,
  2007: 16.32,
  2008: 19.08,
  2009: 22.44,
  2010: 29.75,
  2011: 36.29,
  2012: 41.76,
  2013: 34.21,
  2014: 30.63,
  2015: 33.63,
  2016: 36.28,
  2017: 35.85,
  2018: 34.54,
  2019: 40.02,
  2020: 49.82,
  2021: 48.91,
  2022: 54.96,
  2023: 57.75,
  2024: 70.98,
  2025: 97.69,
  2026: 123.85,
};

export const GOLD_FIRST_YEAR = 1999;

/**
 * Il valore del solo oro di un pezzo, un punto per anno dal primo anno utile a oggi.
 * `grams` sono i grammi di oro fino; `today` è il prezzo di oggi, che chiude la serie.
 */
export function goldSeries(grams: number, fromYear: number, today: { price: number; date: string } | null): { date: string; price: number; source: string; kind: "stima" | "mercato" }[] {
  if (!(grams > 0)) return [];
  const nowYear = today ? Number(today.date.slice(0, 4)) : 9999;
  const out: { date: string; price: number; source: string; kind: "stima" | "mercato" }[] = [];
  for (const [yearText, price] of Object.entries(GOLD_EUR_GRAM)) {
    const year = Number(yearText);
    if (year < Math.max(GOLD_FIRST_YEAR, fromYear) || year >= nowYear) continue;
    out.push({ date: `${year}-07-01`, price: Math.round(grams * price * 100) / 100, source: "media annua dell'oro", kind: "mercato" });
  }
  if (today) out.push({ date: today.date, price: Math.round(grams * today.price * 100) / 100, source: "oro di oggi", kind: "mercato" });
  return out;
}
