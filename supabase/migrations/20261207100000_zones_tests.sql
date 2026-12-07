-- D-263 : « Mes zones » et tests qui précisent les repères. Le retour d'une séance de test garde sa mesure (distance du test
-- de 6 minutes, puissance moyenne du test de 20 minutes, temps du 200 m après le 400 m) ; chaque repère garde sa source
-- (fixé par le coach, estimé d'après le bilan, test validé par le coach) et la date de sa mesure.
-- Additif : colonnes facultatives. Les lignes existantes ne changent pas ; l'ancien code reste valable.
begin;

alter table public.feedbacks
  add column if not exists test_meters smallint check (test_meters between 800 and 2600),
  add column if not exists test_watts smallint check (test_watts between 50 and 700),
  add column if not exists test_seconds_200 smallint check (test_seconds_200 between 60 and 900);

alter table public.athlete_references
  add column if not exists vma_source text check (vma_source in ('coach','bilan','test')),
  add column if not exists vma_on date,
  add column if not exists ftp_source text check (ftp_source in ('coach','bilan','test')),
  add column if not exists ftp_on date,
  add column if not exists css_source text check (css_source in ('coach','bilan','test')),
  add column if not exists css_on date;

comment on column public.athlete_references.vma_source is 'D-263 : origine du repère (coach, bilan, test validé par le coach).';

commit;
