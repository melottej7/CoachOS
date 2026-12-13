'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { addDays, formatShortDate, publishedSeenText, todayIn, weekStart } from '@coachos/domain';
import { useIntent } from '@/components/use-intent';
import { AnchorButton, Banner, Button, Cluster, Field, Grid, Select, Stack, Text } from '@/design';

// D-234 et D-237 : donner un programme à un élève, à l’import ou depuis la bibliothèque. Toujours en brouillons ; publier reste un geste à part.

/** `joined` : l’élève a rejoint l’espace ; sinon ses séances publiées l’attendent (audit UX du 13 décembre). */
export interface GiveAthlete { id: string; name: string; timeZone: string; joined?: boolean }

export const pl = (n: number, one: string, many = `${one}s`) => `${n} ${n > 1 ? many : one}`;
export const errText = (e: ReturnType<typeof useIntent>['error']) => (e ? (e.kind === 'error' ? (e.fields[0]?.rule ?? e.message) : 'Connexion perdue. Réessaie.') : null);
export const firstOf = (name: string) => name.split(' ')[0] ?? name;
/** Audit UX du 13 décembre : venu du dossier d’un élève, le bouton dit pour qui (« Préparer pour Noé »). */
export const giveLabel = (athletes: GiveAthlete[], preselect?: string) => {
  const a = preselect ? athletes.find((x) => x.id === preselect) : undefined;
  return a ? `Préparer pour ${firstOf(a.name)}` : 'Donner à un élève';
};

/** Lundis proposés : cette semaine et les 26 suivantes, plus le lundi demandé s’il est hors de cette liste. */
export function StartField({ id, today, value, onChange }: { id: string; today: string; value: string; onChange: (monday: string) => void }) {
  const now = weekStart(today);
  const mondays = [...new Set([value, ...Array.from({ length: 27 }, (_, i) => addDays(now, i * 7))])].sort();
  return (
    <Field id={id} label="Sa première semaine commence">
      <Select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        {mondays.map((m) => {
          const gap = Math.round((Date.parse(m) - Date.parse(now)) / 604_800_000);
          return <option key={m} value={m}>Lun {formatShortDate(m)}{gap === 0 ? ' (cette semaine)' : gap === 1 ? ' (semaine prochaine)' : ''}</option>;
        })}
      </Select>
    </Field>
  );
}

/** Publication par lots : le serveur accepte 50 séances à la fois. */
const PUBLISH_MAX = 50;

/** Après le don : voir le calendrier, tout publier en une fois (geste explicite, en deux temps), ou donner à quelqu’un d’autre. */
export function GivenBanner({ wid, aid, first, monday, ids, joined = true, onOther }: { wid: string; aid: string; first: string; monday: string; ids: string[]; joined?: boolean; onOther?: () => void }) {
  const router = useRouter();
  const { run, pending, error } = useIntent<unknown>();
  const [ask, setAsk] = useState(false);
  const [left, setLeft] = useState(ids);
  async function publish() {
    let rest = left;
    while (rest.length) {
      const lot = rest.slice(0, PUBLISH_MAX);
      if (!(await run('POST', `/api/v1/workspaces/${wid}/athletes/${aid}/publications`, { changes: lot.map((id) => ({ id, revision: 1 })) }))) return;
      rest = rest.slice(lot.length);
      setLeft(rest);
    }
    setAsk(false);
    router.refresh();
  }
  const published = !left.length;
  return (
    <Banner tone="success" title={published ? `${pl(ids.length, 'séance publiée', 'séances publiées')} : ${publishedSeenText(first, ids.length, joined)}` : `${pl(ids.length, 'brouillon ajouté', 'brouillons ajoutés')} chez ${first}`}>
      <Stack gap={3}>
        {published ? null : <span>{first} ne voit encore rien. Relis dans le calendrier et publie semaine par semaine, ou publie tout d’un coup.</span>}
        {errText(error) ? <Text size="sm" tone="danger" role="alert">{errText(error)}</Text> : null}
        <Cluster gap={2}>
          <AnchorButton href={`/coach/${wid}/calendar?athlete=${aid}&week=${monday}`} size="sm" icon="calendar">Voir la semaine de {first}</AnchorButton>
          {published ? null : ask ? (
            <>
              <Button size="sm" variant="primary" icon="send" loading={pending} onClick={() => void publish()}>Oui, publier pour {first}</Button>
              <Button size="sm" variant="ghost" disabled={pending} onClick={() => setAsk(false)}>Pas encore</Button>
            </>
          ) : <Button size="sm" icon="send" onClick={() => setAsk(true)}>Publier {left.length > 1 ? `les ${left.length} séances` : 'la séance'}</Button>}
          {published && !joined ? <AnchorButton href={`/coach/${wid}/athletes/${aid}#inv`} size="sm" variant="primary" icon="send">Inviter {first}</AnchorButton> : null}
          {onOther && !ask ? <Button size="sm" variant="ghost" disabled={pending} onClick={onOther}>Donner aussi à un autre élève</Button> : null}
        </Cluster>
      </Stack>
    </Banner>
  );
}

