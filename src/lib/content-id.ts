/** `de-2008-1@F` è la variante F. Senza @ è la moneta intera. */
export function contentId(raw: string): { id: string; mint: string | null } {
  const at = raw.lastIndexOf("@");
  if (at <= 0) return { id: raw, mint: null };
  const mint = raw.slice(at + 1);
  if (!mint) return { id: raw, mint: null };
  return { id: raw.slice(0, at), mint };
}

export function withMint(id: string, mint: string | null): string {
  return mint ? `${id}@${mint}` : id;
}
