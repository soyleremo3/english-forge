-- Aşama 3: kitaplık ve okuyucu (SPEC 8.1). Veri modeli: SPEC 11.

-- 1) Kitaplar --------------------------------------------------------------------------------------------
-- storage_path: dosya Storage'a yüklenip doğrulanınca yazılır. local_only=false ve storage_path boş kayıt
-- = yarım kalmış yükleme (kitaplık açılışında temizlenir).
create table public.books (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 300),
  author text check (char_length(author) <= 200),
  format text not null check (format in ('epub', 'pdf')),
  storage_path text check (char_length(storage_path) <= 200),
  local_only boolean not null default false,
  source text not null default 'upload' check (source in ('upload', 'gutenberg')),
  gutenberg_id integer check (gutenberg_id > 0),
  -- Sunucudaki kitap en fazla 50 MB, yalnızca bu cihazda tutulan kitap en fazla 200 MB (SPEC 3, 8.1).
  size_bytes bigint not null default 0 check (size_bytes >= 0),
  progress jsonb not null default '{}'::jsonb,
  minutes_read integer not null default 0 check (minutes_read >= 0),
  coverage real check (coverage between 0 and 1),
  coverage_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (not (local_only and storage_path is not null)),
  check (size_bytes <= case when local_only then 209715200 else 52428800 end),
  unique (user_id, gutenberg_id),
  unique (id, user_id)
);
create index books_user_updated_idx on public.books (user_id, updated_at desc);

-- 2) Okuma oturumları: gün + kitap başına bir satır --------------------------------------------------------
create table public.reading_sessions (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  book_id uuid not null,
  study_date date not null,
  minutes integer not null default 0 check (minutes between 0 and 1440),
  updated_at timestamptz not null default now(),
  unique (user_id, book_id, study_date),
  -- Kitap aynı kullanıcıya ait olmalı (RLS'e ek güvence).
  foreign key (book_id, user_id) references public.books (id, user_id) on delete cascade
);
create index reading_sessions_user_date_idx on public.reading_sessions (user_id, study_date);

-- 3) Sözlük önbelleği: kelime kökü başına bir yapay zekâ cevabı -------------------------------------------
create table public.word_lookups (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  lemma text not null check (char_length(lemma) between 1 and 60),
  data jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, lemma)
);

-- 4) Yetkiler ve RLS -------------------------------------------------------------------------------------
revoke all on public.books, public.reading_sessions, public.word_lookups from anon, authenticated;
grant select, insert, update, delete on public.books, public.reading_sessions, public.word_lookups to authenticated;

alter table public.books enable row level security;
alter table public.reading_sessions enable row level security;
alter table public.word_lookups enable row level security;

create policy "books: sahibi" on public.books
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "reading_sessions: sahibi" on public.reading_sessions
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "word_lookups: sahibi" on public.word_lookups
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- 5) Okuma dakikası ekleme --------------------------------------------------------------------------------
-- Kullanıcının bugünkü son okuma kaydından bu yana en az 55 sn geçmediyse dakika eklenmez
-- (birden çok sekme ya da tekrarlanan istek süreyi şişirmesin). Bugünkü toplam dakikayı döner.
create or replace function public.add_reading_minute(p_book_id uuid, p_date date, p_now timestamptz)
returns table (added boolean, minutes_today integer, book_minutes integer)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  last_at timestamptz;
  did_add boolean := false;
begin
  if not exists (select 1 from public.books b where b.id = p_book_id and b.user_id = uid) then
    raise exception 'book not found';
  end if;

  select max(rs.updated_at) into last_at
  from public.reading_sessions rs
  where rs.user_id = uid and rs.study_date = p_date;

  if last_at is null or p_now - last_at >= interval '55 seconds' then
    insert into public.reading_sessions as rs (user_id, book_id, study_date, minutes, updated_at)
    values (uid, p_book_id, p_date, 1, p_now)
    on conflict (user_id, book_id, study_date) do update set
      minutes = least(rs.minutes + 1, 1440),
      updated_at = p_now;
    update public.books set minutes_read = minutes_read + 1 where id = p_book_id;
    did_add := true;
  end if;

  return query
  select
    did_add,
    coalesce((select sum(rs.minutes)::integer from public.reading_sessions rs
              where rs.user_id = uid and rs.study_date = p_date), 0),
    (select b.minutes_read from public.books b where b.id = p_book_id);
end;
$$;

revoke all on function public.add_reading_minute(uuid, date, timestamptz) from public, anon;
grant execute on function public.add_reading_minute(uuid, date, timestamptz) to authenticated;

-- 6) Hata defteri: okuma özeti kaynağı ----------------------------------------------------------------------
alter table public.error_log drop constraint error_log_source_check;
alter table public.error_log
  add constraint error_log_source_check
  check (source in ('sentence', 'journal', 'reading', 'ielts_writing', 'speaking'));

-- 7) Kitaptan eklenen kelimeler (source='book') elle eklenenler gibi: sahibi ekler ve düzenler -----------
drop policy "words: elle eklenen kelimeyi sahibi ekler" on public.words;
drop policy "words: elle eklenen kelimeyi sahibi düzenler" on public.words;

create policy "words: elle ya da kitaptan eklenen kelimeyi sahibi ekler" on public.words
  for insert to authenticated
  with check (source in ('manual', 'book') and created_by = (select auth.uid()));

create policy "words: elle ya da kitaptan eklenen kelimeyi sahibi düzenler" on public.words
  for update to authenticated
  using (source in ('manual', 'book') and created_by = (select auth.uid()))
  with check (source in ('manual', 'book') and created_by = (select auth.uid()));

-- 8) Okuyucudan öne alınan liste kelimesi (SPEC 5.1): ertesi günün yeni kelimelerinde ilk sırada -----------
alter table public.user_words add column prioritized_at timestamptz;

-- 9) Kelime bankası: başka kullanıcının elle/kitaptan eklediği kelime görünmez -----------------------------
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
      coalesce(uw.introduced_on, case when w.source in ('manual', 'book') then w.created_at::date end) as introduced_on
    from public.words w
    left join public.user_words uw
      on uw.word_id = w.id and uw.user_id = (select auth.uid())
    where (w.source not in ('manual', 'book') or w.created_by = (select auth.uid()))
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

-- 10) Storage: özel "books" bucket'ı, kullanıcı başına klasör ---------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('books', 'books', false, 52428800, array['application/epub+zip', 'application/pdf'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "books bucket: sahibi okur" on storage.objects
  for select to authenticated
  using (bucket_id = 'books' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "books bucket: sahibi yükler" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'books' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "books bucket: sahibi günceller" on storage.objects
  for update to authenticated
  using (bucket_id = 'books' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'books' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "books bucket: sahibi siler" on storage.objects
  for delete to authenticated
  using (bucket_id = 'books' and (storage.foldername(name))[1] = (select auth.uid())::text);
