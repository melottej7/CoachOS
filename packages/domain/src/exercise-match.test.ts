import { describe, expect, it } from 'vitest';
import { catalogToShelve, linkExercisesToMine, matchExercise } from './exercise-match';
import { parseNotation } from './notation';
import type { Block } from './structure';

const mine = [
  { id: 'p1', name: 'Ma presse', starterKey: 'presse-a-cuisses' },
  { id: 'pl', name: 'Planche' },
  { id: 'lc1', name: 'Leg curl assis' },
  { id: 'lc2', name: 'Leg curl allongé' },
];

describe('exercice écrit en texte → exercice du coach ou du catalogue (audit d’usage, T4)', () => {
  it('retrouve l’exercice du coach par son nom, sans accents ni majuscules, au singulier comme au pluriel', () => {
    expect(matchExercise('planche', mine).mine?.id).toBe('pl');
    expect(matchExercise('PLANCHES', mine).mine?.id).toBe('pl');
  });
  it('retrouve l’exercice du coach par la clé du catalogue, et par un synonyme usuel', () => {
    expect(matchExercise('Presse à cuisses', mine).mine?.id).toBe('p1');
    expect(matchExercise('presse', mine).mine?.id).toBe('p1');
    expect(matchExercise('leg press', mine).mine?.id).toBe('p1');
  });
  it('ne devine pas entre deux débuts de nom possibles', () => {
    expect(matchExercise('leg curl', mine)).toEqual({});
  });
  it('renvoie l’exercice du catalogue quand le coach ne l’a pas encore', () => {
    const m = matchExercise('tirage vertical', mine);
    expect(m.mine).toBeUndefined();
    expect(m.catalog?.name).toBe('Tirage vertical');
    expect(matchExercise('tirage', mine).catalog?.name).toBe('Tirage vertical');
    expect(matchExercise('pompes', mine).catalog?.name).toBe('Pompes');
  });
  it('ignore un nom inconnu', () => {
    expect(matchExercise('truc bizarre', mine)).toEqual({});
  });
  it('relie une séance écrite et liste ce qui reste à ranger, sans doublon', () => {
    const blocks = parseNotation("4×10 presse 60kg R2' + 3×12 tirage vertical 40kg R1'30 + 3×(30\" planche + repos 30\") + 2×10 tirage R1'", 'strength').blocks as Block[];
    const linked = linkExercisesToMine(blocks, mine);
    const names = JSON.stringify(linked);
    expect(names).toContain('"id":"p1","name":"Ma presse"');
    expect(names).toContain('"id":"pl","name":"Planche"');
    const shelve = catalogToShelve(linked, mine);
    expect(shelve.map((x) => x.name)).toEqual(['Tirage vertical']);
    expect(shelve[0]!.muscle).toBe('pull');
  });
});
