-- Modifier un message déjà envoyé (décision 2026-12-30-modifier-un-message).
-- Additif : une colonne facultative par fil. Vide = jamais modifié ; l'ancien texte n'est pas gardé.
-- Écriture par commandes serveur uniquement, par l'auteur seul ; lecture sous les règles RLS existantes.
begin;
alter table public.messages add column if not exists edited_at timestamptz;
alter table public.team_messages add column if not exists edited_at timestamptz;
commit;
