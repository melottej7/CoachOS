import { describe, expect, it } from 'vitest';
import { cleanTitle, dropAction, moveItem, otherDays } from './rearrange';

describe('ranger d’un geste (D-221)', () => {
  it('déplace un exercice vers le haut, le bas, aux extrémités, sans toucher à la liste d’origine', () => {
    const l = ['a', 'b', 'c', 'd'];
    expect(moveItem(l, 0, 2)).toEqual(['b', 'c', 'a', 'd']);
    expect(moveItem(l, 3, 0)).toEqual(['d', 'a', 'b', 'c']);
    expect(moveItem(l, 1, 2)).toEqual(['a', 'c', 'b', 'd']);
    expect(moveItem(l, 2, 1)).toEqual(['a', 'c', 'b', 'd']);
    expect(l).toEqual(['a', 'b', 'c', 'd']);
  });

  it('hors limites ou même place : rien ne change', () => {
    const l = [1, 2, 3];
    expect(moveItem(l, 0, 0)).toEqual(l);
    expect(moveItem(l, -1, 1)).toEqual(l);
    expect(moveItem(l, 0, 3)).toEqual(l);
    expect(moveItem([], 0, 1)).toEqual([]);
  });

  it('renommer : espaces nettoyés, 120 caractères au plus ; vide ou identique : rien', () => {
    expect(cleanTitle('Fessiers', '  Fessiers   et  ischios ')).toBe('Fessiers et ischios');
    expect(cleanTitle('Fessiers', 'Fessiers ')).toBeNull();
    expect(cleanTitle('Fessiers', '   ')).toBeNull();
    expect(cleanTitle('x', 'a'.repeat(200))).toHaveLength(120);
  });

  it('lâcher une séance : déplacer, copier avec Option, copier une séance déjà faite, rien le même jour ou annulée', () => {
    const card = { localDate: '2026-12-01', canceled: false, done: false };
    expect(dropAction(card, '2026-12-03')).toBe('move');
    expect(dropAction(card, '2026-12-03', true)).toBe('copy');
    expect(dropAction({ ...card, done: true }, '2026-12-03')).toBe('copy');
    expect(dropAction(card, '2026-12-01')).toBe('none');
    expect(dropAction({ ...card, canceled: true }, '2026-12-03')).toBe('none');
  });

  it('« Déplacer au… » propose les six autres jours de la semaine', () => {
    const days = ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'];
    expect(otherDays(days, '2026-12-01')).toEqual(['2026-11-30', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
  });
});
