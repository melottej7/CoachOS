# Séance hors programme « Depuis Strava » · 2026-12-10

- **Problème ou demande.** Le fondateur : « Et si je l’ai sur Strava ? » La séance ajoutée hors programme (décisions 2026-12-10-seance-libre-rapide, -jai-fait-une-seance) se recopiait à la main.
- **Décision.** Strava relié : « Déjà sur Strava ? » en tête du formulaire, avec « Depuis Strava » (14 derniers jours, sans « Ta séance ? ») et l’import de fichier de montre ; l’activité choisie remplit sport, jour, durée, distance et nom, corrigeables. Elle part avec la séance (`activities`, `measureFile` ajoutés à `POST athlete-sessions`, contrat à jour) : le coach lit « Choisie dans son compte Strava ». Une activité déjà rattachée ailleurs est refusée avant de créer la séance (`assertActivitiesFree`), plus de séance vide. Strava non relié : une ligne « Relie ton compte ». Champ date tenu à la largeur de son cadre (débordait sur iPhone). Rien de Strava vers l’IA. Sans migration.
- **Vérifié.** Typecheck ; tests `athlete-session` (provenance, doublon refusé sans séance vide), `feedback` ; parcours `strava` (2) et `seance-eleve` (3) ; vu à 390 et 1440 px. **Non vérifié :** vrai compte Strava, champ date sur un vrai iPhone.

## Pour ETAT.md après la fusion

- Fait et en ligne : compléter la ligne **Séance libre de l’élève** par : « Depuis Strava » dans le formulaire, l’activité remplit tout et le coach voit sa provenance (décision 2026-12-10-seance-libre-strava).
