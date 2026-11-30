-- D-209 : conseils de position des exercices (« dos plaqué au dossier », « expire en poussant »), lus par l'élève sur sa
-- fiche et pendant « Suivre la séance ».
-- Additif : une colonne vide par défaut. Aucune ligne existante ne change, l'ancien code reste valable.
-- null : l'élève lit les conseils de CoachOS de l'exercice d'origine (starter_key), qui peuvent s'améliorer sans réécriture ;
-- texte : ceux du coach, un par ligne ; chaîne vide : le coach les a effacés. Les consignes (instructions) ne sont jamais touchées.
begin;

alter table public.exercises add column tips text check (tips is null or char_length(tips) <= 500);

comment on column public.exercises.tips is 'Conseils de position du coach, un par ligne ; null = ceux de CoachOS, vide = effacés (D-209).';

commit;
