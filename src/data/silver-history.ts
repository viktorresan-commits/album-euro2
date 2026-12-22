/**
 * Prezzo medio dell'argento fino, anno per anno, in euro al grammo. Calcolato il 22 dicembre 2026 da due fonti libere:
 * il prezzo mensile in dollari all'oncia (raccolta «silver-prices» di datahub.io) e il cambio medio mensile
 * euro/dollaro della Banca centrale europea (via frankfurter.dev). Parte dal 1999: prima l'euro non esisteva.
 */
export const SILVER_EUR_GRAM: Record<number, number> = {
  1999: 0.158,
  2000: 0.173,
  2001: 0.158,
  2002: 0.157,
  2003: 0.139,
  2004: 0.172,
  2005: 0.189,
  2006: 0.295,
  2007: 0.314,
  2008: 0.325,
  2009: 0.337,
  2010: 0.489,
  2011: 0.812,
  2012: 0.778,
  2013: 0.578,
  2014: 0.461,
  2015: 0.455,
  2016: 0.498,
  2017: 0.487,
  2018: 0.427,
  2019: 0.466,
  2020: 0.575,
  2021: 0.683,
  2022: 0.663,
  2023: 0.696,
  2024: 0.841,
  2025: 1.128,
  2026: 1.936,
};
