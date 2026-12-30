'use client';

import { useKeptText } from '@/components/use-kept-text';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  adjustForChanges, applyFollowLog, asDone, CHANGE_LABELS, describeFollowChanges, DIFFICULTY_LABELS, effortWord, followExercises, followSequence, INTENT_LABELS, intentOfRpe,
  QUICK_CHANGES, QUICK_EFFORTS, QUICK_REASONS, quickFeedbackBody, strengthPlan, type Block, type Change, type Difficulty, type Intent, type ResultState,
} from '@coachos/domain';
import { Badge, Banner, Button, ChipChecks, Cluster, Field, Grid, Stack, Text, Textarea } from '@/design';
import { useIntent } from '@/components/use-intent';
import { readFollowChanges, readFollowLog } from './follow-store';
import q from './quick-feedback.module.css';

/**
 * Retour en 15 secondes (CE-C-03, D-039 ; refonte D-129) : Faite / En partie / Pas faite, puis le ressenti,
 * comparé à l’intention de la séance. « Pas faite » part après 5 s, avec « Annuler » (D-178). Le détail reste facultatif.
 * D-212 : « En partie » et « Pas faite » disent pourquoi en un toucher facultatif (et, en partie, ce qui a changé) ;
 * toucher une raison pendant le compte à rebours l’arrête : on envoie quand on a fini de choisir.
 */
const MISSED_DELAY = 5;
const REASON_OPTIONS = QUICK_REASONS.map((d) => ({ value: d, label: DIFFICULTY_LABELS[d] }));
const CHANGE_OPTIONS = QUICK_CHANGES.map((c) => ({ value: c, label: CHANGE_LABELS[c] }));

