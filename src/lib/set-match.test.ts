import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { COINS } from "../data/coins.ts";
import {
  catalogSetsUrl,
  commonIssueContents,
  listingOnPage,
  matchCountry,
  parseSetsPage,
  pickTwoEuro,
  publicUrl,
  rankCatalog,
  readGuess,
  readListings,
  summarize,
  type Listing,
} from "./set-match.ts";

const PAGE = readFileSync(new URL("./fixtures/sets-va-2013.html", import.meta.url), "utf8");
const COUNTRIES = [...new Set(COINS.map((coin) => coin.country))];

test("legge le sei confezioni del Vaticano 2013 con prezzo, tiratura e indirizzo", () => {
  const items = parseSetsPage(PAGE);
  assert.equal(items.length, 6);
  assert.deepEqual(
    { title: items[0].title, price: items[0].price, mintage: items[0].mintage },
    { title: "Vatican Euro Coinset 2013", price: 57.04, mintage: 85000 },
  );
  assert.equal(items[0].url, "https://www.euro-coins.tv/Vatican-Euro-Coinset-2013-3019420.php");
  assert.equal(items[2].price, 2027.85);
  assert.ok(items[0].info.startsWith("contains the complete"));
});

test("il cofanetto fondo specchio con i 20 euro d'argento va in testa, non quello con l'oro", () => {
  const items = parseSetsPage(PAGE);
  const proof = rankCatalog(items, { kind: "proof", title: "Cofanetto Vaticano 2013 fondo specchio", extras: "20 euro argento" });
  assert.equal(proof[0].price, 184.77);
  const plain = rankCatalog(items, { kind: "divisionale", title: "Divisionale Vaticano 2013", extras: "" });
  assert.equal(plain[0].price, 57.04);
  const card = rankCatalog(items, { kind: "coincard", title: "Coincard Vaticano 2013", extras: "" });
  assert.match(card[0].title, /Coincard/);
});

test("indirizzo del catalogo solo per paese e anno sensati", () => {
  assert.equal(catalogSetsUrl("VA", 2013), "https://www.euro-coins.tv/vatican/euro-coin-sets-2013");
  assert.equal(catalogSetsUrl("xx", 2013), null);
  assert.equal(catalogSetsUrl("va", 1990), null);
});

test("la risposta del riconoscimento passa solo se paese e anno tornano", () => {
  const good = readGuess(
    'Ecco: {"found":true,"kind":"divisionale","country":"Italia","year":2016,"title":"Serie divisionale Italia 2016","pieces":9,"twoEuro":"2200 anni dalla morte di Plauto","extras":"5 euro argento","common":false,"confidence":"alta"}',
    COUNTRIES,
    2026,
  );
  assert.equal(good?.kind, "divisionale");
  assert.equal(good?.country, "Italia");
  assert.equal(good?.pieces, 9);
  assert.equal(readGuess('{"found":false}', COUNTRIES, 2026), null);
  assert.equal(readGuess('{"found":true,"kind":"proof","country":"Narnia","year":2016}', COUNTRIES, 2026), null);
  assert.equal(readGuess('{"found":true,"kind":"proof","country":"Italia","year":2040}', COUNTRIES, 2026), null);
  assert.equal(readGuess("non lo so", COUNTRIES, 2026), null);
  const odd = readGuess('{"found":true,"kind":"scatola","country":"Vatican","year":2013,"pieces":-4}', COUNTRIES, 2026);
  assert.equal(odd?.kind, "altro");
  assert.equal(odd?.pieces, null);
  assert.equal(odd?.country, matchCountry("Vaticano", COUNTRIES));
  assert.ok(odd?.country);
  const sheet = readGuess('{"found":true,"kind":"serie","country":"","year":2012,"common":true,"title":"10 anni dell\'euro"}', COUNTRIES, 2026);
  assert.equal(sheet?.common, true);
  assert.equal(sheet?.country, "");
});

