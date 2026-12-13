'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { formatWeekRange, publishedSeenText, weekStart, pendingByWeek, pendingCountLabel, pendingShortLabel, pendingSpanLabel, shortDay } from '@coachos/domain';
import type { DraftToPublish } from '@/server/repo/coach';
import { useIntent, type IntentError } from '@/components/use-intent';
import { Banner, Button, Card, Cluster, Stack, Text } from '@/design';
import s from './calendar.module.css';

const errText = (e: IntentError | null) => (e ? (e.kind === 'error' ? (e.fields[0]?.rule ?? e.message) : 'Connexion perdue. Réessaie.') : null);
const seances = (n: number) => `${n} séance${n > 1 ? 's' : ''}`;
const note = (d: DraftToPublish) => (d.canceled ? ' (annulation)' : d.changed ? ' (modification d’une séance déjà publiée)' : '');

/**
 * D-269 · Publier les brouillons d’un élève, là où le coach regarde (fiche et calendrier) : la semaine affichée, ou tout
 * le programme à partir de cette semaine. Toujours après une confirmation qui dit combien, pour qui et sur quelles dates ;
 * l’élève est prévenu une seule fois par lot. Une séance seule se publie depuis son menu « ⋯ » (WeekGrid).
 */
export function PublishDrafts({ wid, athleteId, first, week, program, programCapped = false, joined = true }: {
  wid: string; athleteId: string; first: string;
  /** Audit UX : l’élève n’a pas encore rejoint l’espace, ses séances l’attendront. */
  joined?: boolean;
  /** Ce qui attend dans la semaine affichée. */
  week: DraftToPublish[];
  /** Ce qui attend à partir de la semaine en cours (tout le programme). */
  program: DraftToPublish[];
  /** Plus de séances que ce qu’un lot accepte : le reste partira au lot suivant. */
  programCapped?: boolean;
}) {
  const router = useRouter();
  const publish = useIntent<{ items: unknown[] }>();
  const [mode, setMode] = useState<'week' | 'program' | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const weekIds = new Set(week.map((d) => d.id));
  // « Tout le programme » n’a de sens que s’il va au-delà de la semaine affichée.
  const showProgram = program.some((d) => !weekIds.has(d.id));
  if (!week.length && !showProgram && !done) return null;

  const chosen = mode === 'program' ? program : week;
  const toggle = (m: 'week' | 'program') => { setDone(null); publish.setError(null); setMode((cur) => (cur === m ? null : m)); };

  async function doPublish() {
    const list = chosen;
    const r = await publish.run('POST', `/api/v1/workspaces/${wid}/athletes/${athleteId}/publications`, { changes: list.map((d) => ({ id: d.id, revision: d.revision })) });
    if (r) {
      setDone(`${seances(list.length)} publiée${list.length > 1 ? 's' : ''} : ${publishedSeenText(first, list.length, joined)}${joined ? ' (une seule notification)' : ''}.`);
      setMode(null);
    }
    // Réussi ou refusé (une séance a changé entre-temps), la page se remet à jour : la liste suivante est juste.
    router.refresh();
  }

  return (
    <div className={s.publish} data-testid="publier-brouillons">
      <Cluster gap={2}>
        {week.length ? (
          <Button variant="primary" icon="send" className={s.publishButton} aria-expanded={mode === 'week'} onClick={() => toggle('week')}>
            {/* Audit UX du 13 décembre : la semaine nommée, pour ne pas publier une autre que celle qu’on regarde. */}
            Publier la semaine du {formatWeekRange(weekStart(week[0]!.localDate))} ({pendingShortLabel(week)})
          </Button>
        ) : null}
        {showProgram ? (
          <Button variant={week.length ? 'secondary' : 'primary'} icon="send" className={s.publishButton} aria-expanded={mode === 'program'} onClick={() => toggle('program')}>
            Publier tout le programme ({pendingShortLabel(program)})
          </Button>
        ) : null}
      </Cluster>
      {done ? <Banner tone="success">{done}</Banner> : null}

      {mode ? (
        <Card pad={5}>
          <Stack gap={4}>
            <Stack gap={1}>
              <Text strong>Publier {seances(chosen.length)} pour {first}, {pendingSpanLabel(chosen)}</Text>
              {chosen.some((d) => d.changed) ? <Text size="sm">Soit {pendingCountLabel(chosen)}.</Text> : null}
              <Text size="sm" muted>{first} {chosen.length > 1 ? 'les' : 'la'} voit tout de suite dans son programme, avec une seule notification. Tu pourras encore {chosen.length > 1 ? 'les modifier ou les annuler' : 'la modifier ou l’annuler'}.</Text>
            </Stack>
            {mode === 'week' ? (
              <ul className={s.panelList}>
                {chosen.map((d) => <li key={d.id}><Text size="sm">{shortDay(d.localDate)} · {d.title}{note(d)}</Text></li>)}
              </ul>
            ) : (
              <ul className={`${s.panelList} ${s.publishWeeks}`}>
                {pendingByWeek(chosen).map((w) => (
                  <li key={w.monday}>
                    <Text size="sm"><strong>{formatWeekRange(w.monday)}</strong> · {seances(w.items.length)}</Text>
                    <Text size="sm" muted>{w.items.map((d) => `${d.title}${note(d)}`).join(' · ')}</Text>
                  </li>
                ))}
              </ul>
            )}
            {mode === 'program' && programCapped ? <Text size="sm" muted>Les séances suivantes partiront au prochain envoi.</Text> : null}
            {errText(publish.error) ? <Text size="sm" tone="danger" role="alert">{errText(publish.error)}</Text> : null}
            <Cluster gap={2}>
              <Button variant="primary" loading={publish.pending} onClick={() => void doPublish()}>Publier {seances(chosen.length)}</Button>
              <Button variant="ghost" onClick={() => setMode(null)}>Annuler</Button>
            </Cluster>
          </Stack>
        </Card>
      ) : null}
    </div>
  );
}
