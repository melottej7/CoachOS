-- Décision 2026-12-08-specialites-fitness : remise en forme, Hyrox et CrossFit (pack « Fitness et entraînement hybride »).
-- Migration additive, groupée pour les tranches 13 à 17 : sports, épreuves visées, matériel des exercices, score d'un retour.
begin;

-- 1. Trois sports de plus.
alter table public.sports drop constraint sports_code_check;
alter table public.sports add constraint sports_code_check
  check (code in ('running','trail','cycling','swimming','triathlon','duathlon','strength','fitness','hyrox','crossfit'));
insert into public.sports(code) values ('fitness'), ('hyrox'), ('crossfit') on conflict do nothing;

alter table public.workspace_profiles drop constraint workspace_profiles_sports_check;
alter table public.workspace_profiles add constraint workspace_profiles_sports_check
  check (sports <@ array['running','trail','cycling','swimming','triathlon','duathlon','strength','fitness','hyrox','crossfit']);

alter table public.athlete_profiles drop constraint if exists athlete_profiles_other_sports_check;
alter table public.athlete_profiles add constraint athlete_profiles_other_sports_check
  check (other_sports <@ array['running','trail','cycling','swimming','triathlon','duathlon','strength','fitness','hyrox','crossfit']::text[]);

-- 2. Épreuves visées : catégories Hyrox et compétitions CrossFit.
alter table public.athlete_profiles drop constraint if exists athlete_profiles_goal_distance_check;
alter table public.athlete_profiles add constraint athlete_profiles_goal_distance_check
  check (goal_distance in ('5k','10k','half','marathon','trail','cyclo','tt','swim_short','swim_open','tri_s','tri_m','tri_l','tri_xl','du_s','du_m',
                           'hyrox_open','hyrox_pro','hyrox_doubles','hyrox_relay','cf_open','cf_local','other'));

-- 3. Matériel des exercices : box, wall ball, traîneau, rameur, SkiErg, vélo à air, corde à sauter, anneaux, sandbag.
alter table public.exercises drop constraint if exists exercises_equipment_check;
alter table public.exercises add constraint exercises_equipment_check
  check (equipment <@ array['bodyweight','dumbbells','kettlebell','barbell','bands','pullup_bar','bench','machine','mat',
                            'box','wall_ball','sled','rower','ski_erg','bike_erg','jump_rope','rings','sandbag']::text[]);

-- 4. Score d'une séance au format chronométré (AMRAP, For time…), donné par l'élève dans son retour.
alter table public.feedbacks add column if not exists wod_score jsonb
  check (wod_score is null or jsonb_typeof(wod_score) = 'object');
comment on column public.feedbacks.wod_score is 'Score déclaré par l''élève pour une séance chronométrée (tours et répétitions, temps, répétitions ou charge).';

commit;
