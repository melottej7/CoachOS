'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { formatRef, quickRepliesFor, ZONE_REF_LABELS, type References, type ResultState, type TestProposal } from '@coachos/domain';
import { mutate, newKey } from '@/components/api-client';
import { useIntent } from '@/components/use-intent';
import { Badge, Button, Cluster, Kbd, Stack, Text, Textarea } from '@/design';
import { ErrorSummary } from '@/views/error-summary';
import { useAction } from '@/views/coach/use-action';
import s from '@/views/coach/review/review.module.css';
import { noteGestureDone, noteGestureMethod } from '@/components/gesture-clock';

/** Marque la version courante du retour comme traitée et clôt le cas. Aucun message envoyé (X11). */
export function MarkReviewed({ wid, aid, sid, expectedRevision, after }: { wid: string; aid: string; sid: string; expectedRevision: number; after: string }) {
  const router = useRouter();
  const { run, pending, error } = useIntent<{ reviewedAt: string }>();
  async function review() {
    const done = await run('POST', `/api/v1/workspaces/${wid}/athletes/${aid}/workouts/${sid}/feedback/review`, { expectedRevision });
    if (done) { noteGestureDone(); router.replace(after); router.refresh(); }
  }
  const stale = error?.kind === 'error' && error.code === 'CONFLICT_OR_QUOTA';
  return (
    <Stack gap={3}>
      <ErrorSummary error={error} onRetry={() => void review()} />
      {stale ? <Cluster><Button variant="ghost" onClick={() => router.refresh()}>Afficher la nouvelle version du retour</Button></Cluster> : null}
      <Cluster><Button id="mark-reviewed" icon="check" loading={pending} onClick={() => void review()}>Marquer comme traité</Button></Cluster>
    </Stack>
  );
}

/** D-082 : reporter un retour ; il quitte la file et y revient seul à la date choisie (7 h, heure du coach). */
export function SnoozeReview({ wid, rid, choices, after }: { wid: string; rid: string; choices: { label: string; at: string }[]; after: string }) {
  const router = useRouter();
  const { run, pending, error } = useIntent<unknown>();
  return (
    <Stack gap={2}>
      <Cluster gap={2}>
        <Text size="sm" muted>Pas maintenant ? Reporter à</Text>
        {choices.map((c) => (
          <Button key={c.label} size="sm" variant="ghost" disabled={pending}
            onClick={async () => { if (await run('PATCH', `/api/v1/workspaces/${wid}/reviews/${rid}`, { state: 'snoozed', snoozeUntil: c.at })) router.push(after); }}>
            {c.label}
          </Button>
        ))}
      </Cluster>
      {error ? <Text size="sm" tone="danger" role="alert">{error.kind === 'error' ? (error.fields[0]?.rule ?? error.message) : 'Connexion perdue. Réessaie.'}</Text> : null}
    </Stack>
  );
}

/** Remettre tout de suite dans la file un retour reporté. */
export function RequeueReview({ wid, rid }: { wid: string; rid: string }) {
  const { act, pending, error } = useAction();
  return (
    <>
      <Button size="sm" variant="ghost" loading={pending} onClick={() => void act('PATCH', `/api/v1/workspaces/${wid}/reviews/${rid}`, { state: 'open' })}>Remettre maintenant</Button>
      {error ? <Text size="sm" tone="danger" role="alert">{error.kind === 'error' ? error.message : 'Connexion perdue. Réessaie.'}</Text> : null}
    </>
  );
}

/**
 * Répondre en un geste : phrases toutes faites ou texte libre ; le message part seulement quand on clique.
 * D-202 : depuis un retour à traiter (`review`), répondre le marque aussi traité et passe au suivant : répondre, c’est traiter.
 */
