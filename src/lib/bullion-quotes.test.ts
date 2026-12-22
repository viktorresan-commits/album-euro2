import assert from "node:assert/strict";
import test from "node:test";
import { bullionRowFor, parseBullion } from "./bullion-quotes.ts";

const HTML =
  '<table><tbody><tr><td colspan="3"><strong>Quotazioni indicative del 22-12-2026</strong></td></tr><tr><td></td><td><strong>Denaro</strong></td><td><strong>Lettera</strong></td></tr>' +
  '<tr><td><a href="/prodotto/sterlina-v-c/">Sterlina Vecchio Conio</a></td><td>771,00</td><td>819,00</td></tr>' +
  '<tr><td><a href="/prodotto/sterlina-n-c/">Sterlina Nuovo Conio</a></td><td>776,00</td><td>824,00</td></tr>' +
  '<tr><td><a href="x">Sterlina (post 74)</a></td><td>776,00</td><td>824,00</td></tr>' +
  '<tr><td><a href="x">Marengo Italiano</a></td><td>616,00</td><td>654,00</td></tr>' +
  '<tr><td><a href="x">Marengo Svizzero</a></td><td>615,00</td><td>653,00</td></tr>' +
  '<tr><td><a href="x">Krugerrand</a></td><td>3.297,00</td><td>3.503,00</td></tr></tbody></table>';

test("parseBullion: data e righe con denaro e lettera", () => {
  const parsed = parseBullion(HTML);
  assert.equal(parsed?.date, "2026-12-22");
  assert.equal(parsed?.rows.length, 6);
  assert.deepEqual(parsed?.rows[5], { name: "Krugerrand", bid: 3297, ask: 3503 });
  assert.equal(parseBullion("<p>niente</p>"), null);
});

test("bullionRowFor: la sterlina cambia riga con l'anno, il marengo con il paese", () => {
  const rows = parseBullion(HTML)?.rows ?? [];
  assert.equal(bullionRowFor("Sterlina Giorgio V", 1911, rows)?.bid, 771);
  assert.equal(bullionRowFor("Sterlina d'oro (Gold Sovereign) del 1957", 1957, rows)?.name, "Sterlina Nuovo Conio");
  assert.equal(bullionRowFor("Sterlina Elisabetta II", 1982, rows)?.name, "Sterlina (post 74)");
  assert.equal(bullionRowFor("Sterlina", null, rows), null);
  assert.equal(bullionRowFor("Mezza sterlina", 1911, rows), null);
  assert.equal(bullionRowFor("Marengo Vittorio Emanuele II", 1863, rows)?.name, "Marengo Italiano");
  assert.equal(bullionRowFor("Vreneli 20 franchi", 1935, rows)?.name, "Marengo Svizzero");
  assert.equal(bullionRowFor("Krugerrand 1982", 1982, rows)?.bid, 3297);
  assert.equal(bullionRowFor("Krugerrand 1/4 oz", 1982, rows), null);
  assert.equal(bullionRowFor("Medaglia", 2000, rows), null);
});
