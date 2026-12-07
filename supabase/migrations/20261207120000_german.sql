-- Almanca bölümü, DE-1: çok dilli şema (docs/DE_SPEC.md 2, 12).
-- Mevcut İngilizce satırlar değişmez: yeni kolonlar sabit varsayılan 'en' ile eklenir (tablo yeniden yazılmaz).

-- 1) words: dil + Almanca dilbilgisi alanları ------------------------------------------------------------------
alter table public.words
  add column lang text not null default 'en' check (lang in ('en', 'de')),
  add column de jsonb;

alter table public.words
  add constraint words_de_only_for_german check ((lang = 'de') = (de is not null));

alter table public.words drop constraint words_source_check;
alter table public.words
  add constraint words_source_check
  check (source in ('ngsl', 'nawl', 'book', 'video', 'manual', 'de_core'));

-- Almanca liste kelimesi yalnızca de_core; de_core yalnızca Almanca (elle Almanca ekleme ilk sürümde yok).
alter table public.words
  add constraint words_lang_source_check check ((lang = 'de') = (source = 'de_core'));

alter table public.words drop constraint words_source_lemma_creator_key;
alter table public.words
  add constraint words_lang_source_lemma_creator_key unique nulls not distinct (lang, source, lemma, created_by);

create index words_lang_source_rank_idx on public.words (lang, source, rank);
create index words_lang_lemma_lower_idx on public.words (lang, lower(lemma));
create index words_de_forms_idx on public.words using gin ((de -> 'forms')) where lang = 'de';

-- 2) user_words: dil, words.lang'dan tetikleyiciyle kopyalanır ------------------------------------------------
alter table public.user_words
  add column lang text not null default 'en' check (lang in ('en', 'de'));

create or replace function public.user_words_set_lang()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  select w.lang into new.lang from public.words w where w.id = new.word_id;
  if new.lang is null then
    new.lang := 'en';
  end if;
  return new;
end;
$$;

create trigger user_words_set_lang
  before insert or update of word_id on public.user_words
  for each row execute function public.user_words_set_lang();

create index user_words_user_lang_status_idx on public.user_words (user_id, lang, status);
create index user_words_user_lang_due_idx on public.user_words (user_id, lang, due)
  where status in ('learning', 'review');

-- 3) Diğer tablolar ---------------------------------------------------------------------------------------------
alter table public.quiz_attempts
  add column lang text not null default 'en' check (lang in ('en', 'de'));

-- word_lookups: dil kolonu. PK (user_id, lemma) şimdilik korunur: yayındaki kod "user_id,lemma" ile upsert ediyor
-- ve Almanca sözlükte yapay zekâ kapalı (Almanca satır yazılmaz). PK, Almanca yapay zekâ açılınca değişir.
alter table public.word_lookups
  add column lang text not null default 'en' check (lang in ('en', 'de'));

alter table public.profiles
  add column de_placement_page integer check (de_placement_page >= 1),
  add column de_placement_completed_at timestamptz,
  add column de_weekly_decision_week date;

alter table public.error_log drop constraint error_log_source_check;
alter table public.error_log
  add constraint error_log_source_check
  check (source in ('sentence', 'journal', 'reading', 'video', 'ielts_writing', 'speaking', 'ap_csa', 'german'));

-- 4) Yeni kelime kuyruğu: dil parametresi (varsayılan 'en' = eski davranış) ----------------------------------
drop function public.next_fresh_words(integer);

create function public.next_fresh_words(p_limit integer, p_lang text default 'en')
returns setof public.words
language sql
stable
security invoker
set search_path = ''
as $$
  select w.*
  from public.words w
  where w.lang = p_lang
    and w.source = case when p_lang = 'de' then 'de_core' else 'ngsl' end
    and not w.is_function_word
    and cardinality(w.tr_meanings) > 0
    and not exists (
      select 1 from public.user_words uw
      where uw.word_id = w.id
        and uw.user_id = (select auth.uid())
        and not (uw.status = 'new' and uw.introduced_on is null)
    )
  order by w.rank nulls last, w.id
  limit greatest(least(p_limit, 100), 0);
$$;

revoke all on function public.next_fresh_words(integer, text) from public, anon;
grant execute on function public.next_fresh_words(integer, text) to authenticated;

-- 5) Kelime bankası: dil parametresi + Almanca alanları (varsayılan 'en' = eski davranış) -------------------
drop function public.search_words(text, text, text, text, date, text, integer, integer);

