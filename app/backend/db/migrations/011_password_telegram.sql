ALTER TABLE users ADD COLUMN password_hash text;
CREATE UNIQUE INDEX users_email_ci ON users(lower(email)) WHERE email IS NOT NULL;
CREATE TABLE seller_telegram_codes (
  producer_id text PRIMARY KEY REFERENCES producers(id),
  digest text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL
);
CREATE TABLE seller_telegram_attempts (
  telegram_user_id text PRIMARY KEY,
  failures integer NOT NULL,
  expires_at timestamptz NOT NULL
);
ALTER TABLE seller_telegram_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE seller_telegram_attempts ENABLE ROW LEVEL SECURITY;