export function QuickReply({ wid, athleteId, first, workoutId, review, ai = false, resultState = null, reasonGiven = false }: {
  wid: string; athleteId: string; first: string; workoutId?: string;
  /** D-212 : réponses toutes faites selon l’état du retour (jamais « Bravo » sous une séance pas faite). */
  resultState?: ResultState | null;
  /** L’élève a déjà dit pourquoi (raison touchée ou commentaire) : pas de question « Qu’est-ce qui… ». */
  reasonGiven?: boolean;
  review?: { sid: string; expectedRevision: number; after: string };
  /** IA-6 (D-206) : IA allumée pour l’espace et une séance avec un retour : « Proposer une réponse ». */
  ai?: boolean;
}) {
  const router = useRouter();
  const [sent, setSent] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // IA-6 : la proposition reste un brouillon dans le champ ; son issue (envoyée telle quelle, corrigée, écartée) est notée.
  const [draft, setDraft] = useState<{ id: string; text: string; adjustment: string; caution: string; source: string } | null>(null);
  const [aiState, setAiState] = useState<{ busy: boolean; note: string | null }>({ busy: false, note: null });
  const [quickOpen, setQuickOpen] = useState(false);
  // Le champ grandit avec le texte (repli pour les navigateurs sans « field-sizing »).
  const area = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = area.current;
    if (!el || CSS.supports?.('field-sizing', 'content')) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [text]);
  const settle = (outcome: 'sent' | 'edited' | 'dismissed') => {
    if (!draft) return;
    void mutate('PUT', `/api/v1/workspaces/${wid}/ai-reply/${draft.id}`, { outcome }, newKey());
  };
  async function propose() {
    if (!workoutId || aiState.busy) return;
    setAiState({ busy: true, note: null }); setError(null);
    const r = await mutate<{ suggestionId: string; source: string; status: 'ready' | 'abstain'; reply: string; adjustment: string; caution: string; note: string }>(
      'POST', `/api/v1/workspaces/${wid}/athletes/${athleteId}/workouts/${workoutId}/feedback/ai-reply`, {}, newKey());
    if (!r.ok) { setAiState({ busy: false, note: r.kind === 'error' ? r.message : 'Connexion perdue. Réessaie, ou réponds à la main.' }); return; }
    if (r.data.status !== 'ready') { setAiState({ busy: false, note: r.data.note || 'Rien à proposer pour ce retour.' }); return; }
    if (draft) settle('dismissed');
    setDraft({ id: r.data.suggestionId, text: r.data.reply, adjustment: r.data.adjustment, caution: r.data.caution, source: r.data.source });
    setText(r.data.reply);
    setAiState({ busy: false, note: null });
  }
  async function send(body: string) {
    if (!body.trim() || busy) return;
    setBusy(true); setError(null);
    const c = await mutate<{ id: string }>('POST', `/api/v1/workspaces/${wid}/athletes/${athleteId}/conversations`, {}, newKey());
    const r = c.ok ? await mutate('POST', `/api/v1/workspaces/${wid}/conversations/${c.data.id}/messages`, { body, workoutId: workoutId ?? null }, newKey()) : null;
    if (!r?.ok) { setBusy(false); setError('Envoi impossible. Ton texte est gardé : réessaie.'); return; }
    if (draft) {
      const outcome = body === text && body.trim() === draft.text.trim() ? 'sent' : body === text ? 'edited' : 'dismissed';
      settle(outcome);
      if (outcome !== 'dismissed') noteGestureMethod('ai'); // D-264 : réponse écrite avec l’IA (« Mon temps »)
      setDraft(null);
    }
    setSent(body); setText('');
    if (review) {
      const done = await mutate('POST', `/api/v1/workspaces/${wid}/athletes/${athleteId}/workouts/${review.sid}/feedback/review`, { expectedRevision: review.expectedRevision }, newKey());
      if (done.ok) { noteGestureDone(); router.replace(review.after); router.refresh(); return; }
      setError('Message envoyé. Le retour a changé entre-temps : relis-le, puis marque-le traité.');
      router.refresh();
    }
    setBusy(false);
  }
  // Jérôme (13 déc. 2026) : le champ d’abord, pleine largeur, qui grandit avec le texte ; les réponses toutes faites
  // se déplient au toucher et remplissent le champ (audit UX : un toucher n’envoie jamais) ; l’IA tient dans un bouton à côté d’« Envoyer ».
  const quick = quickRepliesFor(resultState, reasonGiven);
  return (
    <Stack gap={3}>
      <Text size="sm" muted className="ds-hide-narrow">{review
        ? <>Répondre à {first} : le message part quand tu cliques « Envoyer et traiter », et le retour est marqué traité.</>
        : <>Répondre à {first} en un geste : le message part seulement quand tu cliques.</>}</Text>
      <form aria-label={draft ? 'Réponse proposée' : undefined} onSubmit={(e) => { e.preventDefault(); void send(text); }}>
        <Stack gap={2}>
          {draft ? (
            <Cluster gap={2} align="center">
              <label className={s.draftLabel} htmlFor="qr-text">Ta réponse à {first}</label>
              <Badge tone="coach">À relire</Badge>
              {draft.source === 'simulation' ? <Badge>IA simulée</Badge> : null}
            </Cluster>
          ) : <label className="ds-visually-hidden" htmlFor="qr-text">Ta réponse à {first}</label>}
          <Textarea ref={area} id="qr-text" className={s.replyArea} maxLength={2000} rows={3} placeholder={`Ta réponse à ${first}…`} value={text} onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void send(text); } }} />
          {draft?.caution ? <Text size="sm" tone="danger" role="note"><strong>À vérifier :</strong> {draft.caution}</Text> : null}
          {draft?.adjustment ? <Text size="sm" muted><strong>Piste pour toi :</strong> {draft.adjustment} <span className={s.private}>(jamais envoyée)</span></Text> : null}
          <div className={s.replyBar}>
            <Button type="submit" variant="primary" icon="send" loading={busy} disabled={!text.trim()}>{review ? 'Envoyer et traiter' : 'Envoyer'}</Button>
            {draft ? <Button variant="ghost" disabled={busy} onClick={() => { settle('dismissed'); setDraft(null); setText(''); }}>Écarter</Button> : null}
            {ai && workoutId ? (
              <Button size="sm" icon="bolt" loading={aiState.busy} disabled={busy} onClick={() => void propose()}
                aria-label={draft ? 'Proposer une autre réponse' : 'Proposer une réponse (IA)'} title="Un brouillon dans ton ton, à relire : rien ne part sans toi.">
                {draft ? 'Autre' : 'IA'}
              </Button>
            ) : null}
            {quick.length ? (
              <Button size="sm" variant="ghost" iconRight={quickOpen ? 'minus' : 'plus'} aria-expanded={quickOpen} aria-controls="qr-quick"
                onClick={() => setQuickOpen((o) => !o)}>Réponses rapides</Button>
            ) : null}
          </div>
        </Stack>
      </form>
      {quickOpen ? (
        <div id="qr-quick" className={s.quick}>
          {/* Audit UX du 13 décembre : une réponse type remplit le champ, modifiable ; rien ne part sans « Envoyer ». */}
          {quick.map((q) => <Button key={q} size="sm" disabled={busy} onClick={() => { setText(q); setQuickOpen(false); area.current?.focus(); }}>{q}</Button>)}
        </div>
      ) : null}
      {aiState.note ? <Text size="sm" muted role="status">{aiState.note}</Text> : null}
      {sent ? <Text size="sm" tone="success" role="status">Envoyé à {first} : « {sent} ». <Link href={`/coach/${wid}/messages/${athleteId}`}>Voir la conversation</Link></Text> : null}
      {error ? <Text size="sm" tone="danger" role="alert">{error}</Text> : null}
    </Stack>
  );
}

