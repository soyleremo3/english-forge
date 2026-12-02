-- Seviye tespitine devam (SPEC 5.2, 2026-12-02): kaldığı sayfa ve gerçek bitiş ayrı tutulur.
-- placement_page: bir sonraki açılışta gösterilecek sayfa (kaldığı sayfa). Boşsa "known" işaretlerinden çıkarılır.
-- placement_completed_at: son sayfada "Bitir" dendi. Eski placement_done_at artık okunmaz.
-- Yalnızca şema; mevcut satırlara veri yazılmaz.

alter table public.profiles add column if not exists placement_page integer
  check (placement_page is null or placement_page >= 1);
alter table public.profiles add column if not exists placement_completed_at timestamptz;
