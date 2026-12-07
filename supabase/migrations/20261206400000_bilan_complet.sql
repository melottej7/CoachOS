-- D-262 : bilan plus complet, inspiré du questionnaire de Foulée et adapté à chaque sport. Volume des 4 dernières semaines,
-- repère récent du sport principal (chrono ou test de 6 minutes en course, FTP en vélo, 400 m en natation) et son ancienneté,
-- investissement, temps du week-end, goût pour le fractionné ; épreuves du vélo, de la natation, du triathlon et du duathlon.
-- Aucune donnée de santé. Additif : colonnes facultatives, liste des épreuves élargie. Les lignes existantes ne changent pas ;
-- l'ancien code reste valable.
begin;

alter table public.athlete_profiles
  add column if not exists recent_hours text check (recent_hours in ('lt1','1to2','2to4','4to6','6to10','gt10')),
  add column if not exists ref_run_distance text check (ref_run_distance in ('5k','10k','half','marathon','test6')),
  add column if not exists ref_run_seconds integer check (ref_run_seconds between 600 and 36000),
  add column if not exists ref_run_test_m smallint check (ref_run_test_m between 800 and 2600),
  add column if not exists ref_ftp_w smallint check (ref_ftp_w between 50 and 600),
  add column if not exists ref_swim400_s smallint check (ref_swim400_s between 180 and 1200),
  add column if not exists ref_age text check (ref_age in ('lt3m','3to12m','gt1y')),
  add column if not exists commitment text check (commitment in ('relaxed','serious','all_in')),
  add column if not exists weekend_minutes text check (weekend_minutes in ('lt60','60to90','90to120','120to180','gt180')),
  add column if not exists intervals_taste text check (intervals_taste in ('like','ok','dislike'));

comment on column public.athlete_profiles.ref_run_distance is 'Repère récent déclaré au bilan (D-262) : estimation, le coach fixe les repères.';

alter table public.athlete_profiles drop constraint if exists athlete_profiles_goal_distance_check;
alter table public.athlete_profiles add constraint athlete_profiles_goal_distance_check
  check (goal_distance in ('5k','10k','half','marathon','trail','cyclo','tt','swim_short','swim_open','tri_s','tri_m','tri_l','tri_xl','du_s','du_m','other'));

commit;
