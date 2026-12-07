import { describe, expect, it } from 'vitest';
import { relativeWeekLabel } from './dates';
import { pendingByWeek, pendingCountLabel, pendingShortLabel, pendingSpanLabel } from './publish-batch';

// D-269 · Confirmation de publication : combien, quoi, quand.

const d = (localDate: string, changed = false) => ({ localDate, changed });

describe('publier des brouillons (D-269)', () => {
  it('compte les brouillons et les modifications', () => {
    expect(pendingCountLabel([d('2026-12-15')])).toBe('1 brouillon');
    expect(pendingCountLabel([d('2026-12-15'), d('2026-12-17'), d('2026-12-19'), d('2026-12-20')])).toBe('4 brouillons');
    expect(pendingCountLabel([d('2026-12-15'), d('2026-12-17', true)])).toBe('1 brouillon et 1 modification');
    expect(pendingCountLabel([d('2026-12-15', true), d('2026-12-17', true)])).toBe('2 modifications');
    // Bouton : court, tient sur un téléphone.
    expect(pendingShortLabel([d('2026-12-15'), d('2026-12-17')])).toBe('2 brouillons');
    expect(pendingShortLabel([d('2026-12-15'), d('2026-12-17', true)])).toBe('2 séances');
  });

  it('dit les dates, une ou de la première à la dernière', () => {
    expect(pendingSpanLabel([d('2026-12-17')])).toBe('le jeu. 17 déc.');
    expect(pendingSpanLabel([d('2026-12-20'), d('2026-12-15'), d('2026-12-17')])).toBe('du mar. 15 déc. au dim. 20 déc.');
    expect(pendingSpanLabel([])).toBe('');
  });

  it('regroupe par semaine, dans l’ordre des jours', () => {
    const weeks = pendingByWeek([d('2026-12-22'), d('2026-12-15'), d('2026-12-20'), d('2027-01-04')]);
    expect(weeks.map((w) => [w.monday, w.items.map((i) => i.localDate)])).toEqual([
      ['2026-12-14', ['2026-12-15', '2026-12-20']],
      ['2026-12-21', ['2026-12-22']],
      ['2027-01-04', ['2027-01-04']],
    ]);
  });

  it('situe la semaine affichée par rapport à aujourd’hui (le bouton n’est plus pris pour un titre)', () => {
    const today = '2026-12-07';
    expect(relativeWeekLabel('2026-12-07', today)).toBe('Cette semaine');
    expect(relativeWeekLabel('2026-12-14', today)).toBe('Semaine prochaine');
    expect(relativeWeekLabel('2026-12-28', today)).toBe('Dans 3 semaines');
    expect(relativeWeekLabel('2026-11-30', today)).toBe('Semaine dernière');
    expect(relativeWeekLabel('2026-11-16', today)).toBe('Il y a 3 semaines');
    expect(relativeWeekLabel('2027-03-29', '2027-03-24')).toBe('Semaine prochaine'); // passage à l’heure d’été
  });
});
