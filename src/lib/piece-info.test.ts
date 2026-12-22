import assert from "node:assert/strict";
import test from "node:test";
import { gramsFrom, infoQuery, parseInfobox, parseWikiSearch, wikiSearchUrl } from "./piece-info.ts";

test("infoQuery: nome del tipo per le monete note, descrizione pulita per le altre", () => {
  assert.equal(infoQuery("Sterlina d'oro (Gold Sovereign) del 1957"), "Sterlina moneta oro");
  assert.equal(infoQuery("Medaglia del Giubileo 2000"), "Medaglia Giubileo 2000 moneta");
  assert.ok(wikiSearchUrl("it", "Sterlina moneta oro").startsWith("https://it.wikipedia.org/w/api.php?"));
  assert.ok(wikiSearchUrl("it", "x").includes("origin=*"));
});

test("parseWikiSearch: in ordine di rilevanza, solo voci di Wikipedia", () => {
  const rows = parseWikiSearch({
    query: {
      pages: [
        { title: "Seconda", fullurl: "https://it.wikipedia.org/wiki/Seconda", extract: "b", index: 2 },
        { title: "Sterlina (moneta)", fullurl: "https://it.wikipedia.org/wiki/Sterlina_(moneta)", extract: "La sterlina è  una moneta d'oro.", index: 1 },
        { title: "Altrove", fullurl: "https://example.com/x", extract: "c", index: 3 },
      ],
    },
  });
  assert.deepEqual(rows.map((row) => row.title), ["Sterlina (moneta)", "Seconda"]);
  assert.equal(rows[0].text, "La sterlina è una moneta d'oro.");
  assert.deepEqual(parseWikiSearch(null), []);
});

test("parseInfobox: righe utili, senza marcatura wiki", () => {
  const rows = parseInfobox(`{{Infobox coin
| Country = United Kingdom
| Denomination = Sovereign
| Value = £1
| Mass = 7.98805
| Diameter = 22.0
| Composition = .917 [[gold]], .083 copper<ref name="a">x</ref>
| Years of Minting = 1817–present
| Obverse Designer = [[Mary Gillick]]
| Reverse Designer = [[Benedetto Pistrucci]]
}}`);
  assert.deepEqual(rows, [
    ["Valore", "£1"],
    ["Peso", "7.98805 g"],
    ["Diametro", "22.0 mm"],
    ["Lega", ".917 gold, .083 copper"],
    ["Anni di coniazione", "1817–present"],
    ["Autore", "Mary Gillick, Benedetto Pistrucci"],
  ]);
  assert.equal(gramsFrom(rows), 7.98805);
  assert.equal(gramsFrom([]), null);
});

import { bestPage } from "./piece-info.ts";
import { goldSeries } from "../data/gold-history.ts";

test("bestPage: la voce sulla moneta viene prima di quella sulla valuta", () => {
  const found = [
    { title: "Sterlina britannica", text: "La sterlina britannica è la valuta ufficiale del Regno Unito." },
    { title: "Una sterlina (moneta britannica)", text: "La moneta da una sterlina." },
  ];
  assert.equal(bestPage(found).title, "Una sterlina (moneta britannica)");
  assert.equal(bestPage([found[0]]).title, "Sterlina britannica");
});

test("goldSeries: un punto per anno dal 1999, l'ultimo è oggi", () => {
  const rows = goldSeries(7.3226, 1957, { price: 107.95, date: "2026-12-22" });
  assert.equal(rows[0].date, "1999-07-01");
  assert.equal(rows[0].price, 61.58);
  assert.equal(rows.at(-1)?.date, "2026-12-22");
  assert.equal(rows.at(-1)?.price, 790.47);
  assert.equal(rows.length, 28);
  assert.equal(goldSeries(7.3226, 2020, null)[0].date, "2020-07-01");
  assert.deepEqual(goldSeries(0, 1957, null), []);
});
