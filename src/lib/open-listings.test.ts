import assert from "node:assert/strict";
import test from "node:test";
import { CATALOG_EBAY, MA_SHOPS } from "./open-listings.fixtures.ts";
import { catalogEbay, maShopsCoinUrl, maShopsForCoin, parseMaShops } from "./open-listings.ts";

test("eBay dalla scheda del catalogo: solo gli annunci dell'anno giusto, con le parole del soggetto", () => {
  const found = catalogEbay(CATALOG_EBAY, 2015);
  assert.deepEqual(found.words, ["800", "schloss", "schlosses", "felsen"]);
  assert.deepEqual(found.listings.map((row) => row.price), [1999, 2090, 2695]);
  // L'annuncio «a scelta dal 2007 al 2026» da 2.750 € non è questa moneta.
  assert.equal(found.listings.some((row) => /wahlweise/i.test(row.title)), false);
  for (const row of found.listings) {
    assert.equal(row.site, "eBay");
    assert.equal(row.verified, true);
    assert.match(row.url, /^https:\/\/www\.ebay\.de\/itm\/\d+/);
  }
  assert.deepEqual(catalogEbay(CATALOG_EBAY, 2016).listings, []);
  assert.deepEqual(catalogEbay("<html>niente</html>", 2015), { listings: [], words: [] });
});

test("MA-Shops: legge titolo, indirizzo e prezzo in euro", () => {
  const rows = parseMaShops(MA_SHOPS);
  assert.equal(rows.length, 7);
  assert.deepEqual(rows[0], { title: "Italien 2 Euro 2015 R Expo 2015 in Mailand st in Coincard", price: 20, url: "https://www.ma-shops.de/koelnermuenzkabinett/item.php?id=104492" });
  assert.deepEqual(parseMaShops(`class="searchResult" data-title="X" data-url="https://www.ma-shops.com/a/item.php?id=1"><div class="searchResultPrice"><span class='price'>21.37 US$</span>`), []);
  assert.deepEqual(parseMaShops("<html></html>"), []);
});

test("MA-Shops: restano solo gli oggetti che sono proprio quella moneta", () => {
  const rows = parseMaShops(MA_SHOPS);
  const kept = maShopsForCoin(rows, { code: "it", year: 2015, words: ["expo", "mailand", "milano"], alone: false });
  assert.deepEqual(kept.map((row) => row.price), [20, 149, 12.95, 31.95, 18.5]);
  // Colorate e dorate fuori.
  assert.equal(kept.some((row) => /farb|vergoldet|iridescent/i.test(row.title)), false);
  // Altro soggetto dello stesso anno: niente.
  assert.deepEqual(maShopsForCoin(rows, { code: "it", year: 2015, words: ["dante", "alighieri"], alone: false }), []);
  // Altro anno o altro paese: niente.
  assert.deepEqual(maShopsForCoin(rows, { code: "it", year: 2016, words: ["expo"], alone: false }), []);
  assert.deepEqual(maShopsForCoin(rows, { code: "fr", year: 2015, words: ["expo"], alone: false }), []);
  // Senza parole del soggetto si fida solo se quell'anno la moneta è una sola.
  assert.deepEqual(maShopsForCoin(rows, { code: "it", year: 2015, words: [], alone: false }), []);
  assert.equal(maShopsForCoin(rows, { code: "it", year: 2015, words: [], alone: true }).length, 5);
});

test("l'indirizzo di ricerca su MA-Shops", () => {
  assert.equal(maShopsCoinUrl("it", 2015), "https://www.ma-shops.de/shops/search.php?searchstr=2+Euro+Italien+2015");
  assert.equal(maShopsCoinUrl("va", 2005), "https://www.ma-shops.de/shops/search.php?searchstr=2+Euro+Vatikan+2005");
  assert.equal(maShopsCoinUrl("xx", 2015), null);
});
