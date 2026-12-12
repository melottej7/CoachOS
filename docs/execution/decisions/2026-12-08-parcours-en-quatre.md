# Parcours de bout en bout en quatre morceaux, sans rechargement parasite · 2026-12-08

- **Problème.** Sur main, le contrôle « Parcours de bout en bout » ne finissait plus : plus de 35 min pour 117 parcours sur un seul serveur, et chaque fusion annulait le contrôle de la précédente. Quatre parcours échouaient en suite complète mais passaient seuls.
- **Décision.** Quatre morceaux en parallèle (chacun son serveur et sa base fictive neuve, 5 à 10 min), puis un bilan au nom stable « Parcours de bout en bout » ; sur main, une fusion n’annule plus le contrôle précédent. Dans `e2e/contextes.ts`, que tous les parcours utilisent : les fenêtres ignorent les consignes « relis ou recharge la page » du serveur de développement, et `goto`/`reload` attendent que React ait pris la page.
- **Cause des échecs.** Test fragile, pas l’app : le serveur de développement compile une route à sa première ouverture et fait alors relire ou recharger toutes les fenêtres, au milieu d’un geste (clic perdu, menu refermé, relecture qui écrase la réponse fraîche). L’app en ligne n’a pas ce canal.
- **Vrai défaut corrigé.** Le découpage a révélé que la simulation de programme (IA éteinte) dépassait le volume d’une petite semaine (seuil de 39′ dans 60′) : seuil court de 24′ sous 39′ par séance, test unitaire ajouté.
- **Vérifié.** Les parcours concernés, seuls et dans la suite qui reproduisait l’échec ; tests du domaine ; contrôles de la PR. **Non vérifié.** Rien côté interface (aucun écran modifié).

## Pour ETAT.md après la fusion

- Fait et en ligne : parcours de bout en bout en quatre morceaux parallèles, verts, plus de rechargements parasites ; simulation de programme tenue au volume des petites semaines.
- En cours et à suivre : rien.
- Pour le fondateur : (C) on peut désormais exiger « Parcours de bout en bout » dans la règle « main protégé » (Settings › Rules › main protégé › Require status checks).
