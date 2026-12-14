import { randomUUID } from 'node:crypto';
import { Router, type Request } from 'express';
import { z } from 'zod';
import { currentUser } from './auth.js';
import { ApiError, pool, transaction } from './db.js';
import { uid } from './domain.js';
import { normalizePhone } from './bot-api.js';

export const applicationsRouter = Router();
const text = z.string().trim().min(1).max(120);
const input = z.object({
  store_name:text, area:text, goods:z.string().trim().min(1).max(500),
  phone:z.string().max(32).transform(normalizePhone).pipe(z.string().regex(/^\+[1-9]\d{6,14}$/)),
  role:z.enum(['family','maker'])
});
applicationsRouter.post('/seller/applications',async(req,res)=>{
  const user = await currentUser(req), p = input.parse(req.body);
  if (user.demo || user.role !== 'visitor' || user.via !== 'email') throw new ApiError(403,'Verified visitor required','FORBIDDEN');
  const {rows:[application]} = await pool.query(`INSERT INTO seller_applications(user_id,store_name,area,goods,phone,role)
    VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(user_id) WHERE status='pending' DO UPDATE SET
    store_name=excluded.store_name,area=excluded.area,goods=excluded.goods,phone=excluded.phone,role=excluded.role
    RETURNING id,status`,[user.id,p.store_name,p.area,p.goods,p.phone,p.role]);
  res.status(202).json(application);
});
async function admin(req:Request) {
  const user = await currentUser(req);
  if (user.demo || user.role !== 'admin' || req.get('Authorization')) throw new ApiError(403,'Admin access required','FORBIDDEN');
  return user;
}
applicationsRouter.get('/admin/seller-applications',async(req,res)=>{
  await admin(req);
  const status = z.enum(['pending','approved','rejected']).default('pending').parse(req.query.status);
  const {rows} = await pool.query('SELECT id,store_name,area,goods,phone,role,status,created_at FROM seller_applications WHERE status=$1 ORDER BY created_at',[status]);
  res.json({applications:rows});
});
applicationsRouter.post('/admin/seller-applications/:id/:decision',async(req,res)=>{
  const actor = await admin(req), id = uid.parse(req.params.id);
  const decision = z.enum(['approve','reject']).parse(req.params.decision);
  const result = await transaction(async db=>{
    const {rows:[application]} = await db.query('SELECT * FROM seller_applications WHERE id=$1 FOR UPDATE',[id]);
    if (!application) throw new ApiError(404,'Application not found','NOT_FOUND');
    if (application.status !== 'pending') throw new ApiError(409,'Application was already reviewed','ALREADY_REVIEWED');
    let producer_id;
    if (decision === 'approve') {
      const {rows:[user]} = await db.query('SELECT role,org,demo FROM users WHERE id=$1 FOR UPDATE',[application.user_id]);
      if (!user || user.demo || user.role!=='visitor' || user.org) throw new ApiError(409,'User already has another role','ROLE_CONFLICT');
      producer_id = 'store-'+randomUUID();
      await db.query("INSERT INTO producers(id,name_ar,name_en,type,area) VALUES($1,$2,$2,'family',$3)",
        [producer_id,application.store_name,application.area]);
      // The application phone is a contact number. It cannot establish Telegram identity.
      await db.query('UPDATE users SET role=$2,org=$3 WHERE id=$1',[application.user_id,application.role,producer_id]);
    }
    const status = decision === 'approve' ? 'approved' : 'rejected';
    await db.query('UPDATE seller_applications SET status=$2,reviewed_by=$3 WHERE id=$1',[id,status,actor.id]);
    return {id,status,producer_id};
  });
  res.json(result);
});