test("la 2 euro dentro: Plauto per la divisionale 2016, San Tommaso per il folder 2024", () => {
  assert.deepEqual(pickTwoEuro(COINS, { country: "Italia", year: 2016, twoEuro: "2200 anni dalla morte di Plauto", title: "", common: false }), ["it-2016-1"]);
  const vatican = matchCountry("Vaticano", COUNTRIES);
  assert.deepEqual(
    pickTwoEuro(COINS, { country: vatican, year: 2024, twoEuro: "750° anniversario della morte di San Tommaso d'Aquino", title: "", common: false }),
    ["va-2024-2"],
  );
  assert.deepEqual(pickTwoEuro(COINS, { country: "Italia", year: 2016, twoEuro: "", title: "Divisionale", common: false }), []);
  assert.deepEqual(pickTwoEuro(COINS, { country: "Italia", year: 1999, twoEuro: "", title: "", common: false }), []);
});

test("foglio dell'emissione comune 2012: una moneta per paese, la Germania con cinque zecche", () => {
  const sheet = commonIssueContents(COINS, 2012);
  const common = COINS.filter((coin) => coin.year === 2012 && coin.series === "comune");
  assert.ok(common.length >= 17);
  assert.equal(sheet.length, common.length + 4);
  assert.equal(sheet.filter((id) => id.startsWith("de-")).length, 5);
  assert.ok(sheet.some((id) => id.endsWith("@J")));
  assert.equal(commonIssueContents(COINS, 2016).length, 0);
});

test("annunci: fuori gli indirizzi strani, i doppi e i prezzi impossibili", () => {
  const rows = readListings(
    JSON.stringify({
      listings: [
        { title: "Divisionale Italia 2016", price: 38.5, url: "https://www.ebay.it/itm/123", sold: true },
        { title: "doppione", price: 39, url: "https://www.ebay.it/itm/123?x=1", sold: false },
        { title: "interno", price: 30, url: "https://192.168.1.4/x" },
        { title: "http", price: 30, url: "http://www.catawiki.com/it/l/1" },
        { title: "porta", price: 30, url: "https://shop.example.com:8443/x" },
        { title: "zero", price: 0, url: "https://www.ma-shops.com/x/1" },
        { title: "negozio", price: "41", url: "https://www.numismatica-esempio.it/divisionale-2016" },
      ],
    }),
  );
  assert.deepEqual(rows.map((row) => [row.site, row.price, row.sold]), [
    ["eBay", 38.5, true],
    ["numismatica-esempio.it", 41, false],
  ]);
  assert.equal(readListings("niente").length, 0);
  assert.equal(publicUrl("https://localhost/x"), null);
  assert.equal(publicUrl("https://metadata.internal/x"), null);
});

test("un annuncio è riletto solo se la pagina porta davvero quel prezzo", () => {
  assert.equal(listingOnPage("<p>Prezzo: <b>38,50&nbsp;€</b></p>", 38.5), true);
  assert.equal(listingOnPage("<p>Tiratura 38.500 pezzi</p>", 38.5), false);
});

function ad(price: number, flags: Partial<Listing> = {}): Listing {
  return { site: "eBay", title: "", price, url: `https://www.ebay.it/itm/${price}`, sold: false, verified: false, ...flags };
}

test("un prezzo solo: prima il catalogo, poi i venduti, poi i riletti, poi almeno tre annunci", () => {
  assert.deepEqual(summarize(57.04, [ad(50), ad(70)]), { price: 57.04, basis: "catalogo", low: 50, high: 70, used: 2 });
  const sold = summarize(null, [ad(36, { sold: true, verified: true }), ad(40, { sold: true, verified: true }), ad(90)]);
  assert.equal(sold.basis, "venduti");
  assert.equal(sold.price, 38);
  const checked = summarize(null, [ad(30, { verified: true }), ad(34, { verified: true }), ad(33)]);
  assert.equal(checked.basis, "annunci controllati");
  assert.equal(checked.price, 32);
  const loose = summarize(null, [ad(30), ad(35), ad(40), ad(400)]);
  assert.equal(loose.basis, "annunci");
  assert.equal(loose.price, 35);
  assert.equal(loose.high, 40);
  assert.equal(summarize(null, [ad(30), ad(35)]).price, null);
  assert.equal(summarize(null, []).price, null);
});
