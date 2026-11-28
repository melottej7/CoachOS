-- D-203 : favoris de la bibliothèque. Le coach marque d'une étoile les exercices et les séances types qu'il utilise
-- tout le temps ; ils passent en tête de la bibliothèque et des sélecteurs de l'éditeur de séance.
-- Additif : une colonne par table, fausse par défaut. Les lignes existantes ne changent pas, l'ancien code reste valable.
-- L'étoile est celle de l'espace (comme l'exercice ou la séance type) : elle ne porte aucune donnée personnelle.
begin;

alter table public.exercises add column favorite boolean not null default false;
alter table public.templates add column favorite boolean not null default false;

comment on column public.exercises.favorite is 'Favori du coach : en tête de la bibliothèque et du sélecteur d''exercices (D-203).';
comment on column public.templates.favorite is 'Favori du coach : en tête des séances types (D-203).';

commit;
