import { notFound } from 'next/navigation';
import {
  formatLongDate, formatRef, groupTarget, groupWords, REFERENCE_SOURCE_LABELS, ZONE_REF_LABELS, ZONE_REFS, ZONE_TEST_GUIDES, zoneGroups, zoneRefsFor,
  type ZoneRef,
} from '@coachos/domain';
import { requireActor } from '@/server/auth/session';
import { athleteContext } from '@/server/repo/context';
import { readAthleteReferenceDetails, readEstimateReferences, readZoneLevel } from '@/server/commands/athlete-references';
import { Card, Cluster, Disclosure, Eyebrow, Heading, LinkButton, Stack, Text, ZoneChip } from '@/design';
import s from './zones.module.css';

export const metadata = { title: 'Mes zones' };

const DEDUCED_YOU = { performance: 'd’après ton meilleur résultat', bilan: 'd’après ton bilan', sessions: 'd’après tes sorties' } as const;

/**
 * D-263 · « Mes zones » : 5 zones pour un débutant ou un intermédiaire, 7 pour un confirmé, traduites en allure, en
 * puissance ou en allure de nage d’après les repères du coach ; sans repère, le test qui le donne.
 */
export default async function Zones({ params }: { params: Promise<{ wid: string }> }) {
  const { wid } = await params;
  const actor = await requireActor();
  const ctx = await athleteContext(actor.userId, wid);
  if (!ctx) notFound();
  const aid = ctx.athlete.id;
  const [refs, lvl, est] = await Promise.all([
    readAthleteReferenceDetails(actor.userId, wid, aid), readZoneLevel(actor.userId, wid, aid), readEstimateReferences(actor.userId, wid, aid),
  ]);
  const groups = zoneGroups(lvl.level);
  // D-280 : sans VMA fixée, la VMA déduite de ce que l’élève a transmis (résultat, bilan, sorties ; D-266) donne ses zones,
  // dites « estimées » jusqu’à ce que le coach la fixe.
  const guess = refs.vmaKmh === null && est.vma && est.vma.origin !== 'fixed' ? est.vma : null;
  const value: Record<ZoneRef, number | null> = { vma: refs.vmaKmh ?? guess?.vmaKmh ?? null, ftp: refs.ftpW, css: refs.cssSecPer100 };
  const wanted = new Set(zoneRefsFor(lvl.sport));
  // Les sports qui ont déjà un repère d’abord, puis ceux qui attendent leur test.
  const shown = ZONE_REFS.filter((r) => wanted.has(r) || value[r] !== null).sort((a, b) => Number(value[a] === null) - Number(value[b] === null));
  const why = lvl.confirmed ? 'd’après ton niveau, confirmé par ton coach' : lvl.level ? 'd’après le niveau de ton bilan' : 'en attendant ton bilan';

  return (
    <Stack gap={5}>
      <Cluster><LinkButton href={`/athlete/${wid}/progress`} variant="ghost" size="sm" icon="chevronLeft">Progression</LinkButton></Cluster>
      <Stack gap={1}>
        <Heading level={1} size={1}>Mes zones</Heading>
        <Text size="sm" muted>{groups.length} zones, {why}.</Text>
      </Stack>

      {shown.map((ref) => {
        const v = value[ref];
        const origin = refs[ref];
        const label = ZONE_REF_LABELS[ref];
        const guide = ZONE_TEST_GUIDES[label.test];
        const id = `zones-${ref}`;
        const steps = (
          <ol className={s.steps}>{guide.steps.map((t) => <li key={t}>{t}</li>)}</ol>
        );
        return (
          <Card key={ref} pad={5} as="section" aria-labelledby={id}>
            <Stack gap={4}>
              <Stack gap={1}>
                <Eyebrow tone="coach">{label.sport}</Eyebrow>
                <Heading level={2} size={3} id={id}>{v !== null ? `${label.name}${ref === 'vma' && guess ? ' estimée' : ''} ${formatRef(ref, v)}` : `Pas encore de ${label.name}`}</Heading>
                {ref === 'vma' && guess ? (
                  <Text size="sm" muted>
                    {`Estimée ${DEDUCED_YOU[guess.origin as Exclude<typeof guess.origin, 'fixed'>]}${guess.from ? ` : ${guess.from}` : ''}. Ton coach la confirmera ou te proposera un test.`}
                  </Text>
                ) : v !== null && origin.source ? (
                  <Text size="sm" muted>
                    {REFERENCE_SOURCE_LABELS[origin.source].you.replace(/^./, (c) => c.toUpperCase())}{origin.on ? ` le ${formatLongDate(origin.on).toLowerCase()}` : ''}{origin.basis ? ` (${origin.basis})` : ''}.
                  </Text>
                ) : null}
              </Stack>
              {v !== null ? (
                <>
                  <ul className={s.zones} aria-label={`Tes zones · ${label.sport}`}>
                    {groups.map((g) => (
                      <li key={g.code} className={s.zone}>
                        <span className={s.chips}>{g.zones.map((z) => <ZoneChip key={z} zone={z} />)}</span>
                        <span className={s.text}>
                          <strong>{g.name}</strong>
                          <Text as="span" size="sm" muted>{g.feel}</Text>
                        </span>
                        <span className={s.target}>{groupTarget(g, ref, v)}</span>
                      </li>
                    ))}
                  </ul>
                  <Disclosure summary="À quoi sert chaque zone">
                    <ul className={s.uses}>
                      {groups.map((g) => <li key={g.code}><strong>{g.name}</strong><Text as="span" size="sm" muted>{g.use} · au ressenti : {groupWords(g)}</Text></li>)}
                    </ul>
                  </Disclosure>
                  <Disclosure summary={`Refaire le test : ${guide.title.replace(/^T/, 't')}`}>
                    <Stack gap={2}>
                      {steps}
                      <Text size="sm" muted>Note ton résultat dans ton retour : ton coach le valide et tes zones suivent.</Text>
                    </Stack>
                  </Disclosure>
                </>
              ) : (
                <Stack gap={3}>
                  <Text size="md">Un test, et tes séances affichent tes {ref === 'ftp' ? 'puissances' : 'allures'}.</Text>
                  <Heading level={3} size={4}>{guide.title}</Heading>
                  {steps}
                  <Text size="sm" muted>Ton coach place ce test dans ton programme. Note ton résultat dans ton retour.</Text>
                  <div><LinkButton href={`/athlete/${wid}/messages/coach`} icon="chat" size="sm">En parler à mon coach</LinkButton></div>
                </Stack>
              )}
            </Stack>
          </Card>
        );
      })}
    </Stack>
  );
}
