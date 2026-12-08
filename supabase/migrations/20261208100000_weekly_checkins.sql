-- « Point de la semaine » (décision 2026-12-08-point-de-la-semaine) : quatre réponses fermées de 1 à 5 que l'élève
-- envoie en fin de semaine quand son coach l'a activé. Version « sans le corps », choisie par le fondateur pour rester
-- dans D-084 : énergie pour s'entraîner, envie, programme tenable, temps disponible. Ni sommeil, ni douleur, ni
-- courbatures, ni humeur, ni texte libre.
-- Écrite par le serveur seulement, après vérification que l'élève est bien lui-même dans l'espace et que son coach a
-- activé le point. Lue par l'élève et par son coach affecté. Part avec le dossier ou le compte (cascade).
-- Additif : une colonne avec valeur par défaut, une table neuve, une règle de suivi en plus ; l'ancien code reste valable.
begin;

alter table public.athletes add column weekly_checkin boolean not null default false;
comment on column public.athletes.weekly_checkin is 'Le coach a activé le « Point de la semaine » pour cet élève.';

create table public.athlete_checkins (
workspace_id uuid not null,
athlete_id uuid not null,
week_start date not null check (extract(isodow from week_start) = 1),
energy smallint not null check (energy between 1 and 5),
drive smallint not null check (drive between 1 and 5),
load smallint not null check (load between 1 and 5),
time_available smallint not null check (time_available between 1 and 5),
created_at timestamptz not null default now(),
updated_at timestamptz not null default now(),
primary key (workspace_id, athlete_id, week_start),
foreign key (workspace_id, athlete_id) references public.athletes(workspace_id, id) on delete cascade
);

alter table public.athlete_checkins enable row level security;
revoke all on public.athlete_checkins from anon, authenticated;
grant select on public.athlete_checkins to authenticated;
grant select, insert, update, delete on public.athlete_checkins to service_role;
-- Dossier de l'élève : son coach affecté et lui-même.
create policy athlete_data on public.athlete_checkins for select to authenticated
using (private.assigned(workspace_id, athlete_id) or private.own_athlete(workspace_id, athlete_id));

comment on table public.athlete_checkins is 'Point de la semaine de l''élève : quatre réponses fermées de 1 à 5, sans donnée de santé ni texte libre.';

-- Suivi automatique « Point de la semaine en baisse ».
alter table public.auto_task_states drop constraint auto_task_states_rule_check;
alter table public.auto_task_states add constraint auto_task_states_rule_check
  check (rule in ('feedback_review','no_upcoming','invite_pending','profile_missing','level_unconfirmed','vma_missing','message_reply','onboarding_call','bilan_confirm','readiness_talk','checkin_drop'));
alter table public.auto_rule_settings drop constraint auto_rule_settings_rule_check;
alter table public.auto_rule_settings add constraint auto_rule_settings_rule_check
  check (rule in ('feedback_review','no_upcoming','invite_pending','profile_missing','level_unconfirmed','vma_missing','message_reply','onboarding_call','bilan_confirm','readiness_talk','checkin_drop'));

commit;
