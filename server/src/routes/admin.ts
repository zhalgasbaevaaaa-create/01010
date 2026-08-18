import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { env } from '../env.js';
import { Errors } from '../lib/errors.js';
import { audit } from '../lib/audit.js';
import { requireRole } from '../middleware/auth.js';
import { sheetsEnabled, syncPending } from '../lib/sheets.js';

export const adminRouter = Router();

adminRouter.use(requireRole('admin'));

adminRouter.get('/students', async (_req, res) => {
  const r = await query(
    `SELECT s.student_id AS "studentId", s.full_name AS "fullName", s.email,
            g.name AS "group", s.status, s.id
       FROM students s JOIN groups g ON g.id = s.group_id
      ORDER BY s.full_name LIMIT 500`,
  );
  res.json({ items: r.rows });
});

const studentSchema = z.object({
  studentId: z.string().trim().min(1).max(64),
  fullName: z.string().trim().min(1).max(200),
  email: z.string().trim().email().max(200),
  groupName: z.string().trim().min(1).max(100),
  status: z.enum(['active', 'inactive', 'blocked']).default('active'),
});

adminRouter.post('/students', async (req, res) => {
  const parsed = studentSchema.safeParse(req.body);
  if (!parsed.success) throw Errors.validation();
  const d = parsed.data;

  const group = await query<{ id: string }>(
    `INSERT INTO groups (name) VALUES ($1)
     ON CONFLICT (lower(name)) DO UPDATE SET name = EXCLUDED.name
     RETURNING id`,
    [d.groupName],
  );

  const r = await query<{ id: string }>(
    `INSERT INTO students (student_id, full_name, email, group_id, status)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (student_id) DO UPDATE
        SET full_name = EXCLUDED.full_name,
            email     = EXCLUDED.email,
            group_id  = EXCLUDED.group_id,
            status    = EXCLUDED.status,
            updated_at = now()
     RETURNING id`,
    [d.studentId, d.fullName, d.email.toLowerCase(), group.rows[0].id, d.status],
  );
  await audit({ actor: req.principal!.email, role: 'admin', action: 'student.upsert', target: d.studentId, outcome: 'success', ip: req.ip });
  res.status(201).json({ id: r.rows[0].id });
});

adminRouter.patch('/students/:id/status', async (req, res) => {
  const id = z.string().uuid().safeParse(req.params.id);
  const status = z.enum(['active', 'inactive', 'blocked']).safeParse(req.body?.status);
  if (!id.success || !status.success) throw Errors.validation();
  const r = await query(`UPDATE students SET status = $2, updated_at = now() WHERE id = $1`, [id.data, status.data]);
  if (r.rowCount === 0) throw Errors.notFound();
  await audit({ actor: req.principal!.email, role: 'admin', action: 'student.status', target: id.data, outcome: 'success', ip: req.ip });
  res.json({ ok: true });
});

adminRouter.get('/teachers', async (_req, res) => {
  const r = await query(
    `SELECT id, teacher_id AS "teacherId", full_name AS "fullName", email, status
       FROM teachers ORDER BY full_name LIMIT 500`,
  );
  res.json({ items: r.rows });
});

const teacherSchema = z.object({
  teacherId: z.string().trim().min(1).max(64),
  fullName: z.string().trim().min(1).max(200),
  email: z.string().trim().email().max(200),
});

adminRouter.post('/teachers', async (req, res) => {
  const parsed = teacherSchema.safeParse(req.body);
  if (!parsed.success) throw Errors.validation();
  const d = parsed.data;
  const r = await query<{ id: string }>(
    `INSERT INTO teachers (teacher_id, full_name, email)
     VALUES ($1, $2, $3)
     ON CONFLICT (teacher_id) DO UPDATE
        SET full_name = EXCLUDED.full_name, email = EXCLUDED.email
     RETURNING id`,
    [d.teacherId, d.fullName, d.email.toLowerCase()],
  );
  await audit({ actor: req.principal!.email, role: 'admin', action: 'teacher.upsert', target: d.teacherId, outcome: 'success', ip: req.ip });
  res.status(201).json({ id: r.rows[0].id });
});

adminRouter.get('/groups', async (_req, res) => {
  const r = await query(
    `SELECT g.id, g.name, count(s.id)::int AS students
       FROM groups g LEFT JOIN students s ON s.group_id = g.id
      GROUP BY g.id ORDER BY g.name`,
  );
  res.json({ items: r.rows });
});

adminRouter.get('/subjects', async (_req, res) => {
  const r = await query(`SELECT id, name, code FROM subjects ORDER BY name`);
  res.json({ items: r.rows });
});

