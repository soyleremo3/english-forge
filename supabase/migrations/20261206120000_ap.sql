-- AP sınavları, AP-1 (docs/AP_SPEC.md bölüm 10): kavram kartı durumları, pratik oturumları, ilk cevaplar.
-- İçerik (kartlar, sorular) repodaki data/ap dosyalarındadır; burada yalnızca kullanıcının ilerlemesi durur.

-- 1) Kavram kartlarının FSRS durumu (İngilizce kelimelerden ayrı kuyruk) ------------------------------------
create table public.ap_card_states (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  subject text not null check (subject in ('ap_csa')),
  card_id text not null check (char_length(card_id) between 1 and 40),
  due timestamptz not null,
  stability double precision not null default 0,
  difficulty double precision not null default 0,
  elapsed_days integer not null default 0,
  scheduled_days integer not null default 0,
  learning_steps integer not null default 0,
  reps integer not null default 0,
  lapses integer not null default 0,
  state smallint not null default 0 check (state between 0 and 3),
  last_review timestamptz,
  introduced_on date not null,
  created_at timestamptz not null default now(),
  unique (user_id, subject, card_id)
);

create index ap_card_states_user_due_idx on public.ap_card_states (user_id, subject, due);

-- 2) Pratik oturumları ------------------------------------------------------------------------------------------
create table public.ap_attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  subject text not null check (subject in ('ap_csa')),
  mode text not null check (mode in ('practice', 'mistakes')),
  unit smallint check (unit between 1 and 4),
  topic text check (char_length(topic) <= 10),
  question_ids text[] not null check (cardinality(question_ids) between 1 and 40),
  total integer not null check (total between 1 and 40),
  correct integer not null default 0 check (correct >= 0),
  started_at timestamptz not null default now(),
  finished_at timestamptz
);

create index ap_attempts_user_started_idx on public.ap_attempts (user_id, started_at desc);

-- 3) Soru başına İLK cevap (oturum sonu tekrar turları yazılmaz) ------------------------------------------------
create table public.ap_answers (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  attempt_id bigint not null references public.ap_attempts (id) on delete cascade,
  subject text not null check (subject in ('ap_csa')),
  question_id text not null check (char_length(question_id) between 1 and 40),
  unit smallint not null check (unit between 1 and 4),
  chosen smallint not null check (chosen between 0 and 3),
  correct boolean not null,
  created_at timestamptz not null default now(),
  unique (attempt_id, question_id)
);

create index ap_answers_user_question_idx on public.ap_answers (user_id, question_id, created_at desc);
create index ap_answers_attempt_idx on public.ap_answers (attempt_id);

-- 4) RLS: sahibi deseni -----------------------------------------------------------------------------------------
revoke all on public.ap_card_states from anon, authenticated;
grant select, insert, update, delete on public.ap_card_states to authenticated;
alter table public.ap_card_states enable row level security;
create policy "ap_card_states: sahibi" on public.ap_card_states
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.ap_attempts from anon, authenticated;
grant select, insert, update, delete on public.ap_attempts to authenticated;
alter table public.ap_attempts enable row level security;
create policy "ap_attempts: sahibi" on public.ap_attempts
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.ap_answers from anon, authenticated;
grant select, insert, update, delete on public.ap_answers to authenticated;
alter table public.ap_answers enable row level security;
create policy "ap_answers: sahibi" on public.ap_answers
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- 5) Hata defteri: AP CSA kaynağı (AP_SPEC 7; kullanımı AP-2) --------------------------------------------------
alter table public.error_log drop constraint error_log_source_check;
alter table public.error_log
  add constraint error_log_source_check
  check (source in ('sentence', 'journal', 'reading', 'video', 'ielts_writing', 'speaking', 'ap_csa'));
