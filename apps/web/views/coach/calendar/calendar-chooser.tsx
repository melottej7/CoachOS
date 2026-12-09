'use client';

import { useRouter } from 'next/navigation';
import { Select } from '@/design';
import s from './calendar.module.css';

/**
 * D-274 · Le calendrier de qui ? Le mien (coach), celui d’un élève ou celui d’un groupe : un seul sélecteur, en tête du
 * Calendrier ; l’adresse change aussitôt (et reste partageable). La semaine affichée est gardée.
 */
export function CalendarChooser({ wid, week, selected, athletes, teams }: {
  wid: string; week: string; selected: 'me' | `a:${string}` | `t:${string}`;
  athletes: { id: string; name: string }[]; teams: { id: string; name: string }[];
}) {
  const router = useRouter();
  const base = `/coach/${wid}`;
  const go = (v: string) => {
    if (v === 'me') router.push(`${base}/calendar/moi?week=${week}`);
    else if (v.startsWith('a:')) router.push(`${base}/calendar?athlete=${v.slice(2)}&week=${week}`);
    else if (v.startsWith('t:')) router.push(`${base}/groups/${v.slice(2)}/week?semaine=${week}`);
  };
  return (
    <div className={s.chooser} data-tour="athlete-select">
      <label className={`${s.chooserLabel} ds-hide-narrow`} htmlFor="calendar-chooser">Calendrier de</label>
      <Select id="calendar-chooser" value={selected} onChange={(e) => go(e.target.value)}>
        <option value="me">Moi (coach)</option>
        {athletes.length ? <optgroup label="Élèves">{athletes.map((a) => <option key={a.id} value={`a:${a.id}`}>{a.name}</option>)}</optgroup> : null}
        {teams.length ? <optgroup label="Groupes">{teams.map((t) => <option key={t.id} value={`t:${t.id}`}>{t.name}</option>)}</optgroup> : null}
      </Select>
    </div>
  );
}
