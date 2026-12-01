-- Son kontrol turu: Supabase performance advisor "unindexed_foreign_keys".
-- reading_sessions (book_id, user_id) → books (id, user_id) yabancı anahtarının kapsayıcı indeksi yoktu;
-- kitap silinirken (on delete cascade) ve kitap başına okuma dakikası sorgularında tablo taraması yapılıyordu.
create index reading_sessions_book_user_idx on public.reading_sessions (book_id, user_id);
