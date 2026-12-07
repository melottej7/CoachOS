'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  chainLabel, exactPickerItem, exerciseFits, favoritesFirst, exerciseHasVideo, exerciseKey, foldText, formatShortDate, GYM_CHAINS, MACHINE_LEVEL_LABELS, machineInGym, machineLibrary,
  MUSCLE_SHORT, MUSCLES, pickerItems, pickerMuscles, pushRecentExercises, recentPickerItems, searchPicker,
  type AthleteGear, type LastDone, type Muscle, type PickerFilter, type PickerGym, type PickerItem,
} from '@coachos/domain';
import { mutate, newKey } from '@/components/api-client';
import { Badge, Banner, Button, IconButton, Input, Text } from '@/design';
import { cx } from '@/design/cx';
import { ExerciseMedia, MachineSteps } from '@/views/athlete/exercise-howto';
import { FavoriteButton } from '@/views/coach/favorite-button';
import { ExerciseThumb } from '@/views/shared/exercise-thumb';
import type { ExerciseOption } from './exercise-option';
import s from './exercise-picker.module.css';

/**
 * D-199 · Un seul sélecteur d’exercices dans la séance (il remplace la liste native et le panneau « Machines », D-181).
 * Recherche instantanée dans les exercices du coach et les machines à la fois, récents en tête, pastilles par groupe,
 * exercices touchés dans l’ordre de la séance, création à la volée, aperçu (consignes, vidéo) sans fermer.
 * Un exercice de machine absent de la bibliothèque y entre à l’ajout. La salle et les récents sont retenus sur l’appareil.
 */
export type Gym = PickerGym;
const GYM_KEY = 'coachos:salle';
const VIEW_KEY = 'coachos:exercices-vue';
const recentsKey = (wid: string) => `coachos:exercices-recents:${wid}`;
export function readGym(): Gym {
  try { const v = localStorage.getItem(GYM_KEY); return v === 'basic-fit-be' ? v : 'all'; } catch { return 'all'; }
}
function keep(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* stockage indisponible */ }
}
function readRecents(wid: string): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(recentsKey(wid)) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 12) : [];
  } catch { return []; }
}

/** Un exercice choisi : relié à la bibliothèque (`id`), ou écrit tel quel (`id` nul). */
export interface PickedExercise { id: string | null; name: string; option?: ExerciseOption }
/** `machineKey` : clé du catalogue CoachOS (machine, ou depuis D-209 départ, gainage et poids du corps) à ajouter à la bibliothèque. */
interface Chosen { key: string; id: string | null; name: string; machineKey: string | null }

