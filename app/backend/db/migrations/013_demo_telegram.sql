-- Demo Telegram links for judge and demo accounts.
-- A judge (or demo dropdown user) can try the Telegram assistant on their store without touching the store's real
-- Telegram link: the chat is linked in a sandbox, so products it adds stay private to that judge account.
CREATE TABLE telegram_demo_codes (
  digest text PRIMARY KEY,
  producer_id text NOT NULL REFERENCES producers(id),
  sandbox_user uuid NOT NULL REFERENCES users(id),
  expires_at timestamptz NOT NULL
);
CREATE TABLE telegram_demo_links (
  chat_id text PRIMARY KEY,
  producer_id text NOT NULL REFERENCES producers(id),
  sandbox_user uuid NOT NULL REFERENCES users(id),
  linked_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX telegram_demo_links_user ON telegram_demo_links(sandbox_user);
ALTER TABLE telegram_demo_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE telegram_demo_links ENABLE ROW LEVEL SECURITY;
