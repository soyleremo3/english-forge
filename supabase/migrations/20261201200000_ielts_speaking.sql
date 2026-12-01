-- Aşama 4 son kısım (SPEC 9.2–9.4): 4/3/2 akıcılık egzersizi de ielts_attempts'e yazılır.
-- Speaking Part 1/2/3, Reading ve Listening türleri zaten vardı. Ses dosyaları sunucuya kaydedilmez
-- (audio_path boş kalır); yalnızca transkript ve geri bildirim saklanır.
-- Hata defteri kaynağı 'speaking' zaten var (20261201120000_videos.sql).

alter table public.ielts_attempts drop constraint if exists ielts_attempts_kind_check;
alter table public.ielts_attempts add constraint ielts_attempts_kind_check check (kind in (
  'writing_task1', 'writing_task2',
  'speaking_part1', 'speaking_part2', 'speaking_part3', 'speaking_432',
  'reading', 'listening'
));
