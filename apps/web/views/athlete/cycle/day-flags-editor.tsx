'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { addDays, DAY_FLAG_LABEL, formatShortDate, formatWeekday, type LocalDate } from '@coachos/domain';
import { Banner, Button, Cluster, Input, Stack, Text } from '@/design';
import { emptyShare, loadDevice, saveDevice, sendFlags } from './cycle-store';
import s from './cycle.module.css';

const label = (d: LocalDate) => `${formatWeekday(d)} ${formatShortDate(d)}`;

/**
 * D-213 · Jours « Pas de grosse séance » : la liste que voit son coach, à ajouter ou retirer à la main. Le même repère
 * sert à tout (déplacement, examen, jour difficile) : le coach ne sait jamais pourquoi.
 */
export function DayFlagsEditor({ wid, userId, today, days }: { wid: string; userId: string; today: LocalDate; days: LocalDate[] }) {
  const router = useRouter();
  const [list, setList] = useState(days);
  const [day, setDay] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const upcoming = list.filter((d) => d >= today);

  /** Sur ce téléphone, le carnet « Mon cycle » retient ce qu’elle a fait à la main pour ne jamais le défaire. */
  function remember(d: LocalDate, added: boolean) {
    const device = loadDevice(userId);
    if (!device.carnet) return;
    const share = device.share[wid] ?? emptyShare();
    const next = added
      ? { ...share, keep: [...new Set([...share.keep, d])], skip: share.skip.filter((x) => x !== d) }
      : { ...share, keep: share.keep.filter((x) => x !== d), skip: share.pushed.includes(d) ? [...new Set([...share.skip, d])] : share.skip, pushed: share.pushed.filter((x) => x !== d) };
    saveDevice(userId, { ...device, share: { ...device.share, [wid]: next } });
  }

  async function change(add: LocalDate[], remove: LocalDate[]) {
    setBusy(true); setError(null);
    const r = await sendFlags(wid, add, remove);
    setBusy(false);
    if (!r) { setError('Pas envoyé. Vérifie ta connexion et réessaie.'); return false; }
    for (const d of add) remember(d, true);
    for (const d of remove) remember(d, false);
    setList(r);
    router.refresh();
    return true;
  }

  return (
    <Stack gap={3}>
      {upcoming.length ? (
        <ul className={s.flagList} aria-label="Jours signalés à ton coach">
          {upcoming.map((d) => (
            <li key={d}>
              <span><strong>{label(d)}</strong> · {DAY_FLAG_LABEL}</span>
              <Button size="sm" variant="ghost" icon="close" disabled={busy} onClick={() => void change([], [d])} aria-label={`Retirer le ${label(d)}`}>Retirer</Button>
            </li>
          ))}
        </ul>
      ) : <Text size="sm" muted>Aucun jour signalé à ton coach pour l’instant.</Text>}
      <form className={s.addFlag} onSubmit={(e) => { e.preventDefault(); if (day) void change([day], []).then((ok) => ok && setDay('')); }}>
        <label htmlFor="flag-day"><Text as="span" size="sm" strong>Ajouter un jour</Text></label>
        <Cluster gap={2} nowrap>
          <Input id="flag-day" type="date" value={day} min={today} max={addDays(today, 120)} onChange={(e) => setDay(e.target.value)} />
          <Button type="submit" size="sm" variant="secondary" icon="plus" disabled={busy || !day || day < today}>Ajouter</Button>
        </Cluster>
      </form>
      {error ? <Banner tone="danger">{error}</Banner> : null}
    </Stack>
  );
}
