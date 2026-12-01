'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { formatShortDate, formatWeekday, hardDaysBetween, nextPeriod, type LocalDate } from '@coachos/domain';
import { Icon, Text } from '@/design';
import { loadDevice } from './cycle-store';
import s from './cycle.module.css';

/**
 * D-213 · Dans le programme : ses jours difficiles sur la période affichée, lus dans le carnet de ce téléphone.
 * Rien sans carnet ; rien n’est envoyé.
 */
export function CycleWeekNote({ userId, from, to, today, href }: { userId: string; from: LocalDate; to: LocalDate; today: LocalDate; href: string }) {
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    const c = loadDevice(userId).carnet;
    if (!c) { setText(null); return; }
    const hard = hardDaysBetween(c, from, to).map((d) => `${formatWeekday(d).slice(0, 3)}. ${formatShortDate(d)}`);
    const next = nextPeriod(c, today);
    const parts = [hard.length ? `jours difficiles : ${hard.join(', ')}` : 'aucun jour difficile sur cette période',
      next && next.late === 0 && next.date >= from && next.date <= to ? `règles prévues vers le ${formatShortDate(next.date)}` : null];
    setText(parts.filter(Boolean).join(' · '));
  }, [userId, from, to, today]);
  if (!text) return null;
  return (
    <Text size="sm" className={s.weekNote}>
      <Icon name="flag" size={16} /> <Link href={href}>Mon cycle</Link> · {text}
    </Text>
  );
}
