'use client';

import { useState } from 'react';
import { DRILL_SPORTS, DRILLS, searchDrills, SPORT_LABELS, TEMPLATE_LEVEL_LABELS, type DrillSport } from '@coachos/domain';
import { ChipChoice, Disclosure, Heading, Input, Stack, Text } from '@/design';
import { DrillSheet } from '@/views/shared/drill-sheet';

/**
 * Bibliothèque, tranche 3 · Éducatifs techniques par sport, en lecture seule. Le coach les nomme dans la note d’une étape
 * (« 6×(25m « rattrapé » + R20") ») : l’élève retrouve la fiche sous sa séance.
 */
export function DrillCatalog({ sports = DRILL_SPORTS }: { sports?: readonly DrillSport[] }) {
  const [q, setQ] = useState('');
  const [sport, setSport] = useState<DrillSport | null>(null);
  const all = DRILLS.filter((x) => sports.includes(x.sport));
  const shown = searchDrills(q, sport).filter((x) => sports.includes(x.sport));
  return (
    <Stack gap={4}>
      <Stack gap={1}>
        <Heading level={2} size={3} id="educatifs-title">Éducatifs · {all.length}</Heading>
        <Text size="sm" muted>
          Gammes de course, éducatifs de nage, technique vélo et trail, transitions. Écris le nom d’un éducatif dans la note d’une étape,
          par exemple « 6×(25m « rattrapé » + R20") » : ton élève trouve sa fiche sous la séance.
        </Text>
      </Stack>
      <label className="ds-visually-hidden" htmlFor="edu-q">Chercher un éducatif</label>
      <Input id="edu-q" type="search" placeholder="Rechercher : rattrapé, montées de genoux, T2…" value={q} onChange={(e) => setQ(e.target.value)} />
      {sports.length > 1 ? (
        <ChipChoice legend="Sport" name="edu-sport" clearable={false} value={sport ?? 'all'} onChange={(v) => setSport(!v || v === 'all' ? null : v)}
          options={[{ value: 'all' as const, label: 'Tous' }, ...sports.map((x) => ({ value: x, label: `${SPORT_LABELS[x]} · ${all.filter((y) => y.sport === x).length}` }))]} />
      ) : null}
      <Text size="sm" muted role="status">{shown.length === all.length ? `${all.length} éducatifs` : `${shown.length} sur ${all.length}`}</Text>
      {shown.length ? (
        <Stack as="ul" gap={1} aria-labelledby="educatifs-title">
          {shown.map((x) => (
            <li key={x.key}>
              <Disclosure summary={`${x.name} · ${SPORT_LABELS[x.sport]} · ${TEMPLATE_LEVEL_LABELS[x.level]}`}>
                <DrillSheet drill={x} coach />
              </Disclosure>
            </li>
          ))}
        </Stack>
      ) : <Text muted>Aucun éducatif ne correspond.</Text>}
    </Stack>
  );
}
