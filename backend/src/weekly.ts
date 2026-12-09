import {tx} from './db.js';
import {dubaiDay} from './rules.js';
import {queueTelegram} from './telegram.js';
export async function queueWeekly(now:Date, onlyScheduledDay=true) {
const today=dubaiDay(now);
const date=new Date(today+'T00:00Z');
if (onlyScheduledDay && (date.getUTCDay()!==1 || new Date(+now+4*3600000).getUTCHours()<9)) return;
date.setUTCDate(date.getUTCDate()-((date.getUTCDay()+6)%7));
const week=date.toISOString().slice(0,10);
  await tx(async db=>{
    const {rows}=await db.query(`SELECT p.id,p.telegram_chat_id,
      coalesce((SELECT sum((i->>'quantity')::int) FROM orders o CROSS JOIN LATERAL jsonb_array_elements(o.items) i
        WHERE i->>'producer_id'=p.id AND o.created_at>=now()-interval '28 days'),0)::int AS units,
      (SELECT count(*)::int FROM bookings b JOIN experiences e ON b.experience_id=e.id
        WHERE e.host_producer_id=p.id AND b.date BETWEEN $1::date AND $1::date+6 AND b.status='confirmed') AS bookings
      FROM producers p WHERE p.telegram_chat_id IS NOT NULL`,[week]);
    for (const p of rows) {
      const text=`Weekly forecast · ${week}\nEstimated weekly units: ${Math.round(p.units/4)} (past 4-week average). Visits booked: ${p.bookings}.\nWeek 1: Prepare stock and ask a Dhafra Youth creator to film a 30-second story.\nWeek 2: Review the Liwa Festival date, maamoul stock and breakfast slots.\nWeek 3: Share a Walhana note with customers who opted in.\nWeek 4: Test a date paste and maamoul gift box at AED 85.\nتوقّع الأسبوع: ${Math.round(p.units/4)} وحدة · ${p.bookings} حجوزات.`;
      await queueTelegram(db,`weekly:${week}:${p.id}`,p.telegram_chat_id,text);
    }
  });
}
