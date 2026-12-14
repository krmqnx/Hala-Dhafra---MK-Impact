ALTER TABLE products ADD COLUMN IF NOT EXISTS unit_ar text, ADD COLUMN IF NOT EXISTS unit_en text;
CREATE TABLE IF NOT EXISTS telegram_link_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  telegram_chat_id bigint NOT NULL,
  phone text NOT NULL,
  telegram_name text NOT NULL,
  claimed_name text NOT NULL,
  claimed_shop text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','superseded')),
  producer_id text REFERENCES producers,
  approved_by uuid REFERENCES users,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX hala_pending_chat ON telegram_link_requests(telegram_chat_id) WHERE status='pending';
CREATE TABLE product_approvals (
  product_id text PRIMARY KEY REFERENCES products,
  text text NOT NULL,
  voice_file_id text,
  approved_at timestamptz NOT NULL
);
CREATE TABLE bot_product_images (
  product_id text PRIMARY KEY REFERENCES products,
  content_type text NOT NULL CHECK(content_type IN ('image/png','image/jpeg')),
  bytes bytea NOT NULL
);
-- Keep legacy Telegram rows intact, including those from the separate bot's test run.
CREATE TABLE bot_webhook_outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  producer_id text NOT NULL REFERENCES producers,
  event text NOT NULL CHECK(event IN ('order.created','account.linked')),
  ref text NOT NULL,
  payload jsonb NOT NULL,
  attempts int NOT NULL DEFAULT 0,
  sent_at timestamptz,
  available_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (producer_id,event,ref)
);
CREATE INDEX bot_webhook_pending ON bot_webhook_outbox(available_at) WHERE sent_at IS NULL;
DO $$
DECLARE
  tbl text;
  api_role text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['telegram_link_requests','product_approvals','bot_product_images','bot_webhook_outbox'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',tbl);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC',tbl);
    FOREACH api_role IN ARRAY ARRAY['anon','authenticated'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname=api_role) THEN
        EXECUTE format('REVOKE ALL ON public.%I FROM %I',tbl,api_role);
      END IF;
    END LOOP;
  END LOOP;
END $$;
