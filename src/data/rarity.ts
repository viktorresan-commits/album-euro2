/** 1 comune, 5 rara. Le soglie sono sulla tiratura totale, non sul prezzo. */
export type Stars = 1 | 2 | 3 | 4 | 5;

export function rarityOf(mintage: number | null): Stars | null {
  if (mintage == null || mintage <= 0) return null;
  if (mintage < 50_000) return 5;
  if (mintage < 150_000) return 4;
  if (mintage < 1_000_000) return 3;
  if (mintage < 5_000_000) return 2;
  return 1;
}

export const RARITY_NAME: Record<Stars, string> = {
  1: "Comune",
  2: "Diffusa",
  3: "Poco comune",
  4: "Scarsa",
  5: "Rara",
};

export function rarityDetail(stars: Stars): string {
  if (stars === 5) return "meno di 50.000 pezzi";
  if (stars === 4) return "da 50.000 a 150.000";
  if (stars === 3) return "da 150.000 a 1 milione";
  if (stars === 2) return "da 1 a 5 milioni";
  return "oltre 5 milioni";
}

export function formatMintage(n: number): string {
  return new Intl.NumberFormat("it-IT").format(n);
}
