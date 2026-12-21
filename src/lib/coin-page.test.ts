import assert from "node:assert/strict";
import test from "node:test";
import { coinPageUrl, parseCoinPage, pickRow } from "./coin-page.ts";

const monaco = `<html><head><style>.a{width:12,50px}</style><script>var p = "9999,99";</script></head><body>
<h1>Monaco 2 Euro Coin - 800th Anniversary 2015 Proof</h1>
<div><b>3032,51</b> <img alt="Euro"></div>
<div>Mintage: 10.000 Proof in original case</div>
<div>Catalogue price: current average market price as of December 21, 2026, based on sales prices of online shops</div>
<h2>eBay</h2><div>2 Euro Monaco 2015 PP EUR 1999,00 Or Best Offer</div><div>EUR 2750,00 2 Euro Monaco wahlweise</div>
</body></html>`;

test("legge il prezzo di catalogo, la tiratura e la data, e ignora gli annunci sotto", () => {
  const page = parseCoinPage(monaco);
  assert.deepEqual(page, { rows: [{ price: 3032.51, mintage: 10000 }], asOf: "2026-12-21" });
  assert.deepEqual(pickRow(page, 10000), { price: 3032.51, mintage: 10000 });
  assert.deepEqual(pickRow(page, null), { price: 3032.51, mintage: 10000 });
});

test("più versioni nella stessa pagina: sceglie quella con la tiratura giusta, sennò nessuna", () => {
  const html = `<p>6,80 Mintage: 3.500.000 Uncirculated Catalogue price: current average market price as of December 21, 2026</p>
  <p>27,04 Mintage: 13.000 Coincard Catalogue price: current average market price as of December 21, 2026</p>
  <p>78,77 Mintage: 5.000 Proof Catalogue price: current average market price as of December 21, 2026</p>`;
  const page = parseCoinPage(html);
  assert.deepEqual(page.rows, [
    { price: 6.8, mintage: 3500000 },
    { price: 27.04, mintage: 13000 },
    { price: 78.77, mintage: 5000 },
  ]);
  assert.equal(pickRow(page, 13000)?.price, 27.04);
  assert.equal(pickRow(page, 999), null);
  assert.equal(pickRow(page, null), null);
});

test("prezzi sopra il migliaio con il punto, e pagina in tedesco", () => {
  const page = parseCoinPage("<b>1.369,11</b> Auflage: 7.500 Katalogpreis: aktueller durchschnittlicher Marktpreis vom 19.12.2026");
  assert.deepEqual(page, { rows: [{ price: 1369.11, mintage: 7500 }], asOf: "2026-12-19" });
});

test("una pagina senza la forma attesa non dà nessun prezzo", () => {
  assert.deepEqual(parseCoinPage("<html><body>Access denied</body></html>").rows, []);
  assert.deepEqual(parseCoinPage("Catalogue price: n/a").rows, []);
  // Senza tiratura non si sa dove finisce il prezzo: non si indovina.
  assert.deepEqual(parseCoinPage("12,00 Catalogue price: current average").rows, []);
  // Un annuncio subito prima della tiratura non è il prezzo di catalogo.
  assert.deepEqual(parseCoinPage("EUR 45,00 Mintage: 10.000 Catalogue price:").rows, []);
  // La tiratura non viene presa per prezzo.
  assert.deepEqual(parseCoinPage("Mintage: 20.001 Catalogue price: as of December 21, 2026").rows, []);
  assert.equal(pickRow({ rows: [], asOf: null }, 5), null);
});

test("l'indirizzo della scheda", () => {
  assert.equal(coinPageUrl("Italy-2-Euro-Coin-Expo-2015.php"), "https://www.euro-coins.tv/Italy-2-Euro-Coin-Expo-2015.php");
});
