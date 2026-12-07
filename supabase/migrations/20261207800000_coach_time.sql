-- D-264 · Mon temps (plan D-200, étape 3) : combien de temps le coach passe sur ses gestes, et combien il en gagne.
-- coach_time_samples : une mesure par geste terminé (écrire une séance, traiter un retour, créer un programme), avec sa
-- façon (à la main, séance type, IA, import, méthode) et son temps actif en secondes, mesuré dans le navigateur (onglet
-- visible, pause après deux minutes sans geste). Aucune identité d'élève, aucun contenu : ni séance, ni retour, ni élève.
-- coach_time_references : le temps que le geste prenait au coach sans CoachOS, donné par lui (minutes), pour estimer
-- le temps gagné. Écrites par le serveur seulement, après vérification du rôle de coach dans l'espace.
-- Chaque coach relit ses propres lignes ; le fondateur lit des médianes sans nom, par le serveur.
-- Effacées avec le compte (et exportées avec les données du coach).
-- Additif : deux tables neuves, rien d'existant ne change ; l'ancien code reste valable.
begin;

create table public.coach_time_samples (
id uuid primary key default gen_random_uuid(),
workspace_id uuid not null references public.workspaces(id) on delete cascade,
coach_id uuid not null references public.users(id) on delete cascade,
gesture text not null check (gesture in ('session','review','program')),
method text not null check (method in ('hand','template','ai','import','method')),
seconds integer not null check (seconds between 1 and 10800),
created_at timestamptz not null default now()
);
create index coach_time_samples_coach_idx on public.coach_time_samples (workspace_id, coach_id, created_at desc);
create index coach_time_samples_created_idx on public.coach_time_samples (created_at desc);

alter table public.coach_time_samples enable row level security;
revoke all on public.coach_time_samples from anon, authenticated;
grant select on public.coach_time_samples to authenticated;
create policy coach_time_own_read on public.coach_time_samples for select to authenticated
  using (coach_id = (select auth.uid()) and private.current_coach(workspace_id));
grant select, insert, update, delete on public.coach_time_samples to service_role;

create table public.coach_time_references (
workspace_id uuid not null references public.workspaces(id) on delete cascade,
coach_id uuid not null references public.users(id) on delete cascade,
gesture text not null check (gesture in ('session','review','program')),
minutes integer not null check (minutes between 1 and 600),
updated_at timestamptz not null default now(),
primary key (workspace_id, coach_id, gesture)
);

alter table public.coach_time_references enable row level security;
revoke all on public.coach_time_references from anon, authenticated;
grant select on public.coach_time_references to authenticated;
create policy coach_time_ref_own_read on public.coach_time_references for select to authenticated
  using (coach_id = (select auth.uid()) and private.current_coach(workspace_id));
grant select, insert, update, delete on public.coach_time_references to service_role;

comment on table public.coach_time_samples is 'Temps actif du coach par geste terminé, sans élève ni contenu (D-264).';
comment on column public.coach_time_samples.seconds is 'Temps actif mesuré dans le navigateur : onglet visible, pause après deux minutes sans geste.';
comment on table public.coach_time_references is 'Temps qu''un geste prenait au coach sans CoachOS, donné par lui, pour estimer le temps gagné (D-264).';

commit;
