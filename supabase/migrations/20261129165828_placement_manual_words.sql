-- İstem 6: seviye tespiti, elle kelime ekleme, kelime bankası araması (SPEC 5.1, 5.2, 5.8, 11).

-- 1) Seviye tespiti: bitirildiği (ya da "Şimdilik geç" dendiği) an. Null iken Bugün ekranında davet kartı çıkar.
alter table public.profiles add column placement_done_at timestamptz;

-- 2) Elle eklenen kelimeler: (source, lemma) yerine (source, lemma, created_by) tekil.
--    Liste kelimelerinde created_by null'dır; "nulls not distinct" ile yine (source, lemma) tekil kalır.
alter table public.words drop constraint words_source_lemma_key;
alter table public.words
  add constraint words_source_lemma_creator_key unique nulls not distinct (source, lemma, created_by);

grant insert, update on public.words to authenticated;

create policy "words: elle eklenen kelimeyi sahibi ekler" on public.words
  for insert to authenticated
  with check (source = 'manual' and created_by = (select auth.uid()));

create policy "words: elle eklenen kelimeyi sahibi düzenler" on public.words
  for update to authenticated
  using (source = 'manual' and created_by = (select auth.uid()))
  with check (source = 'manual' and created_by = (select auth.uid()));

-- 3) Yeni kelime kuyruğu: "dokunulmamış" kayıtlar (status='new' ve introduced_on boş) kelimeyi kuyruktan çıkarmaz.
--    Böylece anlamı düzenlenen ama hiç görülmemiş ya da sıfırlanan NGSL kelimesi sırasını korur.
create or replace function public.next_fresh_words(p_limit integer)
returns setof public.words
language sql
stable
security invoker
set search_path = ''
as $$
  select w.*
  from public.words w
  where w.source = 'ngsl'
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

-- 4) Kelime bankası: arama, filtre, sıralama ve sayfalama tek sorguda (SPEC 5.8).
--    p_status: new | learning | review | mature | known | suspended (mature = review ve aralık ≥ 21 gün)
--    p_sort: alpha | date | difficulty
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
      coalesce(uw.introduced_on, case when w.source = 'manual' then w.created_at::date end) as introduced_on
    from public.words w
    left join public.user_words uw
      on uw.word_id = w.id and uw.user_id = (select auth.uid())
    where (w.source <> 'manual' or w.created_by = (select auth.uid()))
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

revoke all on function public.search_words(text, text, text, text, date, text, integer, integer) from public, anon;
grant execute on function public.search_words(text, text, text, text, date, text, integer, integer) to authenticated;
