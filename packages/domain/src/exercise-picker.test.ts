import { describe, expect, it } from 'vitest';
import { exactPickerItem, favoritesFirst, foldText, pickerItems, pickerMuscles, pushRecentExercises, recentPickerItems, searchPicker, type PickerExercise } from './exercise-picker';
import { MACHINE_EXERCISES } from './gym-machines';

const mine: PickerExercise[] = [
  { id: 'e2', name: 'Squat goblet', muscle: 'legs', equipment: ['kettlebell'] },
  { id: 'e1', name: 'Développé militaire', muscle: 'push', equipment: ['dumbbells'] },
  { id: 'e3', name: 'Rowing élastique', muscle: 'pull', equipment: ['bands'] },
  { id: 'e4', name: 'Bulgarian split squat', muscle: 'legs' },
];

describe('sélecteur d’exercices unique (D-199)', () => {
  it('liste les exercices du coach d’abord, puis les machines qu’il n’a pas encore', () => {
    const items = pickerItems(mine);
    expect(items.slice(0, 4).map((i) => i.name)).toEqual(['Bulgarian split squat', 'Développé militaire', 'Rowing élastique', 'Squat goblet']);
    expect(items.filter((i) => i.source === 'machine')).toHaveLength(MACHINE_EXERCISES.length);
    expect(items[0]).toMatchObject({ key: 'm:e4', id: 'e4', source: 'mine' });
  });

  it('ne propose pas deux fois une machine déjà dans la bibliothèque (par sa clé ou par son nom)', () => {
    const [a, b] = MACHINE_EXERCISES;
    const items = pickerItems([...mine, { id: 'e9', name: 'Renommée par le coach', muscle: a!.muscle, starterKey: a!.key }, { id: 'e8', name: b!.name.toUpperCase() }]);
    expect(items.filter((i) => i.source === 'machine')).toHaveLength(MACHINE_EXERCISES.length - 2);
    expect(items.some((i) => i.key === `k:${a!.key}` || i.key === `k:${b!.key}`)).toBe(false);
  });

  it('ne garde que les machines de la salle choisie', () => {
    const all = pickerItems([]).length;
    const basic = pickerItems([], 'basic-fit-be').length;
    expect(basic).toBeGreaterThan(0);
    expect(basic).toBeLessThan(all);
  });

  it('cherche sans accents, mots dans le désordre, par groupe, matériel ou machine', () => {
    const items = pickerItems(mine);
    expect(searchPicker(items, 'developpe')[0]!.name).toBe('Développé militaire');
    expect(searchPicker(items, 'elastique rowing').map((i) => i.name)).toContain('Rowing élastique');
    expect(searchPicker(items, 'kettlebell').filter((i) => i.source === 'mine').map((i) => i.name)).toEqual(['Squat goblet']);
    // D-209 : le catalogue CoachOS hors machines aussi, sans redonner un exercice que le coach a déjà (même nom).
    expect(searchPicker(items, 'kettlebell').filter((i) => i.source === 'catalog').map((i) => i.name)).toContain('Kettlebell swing');
    expect(searchPicker(items, 'leg press').length).toBeGreaterThan(0);
    expect(searchPicker(items, 'zzzz')).toEqual([]);
  });

  it('montre d’abord le nom qui commence par la recherche', () => {
    const names = searchPicker(pickerItems(mine), 'squ').map((i) => i.name);
    expect(names.indexOf('Squat goblet')).toBeLessThan(names.indexOf('Bulgarian split squat'));
  });

  it('filtre par groupe et ne propose que les groupes présents', () => {
    const items = pickerItems(mine);
    expect(searchPicker(items, '', 'pull').every((i) => i.muscle === 'pull')).toBe(true);
    expect(searchPicker(items, 'squat', 'legs').filter((i) => i.source === 'mine')).toHaveLength(2);
    expect(pickerMuscles(pickerItems([{ id: 'x', name: 'Planche', muscle: 'core' }]).filter((i) => i.source === 'mine'))).toEqual(['core']);
  });

  it('reconnaît un nom exact aux accents et majuscules près', () => {
    const items = pickerItems(mine);
    expect(exactPickerItem(items, ' developpe MILITAIRE ')?.id).toBe('e1');
    expect(exactPickerItem(items, 'developpe')).toBeNull();
    expect(exactPickerItem(items, '  ')).toBeNull();
  });

  it('favoris (D-203) : portés par les exercices du coach, jamais par une machine pas encore ajoutée ; en tête sans changer le reste', () => {
    const items = pickerItems([...mine, { id: 'e7', name: 'Tractions', muscle: 'pull', favorite: true }]);
    expect(items.filter((i) => i.favorite).map((i) => i.name)).toEqual(['Tractions']);
    expect(items.filter((i) => i.source === 'machine').some((i) => i.favorite)).toBe(false);
    const own = items.filter((i) => i.source === 'mine');
    expect(favoritesFirst(own).map((i) => i.name)).toEqual(['Tractions', 'Bulgarian split squat', 'Développé militaire', 'Rowing élastique', 'Squat goblet']);
  });

  it('tient les récents : le dernier touché en tête, sans doublon, bornés, et seulement ceux qui existent encore', () => {
    let r = pushRecentExercises([], ['Squat goblet', 'Rowing élastique']);
    expect(r).toEqual(['Rowing élastique', 'Squat goblet']);
    r = pushRecentExercises(r, ['squat GOBLET', 'Disparu']);
    expect(r.map(foldText)).toEqual(['disparu', 'squat goblet', 'rowing elastique']);
    expect(pushRecentExercises(Array.from({ length: 20 }, (_, k) => `Exo ${k}`), ['Nouveau'], 5)).toHaveLength(5);
    expect(recentPickerItems(pickerItems(mine), r).map((i) => i.name)).toEqual(['Squat goblet', 'Rowing élastique']);
    expect(recentPickerItems(pickerItems(mine), r, 1)).toHaveLength(1);
  });
});