/**
 * D-090 : résultat d’un test vu par le coach. Deux gestes explicites, le coach décide : l’ajouter aux résultats
 * de référence et/ou mettre à jour la VMA (zones et allures).
 */
/**
 * D-090, D-263 : résultat d’un test. Le coach l’ajoute aux résultats de référence et, d’un clic, en fait un repère
 * (VMA, FTP ou CSS) marqué « mesuré par un test » à la date de la séance ; les autres repères ne changent pas.
 */
export function TestResultActions({ wid, aid, sport, name, doneOn, perf, proposal, current }: {
  wid: string; aid: string; sport: string; name: string; doneOn: string;
  perf: { meters: number; seconds: number } | null; proposal: TestProposal | null; current: References | null;
}) {
  const router = useRouter();
  const addPerf = useIntent<unknown>();
  const setRef = useIntent<unknown>();
  const [saved, setSaved] = useState<{ perf?: boolean; ref?: boolean }>({});
  const now = proposal ? (proposal.ref === 'vma' ? current?.vmaKmh : proposal.ref === 'ftp' ? current?.ftpW : current?.cssSecPer100) ?? null : null;
  const label = proposal ? `${ZONE_REF_LABELS[proposal.ref].name} à ${formatRef(proposal.ref, proposal.value)}` : '';
  const err = addPerf.error ?? setRef.error;
  const body = proposal ? {
    vmaKmh: proposal.ref === 'vma' ? proposal.value : current?.vmaKmh ?? null,
    ...(proposal.ref === 'ftp' ? { ftpW: proposal.value } : {}),
    ...(proposal.ref === 'css' ? { cssSecPer100: proposal.value } : {}),
    origin: 'test', measuredOn: doneOn,
  } : null;
  return (
    <Stack gap={2}>
      <Cluster gap={2}>
        {perf ? (
          <Button size="sm" icon={saved.perf ? 'check' : 'plus'} loading={addPerf.pending} disabled={saved.perf}
            onClick={async () => { if (await addPerf.run('POST', `/api/v1/workspaces/${wid}/athletes/${aid}/performances`, { sport, kind: 'test', name, distanceM: perf.meters, durationS: perf.seconds, doneOn })) { setSaved((x) => ({ ...x, perf: true })); router.refresh(); } }}>
            {saved.perf ? 'Ajouté aux résultats de référence' : 'Ajouter aux résultats de référence'}
          </Button>
        ) : null}
        {proposal && body && (proposal.value !== now || saved.ref) ? (
          <Button size="sm" variant="primary" icon={saved.ref ? 'check' : undefined} loading={setRef.pending} disabled={saved.ref}
            onClick={async () => { if (await setRef.run('PUT', `/api/v1/workspaces/${wid}/athletes/${aid}/references`, body)) { setSaved((x) => ({ ...x, ref: true })); router.refresh(); } }}>
            {saved.ref ? `${label.replace(' à ', ' mise à ')}` : `Mettre la ${label}`}
          </Button>
        ) : null}
      </Cluster>
      {err ? <Text size="sm" tone="danger" role="alert">{err.kind === 'error' ? err.message : 'Connexion perdue. Réessaie.'}</Text> : null}
    </Stack>
  );
}

