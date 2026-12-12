import { notFound } from 'next/navigation';
import { ADVICE_DISCLAIMER, ADVICE_THEME_LABELS, ADVICE_THEMES, adviceIsNew } from '@coachos/domain';
import { requireActor } from '@/server/auth/session';
import { athleteContext } from '@/server/repo/context';
import { athleteAdvice } from '@/server/commands/advice';
import { Badge, Disclosure, EmptyState, Heading, Stack, Text } from '@/design';
import { AdviceBody } from '@/views/coach/advice/advice-manager';
import s from '@/views/coach/advice/advice.module.css';

export const metadata = { title: 'Conseils' };

/**
 * Onglet « Conseils » de l’élève (décision 2026-12-08-conseils) : les fiches que son coach lui a publiées, par thème,
 * « Nouveau » pendant 7 jours. Une ligne à toucher par fiche ; conseils généraux, pas un avis médical.
 */
export default async function AthleteAdvicePage({ params }: { params: Promise<{ wid: string }> }) {
  const { wid } = await params;
  const actor = await requireActor();
  const ctx = await athleteContext(actor.userId, wid);
  if (!ctx) notFound();
  const cards = await athleteAdvice(actor.userId, wid);
  const now = new Date();
  const fresh = cards.filter((c) => adviceIsNew(c.publishedAt, now));
  const themes = ADVICE_THEMES.filter((t) => cards.some((c) => c.theme === t));
  return (
    <Stack gap={5}>
      <Stack gap={1}>
        <Heading level={1} size={1}>Conseils</Heading>
        <Text muted>Les conseils de ton coach : nutrition, récupération, sommeil, avant course.</Text>
      </Stack>
      {!cards.length ? (
        <EmptyState icon="leaf" title="Pas encore de conseil">Ton coach n’a encore rien publié ici. Les fiches arriveront dans cet onglet.</EmptyState>
      ) : (
        <>
          {fresh.length ? <Text size="sm" strong>{fresh.length} nouvelle{fresh.length > 1 ? 's' : ''} fiche{fresh.length > 1 ? 's' : ''} cette semaine</Text> : null}
          {themes.map((t) => (
            <Stack as="section" key={t} gap={2} aria-labelledby={`th-${t}`}>
              <Heading level={2} size={4} id={`th-${t}`}>{ADVICE_THEME_LABELS[t]}</Heading>
              <ul className={s.list}>
                {cards.filter((c) => c.theme === t).map((c) => (
                  <li key={c.id} className={s.item} data-testid="advice-card">
                    <Disclosure summary={<span className={s.summary}><span>{c.title}{adviceIsNew(c.publishedAt, now) ? <span className={s.new}><Badge tone="signal">Nouveau</Badge></span> : null}</span></span>}>
                      <AdviceBody body={c.body} />
                    </Disclosure>
                  </li>
                ))}
              </ul>
            </Stack>
          ))}
          <Text className={s.disclaimer}>{ADVICE_DISCLAIMER}</Text>
        </>
      )}
    </Stack>
  );
}
