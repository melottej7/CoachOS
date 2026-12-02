'use client';

import { useState } from 'react';
import { Select } from '@/design';

/**
 * D-230 (finitions de l’audit d’usage) · Un fuseau horaire se choisit parmi les pays où CoachOS a des coachs et des élèves,
 * en clair (« Belgique · Bruxelles »), au lieu d’une liste de 400 noms techniques qui commence à Africa/Abidjan.
 * « Autre fuseau… » ouvre la liste complète ; un fuseau déjà enregistré hors de la liste courte l’ouvre d’office.
 */
const COMMON: [zone: string, label: string][] = [
  ['Europe/Brussels', 'Belgique · Bruxelles'],
  ['Europe/Paris', 'France · Paris'],
  ['Europe/Luxembourg', 'Luxembourg'],
  ['Europe/Zurich', 'Suisse · Zurich, Genève'],
  ['Europe/London', 'Royaume-Uni · Londres'],
  ['Europe/Amsterdam', 'Pays-Bas · Amsterdam'],
  ['Europe/Berlin', 'Allemagne · Berlin'],
  ['Europe/Madrid', 'Espagne · Madrid'],
  ['Europe/Rome', 'Italie · Rome'],
  ['Europe/Lisbon', 'Portugal · Lisbonne'],
  ['Africa/Casablanca', 'Maroc · Casablanca'],
  ['Africa/Algiers', 'Algérie · Alger'],
  ['Africa/Tunis', 'Tunisie · Tunis'],
  ['Africa/Dakar', 'Sénégal · Dakar'],
  ['Africa/Abidjan', 'Côte d’Ivoire · Abidjan'],
  ['Africa/Kinshasa', 'RD Congo · Kinshasa'],
  ['Indian/Reunion', 'La Réunion'],
  ['Indian/Mauritius', 'Maurice'],
  ['America/Martinique', 'Martinique'],
  ['America/Guadeloupe', 'Guadeloupe'],
  ['America/Cayenne', 'Guyane'],
  ['America/Toronto', 'Canada · Montréal, Toronto'],
  ['America/New_York', 'États-Unis · New York'],
  ['Asia/Dubai', 'Émirats · Dubaï'],
  ['Pacific/Noumea', 'Nouvelle-Calédonie'],
  ['Pacific/Tahiti', 'Polynésie · Tahiti'],
];
const ALL = '__all';

export function TimeZoneSelect({ id, value, onChange, zones, describedBy, invalid }: {
  id: string; value: string; onChange: (zone: string) => void;
  /** La liste complète (`Intl.supportedValuesOf('timeZone')`), pour « Autre fuseau… ». */
  zones: string[]; describedBy?: string; invalid?: boolean;
}) {
  const [all, setAll] = useState(() => Boolean(value) && !COMMON.some(([z]) => z === value));
  const short = COMMON.filter(([z]) => !zones.length || zones.includes(z));
  if (all) {
    return (
      <Select id={id} value={value} onChange={(e) => onChange(e.target.value)} aria-describedby={describedBy} invalid={invalid}>
        {zones.map((z) => <option key={z} value={z}>{z.replace(/_/g, ' ')}</option>)}
      </Select>
    );
  }
  return (
    <Select id={id} value={value} aria-describedby={describedBy} invalid={invalid}
      onChange={(e) => { if (e.target.value === ALL) { setAll(true); return; } onChange(e.target.value); }}>
      {short.map(([z, label]) => <option key={z} value={z}>{label}</option>)}
      <option value={ALL}>Autre fuseau… (toute la liste)</option>
    </Select>
  );
}