export function ExercisePicker({ wid, mode, mine, gym, onGym, inSession, last = {}, gear = null, athleteFirst, onPick, onCreate, onClose }: {
  wid: string;
  /** « many » : ajouter plusieurs exercices à la séance, dans l’ordre des touchers ; « one » : choisir celui d’une étape. */
  mode: 'many' | 'one';
  mine: ExerciseOption[];
  gym: Gym; onGym: (g: Gym) => void;
  /** Noms (en minuscules) des exercices déjà dans la séance. */
  inSession: Set<string>;
  /** D-112 : dernière fois de l’élève, par exercice. */
  last?: Record<string, LastDone>;
  /** D-111 : matériel de l’élève, pour signaler ce qu’il n’a pas. */
  gear?: AthleteGear | null;
  athleteFirst?: string;
  onPick: (items: PickedExercise[]) => void;
  /** Crée l’exercice dans la bibliothèque ; rend l’exercice, ou un message d’échec. */
  onCreate: (name: string, muscle: Muscle) => Promise<ExerciseOption | string>;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<PickerFilter>('all');
  const [chosen, setChosen] = useState<Chosen[]>([]);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  // Créer un exercice : proposé d’office quand rien ne correspond, sur demande sinon (pour ne pas encombrer les résultats).
  const [creating, setCreating] = useState(false);
  const [recents, setRecents] = useState<string[]>([]);
  useEffect(() => {
    ref.current?.showModal();
    setRecents(readRecents(wid));
    try { if (localStorage.getItem(VIEW_KEY) === 'machines') setFilter('machines'); } catch { /* stockage indisponible */ }
    // Au clavier, on écrit tout de suite ; au doigt, le clavier ne recouvre pas la liste avant qu’on le demande.
    if (window.matchMedia('(pointer: fine)').matches) ref.current?.querySelector<HTMLInputElement>('#xp-q')?.focus();
  }, [wid]);

  const items = useMemo(() => pickerItems(mine, gym), [mine, gym]);
  const options = useMemo(() => new Map(mine.map((x) => [x.id, x])), [mine]);
  const words = foldText(q).split(/\s+/).filter(Boolean);
  const shown = filter === 'machines' ? [] : searchPicker(items, q, filter);
  // D-203 : sans recherche, les favoris passent en tête de « Mes exercices » ; avec, le classement de la recherche prime.
  const mineShown = shown.filter((i) => i.source === 'mine');
  const own = words.length ? mineShown : favoritesFirst(mineShown);
  const favorites = !words.length && filter === 'all' ? items.filter((i) => i.favorite) : [];
  const fromGym = shown.filter((i) => i.source === 'machine');
  // D-209 : le catalogue CoachOS hors machines, montré quand on cherche ou qu’on choisit un groupe (sinon la liste serait sans fin).
  const fromCatalog = words.length || filter !== 'all' ? shown.filter((i) => i.source === 'catalog') : [];
  const recent = !words.length && filter === 'all' ? recentPickerItems(items.filter((i) => i.source === 'mine'), recents) : [];
  const muscles = pickerMuscles(items);

  // Vue « Machines » : la salle machine par machine, comme sur place ; un exercice déjà dans la bibliothèque y garde sa place.
  const lib = useMemo(() => machineLibrary(), []);
  const mineByStarter = useMemo(() => new Map(mine.filter((x) => x.starterKey).map((x) => [x.starterKey!, x])), [mine]);
  const mineByName = useMemo(() => new Map(mine.map((x) => [foldText(x.name), x])), [mine]);
  const byKey = useMemo(() => new Map(items.map((i) => [i.key, i])), [items]);
  const groups = filter !== 'machines' ? [] : lib.map((g) => ({
    ...g,
    machines: g.machines
      .filter(({ machine }) => machineInGym(machine.chains, gym))
      .map((m) => ({
        ...m,
        rows: m.exercises
          .filter((e) => { const hay = foldText(`${e.name} ${e.muscles} ${m.machine.en} ${m.machine.name}`); return words.every((w) => hay.includes(w)); })
          .map((e): PickerItem | null => {
            const mineOne = mineByStarter.get(e.key) ?? mineByName.get(foldText(e.name));
            return byKey.get(mineOne ? `m:${mineOne.id}` : `k:${e.key}`) ?? null;
          })
          .filter((x): x is PickerItem => Boolean(x)),
      }))
      .filter((m) => m.rows.length),
  })).filter((g) => g.machines.length);
  const visible = filter === 'machines' ? groups.flatMap((g) => g.machines.flatMap((m) => m.rows)) : [...own, ...fromCatalog, ...fromGym];

  const typed = q.trim().slice(0, 80);
  const canCreate = Boolean(typed) && !exactPickerItem(items, typed) && !chosen.some((c) => foldText(c.name) === foldText(typed));

  function finish(list: PickedExercise[]) {
    keep(recentsKey(wid), JSON.stringify(pushRecentExercises(recents, list.map((x) => x.name))));
    onPick(list);
  }
  async function confirm(list: Chosen[]) {
    if (!list.length || busy) return;
    setBusy(true); setFailed(null);
    const keys = list.filter((c) => c.machineKey).map((c) => c.machineKey!);
    let added = new Map<string, { id: string; name: string }>();
    if (keys.length) {
      const r = await mutate<{ items: { key: string; id: string; name: string }[] }>('POST', `/api/v1/workspaces/${wid}/exercises/machines`, { keys }, newKey());
      if (!r.ok) { setBusy(false); setFailed('Ajout impossible. Vérifie la connexion et réessaie.'); return; }
      added = new Map(r.data.items.map((x) => [x.key, x]));
    }
    setBusy(false);
    finish(list.flatMap((c): PickedExercise[] => {
      if (!c.machineKey) return [{ id: c.id, name: c.name, option: c.id ? options.get(c.id) : undefined }];
      const hit = added.get(c.machineKey);
      const item = byKey.get(c.key);
      const muscle = item?.machine?.muscle ?? item?.catalog?.muscle;
      const equipment = item?.catalog ? item.catalog.equipment : ['machine' as const];
      const instructions = item?.catalog?.instructions ?? null;
      return hit ? [{ id: hit.id, name: hit.name, option: { id: hit.id, name: hit.name, muscle, equipment, starterKey: c.machineKey, useBaseVideo: true, instructions } }] : [];
    }));
  }
  function pick(c: Chosen) {
    if (mode === 'one') { void confirm([c]); return; }
    setChosen((p) => (p.some((x) => x.key === c.key) ? p.filter((x) => x.key !== c.key) : [...p, c]));
  }
  const toggle = (i: PickerItem) => pick({ key: i.key, id: i.id, name: i.name, machineKey: i.machine?.key ?? i.catalog?.key ?? null });
  async function create(muscle: Muscle) {
    setBusy(true); setFailed(null);
    const r = await onCreate(typed, muscle);
    setBusy(false);
    if (typeof r === 'string') { setFailed(r); return; }
    setQ(''); setCreating(false);
    if (mode === 'one') { finish([{ id: r.id, name: r.name, option: r }]); return; }
    setChosen((p) => [...p, { key: `m:${r.id}`, id: r.id, name: r.name, machineKey: null }]);
  }
  function addAsWritten() {
    const c: Chosen = { key: `f:${foldText(typed)}`, id: null, name: typed, machineKey: null };
    setQ(''); setCreating(false);
    if (mode === 'one') { finish([{ id: null, name: typed }]); return; }
    setChosen((p) => [...p, c]);
  }
  const choose = (f: PickerFilter) => { setFilter(f); setInfo(null); keep(VIEW_KEY, f === 'machines' ? 'machines' : 'all'); };

  const row = (i: PickerItem, scope: string) => {
    const n = chosen.findIndex((c) => c.key === i.key);
    const there = inSession.has(i.name.toLowerCase());
    const o = i.id ? options.get(i.id) : undefined;
    const done = i.id ? last[exerciseKey(i.id, i.name)] : undefined;
    const noGear = o && gear ? exerciseFits(o.equipment ?? [], gear) === false : false;
    const video = i.machine ? false : o ? exerciseHasVideo({ videoUrl: o.videoUrl ?? null, clipId: o.clipId ?? null, starterKey: o.starterKey ?? null, useBaseVideo: o.useBaseVideo ?? true }) : false;
    const rk = `${scope}:${i.key}`;
    const media = { id: i.id ?? '', name: i.name, videoUrl: o?.videoUrl ?? null, clipId: o?.clipId ?? null, starterKey: i.machine?.key ?? i.catalog?.key ?? o?.starterKey ?? null, useBaseVideo: o?.useBaseVideo ?? true };
    const empty = !i.machine && !i.catalog && !video && !o?.instructions && !o?.starterKey && !o?.tips;
    return (
      <li key={rk} className={s.row}>
        <button type="button" className={cx(s.ex, n >= 0 && s.exOn)} aria-pressed={mode === 'many' ? n >= 0 : undefined} disabled={busy} onClick={() => toggle(i)}>
          <span className={s.mark} aria-hidden="true">{n >= 0 ? n + 1 : '+'}</span>
          <ExerciseThumb motionKey={i.machine?.key ?? i.catalog?.key ?? o?.starterKey} muscle={i.muscle} />
          <span className={s.exText}>
            <span className={s.exName}>{i.name}</span>
            <span className={s.exMeta}>{i.machine ? `${i.machine.muscles} · ${MACHINE_LEVEL_LABELS[i.machine.level]}` : i.meta}{video ? ' · vidéo' : ''}</span>
            {done ? <span className={s.exMeta}>Dernière fois{athleteFirst ? ` de ${athleteFirst}` : ''} : {done.text} ({formatShortDate(done.date)})</span> : null}
          </span>
          {there ? <Badge>Déjà dans la séance</Badge> : noGear ? <Badge tone="warning">Matériel absent</Badge> : null}
        </button>
        <span className={s.rowTools}>
        {i.id ? <FavoriteButton url={`/api/v1/workspaces/${wid}/exercises/${i.id}/favorite`} on={i.favorite} name={i.name} /> : null}
        <IconButton icon="info" size="sm" label={`Aperçu : ${i.name}`} aria-expanded={info === rk} onClick={() => setInfo(info === rk ? null : rk)} />
        </span>
        {info === rk ? (
          <div className={s.preview}>
            <ExerciseMedia wid={wid} exercise={media} coach />
            <MachineSteps coach exercise={{ starterKey: media.starterKey, instructions: i.catalog?.instructions ?? o?.instructions ?? null, tips: o?.tips }} />
            {empty ? <Text size="sm" muted>Pas encore de consignes ni de vidéo. Tu les ajoutes quand tu veux dans Bibliothèque › Exercices.</Text> : null}
          </div>
        ) : null}
      </li>
    );
  };

  return (
    <dialog ref={ref} className={s.sheet} aria-labelledby="xp-title" onClose={onClose} onCancel={onClose}>
      <div className={s.head}>
        <h2 id="xp-title" className={s.title}>{mode === 'many' ? 'Ajouter des exercices' : 'Choisir un exercice'}</h2>
        <IconButton icon="close" label="Fermer" onClick={() => ref.current?.close()} />
      </div>
      <div className={s.tools}>
        <label className="ds-visually-hidden" htmlFor="xp-q">Chercher un exercice ou une machine</label>
        <Input id="xp-q" type="search" placeholder="Chercher : squat, presse, dos, élastique…" autoComplete="off" value={q} onChange={(e) => { setQ(e.target.value); setCreating(false); }}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return;
            // Le panneau vit dans le formulaire de la séance : Entrée ne doit jamais l’enregistrer.
            e.preventDefault();
            if (busy) return;
            if (words.length && visible[0]) { toggle(visible[0]); if (mode === 'many') setQ(''); }
            else if (!words.length && chosen.length) void confirm(chosen);
          }} />
        <div className={s.chips} role="radiogroup" aria-label="Groupe">
          {(['all', 'machines', ...muscles] as PickerFilter[]).map((f) => (
            <button key={f} type="button" role="radio" aria-checked={filter === f} className={cx(s.chip, filter === f && s.chipOn)} onClick={() => choose(f)}>
              {f === 'all' ? 'Tous' : f === 'machines' ? 'Machines' : MUSCLE_SHORT[f]}
            </button>
          ))}
        </div>
        {filter === 'machines' ? (
          <div className={s.gyms} role="radiogroup" aria-label="Salle">
            {(['basic-fit-be', 'all'] as const).map((g) => (
              <button key={g} type="button" role="radio" aria-checked={gym === g} className={cx(s.gym, gym === g && s.gymOn)}
                onClick={() => { onGym(g); keep(GYM_KEY, g); }}>{g === 'all' ? 'Toutes les machines' : GYM_CHAINS[g]}</button>
            ))}
          </div>
        ) : null}
        {filter === 'machines' && gym !== 'all' ? <Text size="sm" muted>Machines présentes chez Basic-Fit (sûres ou très probables). Le nom anglais est celui écrit sur la machine.</Text> : null}
      </div>
      <div className={s.list}>
        {filter === 'machines' ? groups.map((g) => (
          <section key={g.kind} aria-label={g.label}>
            <h3 className={s.kind}>{g.label}</h3>
            {g.machines.map(({ machine, rows }) => (
              <div key={machine.key} className={s.machine}>
                <p className={s.mName}>{machine.name} <span className={s.mEn}>{gym === 'all' ? machine.en : chainLabel(machine)}</span></p>
                <ul className={s.exercises}>{rows.map((i) => row(i, machine.key))}</ul>
              </div>
            ))}
          </section>
        )) : (
          <>
            {favorites.length ? (
              <section aria-label="Favoris">
                <h3 className={s.kind}>Favoris</h3>
                <ul className={s.exercises}>{favorites.map((i) => row(i, 'fav'))}</ul>
              </section>
            ) : null}
            {recent.length ? (
              <section aria-label="Récents">
                <h3 className={s.kind}>Récents</h3>
                <ul className={s.exercises}>{recent.map((i) => row(i, 'recent'))}</ul>
              </section>
            ) : null}
            {own.length ? (
              <section aria-label="Mes exercices">
                <h3 className={s.kind}>Mes exercices</h3>
                <ul className={s.exercises}>{own.map((i) => row(i, 'mine'))}</ul>
              </section>
            ) : !words.length && filter === 'all' ? (
              <Text size="sm" muted>Aucun exercice à toi pour l’instant : écris un nom pour le créer, ou touche une machine ci-dessous.</Text>
            ) : null}
            {fromCatalog.length ? (
              <section aria-label="Catalogue CoachOS">
                <h3 className={s.kind}>Catalogue CoachOS</h3>
                <ul className={s.exercises}>{fromCatalog.map((i) => row(i, 'cat'))}</ul>
              </section>
            ) : null}
            {fromGym.length ? (
              <section aria-label="Machines de salle">
                <h3 className={s.kind}>{gym === 'all' ? 'Machines de salle' : 'Machines Basic-Fit'}</h3>
                <ul className={s.exercises}>{fromGym.map((i) => row(i, 'gym'))}</ul>
              </section>
            ) : null}
          </>
        )}
        {!visible.length && !canCreate ? <Text muted>{filter === 'machines' ? 'Aucune machine ne correspond. Essaie un autre mot, ou « Toutes les machines ».' : 'Aucun exercice ne correspond.'}</Text> : null}
        {canCreate && (creating || !visible.length) ? (
          <div className={s.create}>
            <Text size="sm"><strong>« {typed} »</strong> n’est pas dans ta bibliothèque.</Text>
            <div className={s.createChips} role="group" aria-label={`Créer « ${typed} » dans quel groupe`}>
              <span>Le créer dans :</span>
              {MUSCLES.map((m) => <button key={m} type="button" className={s.chip} disabled={busy} onClick={() => void create(m)}>{MUSCLE_SHORT[m]}</button>)}
            </div>
            <span><Button size="sm" variant="ghost" icon="plus" disabled={busy} onClick={addAsWritten}>Ajouter sans le créer</Button></span>
          </div>
        ) : canCreate ? (
          <p className={s.createMore}><Button size="sm" variant="ghost" icon="plus" onClick={() => setCreating(true)}>Créer « {typed} »</Button></p>
        ) : null}
      </div>
      {failed ? <div className={s.foot}><Banner tone="danger">{failed}</Banner></div> : null}
      {mode === 'many' ? (
        <div className={s.foot}>
          {chosen.length ? (
            <ul className={s.chosen} aria-label="Exercices choisis, dans l’ordre">
              {chosen.map((c, k) => (
                <li key={c.key}>
                  <button type="button" className={s.chosenItem} aria-label={`Retirer ${c.name}`} title="Retirer" disabled={busy} onClick={() => setChosen((p) => p.filter((x) => x.key !== c.key))}>
                    <span className={s.chosenN}>{k + 1}</span>{c.name}<span aria-hidden="true">×</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : <Text size="sm" muted>Touche les exercices dans l’ordre de la séance : 3 séries de 10, repos 1 min 30, à ajuster ensuite.</Text>}
          <Button variant="primary" icon="plus" loading={busy} disabled={!chosen.length} onClick={() => void confirm(chosen)}>
            {chosen.length ? `Ajouter ${chosen.length} exercice${chosen.length > 1 ? 's' : ''}` : 'Ajouter'}
          </Button>
        </div>
      ) : null}
    </dialog>
  );
}
