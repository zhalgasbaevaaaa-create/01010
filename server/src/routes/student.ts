import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/pool.js';
import { env, QR_TTL_SECONDS } from '../env.js';
import { Errors } from '../lib/errors.js';
import { audit } from '../lib/audit.js';
import { hashToken, isExpired, verify } from '../lib/qr.js';
import { requireRole } from '../middleware/auth.js';
import { syncPending } from '../lib/sheets.js';

export const studentRouter = Router();

studentRouter.get('/me', (req, res) => {
  const p = req.principal;
  if (!p) throw Errors.unauthenticated();
  res.json({
    role: p.role,
    email: p.email,
    authorized: p.authorized,
    student: p.student
      ? {
          studentId: p.student.studentId,
          fullName: p.student.fullName,
          email: p.student.email,
          groupName: p.student.groupName,
          status: p.student.status,
        }
      : undefined,
    teacher: p.teacher
      ? { teacherId: p.teacher.teacherId, fullName: p.teacher.fullName, email: p.teacher.email }
      : undefined,
  });
});

/** §23 — calendar for the student's own group only. */
studentRouter.get('/lessons/my', requireRole('student'), async (req, res) => {
  const s = req.principal!.student!;
  const result = await query(
    `SELECT l.id,
            sub.name  AS subject,
            t.full_name AS teacher,
            g.name    AS "groupName",
            l.classroom,
            to_char(l.lesson_date, 'YYYY-MM-DD') AS date,
            to_char(l.start_time, 'HH24:MI')     AS "startTime",
            to_char(l.end_time,   'HH24:MI')     AS "endTime",
            CASE WHEN ar.id IS NOT NULL THEN 'present' ELSE NULL END AS "attendanceStatus"
       FROM lessons l
       JOIN subjects sub ON sub.id = l.subject_id
       JOIN teachers t   ON t.id   = l.teacher_id
       JOIN groups g     ON g.id   = l.group_id
       LEFT JOIN attendance_records ar
              ON ar.lesson_id = l.id AND ar.student_id = $1
      WHERE l.group_id = $2
        AND l.lesson_date BETWEEN (now() AT TIME ZONE 'Asia/Almaty')::date - INTERVAL '7 days'
                              AND (now() AT TIME ZONE 'Asia/Almaty')::date + INTERVAL '30 days'
      ORDER BY l.lesson_date ASC, l.start_time ASC`,
    [s.id, s.groupId],
  );
  res.json({ lessons: result.rows });
});

studentRouter.get('/attendance/my', requireRole('student'), async (req, res) => {
  const s = req.principal!.student!;
  const result = await query(
    `SELECT ar.id,
            to_char(ar.local_date, 'DD.MM.YYYY')                           AS date,
            to_char(ar.marked_at AT TIME ZONE 'Asia/Almaty', 'HH24:MI')    AS time,
            sub.name    AS subject,
            t.full_name AS teacher,
            sub.name || ' ' || to_char(l.start_time, 'HH24:MI') AS lesson,
            ar.status,
            ar.sync_status AS "syncStatus"
       FROM attendance_records ar
       JOIN lessons l    ON l.id   = ar.lesson_id
       JOIN subjects sub ON sub.id = l.subject_id
       JOIN teachers t   ON t.id   = l.teacher_id
      WHERE ar.student_id = $1
      ORDER BY ar.marked_at DESC
      LIMIT 200`,
    [s.id],
  );
  res.json({ records: result.rows });
});

studentRouter.get('/teachers', requireRole('student'), async (_req, res) => {
  const result = await query(
    `SELECT id, full_name AS "fullName" FROM teachers WHERE status = 'active' ORDER BY full_name`,
  );
  res.json({ teachers: result.rows });
});

/** §24 — message a teacher; identity fields are attached server-side. */
const messageSchema = z.object({
  teacherId: z.string().uuid(),
  body: z.string().trim().min(1).max(2000),
});

studentRouter.post('/messages', requireRole('student'), async (req, res) => {
  const parsed = messageSchema.safeParse(req.body);
  if (!parsed.success) throw Errors.validation();
  const s = req.principal!.student!;

  const teacher = await query(`SELECT id FROM teachers WHERE id = $1 AND status = 'active'`, [
    parsed.data.teacherId,
  ]);
  if (teacher.rowCount === 0) throw Errors.notFound();

  await query(
    `INSERT INTO messages (student_id, teacher_id, body) VALUES ($1, $2, $3)`,
    [s.id, parsed.data.teacherId, parsed.data.body],
  );
  await audit({
    actor: s.email,
    role: 'student',
    action: 'message.send',
    target: parsed.data.teacherId,
    outcome: 'success',
    ip: req.ip,
  });
  res.status(201).json({ ok: true });
});

