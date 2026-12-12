'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import {
  COACHOS_METHOD_HINTS, COACHOS_METHOD_LABELS, COACHOS_SPORTS, coachosMethodsOf, coachosSessionsFor, describeBlock, describeTotals, foldText, SPORT_LABELS,
  structureTotals, TEMPLATE_LEVEL_LABELS, TEMPLATE_LEVELS, todayIn, type CoachosMethod, type Modules, type Sport, type TemplateLevel, isHybrid
} from '@coachos/domain';
import { mutate, newKey } from '@/components/api-client';
import { Badge, Button, ChipChoice, Heading, Input, LinkButton, Stack, Text } from '@/design';
import { prepareCoachos } from '@/views/coach/workout/coachos-prepare';
import { TemplatePreview, UseForm } from './template-preview';
import { cx } from '@/design/cx';
import s from './library.module.css';

/**
 * D-214 · Séances CoachOS : une cinquantaine de séances de musculation par méthode et par niveau, en lecture seule.
 * Bibliothèque, tranche 2 : aussi vélo, natation, trail, triathlon et duathlon, par objectif ; on choisit d’abord le sport
 * (ceux des modules allumés), puis l’objectif et le niveau. Décision 2026-12-08-seances-hybrides : aussi remise en forme,
 * Hyrox et CrossFit, par type de séance.
 * « Utiliser pour un élève » ouvre l’éditeur prérempli (la séance CoachOS ne change pas) ; « Copier dans mes séances »
 * en fait une séance type du coach, qu’il modifie aussitôt.
 */
