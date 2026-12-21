import assert from "node:assert/strict";
import test from "node:test";
import { shopSearchWords } from "./set-match.ts";

test("shopSearchWords: dalla descrizione italiana alle parole per i negozi", () => {
  assert.equal(shopSearchWords({ title: "5 Lire del 1871 del Regno d'Italia", year: 1871 }), "Italien 5 Lire 1871");
  assert.equal(shopSearchWords({ title: '500 Lire "Caravelle"', country: "Italia", year: 1958 }), "Italien 500 Lire 1958 Caravelle");
  assert.equal(shopSearchWords({ title: "XXVI Olimpiade di Atlanta", country: "Italia", year: 1996, pieces: ["1000 lire argento Atlanta 1996"] }), "Italien 1000 Lire 1996 Atlanta");
  assert.equal(shopSearchWords({ title: "Medaglia Villa Giulia", country: "Italia", year: 1990 }), "Italien Medaille 1990 Villa");
});

test("shopSearchWords: senza dati non inventa", () => {
  assert.equal(shopSearchWords({ title: "", year: 0 }), "");
});

import { maShopsFree } from "./open-listings.ts";

test("moneta ordinaria: scarta commemorative, fondo specchio e serie", () => {
  const rows = [
    { title: "Italien 2 Euro 2007 Gedenkmünze Römische Verträge", price: 9.25, url: "a" },
    { title: "Italien 2 Euro 2007 Kursmünze Dante unz", price: 4.5, url: "b" },
    { title: "Italien KMS 2007 Kursmünzensatz", price: 40, url: "c" },
    { title: "Italien 2 Euro 2007 PP", price: 25, url: "d" },
  ];
  assert.deepEqual(maShopsFree(rows as never, 2007, true).map((row) => row.url), ["b"]);
  assert.equal(maShopsFree(rows as never, 2007).length, 4);
});
