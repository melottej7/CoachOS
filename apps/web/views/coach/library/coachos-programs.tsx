'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { coachosProgramsFor, describePerWeek, SPORT_LABELS, TEMPLATE_LEVEL_LABELS, TEMPLATE_LEVELS, templateDayLabel, type Modules, type Sport, type TemplateLevel } from '@coachos/domain';
import { mutate, newKey } from '@/components/api-client';
import { Badge, Button, ChipChoice, Disclosure, Heading, LinkButton, Stack, Text } from '@/design';
import { GiveTemplate, giveLabel, type GiveAthlete } from './give-program';
import s from './library.module.css';

/**
 * Décision 2026-12-08-programmes-coachos · Programmes CoachOS : plusieurs semaines de séances CoachOS, par spécialité et
 * niveau. « Donner à un élève » en fait d’abord une semaine type du coach (une seule copie par programme), puis l’ajoute
 * chez l’élève en brouillons à partir d’un lundi ; « Copier dans mes semaines types » s’arrête à la copie.
 * Décision 2026-12-09-programmes-coachos-x10 : plus de 200 programmes. Filtres Sport, puis Objectif, Niveau et Séances par
 * semaine ; douze programmes à la fois, la suite à la demande.
 */
const PAGE = 12;
export function CoachosPrograms({ wid, athletes, copies, modules = { endurance: true, strength: true }, preselect }: {
  wid: string;
  athletes: GiveAthlete[];
  /** Programmes déjà copiés → leur semaine type. */
  copies: Record<string, { id: string; offsets: number[] }>;
  modules?: Modules;
  /** Élève choisi d’avance (venu de « Créer son programme »). */
  preselect?: string;
}) {
  const router = useRouter();
  const all = useMemo(() => coachosProgramsFor(modules), [modules]);
  const sports = [...new Set(all.map((p) => p.sport))];
  const [sport, setSport] = useState<Sport | null>(null);
  const [goal, setGoal] = useState<string | null>(null);
  const [level, setLevel] = useState<TemplateLevel | null>(null);
  const [freq, setFreq] = useState<number | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [giving, setGiving] = useState<{ program: string; id: string; offsets: number[] } | null>(null);
  if (!all.length) return null;
  const ofSport = all.filter((p) => !sport || p.sport === sport);
  const goals = [...new Set(ofSport.map((p) => p.goal))];
  const ofGoal = ofSport.filter((p) => !goal || p.goal === goal);
  const levels = TEMPLATE_LEVELS.filter((l) => ofGoal.some((p) => p.level === l));
  const ofLevel = ofGoal.filter((p) => !level || p.level === level);
  const freqs = [...new Set(ofLevel.map((p) => p.perWeek.max))].sort((a, b) => a - b);
  const shown = ofLevel.filter((p) => !freq || p.perWeek.max === freq);
  const reset = () => setLimit(PAGE);

  async function copy(programId: string): Promise<{ id: string; offsets: number[] } | null> {
    if (copies[programId]) return copies[programId]!;
    setBusy(programId); setFailed(null);
    const r = await mutate<{ id: string; offsets: number[] }>('POST', `/api/v1/workspaces/${wid}/week-templates/coachos`, { programId }, newKey());
    setBusy(null);
    if (!r.ok) { setFailed(programId); return null; }
    return { id: r.data.id, offsets: r.data.offsets };
  }

  return (
    <Stack gap={4}>
      <Stack gap={1}>
        <Heading level={2} size={3} id="coachos-programs-title">Programmes CoachOS · {all.length}</Heading>
        <Text size="sm" muted>
          Plusieurs semaines déjà rangées, avec une semaine plus légère et des tests pour mesurer le progrès. Donne-les à un élève
          à partir d’un lundi : tout arrive en brouillons, chaque séance lui dit où il en est.
        </Text>
      </Stack>
      {sports.length > 1 ? (
        <ChipChoice legend="Sport" name="cop-sport" clearable={false} value={sport ?? 'all'}
          onChange={(v) => { setSport(!v || v === 'all' ? null : v); setGoal(null); setLevel(null); setFreq(null); reset(); }}
          options={[{ value: 'all' as const, label: 'Tous' }, ...sports.map((x) => ({ value: x, label: `${SPORT_LABELS[x]} · ${all.filter((p) => p.sport === x).length}` }))]} />
      ) : null}
      {sport && goals.length > 1 ? (
        <ChipChoice legend="Objectif" name="cop-goal" value={goal} onChange={(v) => { setGoal(v); setLevel(null); setFreq(null); reset(); }}
          options={goals.map((g) => ({ value: g, label: g }))} />
      ) : null}
      {levels.length > 1 ? (
        <ChipChoice legend="Niveau" name="cop-level" value={level} onChange={(v) => { setLevel(v); setFreq(null); reset(); }}
          options={levels.map((l) => ({ value: l, label: TEMPLATE_LEVEL_LABELS[l] }))} />
      ) : null}
      {freqs.length > 1 ? (
        <ChipChoice legend="Séances par semaine" name="cop-freq" value={freq} onChange={(v) => { setFreq(v); reset(); }}
          options={freqs.map((n) => ({ value: n, label: String(n) }))} />
      ) : null}
      <Text size="sm" muted aria-live="polite">{shown.length} programme{shown.length > 1 ? 's' : ''}</Text>
      <ul className={s.grid} aria-labelledby="coachos-programs-title">
        {shown.slice(0, limit).map((p) => {
          const mine = copies[p.id];
          return (
            <li key={p.id} className={s.card}>
              <div className={s.cardTop}>
                <Badge tone="info">CoachOS</Badge>
                <Badge>{TEMPLATE_LEVEL_LABELS[p.level]}</Badge>
                <span>{SPORT_LABELS[p.sport]} · {p.goal}</span>
              </div>
              <h3 className={s.title}>{p.title}</h3>
              <span className={s.total}>{p.weeks} semaines · {describePerWeek(p)}</span>
              <Text size="sm">{p.summary}</Text>
              <Disclosure summary={`Voir les ${p.weeks} semaines`}>
                <ol className={s.days} aria-label={`Semaines de « ${p.title} »`}>
                  {p.plan.map((w) => (
                    <li key={w.week}>
                      <strong>Semaine {w.week} · {w.focus}</strong>
                      <br />
                      {w.sessions.map((x) => `${templateDayLabel(x.offset, false)} ${x.title}`).join(' · ')}
                    </li>
                  ))}
                </ol>
              </Disclosure>
              <Disclosure summary="Consignes du programme">
                <Text prose size="sm">{p.notes}</Text>
                <Text size="sm" muted>Ajoutées à la première séance de l’élève.</Text>
              </Disclosure>
              {giving?.program === p.id ? (
                <div className={s.give}>
                  <GiveTemplate wid={wid} template={{ id: giving.id, title: p.title, offsets: giving.offsets }} athletes={athletes} preselect={preselect} onClose={() => setGiving(null)} />
                </div>
              ) : (
                <div className={s.cardActions}>
                  <Button size="sm" variant="primary" icon="send" disabled={!athletes.length || Boolean(busy)} loading={busy === p.id}
                    onClick={async () => { const c = await copy(p.id); if (c) setGiving({ program: p.id, ...c }); }}>
                    {giveLabel(athletes, preselect)}
                  </Button>
                  {mine
                    ? <LinkButton size="sm" href="#semaines" icon="check">Dans mes semaines types</LinkButton>
                    : <Button size="sm" icon="copy" disabled={Boolean(busy)} onClick={async () => { if (await copy(p.id)) router.refresh(); }}>Copier dans mes semaines types</Button>}
                </div>
              )}
              {failed === p.id ? <Text size="sm" tone="danger" role="alert">Copie impossible. Réessaie.</Text> : null}
            </li>
          );
        })}
      </ul>
      {shown.length > limit ? (
        <Button block onClick={() => setLimit((n) => n + PAGE)}>Afficher {Math.min(PAGE, shown.length - limit)} programmes de plus · {shown.length - limit} restants</Button>
      ) : null}
    </Stack>
  );
}
