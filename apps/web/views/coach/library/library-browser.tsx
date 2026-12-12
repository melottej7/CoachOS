'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  describeBlock, describeTotals, foldText, LIBRARY_CATEGORIES, LIBRARY_CATEGORY_LABELS, SPORT_LABELS, SPORTS, structureTotals, TEMPLATE_LEVEL_LABELS, TEMPLATE_LEVELS, todayIn,
  type LibraryCategory, type LibraryWorkout, type Sport, type TemplateLevel, isStrength
} from '@coachos/domain';
import { mutate, newKey } from '@/components/api-client';
import { Badge, Button, ChipChoice, EmptyState, Input, LinkButton, MenuItem, Popover, Stack, Text } from '@/design';
import { FavoriteButton } from '@/views/coach/favorite-button';
import { TemplatePreview, UseForm } from './template-preview';
import { cx } from '@/design/cx';
import s from './library.module.css';

export interface LibraryCard {
  id: string; revision: number; category: LibraryCategory; workout: LibraryWorkout; /** D-203 */ favorite?: boolean; meta?: { source: 'foulee'; tier: number; tiers: number; calculated?: boolean } | null;
  /** D-214 : niveau (null = tous niveaux) et copie d’une séance CoachOS. */
  level?: TemplateLevel | null; coachos?: boolean;
  /** D-221 : séance du coach (sinon partagée par un autre coach : lecture seule, « Dupliquer » pour la modifier). */
  mine?: boolean;
}


/**
 * CE-B-01, refonte Chrono (D-154) : séances types du coach. Recherche, sport, catégorie ; pour chacune « Utiliser pour un élève »
 * (élève et date, puis l’éditeur prérempli), « Modifier », et dans « Plus » : pour un groupe (D-042), dupliquer, archiver.
 */
