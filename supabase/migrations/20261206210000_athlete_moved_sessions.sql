-- D-258 · L’élève déplace lui-même une séance publiée : son coach la voit « Déplacée par l’élève » jusqu’à sa prochaine
-- publication. Additive : une colonne, fausse par défaut.
alter table public.workouts add column if not exists moved_by_athlete boolean not null default false;
