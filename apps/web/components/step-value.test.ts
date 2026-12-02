import { describe, expect, it } from 'vitest';
import { stepped } from './step-value';

describe('boutons − et + des champs (D-231)', () => {
  it('avance et recule d’un cran', () => {
    expect(stepped(4, 1, 1, 1, 40)).toBe(5);
    expect(stepped(4, -1, 1, 1, 40)).toBe(3);
    expect(stepped(10.2, 1, 0.5, 0.5, 40)).toBe(10.5);
    expect(stepped(203, -1, 5, 1, 2500)).toBe(200);
  });
  it('une valeur entre deux crans se cale sur le cran voisin', () => {
    expect(stepped(12.5, 1, 1, 0.5, 500)).toBe(13);
    expect(stepped(12.5, -1, 1, 0.5, 500)).toBe(12);
  });
  it('reste dans les bornes', () => {
    expect(stepped(1, -1, 1, 0.5, 500)).toBe(0.5);
    expect(stepped(0.5, 1, 1, 0.5, 500)).toBe(1);
    expect(stepped(40, 1, 1, 1, 40)).toBe(40);
    expect(stepped(-10, -1, 0.5, -10, 40)).toBe(-10);
  });
});
