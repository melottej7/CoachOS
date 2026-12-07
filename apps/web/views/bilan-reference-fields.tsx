'use client';

import { useState } from 'react';
import {
  bilanEstimates, formatPace, parseChrono, parseMinSec, REF_AGE_LABELS, REF_AGES, REF_RUN_DISTANCE_LABELS, REF_RUN_DISTANCES, refKindsFor,
  type BilanAnswers, type Sport,
} from '@coachos/domain';
import { ChipChoice, Field, Grid, Input, Stack, Text } from '@/design';

/**
 * D-262 · Repère récent du sport principal, dans le bilan : chrono (ou test de 6 minutes) en course, FTP en vélo,
 * 400 m en natation ; triathlon et duathlon : chaque discipline. Tout est facultatif ; l’estimation qui en découle
 * est montrée, le coach la garde ou attend le test placé par le programme.
 */
type RefPatch = Pick<BilanAnswers, 'refRunDistance' | 'refRunSeconds' | 'refRunTestM' | 'refFtpW' | 'refSwim400S' | 'refAge'>;

const chronoText = (s: number | null | undefined) => {
  if (!s) return '';
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return h ? `${h}h${String(m).padStart(2, '0')}${sec ? `:${String(sec).padStart(2, '0')}` : ''}` : `${m}:${String(sec).padStart(2, '0')}`;
};
const minSecText = (s: number | null | undefined) => (s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : '');
const intOr = (t: string, lo: number, hi: number) => (/^\d{2,4}$/.test(t.trim()) && Number(t) >= lo && Number(t) <= hi ? Number(t) : null);

export function ReferenceFields({ a, sport, self, onChange }: {
  a: BilanAnswers; sport: Sport; self: boolean; onChange: (patch: RefPatch) => void;
}) {
  const kinds = refKindsFor(sport);
  const [run, setRun] = useState(a.refRunDistance === 'test6' ? (a.refRunTestM ? String(a.refRunTestM) : '') : chronoText(a.refRunSeconds));
  const [ftp, setFtp] = useState(a.refFtpW ? String(a.refFtpW) : '');
  const [swim, setSwim] = useState(minSecText(a.refSwim400S));
  const test6 = a.refRunDistance === 'test6';
  const runBad = run.trim() !== '' && (test6 ? intOr(run, 800, 2600) === null : (parseChrono(run) ?? 0) < 600);
  const ftpBad = ftp.trim() !== '' && intOr(ftp, 50, 600) === null;
  const swimBad = swim.trim() !== '' && ((parseMinSec(swim) ?? 0) < 180 || (parseMinSec(swim) ?? 0) > 1200);
  const setRunText = (t: string, distance = a.refRunDistance) => {
    setRun(t);
    if (distance === 'test6') onChange({ refRunTestM: intOr(t, 800, 2600), refRunSeconds: null });
    else { const v = parseChrono(t); onChange({ refRunSeconds: v !== null && v >= 600 && v <= 36_000 ? v : null, refRunTestM: null }); }
  };
  const est = bilanEstimates(a);
  const any = est.sources.length > 0;
  const you = (mine: string, theirs: string) => (self ? mine : theirs);

  return (
    <Stack gap={5}>
      {kinds.includes('swim') ? (
        <Field id="ref-swim" label={you('Ton temps sur 400 m nage libre', 'Temps sur 400 m nage libre')} hint="Par exemple 7:30" error={swimBad ? 'Un temps entre 3:00 et 20:00, par exemple 7:30' : null}>
          <Input id="ref-swim" inputMode="text" hasHint placeholder="7:30" value={swim} invalid={swimBad}
            onChange={(e) => { setSwim(e.target.value); const v = parseMinSec(e.target.value); onChange({ refSwim400S: v !== null && v >= 180 && v <= 1200 ? v : null }); }} />
        </Field>
      ) : null}
      {kinds.includes('bike') ? (
        <Field id="ref-ftp" label={you('Ta FTP en watts', 'FTP en watts')} hint="Puissance tenue 1 h ; ou ta moyenne sur 20 minutes × 0,95. Avec un capteur de puissance seulement." error={ftpBad ? 'Un nombre entier entre 50 et 600' : null}>
          <Input id="ref-ftp" inputMode="numeric" hasHint placeholder="220" value={ftp} invalid={ftpBad}
            onChange={(e) => { setFtp(e.target.value); onChange({ refFtpW: intOr(e.target.value, 50, 600) }); }} />
        </Field>
      ) : null}
      {kinds.includes('run') ? (
        <Stack gap={3}>
          <ChipChoice name="ref-run" idPrefix="ref-run" legend={you('Ton chrono le plus récent en course à pied', 'Chrono le plus récent en course à pied')}
            options={REF_RUN_DISTANCES.map((d) => ({ value: d, label: REF_RUN_DISTANCE_LABELS[d] }))} value={a.refRunDistance ?? null}
            onChange={(d) => { onChange({ refRunDistance: d }); setRunText(run, d); }} />
          {a.refRunDistance ? (
            <Grid min={200} gap={4}>
              <Field id="ref-run-value" label={test6 ? 'Distance parcourue en 6 minutes (m)' : 'Temps'} hint={test6 ? 'Par exemple 1450' : 'Par exemple 24:30 ou 1h52'}
                error={runBad ? (test6 ? 'Un nombre de mètres entre 800 et 2 600' : 'Un temps comme 24:30 ou 1h52') : null}>
                <Input id="ref-run-value" inputMode={test6 ? 'numeric' : 'text'} hasHint placeholder={test6 ? '1450' : '24:30'} value={run} invalid={runBad}
                  onChange={(e) => setRunText(e.target.value)} />
              </Field>
            </Grid>
          ) : null}
        </Stack>
      ) : null}
      {any ? (
        <ChipChoice name="ref-age" idPrefix="ref-age" legend="C’était il y a…" clearable={false}
          options={REF_AGES.map((v) => ({ value: v, label: REF_AGE_LABELS[v] }))} value={a.refAge ?? null} onChange={(v) => onChange({ refAge: v })} />
      ) : null}
      {est.vmaKmh || est.cssSecPer100 || est.ftpW ? (
        <Text size="sm" muted role="status">
          Repère estimé : {[
            est.vmaKmh ? `VMA ≈ ${String(est.vmaKmh).replace('.', ',')} km/h (${formatPace(Math.round(3600 / est.vmaKmh)).replace(' /km', '')} /km)` : null,
            est.ftpW ? `FTP ${est.ftpW} W` : null,
            est.cssSecPer100 ? `CSS ≈ ${minSecText(est.cssSecPer100)} /100 m` : null,
          ].filter(Boolean).join(' · ')}. {you('Ton coach le confirmera ; un test pourra le préciser.', 'À garder dans ses repères ou à préciser par un test.')}
        </Text>
      ) : null}
    </Stack>
  );
}