const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName));

/**
 * Retours au clavier (docs/18_REFONTE.md §2.2). File : J et K parcourent les retours, Entrée ouvre.
 * Détail : T marque traité, R va à la réponse, J ouvre le retour suivant. Jamais pendant une saisie.
 */
export function ReviewKeys({ mode }: { mode: 'queue' | 'detail' }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || typing(e.target)) return;
      const k = e.key.toLowerCase();
      if (mode === 'queue' && (k === 'j' || k === 'k')) {
        const rows = [...document.querySelectorAll<HTMLAnchorElement>('[data-review-row]')];
        if (!rows.length) return;
        const at = rows.indexOf(document.activeElement as HTMLAnchorElement);
        const next = at < 0 ? 0 : Math.max(0, Math.min(rows.length - 1, at + (k === 'j' ? 1 : -1)));
        rows[next]!.focus();
        e.preventDefault();
      }
      if (mode === 'detail') {
        if (k === 't') { const b = document.getElementById('mark-reviewed'); if (b instanceof HTMLButtonElement && !b.disabled) { b.click(); e.preventDefault(); } }
        if (k === 'r') { document.getElementById('qr-text')?.focus(); e.preventDefault(); }
        if (k === 'j') { const a = document.getElementById('next-review'); if (a instanceof HTMLAnchorElement) { a.click(); e.preventDefault(); } }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [mode]);
  return (
    <Text size="sm" muted className="ds-keys">
      {mode === 'queue'
        ? <>Au clavier : <Kbd>J</Kbd> <Kbd>K</Kbd> pour parcourir, <Kbd>Entrée</Kbd> pour ouvrir.</>
        : <>Au clavier : <Kbd>T</Kbd> traité, <Kbd>R</Kbd> répondre, <Kbd>J</Kbd> retour suivant.</>}
    </Text>
  );
}
