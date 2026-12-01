-- D-217 · Lien d'invitation unique par espace : le coach partage un seul lien (WhatsApp, SMS) ; chaque élève qui l'ouvre
-- crée son compte (adresse et mot de passe) ou se connecte, puis arrive dans l'espace sans que le coach saisisse rien.
-- join_links : un lien actif au plus par espace. La base ne garde que l'empreinte du jeton (le jeton est dérivé de
-- l'identifiant par la clé secrète du serveur, comme D-149) ; « en pause » se réactive, « remplacé » est définitif.
-- Table du serveur seul : ni anon ni authenticated ne la lisent.
-- athlete_joins : trace de l'arrivée par le lien (quel lien, quelle version de la politique de confidentialité acceptée,
-- quand). Lue par l'élève et par son coach affecté (dossier) ; partie avec le dossier (catalogue workspace_id + athlete_id).
-- Additif : deux tables neuves et un type de notification de plus ; rien d'existant ne change, l'ancien code reste valable.
begin;

create table public.join_links (
workspace_id uuid not null references public.workspaces(id) on delete cascade,
id uuid not null default gen_random_uuid(),
secret_hash bytea not null unique,
paused_at timestamptz,
revoked_at timestamptz,
created_at timestamptz not null default now(),
primary key (workspace_id, id)
);
create unique index join_links_one_live on public.join_links (workspace_id) where revoked_at is null;

alter table public.join_links enable row level security;
revoke all on public.join_links from anon, authenticated;
grant select, insert, update, delete on public.join_links to service_role;

create table public.athlete_joins (
workspace_id uuid not null,
athlete_id uuid not null,
link_id uuid not null,
privacy_version text not null check (length(privacy_version) between 1 and 80),
created_at timestamptz not null default now(),
primary key (workspace_id, athlete_id),
foreign key (workspace_id, athlete_id) references public.athletes(workspace_id, id) on delete cascade,
foreign key (workspace_id, link_id) references public.join_links(workspace_id, id) on delete cascade
);
create index athlete_joins_link_idx on public.athlete_joins (workspace_id, link_id);

alter table public.athlete_joins enable row level security;
revoke all on public.athlete_joins from anon, authenticated;
grant select on public.athlete_joins to authenticated;
grant select, insert, update, delete on public.athlete_joins to service_role;
-- Dossier de l'élève : son coach affecté et lui-même.
create policy athlete_data on public.athlete_joins for select to authenticated
using (private.assigned(workspace_id, athlete_id) or private.own_athlete(workspace_id, athlete_id));

-- Notification « … a rejoint ton espace par ton lien » pour le coach : la liste des types s'élargit, les anciens restent admis.
alter table public.notifications
  drop constraint notifications_kind,
  add constraint notifications_kind check (kind in ('workouts_published','message','feedback','bilan_submitted','group_message','athlete_joined'));

comment on table public.join_links is 'Lien d''invitation unique par espace (D-217). Empreinte du jeton seulement ; un lien vivant au plus par espace.';
comment on table public.athlete_joins is 'Arrivée d''un élève par le lien de l''espace, avec la version de la politique de confidentialité acceptée (D-217).';

commit;
