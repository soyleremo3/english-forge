-- Aşama 4: IELTS denemeleri (SPEC 9.1). Veri modeli: SPEC 11.
-- Şimdilik Writing Task 1/2; konuşma ve okuma/dinleme türleri ileride aynı tabloya yazılır.
-- Hata defteri kaynağı 'ielts_writing' zaten var (20261201120000_videos.sql); kısıt değişmez.

create table public.ielts_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in (
    'writing_task1', 'writing_task2',
    'speaking_part1', 'speaking_part2', 'speaking_part3',
    'reading', 'listening'
  )),
  study_date date not null,
  -- Konu: metin, Task 2 türü, Task 1 grafik verisi, köken (ai/bank)
  prompt jsonb not null,
  response text not null default '' check (char_length(response) <= 10000),
  word_count integer not null default 0 check (word_count >= 0),
  duration_seconds integer not null default 0 check (duration_seconds between 0 and 86400),
  time_limit_seconds integer not null default 0 check (time_limit_seconds >= 0),
  overtime_seconds integer not null default 0 check (overtime_seconds >= 0),
  -- Tahmini görev bandı (resmi değil) ve dört kriter
  band_estimate numeric(2, 1) check (band_estimate between 0 and 9),
  bands jsonb,
  feedback jsonb,
  sent_to_ai boolean not null default false,
  -- Konuşma kayıtları için (ileride)
  audio_path text check (char_length(audio_path) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index ielts_attempts_user_created_idx on public.ielts_attempts (user_id, created_at desc);

revoke all on public.ielts_attempts from anon, authenticated;
grant select, insert, update, delete on public.ielts_attempts to authenticated;

alter table public.ielts_attempts enable row level security;

create policy "ielts_attempts: sahibi" on public.ielts_attempts
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
