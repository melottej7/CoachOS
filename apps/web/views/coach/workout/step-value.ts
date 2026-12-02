/** D-231 · Le cran suivant ou précédent, calé sur le pas (12,5 → 13 ou 12 par pas de 1), dans les bornes. */
export function stepped(value: number, dir: 1 | -1, step: number, min: number, max: number): number {
  const at = Math.round((value / step) * 1000) / 1000;
  const next = Math.round((dir > 0 ? Math.floor(at) + 1 : Math.ceil(at) - 1) * step * 100) / 100;
  return Math.min(max, Math.max(min, next));
}
