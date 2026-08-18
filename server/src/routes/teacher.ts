import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/pool.js';
import { env, QR_TTL_SECONDS } from '../env.js';
import { Errors } from '../lib/errors.js';
import { audit } from '../lib/audit.js';
import { hashToken, randomNonce, sign, type QrPayload } from '../lib/qr.js';
import { requireRole } from '../middleware/auth.js';

export const teacherRouter = Router();

teacherRouter.use(requireRole('teacher', 'admin'));

/** Teachers only ever see their own lessons (§21). */
teacherRouter.get('/lessons', async (req, res) => {
  const p = req.principal!;
  const isAdmin = p.role === 'admin';
  const result = await query(
    `SELECT l.id,
            sub.name    AS subject,
            t.full_name AS teacher,
            g.name      AS "groupName",
            l.classroom,
            to_char(l.lesson_date, 'YYYY-MM-DD') AS date,
            to_char(l.start_time, 'HH24:MI')     AS "startTime",
            to_char(l.end_time,   'HH24:MI')     AS "endTime"
       FROM lessons l
       JOIN subjects sub ON sub.id = l.subject_id
       JOIN teachers t   ON t.id   = l.teacher_id
       JOIN groups g     ON g.id   = l.group_id
      WHERE ($1::uuid IS NULL OR l.teacher_id = $1::uuid)
        AND l.lesson_date BETWEEN (now() AT TIME ZONE 'Asia/Almaty')::date - INTERVAL '1 day'
                              AND (now() AT TIME ZONE 'Asia/Almaty')::date + INTERVAL '30 days'
      ORDER BY l.lesson_date ASC, l.start_time ASC`,
    [isAdmin ? null : p.teacher!.id],
  );
  res.json({ lessons: result.rows });
});

/** §16 — a brand-new session, nonce, timestamp and expiry every time. */
const createSchema = z.object({ lessonId: z.string().uuid() });

teacherRouter.post('/qr', async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) throw Errors.validation();
  const p = req.principal!;

  const lesson = await query<{ id: string; teacher_id: string }>(
    `SELECT id, teacher_id FROM lessons WHERE id = $1`,
    [parsed.data.lessonId],
  );
  if (lesson.rowCount === 0) throw Errors.notFound();
  if (p.role === 'teacher' && lesson.rows[0].teacher_id !== p.teacher!.id) throw Errors.forbidden();

  const teacherId = lesson.rows[0].teacher_id;
  const cfg = env();

  const created = await withTransaction(async (client) => {
    // Invalidate any previous active QR for this lesson (§16 anti-replay).
    await client.query(
      `UPDATE attendance_sessions
          SET status = 'revoked', revoked_at = now()
        WHERE lesson_id = $1 AND status = 'active'`,
      [parsed.data.lessonId],
    );

    const nonce = randomNonce();
    const row = await client.query<{
      id: string;
      iat: string;
      exp: string;
      remaining: string;
      server_now: string;
    }>(
      `INSERT INTO attendance_sessions (lesson_id, teacher_id, nonce, token_hash, expires_at)
       VALUES ($1, $2, $3, '', now() + make_interval(secs => $4))
       RETURNING id,
                 extract(epoch FROM created_at)::bigint::text AS iat,
                 extract(epoch FROM expires_at)::bigint::text AS exp,
                 extract(epoch FROM (expires_at - now()))::int::text AS remaining,
                 to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS server_now`,
      [parsed.data.lessonId, teacherId, nonce, QR_TTL_SECONDS],
    );

    const s = row.rows[0];
    const payload: QrPayload = {
      v: 1,
      sid: s.id,
      lid: parsed.data.lessonId,
      tid: teacherId,
      iat: Number(s.iat),
      exp: Number(s.exp),
      n: nonce,
    };
    const token = sign(payload, cfg.QR_SIGNING_SECRET);

    await client.query(`UPDATE attendance_sessions SET token_hash = $2 WHERE id = $1`, [
      s.id,
      hashToken(token),
    ]);

    return {
      sessionId: s.id,
      lessonId: parsed.data.lessonId,
      payload: token,
      expiresAt: new Date(Number(s.exp) * 1000).toISOString(),
      serverNow: s.server_now,
      remainingSeconds: Number(s.remaining),
    };
  });

  await audit({
    actor: p.email,
    role: p.role,
    action: 'qr.create',
    target: parsed.data.lessonId,
    outcome: 'success',
    ip: req.ip,
  });
  res.status(201).json(created);
});

