import { describe, expect, it } from 'vitest';
import { nextStack } from './nav-history';

// D-265 : le chemin parcouru dans CoachOS, pour « Retour ».
describe('chemin parcouru (D-265)', () => {
  it('avance de page en page, recule d’un pas au « précédent »', () => {
    let s = nextStack([], '/coach/w/planning', 'push');
    s = nextStack(s, '/coach/w/athletes', 'push');
    s = nextStack(s, '/coach/w/athletes/a', 'push');
    expect(s).toEqual(['/coach/w/planning', '/coach/w/athletes', '/coach/w/athletes/a']);
    s = nextStack(s, '/coach/w/athletes', 'pop');
    expect(s).toEqual(['/coach/w/planning', '/coach/w/athletes']);
    // Même page (autre semaine, autre filtre) : rien ne change.
    expect(nextStack(s, '/coach/w/athletes', 'push')).toEqual(s);
    // « Suivant » du navigateur : un pas de plus.
    expect(nextStack(s, '/coach/w/athletes/a', 'pop')).toEqual([...s, '/coach/w/athletes/a']);
  });

  it('repart de zéro en entrant depuis la connexion, et ne ramène jamais vers elle', () => {
    let s = nextStack([], '/demo', 'push');
    expect(s).toEqual(['/demo']);
    s = nextStack(s, '/coach/w/planning', 'push');
    expect(s).toEqual(['/coach/w/planning']);
    s = nextStack(s, '/profile', 'push');
    expect(s).toEqual(['/coach/w/planning', '/profile']);
    expect(nextStack(s, '/login', 'push')).toEqual(['/login']);
  });

  it('monter à la page parente remplace la page quittée : pas d’aller-retour entre la fiche et la liste', () => {
    let s = nextStack([], '/coach/w/athletes/a', 'push'); // ouverte depuis une notification
    s = nextStack(s, '/coach/w/athletes', 'replace');
    expect(s).toEqual(['/coach/w/athletes']);
    s = nextStack(s, '/coach/w/planning', 'replace');
    expect(s).toEqual(['/coach/w/planning']);
    // « Précédent » resté sans effet : la page parente remplace, sans doublon.
    expect(nextStack(['/coach/w/athletes', '/coach/w/athletes/a'], '/coach/w/athletes', 'replace')).toEqual(['/coach/w/athletes']);
  });

  it('reste borné', () => {
    let s: string[] = [];
    for (let i = 0; i < 150; i++) s = nextStack(s, `/athlete/w/workouts/${i}`, 'push');
    expect(s).toHaveLength(100);
    expect(s.at(-1)).toBe('/athlete/w/workouts/149');
  });
});
