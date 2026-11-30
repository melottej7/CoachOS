-- D-211 · « Une idée, un souci ? » : un coach ou un élève écrit à l'équipe CoachOS depuis l'application.
-- Le message garde la page d'où il part (chemin seul, sans paramètres), l'espace, le rôle et le type d'appareil, pour
-- comprendre sans avoir à demander. Écrit par le serveur seulement, après vérification du rôle dans l'espace.
-- La personne relit ses propres messages (export de ses données) ; personne d'autre ne les lit par l'API publique :
-- la liste est lue par le serveur pour le seul fondateur, désigné par une variable du serveur (COACHOS_FOUNDER_EMAILS).
-- Effacés avec le dossier de la personne dans l'espace, ou avec son compte.
-- Additif : une table neuve, rien d'existant ne change ; l'ancien code reste valable.
begin;

create table public.product_feedback (
id uuid primary key default gen_random_uuid(),
user_id uuid not null references public.users(id) on delete cascade,
workspace_id uuid not null references public.workspaces(id) on delete cascade,
role text not null check (role in ('coach','athlete')),
kind text not null check (kind in ('idea','problem')),
message text not null check (length(message) between 3 and 2000),
page text not null check (length(page) between 1 and 300 and page like '/%'),
device text check (device is null or device in ('phone','tablet','desktop')),
status text not null default 'new' check (status in ('new','read','done')),
created_at timestamptz not null default now()
);
create index product_feedback_created_idx on public.product_feedback (created_at desc);
create index product_feedback_user_idx on public.product_feedback (workspace_id, user_id);

alter table public.product_feedback enable row level security;
revoke all on public.product_feedback from anon, authenticated;
grant select on public.product_feedback to authenticated;
create policy product_feedback_own_read on public.product_feedback for select to authenticated using (user_id = auth.uid());
grant select, insert, update, delete on public.product_feedback to service_role;

comment on table public.product_feedback is 'Idées et soucis envoyés à l''équipe CoachOS depuis l''application (D-211). Lus par le fondateur seul, via le serveur.';
comment on column public.product_feedback.page is 'Chemin de la page d''où part le message, sans paramètres ni fragment.';

commit;
