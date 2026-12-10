-- Décision 2026-12-10-blocs-de-seance · Les tours (« laps ») d’une activité rattachée à une séance, lus dans le fichier
-- de la montre ou chez Strava quand l’élève la choisit : durée et distance de chaque tour, rien d’autre. L’appli en tire
-- les blocs rapides et leur allure pour le coach, par un calcul simple, sans IA. Migration additive.
alter table public.workout_activities add column if not exists laps jsonb not null default '[]'::jsonb;
alter table public.workout_activities drop constraint if exists workout_activities_laps_array;
alter table public.workout_activities add constraint workout_activities_laps_array
  check (jsonb_typeof(laps) = 'array' and jsonb_array_length(laps) <= 60);
