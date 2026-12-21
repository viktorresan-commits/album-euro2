import type { Coin } from "@/data/coins";
import { MINTAGE } from "@/data/mintages";
import { formatMintage, RARITY_NAME, rarityOf } from "@/data/rarity";
import { catalogValue, estimatedUnit, formatEUR, formatFace, quotedUnit, worthOf } from "@/data/values";
import {
  duplicatesOf,
  gradeLabel,
  holdingOf,
  SET_KINDS,
  TRADE_STATUSES,
  type CoinSet,
  type Holding,
  type Trade,
} from "@/lib/collection";

function listedMintage(coin: Coin & { mintage?: number | null; custom?: boolean }): number | null {
  if (coin.custom) return coin.mintage && coin.mintage > 0 ? coin.mintage : null;
  return MINTAGE[coin.id] ?? null;
}

function listedFace(coin: Coin & { face?: number; medal?: boolean }): number {
  return coin.face ?? 2;
}

function isMedal(coin: Coin): boolean {
  return "medal" in coin && (coin as { medal?: boolean }).medal === true;
}

function csvCell(value: string | number): string {
  const text = String(value).replaceAll('"', '""');
  return `"${text}"`;
}

export function coinsToCsv(coins: Coin[], holdings: Record<string, Holding>): string {
  const header = [
    "Anno",
    "Paese",
    "Codice",
    "Titolo",
    "Descrizione",
    "In album",
    "Quantità",
    "Doppioni",
    "Conservazione",
    "Zecche",
    "Valore facciale",
    "Tiratura",
    "Rarità",
    "Valore catalogo",
    "Valore stimato",
    "Tuo prezzo",
    "Quotazione",
    "Tipo quotazione",
    "In scambio",
    "Nota",
  ];
  const rows = coins.map((coin) => {
    const h = holdingOf(holdings, coin.id);
    return [
      coin.year,
      coin.country,
      coin.code,
      coin.title,
      coin.description,
      h.qty > 0 ? "sì" : "no",
      h.qty,
      duplicatesOf(h),
      h.qty > 0 ? gradeLabel(h.grade) : "",
      h.mints.length ? h.mints.slice().sort().join(" ") : "",
      isMedal(coin) ? "medaglia" : formatFace(listedFace(coin)),
      (() => {
        const m = listedMintage(coin);
        return m ? formatMintage(m) : "";
      })(),
      (() => {
        const stars = rarityOf(listedMintage(coin));
        return stars ? `${stars} ${RARITY_NAME[stars]}` : "";
      })(),
      isMedal(coin) ? "" : catalogValue(coin),
      isMedal(coin) ? "" : h.qty > 0 ? estimatedUnit(coin, h.grade, h.valueOverride) : catalogValue(coin),
      h.valueOverride ?? "",
      (() => {
        const quote = quotedUnit(coin, h, h.grade);
        return quote.kind === "stima" ? "" : quote.price;
      })(),
      (() => {
        const quote = quotedUnit(coin, h, h.grade);
        return quote.kind === "vista" ? "vista da te" : quote.kind === "mercato" ? "media di mercato" : "";
      })(),
      h.forTrade ? "sì" : "no",
      h.note,
    ].map(csvCell);
  });
  return `\uFEFF${[header.map(csvCell).join(","), ...rows.map((r) => r.join(","))].join("\n")}\n`;
}

export function coinsToText(coins: Coin[], holdings: Record<string, Holding>, title: string): string {
  const owned = coins.filter((c) => holdingOf(holdings, c.id).qty > 0).length;
  const worth = worthOf(coins, holdings);
  const lines = [
    "ALBUM €2",
    title,
    `Pezzi in elenco: ${coins.length}`,
    `In album in questo elenco: ${owned}`,
    `Somma totale (catalogo): ${formatEUR(worth.catalog)}`,
    `Stima interna: ${formatEUR(worth.estimated)}`,
    `Valore con quotazioni: ${formatEUR(worth.valued)}`,
    `Nominale: ${formatEUR(worth.nominal)}`,
    "",
  ];
  let year = 0;
  for (const coin of coins) {
    if (coin.year !== year) {
      year = coin.year;
      lines.push(`${year}`);
    }
    const h = holdingOf(holdings, coin.id);
    const marks = [
      h.qty > 0 ? "in album" : "manca",
      h.qty > 0 ? `quantità ${h.qty}` : null,
      duplicatesOf(h) > 0 ? `${duplicatesOf(h)} doppione${duplicatesOf(h) > 1 ? "i" : ""}` : null,
      h.qty > 0 ? gradeLabel(h.grade) : null,
      h.mints.length ? `zecche ${h.mints.slice().sort().join(" ")}` : null,
      h.forTrade ? "disponibile per scambio" : null,
      ...(isMedal(coin)
        ? ["medaglia", "fuori dal valore"]
        : [
            `facciale ${formatFace(listedFace(coin))}`,
            (() => {
              const m = listedMintage(coin);
              const stars = rarityOf(m);
              return m && stars ? `tiratura ${formatMintage(m)} · ${stars} stelle, ${RARITY_NAME[stars]}` : "tiratura non pubblicata";
            })(),
            `catalogo ${formatEUR(catalogValue(coin))}`,
            h.qty > 0 ? `stimato ${formatEUR(estimatedUnit(coin, h.grade, h.valueOverride))}` : null,
          ]),
    ].filter(Boolean);
    lines.push(`• ${coin.code} ${coin.country} — ${coin.title}`);
    lines.push(`  ${marks.join(" · ")}`);
    lines.push(`  ${coin.description}`);
    if (h.note) lines.push(`  Nota: ${h.note}`);
    lines.push("");
  }
  return lines.join("\n");
}