export function LibraryBrowser({ wid, items, athletes, preselect, teams = [] }: {
  wid: string; items: LibraryCard[]; athletes: { id: string; name: string; timeZone: string }[]; preselect?: string;
  /** Groupes avec au moins un élève : « Pour le groupe … » (D-042). */
  teams?: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [sport, setSport] = useState<Sport | ''>('');
  const [cat, setCat] = useState<LibraryCategory | null>(null);
  const [level, setLevel] = useState<TemplateLevel | 'none' | null>(null);
  const [use, setUse] = useState<string | null>(null);
  const [who, setWho] = useState(preselect ?? athletes[0]?.id ?? '');
  const [busy, setBusy] = useState(false);
  /** D-221 : séance ouverte en aperçu (et ouverte sur « Renommer »). */
  const [open, setOpen] = useState<{ id: string; rename: boolean } | null>(null);
  // D-204 : chaque mot doit se trouver (titre, sport ou catégorie), sans accents, dans n’importe quel ordre.
  const words = foldText(q).split(/\s+/).filter(Boolean);
  const kept = items.filter((i) => {
    if ((sport && i.workout.sport !== sport) || (cat && i.category !== cat)) return false;
    // D-214 : un niveau montre ses séances et celles « tous niveaux » ; « Sans niveau » retrouve celles à classer.
    if (level === 'none' ? Boolean(i.level) : level && i.level && i.level !== level) return false;
    const hay = foldText(`${i.workout.title} ${SPORT_LABELS[i.workout.sport]} ${LIBRARY_CATEGORY_LABELS[i.category]} ${i.level ? TEMPLATE_LEVEL_LABELS[i.level] : ''}`);
    return words.every((w) => hay.includes(w));
  });
  const sports = SPORTS.filter((x) => items.some((i) => i.workout.sport === x));
  // D-203 : les favorites en tête, l’ordre alphabétique ensuite.
  const shown = [...kept.filter((i) => i.favorite), ...kept.filter((i) => !i.favorite)];
  const athlete = athletes.find((a) => a.id === who);
  const [date, setDate] = useState(() => todayIn(athlete?.timeZone ?? 'Europe/Brussels'));
  const cats = LIBRARY_CATEGORIES.filter((c) => items.some((i) => i.category === c));
  const leveled = items.some((i) => i.level);
  const opened = open ? items.find((i) => i.id === open.id) : undefined;
  const go = (id: string) => router.push(`/coach/${wid}/athletes/${who}/workouts/new?date=${date}&template=${id}`);
  const badges = (i: LibraryCard) => (
    <>
      <Badge tone="coach">{LIBRARY_CATEGORY_LABELS[i.category]}</Badge>
      {i.level ? <Badge>{TEMPLATE_LEVEL_LABELS[i.level]}</Badge> : null}
      <span>{SPORT_LABELS[i.workout.sport]}</span>
    </>
  );

  async function act(method: 'POST' | 'PATCH', url: string, body: unknown) {
    setBusy(true);
    await mutate(method, url, body, newKey());
    setBusy(false);
    router.refresh();
  }

  if (!items.length) {
    return (
      <EmptyState icon="library" title="Tu n’as pas encore de séance type">
        <span className="ds-hide-narrow">
          Ajoute les séances de départ (fractionné, tempo, côtes, sortie longue, vélo, natation…), copie une séance CoachOS ci-dessous, crée ta
          première séance ou importe ta base existante. En créant la séance d’un élève, coche « Ajouter aussi à mes séances types » : elle t’attendra ici.
        </span>
        <span className="ds-only-narrow">Ajoute les séances de départ ou copie une séance CoachOS ci-dessous.</span>
      </EmptyState>
    );
  }

  return (
    <Stack gap={4}>
      <label className="ds-visually-hidden" htmlFor="lib-q">Rechercher une séance</label>
      <Input id="lib-q" type="search" placeholder="Rechercher une séance" value={q} onChange={(e) => setQ(e.target.value)} />
      {/* D-204 : sports et catégories visibles d’emblée (ils étaient repliés derrière « Filtrer »). */}
      {sports.length > 1 ? (
        <ChipChoice legend="Sport" name="lib-sport" clearable={false} value={sport || 'all'} onChange={(v) => setSport(!v || v === 'all' ? '' : v)}
          options={[{ value: 'all' as const, label: 'Tous' }, ...sports.map((x) => ({ value: x, label: SPORT_LABELS[x] }))]} />
      ) : null}
      {cats.length > 1 ? (
        <ChipChoice legend="Catégorie" name="lib-cat" clearable={false} value={cat ?? 'all'} onChange={(v) => setCat(!v || v === 'all' ? null : v)}
          options={[{ value: 'all' as const, label: 'Toutes' }, ...cats.map((c) => ({ value: c, label: LIBRARY_CATEGORY_LABELS[c] }))]} />
      ) : null}
      {leveled ? (
        <ChipChoice legend="Niveau" name="lib-level" clearable={false} value={level ?? 'all'} onChange={(v) => setLevel(!v || v === 'all' ? null : v)}
          options={[{ value: 'all' as const, label: 'Tous niveaux' }, ...TEMPLATE_LEVELS.map((l) => ({ value: l, label: TEMPLATE_LEVEL_LABELS[l] })), { value: 'none' as const, label: 'Sans niveau' }]} />
      ) : null}
      <Text size="sm" muted role="status">{shown.length === items.length ? `${items.length} séance${items.length > 1 ? 's' : ''}` : `${shown.length} sur ${items.length}`}</Text>
      {shown.length ? (
        <ul className={s.grid}>
          {shown.map((i) => {
            const t = structureTotals(i.workout.intervals, { sport: i.workout.sport });
            return (
              <li key={i.id} className={cx(s.card, opened?.id === i.id && s.cardOn)}>
                <div className={s.cardTop}>
                  {badges(i)}
                  {i.coachos ? <span className={s.src} title="Copiée depuis les séances CoachOS ; c’est la tienne, modifie-la librement">Copie CoachOS</span> : null}
                  {i.meta?.source === 'foulee' ? <span className={s.src} title="Repère pour toi seul, jamais montré à l’élève">Foulée · palier {i.meta.tier}/{i.meta.tiers}{i.meta.calculated ? ' · calculé' : ''}</span> : null}
                  <FavoriteButton className={s.cardStar} url={`/api/v1/workspaces/${wid}/templates/${i.id}/favorite`} on={Boolean(i.favorite)} name={i.workout.title} />
                </div>
                <h3 className={s.title}>
                  <button type="button" className={s.open} onClick={() => setOpen({ id: i.id, rename: false })} aria-haspopup="dialog">{i.workout.title}</button>
                </h3>
                <span className={s.total}>{i.workout.intervals.length ? describeTotals(t) : i.workout.durationSeconds ? `${Math.round(i.workout.durationSeconds / 60)} min` : 'Durée libre'}</span>
                {i.workout.intervals.length ? (
                  <ol className={s.blocks}>{i.workout.intervals.slice(0, 4).map((b, k) => <li key={k}>{describeBlock(b, i.workout.sport)}</li>)}{i.workout.intervals.length > 4 ? <li>…</li> : null}</ol>
                ) : i.workout.instructions ? <p className={s.blocksText}>{i.workout.instructions.slice(0, 140)}{i.workout.instructions.length > 140 ? '…' : ''}</p> : null}
                <span className={s.peek} aria-hidden="true">{isStrength(i.workout.sport) && i.workout.intervals.length > 1 ? `Voir les ${i.workout.intervals.length} exercices ›` : 'Voir la séance ›'}</span>
                {use === i.id ? (
                  <UseForm label={`Utiliser « ${i.workout.title} »`} idPrefix={`use-${i.id}`} athletes={athletes} who={who} setWho={setWho} date={date} setDate={setDate}
                    onSubmit={() => go(i.id)} onCancel={() => setUse(null)} />
                ) : (
                  <div className={s.cardActions}>
                    <Button size="sm" variant="primary" onClick={() => setUse(i.id)} disabled={!athletes.length}>Utiliser pour un élève</Button>
                    <LinkButton size="sm" href={`/coach/${wid}/library/${i.id}`} icon="edit">Modifier</LinkButton>
                    <Popover label={`Plus d’actions pour « ${i.workout.title} »`} icon="more" iconOnly>
                      {(close) => (
                        <>
                          {i.mine !== false ? <MenuItem icon="edit" onClick={() => { close(); setOpen({ id: i.id, rename: true }); }}>Renommer</MenuItem> : null}
                          {teams.map((t) => (
                            <MenuItem key={t.id} icon="users" onClick={() => { close(); router.push(`/coach/${wid}/groups/${t.id}/sessions/new?modele=${i.id}`); }}>Pour le groupe « {t.name} »</MenuItem>
                          ))}
                          <MenuItem icon="copy" disabled={busy} onClick={() => { close(); void act('POST', `/api/v1/workspaces/${wid}/templates`, { category: i.category, level: i.level ?? null, workout: { ...i.workout, title: `${i.workout.title} (copie)`.slice(0, 120) } }); }}>Dupliquer</MenuItem>
                          <MenuItem icon="trash" tone="danger" disabled={busy} onClick={() => {
                            close();
                            if (window.confirm(`Archiver « ${i.workout.title} » ? Les séances déjà créées ne changent pas.`)) void act('PATCH', `/api/v1/workspaces/${wid}/templates/${i.id}`, { expectedRevision: i.revision, archive: true });
                          }}>Archiver</MenuItem>
                        </>
                      )}
                    </Popover>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      ) : <Text muted>Aucune séance ne correspond.</Text>}
      {opened ? (
        <TemplatePreview key={opened.id} wid={wid} id={opened.id} revision={opened.revision} workout={opened.workout} badges={badges(opened)}
          editable={opened.mine !== false} rename={open?.rename} onClose={() => { setOpen(null); setUse(null); }} onSaved={() => router.refresh()}
          footer={(close) => use === opened.id ? (
            <UseForm label={`Utiliser « ${opened.workout.title} »`} idPrefix={`pv-${opened.id}`} athletes={athletes} who={who} setWho={setWho} date={date} setDate={setDate}
              onSubmit={() => { close(); go(opened.id); }} onCancel={() => setUse(null)} />
          ) : (
            <>
              <LinkButton size="sm" href={`/coach/${wid}/library/${opened.id}`} icon="edit">{opened.mine !== false ? 'Modifier' : 'Voir dans l’éditeur'}</LinkButton>
              <Button size="sm" variant="primary" onClick={() => setUse(opened.id)} disabled={!athletes.length}>Utiliser pour un élève</Button>
            </>
          )} />
      ) : null}
      {!athletes.length ? <Text size="sm" muted>Ajoute un élève pour utiliser une séance type.</Text> : null}
    </Stack>
  );
}

/** Ajouter les séances de départ. */
export function StarterButton({ wid }: { wid: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button icon="plus" loading={busy} onClick={async () => {
      setBusy(true);
      await mutate('POST', `/api/v1/workspaces/${wid}/templates/starter`, {}, newKey());
      setBusy(false);
      router.refresh();
    }}>Ajouter les séances de départ</Button>
  );
}

/** D-068 : importer la bibliothèque Foulée (324 séances en 79 familles, par paliers). Rien n’est doublé. */
export function FouleeButton({ wid, outdated = 0 }: { wid: string; outdated?: number }) {
  const router = useRouter();
  const [state, setState] = useState<'idle' | 'busy' | string>('idle');
  const ask = outdated
    ? `Mettre à jour ${outdated} séance${outdated > 1 ? 's' : ''} Foulée de fractionné court (30"/30", 200 m, 300 m) : la zone passe de Z7 (vitesse) à Z6 (VMA), comme dans tes programmes ? Seules les séances que tu n’as pas modifiées changent ; les programmes déjà donnés aux élèves ne bougent pas.`
    : 'Importer la bibliothèque Foulée (324 séances de course en 79 familles, par paliers) dans ta bibliothèque ? Les séances déjà présentes ne sont pas doublées.';
  return (
    <>
      <Button icon="download" loading={state === 'busy'} onClick={async () => {
        if (!window.confirm(ask)) return;
        setState('busy');
        const r = await mutate<{ added: number; skipped: number; updated: number }>('POST', `/api/v1/workspaces/${wid}/templates/foulee`, {}, newKey());
        const pl = (n: number) => (n > 1 ? 's' : '');
        setState(!r.ok ? 'Import impossible. Réessaie.'
          : [r.data.added ? `${r.data.added} séance${pl(r.data.added)} ajoutée${pl(r.data.added)}` : '', r.data.updated ? `${r.data.updated} mise${pl(r.data.updated)} à jour` : '', r.data.skipped && !r.data.updated ? `${r.data.skipped} déjà là` : ''].filter(Boolean).join(', ') + '.');
        router.refresh();
      }}>{outdated ? `Mettre à jour Foulée (${outdated})` : 'Importer la bibliothèque Foulée'}</Button>
      {state !== 'idle' && state !== 'busy' ? <Text as="span" size="sm" muted role="status">{state}</Text> : null}
    </>
  );
}
