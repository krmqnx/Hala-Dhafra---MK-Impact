-- 24 Dec 2026: ready for an audience (many phones at the same minute, on free quotas).

-- Every Telegram update is written down first and ticked off when answered. The text is removed as soon as it is answered.
CREATE TABLE IF NOT EXISTS telegram_updates (
  update_id bigint PRIMARY KEY,
  body jsonb,
  status text NOT NULL DEFAULT 'running' CHECK (status IN ('running','waiting','done','failed')),
  attempts int NOT NULL DEFAULT 1,
  started_at timestamptz NOT NULL DEFAULT now(),
  run_after timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS telegram_updates_open ON telegram_updates(created_at) WHERE status IN ('running','waiting');

-- Recorded voices (Telegram file ids) and translations that are used again and again.
CREATE TABLE IF NOT EXISTS telegram_cache (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- The presenters' phones: always get the demo order alert, and have no message limit.
ALTER TABLE telegram_demo_links ADD COLUMN IF NOT EXISTS presenter boolean NOT NULL DEFAULT false;

-- Waiting for free quota, or the worker stopped (a working one refreshes started_at every 10 s). At most 4 tries, for 15 minutes.
CREATE OR REPLACE FUNCTION telegram_claim_updates(n int)
RETURNS TABLE(update_id bigint, body jsonb, attempts int) LANGUAGE sql AS $$
  DELETE FROM telegram_updates WHERE created_at < now() - interval '1 day';
  UPDATE telegram_updates u SET status = 'running', attempts = u.attempts + 1, started_at = now()
   WHERE u.update_id IN (
     SELECT x.update_id FROM telegram_updates x
      WHERE x.body IS NOT NULL AND x.attempts < 4 AND x.created_at > now() - interval '15 minutes'
        AND ((x.status = 'waiting' AND x.run_after <= now()) OR (x.status = 'running' AND x.started_at < now() - interval '30 seconds'))
      ORDER BY x.created_at LIMIT n FOR UPDATE SKIP LOCKED)
  RETURNING u.update_id, u.body, u.attempts
$$;

-- Who hears about a demo order: every presenter, plus the n chats that used the bot last (24 hours).
CREATE OR REPLACE FUNCTION telegram_demo_alert_chats(p_producer text, n int)
RETURNS TABLE(chat_id text) LANGUAGE sql STABLE AS $$
  SELECT l.chat_id FROM telegram_demo_links l
   WHERE l.producer_id = p_producer AND l.sandbox_user IS NULL AND l.presenter
  UNION
  (SELECT l.chat_id FROM telegram_demo_links l
    CROSS JOIN LATERAL (SELECT greatest(l.linked_at, (SELECT max(g.created_at) FROM telegram_log g
      WHERE g.chat_id = l.chat_id::bigint AND g.direction = 'in')) AS at) last
    WHERE l.producer_id = p_producer AND l.sandbox_user IS NULL AND NOT l.presenter AND last.at > now() - interval '24 hours'
    ORDER BY last.at DESC LIMIT n)
$$;

ALTER TABLE telegram_updates ENABLE ROW LEVEL SECURITY;
ALTER TABLE telegram_cache ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON telegram_updates, telegram_cache FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION telegram_claim_updates(int) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION telegram_demo_alert_chats(text,int) FROM PUBLIC, anon, authenticated;
GRANT ALL ON telegram_updates, telegram_cache TO service_role;
GRANT EXECUTE ON FUNCTION telegram_claim_updates(int), telegram_demo_alert_chats(text,int) TO service_role;

-- Every 15 seconds, and only when a message is really waiting: call the bot to answer it.
SELECT cron.schedule('telegram-resume', '15 seconds', $$
  SELECT net.http_post(
    url := 'https://bafgfwqgxfzaqcvsrkze.supabase.co/functions/v1/telegram-bot?action=resume&forceFunctionRegion=ap-southeast-1',
    headers := jsonb_build_object('content-type','application/json','x-cron-key',
      (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'telegram_cron_key')),
    body := '{}'::jsonb, timeout_milliseconds := 60000)
   WHERE EXISTS (SELECT 1 FROM telegram_updates x WHERE x.body IS NOT NULL AND x.attempts < 4
     AND x.created_at > now() - interval '15 minutes'
     AND ((x.status = 'waiting' AND x.run_after <= now()) OR (x.status = 'running' AND x.started_at < now() - interval '30 seconds')))
$$);
