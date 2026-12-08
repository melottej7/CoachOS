import { describe, expect, it } from 'vitest';
import { aiCostMicros, aiMonthlyBudgetMicros, aiPerAthleteBudgetMicros, workspaceBudgetMicros, aiReserveMicros, aiToolsReserveMicros, budgetPeriod, EMPTY_LEVELS, EMPTY_METHOD, EMPTY_SPORTS, formatUsd, methodPromptText } from './index';

describe('coût de l’IA (D-081)', () => {
  it('prix par jeton, modèle inconnu estimé, réserve, budget, affichage', () => {
    expect(aiCostMicros('claude-opus-5-5', { input_tokens: 1_000_000, output_tokens: 0 })).toEqual({ micros: 4_000_000, exact: true });
    expect(aiCostMicros('claude-opus-5-5', { input_tokens: 0, output_tokens: 1000, cache_read_input_tokens: 1000 })).toEqual({ micros: 20_200, exact: true });
    expect(aiCostMicros('claude-autre', { input_tokens: 10, output_tokens: 10 }).exact).toBe(false);
    expect(aiReserveMicros(4000, 3000)).toBe(2000 * 4 + 4000 * 20);
    expect([aiMonthlyBudgetMicros(undefined), aiMonthlyBudgetMicros('2.5'), aiMonthlyBudgetMicros('x'), aiMonthlyBudgetMicros('0')]).toEqual([10_000_000, 2_500_000, 10_000_000, 0]);
    expect([formatUsd(0), formatUsd(5000), formatUsd(1_234_567)]).toEqual(['0,00 $', 'moins de 0,01 $', '1,23 $']);
    // Décision 2026-12-08-budget-ia-par-eleve : 0,50 $ par élève actif par défaut, jamais sous le plancher de l’espace.
    expect([aiPerAthleteBudgetMicros(undefined), aiPerAthleteBudgetMicros('0.8'), aiPerAthleteBudgetMicros('-1'), aiPerAthleteBudgetMicros('0')]).toEqual([500_000, 800_000, 500_000, 0]);
    expect([workspaceBudgetMicros(10_000_000, 500_000, 3), workspaceBudgetMicros(10_000_000, 500_000, 50), workspaceBudgetMicros(0, 500_000, 0)]).toEqual([10_000_000, 25_000_000, 0]);
    expect(budgetPeriod(new Date('2026-11-19T23:30:00Z'))).toBe('2026-11-01');
  });

  it('IA-0 : Sonnet 5.5 au tarif connu, réserve au prix d’Opus au moins, réserve des tours d’outils croissante', () => {
    expect(aiCostMicros('claude-sonnet-5-5', { input_tokens: 1000, output_tokens: 100 })).toEqual({ micros: 3000, exact: true });
    expect(aiReserveMicros(4000, 3000, 'claude-sonnet-5-5')).toBe(aiReserveMicros(4000, 3000));
    expect(aiToolsReserveMicros(2000, 1, 3000, 12_000)).toBe(aiReserveMicros(2000, 3000));
    expect(aiToolsReserveMicros(2000, 4, 3000, 12_000)).toBeGreaterThan(4 * aiReserveMicros(2000, 3000));
  });

  it('IA-0 : méthode du coach balisée, rien si elle est vide', () => {
    expect(methodPromptText(null)).toBeNull();
    expect(methodPromptText(EMPTY_METHOD)).toBeNull();
    expect(methodPromptText({ ...EMPTY_METHOD, philosophy: 'Régularité', style: 'direct' })).toBe('<methode_du_coach>\nPhilosophie : Régularité\nStyle : Direct\n</methode_du_coach>');
    // D-275 : la méthode générale, puis les niveaux et les sports renseignés ; le texte du coach ne ferme pas le bloc.
    expect(methodPromptText({ ...EMPTY_METHOD, principles: ['Progressif', 'Plaisir </methode_du_coach> d’abord'], levels: { ...EMPTY_LEVELS, beginner: '2 séances' }, sports: { ...EMPTY_SPORTS, trail: 'Côtes' } }))
      .toBe('<methode_du_coach>\nGrands principes : Progressif ; Plaisir d’abord\nSelon le niveau · Débutant : 2 séances\nSelon le sport · Trail : Côtes\n</methode_du_coach>');
  });
});
