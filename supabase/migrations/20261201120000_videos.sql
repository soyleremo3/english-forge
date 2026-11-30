-- Aşama 3: video ve konu kütüphanesi (SPEC 8.2). Veri modeli: SPEC 11.

-- 1) Videolar: kullanıcının eklediği bağlantılar ve katalogdan izlenenler ---------------------------------
create table public.videos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  source text not null check (source in ('catalog', 'user')),
  catalog_key text check (char_length(catalog_key) between 1 and 80),
  kind text not null check (kind in ('video', 'playlist')),
  youtube_id text check (youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  list_id text check (list_id ~ '^[A-Za-z0-9_-]{10,64}$'),
  title text not null check (char_length(title) between 1 and 300),
  url text not null check (char_length(url) between 1 and 500),
  level text check (level in ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')),
  tags text[] not null default '{}',
  watched_at timestamptz,
  summary text check (char_length(summary) <= 600),
  ai_feedback jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (kind <> 'video' or youtube_id is not null),
  check (kind <> 'playlist' or list_id is not null),
  check ((source = 'catalog') = (catalog_key is not null)),
  unique (user_id, url),
  unique (user_id, catalog_key)
);
create index videos_user_updated_idx on public.videos (user_id, updated_at desc);

-- 2) Konu önerileri: gün başına bir kayıt (günde bir kez üretilir, önbellek) ------------------------------
create table public.video_topics (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  study_date date not null,
  topics jsonb not null,
  origin text not null check (origin in ('ai', 'fallback')),
  created_at timestamptz not null default now(),
  primary key (user_id, study_date)
);

-- 3) Yetkiler ve RLS -------------------------------------------------------------------------------------
revoke all on public.videos, public.video_topics from anon, authenticated;
grant select, insert, update, delete on public.videos, public.video_topics to authenticated;

alter table public.videos enable row level security;
alter table public.video_topics enable row level security;

create policy "videos: sahibi" on public.videos
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "video_topics: sahibi" on public.video_topics
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- 4) Hata defteri: video kaynağı ("Ne öğrendin?") ---------------------------------------------------------
alter table public.error_log drop constraint error_log_source_check;
alter table public.error_log
  add constraint error_log_source_check
  check (source in ('sentence', 'journal', 'reading', 'video', 'ielts_writing', 'speaking'));

-- 5) Videodan eklenen kelimeler (source='video'): kitaptan eklenenlerle aynı kurallar --------------------
alter table public.words drop constraint words_source_check;
alter table public.words
  add constraint words_source_check
  check (source in ('ngsl', 'nawl', 'book', 'video', 'manual'));

drop policy "words: elle ya da kitaptan eklenen kelimeyi sahibi ekler" on public.words;
drop policy "words: elle ya da kitaptan eklenen kelimeyi sahibi düzenler" on public.words;

create policy "words: kullanıcının eklediği kelimeyi sahibi ekler" on public.words
  for insert to authenticated
  with check (source in ('manual', 'book', 'video') and created_by = (select auth.uid()));

create policy "words: kullanıcının eklediği kelimeyi sahibi düzenler" on public.words
  for update to authenticated
  using (source in ('manual', 'book', 'video') and created_by = (select auth.uid()))
  with check (source in ('manual', 'book', 'video') and created_by = (select auth.uid()));

-- 6) Kelime bankası: başka kullanıcının elle/kitaptan/videodan eklediği kelime görünmez ------------------
create or replace function public.search_words(
  p_q text default null,
  p_status text default null,
  p_source text default null,
  p_cefr text default null,
  p_added_since date default null,
  p_sort text default 'alpha',
  p_limit integer default 50,
  p_offset integer default 0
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
      coalesce(uw.introduced_on, case when w.source in ('manual', 'book', 'video') then w.created_at::date end) as introduced_on
    from public.words w
    left join public.user_words uw
      on uw.word_id = w.id and uw.user_id = (select auth.uid())
    where (w.source not in ('manual', 'book', 'video') or w.created_by = (select auth.uid()))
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
