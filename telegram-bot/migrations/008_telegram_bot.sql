-- Telegram seller assistant (Supabase Edge Function "telegram-bot").
-- The bot owns all Telegram traffic; this API only links accounts and queues messages in telegram_outbox.

ALTER TABLE telegram_drafts
  ADD COLUMN IF NOT EXISTS chat_id bigint,
  ADD COLUMN IF NOT EXISTS photo_file_ids text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS source_text text,
  ADD COLUMN IF NOT EXISTS approval_text text,
  ADD COLUMN IF NOT EXISTS approval_voice_file_id text,
  ADD COLUMN IF NOT EXISTS approved_at timestamptz,
  ADD COLUMN IF NOT EXISTS product_id text REFERENCES products(id);

ALTER TABLE telegram_outbox DROP CONSTRAINT IF EXISTS telegram_outbox_kind_check;
ALTER TABLE telegram_outbox ADD CONSTRAINT telegram_outbox_kind_check
  CHECK (kind IN ('order','weekly','linked','notice'));

-- One row per link attempt. Bot-started: chat_id set, producer_id empty until a signed-in
-- seller (or admin) confirms on the website. Site-started: producer_id set, chat_id filled
-- when the seller opens t.me/<bot>?start=<code>.
CREATE TABLE IF NOT EXISTS telegram_links (
  code text PRIMARY KEY CHECK (code ~ '^[A-Za-z0-9_-]{6,64}$'),
  chat_id bigint,
  tg_name text,
  tg_username text,
  claimed_name text,
  claimed_shop text,
  producer_id text REFERENCES producers(id),
  linked_by uuid REFERENCES users(id),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','linked','cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '2 days',
  linked_at timestamptz
);

CREATE TABLE IF NOT EXISTS telegram_state (
  chat_id bigint PRIMARY KEY,
  pending_photos text[] NOT NULL DEFAULT '{}',
  pending_text text,
  last_media_group text,
  awaiting_draft_id uuid REFERENCES telegram_drafts(id) ON DELETE SET NULL,
  onboarding text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS telegram_log (
  id bigserial PRIMARY KEY,
  chat_id bigint,
  producer_id text,
  direction text NOT NULL,
  kind text NOT NULL,
  content text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS telegram_log_chat ON telegram_log(chat_id, created_at);

-- Albums arrive as parallel updates: add photos atomically.
CREATE OR REPLACE FUNCTION telegram_append_photo(p_chat bigint, p_file text, p_group text)
RETURNS TABLE(photos text[], first_in_group boolean)
LANGUAGE plpgsql AS $$
DECLARE prev text;
BEGIN
  INSERT INTO telegram_state(chat_id) VALUES (p_chat) ON CONFLICT (chat_id) DO NOTHING;
  SELECT last_media_group INTO prev FROM telegram_state WHERE chat_id = p_chat FOR UPDATE;
  UPDATE telegram_state
     SET pending_photos = array_append(pending_photos, p_file),
         last_media_group = coalesce(p_group, last_media_group),
         awaiting_draft_id = NULL,
         updated_at = now()
   WHERE chat_id = p_chat;
  RETURN QUERY SELECT s.pending_photos, (p_group IS NULL OR prev IS DISTINCT FROM p_group)
    FROM telegram_state s WHERE s.chat_id = p_chat;
END $$;

DO $$
DECLARE api_role text; t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['telegram_links','telegram_state','telegram_log'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC', t);
    FOREACH api_role IN ARRAY ARRAY['anon','authenticated'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
        EXECUTE format('REVOKE ALL ON public.%I FROM %I', t, api_role);
      END IF;
    END LOOP;
  END LOOP;
  REVOKE EXECUTE ON FUNCTION telegram_append_photo(bigint,text,text) FROM PUBLIC;
END $$;

-- Sales lines for one producer (orders hold items as jsonb).
CREATE OR REPLACE FUNCTION telegram_producer_sales(p_producer text, p_since timestamptz)
RETURNS TABLE(order_id uuid, ref text, created_at timestamptz, product_id text, quantity int, unit_price numeric, ready boolean)
LANGUAGE sql STABLE AS $$
  SELECT o.id, o.ref, o.created_at, item->>'id', (item->>'quantity')::int, (item->>'unit_price')::numeric,
         EXISTS (SELECT 1 FROM order_readiness r WHERE r.order_id = o.id AND r.producer_id = p_producer)
    FROM orders o, jsonb_array_elements(o.items) item
   WHERE item->>'producer_id' = p_producer AND o.created_at >= p_since
$$;

-- Same rule as commerce.producerReady in the API.
CREATE OR REPLACE FUNCTION telegram_producer_ready(p_order uuid, p_producer text)
RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE its jsonb; complete boolean;
BEGIN
  SELECT items INTO its FROM orders WHERE id = p_order FOR UPDATE;
  IF its IS NULL OR NOT EXISTS (SELECT 1 FROM jsonb_array_elements(its) i WHERE i->>'producer_id' = p_producer) THEN
    RETURN false;
  END IF;
  INSERT INTO order_readiness VALUES (p_order, p_producer) ON CONFLICT DO NOTHING;
  SELECT bool_and(EXISTS (SELECT 1 FROM order_readiness r WHERE r.order_id = p_order AND r.producer_id = i->>'producer_id'))
    INTO complete FROM jsonb_array_elements(its) i;
  IF complete THEN
    INSERT INTO order_events(order_id, stage) VALUES (p_order, 'ready') ON CONFLICT DO NOTHING;
  END IF;
  RETURN true;
END $$;

-- Claim up to n due outbox jobs (each claim pushes the retry time 5 minutes out).
CREATE OR REPLACE FUNCTION telegram_claim_outbox(n int)
RETURNS SETOF telegram_outbox LANGUAGE sql AS $$
  UPDATE telegram_outbox o SET attempts = attempts + 1, available_at = now() + interval '5 minutes'
   WHERE o.id IN (
     SELECT x.id FROM telegram_outbox x JOIN producers p ON p.id = x.producer_id
      WHERE x.sent_at IS NULL AND x.available_at <= now() AND x.attempts < 10 AND p.telegram_chat_id IS NOT NULL
      ORDER BY x.available_at LIMIT n FOR UPDATE OF x SKIP LOCKED)
  RETURNING o.*
$$;

REVOKE EXECUTE ON FUNCTION telegram_producer_sales(text,timestamptz) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION telegram_producer_ready(uuid,text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION telegram_claim_outbox(int) FROM PUBLIC;
