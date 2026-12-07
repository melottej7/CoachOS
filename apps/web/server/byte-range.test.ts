import { describe, expect, it } from 'vitest';
import { byteRange } from './byte-range';

describe('plage d’octets d’un média (D-273)', () => {
  it('lit la sonde de Safari, une plage ouverte, une fin de fichier, et borne la fin', () => {
    expect(byteRange('bytes=0-1', 1000)).toEqual({ start: 0, end: 1 });
    expect(byteRange('bytes=200-', 1000)).toEqual({ start: 200, end: 999 });
    expect(byteRange('bytes=-100', 1000)).toEqual({ start: 900, end: 999 });
    expect(byteRange('bytes=0-5000', 1000)).toEqual({ start: 0, end: 999 });
  });
  it('sans en-tête ou en-tête illisible : tout le fichier ; hors du fichier : invalide', () => {
    expect(byteRange(null, 1000)).toBeNull();
    expect(byteRange('bytes=0-1,5-9', 1000)).toBeNull();
    expect(byteRange('items=0-1', 1000)).toBeNull();
    expect(byteRange('bytes=1000-', 1000)).toBe('invalid');
    expect(byteRange('bytes=5-2', 1000)).toBe('invalid');
    expect(byteRange('bytes=-0', 1000)).toBe('invalid');
  });
});
