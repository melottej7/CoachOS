# « Pour aller plus loin », la suite du bilan · 2026-12-30

- **Demande.** Jérôme : plus de détail sur les objectifs et le passé des élèves, « à fond », en professionnel de l’encadrement. Presque tout Foulée est repris depuis D-262 ; ce qui manquait est ce qu’un coach demande au premier appel.
- **Décision.** L’essentiel ne change pas. Il ouvre ensuite sur une suite facultative (12 questions au plus, adaptées au sport, à l’arrêt et à l’objectif) : parcours, objectif, quotidien. Chaque écran s’enregistre et le coach voit les réponses au fur et à mesure ; « Envoyer » le prévient. Elle se reprend depuis Aujourd’hui et le Profil ; le coach pose les mêmes questions en entretien.
- **À creuser.** En tête de l’onglet Bilan, des règles fixes (sans IA) relèvent première fois, écart de chrono, séances voulues, course trop proche, raison d’arrêt. Des pistes, jamais un verdict. Une course citée va au calendrier d’un geste.
- **Effets.** Méthode de l’IA : distance d’un trail, séances souhaitées, et à partir de 50 ans +10 % par semaine et une semaine allégée sur trois (méthodologie Foulée, annexe H). Faisabilité : la plus longue course déjà faite. L’IA lit les choix et les chiffres, jamais les phrases ni les noms.
- **Limites.** Aucune donnée de santé (D-084) ; tranche d’âge et non date de naissance. Objectif changé de type ou de distance : ses réponses sont redemandées. Politique de confidentialité v10.
- **Technique.** Table `athlete_backgrounds` (migration `20261230100000`, additive), deux routes PATCH qui ne changent que les réponses envoyées.
- **Vérifié.** Tests, typecheck, construction, droits (élève, coach affecté, coach non affecté), parcours `bilan-approfondi` et `bilan-complet`, deux rôles vus à 390 et 1440 px. Migration appliquée en ligne par le fondateur le 30 décembre (« Target: project CoachOS · production », « Finished supabase db push. », deux migrations). Non vérifié : un vrai élève.
- **Réexamen.** Retirer les questions que les élèves passent le plus.

## Pour ETAT.md après la fusion

- Fait et en ligne : **Bilan approfondi « Pour aller plus loin »** : parcours, objectif et quotidien, facultatif, élève ou entretien ; « À creuser » en tête de l’onglet Bilan ; courses en vue au calendrier d’un geste (décision 2026-12-30-bilan-approfondi).
- En cours et à suivre : regarder quelles questions sont passées après les premiers vrais bilans.
- Pour le fondateur : E, remplir « Pour aller plus loin » avec un vrai élève pendant un appel et dire ce qui manque. B16 est fait : `20261212100000_google_calendar` appliquée en ligne le 30 décembre avec celle du bilan.
