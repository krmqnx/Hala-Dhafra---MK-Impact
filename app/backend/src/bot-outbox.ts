import { type DB, pool } from './db.js';
import { nextQafila } from './domain.js';

type Order = { id: string; ref: string; items: {
  id: string; producer_id: string; quantity: number; unit_price: number;
}[] };

/** Voice notes are limited per day, so a demo order is announced to the few most recent demo chats only. */
const DEMO_CHAT_LIMIT = 3;

export const qafilaDate = () => nextQafila().toISOString().slice(0, 10);
export const sellerShare = (total: number) => Math.round(total * 85 + 1e-8) / 100;
export function webhookConfigured() {
  return Boolean(process.env.BOT_WEBHOOK_URL && process.env.BOT_WEBHOOK_KEY);
}

export async function enqueueBotEvent(db: DB, event: 'order.created' | 'account.linked',
  producer: string, ref: string, data: object) {
  if (!webhookConfigured()) return;
  await db.query(`INSERT INTO bot_webhook_outbox(producer_id,event,ref,payload)
    VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING`, [producer, event, ref, data]);
}

export async function notifyBotOfOrder(db: DB, order: Order) {
  if (!webhookConfigured()) return;
  const producers = await db.query(`SELECT id,telegram_chat_id::text FROM producers
    WHERE id=ANY($1) AND telegram_chat_id IS NOT NULL`, [order.items.map(item => item.producer_id)]);
  // Demo stores have no chat of their own: tell the people who are trying the bot as that seller right now.
  const demoChats = await db.query(`SELECT chat_id,producer_id FROM telegram_demo_links
    WHERE producer_id=ANY($1) AND sandbox_user IS NULL AND linked_at>now()-interval '24 hours'
    ORDER BY linked_at DESC LIMIT ${DEMO_CHAT_LIMIT}`, [order.items.map(item => item.producer_id)]);
  for (const link of demoChats.rows) {
    await enqueueBotEvent(db, 'order.created', link.producer_id, `${order.id}:${link.chat_id}`, {
      demo_chat_id: link.chat_id, producer_id: link.producer_id, order: { id: order.id, ref: order.ref }
    });
  }
  if (!producers.rowCount) return;
  const products = await db.query('SELECT id,name_ar FROM products WHERE id=ANY($1)', [order.items.map(item => item.id)]);
  const names = new Map(products.rows.map(p => [p.id, p.name_ar]));
  for (const producer of producers.rows) {
    const items = order.items.filter(item => item.producer_id === producer.id)
      .map(item => ({ product_id: item.id, name_ar: names.get(item.id) ?? item.id,
        quantity: item.quantity, unit_price: Number(item.unit_price) }));
    const total = Math.round(items.reduce((sum, item) => sum + item.unit_price * item.quantity, 0) * 100) / 100;
    await enqueueBotEvent(db, 'order.created', producer.id, order.id, {
      telegram_chat_id: producer.telegram_chat_id, producer_id: producer.id,
      order: { id: order.id, ref: order.ref, items, seller_total_aed: total,
        seller_share_aed: sellerShare(total), next_qafila_date: qafilaDate() }
    });
  }
}

export function startBotOutbox() {
  if (!webhookConfigured()) return;
  let running = false;
  const deliver = async () => {
    if (running) return;
    running = true;
    try {
      for (let count = 0; count < 20; count++) {
        const {rows: [job]} = await pool.query(`WITH pending AS (
          SELECT id FROM bot_webhook_outbox WHERE sent_at IS NULL AND available_at<=now()
          ORDER BY available_at FOR UPDATE SKIP LOCKED LIMIT 1
        ) UPDATE bot_webhook_outbox j SET attempts=j.attempts+1,
          available_at=now()+interval '1 minute' FROM pending WHERE j.id=pending.id
          RETURNING j.*`);
        if (!job) break;
        try {
          const response = await fetch(process.env.BOT_WEBHOOK_URL!, {
            method: 'POST', redirect: 'error', signal: AbortSignal.timeout(8000),
            headers: {'content-type':'application/json','x-bot-key':process.env.BOT_WEBHOOK_KEY!},
            body: JSON.stringify({event:job.event,data:job.payload,sent_at:new Date().toISOString()})
          });
          await response.body?.cancel();
          if (!response.ok) throw new Error('Webhook delivery failed');
          await pool.query('UPDATE bot_webhook_outbox SET sent_at=now() WHERE id=$1 AND attempts=$2', [job.id, job.attempts]);
        } catch {
          const delay = Math.min(3600, 15 * 2 ** Math.min(job.attempts, 8));
          await pool.query(`UPDATE bot_webhook_outbox SET available_at=now()+make_interval(secs=>$3)
            WHERE id=$1 AND attempts=$2 AND sent_at IS NULL`, [job.id, job.attempts, delay]);
        }
      }
    } catch {
      console.error('Bot outbox temporarily unavailable');
    } finally {
      running = false;
    }
  };
  void deliver();
  setInterval(() => void deliver(), 5000).unref();
}
