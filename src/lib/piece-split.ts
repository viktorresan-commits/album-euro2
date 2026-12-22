export type PieceSplit = {
  fdc: number;
  errori: number;
  /** Valore di ciascun pezzo con errore, se lo conosci. Senza, conta come una circolata. */
  erroriValue: number | null;
  /** Che errore è, con parole tue. */
  erroriNote: string;
};

/** Divisione pulita e mai oltre la quantità; null se non c'è niente da dividere. */
export function cleanSplit(split: PieceSplit | undefined | null, qty: number): PieceSplit | null {
  if (!split || qty < 1) return null;
  const errori = Math.max(0, Math.min(qty, Math.round(Number(split.errori) || 0)));
  const fdc = Math.max(0, Math.min(qty - errori, Math.round(Number(split.fdc) || 0)));
  if (fdc === 0 && errori === 0) return null;
  const value = split.erroriValue;
  return { fdc, errori, erroriValue: value != null && Number.isFinite(value) && value >= 0 ? Math.round(value * 100) / 100 : null, erroriNote: String(split.erroriNote ?? "").slice(0, 120) };
}

