# Vitesse : moins d’allers-retours avec la base · 2026-12-09

- **Problème ou demande.** Le fondateur trouve l’appli lente. Mesuré en local avec 3 ms simulées par échange avec la base (Vercel Dublin ↔ Supabase Irlande) : 121 échanges pour l’Accueil coach, 95 pour Aujourd’hui élève ; chaque lecture coûtait 5 échanges pour 1 utile, et le cadre et la page relisaient l’identité et le contexte.
- **Décision.** La transaction s’ouvre avec l’identité et le rôle en un seul envoi (`transactionWith`, identifiant écrit seulement s’il a la forme stricte d’un UUID, sinon l’ancienne voie à paramètre) ; React `cache` sur l’identité, le contexte coach et élève, les boîtes de messages, les comptes de la navigation et l’alerte d’abonnement (une lecture par rendu) ; pool en ligne de 3 à 8 connexions.
- **Raison.** Gagner du temps à chaque page sans rien changer à l’écran ni aux droits (RLS et commandes inchangées).
- **Vérifié.** Accueil coach 121 → 77 échanges (364 → 219 ms), Calendrier 100 → 63, Élèves 93 → 65, Aujourd’hui 95 → 57 (239 → 130 ms) ; prélude vérifié sur un vrai PostgreSQL (rôle et identité remis à zéro après commit ou erreur) ; 1 052 tests, typecheck ; les deux rôles ouverts à 390 et 1440 px. **Non vérifié :** le gain en ligne (pages connectées non mesurables d’ici).

## Pour ETAT.md après la fusion

- Fait et en ligne : **Vitesse, base** : une lecture = 3 échanges au lieu de 5, identité et contexte lus une fois par page, pool de 8 (décision 2026-12-09-vitesse-base).
- En cours et à suivre : tranches suivantes du plan vitesse et fluidité (écrans d’attente, gestes instantanés, JavaScript allégé, gestes au téléphone).
- Pour le fondateur : rien.