export function QuickFeedback({ wid, aid, sid, revision, intent, detailHref, when, intervals, main }: {
  wid: string; aid: string; sid: string; revision: number; intent: Intent | null; detailHref: string; when: string;
  /** D-208 : la séance, pour emporter les séries et les kilos notés pendant « Suivre » (sinon : faites comme prévu). */
  intervals?: Block[];
  /** « Faite » est le geste principal de l’écran (sauf si la séance se suit pas à pas). */
  main?: boolean;
}) {
  const router = useRouter();
  const [state, setState] = useState<ResultState | null>(null);
  const [sending, setSending] = useState<string | null>(null);
  // Décision 2026-12-09-gestes-instantanes : la réponse est confirmée dès l’accord du serveur, sans attendre la page relue.
  const [sent, setSent] = useState<ResultState | null>(null);
  const { run, pending, error } = useIntent<{ item: { id: string } }>();
  // D-178 · « Pas faite » : compte à rebours avant l’envoi, pour rattraper un mauvais toucher.
  const [missedIn, setMissedIn] = useState<number | null>(null);
  // D-212 : raisons et changements choisis ; « Pas faite » attend l’envoi dès qu’une raison est touchée.
  const [reasons, setReasons] = useState<Difficulty[]>([]);
  const [changes, setChanges] = useState<Change[]>([]);
  const [missedHold, setMissedHold] = useState(false);
  const pickMissedReasons = (v: Difficulty[]) => { setReasons(v); setMissedIn(null); setMissedHold(true); };
  const cancelMissed = () => { setMissedIn(null); setMissedHold(false); setReasons([]); };
  useEffect(() => {
    if (missedIn === null) return;
    if (missedIn === 0) { setMissedIn(null); void send('missed', null, 'missed'); return; }
    const t = setTimeout(() => setMissedIn((n) => (n === null ? null : n - 1)), 1000);
    return () => clearTimeout(t);
  }, [missedIn]);

  // D-208 : séries et kilos réels notés pendant « Suivre », machines changées en commentaire, comme le retour détaillé.
  function notedOnPhone(s: ResultState) {
    if (!intervals?.length || s === 'missed' || s === 'postponed') return {};
    const plan = strengthPlan(intervals);
    if (!plan.length) return {};
    const noted = readFollowLog(sid);
    const changes = readFollowChanges(sid);
    const base = Object.keys(noted).length ? applyFollowLog(plan, noted) : asDone(plan);
    return { strengthLog: adjustForChanges(intervals, plan, base, changes), comment: describeFollowChanges(followExercises(followSequence(intervals)), changes) ?? '' };
  }
  async function send(s: ResultState, rpe: number | null, key: string) {
    setSending(key);
    const ok = await run('PUT', `/api/v1/workspaces/${wid}/athletes/${aid}/workouts/${sid}/feedback`, quickFeedbackBody(revision, s, rpe, { ...notedOnPhone(s), difficulties: reasons, changes }));
    setSending(null);
    if (ok) { setSent(s); router.refresh(); }
  }

  if (sent) {
    return (
      <Banner tone="success" title={sent === 'missed' ? 'Séance marquée « Pas faite »' : sent === 'postponed' ? 'Séance à refaire un autre jour' : 'Bien noté'}>
        C’est envoyé à ton coach.
      </Banner>
    );
  }

  return (
    <Stack gap={state === null && missedIn === null && !missedHold ? 2 : 3} aria-live="polite">
      {missedIn !== null || missedHold || sending === 'missed' ? (
        <Stack gap={2}>
          <Text strong size="md">Séance marquée « Pas faite »</Text>
          <Text size="sm" muted>{sending === 'missed' ? 'Envoi à ton coach…' : missedHold ? 'Touche « Envoyer » quand c’est bon.' : `Envoi à ton coach dans ${missedIn} s.`}</Text>
          <ChipChecks legend="Pourquoi ?" hint="Facultatif · ton coach adapte la suite" options={REASON_OPTIONS} value={reasons} onChange={pickMissedReasons} />
          {/* Audit d’usage : « Reportée » en un toucher, sans passer par le retour détaillé. */}
          <Cluster gap={2}>
            <Button size="lg" icon="calendar" variant="secondary" loading={sending === 'postponed'} disabled={pending || sending === 'missed'}
              onClick={() => { setMissedIn(null); void send('postponed', null, 'postponed'); }}>Je la ferai un autre jour</Button>
          </Cluster>
          <Cluster gap={2}>
            <Button size="lg" icon="chevronLeft" disabled={sending === 'missed'} onClick={cancelMissed}>Annuler</Button>
            <Button size="lg" variant={missedHold ? 'primary' : 'ghost'} loading={sending === 'missed'} disabled={pending}
              onClick={() => { setMissedIn(null); void send('missed', null, 'missed'); }}>{missedHold ? 'Envoyer' : 'Envoyer maintenant'}</Button>
          </Cluster>
        </Stack>
      ) : state === null ? (
        // Retour de Jérôme (10 déc. 2026) : trois petites pastilles sur une ligne, le détail en lien court au bout.
        <div role="group" aria-label={`Ta séance ${when} ?`} className={q.row}>
          <Button size="sm" icon="check" variant={main ? 'coach' : 'secondary'} disabled={pending} onClick={() => setState('completed')}>Faite</Button>
          <Button size="sm" disabled={pending} onClick={() => setState('partial')}>En partie</Button>
          <Button size="sm" disabled={pending} onClick={() => setMissedIn(MISSED_DELAY)}>Pas faite</Button>
          <Link href={detailHref} className={q.more} aria-label="Raconter en détail : durée, distance, ce qui a changé, un mot pour ton coach">Détailler</Link>
        </div>
      ) : (
        <Stack gap={2}>
          {state === 'partial' ? (
            <>
              <ChipChecks legend="Qu’est-ce qui a changé ?" hint="Facultatif" options={CHANGE_OPTIONS} value={changes} onChange={setChanges} />
              <ChipChecks legend="Pourquoi ?" hint="Facultatif · ton coach adapte la suite" options={REASON_OPTIONS} value={reasons} onChange={setReasons} />
            </>
          ) : null}
          <Cluster between align="baseline">
            <Text strong size="md">Comment l’as-tu ressentie ?</Text>
            {intent ? <Text size="sm" muted>visé : séance {INTENT_LABELS[intent]}</Text> : null}
          </Cluster>
          <Grid min={96} gap={2}>
            {QUICK_EFFORTS.map((e) => (
              <Button key={e.rpe} size="lg" variant={intent && intentOfRpe(e.rpe) === intent ? 'coach' : 'secondary'} loading={sending === String(e.rpe)} disabled={pending}
                onClick={() => void send(state, e.rpe, String(e.rpe))}>{e.label}</Button>
            ))}
          </Grid>
          <Cluster between>
            <Button variant="ghost" size="sm" icon="chevronLeft" disabled={pending} onClick={() => { setState(null); setReasons([]); setChanges([]); }}>Retour</Button>
            <Button variant="ghost" size="sm" loading={sending === 'none'} disabled={pending} onClick={() => void send(state, null, 'none')}>Envoyer sans ressenti</Button>
          </Cluster>
        </Stack>
      )}
      {error ? (
        <Banner tone="danger" title={error.kind === 'error' ? error.message : 'Connexion perdue.'}>
          Ta réponse n’est pas partie. Réessaie, ou <Link href={detailHref}>ouvre le retour complet</Link>.
        </Banner>
      ) : null}
      {state !== null ? <Text size="sm" muted><Link href={detailHref}>Raconter en détail</Link></Text> : null}
    </Stack>
  );
}

