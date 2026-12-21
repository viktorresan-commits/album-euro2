import assert from "node:assert/strict";
import test from "node:test";
import { nearCatalogPrice, pageDate, pageHasPrice } from "./price-match.ts";

test("riconosce 3217,45 e non lo confonde con la tiratura", () => {
  const page =
    "Auflage: 20.001 Stempelglanz Katalogpreis: aktueller durchschnittlicher Marktpreis vom 19.12.2026 3217,45";
  assert.equal(pageHasPrice(page, 3217.45), true);
  assert.equal(pageHasPrice(page, 20001), false);
  assert.equal(pageDate(page), "2026-12-19");
});

test("un 45 nudo dentro 45.000 non è un prezzo", () => {
  assert.equal(pageHasPrice("tiratura 45.000 pezzi", 45), false);
  assert.equal(pageHasPrice("Auflage 45.000 €", 45), false);
  assert.equal(pageHasPrice("Auflage 3.217.000 Stück", 3217), false);
  assert.equal(pageHasPrice("Preis 45,00 €", 45), true);
  assert.equal(pageHasPrice("Preis 45 €", 45), true);
});

test("il prezzo di catalogo non è l'annuncio più sotto", () => {
  const page =
    "World Food Programme 2004 5,89 Auflage: 15.900.000 Katalogpreis: aktueller durchschnittlicher Marktpreis vom 19.12.2026 ermittelt EUR 4,50 ebay";
  assert.equal(nearCatalogPrice(page, 5.89), true);
  assert.equal(nearCatalogPrice(page, 4.5), false);
  assert.equal(pageHasPrice(page, 4.5), true);
  assert.equal(pageDate(page), "2026-12-19");
});
