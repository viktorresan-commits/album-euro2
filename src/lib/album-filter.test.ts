import assert from "node:assert/strict";
import test from "node:test";
import { COINS } from "../data/coins.ts";
import { filterAlbum } from "./album-filter.ts";

const commemorative = COINS.map((coin) => ({
  ...coin,
  ordinary: false,
  custom: false,
  medal: false,
}));

const base = {
  scope: "commemorative" as const,
  view: "album",
  year: "tutti" as const,
  country: "tutti",
  bucket: "tutte",
  layout: "elenco" as const,
  onlyCommon: false,
  query: "",
  focus: null,
};

test("l'album appena aperto elenca tutte le commemorative, anche a quantità zero", () => {
  const list = filterAlbum(commemorative, {}, [], base);
  assert.equal(list.length, COINS.length);
  assert.equal(list.length, 626);
});

test("Tutte tiene commemorative e ordinarie", () => {
  const ordinary = {
    id: "ord-fr-1-1999",
    year: 1999,
    country: "Francia",
    code: "FR",
    title: "Albero",
    description: "",
    series: null,
    ordinary: true,
  };
  const list = filterAlbum([...commemorative, ordinary], {}, [], { ...base, scope: "tutte" });
  assert.equal(list.some((coin) => coin.id === "ord-fr-1-1999"), true);
  assert.equal(list.filter((coin) => !coin.ordinary).length, 626);
});
