'use client';

import { useEffect, useRef, useState } from 'react';
import {
  ACTIVITY_FORMAT_LABELS, activityFingerprint, formatLongDate, rankStrava, readActivityFile, SPORT_LABELS, stravaWindow, utcToLocal,
  type FeedbackActivity, type RankedStrava, type Sport,
} from '@coachos/domain';
import { Badge, Banner, Button, Cluster, Icon, Stack, Text } from '@/design';
import s from './activity-import.module.css';

// CE-X-02 (D-048) et CE-X-03 (D-064) : l’élève choisit un ou plusieurs fichiers exportés de sa montre ; ils sont lus ici,
// dans son navigateur. Seuls sport, début, durée et distance sont repris ; le fichier lui-même n’est jamais envoyé.
// D-260 : ou il choisit une activité de son compte Strava relié ; seule celle qu’il choisit part avec son retour.

const km = (m: number) => `${(m / 1000).toFixed(2).replace('.', ',')} km`;

const describe = (a: FeedbackActivity, timeZone: string) => {
  const local = a.startedAt ? utcToLocal(new Date(a.startedAt), timeZone) : null;
  return [
    a.sport ? SPORT_LABELS[a.sport] : null,
    a.seconds ? `${Math.round(a.seconds / 60)} min` : null,
    a.distanceM ? km(a.distanceM) : null,
    a.elevationM ? `D+ ${a.elevationM} m` : null,
    local ? `${formatLongDate(local.date).toLowerCase()} à ${local.time}` : null,
  ].filter(Boolean).join(' · ');
};

export interface StravaLink {
  /** D-276 : arrivé par « Depuis Strava » sur la séance : la liste des sorties s’ouvre d’elle-même. */
  autoOpen?: boolean;
  /** Strava réglé sur ce serveur (sinon : aucune mention). */
  available: boolean;
  connected: boolean;
  /** Profil de l’élève, où il relie son compte. */
  profileHref: string;
}

type Listed = FeedbackActivity & { name: string };

