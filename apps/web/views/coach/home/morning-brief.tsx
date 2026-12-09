'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { BRIEF_KIND_LABELS, type BriefKind } from '@coachos/domain';
import { mutate, newKey } from '@/components/api-client';
import { Badge, Button, Card, Cluster, Heading, Stack, Text, type Tone } from '@/design';
import s from './home.module.css';

/**
 * Décision 2026-12-08-brief-du-matin · « Mon brief du matin » : un bouton, puis six lignes au plus (urgent, à décider,
 * pour info), chacune menant au dossier de l’élève. Gardé sur cet appareil pour la journée ; rien n’est envoyé.
 */
interface Brief { resume: string; lignes: { kind: BriefKind; athleteId: string | null; name: string | null; texte: string }[] }
const TONE: Record<BriefKind, Tone> = { urgent: 'signal', decide: 'warning', info: 'success' };

export function MorningBrief({ wid, today }: { wid: string; today: string }) {
  const key = `coachos.brief.${wid}.${today}`;
  const [brief, setBrief] = useState<Brief | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    try { const raw = localStorage.getItem(key); if (raw) setBrief(JSON.parse(raw) as Brief); } catch { /* rien de gardé */ }
  }, [key]);

  async function prepare() {
    setBusy(true); setError(null);
    const r = await mutate<Brief>('POST', `/api/v1/workspaces/${wid}/ai-brief`, {}, newKey());
    setBusy(false);
    if (!r.ok) { setError(r.kind === 'error' ? r.message : 'Connexion perdue : réessaie.'); return; }
    const b: Brief = { resume: r.data.resume, lignes: r.data.lignes };
    setBrief(b);
    try { localStorage.setItem(key, JSON.stringify(b)); } catch { /* stockage plein ou refusé : le brief reste affiché */ }
  }

  return (
    <Card as="section" pad={5} aria-labelledby="brief-title" className={s.morning}>
      <Stack gap={3}>
        <Cluster between gap={2}>
          <Heading level={2} size={4} id="brief-title">Mon brief du matin</Heading>
          <Button size="sm" icon="bolt" variant={brief ? 'ghost' : 'primary'} disabled={busy} onClick={prepare}>{busy ? 'Préparation…' : brief ? 'Refaire' : 'Préparer avec l’IA'}</Button>
        </Cluster>
        {error ? <Text size="sm" role="alert">{error}</Text> : null}
        {brief ? (
          <>
            <Text>{brief.resume}</Text>
            {brief.lignes.length ? (
              <ul className={s.briefLines}>
                {brief.lignes.map((l, i) => (
                  <li key={i}>
                    <Badge tone={TONE[l.kind]}>{BRIEF_KIND_LABELS[l.kind]}</Badge>
                    <span>{l.athleteId && l.name ? <><Link href={`/coach/${wid}/athletes/${l.athleteId}`}><strong>{l.name}</strong></Link> · </> : null}{l.texte}</span>
                  </li>
                ))}
              </ul>
            ) : null}
            <Text size="sm" muted>Proposé par l’IA d’après les faits chiffrés de la semaine, sans nom : tu décides.</Text>
          </>
        ) : !busy ? <Text size="sm" muted className="ds-hide-narrow">Qui va mal, qui décroche, qui progresse, et quoi décider aujourd’hui, en deux minutes.</Text> : null}
      </Stack>
    </Card>
  );
}
