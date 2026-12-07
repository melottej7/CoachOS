'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import {
  CATALOG_EXERCISES, EXERCISE_EQUIPMENT_LABELS, EXERCISE_LEVEL_LABELS, foldText, MUSCLE_LABELS, MUSCLE_SHORT, MUSCLES, type CatalogExercise, type Muscle,
} from '@coachos/domain';
import { mutate, newKey } from '@/components/api-client';
import { Banner, Button, Checkbox, Disclosure, Heading, Stack, Text } from '@/design';
import { ExerciseThumb } from '@/views/shared/exercise-thumb';
import { MachineSteps } from '@/views/athlete/exercise-howto';
import s from './machine-catalog.module.css';

/**
 * D-209 · Catalogue CoachOS hors machines : exercices de départ, gainage et poids du corps qui ne sont pas encore dans
 * la bibliothèque du coach. Il coche ceux qu’il veut ; consignes et conseils de position viennent avec, modifiables ensuite.
 * Même recherche et mêmes pastilles que la page (D-204) ; replié tant qu’il ne cherche rien.
 */
export function BodyCatalog({ wid, have, haveNames, q, muscle = null, collapsed = false }: {
  wid: string; have: string[]; haveNames: string[]; q: string; muscle?: Muscle | null; collapsed?: boolean;
}) {
  const router = useRouter();
  const [unfolded, setUnfolded] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const missing = useMemo(() => {
    const keys = new Set(have);
    const names = new Set(haveNames.map(foldText));
    return CATALOG_EXERCISES.filter((e) => !keys.has(e.key) && !names.has(foldText(e.name)));
  }, [have, haveNames]);
  // Sans accents ni majuscules, chaque mot dans n’importe quel ordre ; muscles, matériel et synonymes compris.
  const words = foldText(q).split(/\s+/).filter(Boolean);
  const match = (e: CatalogExercise) => {
    if (muscle && e.muscle !== muscle) return false;
    const hay = foldText(`${e.name} ${e.muscles} ${MUSCLE_LABELS[e.muscle]} ${MUSCLE_SHORT[e.muscle]} ${e.equipment.map((x) => EXERCISE_EQUIPMENT_LABELS[x]).join(' ')} ${e.also ?? ''}`);
    return words.every((w) => hay.includes(w));
  };
  const shown = missing.filter(match);
  const folded = collapsed && !unfolded;
  if (!missing.length || (words.length && !shown.length)) return null;

  async function add() {
    setBusy(true);
    const r = await mutate<{ added: number; skipped: number }>('POST', `/api/v1/workspaces/${wid}/exercises/machines`, { keys: picked }, newKey());
    setBusy(false);
    if (!r.ok) { setNote({ ok: false, text: 'Ajout impossible. Réessaie.' }); return; }
    setNote({ ok: true, text: `${r.data.added} exercice${r.data.added > 1 ? 's' : ''} ajouté${r.data.added > 1 ? 's' : ''} à ta bibliothèque, avec leur fiche complète.` });
    setPicked([]);
    router.refresh();
  }

  return (
    <section aria-labelledby="catalogue" className={s.wrap}>
      <Stack gap={4}>
        <Stack gap={1}>
          <Heading level={2} size={3} id="catalogue">Poids du corps, haltères et barre</Heading>
          <Text muted>{missing.length} exercices CoachOS pas encore dans ta bibliothèque (planches, pompes, squat barre, soulevé de terre…). Chacun arrive avec sa fiche complète : le mouvement étape par étape, la position, les erreurs fréquentes et une version plus facile ou plus difficile. Coche ceux dont tes élèves ont besoin.</Text>
        </Stack>
        {note ? <Banner tone={note.ok ? 'success' : 'danger'}>{note.text}</Banner> : null}
        {folded ? (
          <span><Button icon="chevronDown" onClick={() => setUnfolded(true)}>Voir les {missing.length} exercices</Button></span>
        ) : (
          MUSCLES.map((m) => {
            const group = shown.filter((e) => e.muscle === m);
            if (!group.length) return null;
            return (
              <Stack gap={2} key={m}>
                <Text strong>{MUSCLE_LABELS[m]}</Text>
                <ul className={s.exercises}>
                  {group.map((e) => (
                    <li key={e.key} className={s.ex}>
                      <span className={s.exHead}>
                        <ExerciseThumb motionKey={e.key} muscle={e.muscle} size="sm" />
                        <Checkbox id={`bc-${e.key}`} checked={picked.includes(e.key)} label={e.name}
                          hint={`${e.muscles} · ${EXERCISE_LEVEL_LABELS[e.level]}`}
                          onChange={(v) => setPicked((p) => (v ? [...p, e.key] : p.filter((x) => x !== e.key)))} />
                      </span>
                      <Disclosure summary="Voir la fiche">
                        <MachineSteps coach exercise={{ starterKey: e.key, instructions: e.instructions }} />
                      </Disclosure>
                    </li>
                  ))}
                </ul>
              </Stack>
            );
          })
        )}
        {picked.length ? (
          <div className={s.bar}>
            <Button variant="primary" icon="plus" loading={busy} onClick={() => void add()}>Ajouter {picked.length} exercice{picked.length > 1 ? 's' : ''}</Button>
          </div>
        ) : null}
      </Stack>
    </section>
  );
}
