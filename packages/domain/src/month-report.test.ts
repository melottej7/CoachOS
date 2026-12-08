import { describe, expect, it } from 'vitest';
import { cleanMonthReport, monthReportUserMessage, simulateMonthReport, type MonthReportFacts } from './month-report';

const f: MonthReportFacts = {
  month: 'novembre 2026', partial: false, due: 12, done: 10, missed: 2, noFeedback: 1, completion: 83, previousCompletion: 70,
  plannedMinutes: 540, plannedKm: 62.5, avgEffort: 6.2, previousAvgEffort: 5.8, streakWeeks: 4, sports: ['running'], goal: { sport: 'running', inDays: 40 },
};

describe('bilan du mois (domaine)', () => {
  it('le message à l’IA ne porte que des chiffres', () => {
    const m = monthReportUserMessage({ ...f, focus: 'course à pied' });
    expect(m).toContain('Spécialité du coach : course à pied.');
    expect(m).toContain('faites : 10');
    expect(m).toContain('62,5 km');
    expect(m).toContain('dans 40 jours');
  });
  it('la simulation salue le progrès et propose d’ajuster', () => {
    const o = simulateMonthReport(f);
    expect(o.status).toBe('ready');
    expect(o.message).toMatch(/^En novembre, tu as fait 10 séances sur 12 prévues \(83 %\)\./);
    expect(o.message).toContain('mieux que le mois d’avant');
    expect(o.message).toContain('on l’ajuste');
    expect(simulateMonthReport({ ...f, due: 0 }).status).toBe('abstain');
  });
  it('aucun prénom ne passe', () => {
    expect(cleanMonthReport({ status: 'ready', message: 'Bravo Noah, belle régularité.', pourLeCoach: '' }, ['Noah', 'Laurent']).message).toBe('Bravo, belle régularité.');
  });
});
