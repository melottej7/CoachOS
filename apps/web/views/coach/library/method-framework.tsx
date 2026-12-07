'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  LEVELS, METHOD_LEVEL_EXAMPLES, METHOD_LEVEL_LABELS, METHOD_PRINCIPLE_EXAMPLES, METHOD_PRINCIPLES_MAX, METHOD_SPORT_EXAMPLES, SPORTS, SPORT_LABELS,
  type CoachMethod, type Level, type Sport,
} from '@coachos/domain';
import { useIntent } from '@/components/use-intent';
import { Button, Cluster, Field, Heading, IconButton, Input, Stack, Text, Textarea } from '@/design';
import s from './library.module.css';

/**
 * D-275 · La méthode du coach, du général au particulier : sa méthode en une phrase et ses grands principes, puis ce
 * qu’elle devient selon le niveau (les quatre niveaux de la fiche élève) et selon le sport. Tout est court et facultatif ;
 * « Partir d’un exemple » remplit les cases vides, à corriger. Rien n’est enregistré sans « Enregistrer ».
 */
export function MethodFramework({ wid, version, method }: { wid: string; version: number; method: CoachMethod }) {
  const router = useRouter();
  const { run, pending, error } = useIntent<{ version: number }>();
  const [philosophy, setPhilosophy] = useState(method.philosophy ?? '');
  const [principles, setPrinciples] = useState<string[]>(method.principles ?? []);
  const [levels, setLevels] = useState<Record<Level, string>>(() => Object.fromEntries(LEVELS.map((l) => [l, method.levels?.[l] ?? ''])) as Record<Level, string>);
  const [sports, setSports] = useState<Record<Sport, string>>(() => Object.fromEntries(SPORTS.map((x) => [x, method.sports?.[x] ?? ''])) as Record<Sport, string>);
  const [open, setOpen] = useState<Sport[]>(() => SPORTS.filter((x) => method.sports?.[x]));
  const [saved, setSaved] = useState(false);

  const next: CoachMethod = {
    ...method,
    philosophy: philosophy.trim() || null,
    principles: principles.map((p) => p.trim()).filter(Boolean),
    levels: Object.fromEntries(LEVELS.map((l) => [l, levels[l].trim() || null])) as CoachMethod['levels'],
    sports: Object.fromEntries(SPORTS.map((x) => [x, open.includes(x) ? sports[x].trim() || null : null])) as CoachMethod['sports'],
  };
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const changed = next.philosophy !== (method.philosophy ?? null) || !same(next.principles, method.principles ?? [])
    || LEVELS.some((l) => next.levels[l] !== (method.levels?.[l] ?? null)) || SPORTS.some((x) => next.sports[x] !== (method.sports?.[x] ?? null));
  const touch = () => setSaved(false);
  const empty = !philosophy.trim() && !principles.some((p) => p.trim()) && LEVELS.every((l) => !levels[l].trim());

  async function save() {
    const r = await run('PUT', `/api/v1/workspaces/${wid}/method`, { expectedVersion: version, method: next, reason: 'Méthode générale, niveaux et sports' });
    if (r) { setSaved(true); router.refresh(); }
  }
  function example() {
    touch();
    setPrinciples((p) => (p.some((x) => x.trim()) ? p : [...METHOD_PRINCIPLE_EXAMPLES]));
    setLevels((v) => Object.fromEntries(LEVELS.map((l) => [l, v[l].trim() ? v[l] : METHOD_LEVEL_EXAMPLES[l]])) as Record<Level, string>);
  }
  const SaveBar = () => (
    <Cluster gap={2} align="center">
      <Button type="submit" size="sm" variant="primary" loading={pending} disabled={!changed}>Enregistrer</Button>
      {saved && !changed ? <Text as="span" size="sm" tone="success" role="status">Enregistré.</Text> : null}
      {error ? <Text as="span" size="sm" tone="danger" role="alert">{error.kind === 'error' ? (error.fields[0]?.rule ?? error.message) : 'Connexion perdue. Réessaie.'}</Text> : null}
    </Cluster>
  );

  return (
    <form onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <Stack gap={8}>
        <Stack as="section" gap={4} aria-labelledby="m-general">
          <Cluster between gap={2} align="center">
            <Heading level={2} size={3} id="m-general">1 · Ma méthode générale</Heading>
            {empty ? <Button size="sm" icon="bolt" onClick={example}>Partir d’un exemple</Button> : null}
          </Cluster>
          <Field id="m-philosophy" label="En une phrase" hint="ex. « La régularité avant l’intensité. »">
            <Textarea id="m-philosophy" rows={2} maxLength={500} value={philosophy} onChange={(e) => { touch(); setPhilosophy(e.target.value); }} hasHint />
          </Field>
          <Stack gap={2}>
            <Text strong id="m-principles">Mes grands principes</Text>
            {principles.length ? (
              <ol className={s.principles} aria-labelledby="m-principles">
                {principles.map((p, i) => (
                  <li key={i} className={s.principle}>
                    <span className={s.principleN} aria-hidden="true">{i + 1}</span>
                    <label className="ds-visually-hidden" htmlFor={`m-principle-${i}`}>Principe {i + 1}</label>
                    <Input id={`m-principle-${i}`} maxLength={160} value={p} placeholder={METHOD_PRINCIPLE_EXAMPLES[i % METHOD_PRINCIPLE_EXAMPLES.length]}
                      onChange={(e) => { touch(); setPrinciples((v) => v.map((x, k) => (k === i ? e.target.value : x))); }} />
                    <IconButton icon="close" size="sm" label={`Retirer le principe ${i + 1}`} onClick={() => { touch(); setPrinciples((v) => v.filter((_, k) => k !== i)); }} />
                  </li>
                ))}
              </ol>
            ) : <Text size="sm" muted>Trois à cinq phrases courtes : ce qui vaut pour tous tes élèves.</Text>}
            {principles.length < METHOD_PRINCIPLES_MAX ? <Cluster><Button size="sm" icon="plus" onClick={() => { touch(); setPrinciples((v) => [...v, '']); }}>Ajouter un principe</Button></Cluster> : null}
          </Stack>
          <SaveBar />
        </Stack>

        <Stack as="section" gap={4} aria-labelledby="m-levels">
          <Stack gap={1}>
            <Heading level={2} size={3} id="m-levels">2 · Selon le niveau</Heading>
            <Text size="sm" muted>Fréquence, volume, intensité, progression : ce qui change d’un niveau à l’autre.</Text>
          </Stack>
          <div className={s.levels}>
            {LEVELS.map((l) => (
              <Field key={l} id={`m-level-${l}`} label={METHOD_LEVEL_LABELS[l].label} hint={METHOD_LEVEL_LABELS[l].who}>
                <Textarea id={`m-level-${l}`} rows={4} maxLength={400} value={levels[l]} placeholder={METHOD_LEVEL_EXAMPLES[l]} hasHint
                  onChange={(e) => { touch(); setLevels((v) => ({ ...v, [l]: e.target.value })); }} />
              </Field>
            ))}
          </div>
          <SaveBar />
        </Stack>

        <Stack as="section" gap={4} aria-labelledby="m-sports">
          <Stack gap={1}>
            <Heading level={2} size={3} id="m-sports">3 · Selon le sport</Heading>
            <Text size="sm" muted>Ce qui est propre à chaque sport que tu encadres.</Text>
          </Stack>
          {open.length ? (
            <div className={s.levels}>
              {open.map((x) => (
                <Field key={x} id={`m-sport-${x}`} label={SPORT_LABELS[x]}>
                  <Textarea id={`m-sport-${x}`} rows={3} maxLength={400} value={sports[x]} placeholder={METHOD_SPORT_EXAMPLES[x]}
                    onChange={(e) => { touch(); setSports((v) => ({ ...v, [x]: e.target.value })); }} />
                </Field>
              ))}
            </div>
          ) : null}
          {open.length < SPORTS.length ? (
            <Cluster gap={2} role="group" aria-label="Ajouter un sport">
              {SPORTS.filter((x) => !open.includes(x)).map((x) => <Button key={x} size="sm" icon="plus" onClick={() => { touch(); setOpen((v) => [...v, x]); }}>{SPORT_LABELS[x]}</Button>)}
            </Cluster>
          ) : null}
          <SaveBar />
        </Stack>
      </Stack>
    </form>
  );
}
