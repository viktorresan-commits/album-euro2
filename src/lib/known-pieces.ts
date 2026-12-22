import type { MetalKind } from "./collection.ts";

/**
 * Monete da investimento e pezzi d'argento molto diffusi: peso e titolo sono fissati per legge dal tipo,
 * quindi basta il nome per compilarli. Servono a calcolare il valore del metallo anche quando la foto non viene letta.
 * `search` sono le parole con cui i negozi tedeschi le elencano. L'ordine conta: prima i nomi più specifici.
 */
export type KnownPiece = {
  name: string;
  metal: MetalKind;
  weight: number;
  fineness: number;
  search: string;
  /** Paese emittente, quando il tipo ne ha uno solo. */
  country?: string;
  /** Le voci di Wikipedia che parlano proprio di questa moneta, in ordine di preferenza. */
  wiki?: ["it" | "en", string][];
};

const TABLE: [RegExp, KnownPiece][] = [
  [/mezza\s+sterlina|half\s+sovereign|1\/2\s+sterlina/i, { name: "Mezza sterlina", country: "Regno Unito", wiki: [["en", "Half sovereign"]], metal: "oro", weight: 3.994, fineness: 916.7, search: "Half Sovereign Gold" }],
  [/\bsterlin[ae]\b|\bsovereign\b|\bsovrana\b/i, { name: "Sterlina", country: "Regno Unito", wiki: [["it", "Sovrana (moneta)"], ["en", "Sovereign (British coin)"]], metal: "oro", weight: 7.988, fineness: 916.7, search: "Sovereign Gold" }],
  // Franchi d'oro francesi: il nome dell'imperatore o del tipo basta a dire che sono d'oro (Unione monetaria latina).
  [/100\s+(franchi|francs).*(napol|c[eé]r[eè]s|\\bcoq\\b|gallo|marianne|luigi\\s+filippo|louis)/i, { name: "100 franchi d'oro", metal: "oro", weight: 32.2581, fineness: 900, search: "Frankreich 100 Francs Gold", country: "Francia", wiki: [["en", "Napoléon (coin)"]] }],
  [/50\s+(franchi|francs).*(napol|c[eé]r[eè]s|\\bcoq\\b|gallo|marianne|luigi\\s+filippo|louis)/i, { name: "50 franchi d'oro", metal: "oro", weight: 16.129, fineness: 900, search: "Frankreich 50 Francs Gold", country: "Francia", wiki: [["en", "Napoléon (coin)"]] }],
  [/20\s+(franchi|francs).*(napol|c[eé]r[eè]s|\\bcoq\\b|gallo|marianne|luigi\\s+filippo|louis)/i, { name: "Marengo francese (20 franchi)", metal: "oro", weight: 6.4516, fineness: 900, search: "Frankreich 20 Francs Gold", country: "Francia", wiki: [["it", "Marengo (moneta)"], ["en", "Napoléon (coin)"]] }],
  [/10\s+(franchi|francs).*(napol|c[eé]r[eè]s|\\bcoq\\b|gallo|marianne|luigi\\s+filippo|louis)/i, { name: "10 franchi d'oro (mezzo marengo)", metal: "oro", weight: 3.2258, fineness: 900, search: "Frankreich 10 Francs Gold", country: "Francia", wiki: [["en", "Napoléon (coin)"], ["it", "Marengo (moneta)"]] }],
  [/\b5\s+(franchi|francs).*(napol|c[eé]r[eè]s|\\bcoq\\b|gallo|marianne|luigi\\s+filippo|louis).*\boro\b/i, { name: "5 franchi d'oro", metal: "oro", weight: 1.6129, fineness: 900, search: "Frankreich 5 Francs Gold", country: "Francia", wiki: [["en", "Napoléon (coin)"]] }],
  [/mezzo\s+marengo|10\s+(lire|franchi|francs)\b.*\boro\b|\boro\b.*10\s+(lire|franchi|francs)\b/i, { name: "Mezzo marengo", metal: "oro", weight: 3.2258, fineness: 900, search: "10 Francs Gold" }],
  [/\bmarengo\b|napoleone\s+d'?oro|20\s+(lire|franchi|francs)\b.*\boro\b|\boro\b.*20\s+(lire|franchi|francs)\b|\bvreneli\b/i, { name: "Marengo (20 lire o franchi)", wiki: [["it", "Marengo (moneta)"], ["en", "Napoléon (coin)"]], metal: "oro", weight: 6.4516, fineness: 900, search: "20 Francs Gold" }],
  [/1\/2.*kr[uü]gerrand|kr[uü]gerrand.*1\/2|mezzo\s+kr[uü]gerrand/i, { name: "Krugerrand ½ oncia", metal: "oro", weight: 16.965, fineness: 916.7, search: "Krügerrand 1/2 Unze Gold" }],
  [/1\/4.*kr[uü]gerrand|kr[uü]gerrand.*1\/4/i, { name: "Krugerrand ¼ oncia", metal: "oro", weight: 8.482, fineness: 916.7, search: "Krügerrand 1/4 Unze Gold" }],
  [/1\/10.*kr[uü]gerrand|kr[uü]gerrand.*1\/10/i, { name: "Krugerrand 1/10 oncia", metal: "oro", weight: 3.393, fineness: 916.7, search: "Krügerrand 1/10 Unze Gold" }],
  [/kr[uü]gerrand/i, { name: "Krugerrand 1 oncia", country: "Sudafrica", wiki: [["it", "Krugerrand"], ["en", "Krugerrand"]], metal: "oro", weight: 33.93, fineness: 916.7, search: "Krügerrand 1 Unze Gold" }],
  [/50\s+pesos/i, { name: "50 pesos Messico", country: "Messico", wiki: [["en", "Centenario (coin)"]], metal: "oro", weight: 41.666, fineness: 900, search: "50 Pesos Mexiko Gold" }],
  [/20\s+(dollari|dollars)|double\s+eagle|saint[- ]gaudens|liberty\s+head\s+20/i, { name: "20 dollari USA", country: "Stati Uniti", wiki: [["en", "Double eagle"]], metal: "oro", weight: 33.436, fineness: 900, search: "20 Dollars Gold USA" }],
  [/4\s+ducati/i, { name: "4 ducati Austria", country: "Austria", metal: "oro", weight: 13.9636, fineness: 986, search: "4 Dukaten Gold Österreich" }],
  [/\bducato\b|1\s+ducato|\bdukat\b/i, { name: "Ducato Austria", country: "Austria", metal: "oro", weight: 3.4909, fineness: 986, search: "1 Dukat Gold Österreich" }],
  [/100\s+corone/i, { name: "100 corone Austria", country: "Austria", metal: "oro", weight: 33.875, fineness: 900, search: "100 Kronen Gold Österreich" }],
  [/20\s+corone/i, { name: "20 corone Austria", country: "Austria", metal: "oro", weight: 6.775, fineness: 900, search: "20 Kronen Gold Österreich" }],
  [/20\s+(marchi|mark)\b/i, { name: "20 marchi Germania", metal: "oro", weight: 7.965, fineness: 900, search: "20 Mark Gold Kaiserreich" }],
  [/10\s+(fiorini|gulden)/i, { name: "10 fiorini Paesi Bassi", metal: "oro", weight: 6.729, fineness: 900, search: "10 Gulden Gold Niederlande" }],
  [/filarmonica|philharmoni|maple\s+leaf|\bbuffalo\b|kangaroo|canguro|britannia\b.*\boro\b/i, { name: "Oncia d'oro puro", metal: "oro", weight: 31.103, fineness: 999.9, search: "1 Unze Gold" }],
  [/american\s+eagle.*\boro\b|gold\s+eagle/i, { name: "American Eagle 1 oncia", metal: "oro", weight: 33.931, fineness: 916.7, search: "American Eagle 1 Unze Gold" }],
  [/500\s+lire.*(caravell|argento|dante|unit[aà]|centenario)|caravell/i, { name: "500 lire d'argento", country: "Italia", metal: "argento", weight: 11, fineness: 835, search: "Italien 500 Lire Silber" }],
  [/1000\s+lire.*(roma\s+capitale|1970|argento)/i, { name: "1000 lire d'argento", country: "Italia", metal: "argento", weight: 14.6, fineness: 835, search: "Italien 1000 Lire Silber" }],
  [/\bscudo\b|5\s+lire.*(18[6-9]\d|vittorio\s+emanuele\s+ii|umberto)/i, { name: "5 lire (scudo) d'argento", metal: "argento", weight: 25, fineness: 900, search: "Italien 5 Lire Silber" }],
  [/tallero.*maria\s+teresa|maria\s+theresi/i, { name: "Tallero di Maria Teresa", country: "Austria", wiki: [["it", "Tallero di Maria Teresa"], ["en", "Maria Theresa thaler"]], metal: "argento", weight: 28.0668, fineness: 833, search: "Maria Theresien Taler" }],
  [/morgan|peace\s+dollar|dollaro\s+(morgan|peace)/i, { name: "Dollaro d'argento USA", country: "Stati Uniti", wiki: [["en", "Morgan dollar"]], metal: "argento", weight: 26.73, fineness: 900, search: "Morgan Dollar Silber" }],
];

export function knownPiece(text: string): KnownPiece | null {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length < 4) return null;
  for (const [pattern, piece] of TABLE) if (pattern.test(clean)) return piece;
  return null;
}

