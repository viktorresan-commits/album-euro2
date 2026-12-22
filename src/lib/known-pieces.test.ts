import assert from "node:assert/strict";
import test from "node:test";
import { fillKnown, knownPiece } from "./known-pieces.ts";

test("i pezzi noti si riconoscono dal nome", () => {
  assert.equal(knownPiece("Sterlina Giorgio V")?.weight, 7.988);
  assert.equal(knownPiece("1915 George V Gold Full Sovereign, London Mint")?.fineness, 916.7);
  assert.equal(knownPiece("Mezza sterlina Elisabetta II")?.weight, 3.994);
  assert.equal(knownPiece("Marengo Vittorio Emanuele II 1863")?.weight, 6.4516);
  assert.equal(knownPiece('500 Lire "Caravelle" 1958')?.metal, "argento");
  assert.equal(knownPiece("Krugerrand 1/4 oz 1982")?.weight, 8.482);
  assert.equal(knownPiece("2 euro Italia 2007"), null);
  assert.equal(knownPiece("oro"), null);
});

test("fillKnown compila solo quello che manca", () => {
  const blank = { description: "Sterlina Giorgio V 1911", metal: "altro" as const, weight: null, fineness: null };
  assert.deepEqual(fillKnown(blank), { ...blank, metal: "oro", weight: 7.988, fineness: 916.7 });
  const mine = { description: "Sterlina", metal: "oro" as const, weight: 7.9, fineness: 916 };
  assert.equal(fillKnown(mine), mine);
  const other = { description: "Medaglia del Giubileo", metal: "altro" as const, weight: null, fineness: null };
  assert.equal(fillKnown(other), other);
});

import { gramPrice } from "./metal-prices.ts";

test("prezzo del metallo: dall'oncia in euro al grammo", () => {
  assert.equal(gramPrice({ currency: "EUR", price: 3357.78415 }), 107.955);
  assert.equal(gramPrice({ currency: "USD", price: 3592 }), null);
  assert.equal(gramPrice({ currency: "EUR", price: 0 }), null);
  assert.equal(gramPrice(null), null);
});

import { metalFloor } from "../data/album-totals.ts";

test("una sterlina salvata senza peso vale comunque il suo oro", () => {
  const piece = { id: "p", description: "Sterlina Giorgio V", face: null, metal: "altro" as const, weight: null, fineness: null, qty: 1, value: null, valueDate: "", valueSource: "" };
  assert.equal(metalFloor(piece, { argento: null, oro: { price: 100, date: "2026-12-22" } }), 732.26);
  assert.equal(metalFloor({ ...piece, description: "Medaglia" }, { argento: null, oro: { price: 100, date: "2026-12-22" } }), null);
});

import { isUnita, pieceMintage, pieceYear } from "./known-pieces.ts";

test("tiratura per pezzo: Caravelle per anno, Unità e Dante", () => {
  assert.equal(pieceMintage('500 Lire "Caravelle" 1958'), 24_240_000);
  assert.equal(pieceMintage('500 Lire "Caravelle" 1967'), 2_480_000);
  assert.equal(pieceMintage('500 Lire "Caravelle" 1961 cent'), 27_120_000);
  assert.equal(pieceMintage("500 lire Dante 1965"), 5_000_000);
  assert.equal(pieceMintage('500 Lire "Caravelle" 1962'), null);
  assert.equal(pieceMintage("Sterlina 1958"), null);
  assert.equal(pieceYear("Sterlina Giorgio V 1911"), 1911);
  assert.equal(isUnita('500 Lire "Caravelle" 1961'), false);
});

import { hasMarketRow } from "./bullion-quotes.ts";
import { coinish } from "./piece-info.ts";

test("franchi d'oro: riconosciuti dal nome dell'imperatore", () => {
  const ten = knownPiece("10 Franchi Napoleone III");
  assert.equal(ten?.weight, 3.2258);
  assert.equal(ten?.country, "Francia");
  assert.equal(knownPiece("20 franchi Napoleone III 1860")?.weight, 6.4516);
  assert.equal(knownPiece("10 franchi svizzeri 1995"), null);
  assert.equal(hasMarketRow("10 Franchi Napoleone III", 1856), false);
  assert.equal(hasMarketRow("20 franchi Napoleone III", 1860), true);
  assert.equal(hasMarketRow("Sterlina Giorgio V", 1911), true);
});

test("coinish: una biografia non è la scheda di una moneta", () => {
  assert.equal(coinish({ title: "Napoleone Bonaparte", text: "Napoleone Bonaparte, spesso chiamato per antonomasia anche solo Napoleone (Ajaccio, 15 agosto 1769 – Longwood, 5 maggio 1821), è stato un politico e generale francese" }), false);
  assert.equal(coinish({ title: "Franco francese", text: "Il franco francese è stata la valuta della Francia." }), true);
  assert.equal(coinish({ title: "Marengo (moneta)", text: "Il marengo è una moneta d'oro." }), true);
});

import { searchable } from "./known-pieces.ts";

test("searchable: monete sì, medaglie no", () => {
  assert.equal(searchable('500 Lire "Caravelle" 1958'), true);
  assert.equal(searchable("Sterlina Giorgio V"), true);
  assert.equal(searchable("10 Franchi Napoleone III"), true);
  assert.equal(searchable("Giovanni Paolo II"), false);
  assert.equal(searchable("Padre Pio"), false);
  assert.equal(searchable("Grande Giubileo del 2000"), false);
  assert.equal(searchable("LA CONOSCENZA ILLUMINA IL FUTURO"), false);
});

import { knownMedal } from "./known-pieces.ts";

test("knownMedal: solo le medaglie del Giubileo 2000", () => {
  assert.equal(knownMedal("Grande Giubileo del 2000", ["Giovanni Paolo II", "Padre Pio"])?.fineness, 750);
  assert.equal(knownMedal("Medaglie", ["Padre Pio"]), null);
  assert.equal(knownMedal("Giubileo 2000", ["2 euro 2000"]), null);
});

import { fillHint, metalHint } from "./known-pieces.ts";

test("metalHint e fillHint: dal nome", () => {
  assert.deepEqual(metalHint("Lingotti Città d'Italia in argento Ancona 50 g"), { metal: "argento", weight: 50, fineness: 999, ingot: true });
  assert.deepEqual(metalHint("Medaglia oro 750 4,8 gr"), { metal: "oro", weight: 4.8, fineness: 750, ingot: false });
  assert.equal(metalHint("Padre Pio").metal, null);
  const piece = { description: "Lingotti Città d'Italia in argento Ancona", metal: "altro" as const, weight: null, fineness: null };
  assert.deepEqual(fillHint(piece, "Lingotti Città d'Italia in argento"), { ...piece, metal: "argento", fineness: 999 });
  const own = { description: "Lingotto argento 50 g", metal: "argento" as const, weight: 48, fineness: 925 };
  assert.equal(fillHint(own, ""), own);
  const coin = { description: "500 lire 1958", metal: "altro" as const, weight: null, fineness: null };
  assert.equal(fillHint(coin, "argento"), coin);
});
