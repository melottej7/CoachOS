/**
 * D-273 · Plage d’octets d’une requête média (« Range: bytes=0-1 »). Safari, sur iPhone et sur Mac, commence toute
 * lecture audio par cette requête et attend une réponse 206 : sans elle, il ne lit pas le fichier.
 * Rend la plage à servir, `null` sans en-tête (ou en-tête qu’on ne sait pas lire : tout le fichier), ou « invalid » (416).
 */
export function byteRange(header: string | null, size: number): { start: number; end: number } | null | 'invalid' {
  if (!header) return null;
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m || (m[1] === '' && m[2] === '')) return null;
  if (size <= 0) return 'invalid';
  if (m[1] === '') {
    // « bytes=-500 » : les 500 derniers octets.
    const n = Number(m[2]);
    if (!n) return 'invalid';
    return { start: Math.max(0, size - n), end: size - 1 };
  }
  const start = Number(m[1]);
  const end = m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1);
  if (start >= size || start > end) return 'invalid';
  return { start, end };
}
