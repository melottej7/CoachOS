-- Renseigner la VMA de quatre façons (demande du fondateur du 7 décembre) : prévoir un test, l'estimer d'après une course
-- récente, la déduire de ses entraînements ou l'écrire à la main. Le repère garde son origine (deux origines en plus :
-- course récente, entraînements) et une justification courte (« 10 km en 45:00 », « 4 sorties, 6:05/km »).
-- Additif : contraintes élargies, colonne facultative. Les lignes existantes ne changent pas ; l'ancien code reste valable.
begin;

alter table public.athlete_references drop constraint if exists athlete_references_vma_source_check;
alter table public.athlete_references add constraint athlete_references_vma_source_check
  check (vma_source in ('coach','bilan','test','performance','sessions'));
alter table public.athlete_references drop constraint if exists athlete_references_ftp_source_check;
alter table public.athlete_references add constraint athlete_references_ftp_source_check
  check (ftp_source in ('coach','bilan','test','performance','sessions'));
alter table public.athlete_references drop constraint if exists athlete_references_css_source_check;
alter table public.athlete_references add constraint athlete_references_css_source_check
  check (css_source in ('coach','bilan','test','performance','sessions'));

alter table public.athlete_references
  add column if not exists vma_basis text check (vma_basis is null or char_length(vma_basis) between 1 and 160);

comment on column public.athlete_references.vma_source is 'D-263, D-270 : origine du repère (coach, bilan, test validé, course récente, entraînements).';
comment on column public.athlete_references.vma_basis is 'D-270 : d''où vient le chiffre, en une ligne (« 10 km en 45:00 le 1er déc. »). Effacée quand la VMA change sans justification.';

-- Avis de l'IA sur une course récente (données saisies par le coach, jamais Strava).
alter table public.ai_suggestions drop constraint if exists ai_suggestions_module_check;
alter table public.ai_suggestions add constraint ai_suggestions_module_check
  check (module in ('summary','fatigue','anomaly','adaptation','feedback','alert','dictation','method','program','import','exercise','goal','vma'));

commit;
