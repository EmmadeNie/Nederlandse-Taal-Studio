-- A lesson's exercises in their own "Oefenen" tab, apart from the explanation.
alter table public.lessons add column exercises text;
alter table public.lessons add column exercises_en text;

comment on column public.lessons.exercises is 'What the student practises in the app (Even oefenen blocks), the same HTML as explanation (null: none).';
comment on column public.lessons.exercises_en is 'The exercises in English, the same HTML as exercises (null: Dutch only).';
