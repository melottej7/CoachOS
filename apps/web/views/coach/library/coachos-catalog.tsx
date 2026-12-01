'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import {
  COACHOS_METHOD_HINTS, COACHOS_METHOD_LABELS, COACHOS_METHODS, coachosSessions, describeBlock, describeTotals, foldText, structureTotals,
  TEMPLATE_LEVEL_LABELS, TEMPLATE_LEVELS, todayIn, type CoachosMethod, type TemplateLevel,
} from '@coachos/domain';
import { mutate, newKey } from '@/components/api-client';
import { Badge, Button, ChipChoice, Cluster, Heading, Input, LinkButton, Select, Stack, Text } from '@/design';
import { prepareCoachos } from '@/views/coach/workout/coachos-prepare';
import s from './library.module.css';

/**
 * D-214 · Séances CoachOS : une cinquantaine de séances de musculation par méthode et par niveau, en lecture seule.
 * « Utiliser pour un élève » ouvre l’éditeur prérempli (la séance CoachOS ne change pas) ; « Copier dans mes séances »
 * en fait une séance type du coach, qu’il modifie aussitôt.
 */
export function CoachosCatalog({ wid, athletes, copies }: {
  wid: string;
  athletes: { id: string; name: string; timeZone: string }[];
  /** Séances CoachOS déjà copiées par le coach → identifiant de sa copie. */
  copies: Record<string, string>;
}) {
  const router = useRouter();
  const all = useMemo(() => coachosSessions(), []);
  const [q, setQ] = useState('');
  const [level, setLevel] = useState<TemplateLevel | null>(null);
  const [method, setMethod] = useState<CoachosMethod | null>(null);
  const [use, setUse] = useState<string | null>(null);
  const [who, setWho] = useState(athletes[0]?.id ?? '');
  const athlete = athletes.find((a) => a.id === who);
  const [date, setDate] = useState(() => todayIn(athlete?.timeZone ?? 'Europe/Brussels'));
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  const words = foldText(q).split(/\s+/).filter(Boolean);
  const shown = all.filter((x) => {
    if ((level && x.level !== level) || (method && x.method !== method)) return false;
    const hay = foldText(`${x.workout.title} ${COACHOS_METHOD_LABELS[x.method]} ${TEMPLATE_LEVEL_LABELS[x.level]} ${x.workout.intervals.map((b) => describeBlock(b, 'strength')).join(' ')}`);
    return words.every((w) => hay.includes(w));
  });

  async function copy(id: string) {
    setBusy(id); setFailed(null);
    const r = await mutate<{ id: string }>('POST', `/api/v1/workspaces/${wid}/templates/coachos`, { sessionId: id }, newKey());
    if (r.ok) { router.push(`/coach/${wid}/library/${r.data.id}?copie=coachos`); return; }
    setBusy(null); setFailed(id);
  }
  async function open(id: string) {
    setBusy(id);
    await prepareCoachos(wid, id);
    router.push(`/coach/${wid}/athletes/${who}/workouts/new?date=${date}&template=${id}`);
  }

  return (
    <Stack gap={4}>
      <Stack gap={1}>
        <Heading level={2} size={3} id="coachos-title">Séances CoachOS · {all.length}</Heading>
        <Text size="sm" muted>
          Des séances de musculation prêtes, par méthode et par niveau, écrites par CoachOS. Elles ne changent pas : utilise-les telles quelles
          pour un élève, ou copie-les dans tes séances types pour les adapter.
        </Text>
      </Stack>
      <label className="ds-visually-hidden" htmlFor="cos-q">Chercher parmi les séances CoachOS</label>
      <Input id="cos-q" type="search" placeholder="Rechercher : fessiers, 5 × 5, coureur…" value={q} onChange={(e) => setQ(e.target.value)} />
      <ChipChoice legend="Niveau" name="cos-level" clearable={false} value={level ?? 'all'} onChange={(v) => setLevel(!v || v === 'all' ? null : v)}
        options={[{ value: 'all' as const, label: 'Tous niveaux' }, ...TEMPLATE_LEVELS.map((l) => ({ value: l, label: TEMPLATE_LEVEL_LABELS[l] }))]} />
      <ChipChoice legend="Méthode" name="cos-method" clearable={false} value={method ?? 'all'} onChange={(v) => setMethod(!v || v === 'all' ? null : v)}
        options={[{ value: 'all' as const, label: 'Toutes' }, ...COACHOS_METHODS.map((m) => ({ value: m, label: COACHOS_METHOD_LABELS[m] }))]} />
      {method ? <Text size="sm" muted>{COACHOS_METHOD_HINTS[method]}</Text> : null}
      <Text size="sm" muted role="status">{shown.length === all.length ? `${all.length} séances` : `${shown.length} sur ${all.length}`}</Text>
      {shown.length ? (
        <ul className={s.grid} aria-labelledby="coachos-title">
          {shown.map((x) => {
            const mine = copies[x.id];
            return (
              <li key={x.id} className={s.card}>
                <div className={s.cardTop}>
                  <Badge tone="info">CoachOS</Badge>
                  <Badge>{TEMPLATE_LEVEL_LABELS[x.level]}</Badge>
                  <span>{COACHOS_METHOD_LABELS[x.method]}</span>
                </div>
                <h3 className={s.title}>{x.workout.title}</h3>
                <span className={s.total}>{describeTotals(structureTotals(x.workout.intervals, { sport: 'strength' }))}</span>
                <ol className={s.blocks}>{x.workout.intervals.map((b, k) => <li key={k}>{describeBlock(b, 'strength')}</li>)}</ol>
                {use === x.id ? (
                  <form className={s.use} aria-label={`Utiliser « ${x.workout.title} »`} onSubmit={(e) => { e.preventDefault(); void open(x.id); }}>
                    <Select id={`cos-who-${x.id}`} aria-label="Pour quel élève" value={who} onChange={(e) => setWho(e.target.value)}>{athletes.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select>
                    <Input id={`cos-date-${x.id}`} aria-label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
                    <Cluster gap={2}>
                      <Button type="submit" size="sm" variant="primary" iconRight="arrowRight" disabled={!who} loading={busy === x.id}>Continuer</Button>
                      <Button size="sm" variant="ghost" onClick={() => setUse(null)}>Annuler</Button>
                    </Cluster>
                  </form>
                ) : (
                  <div className={s.cardActions}>
                    <Button size="sm" variant="primary" onClick={() => setUse(x.id)} disabled={!athletes.length}>Utiliser pour un élève</Button>
                    {mine
                      ? <LinkButton size="sm" href={`/coach/${wid}/library/${mine}`} icon="check">Ma copie</LinkButton>
                      : <Button size="sm" icon="copy" loading={busy === x.id} disabled={Boolean(busy)} onClick={() => void copy(x.id)}>Copier dans mes séances</Button>}
                  </div>
                )}
                {failed === x.id ? <Text size="sm" tone="danger" role="alert">Copie impossible. Réessaie.</Text> : null}
              </li>
            );
          })}
        </ul>
      ) : <Text muted>Aucune séance CoachOS ne correspond.</Text>}
    </Stack>
  );
}