/**
 * Retour déjà envoyé : « Envoyé · Faite · Dur », le ressenti comparé à l’intention, puis (audit UX du 13 décembre)
 * « Ajouter un mot au coach » qui ouvre directement le champ : le mot rejoint le même retour, sans le questionnaire.
 * Le reste (durée, montre, difficultés) reste sous « Modifier les détails ».
 */
export function FeedbackSent({ wid, aid, sid, stateLabel, rpe, gap, intent, detailHref, streak }: {
  wid: string; aid: string; sid: string; stateLabel: string; rpe: number | null; gap: -1 | 0 | 1 | null; intent: Intent | null; detailHref: string;
  /** Décision 2026-12-08-audit-interface : semaines complètes d’affilée, à l’élève seul. */
  streak?: string | null;
}) {
  const router = useRouter();
  const { run, pending, error } = useIntent<{ revision: number; reopened: boolean }>();
  const [open, setOpen] = useState(false);
  const [text, setText] = useKeptText(`mot:${wid}:${sid}`);
  const [added, setAdded] = useState<string | null>(null);
  const gapText = gap === null || !intent ? null : gap < 0 ? 'Plus facile que prévu.' : gap > 0 ? 'Plus dur que prévu : ton coach le verra.' : 'Ressenti conforme à l’objectif.';
  async function sendWord() {
    const r = await run('POST', `/api/v1/workspaces/${wid}/athletes/${aid}/workouts/${sid}/feedback/comment`, { comment: text });
    if (r) { setAdded(text.trim()); setText(''); setOpen(false); router.refresh(); }
  }
  const fieldError = error?.kind === 'error' ? (error.fields?.[0]?.rule ?? error.message) : error ? 'Connexion perdue. Réessaie.' : null;
  return (
    <Banner tone="success" title={<Cluster gap={2}><span>Retour envoyé</span><Badge tone="success">{stateLabel}{rpe !== null ? ` · ${effortWord(rpe)}` : ''}</Badge></Cluster>}>
      <Stack gap={2}>
        <span>{gapText ? `${gapText} (visé : séance ${INTENT_LABELS[intent!]})` : 'Ton coach le verra dans ses Retours.'}</span>
        {streak ? <Text as="span" size="sm" strong data-testid="streak">{streak}</Text> : null}
        {added ? <Text as="span" size="sm" role="status">Mot envoyé à ton coach : « {added} »</Text> : null}
        {open ? (
          <Stack as="form" gap={2} onSubmit={(e) => { e.preventDefault(); if (text.trim()) void sendWord(); }}>
            <Field id={`word-${sid}`} label="Ton mot pour ton coach" error={fieldError}>
              <Textarea id={`word-${sid}`} rows={3} maxLength={1000} autoFocus value={text} onChange={(e) => setText(e.target.value)} invalid={!!fieldError}
                placeholder="Ex. : j’ai ralenti dans la côte, les jambes étaient lourdes." />
            </Field>
            <Cluster gap={2}>
              <Button type="submit" variant="primary" icon="send" loading={pending} disabled={!text.trim()}>Envoyer mon mot</Button>
              <Button variant="ghost" disabled={pending} onClick={() => { setOpen(false); setText(''); }}>Annuler</Button>
            </Cluster>
          </Stack>
        ) : (
          <Cluster gap={3} align="center">
            <Button size="sm" icon="chat" onClick={() => setOpen(true)}>{added ? 'Ajouter un autre mot' : 'Ajouter un mot au coach'}</Button>
            <Link href={detailHref} className={q.more}>Modifier les détails</Link>
          </Cluster>
        )}
      </Stack>
    </Banner>
  );
}
