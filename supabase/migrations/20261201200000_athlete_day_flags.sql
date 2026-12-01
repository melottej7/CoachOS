-- D-213 · Jours « Pas de grosse séance » : l'élève signale à son coach des jours où éviter une grosse séance, sans
-- jamais dire pourquoi (son carnet « Mon cycle » reste sur son téléphone ; un déplacement, un examen ou autre chose
-- donnent le même repère). La table ne garde que la date : ni raison, ni origine, ni symptôme.
-- Écrite par le serveur seulement, après vérification que l'élève est bien elle-même dans l'espace.
-- Lue par l'élève et par son coach affecté (dossier). Les jours passés depuis plus de 30 jours sont effacés à chaque
-- écriture ; le reste part avec le dossier ou le compte (catalogue workspace_id + athlete_id).
-- Additif : une table neuve, rien d'existant ne change ; l'ancien code reste valable.
begin;

create table public.athlete_day_flags (
workspace_id uuid not null,
athlete_id uuid not null,
day date not null,
created_at timestamptz not null default now(),
primary key (workspace_id, athlete_id, day),
foreign key (workspace_id, athlete_id) references public.athletes(workspace_id, id) on delete cascade
);

alter table public.athlete_day_flags enable row level security;
revoke all on public.athlete_day_flags from anon, authenticated;
grant select on public.athlete_day_flags to authenticated;
grant select, insert, update, delete on public.athlete_day_flags to service_role;
-- Dossier de l'élève : son coach affecté et elle-même.
create policy athlete_data on public.athlete_day_flags for select to authenticated
using (private.assigned(workspace_id, athlete_id) or private.own_athlete(workspace_id, athlete_id));

comment on table public.athlete_day_flags is 'Jours « Pas de grosse séance » signalés par l''élève à son coach, sans raison (D-213).';

commit;
