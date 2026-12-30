'use client';

import { LEVEL_LABELS, LEVELS, SPORT_LABELS, SPORTS } from '@coachos/domain';
import { Button, Input, Popover, Select } from '@/design';
import s from './roster.module.css';

/**
 * Décision 2026-12-30-dossier-et-eleves : recherche et filtres sur une seule ligne, dans le même formulaire. La recherche se
 * lance par la touche Entrée (ou « Rechercher » du clavier du téléphone) ; les filtres s’ouvrent sous leur bouton.
 */
export function RosterFilters({ q, sport, level, status, goal }: { q?: string; sport?: string; level?: string; status?: string; goal?: string }) {
  const active = [sport, level, status, goal].filter(Boolean).length;
  return (
    <div className={s.searchRow}>
      <label className="ds-visually-hidden" htmlFor="q">Rechercher un élève</label>
      <Input id="q" name="q" type="search" enterKeyHint="search" placeholder="Rechercher un élève" defaultValue={q ?? ''} />
      <Popover label={active ? `Filtres · ${active}` : 'Filtres'}>
        {() => (
          <div className={s.filters}>
            <Select name="sport" aria-label="Sport" defaultValue={sport ?? ''}><option value="">Tous les sports</option>{SPORTS.map((x) => <option key={x} value={x}>{SPORT_LABELS[x]}</option>)}</Select>
            <Select name="level" aria-label="Niveau" defaultValue={level ?? ''}><option value="">Tous les niveaux</option>{LEVELS.map((l) => <option key={l} value={l}>{LEVEL_LABELS[l].label}</option>)}</Select>
            <Select name="status" aria-label="Statut" defaultValue={status ?? ''}>
              <option value="">Tous les statuts</option><option value="attention">Demande une action</option><option value="active">Actif</option><option value="invited">Pas encore connecté·e</option><option value="irregular">Régularité sous 50 %</option><option value="regarder">Semaine à regarder</option>
            </Select>
            <Select name="goal" aria-label="Objectif" defaultValue={goal ?? ''}>
              <option value="">Tous les objectifs</option><option value="with">Avec un objectif</option><option value="soon">Objectif dans les 8 semaines</option><option value="none">Sans objectif</option>
            </Select>
            <Button type="submit" variant="primary" size="sm">Filtrer</Button>
          </div>
        )}
      </Popover>
    </div>
  );
}
