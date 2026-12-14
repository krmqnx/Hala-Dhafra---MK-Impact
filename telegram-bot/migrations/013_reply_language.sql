-- 13 Dec 2026: reply language per chat (ar by default, en when the seller writes or speaks English).
ALTER TABLE public.telegram_state ADD COLUMN IF NOT EXISTS lang text NOT NULL DEFAULT 'ar';
