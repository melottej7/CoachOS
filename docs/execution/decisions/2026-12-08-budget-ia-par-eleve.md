# Budget IA par élève · 2026-12-08

- **Problème ou demande.** Tranche 12 du plan « côté coach pour 20 à 100 élèves » (validé le 8 décembre) : un budget fixe de 10 $ par espace bloque l’IA d’un coach à 50 élèves au milieu du mois (coût estimé de 20 à 45 $ par mois à 50 élèves).
- **Décision.** Le budget du mois d’un espace = part par élève actif × nombre d’élèves actifs, jamais sous le minimum de l’espace. Part : `COACHOS_AI_BUDGET_PER_ATHLETE_USD` (0,50 $ par défaut) ; minimum : `COACHOS_AI_MONTHLY_BUDGET_USD` (10 $ par défaut, inchangé). Recalculé à chaque appel. Paramètres › IA dit le calcul, le coût réel par élève et les trois élèves qui coûtent le plus (coût journalisé avec chaque proposition) ; la part du brief et de l’assistant (sans élève) est donnée à part.
- **Écart au plan.** Pas de migration : `ai_budget.budget_micros` est déjà réécrit à chaque réservation. Phrase de Paramètres sur les messages corrigée (la notice v7 les autorise sur demande d’un brouillon).
- **Vérifié.** Typecheck ; tests domaine (part, minimum) et serveur (budget selon l’effectif, coût par élève, budget épuisé sans appel) ; parcours `budget-ia-eleve` à 1440 et 390 px. **Non vérifié** : en ligne.

## Pour ETAT.md après la fusion

- Fait et en ligne : budget IA par élève actif (0,50 $ par défaut, 10 $ au moins par espace), coût réel par élève dans Paramètres › IA (décision 2026-12-08-budget-ia-par-eleve).
- Pour le fondateur : régler `COACHOS_AI_BUDGET_PER_ATHLETE_USD` dans Vercel si 0,50 $ par élève ne convient pas (rien à faire sinon).
- En cours et à suivre : plan « côté coach pour 20 à 100 élèves » terminé ; retours des coachs testeurs.
