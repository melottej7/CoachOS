-- Onglet « Conseils » (décision 2026-12-08-conseils) : fiches courtes (nutrition, récupération, sommeil…) qu'un coach
-- écrit, copie des fiches CoachOS ou tire d'un PDF, puis publie à tous ses élèves, à un groupe ou à un élève.
-- Écrites par le serveur seulement, après contrôle du coach. Le coach auteur les lit toutes ; un élève ne lit que les
-- fiches publiées qui le visent : « tous » = les élèves que ce coach, toujours membre de l'espace, suit aujourd'hui, un groupe dont il est membre, ou lui.
-- Additif : une table neuve, une fonction, un module d'IA de plus ; l'ancien code reste valable.
begin;

create table public.advice_cards (
workspace_id uuid not null references public.workspaces(id) on delete cascade,
id uuid not null default gen_random_uuid(),
coach_id uuid not null,
theme text not null check (theme in ('nutrition','course','hydratation','recuperation','sommeil','mental','autre')),
title text not null check (char_length(title) between 2 and 90),
body text not null check (char_length(body) between 2 and 2000),
audience text not null default 'all' check (audience in ('all','team','athlete')),
team_id uuid,
athlete_id uuid,
catalog_key text check (catalog_key is null or char_length(catalog_key) <= 40),
source text not null default 'coach' check (source in ('coach','coachos','pdf')),
published_at timestamptz,
created_at timestamptz not null default now(),
updated_at timestamptz not null default now(),
primary key (workspace_id, id),
foreign key (workspace_id, team_id) references public.teams(workspace_id, id) on delete cascade,
foreign key (workspace_id, athlete_id) references public.athletes(workspace_id, id) on delete cascade,
check ((audience = 'team') = (team_id is not null)),
check ((audience = 'athlete') = (athlete_id is not null))
);

create index advice_cards_by_coach_idx on public.advice_cards (workspace_id, coach_id);
create index advice_cards_by_athlete_idx on public.advice_cards (workspace_id, athlete_id) where athlete_id is not null;

-- L'élève connecté est-il visé par une fiche publiée ?
create function private.advice_for_me(w uuid, coach uuid, aud text, team uuid, aid uuid) returns boolean language sql stable security definer set search_path='' as $$
 select case aud
  when 'athlete' then private.own_athlete(w, aid)
  when 'team' then private.team_member(w, team)
  else exists(
   select 1 from public.athletes x join public.coach_assignments c on c.workspace_id = x.workspace_id and c.athlete_id = x.id
   where x.workspace_id = w and x.user_id = (select auth.uid()) and x.state <> 'archived' and c.coach_id = coach
   and c.starts_at <= statement_timestamp() and (c.ends_at is null or c.ends_at > statement_timestamp()))
   and exists(select 1 from public.memberships m where m.workspace_id = w and m.user_id = coach and m.active)
 end
$$;
revoke all on function private.advice_for_me(uuid, uuid, text, uuid, uuid) from public;
grant execute on function private.advice_for_me(uuid, uuid, text, uuid, uuid) to authenticated;

alter table public.advice_cards enable row level security;
revoke all on public.advice_cards from anon, authenticated;
grant select on public.advice_cards to authenticated;
grant select, insert, update, delete on public.advice_cards to service_role;

create policy author on public.advice_cards for select to authenticated
using (coach_id = (select auth.uid()) and private.current_coach(workspace_id));
create policy reader on public.advice_cards for select to authenticated
using (published_at is not null and private.advice_for_me(workspace_id, coach_id, audience, team_id, athlete_id));

-- Fiches tirées d'un document par l'IA : tracées dans ai_suggestions, module « advice » (empreinte du fichier, pas son contenu).
alter table public.ai_suggestions drop constraint if exists ai_suggestions_module_check;
alter table public.ai_suggestions add constraint ai_suggestions_module_check
  check (module in ('summary','fatigue','anomaly','adaptation','feedback','alert','dictation','method','program','import','exercise','goal','vma','advice'));

comment on table public.advice_cards is 'Fiches conseils (nutrition, récupération, sommeil…) d''un coach ; visibles par ses élèves une fois publiées. Conseils généraux, pas un avis médical.';

commit;
