-- D-244 : objectif guidé de l'élève (général, ou précis et daté avec distance et chrono visé facultatifs) ; aucun poids ni
-- donnée de santé. D-245 : analyse de l'objectif par l'IA, tracée dans ai_suggestions, module « goal ».
-- Additif : colonnes facultatives, liste des modules élargie. Les lignes existantes ne changent pas ; l'ancien code reste valable.
begin;

alter table public.athlete_profiles
  add column if not exists goal_kind text check (goal_kind in ('general','dated')),
  add column if not exists goal_general text check (goal_general in ('fitness','weight','regular','comeback','progress','other')),
  add column if not exists goal_distance text check (goal_distance in ('5k','10k','half','marathon','trail','other')),
  add column if not exists goal_target_seconds integer check (goal_target_seconds between 600 and 172800);

comment on column public.athlete_profiles.goal_kind is 'Objectif général ou précis et daté (D-244).';

alter table public.ai_suggestions drop constraint if exists ai_suggestions_module_check;
alter table public.ai_suggestions add constraint ai_suggestions_module_check
  check (module in ('summary','fatigue','anomaly','adaptation','feedback','alert','dictation','method','program','import','exercise','goal'));

commit;
