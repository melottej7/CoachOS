-- Décision 2026-12-30-bilan-approfondi : « Pour aller plus loin », deuxième partie facultative du bilan d’arrivée. Parcours
-- (courses, plus grosse période, sports d’avant, encadrement), objectif (pourquoi, première fois, autres courses, confiance)
-- et quotidien (tranche d’âge, volume, séances souhaitées, côtes, ce qui fait tenir). Aucune donnée de santé (D-084).
-- Une ligne par dossier, écrite par le serveur (élève ou coach affecté), lue par eux seuls. Le contenu est contrôlé par le
-- schéma strict du serveur ; la base borne sa taille. Additive : une table, rien d’existant ne change.
begin;

create table public.athlete_backgrounds (
  workspace_id uuid not null,
  athlete_id uuid not null,
  answers jsonb not null default '{}'::jsonb check (jsonb_typeof(answers) = 'object' and octet_length(answers::text) <= 20000),
  sources jsonb not null default '{}'::jsonb check (jsonb_typeof(sources) = 'object'),
  -- Objectif visé quand les réponses ont été données : elles ne valent plus s’il change de type ou de distance.
  goal_for text check (length(goal_for) <= 100),
  completed_at timestamptz,
  revision integer not null default 1 check (revision > 0),
  updated_by uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (workspace_id, athlete_id),
  foreign key (workspace_id, athlete_id) references public.athletes(workspace_id, id)
);

alter table public.athlete_backgrounds enable row level security;
revoke all on public.athlete_backgrounds from anon, authenticated;
grant select, insert, update, delete on public.athlete_backgrounds to service_role;
grant select on public.athlete_backgrounds to authenticated;
create policy athlete_data on public.athlete_backgrounds for select to authenticated
using (private.assigned(workspace_id, athlete_id) or private.own_athlete(workspace_id, athlete_id));

commit;