adminRouter.get('/lessons', async (_req, res) => {
  const r = await query(
    `SELECT l.id,
            to_char(l.lesson_date, 'DD.MM.YYYY') AS date,
            to_char(l.start_time, 'HH24:MI') AS start,
            sub.name AS subject, t.full_name AS teacher, g.name AS "group", l.classroom
       FROM lessons l
       JOIN subjects sub ON sub.id = l.subject_id
       JOIN teachers t   ON t.id   = l.teacher_id
       JOIN groups g     ON g.id   = l.group_id
      ORDER BY l.lesson_date DESC, l.start_time DESC LIMIT 300`,
  );
  res.json({ items: r.rows });
});

adminRouter.get('/sessions', async (_req, res) => {
  const r = await query(
    `SELECT s.id, sub.name AS subject, t.full_name AS teacher, s.status,
            to_char(s.created_at AT TIME ZONE 'Asia/Almaty', 'DD.MM.YYYY HH24:MI') AS created,
            to_char(s.expires_at AT TIME ZONE 'Asia/Almaty', 'HH24:MI:SS') AS expires
       FROM attendance_sessions s
       JOIN lessons l    ON l.id   = s.lesson_id
       JOIN subjects sub ON sub.id = l.subject_id
       JOIN teachers t   ON t.id   = l.teacher_id
      ORDER BY s.created_at DESC LIMIT 200`,
  );
  res.json({ items: r.rows });
});

adminRouter.get('/attendance', async (_req, res) => {
  const r = await query(
    `SELECT ar.id,
            to_char(ar.local_date, 'DD.MM.YYYY') AS date,
            to_char(ar.marked_at AT TIME ZONE 'Asia/Almaty', 'HH24:MI') AS time,
            s.full_name AS student, g.name AS "group", sub.name AS subject,
            ar.sync_status AS sync
       FROM attendance_records ar
       JOIN students s   ON s.id   = ar.student_id
       JOIN groups g     ON g.id   = s.group_id
       JOIN lessons l    ON l.id   = ar.lesson_id
       JOIN subjects sub ON sub.id = l.subject_id
      ORDER BY ar.marked_at DESC LIMIT 300`,
  );
  res.json({ items: r.rows });
});

adminRouter.get('/messages', async (_req, res) => {
  const r = await query(
    `SELECT m.id, s.full_name AS student, t.full_name AS teacher, m.body,
            to_char(m.created_at AT TIME ZONE 'Asia/Almaty', 'DD.MM.YYYY HH24:MI') AS at
       FROM messages m
       JOIN students s ON s.id = m.student_id
       JOIN teachers t ON t.id = m.teacher_id
      ORDER BY m.created_at DESC LIMIT 200`,
  );
  res.json({ items: r.rows });
});

adminRouter.get('/audit', async (_req, res) => {
  const r = await query(
    `SELECT id, actor, role, action, target, outcome,
            to_char(created_at AT TIME ZONE 'Asia/Almaty', 'DD.MM.YYYY HH24:MI:SS') AS at
       FROM audit_logs ORDER BY created_at DESC LIMIT 300`,
  );
  res.json({ items: r.rows });
});

adminRouter.get('/settings', async (_req, res) => {
  const r = await query(`SELECT key, value, to_char(updated_at, 'DD.MM.YYYY HH24:MI') AS updated FROM settings ORDER BY key`);
  const rows = r.rows.length > 0 ? r.rows : [{ key: 'assignments_url', value: env().ASSIGNMENTS_URL, updated: '—' }];
  res.json({ items: rows });
});

const settingSchema = z.object({
  key: z.enum(['assignments_url']),
  value: z.string().trim().url().max(2000),
});

adminRouter.post('/settings', async (req, res) => {
  const parsed = settingSchema.safeParse(req.body);
  if (!parsed.success) throw Errors.validation();
  await query(
    `INSERT INTO settings (key, value) VALUES ($1, $2)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
    [parsed.data.key, parsed.data.value],
  );
  await audit({ actor: req.principal!.email, role: 'admin', action: 'settings.update', target: parsed.data.key, outcome: 'success', ip: req.ip });
  res.json({ ok: true });
});

adminRouter.get('/sheets/status', async (_req, res) => {
  const r = await query<{ sync_status: string; count: string }>(
    `SELECT sync_status, count(*)::text AS count FROM attendance_records GROUP BY sync_status`,
  );
  const counts: Record<string, number> = { pending: 0, synced: 0, failed: 0 };
  for (const row of r.rows) counts[row.sync_status] = Number(row.count);
  res.json({ items: [{ enabled: sheetsEnabled(), ...counts }] });
});

adminRouter.post('/sheets/resync', async (req, res) => {
  const result = await syncPending();
  await audit({ actor: req.principal!.email, role: 'admin', action: 'sheets.resync', outcome: 'success', ip: req.ip, detail: result });
  res.json(result);
});
