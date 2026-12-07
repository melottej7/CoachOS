# Décisions · un fichier par décision

Depuis le 7 décembre 2026, chaque décision a son propre fichier dans ce dossier. Les décisions D-001 à D-282 restent dans [../DECISIONS.md](../DECISIONS.md), qui ne reçoit plus d’entrée nouvelle.

**Pourquoi.** Plusieurs conversations travaillent en même temps. Quand toutes écrivaient à la fin de DECISIONS.md et prenaient « le numéro suivant », deux PR prenaient le même numéro et se bloquaient au moment de fusionner.

## Nommer le fichier

`AAAA-MM-JJ-sujet-court.md`, en minuscules, mots séparés par des tirets, sans accents. Exemples : `2026-12-07-conflits-entre-conversations.md`, `2026-12-08-agenda-google-eleve.md`.

- La date est celle du jour où la décision est prise ; le sujet suffit à rendre le nom unique.
- Pas de numéro. Pour citer une décision ailleurs (code, ETAT.md, autre décision), écrire le nom du fichier sans `.md`, par exemple « décision 2026-12-07-conflits-entre-conversations ». Les anciens numéros D-xxx restent valables pour les décisions d’avant.
- Le dossier se lit dans l’ordre des noms, donc dans l’ordre chronologique.

## Contenu du fichier (dix lignes au plus pour la décision)

```markdown
# Titre court · 2026-12-07

- **Problème ou demande.** …
- **Décision.** …
- **Raison.** …
- **Vérifié / non vérifié.** …
- **Réexamen.** … (si utile)

## Pour ETAT.md après la fusion

- Fait et en ligne : une ligne.
- En cours et à suivre : la prochaine action, ou « rien ».
- Pour le fondateur : ajouts ou retraits, une ligne par point (catégorie A à E).
```

La section « Pour ETAT.md après la fusion » sert à la mise à jour d’ETAT.md, qui ne se fait plus dans la PR de la tranche (voir CLAUDE.md, point 4).