/** Authoritative countdown source — server time only (§15). */
teacherRouter.get('/qr/:sessionId', async (req, res) => {
  const id = z.string().uuid().safeParse(req.params.sessionId);
  if (!id.success) throw Errors.validation();
  const p = req.principal!;

  const result = await query<{
    id: string;
    lesson_id: string;
    teacher_id: string;
    status: string;
    remaining: string;
    expires_at: string;
    server_now: string;
  }>(
    `SELECT id, lesson_id, teacher_id, status,
            GREATEST(0, extract(epoch FROM (expires_at - now()))::int)::text AS remaining,
            to_char(expires_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS expires_at,
            to_char(now()      AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS server_now
       FROM attendance_sessions WHERE id = $1`,
    [id.data],
  );
  if (result.rowCount === 0) throw Errors.notFound();
  const row = result.rows[0];
  if (p.role === 'teacher' && row.teacher_id !== p.teacher!.id) throw Errors.forbidden();

  res.json({
    sessionId: row.id,
    lessonId: row.lesson_id,
    payload: '',
    expiresAt: row.expires_at,
    serverNow: row.server_now,
    remainingSeconds: row.status === 'active' ? Number(row.remaining) : 0,
  });
});

teacherRouter.post('/qr/:sessionId/revoke', async (req, res) => {
  const id = z.string().uuid().safeParse(req.params.sessionId);
  if (!id.success) throw Errors.validation();
  const p = req.principal!;

  const result = await query<{ teacher_id: string }>(
    `SELECT teacher_id FROM attendance_sessions WHERE id = $1`,
    [id.data],
  );
  if (result.rowCount === 0) throw Errors.notFound();
  if (p.role === 'teacher' && result.rows[0].teacher_id !== p.teacher!.id) throw Errors.forbidden();

  await query(
    `UPDATE attendance_sessions SET status = 'revoked', revoked_at = now()
      WHERE id = $1 AND status = 'active'`,
    [id.data],
  );
  await audit({ actor: p.email, role: p.role, action: 'qr.revoke', target: id.data, outcome: 'success', ip: req.ip });
  res.json({ ok: true });
});

teacherRouter.get('/lessons/:lessonId/attendance', async (req, res) => {
  const id = z.string().uuid().safeParse(req.params.lessonId);
  if (!id.success) throw Errors.validation();
  const p = req.principal!;

  const lesson = await query<{ teacher_id: string }>(`SELECT teacher_id FROM lessons WHERE id = $1`, [id.data]);
  if (lesson.rowCount === 0) throw Errors.notFound();
  if (p.role === 'teacher' && lesson.rows[0].teacher_id !== p.teacher!.id) throw Errors.forbidden();

  const result = await query(
    `SELECT ar.id,
            to_char(ar.local_date, 'DD.MM.YYYY')                        AS date,
            to_char(ar.marked_at AT TIME ZONE 'Asia/Almaty', 'HH24:MI') AS time,
            sub.name    AS subject,
            t.full_name AS teacher,
            s.full_name || ' (' || s.student_id || ')' AS lesson,
            ar.status,
            ar.sync_status AS "syncStatus"
       FROM attendance_records ar
       JOIN students s   ON s.id   = ar.student_id
       JOIN lessons l    ON l.id   = ar.lesson_id
       JOIN subjects sub ON sub.id = l.subject_id
       JOIN teachers t   ON t.id   = l.teacher_id
      WHERE ar.lesson_id = $1
      ORDER BY ar.marked_at ASC`,
    [id.data],
  );
  res.json({ records: result.rows });
});

teacherRouter.get('/messages', async (req, res) => {
  const p = req.principal!;
  const result = await query(
    `SELECT m.id,
            s.full_name AS "from",
            g.name      AS "group",
            m.body,
            to_char(m.created_at AT TIME ZONE 'Asia/Almaty', 'DD.MM.YYYY HH24:MI') AS at
       FROM messages m
       JOIN students s ON s.id = m.student_id
       JOIN groups g   ON g.id = s.group_id
      WHERE ($1::uuid IS NULL OR m.teacher_id = $1::uuid)
      ORDER BY m.created_at DESC
      LIMIT 200`,
    [p.role === 'admin' ? null : p.teacher!.id],
  );
  res.json({ messages: result.rows });
});
