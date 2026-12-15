-- The demo producer (Umm Salem) is one shared store: everyone who opens it sees the same products, and what they add
-- on Telegram or in the dashboard appears in the public shop. demo_added marks those products.
ALTER TABLE products ADD COLUMN demo_added boolean NOT NULL DEFAULT false;
ALTER TABLE telegram_demo_links ALTER COLUMN sandbox_user DROP NOT NULL;

-- Chats that were linked to a private copy of the demo store move to the shared store.
UPDATE telegram_demo_links SET sandbox_user=NULL
  WHERE producer_id='umm-salem' AND sandbox_user IN (SELECT id FROM users WHERE demo);
DELETE FROM telegram_demo_codes WHERE producer_id='umm-salem' AND sandbox_user IN (SELECT id FROM users WHERE demo);
UPDATE products SET archived=true
  WHERE producer_id='umm-salem' AND manager_user_id IN (SELECT id FROM users WHERE demo);

-- Umm Salem's maamoul is part of the demo catalogue; the dates listing in the honey store was a bot test.
UPDATE products SET archived=false WHERE id='maamoul';
UPDATE products SET archived=true WHERE id='tg-358d3dcd-0b3a-4644-9a53-4554db4edb9c';

-- Partners earn 5% of the sales they bring.
UPDATE partners SET commission_pct=5 WHERE id='arabiers';
