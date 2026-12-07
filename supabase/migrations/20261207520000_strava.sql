-- D-260 · Strava relié par l’élève, comme dans Foulée. L’élève relie son compte ; ses activités récentes sont lues en
-- direct chez Strava, jamais copiées en masse. Seule l’activité qu’il choisit pour un retour est gardée (sport, début,
-- durée, distance, dénivelé, identifiant Strava) et vue par son coach. Rien de Strava ne part à l’IA (règle du code).
-- Additive : deux tables réservées au serveur (aucun droit pour les comptes), et la valeur « strava » acceptée là où
-- « fit », « tcx » et « gpx » l’étaient (contrôles élargis, rien d’existant ne change).
begin;

alter table public.workout_activities drop constraint if exists workout_activities_format_check;
alter table public.workout_activities add constraint workout_activities_format_check check (format in ('fit', 'tcx', 'gpx', 'strava'));
alter table public.workout_activities add column external_id text check (external_id ~ '^[0-9]{1,30}$');
alter table public.workout_activities add column elevation_m integer check (elevation_m between 0 and 20000);
alter table public.workout_activities add constraint workout_activities_strava_id check ((format = 'strava') = (external_id is not null));

alter table public.workout_results drop constraint if exists workout_results_measure_file_check;
alter table public.workout_results add constraint workout_results_measure_file_check check (measure_file in ('fit', 'tcx', 'gpx', 'strava'));

-- Compte Strava relié à un élève d’un espace. Jetons chiffrés par le serveur (AES-GCM) ; lus et écrits par le serveur seul.
create table public.strava_connections (
  workspace_id uuid not null,
  athlete_id uuid not null,
  strava_athlete_id bigint not null check (strava_athlete_id > 0),
  scope text not null check (length(scope) <= 200),
  access_token text not null check (length(access_token) <= 1000),
  refresh_token text not null check (length(refresh_token) <= 1000),
  expires_at timestamptz not null,
  connected_at timestamptz not null default now(),
  last_used_at timestamptz,
  primary key (workspace_id, athlete_id),
  foreign key (workspace_id, athlete_id) references public.athletes(workspace_id, id)
);
create index strava_connections_by_strava_athlete_idx on public.strava_connections (strava_athlete_id);
alter table public.strava_connections enable row level security;
revoke all on public.strava_connections from anon, authenticated;
grant select, insert, update, delete on public.strava_connections to service_role;

-- Départ vers Strava : empreinte d’un état aléatoire, à usage unique, valable dix minutes.
create table public.strava_oauth_states (
  state_hash bytea primary key check (length(state_hash) = 32),
  workspace_id uuid not null,
  athlete_id uuid not null,
  user_id uuid not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  foreign key (workspace_id, athlete_id) references public.athletes(workspace_id, id)
);
alter table public.strava_oauth_states enable row level security;
revoke all on public.strava_oauth_states from anon, authenticated;
grant select, insert, update, delete on public.strava_oauth_states to service_role;

commit;