export function ActivityImport({ wid, plannedDate, plannedSport, plannedSeconds = null, timeZone, items, onChange, strava, free, onStravaName }: {
  wid: string;
  /** Décision 2026-12-10-seance-libre-strava : séance ajoutée hors programme : rien de prévu à comparer, Strava lu sur les 14 derniers jours. */
  free?: { from: string; to: string };
  /** Le nom de l’activité Strava choisie (pour nommer la séance ajoutée). */
  onStravaName?: (name: string) => void;
  plannedDate: string; plannedSport: Sport; plannedSeconds?: number | null; timeZone: string;
  items: FeedbackActivity[];
  onChange: (next: FeedbackActivity[]) => void;
  strava?: StravaLink;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [lapsFor, setLapsFor] = useState<string | null>(null);
  const [picker, setPicker] = useState<{ state: 'loading' } | { state: 'error'; message: string } | { state: 'ready'; list: RankedStrava[] } | null>(null);

  async function pick(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    const errs: string[] = [];
    const next = [...items];
    for (const file of Array.from(files)) {
      try {
        const r = readActivityFile(file.name, new Uint8Array(await file.arrayBuffer()));
        if (!r.ok) { errs.push(`${file.name} : ${r.error}`); continue; }
        const a: FeedbackActivity = { format: r.summary.format, sport: r.summary.sport, startedAt: r.summary.startedAt, seconds: r.summary.seconds, distanceM: r.summary.distanceM, elevationM: null, externalId: null, laps: r.summary.laps };
        if (!a.seconds && !a.distanceM) { errs.push(`${file.name} : aucune durée ni distance dans ce fichier.`); continue; }
        if (next.some((x) => activityFingerprint(x) === activityFingerprint(a))) { errs.push(`${file.name} : cette activité est déjà ajoutée.`); continue; }
        if (next.length >= 10) { errs.push('10 activités au plus par séance.'); break; }
        next.push(a);
      } catch {
        errs.push(`${file.name} : ce fichier n’a pas pu être lu. Réessaie avec un fichier .fit, .tcx ou .gpx.`);
      }
    }
    next.sort((x, y) => (x.startedAt ?? '').localeCompare(y.startedAt ?? ''));
    setErrors(errs);
    setBusy(false);
    if (input.current) input.current.value = '';
    if (next.length !== items.length) onChange(next);
  }

  async function openStrava() {
    setPicker({ state: 'loading' });
    const win = free ?? stravaWindow(plannedDate);
    try {
      const res = await fetch(`/api/v1/workspaces/${wid}/strava/activities?from=${win.from}&to=${win.to}`, { credentials: 'same-origin', cache: 'no-store' });
      const body = (await res.json().catch(() => null)) as { activities?: Listed[]; error?: { message?: string } } | null;
      if (!res.ok || !body?.activities) {
        setPicker({ state: 'error', message: body?.error?.message ?? 'Strava ne répond pas. Réessaie dans un moment, ou saisis ta séance à la main.' });
        return;
      }
      const ranked = rankStrava(body.activities.map(({ name, ...activity }) => ({ name, activity })), { date: plannedDate, sport: plannedSport, seconds: plannedSeconds }, timeZone);
      setPicker({ state: 'ready', list: ranked });
    } catch {
      setPicker({ state: 'error', message: 'Pas de connexion. Réessaie quand tu as du réseau, ou saisis ta séance à la main.' });
    }
  }

  async function addStrava(a: FeedbackActivity, name?: string) {
    if (name) onStravaName?.(name);
    if (items.length >= 10) { setErrors(['10 activités au plus par séance.']); return; }
    // Décision 2026-12-10-blocs-de-seance : ses tours, pour que son coach voie les blocs ; sans eux, l’activité reste utilisable.
    let laps = a.laps ?? [];
    if (a.externalId && !laps.length) {
      setLapsFor(a.externalId);
      try {
        const res = await fetch(`/api/v1/workspaces/${wid}/strava/activities/${a.externalId}/laps`, { credentials: 'same-origin', cache: 'no-store' });
        const body = (await res.json().catch(() => null)) as { laps?: FeedbackActivity['laps'] } | null;
        if (res.ok && Array.isArray(body?.laps)) laps = body.laps;
      } catch { /* sans tours */ }
      setLapsFor(null);
    }
    const next = [...items, { ...a, laps }].sort((x, y) => (x.startedAt ?? '').localeCompare(y.startedAt ?? ''));
    setErrors([]);
    setPicker(null);
    onChange(next);
  }

  // D-276 : venu de la séance par « Depuis Strava », on lit Strava tout de suite (une fois).
  const auto = useRef(false);
  useEffect(() => {
    if (auto.current || !strava?.autoOpen || !strava.connected || items.length) return;
    auto.current = true;
    void openStrava();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const taken = new Set(items.map(activityFingerprint));
  const win = free ?? stravaWindow(plannedDate);
  const day = (d: string) => formatLongDate(d).toLowerCase();

  return (
    <Stack gap={2}>
      <input ref={input} id="activity-file" type="file" multiple accept=".fit,.tcx,.gpx,application/vnd.ant.fit,application/gpx+xml,application/vnd.garmin.tcx+xml"
        className="ds-visually-hidden" tabIndex={-1} aria-hidden="true" onChange={(e) => void pick(e.target.files)} />
      <Cluster gap={2}>
        {strava?.available && strava.connected ? (
          <Button icon="download" variant={items.length ? 'secondary' : 'coach'} loading={picker?.state === 'loading'} onClick={() => void openStrava()}
            aria-expanded={picker?.state === 'ready'} aria-controls="strava-list">
            {picker?.state === 'loading' ? 'Lecture de Strava…' : items.length ? 'Une autre depuis Strava' : 'Depuis Strava'}
          </Button>
        ) : null}
        <Button icon="watch" loading={busy} onClick={() => input.current?.click()}>{busy ? 'Lecture…' : items.length ? 'Ajouter une autre activité' : 'Importer depuis ma montre'}</Button>
      </Cluster>
      <Text size="sm" muted>
        {strava?.available && strava.connected
          ? 'Strava : tu choisis l’activité, elle seule part avec ton retour. Montre : fichier .fit, .tcx ou .gpx, il reste sur ton appareil.'
          : 'Fichier .fit, .tcx ou .gpx, un ou plusieurs. Ils restent sur ton appareil.'}
      </Text>
      {strava?.available && !strava.connected ? (
        <Text size="sm" muted>Sur Strava ? <a href={strava.profileHref}>Relie ton compte</a>, plus rien à recopier.</Text>
      ) : null}

      {picker?.state === 'error' ? (
        <Banner tone="warning" action={<Button size="sm" onClick={() => void openStrava()}>Réessayer</Button>}>{picker.message}</Banner>
      ) : null}
      {picker?.state === 'ready' ? (
        <div className={s.picker} id="strava-list">
          <Cluster between gap={2}>
            <Text size="sm"><strong>Tes activités Strava</strong> du {day(win.from)} au {day(win.to)}</Text>
            <Cluster gap={1}>
              <Button size="sm" variant="ghost" onClick={() => void openStrava()}>Actualiser</Button>
              <Button size="sm" variant="ghost" onClick={() => setPicker(null)}>Fermer</Button>
            </Cluster>
          </Cluster>
          {picker.list.length ? (
            <ul className={s.list}>
              {picker.list.map((x) => {
                const added = taken.has(activityFingerprint(x.activity));
                return (
                  <li key={x.activity.externalId} className={s.choice}>
                    <span className={s.text}>
                      <span><strong>{x.name}</strong>{x.suggested && !free ? <> <Badge tone="success">Ta séance ?</Badge></> : null}</span>
                      <span className={s.meta}>{describe(x.activity, timeZone)}</span>
                    </span>
                    <Button size="sm" variant={x.suggested && !free ? 'coach' : 'secondary'} disabled={added} loading={lapsFor === x.activity.externalId} onClick={() => void addStrava(x.activity, x.name)}
                      aria-label={added ? `${x.name} : déjà ajoutée` : `Ajouter ${x.name} à mon retour`}>{added ? 'Ajoutée' : 'Ajouter'}</Button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Text size="sm" muted>Aucune activité sur Strava ces jours-là. Si ta montre n’a pas encore envoyé ta sortie à Strava, ouvre son application pour la synchroniser, puis « Actualiser ».</Text>
          )}
        </div>
      ) : null}

      {errors.length ? <Banner tone="danger">{errors.map((e, i) => <span key={i} className={s.line}>{e}</span>)}</Banner> : null}
      {items.length ? (
        <div className={s.done} role="status">
          <Text size="sm"><strong>{items.length > 1 ? `${items.length} activités rattachées` : 'Activité rattachée'}</strong>
            {items.length > 1 ? ' : durée et distance additionnées ci-dessous' : ' : durée et distance remplies ci-dessous'}, tu peux les corriger.</Text>
          <ul className={s.list}>
            {items.map((a) => {
              const local = a.startedAt ? utcToLocal(new Date(a.startedAt), timeZone) : null;
              const otherDay = !free && local && local.date !== plannedDate;
              const otherSport = !free && a.sport && a.sport !== plannedSport && !(plannedSport === 'trail' && a.sport === 'running');
              return (
                <li key={activityFingerprint(a)} className={s.item}>
                  <Icon name={a.format === 'strava' ? 'download' : 'watch'} size={18} />
                  <span className={s.text}>
                    <span>{ACTIVITY_FORMAT_LABELS[a.format]} · {describe(a, timeZone)}{a.laps?.length ? ` · ${a.laps.length} tours` : ''}</span>
                    {otherDay ? <span className={s.warn}>Activité du {formatLongDate(local!.date).toLowerCase()}, séance prévue le {formatLongDate(plannedDate).toLowerCase()}. Vérifie que c’est la bonne.</span> : null}
                    {otherSport ? <span className={s.warn}>Sport différent du prévu ({SPORT_LABELS[a.sport!]}) : précise-le dans « Ma séance était différente du prévu ».</span> : null}
                  </span>
                  <Button size="sm" variant="ghost" onClick={() => onChange(items.filter((x) => x !== a))} aria-label={`Retirer l’activité ${describe(a, timeZone)}`}>Retirer</Button>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </Stack>
  );
}
