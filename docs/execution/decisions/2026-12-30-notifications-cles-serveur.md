# Notifications : une clé mal collée sur le serveur se voit et se répare · 2026-12-30

- **Constat.** Sur l’iPhone du fondateur, « Tester » répond « n’a pas pu être joint par le serveur », sans code. Reproduit avec le code construit : de bonnes clés donnent toujours un code d’Apple ; une clé privée mal formée échoue en 3 ms, avant tout envoi. Le téléphone s’abonne quand même, et `/api/health` disait `push: true` car il regardait seulement si les clés étaient présentes.
- **Décision.** Le serveur contrôle ses deux clés (entières, de la même paire). Sinon rien n’est proposé au téléphone, « Tester » dit que le serveur est en cause, et `/api/health` donne `pushKeys` : `ok`, `missing`, `public_invalid`, `private_invalid` ou `mismatch`, jamais une clé. Une panne de réseau donne son code.
- **Outil.** `node scripts/cles-notifications.mjs` met chaque clé neuve dans le presse-papiers. Les téléphones refont leur abonnement seuls à la prochaine ouverture.
- **Vérifié.** 1 148 tests, types, construction, 4 parcours de notifications ; code construit essayé avec une clé abîmée puis de bonnes clés (Apple répond), deux rôles à 390 et 1440 px. Clés refaites dans Vercel : notifications reçues par le fondateur le 30 décembre. **Non vérifié** : `pushKeys: ok` en ligne (après la fusion) et l’abonnement refait seul sur le téléphone d’un élève.

## Pour ETAT.md après la fusion

- Fait et en ligne : clés de notification contrôlées par le serveur, `pushKeys` dans `/api/health` (décision 2026-12-30-notifications-cles-serveur).
- Retirer B7 et le retour ouvert du 29 décembre : notifications reçues par le fondateur le 30 décembre, une fois les clés refaites dans Vercel.