/** Compila solo ciò che manca: peso e titolo, e il metallo se non è ancora scelto. Non tocca quello che hai scritto tu. */
export function fillKnown<T extends { description: string; metal: MetalKind; weight: number | null; fineness: number | null }>(piece: T): T {
  const known = knownPiece(piece.description);
  if (!known) return piece;
  if (piece.weight != null && piece.fineness != null) return piece;
  return { ...piece, metal: known.metal, weight: piece.weight ?? known.weight, fineness: piece.fineness ?? known.fineness };
}

/** Tirature delle 500 lire d'argento per la circolazione. Fonti: Panorama Numismatico 11/2014 (U. Moruzzi) e uCoin per le Caravelle, concordi; Wikipedia per le due commemorative. */
const CARAVELLE: Record<number, number> = { 1958: 24_240_000, 1959: 19_360_000, 1960: 24_080_000, 1961: 6_560_000, 1964: 4_880_000, 1965: 3_120_000, 1966: 13_120_000, 1967: 2_480_000 };

/** L'anno scritto nella descrizione di un pezzo, se c'è. */
export function pieceYear(description: string): number | null {
  const match = description.match(/\b(1[5-9]\d{2}|20\d{2})\b/);
  return match ? Number(match[1]) : null;
}

/** È la 500 lire del Centenario dell'Unità d'Italia (1961), anche scritta «1961 cent». */
export function isUnita(description: string): boolean {
  return /500\s+lire/i.test(description) && /unit[aà]|centenario|\bcent\b/i.test(description);
}

