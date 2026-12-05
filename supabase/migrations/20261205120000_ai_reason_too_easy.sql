-- 2026-12-05: yapay zekâ hata sebebi (SPEC 7.1), "Çok kolay" (5.2b), hızlı kontrol (5.2a).

-- Başarısız denemenin sebebi ve HTTP kodu.
alter table public.ai_usage
  add column reason text check (reason in ('quota', 'busy', 'timeout', 'network', 'config', 'invalid_output', 'error')),
  add column status_code integer;

-- "Çok kolay" / "zaten biliyorum" kaydı ve geri alma için önceki durum.
alter table public.user_words
  add column known_reason text check (known_reason in ('too_easy', 'already_known', 'placement', 'quick_check')),
  add column known_at timestamptz,
  add column status_before_known text check (status_before_known in ('new', 'learning', 'review', 'suspended'));

-- Hızlı kontrol önerisinin ertelendiği son gün (dahil).
alter table public.profiles
  add column quick_check_snooze_until date;