/** §25 — configurable assignments URL. */
studentRouter.get('/settings/assignments-url', async (_req, res) => {
  const result = await query<{ value: string }>(`SELECT value FROM settings WHERE key = 'assignments_url'`);
  res.json({ assignmentsUrl: result.rows[0]?.value ?? env().ASSIGNMENTS_URL });
});

/** §13-§19 — QR check-in. All validation happens here, server-side. */
const checkInSchema = z.object({ payload: z.string().min(10).max(4096) });

studentRouter.post('/attendance/check-in', requireRole('student'), async (req, res) => {
  const parsed = checkInSchema.safeParse(req.body);
  if (!parsed.success) throw Errors.validation();

  const student = req.principal!.student!;
  const cfg = env();

  const payload = verify(parsed.data.payload, cfg.QR_SIGNING_SECRET);
  if (!payload) {
    await audit({ actor: student.email, role: 'student', action: 'attendance.check-in', outcome: 'denied', ip: req.ip, detail: { reason: 'signature' } });
    throw Errors.qrInvalid();
  }
  if (payload.exp - payload.iat > QR_TTL_SECONDS + 5) throw Errors.qrInvalid();
  if (isExpired(payload)) {
    await audit({ actor: student.email, role: 'student', action: 'attendance.check-in', outcome: 'denied', ip: req.ip, detail: { reason: 'expired' } });
    throw Errors.qrExpired();
  }

  const tokenHash = hashToken(parsed.data.payload);

  const result = await withTransaction(async (client) => {
    // Lock the session row: status + expiry are re-checked against server time.
    const session = await client.query<{
      id: string;
      lesson_id: string;
      teacher_id: string;
      status: string;
      expired: boolean;
      token_hash: string;
      group_id: string;
      subject: string;
      teacher_name: string;
    }>(
      `SELECT s.id, s.lesson_id, s.teacher_id, s.status, s.token_hash,
              (s.expires_at <= now()) AS expired,
              l.group_id, sub.name AS subject, t.full_name AS teacher_name
         FROM attendance_sessions s
         JOIN lessons l    ON l.id   = s.lesson_id
         JOIN subjects sub ON sub.id = l.subject_id
         JOIN teachers t   ON t.id   = l.teacher_id
        WHERE s.id = $1 AND s.nonce = $2
        FOR UPDATE OF s`,
      [payload.sid, payload.n],
    );
    if (session.rowCount === 0) throw Errors.qrInvalid();
    const row = session.rows[0];

    if (row.token_hash !== tokenHash) throw Errors.qrInvalid(); // replay of an old token
    if (row.lesson_id !== payload.lid || row.teacher_id !== payload.tid) throw Errors.qrInvalid();
    if (row.status === 'revoked') throw Errors.qrRevoked();
    if (row.status !== 'active' || row.expired) throw Errors.qrExpired();
    if (row.group_id !== student.groupId) throw Errors.wrongGroup();

    try {
      const inserted = await client.query<{ id: string; time: string; date: string }>(
        `INSERT INTO attendance_records (session_id, lesson_id, student_id, status)
         VALUES ($1, $2, $3, 'present')
         RETURNING id,
                   to_char(marked_at AT TIME ZONE 'Asia/Almaty', 'HH24:MI') AS time,
                   to_char(local_date, 'DD.MM.YYYY')                        AS date`,
        [row.id, row.lesson_id, student.id],
      );
      return {
        subject: row.subject,
        teacher: row.teacher_name,
        date: inserted.rows[0].date,
        time: inserted.rows[0].time,
      };
    } catch (e) {
      if ((e as { code?: string }).code === '23505') throw Errors.duplicate();
      throw e;
    }
  });

  await audit({
    actor: student.email,
    role: 'student',
    action: 'attendance.check-in',
    target: payload.lid,
    outcome: 'success',
    ip: req.ip,
  });

  // Sheets is synchronised AFTER the DB commit and never blocks the response.
  void syncPending().catch(() => undefined);

  res.json({
    ok: true,
    subject: result.subject,
    teacher: result.teacher,
    date: result.date,
    time: result.time,
    lesson: result.subject,
  });
});