/** Tiratura del pezzo, quando il tipo e l'anno la fissano. Null se non la so. */
export function pieceMintage(description: string): number | null {
  if (!/500\s+lire/i.test(description)) return null;
  if (isUnita(description)) return 27_120_000;
  if (/dante/i.test(description)) return 5_000_000;
  const year = pieceYear(description);
  if (year != null && /caravell/i.test(description)) return CARAVELLE[year] ?? null;
  return null;
}

/**
 * Il pezzo è una moneta che si può cercare: ha un valore facciale scritto (500 lire, 10 franchi) o è un tipo noto.
 * Una medaglia («Padre Pio», «Giovanni Paolo II») non lo è: cercandola per nome escono annunci e voci di tutt'altro.
 */
export function searchable(description: string): boolean {
  if (knownPiece(description)) return true;
  return /\d+(?:[.,]\d+)?\s*(lire|lira|euro|cent\b|centesimi|franc[oh]i?|francs?|dollar[io]?|dollars?|marc[oh]i?|mark|sterlin[ae]|pesos?|coron[ae]|scud[oi]|ducat[oi]|fiorin[oi]|gulden|pesetas?|scellin[oi]|rubl[oi]|soldi|baiocc|talle?r|\$|£)/i.test(description);
}

export type KnownMedal = { name: string; metal: "oro" | null; weight: number | null; fineness: number | null; rows: [string, string][]; text: string; url: string; source: string };

/**
 * Medaglie-ciondolo d'oro del Giubileo del 2000 (retro con il logo smaltato «Iubilaeum A.D. 2000»): dati del modello
 * ancora a listino da un gioielliere, letti il 22/12/2026. Sono i dati del modello da 18 mm: un esemplare più grande pesa di più.
 */
const JUBILEE_2000: KnownMedal = {
  name: "Medaglia del Giubileo 2000, oro 18 carati",
  metal: "oro",
  weight: 4.8,
  fineness: 750,
  rows: [
    ["Tipo", "medaglia-ciondolo commemorativa"],
    ["Metallo", "oro giallo 750‰ (18 carati)"],
    ["Peso", "4,80 g nel modello da 18 mm"],
    ["Diametro", "18 mm"],
    ["Retro", "logo del Giubileo smaltato, «Iubilaeum A.D. 2000»"],
  ],
  text: "Sono i dati del modello ancora in vendita, non una misura dei tuoi pezzi: se una medaglia è più grande pesa di più. Pesala e correggi il peso in Modifica; il punzone sul bordo conferma i millesimi.",
  url: "https://www.cicala.it/en/joannes-paulus-ii-medal-in-18kt-yellow-gold",
  source: "Cicala gioielli",
};

