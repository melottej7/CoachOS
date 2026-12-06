-- D-249 : messagerie « comme Messenger ». Répondre à un message précis (ou à un retour de séance) et réagir d'un emoji.
-- Additif : colonnes facultatives et deux tables nouvelles. Les lignes existantes ne changent pas ; l'ancien code reste valable.
-- Écriture par commandes serveur uniquement ; lecture sous RLS, avec les mêmes droits que le fil lui-même.
begin;

-- Réponse dans le fil privé : au message cité (même élève) ou au retour de séance cité (même élève).
-- Si la cible disparaît (effacement du dossier), la réponse reste, sans citation.
alter table public.messages
  add column if not exists reply_to_id uuid,
  add column if not exists reply_to_feedback_id uuid;
alter table public.messages
  add constraint messages_reply_fk foreign key (workspace_id, athlete_id, reply_to_id)
    references public.messages(workspace_id, athlete_id, id) on delete set null (reply_to_id),
  add constraint messages_reply_feedback_fk foreign key (workspace_id, athlete_id, reply_to_feedback_id)
    references public.feedbacks(workspace_id, athlete_id, id) on delete set null (reply_to_feedback_id),
  add constraint messages_one_reply check (reply_to_id is null or reply_to_feedback_id is null);
create index if not exists messages_reply_idx on public.messages (workspace_id, reply_to_id) where reply_to_id is not null;
create index if not exists messages_reply_feedback_idx on public.messages (workspace_id, reply_to_feedback_id) where reply_to_feedback_id is not null;

-- Réponse dans un fil de groupe : au message cité du même groupe (contrôlé par la commande).
alter table public.team_messages add column if not exists reply_to_id uuid;
alter table public.team_messages
  add constraint team_messages_reply_fk foreign key (workspace_id, reply_to_id)
    references public.team_messages(workspace_id, id) on delete set null (reply_to_id);
create index if not exists team_messages_reply_idx on public.team_messages (workspace_id, reply_to_id) where reply_to_id is not null;

-- Réactions du fil privé : une par personne et par message (la remplacer ou la retirer).
create table public.message_reactions (
workspace_id uuid not null,
athlete_id uuid not null,
message_id uuid not null,
user_id uuid not null references public.users(id) on delete cascade,
emoji text not null check (char_length(emoji) between 1 and 16),
created_at timestamptz not null default now(),
primary key (workspace_id, message_id, user_id),
foreign key (workspace_id, athlete_id, message_id) references public.messages(workspace_id, athlete_id, id) on delete cascade
);
create index message_reactions_thread_idx on public.message_reactions (workspace_id, athlete_id);
create index message_reactions_by_user_idx on public.message_reactions (user_id);
alter table public.message_reactions enable row level security;
revoke all on public.message_reactions from anon, authenticated;
grant select, insert, update, delete on public.message_reactions to service_role;
grant select on public.message_reactions to authenticated;
create policy athlete_data on public.message_reactions for select to authenticated
using (private.assigned(workspace_id, athlete_id) or private.own_athlete(workspace_id, athlete_id));

-- Réactions d'un fil de groupe : mêmes règles, lues par le coach de l'espace et les élèves membres.
create table public.team_message_reactions (
workspace_id uuid not null,
team_id uuid not null,
message_id uuid not null,
user_id uuid not null references public.users(id) on delete cascade,
emoji text not null check (char_length(emoji) between 1 and 16),
created_at timestamptz not null default now(),
primary key (workspace_id, message_id, user_id),
foreign key (workspace_id, message_id) references public.team_messages(workspace_id, id) on delete cascade,
foreign key (workspace_id, team_id) references public.teams(workspace_id, id)
);
create index team_message_reactions_thread_idx on public.team_message_reactions (workspace_id, team_id);
create index team_message_reactions_by_user_idx on public.team_message_reactions (user_id);
alter table public.team_message_reactions enable row level security;
revoke all on public.team_message_reactions from anon, authenticated;
grant select, insert, update, delete on public.team_message_reactions to service_role;
grant select on public.team_message_reactions to authenticated;
create policy team_thread on public.team_message_reactions for select to authenticated
using (private.current_coach(workspace_id) or private.team_member(workspace_id, team_id));

commit;