export function setsToText(sets: CoinSet[]): string {
  if (sets.length === 0) return "";
  const lines = ["", "COFANETTI", ""];
  for (const set of sets) {
    const kind = SET_KINDS.find((item) => item.id === set.kind)?.label ?? set.kind;
    const value = set.value != null ? `valore ${formatEUR(set.value)} a cofanetto` : "valore non inserito";
    const paid = set.paid != null ? `pagato ${formatEUR(set.paid)}` : "pagato non inserito";
    lines.push(`• ${set.year} ${set.country} — ${set.title}`);
    lines.push(`  ${kind} · quantità ${set.qty} · ${value} · ${paid}${set.forTrade ? " · in scambio" : ""}`);
    if (set.mintage) lines.push(`  tiratura ${formatMintage(set.mintage)}`);
    if (set.contents.length) lines.push(`  contiene: ${set.contents.join(", ")}`);
    if (set.note) lines.push(`  Nota: ${set.note}`);
    lines.push("");
  }
  return lines.join("\n");
}

export function setsToCsv(sets: CoinSet[]): string {
  if (sets.length === 0) return "";
  const header = ["Tipo", "Anno", "Paese", "Titolo", "Quantità", "Pagata", "Vale secondo me", "Contenuto", "Nota"];
  const rows = sets.map((set) => {
    const kind = SET_KINDS.find((item) => item.id === set.kind)?.label ?? set.kind;
    return [kind, set.year, set.country, set.title, set.qty, set.paid ?? "", set.value ?? "", set.contents.join(" "), set.note].map(csvCell);
  });
  return ["", header.map(csvCell).join(","), ...rows.map((row) => row.join(","))].join("\n") + "\n";
}

export function tradesToText(trades: Trade[], coinsById: Record<string, Coin>): string {
  const lines = ["ALBUM €2", "Scambi", ""];
  if (trades.length === 0) {
    lines.push("Nessuno scambio registrato.");
    return lines.join("\n");
  }
  for (const trade of trades) {
    const status = TRADE_STATUSES.find((s) => s.id === trade.status)?.label ?? trade.status;
    const date = trade.createdAt.slice(0, 10);
    lines.push(`${date} · ${trade.partner} · ${status}`);
    const name = (id: string) => {
      const coin = coinsById[id];
      return coin ? `${coin.year} ${coin.country} — ${coin.title}` : id;
    };
    lines.push(`  Offro: ${trade.offerIds.length ? trade.offerIds.map(name).join("; ") : "—"}`);
    lines.push(`  Cerco: ${trade.wantIds.length ? trade.wantIds.map(name).join("; ") : "—"}`);
    if (trade.note) lines.push(`  Nota: ${trade.note}`);
    lines.push("");
  }
  return lines.join("\n");
}

export function downloadText(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** Righe distinte per lettera, così A e F non si confondono. */
export function variantsToCsv(coins: { id: string }[], holdings: Record<string, Holding>): string {
  const lines = ["Id,Zecca,Quantità,Tuo prezzo"];
  for (const coin of coins) {
    const holding = holdingOf(holdings, coin.id);
    for (const [letter, variant] of Object.entries(holding.variants ?? {})) {
      if (variant.qty < 1 && variant.valueOverride == null && (variant.history?.length ?? 0) === 0) continue;
      lines.push([`${coin.id}@${letter}`, letter, variant.qty, variant.valueOverride ?? ""].map((cell) => csvCell(cell)).join(","));
    }
  }
  return lines.length < 2 ? "" : `\n${lines.join("\n")}\n`;
}

export function variantsToText(coins: { id: string; title: string; year: number }[], holdings: Record<string, Holding>): string {
  const lines = ["", "Zecche"];
  for (const coin of coins) {
    const holding = holdingOf(holdings, coin.id);
    for (const [letter, variant] of Object.entries(holding.variants ?? {})) {
      if (variant.qty < 1 && variant.valueOverride == null) continue;
      lines.push(`${coin.id}@${letter} ${coin.year} ${coin.title} ${letter}: ${variant.qty}`);
    }
  }
  return lines.length < 2 ? "" : `${lines.join("\n")}\n`;
}
