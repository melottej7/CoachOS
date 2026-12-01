import { coachThreadName } from '@coachos/domain';
import { beforeAll, describe, expect, it } from 'vitest';
import { openDatabase, setDb } from './db/client';
import { USERS, WORKSPACE_A, WORKSPACE_B } from './db/fixtures';
import { myCoachName } from './commands/workspace-profile';

// D-215 (choix du fondateur) : l’élève lit le prénom de son coach dans ses échanges, « Marine · Atelier Endurance ».

beforeAll(async () => { setDb(await openDatabase()); });

describe('prénom du coach dans les échanges de l’élève (D-215)', () => {
  it('titre : prénom et espace, l’espace seul sans nom ou s’il porte déjà le prénom', () => {
    expect(coachThreadName('Marine Roy', 'Atelier Endurance')).toBe('Marine · Atelier Endurance');
    expect(coachThreadName(null, 'Atelier Endurance')).toBe('Atelier Endurance');
    expect(coachThreadName('  ', 'Atelier Endurance')).toBe('Atelier Endurance');
    expect(coachThreadName('Marine Roy', 'Marine Roy Coaching')).toBe('Marine Roy Coaching');
  });

  it('l’élève lit le nom de son coach ; personne d’autre ne l’obtient par cette voie', async () => {
    expect(await myCoachName(USERS.camille, WORKSPACE_A)).toBe('Marine Roy');
    expect(await myCoachName(USERS.lea, WORKSPACE_B)).toBe('Hugo Petit');
    // Pas élève de cet espace : rien (autre espace, ou coach lui-même).
    expect(await myCoachName(USERS.lea, WORKSPACE_A)).toBeNull();
    expect(await myCoachName(USERS.camille, WORKSPACE_B)).toBeNull();
    expect(await myCoachName(USERS.hugo, WORKSPACE_A)).toBeNull();
    expect(await myCoachName(USERS.marine, WORKSPACE_A)).toBeNull();
  });
});
