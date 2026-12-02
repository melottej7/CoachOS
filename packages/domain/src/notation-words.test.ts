import { describe, expect, it } from 'vitest';
import { checkDictation } from './ai-dictation';
import { AI_PROGRAM_SYSTEM_PROMPT, checkProgramDraft, type ProgramDraft } from './ai-program';
import { AI_DICTATION_SYSTEM_PROMPT } from './ai-dictation';
import { effortToZones, parseNotation, toNotation, writesInWords } from './notation';
import { ZONE_WORDS, ZONES, type Block, type Step } from './structure';
import { sessionView } from './session-view';
import type { Sport } from './sports';

const read = (t: string, sport: Sport = 'running') => {
  const r = parseNotation(t, sport);
  expect([t, r.errors]).toEqual([t, []]);
  return r.blocks;
};
const steps = (bs: Block[]): Step[] => bs.flatMap((b) => (b.type === 'repeat' ? steps(b.steps) : [b]));

describe('séances écrites sans RPE (D-233)', () => {
  it('chaque mot vaut sa zone, dans tous les sports d’endurance, et se réécrit à l’identique', () => {
    expect(new Set(Object.values(ZONE_WORDS)).size).toBe(7);
    for (const sport of ['running', 'trail', 'cycling', 'swimming'] as Sport[]) {
      for (const z of ZONES) {
        const w = read(`10' ${ZONE_WORDS[z]}`, sport);
        expect(w).toEqual(read(`10' Z${z}`, sport));
        expect(toNotation(w, sport)).toBe(`10' Z${z}`);
        expect(toNotation(w, sport, { words: true })).toBe(`10' ${ZONE_WORDS[z]}`);
      }
    }
    expect(steps(read("5×(15\" vite et relâché + R1')"))[0]!.intensity).toEqual({ kind: 'zone', zone: 7 });
    expect(steps(read("3×(2' dure + R2')"))[0]!.intensity).toEqual({ kind: 'zone', zone: 5 });
  });

  it('la séance du fondateur : zones ou mots, la même séance', () => {
    const z = "échauffement 10' Z1 + 6×(1' Z4 + R1' marche) + calme 8' Z1";
    const w = "échauffement 10' très facile + 6×(1' soutenu + R1' marche) + calme 8' très facile";
    expect(read(w)).toEqual(read(z));
    // Échauffement et retour au calme se déduisent : le texte rendu est plus court et se relit pareil.
    expect(toNotation(read(z), 'running')).toBe("10' Z1 + 6×(1' Z4 + R1' marche) + 8' Z1");
    expect(toNotation(read(z), 'running', { words: true })).toBe("10' très facile + 6×(1' soutenu + R1' marche) + 8' très facile");
    for (const words of [false, true]) expect(read(toNotation(read(z), 'running', { words }))).toEqual(read(z));
  });

  it('« marche » et « trot » se lisent sans guillemets, avant ou après la durée', () => {
    const quoted = read("6×(1' Z4 + R1' « marche »)");
    for (const t of ["6×(1' Z4 + R1' marche)", "6×(1' Z4 + 1' marche)", "6×(1' Z4 + marche 1')", "6×(1' Z4 + récup 1' marche)"]) expect([t, read(t)]).toEqual([t, quoted]);
    expect(steps(read("4×(400m Z5 + R200m trot)"))[1]).toMatchObject({ phase: 'recovery', note: 'trot' });
    expect(steps(read("4×(400m Z5 + 2' trot)"))[1]).toMatchObject({ phase: 'recovery', note: 'trot' });
    expect(steps(read("3×(2' Z5 + R2' en trottinant)"))[1]).toMatchObject({ note: 'en trottinant' });
    // « marche facile » garde sa consigne : la marche n’est pas une zone de course.
    expect(steps(read("5' marche facile"))[0]).toMatchObject({ intensity: { kind: 'none' }, note: 'marche facile' });
    expect(steps(read("10' marche + 8×(1' Z2 + R1'30 marche)"))[0]).toMatchObject({ phase: 'warmup', note: 'marche' });
    // Autre mot inconnu : toujours signalé, jamais perdu.
    expect(parseNotation("6×(1' Z4 + R1' danse)", 'running').errors).toHaveLength(1);
    // En salle, la marche reste le tapis.
    expect(steps(read("10' marche + 3×10 squat 40kg R1'30", 'strength'))[0]!.cardio?.machine).toBe('treadmill');
  });

  it('l’élève lit la marche, l’effort et les consignes d’une répétition', () => {
    const row = (t: string) => sessionView(read(t), 'running').rows[0]!;
    expect(row("6×(1' soutenu + R1' marche)")).toMatchObject({ title: '6 × 1 min', detail: 'récupération 1 min · marche' });
    expect(row("6×(1' Z4 « épaules basses » + R1')").detail).toBe('épaules basses · récupération 1 min');
    expect(row("6×(1' effort 6/10 + R1' Z1)").detail).toBe('Effort 6/10 · récupération 1 min en Z1');
    expect(row("6×(1' Z4 + R1')").detail).toBe('récupération 1 min');
  });

  it('effort sur 10 : écrit « effort 7/10 », l’ancien RPE reste lu ; distances et durées ne sont pas des efforts', () => {
    for (const t of ["4×10 presse effort 7/10 R2'", "4×10 presse effort 7 R2'", "4×10 presse RPE7 R2'"]) expect(read(t, 'strength')).toEqual(read("4×10 presse RPE7 R2'", 'strength'));
    expect(toNotation(read("4×10 presse RPE7 R2'", 'strength'), 'strength')).toBe("4×(10 Presse effort 7/10 + R2')");
    expect(toNotation(read("10' vélo RPE3 + 3×10 squat RPE6-7 R1'", 'strength'), 'strength')).toBe("10' Vélo d’appartement effort 3/10 + 3×(10 Squat effort 6-7/10 + R1')");
    const gym = "10' Vélo d’appartement effort 3/10 + 3×(10 Squat effort 6-7/10 + R1')";
    expect(toNotation(read(gym, 'strength'), 'strength')).toBe(gym);
    expect(steps(read("5' effort 10/10"))[0]!.intensity).toEqual({ kind: 'rpe', min: 10, max: null });
    // « effort 5' Z4 » : le mot en tête reste la phase ; « effort 10 km » n’est pas un effort sur 10.
    expect(steps(read("effort 5' Z4"))[0]).toMatchObject({ phase: 'work', intensity: { kind: 'zone', zone: 4 } });
    for (const t of ["8' effort 10 km", "8' effort 10-12 km", "8' effort 12"]) expect(parseNotation(t, 'running').blocks.flatMap((b) => steps([b])).some((s) => s.intensity.kind === 'rpe')).toBe(false);
    expect(toNotation(parseNotation("8' Z1 + 4×(10 squats 20kg RPE8 + repos 1'30)", 'strength').blocks, 'strength')).not.toMatch(/RPE/);
    // Les mots des zones ne touchent pas un nom d’exercice.
    expect(steps(read("3×10 Développé facile R1'", 'strength'))[0]!.exercise?.name).toBe('Développé facile');
  });

  it('l’IA : consignes sans RPE, texte rendu selon le niveau, effort changé en zone en endurance seulement', () => {
    expect(AI_PROGRAM_SYSTEM_PROMPT).not.toMatch(/RPE\s*\d/);
    expect(AI_DICTATION_SYSTEM_PROMPT).not.toMatch(/RPE\s*\d/);
    expect([writesInWords('beginner'), writesInWords('intermediate'), writesInWords('competitive'), writesInWords(null)]).toEqual([true, false, false, false]);
    // Le brouillon de la capture du fondateur, tel que l’IA l’avait écrit.
    const draft: ProgramDraft = { status: 'ready', intention: '', remarque: '', semaines: [{ numero: 1, intention: '', seances: [
      { jour: 4, sport: 'running', titre: 'Fractionné court', lignes: ["échauffement 10' RPE3", "6×(1' RPE6 + R1' marche)", "calme 8' RPE2"] },
      { jour: 6, sport: 'strength', titre: 'Force', lignes: ["échauffement 10' vélo RPE3", "3×10 squats RPE7 R1'30"] },
    ] }] };
    const of = (words: boolean) => checkProgramDraft(draft, '2026-12-07', 1, { words }).weeks[0]!.sessions;
    expect(of(false).map((s) => s.ok)).toEqual([true, true]);
    expect(of(false)[0]!.notation).toBe("10' Z2 + 6×(1' Z4 + R1' marche) + 8' Z1");
    expect(of(true)[0]!.notation).toBe("10' facile + 6×(1' soutenu + R1' marche) + 8' très facile");
    expect(of(false)[0]!.minutes).toBe(30);
    for (const w of [false, true]) {
      const s = of(w)[0]!;
      expect(parseNotation(s.notation, 'running').blocks).toEqual(s.blocks);
      expect(s.notation).not.toMatch(/RPE|effort/);
    }
    // En dictée, un effort sur 10 dit par le coach reste le sien.
    expect(checkDictation(["20' RPE6"], 'running').notation).toBe("20' effort 6/10");
    expect(effortToZones(read("3×10 squats RPE7 R1'", 'strength'), 'strength')).toEqual(read("3×10 squats RPE7 R1'", 'strength'));
  });
});
