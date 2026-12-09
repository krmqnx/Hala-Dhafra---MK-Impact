ALTER TABLE telegram_outbox ADD COLUMN attempts int NOT NULL DEFAULT 0;
ALTER TABLE telegram_outbox ADD COLUMN retry_at timestamptz NOT NULL DEFAULT now();
