/** Media di prezzi richiesti, non un aggiudicato d'asta. Fonte controllata a mano, non un listino completo. */
export type MarketQuote = {
  price: number;
  asOf: string;
  /** Qualità a cui si riferisce la media. */
  quality: string;
  source: string;
  note: string;
};

export const MARKET: Record<string, MarketQuote> = {
  "mc-2007-1": {
    price: 3217.45,
    asOf: "2026-12-19",
    quality: "stempelglanz in astuccio",
    source: "euro-muenzen.tv",
    note: "Media dei prezzi richiesti nei negozi e nelle aste online per Grace Kelly, 20.001 pezzi. In vetrina lo stesso giorno si vedevano anche 2.849 € e 3.779 €. Non è un prezzo a cui sia stata venduta la tua.",
  },
  "mc-2012-1": {
    price: 65.51,
    asOf: "2026-12-02",
    quality: "da collezione, tiratura 100.000",
    source: "euro-muenzen.tv",
    note: "Media di catalogo del 2 dicembre 2026. La pagina non separa fior di conio e fondo specchio.",
  },
  "mc-2026-1": {
    price: 262.62,
    asOf: "2026-12-18",
    quality: "fondo specchio in astuccio, 15.000 pezzi",
    source: "euro-muenzen.tv",
    note: "Vale la polierte Platte, non un esemplare tirato fuori dal rotolo. Lo stesso giorno in vendita c'erano pezzi a 250 € e a 342 €.",
  },
};
