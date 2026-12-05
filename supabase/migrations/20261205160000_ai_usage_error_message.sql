-- 2026-12-05: Google'ın kısa hata mesajı ve yeni sebepler (SPEC 7.1): billing, invalid_request.
alter table public.ai_usage add column error_message text check (char_length(error_message) <= 300);

alter table public.ai_usage drop constraint if exists ai_usage_reason_check;
alter table public.ai_usage add constraint ai_usage_reason_check
  check (reason in ('quota', 'busy', 'timeout', 'network', 'billing', 'config', 'invalid_request', 'invalid_output', 'error'));
