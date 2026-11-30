-- Aşama 2: hata defteri (SPEC 7.4) ve günlük yazı (SPEC 7.3). Veri modeli: SPEC 11.

-- 1) Hata defteri ---------------------------------------------------------------------------------------
create table public.error_log (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  source text not null check (source in ('sentence', 'journal', 'ielts_writing', 'speaking')),
  original text not null check (char_length(original) between 1 and 300),
  corrected text not null check (char_length(corrected) <= 300),
  category text not null check (
    category in ('article', 'tense', 'preposition', 'word choice', 'word order', 'spelling', 'agreement', 'other')
  ),
  rule_tr text not null default '' check (char_length(rule_tr) <= 400),
  -- Hatanın geçtiği cümle ve düzeltilmiş hali ("Hatalarımdan çalış", yapay zekâ kapalıyken).
  example text check (char_length(example) <= 1000),
  example_corrected text check (char_length(example_corrected) <= 1000),
  times_seen integer not null default 1 check (times_seen >= 1),
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  -- Aynı hata: kategori + orijinal + düzeltilmiş (küçük harf, baş/son boşluksuz).
  norm_key text generated always as (category || '|' || lower(btrim(original)) || '|' || lower(btrim(corrected))) stored,
  unique (user_id, norm_key)
);
create index error_log_user_seen_idx on public.error_log (user_id, times_seen desc, last_seen desc);

-- 2) Günlük yazı ----------------------------------------------------------------------------------------
create table public.journal_entries (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  entry_date date not null,
  title text not null default '' check (char_length(title) <= 120),
  body text not null check (char_length(body) between 1 and 10000),
  word_count integer not null default 0 check (word_count >= 0),
  sent_to_ai boolean not null default false,
  ai_feedback jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index journal_entries_user_date_idx on public.journal_entries (user_id, entry_date desc, id desc);

-- 3) Yetkiler ve RLS ------------------------------------------------------------------------------------
revoke all on public.error_log, public.journal_entries from anon, authenticated;
grant select, insert, update, delete on public.error_log, public.journal_entries to authenticated;

alter table public.error_log enable row level security;
alter table public.journal_entries enable row level security;

create policy "error_log: sahibi" on public.error_log
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "journal_entries: sahibi" on public.journal_entries
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- 4) Hata yazma: aynı hata gelirse görülme sayısı artar --------------------------------------------------
-- p_items: [{ original, corrected, category, rule_tr, example?, example_corrected? }]
-- security invoker: RLS geçerli, satırlar çağıranın kendisine yazılır.
create or replace function public.log_errors(p_source text, p_items jsonb, p_now timestamptz)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  n integer;
begin
  with items as (
    select
      left(btrim(i->>'original'), 300) as original,
      left(btrim(coalesce(i->>'corrected', '')), 300) as corrected,
      case
        when i->>'category' in ('article', 'tense', 'preposition', 'word choice', 'word order', 'spelling', 'agreement', 'other')
          then i->>'category'
        else 'other'
      end as category,
      left(coalesce(i->>'rule_tr', ''), 400) as rule_tr,
      left(nullif(btrim(coalesce(i->>'example', '')), ''), 1000) as example,
      left(nullif(btrim(coalesce(i->>'example_corrected', '')), ''), 1000) as example_corrected
    from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) as i
    where nullif(btrim(coalesce(i->>'original', '')), '') is not null
  ),
  -- Aynı istekte aynı hata iki kez gelirse tek satır (on conflict aynı satırı iki kez güncelleyemez).
  dedup as (
    select distinct on (category, lower(original), lower(corrected)) *
    from items
    order by category, lower(original), lower(corrected)
  )
  insert into public.error_log as e
    (source, original, corrected, category, rule_tr, example, example_corrected, first_seen, last_seen)
  select p_source, original, corrected, category, rule_tr, example, example_corrected, p_now, p_now
  from dedup
  on conflict (user_id, norm_key) do update set
    times_seen = e.times_seen + 1,
    last_seen = greatest(e.last_seen, excluded.last_seen),
    rule_tr = case when excluded.rule_tr <> '' then excluded.rule_tr else e.rule_tr end,
    example = coalesce(excluded.example, e.example),
    example_corrected = coalesce(excluded.example_corrected, e.example_corrected),
    source = excluded.source;
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke all on function public.log_errors(text, jsonb, timestamptz) from public, anon;
grant execute on function public.log_errors(text, jsonb, timestamptz) to authenticated;

-- 5) Tek seferlik geri doldurma: 7.4 öncesi cümle hataları (sentences.ai_feedback.errors) --------------
insert into public.error_log
  (user_id, source, original, corrected, category, rule_tr, example, example_corrected, times_seen, first_seen, last_seen)
select
  user_id,
  'sentence',
  (array_agg(original order by created_at desc))[1],
  (array_agg(corrected order by created_at desc))[1],
  category,
  (array_agg(rule_tr order by created_at desc))[1],
  (array_agg(example order by created_at desc))[1],
  (array_agg(example_corrected order by created_at desc))[1],
  count(*)::integer,
  min(created_at),
  max(created_at)
from (
  select
    s.user_id,
    s.created_at,
    left(btrim(err->>'original'), 300) as original,
    left(btrim(coalesce(err->>'corrected', '')), 300) as corrected,
    case
      when err->>'category' in ('article', 'tense', 'preposition', 'word choice', 'word order', 'spelling', 'agreement', 'other')
        then err->>'category'
      else 'other'
    end as category,
    left(coalesce(err->>'rule_tr', ''), 400) as rule_tr,
    left(s.text, 1000) as example,
    left(nullif(s.corrected, ''), 1000) as example_corrected
  from public.sentences s
  cross join lateral jsonb_array_elements(
    case when jsonb_typeof(s.ai_feedback->'errors') = 'array' then s.ai_feedback->'errors' else '[]'::jsonb end
  ) as err
  where nullif(btrim(coalesce(err->>'original', '')), '') is not null
) x
group by user_id, category, lower(original), lower(corrected)
on conflict (user_id, norm_key) do nothing;
