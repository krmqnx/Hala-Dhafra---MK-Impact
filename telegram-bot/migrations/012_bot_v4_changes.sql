-- 12 Dec 2026: seller sales in the bot exclude test orders (demo buyers, e.g. /testorder).
CREATE OR REPLACE FUNCTION public.telegram_producer_sales(p_producer text, p_since timestamp with time zone)
 RETURNS TABLE(order_id uuid, ref text, created_at timestamp with time zone, product_id text, quantity integer, unit_price numeric, ready boolean)
 LANGUAGE sql STABLE
AS $function$
  SELECT o.id, o.ref, o.created_at, item->>'id', (item->>'quantity')::int, (item->>'unit_price')::numeric,
         EXISTS (SELECT 1 FROM order_readiness r WHERE r.order_id = o.id AND r.producer_id = p_producer)
    FROM orders o JOIN users buyer ON buyer.id = o.user_id, jsonb_array_elements(o.items) item
   WHERE item->>'producer_id' = p_producer AND o.created_at >= p_since AND NOT buyer.demo
$function$;
-- Telegram webhook + pg_cron tick URLs now carry ?forceFunctionRegion=ap-southeast-1
