'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { formatShortDate, formatWeekday } from '@coachos/domain';
import { mutate, newKey } from '@/components/api-client';
import { Banner, Toast, WeekDays, type CalendarDay } from '@/design';

const UNDO_MS = 10_000;
const day = (d: string) => `${formatWeekday(d).toLowerCase()} ${formatShortDate(d)}`;

/**
 * D-258 · Côté élève : sa semaine, où il déplace lui-même une séance (glisser, ou « Changer de jour »). Elle reste publiée,
 * au nouveau jour ; son coach la voit « Déplacée par l’élève ». « Annuler » pendant 10 secondes la remet à sa place.
 * `revisions` : version publiée de chaque séance déplaçable.
 */
export function MovableWeek({ wid, days, label, revisions }: { wid: string; days: CalendarDay[]; label: string; revisions: Record<string, number> }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ text: string; run?: () => Promise<void> } | null>(null);
  const [busy, setBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  function offer(u: { text: string; run?: () => Promise<void> }) {
    if (timer.current) clearTimeout(timer.current);
    setUndo(u);
    timer.current = setTimeout(() => setUndo(null), UNDO_MS);
  }

  async function send(id: string, revision: number, to: string) {
    setBusy(true); setError(null);
    const r = await mutate<{ publishedRevision: number; previousDate: string }>('POST', `/api/v1/workspaces/${wid}/athlete-sessions/${id}/move`, { publishedRevision: revision, localDate: to }, newKey());
    setBusy(false);
    if (!r.ok) { setError(r.kind === 'error' ? (r.fields[0]?.rule ?? r.message) : 'Connexion perdue. Réessaie.'); return null; }
    router.refresh();
    return r.data;
  }

  async function move(id: string, to: string) {
    const revision = revisions[id];
    if (busy || revision === undefined) return;
    const title = days.flatMap((d) => d.items).find((i) => i.id === id)?.title ?? 'La séance';
    const done = await send(id, revision, to);
    if (!done) return;
    offer({
      text: `« ${title} » déplacée au ${day(to)} : ton coach le verra`,
      run: async () => { setUndo(null); if (await send(id, done.publishedRevision, done.previousDate)) offer({ text: `« ${title} » remise au ${day(done.previousDate)}` }); },
    });
  }

  return (
    <>
      {error ? <Banner tone="danger">{error}</Banner> : null}
      <WeekDays days={days} label={label} onMove={(id, to) => void move(id, to)} />
      {undo ? <Toast action={undo.run ? { label: 'Annuler', onClick: () => void undo.run!() } : undefined}>{undo.text}</Toast> : null}
    </>
  );
}
