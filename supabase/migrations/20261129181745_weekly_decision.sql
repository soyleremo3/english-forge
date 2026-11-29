-- Uyarlamalı günlük kelime sayısı önerisine (SPEC 5.9) karar verilen haftanın Pazartesi'si.
alter table public.profiles add column if not exists weekly_decision_week date;
