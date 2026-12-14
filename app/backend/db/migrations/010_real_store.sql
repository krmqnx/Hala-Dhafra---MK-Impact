CREATE TABLE store_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), purpose text NOT NULL,
  address text NOT NULL, chat text NOT NULL DEFAULT '', digest text NOT NULL,
  expires timestamptz NOT NULL DEFAULT now()+interval '10 minutes',
  attempts int NOT NULL DEFAULT 5, UNIQUE(purpose,address,chat)
);
CREATE UNIQUE INDEX store_bot_chat ON store_codes(chat) WHERE purpose='bot';
CREATE TABLE seller_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users,
  store_name text NOT NULL, area text NOT NULL, goods text NOT NULL, phone text NOT NULL,
  role text NOT NULL CHECK(role IN ('family','maker')), status text NOT NULL DEFAULT 'pending'
    CHECK(status IN ('pending','approved','rejected')),
  created_at timestamptz NOT NULL DEFAULT now(), reviewed_by uuid REFERENCES users
);
CREATE UNIQUE INDEX seller_pending_user ON seller_applications(user_id) WHERE status='pending';
ALTER TABLE producers ADD COLUMN IF NOT EXISTS example boolean NOT NULL DEFAULT false;
UPDATE producers SET example=true WHERE id IN ('umm-salem','abu-saeed','sadu-artisan','arabiers','honey');
ALTER TABLE store_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE seller_applications ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN
    REVOKE ALL ON store_codes,seller_applications FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN
    REVOKE ALL ON store_codes,seller_applications FROM authenticated;
  END IF;
END $$;