export function CoachosCatalog({ wid, athletes, copies, modules = { endurance: true, strength: true } }: {
  wid: string;
  athletes: { id: string; name: string; timeZone: string }[];
  /** Séances CoachOS déjà copiées par le coach → identifiant de sa copie. */
  copies: Record<string, string>;
  /** Modules de l’espace : seules les séances de ses sports sont proposées. */
  modules?: Modules;
}) {
  const router = useRouter();
  const all = useMemo(() => coachosSessionsFor(modules), [modules]);
  const sports = COACHOS_SPORTS.filter((x) => all.some((y) => y.sport === x));
  const [sport, setSport] = useState<Sport | null>(sports.length === 1 ? sports[0]! : null);
  const [q, setQ] = useState('');
  const [level, setLevel] = useState<TemplateLevel | null>(null);
  const [method, setMethod] = useState<CoachosMethod | null>(null);
  const [use, setUse] = useState<string | null>(null);
  const [who, setWho] = useState(athletes[0]?.id ?? '');
  const athlete = athletes.find((a) => a.id === who);
  const [date, setDate] = useState(() => todayIn(athlete?.timeZone ?? 'Europe/Brussels'));
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  /** D-221 : séance CoachOS ouverte en aperçu (lecture seule). */
  /** Audit par l’usage : douze séances à la fois, la suite à la demande (la page faisait 42 écrans de haut au téléphone). */
  const PAGE = 12;
  const [limit, setLimit] = useState(PAGE);
  const [open, setOpen] = useState<string | null>(null);
  const opened = open ? all.find((x) => x.id === open) : undefined;
  const badges = (x: (typeof all)[number]) => (
    <>
      <Badge tone="info">CoachOS</Badge>
      <Badge>{TEMPLATE_LEVEL_LABELS[x.level]}</Badge>
      <span>{x.sport === 'strength' ? '' : `${SPORT_LABELS[x.sport]} · `}{COACHOS_METHOD_LABELS[x.method]}</span>
    </>
  );

  const words = foldText(q).split(/\s+/).filter(Boolean);
  const shown = all.filter((x) => {
    if ((sport && x.sport !== sport) || (level && x.level !== level) || (method && x.method !== method)) return false;
    const hay = foldText(`${x.workout.title} ${SPORT_LABELS[x.sport]} ${COACHOS_METHOD_LABELS[x.method]} ${TEMPLATE_LEVEL_LABELS[x.level]} ${x.workout.intervals.map((b) => describeBlock(b, x.sport)).join(' ')}`);
    return words.every((w) => hay.includes(w));
  });

  async function copy(id: string) {
    setBusy(id); setFailed(null);
    const r = await mutate<{ id: string }>('POST', `/api/v1/workspaces/${wid}/templates/coachos`, { sessionId: id }, newKey());
    if (r.ok) { router.push(`/coach/${wid}/library/${r.data.id}?copie=coachos`); return; }
    setBusy(null); setFailed(id);
  }
  async function start(id: string) {
    setBusy(id);
    await prepareCoachos(wid, id);
    router.push(`/coach/${wid}/athletes/${who}/workouts/new?date=${date}&template=${id}`);
  }

  return (
    <Stack gap={4}>
      <Stack gap={1} data-tour="library-coachos">
        <Heading level={2} size={3} id="coachos-title">Séances CoachOS · {all.length}</Heading>
        <Text size="sm" muted>
          Des séances prêtes, par sport, objectif et niveau, écrites par CoachOS. Elles ne changent pas : utilise-les telles quelles
          pour un élève, ou copie-les dans tes séances types pour les adapter.
        </Text>
      </Stack>
      <label className="ds-visually-hidden" htmlFor="cos-q">Chercher parmi les séances CoachOS</label>
      <Input id="cos-q" type="search" placeholder="Rechercher : fessiers, sweet spot, CSS, wall balls…" value={q} onChange={(e) => setQ(e.target.value)} />
      {sports.length > 1 ? (
        <ChipChoice legend="Sport" name="cos-sport" clearable={false} value={sport ?? 'all'} onChange={(v) => { setSport(!v || v === 'all' ? null : v); setMethod(null); }}
          options={[{ value: 'all' as const, label: 'Tous' }, ...sports.map((x) => ({ value: x, label: `${SPORT_LABELS[x]} · ${all.filter((y) => y.sport === x).length}` }))]} />
      ) : null}
      <ChipChoice legend="Niveau" name="cos-level" clearable={false} value={level ?? 'all'} onChange={(v) => setLevel(!v || v === 'all' ? null : v)}
        options={[{ value: 'all' as const, label: 'Tous niveaux' }, ...TEMPLATE_LEVELS.map((l) => ({ value: l, label: TEMPLATE_LEVEL_LABELS[l] }))]} />
      {sport ? (
        <ChipChoice legend={sport === 'strength' ? 'Méthode' : isHybrid(sport) ? 'Type de séance' : 'Objectif'} name="cos-method" clearable={false} value={method ?? 'all'} onChange={(v) => setMethod(!v || v === 'all' ? null : v)}
          options={[{ value: 'all' as const, label: sport === 'strength' ? 'Toutes' : 'Tous' }, ...coachosMethodsOf(sport).map((m) => ({ value: m, label: COACHOS_METHOD_LABELS[m] }))]} />
      ) : null}
      {method ? <Text size="sm" muted>{COACHOS_METHOD_HINTS[method]}</Text> : null}
      <Text size="sm" muted role="status">{shown.length === all.length ? `${all.length} séances` : `${shown.length} sur ${all.length}`}</Text>
      {shown.length ? (
        <ul className={s.grid} aria-labelledby="coachos-title">
          {shown.slice(0, limit).map((x) => {
            const mine = copies[x.id];
            return (
              <li key={x.id} className={cx(s.card, opened?.id === x.id && s.cardOn)}>
                <div className={s.cardTop}>
                  {badges(x)}
                </div>
                <h3 className={s.title}>
                  <button type="button" className={s.open} onClick={() => setOpen(x.id)} aria-haspopup="dialog">{x.workout.title}</button>
                </h3>
                <span className={s.total}>{describeTotals(structureTotals(x.workout.intervals, { sport: x.sport }))}</span>
                {/* Audit d’usage (T6) : trois blocs par carte ; le reste à l’aperçu (titre) ; dix séances tiennent sur un écran à 1440 px. */}
                <ol className={s.blocks}>
                  {x.workout.intervals.slice(0, 3).map((b, k) => <li key={k}>{describeBlock(b, x.sport)}</li>)}
                  {x.workout.intervals.length > 3 ? <li className={s.more}>+ {x.workout.intervals.length - 3} bloc{x.workout.intervals.length - 3 > 1 ? 's' : ''}, voir l’aperçu</li> : null}
                </ol>
                {use === x.id ? (
                  <UseForm label={`Utiliser « ${x.workout.title} »`} idPrefix={`cos-${x.id}`} athletes={athletes} who={who} setWho={setWho} date={date} setDate={setDate}
                    busy={busy === x.id} onSubmit={() => void start(x.id)} onCancel={() => setUse(null)} />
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
      {shown.length > limit ? (
        <Button block onClick={() => setLimit((n) => n + PAGE)}>Afficher {Math.min(PAGE, shown.length - limit)} séances de plus · {shown.length - limit} restantes</Button>
      ) : null}
      {opened ? (
        <TemplatePreview key={opened.id} wid={wid} workout={opened.workout} badges={badges(opened)} editable={false}
          onClose={() => { setOpen(null); setUse(null); }}
          footer={() => (
            <>
              <Text as="span" size="sm" muted className={s.peekNote}>Séance CoachOS : copie-la dans tes séances pour la renommer ou changer l’ordre.</Text>
              {use === opened.id ? (
                <UseForm label={`Utiliser « ${opened.workout.title} »`} idPrefix={`cpv-${opened.id}`} athletes={athletes} who={who} setWho={setWho} date={date} setDate={setDate}
                  busy={busy === opened.id} onSubmit={() => void start(opened.id)} onCancel={() => setUse(null)} />
              ) : (
                <>
                  {copies[opened.id]
                    ? <LinkButton size="sm" href={`/coach/${wid}/library/${copies[opened.id]}`} icon="check">Ouvrir ma copie</LinkButton>
                    : <Button size="sm" icon="copy" loading={busy === opened.id} disabled={Boolean(busy)} onClick={() => void copy(opened.id)}>Copier et modifier</Button>}
                  <Button size="sm" variant="primary" onClick={() => setUse(opened.id)} disabled={!athletes.length}>Utiliser pour un élève</Button>
                </>
              )}
              {failed === opened.id ? <Text size="sm" tone="danger" role="alert">Copie impossible. Réessaie.</Text> : null}
            </>
          )} />
      ) : null}
    </Stack>
  );
}
