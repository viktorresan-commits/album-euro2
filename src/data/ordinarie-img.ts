// Facce nazionali da 2 euro che hanno una foto. Le immagini vengono dal sito della Banca centrale europea
// (ecb.europa.eu, pagina delle monete da 2 euro), che ne consente l'uso citando la fonte.
const WITH_IMAGE = new Set<string>(["ord-ad-1", "ord-at-1", "ord-be-1", "ord-be-2", "ord-be-4", "ord-bg-1", "ord-cy-1", "ord-de-1", "ord-ee-1", "ord-es-1", "ord-es-2", "ord-es-3", "ord-fi-1", "ord-fr-1", "ord-fr-2", "ord-gr-1", "ord-hr-1", "ord-ie-1", "ord-it-1", "ord-lt-1", "ord-lu-1", "ord-lu-2", "ord-va-6", "ord-lv-1", "ord-mc-1", "ord-mc-2", "ord-mc-3", "ord-mt-1", "ord-nl-1", "ord-nl-2", "ord-pt-1", "ord-si-1", "ord-sk-1", "ord-sm-1", "ord-sm-2", "ord-va-1", "ord-va-2", "ord-va-3", "ord-va-4", "ord-va-5"]);

/** Foto del dritto di una moneta ordinaria, dal suo id (`ord-it-1-2005`) o da quello della faccia (`ord-it-1`). */
export function ordinaryImg(id: string, small = false): string | null {
  const face = id.replace(/^(ord-[a-z]{2}-\d+)-\d{4}$/, "$1");
  return WITH_IMAGE.has(face) ? `/coins/${small ? "sm/" : ""}${face}.webp` : null;
}

/**
 * Lato comune di una moneta ordinaria con gli stessi toni della foto del suo dritto: le foto della BCE vengono da
 * zecche diverse, e accanto a un lato comune unico sembravano due monete diverse. Stessa incisione, solo toni allineati.
 */
export function ordinaryBack(id: string, oldMap: boolean, small = false): string | null {
  const face = id.replace(/^(ord-[a-z]{2}-\d+)-\d{4}$/, "$1");
  return WITH_IMAGE.has(face) ? `/coins/${small ? "sm/" : ""}${face}-b${oldMap ? "02" : "07"}.webp` : null;
}
