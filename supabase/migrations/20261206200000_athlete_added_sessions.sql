-- D-255 · Séance ajoutée par l’élève : une activité faite hors programme (sport, durée, distance), visible par son
-- coach comme une séance publiée avec son retour, marquée « Ajoutée par l’élève ». Migration additive.
alter table public.workouts add column if not exists added_by_athlete boolean not null default false;
