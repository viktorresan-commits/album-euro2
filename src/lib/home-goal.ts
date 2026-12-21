/** Il gruppo più vicino a essere completo, tra quelli iniziati e non finiti. A parità vince quello a cui mancano meno monete. */
export function nearestGoal(rows: { key: string; owned: number; all: number }[]): { key: string; owned: number; all: number } | null {
  let best: { key: string; owned: number; all: number } | null = null;
  for (const row of rows) {
    if (row.owned <= 0 || row.owned >= row.all) continue;
    const left = row.all - row.owned;
    const bestLeft = best ? best.all - best.owned : Infinity;
    if (left < bestLeft || (left === bestLeft && best && row.owned / row.all > best.owned / best.all)) best = row;
  }
  return best;
}
