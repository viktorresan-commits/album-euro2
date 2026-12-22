import { ordinaryCat } from "./ordinarie-cat.ts";
import type { CustomCoin } from "@/lib/collection";
import { COINS, type Coin } from "@/data/coins";
import { MINTAGE } from "@/data/mintages";
import { ORDINARY_FACES, ORDINARY_YEARS } from "@/data/ordinarie";

export type Entry = Coin & {
  face: number;
  mintage: number | null;
  custom: boolean;
  medal: boolean;
  /** 2 euro nazionale, non commemorativa. Vale il facciale, non la stima da tiratura. */
  ordinary: boolean;
};

const CODE_BY_COUNTRY = new Map<string, string>();
for (const coin of COINS) CODE_BY_COUNTRY.set(coin.country.toLocaleLowerCase("it"), coin.code);
for (const face of ORDINARY_FACES) CODE_BY_COUNTRY.set(face.country.toLocaleLowerCase("it"), face.code);

export function codeForCountry(name: string): string {
  return CODE_BY_COUNTRY.get(name.trim().toLocaleLowerCase("it")) ?? "";
}

export function officialEntries(): Entry[] {
  return COINS.map((coin) => ({
    ...coin,
    face: 2,
    mintage: MINTAGE[coin.id] ?? null,
    custom: false,
    medal: false,
    ordinary: false,
  }));
}

export function ordinaryEntries(): Entry[] {
  return ORDINARY_YEARS.map((year) => ({
    id: year.id,
    year: year.year,
    country: year.country,
    code: year.code,
    title: year.title,
    series: null,
    common: null,
    face: 2,
    mintage: ordinaryCat(year.id)?.mintage ?? null,
    custom: false,
    medal: false,
    ordinary: true,
    description: year.designer ? `${year.note} Disegno di ${year.designer}.` : year.note.trim(),
  }));
}

export function toEntry(coin: CustomCoin): Entry {
  return {
    id: coin.id,
    year: coin.year,
    country: coin.country.trim() || "Senza paese",
    code: codeForCountry(coin.country),
    title: coin.title.trim() || "Senza titolo",
    series: null,
    common: null,
    face: coin.kind === "medaglia" ? 0 : coin.face,
    mintage: coin.mintage,
    custom: true,
    medal: coin.kind === "medaglia",
    ordinary: false,
    description:
      coin.note.trim() ||
      (coin.kind === "medaglia"
        ? "Medaglia aggiunta da te. Non è una moneta e non entra nel valore dell'album."
        : "Emissione aggiunta da te, fuori dal catalogo dei 2 euro commemorativi."),
  };
}

export function mergeEntries(custom: CustomCoin[]): Entry[] {
  return [...custom.map(toEntry), ...officialEntries()];
}