/** D-237 : donner un programme de la bibliothèque à un élève, sans passer par son calendrier. */
export function GiveTemplate({ wid, template, athletes, preselect, onClose }: { wid: string; template: { id: string; title: string; offsets: number[] }; athletes: GiveAthlete[]; preselect?: string; onClose: () => void }) {
  const router = useRouter();
  const { run, pending, error } = useIntent<{ created: { workoutId: string }[] }>();
  const [aid, setAid] = useState(athletes.some((a) => a.id === preselect) ? preselect! : '');
  const [start, setStart] = useState<string | null>(null);
  const [given, setGiven] = useState<{ aid: string; first: string; monday: string; ids: string[]; joined?: boolean } | null>(null);
  const athlete = athletes.find((a) => a.id === aid) ?? null;
  const today = athlete ? todayIn(athlete.timeZone) : null;
  // Le lundi même, on commence cette semaine ; sinon la semaine prochaine, pour ne rien placer dans le passé.
  const monday = today ? (start ?? (weekStart(today) === today ? today : addDays(weekStart(today), 7))) : null;
  const past = today && monday ? template.offsets.filter((o) => addDays(monday, o) < today).length : 0;
  const first = athlete ? firstOf(athlete.name) : '';
  const n = template.offsets.length;

  if (given) {
    return <GivenBanner key={given.aid + given.monday} wid={wid} {...given} onOther={athletes.length > 1 ? () => { setGiven(null); setAid(''); setStart(null); } : undefined} />;
  }
  return (
    <Stack gap={3} role="group" aria-label={`Donner « ${template.title} » à un élève`}>
      <Grid min={220} gap={4}>
        <Field id={`give-to-${template.id}`} label="Quel élève ?">
          <Select id={`give-to-${template.id}`} value={aid} autoFocus onChange={(e) => { setAid(e.target.value); setStart(null); }}>
            <option value="">Choisis un élève</option>
            {athletes.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </Select>
        </Field>
        {today && monday ? <StartField id={`give-start-${template.id}`} today={today} value={monday} onChange={setStart} /> : null}
      </Grid>
      {past ? <Banner tone="warning">{pl(past, 'séance tombe', 'séances tombent')} un jour déjà passé. Choisis la semaine prochaine pour les éviter.</Banner> : null}
      {athlete ? <Text size="sm" muted>{first} ne voit rien avant que tu publies. Les séances déjà prévues restent en place.</Text> : null}
      {errText(error) ? <Text size="sm" tone="danger" role="alert">{errText(error)}</Text> : null}
      <Cluster gap={2}>
        <Button variant="primary" icon="check" loading={pending} disabled={!athlete || !monday}
          onClick={async () => {
            if (!athlete || !monday) return;
            const r = await run('POST', `/api/v1/workspaces/${wid}/week-templates/${template.id}/apply`, { athleteId: athlete.id, monday });
            if (r) { setGiven({ aid: athlete.id, first, monday, joined: athlete.joined ?? true, ids: r.created.map((c) => c.workoutId) }); router.refresh(); }
          }}>
          {athlete ? `Ajouter ${pl(n, 'brouillon')} chez ${first}` : `Ajouter ${pl(n, 'brouillon')}`}
        </Button>
        <Button variant="ghost" disabled={pending} onClick={onClose}>Annuler</Button>
      </Cluster>
    </Stack>
  );
}
