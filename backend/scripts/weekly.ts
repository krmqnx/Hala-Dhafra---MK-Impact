import {pool} from '../src/db.js';
import {queueWeekly} from '../src/weekly.js';
import {flushTelegram} from '../src/telegram.js';
try {
  await queueWeekly(new Date(),false);
  await flushTelegram();
} finally {await pool.end();}