create function public.search_words(
  p_q text default null,
  p_status text default null,
  p_source text default null,
  p_cefr text default null,
  p_added_since date default null,
  p_sort text default 'alpha',
  p_limit integer default 50,
  p_offset integer default 0,
  p_lang text default 'en'
)
returns table (
  id bigint,
  lemma text,
  pos text,
  tr_meanings text[],
  custom_tr text[],
  source text,
  rank integer,
  cefr text,
  example_en text,
  example_tr text,
  user_word_id bigint,
  status text,
  due timestamptz,
  stability double precision,
  difficulty double precision,
  scheduled_days integer,
  reps integer,
  last_review timestamptz,
  introduced_on date,
  lang text,
  de jsonb,
  total_count bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  with base as (
    select
      w.id, w.lemma, w.pos, w.tr_meanings, uw.custom_tr, w.source, w.rank, w.cefr,
      w.example_en, w.example_tr,
      uw.id as user_word_id,
      case
        when uw.id is null or uw.status = 'new' then 'new'
        when uw.status = 'review' and uw.scheduled_days >= 21 then 'mature'
        else uw.status
      end as status,
      uw.due, uw.stability, uw.difficulty, uw.scheduled_days, uw.reps, uw.last_review,
      coalesce(uw.introduced_on, case when w.source in ('manual', 'book', 'video') then w.created_at::date end) as introduced_on,
      w.lang, w.de
    from public.words w
    left join public.user_words uw
      on uw.word_id = w.id and uw.user_id = (select auth.uid())
    where w.lang = p_lang
      and (w.source not in ('manual', 'book', 'video') or w.created_by = (select auth.uid()))
      and (not w.is_function_word or uw.id is not null)
  )
  select b.*, count(*) over () as total_count
  from base b
  where (p_q is null or p_q = ''
         or lower(b.lemma) like '%' || p_q || '%'
         or lower(array_to_string(coalesce(b.custom_tr, b.tr_meanings), ' ')) like '%' || p_q || '%')
    and (p_status is null or b.status = p_status)
    and (p_source is null or b.source = p_source)
    and (p_cefr is null or b.cefr = p_cefr)
    and (p_added_since is null or b.introduced_on >= p_added_since)
  order by
    case when p_sort = 'date' then b.introduced_on end desc nulls last,
    case when p_sort = 'difficulty' and b.reps > 0 then b.difficulty end desc nulls last,
    case when p_sort = 'alpha' then lower(b.lemma) end asc,
    b.rank nulls last,
    b.id
  limit greatest(least(p_limit, 200), 1)
  offset greatest(p_offset, 0);
$$;

revoke all on function public.search_words(text, text, text, text, date, text, integer, integer, text) from public, anon;
grant execute on function public.search_words(text, text, text, text, date, text, integer, integer, text) to authenticated;

-- 6) Almanca alıştırmaları ve dersler -------------------------------------------------------------------------
create table public.de_attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('article', 'plural', 'conjugation', 'grammar', 'review')),
  study_date date not null,
  lesson_id text check (char_length(lesson_id) <= 40),
  total integer not null check (total between 1 and 40),
  correct integer not null default 0 check (correct >= 0),
  extra boolean not null default false,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);

create index de_attempts_user_date_idx on public.de_attempts (user_id, study_date);

create table public.de_answers (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  attempt_id bigint not null references public.de_attempts (id) on delete cascade,
  kind text not null check (kind in ('article', 'plural', 'present', 'perfect', 'grammar', 'review')),
  word_id bigint references public.words (id) on delete set null,
  item_id text not null check (char_length(item_id) between 1 and 80),
  prompt text not null check (char_length(prompt) <= 300),
  answer text not null check (char_length(answer) <= 300),
  expected text not null check (char_length(expected) <= 300),
  result text not null check (result in ('correct', 'almost', 'wrong')),
  created_at timestamptz not null default now(),
  unique (attempt_id, item_id)
);

create index de_answers_user_created_idx on public.de_answers (user_id, created_at desc);
create index de_answers_user_word_idx on public.de_answers (user_id, word_id, created_at desc);
create index de_answers_attempt_idx on public.de_answers (attempt_id);

create table public.de_lesson_progress (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  lesson_id text not null check (char_length(lesson_id) between 1 and 40),
  best_score integer not null default 0 check (best_score between 0 and 100),
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);

revoke all on public.de_attempts, public.de_answers, public.de_lesson_progress from anon, authenticated;
grant select, insert, update, delete on public.de_attempts, public.de_answers, public.de_lesson_progress to authenticated;

alter table public.de_attempts enable row level security;
alter table public.de_answers enable row level security;
alter table public.de_lesson_progress enable row level security;

create policy "de_attempts: sahibi" on public.de_attempts
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "de_answers: sahibi" on public.de_answers
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "de_lesson_progress: sahibi" on public.de_lesson_progress
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