/** Il soggetto è quello di una medaglia papale del Cinquecento, schedata dai Beni culturali della Lombardia (letta il 22/12/2026). */
const VILLA_GIULIA: KnownMedal = {
  name: "Medaglia con Villa Giulia",
  metal: null,
  weight: null,
  fineness: null,
  rows: [
    ["Tipo", "medaglia commemorativa in bronzo"],
    ["Soggetto", "Villa Giulia a Roma, con la scritta «Fons Virginis Villae Iuliae»"],
    ["Modello", "rovescio della medaglia di papa Giulio III, di Gianfederico Bonzagni"],
  ],
  text: "La scheda descrive la medaglia antica da cui viene il disegno, non il tuo esemplare moderno. Il bronzo non ha un valore di metallo: vale quanto un collezionista la paga. Nei negozi che riesco a leggere (MA-Shops, Numismatica Varesina) oggi non ci sono annunci, quindi non metto un prezzo: se lo conosci, scrivilo in Modifica.",
  url: "https://www.lombardiabeniculturali.it/opere-arte/schede/F0100-00121/",
  source: "Lombardia Beni Culturali",
};

export function knownMedal(title: string, descriptions: string[]): KnownMedal | null {
  const text = [title, ...descriptions].join(" ");
  if (descriptions.some((item) => searchable(item))) return null;
  if (/villa\s+giulia|villae\s+i[uv]liae/i.test(text) && /medagli/i.test(text)) return VILLA_GIULIA;
  return /giubileo|iubilaeum|jubil/i.test(text) && /\b2000\b/.test(text) ? JUBILEE_2000 : null;
}

/**
 * Quello che il nome stesso dice di un pezzo di metallo: «lingotto argento 50 g», «medaglia oro 750 4,8 gr».
 * Il titolo è quello scritto, oppure 999 per un lingotto (è il titolo consueto dei lingotti; il punzone lo conferma).
 */
export function metalHint(text: string): { metal: "oro" | "argento" | "bronzo" | null; weight: number | null; fineness: number | null; ingot: boolean } {
  const metal = /\b(argento|silver|ag)\b/i.test(text) ? "argento" : /\b(oro|gold|au)\b/i.test(text) ? "oro" : /\b(bronzo|bronzea|bronze)\b/i.test(text) ? "bronzo" : null;
  const grams = text.match(/(\d+(?:[.,]\d+)?)\s*(?:g|gr|grammi)\b/i);
  const ounce = /\b(1\s*oz|un'?oncia|1\s*oncia)\b/i.test(text);
  const fine = text.match(/\b(999|986|958|925|917|900|835|800|750|585|375)\b/);
  const ingot = /lingott/i.test(text);
  const weight = grams ? Number(grams[1].replace(",", ".")) : ounce ? 31.1 : null;
  return { metal, weight: weight != null && weight > 0 && weight < 5000 ? weight : null, fineness: fine ? Number(fine[1]) : ingot && metal && metal !== "bronzo" ? 999 : null, ingot };
}

/** Riempie metallo, peso e titolo dal nome del pezzo e del cofanetto, solo dove mancano. */
export function fillHint<T extends { description: string; metal: MetalKind; weight: number | null; fineness: number | null }>(piece: T, title: string): T {
  if (searchable(piece.description)) return piece;
  const hint = metalHint(`${piece.description} ${title}`);
  const metal = piece.metal === "altro" && hint.metal ? hint.metal : piece.metal;
  const weight = piece.weight ?? hint.weight;
  const fineness = piece.fineness ?? hint.fineness;
  return metal === piece.metal && weight === piece.weight && fineness === piece.fineness ? piece : { ...piece, metal, weight, fineness };
}

/** Che cos'è un cofanetto fatto di pezzi sciolti, dal suo nome e da quello dei pezzi: lingotto, medaglia o moneta. Null se non si capisce. */
/** Il nome dice che è una confezione di zecca (serie proof, divisionale, coincard, rotolino, folder): non è un pezzo sciolto. */
export function setKindFromTitle(title: string): "proof" | "divisionale" | "coincard" | "rotolino" | "folder" | null {
  if (/\bproof\b|fondo\s+specchio|\bbe\b\s+set/i.test(title)) return "proof";
  if (/divisional|\bkms\b|serie\s+(annuale|zecca|completa)|\bbu\s+set\b/i.test(title)) return "divisionale";
  if (/coin\s?card/i.test(title)) return "coincard";
  if (/rotolin/i.test(title)) return "rotolino";
  if (/\bfolder\b/i.test(title)) return "folder";
  return null;
}

export function guessLooseKind(title: string, descriptions: string[]): "moneta" | "medaglia" | "lingotto" | null {
  if (setKindFromTitle(title)) return null;
  const text = [title, ...descriptions].join(" ");
  if (/lingott/i.test(text)) return "lingotto";
  if (/medagli|ciondolo/i.test(text)) return "medaglia";
  if (descriptions.length === 0) return null;
  if (descriptions.every((item) => searchable(item))) return new Set(descriptions.map((item) => item.replace(/\b(1[5-9]|20)\d\d\b/g, "").trim().toLowerCase())).size === 1 ? "moneta" : null;
  return descriptions.every((item) => !searchable(item)) && !searchable(title) ? "medaglia" : null;
}
