-- Décision 2026-12-08-vue-par-eleve · Pastille « Vue par l’élève » : la dernière version publiée que l’élève a ouverte
-- (sur Aujourd’hui ou sur la page de la séance) et quand. Le coach sait si sa séance, ou sa modification, a été lue.
-- Migration additive.
alter table public.workouts add column if not exists athlete_seen_revision integer check (athlete_seen_revision > 0);
alter table public.workouts add column if not exists athlete_seen_at timestamptz;
