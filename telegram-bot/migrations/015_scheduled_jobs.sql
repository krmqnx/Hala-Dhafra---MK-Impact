-- Scheduled jobs that run in the live database but were created in the Supabase dashboard, written down here (24 Dec 2026).
-- Already live: running this again only replaces the jobs with the same names. The third job, telegram-resume, is in 014_crowd.sql.

-- Every minute: order alerts (outbox) and the weekly report.
SELECT cron.schedule('telegram-tick', '* * * * *', $$
  SELECT net.http_post(
    url := 'https://bafgfwqgxfzaqcvsrkze.supabase.co/functions/v1/telegram-bot?action=tick&forceFunctionRegion=ap-southeast-1',
    headers := jsonb_build_object('content-type','application/json','x-cron-key',
      (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'telegram_cron_key')),
    body := '{}'::jsonb, timeout_milliseconds := 60000)
$$);

-- Every 5 minutes: visit the store's API, because the free Render server goes to sleep after 15 minutes without visitors.
SELECT cron.schedule('keep-api-awake', '*/5 * * * *', $$
  SELECT net.http_get(url := 'https://hala-dhafra-api.onrender.com/healthz', timeout_milliseconds := 60000)
$$);
