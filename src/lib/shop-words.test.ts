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

import { italianShopWords, parseVaresina, varesinaUrl } from "./open-listings.ts";

test("negozio italiano: parole, indirizzo e righe della ricerca", () => {
  assert.equal(italianShopWords({ title: "5 Lire del 1871 del Regno d'Italia" }), "5 lire 1871");
  assert.equal(italianShopWords({ title: '500 Lire "Caravelle"', year: 1958 }), "500 lire 1958");
  assert.equal(italianShopWords({ title: "Italia 2 euro 2007", year: 2007 }), "");
  assert.equal(varesinaUrl("5 lire 1871"), "https://www.numismaticavaresina.it/search.php?sea=5+lire+1871");
  const html =
    "<a class='pr' href='5-lire/31960/falso.html' title='Falso d&#039;epoca: 5 lire 1871-Mi...'><div class='prz'><span>&euro; 30,00</span></div></a>" +
    "<a class='pr pmr0' href='5-lire/71525/vera.html' title='Vittorio Emanuele II: 5 lire 1871-Mi (Gigante#42)...'><div class='prz'><span>&euro; 69,00</span></div></a>" +
    "<a class='pr' href='5-lire/1/altra.html' title='Vittorio Emanuele II: 5 lire 1872-Mi'><div class='prz'><span>&euro; 1.340,00</span></div></a>";
  const rows = parseVaresina(html, 1871);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].price, 69);
  assert.equal(rows[0].site, "Numismatica Varesina");
  assert.equal(rows[0].url, "https://www.numismaticavaresina.it/5-lire/71525/vera.html");
  assert.equal(parseVaresina(html, null).length, 2);
});

test("le monete d'oro note si cercano col loro nome", () => {
  assert.equal(shopSearchWords({ title: "Sterlina Giorgio V", year: 1911 }), "Sovereign Gold 1911");
  assert.equal(shopSearchWords({ title: "Sterline", pieces: ["Sterlina Elisabetta II 1957"] }), "Sovereign Gold 1957");
});
