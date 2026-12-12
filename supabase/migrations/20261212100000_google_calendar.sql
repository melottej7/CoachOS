-- décision 2026-12-12-google-agenda · Google Agenda dans les deux sens, côté coach et côté élève. Chaque compte relie son Google ; CoachOS crée dans
-- ce Google un agenda à lui, « CoachOS », et y tient ses événements (séances publiées, courses, rendez-vous). Ce que la
-- personne y déplace revient dans CoachOS quand c’est permis (élève : sa séance ; coach : son rendez-vous). Ses
-- autres agendas ne sont jamais lus en détail : seules les plages « occupé » sont gardées, pour le planning.
-- Additive : trois tables réservées au serveur (aucun droit pour les comptes). Jetons chiffrés (AES-GCM, comme Strava).
begin;

create table public.google_calendar_connections (
  workspace_id uuid not null,
  user_id uuid not null,
  role text not null check (role in ('coach', 'athlete')),
  athlete_id uuid,
  google_account text not null check (length(google_account) between 1 and 320),
  app_origin text not null check (app_origin ~ '^https?://' and length(app_origin) <= 200),
  calendar_id text check (calendar_id is null or length(calendar_id) <= 300),
  scope text not null check (length(scope) <= 500),
  access_token text not null check (length(access_token) <= 4000),
  refresh_token text not null check (length(refresh_token) <= 4000),
  expires_at timestamptz not null,
  sync_token text check (sync_token is null or length(sync_token) <= 2000),
  busy jsonb not null default '[]'::jsonb check (jsonb_typeof(busy) = 'array'),
  busy_until date,
  connected_at timestamptz not null default now(),
  last_sync_at timestamptz,
  last_error text check (last_error is null or length(last_error) <= 300),
  primary key (workspace_id, user_id),
  check ((role = 'athlete') = (athlete_id is not null)),
  foreign key (user_id) references public.users(id),
  foreign key (workspace_id) references public.workspaces(id),
  foreign key (workspace_id, athlete_id) references public.athletes(workspace_id, id)
);
create index google_calendar_connections_athlete_idx on public.google_calendar_connections (workspace_id, athlete_id) where athlete_id is not null;
alter table public.google_calendar_connections enable row level security;
revoke all on public.google_calendar_connections from anon, authenticated;
grant select, insert, update, delete on public.google_calendar_connections to service_role;

-- Un objet de CoachOS ↔ un événement de l’agenda « CoachOS » de la personne. `pushed_start` : la date (AAAA-MM-JJ) ou
-- l’instant (ISO) envoyé la dernière fois, pour reconnaître un déplacement fait dans Google.
create table public.google_event_links (
  workspace_id uuid not null,
  user_id uuid not null,
  object_kind text not null check (object_kind in ('workout', 'goal', 'appointment')),
  object_id uuid not null,
  event_id text not null check (length(event_id) between 1 and 1024),
  pushed_hash text not null check (length(pushed_hash) <= 100),
  pushed_start text not null check (length(pushed_start) <= 40),
  updated_at timestamptz not null default now(),
  primary key (workspace_id, user_id, object_kind, object_id),
  unique (workspace_id, user_id, event_id),
  foreign key (workspace_id, user_id) references public.google_calendar_connections(workspace_id, user_id) on delete cascade
);
alter table public.google_event_links enable row level security;
revoke all on public.google_event_links from anon, authenticated;
grant select, insert, update, delete on public.google_event_links to service_role;

-- Départ vers Google : empreinte d’un état aléatoire, à usage unique, valable dix minutes.
create table public.google_oauth_states (
  state_hash bytea primary key check (length(state_hash) = 32),
  workspace_id uuid not null,
  user_id uuid not null,
  role text not null check (role in ('coach', 'athlete')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  foreign key (user_id) references public.users(id),
  foreign key (workspace_id) references public.workspaces(id)
);
alter table public.google_oauth_states enable row level security;
revoke all on public.google_oauth_states from anon, authenticated;
grant select, insert, update, delete on public.google_oauth_states to service_role;

commit;
