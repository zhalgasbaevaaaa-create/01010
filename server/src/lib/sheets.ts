/**
 * §9-§12 — Google Sheets integration.
 *
 * - Credentials stay server-side (service account JSON from an env secret).
 * - Sheets is a MIRROR, never the primary store: attendance is committed to
 *   PostgreSQL first, then synchronised.
 * - One sheet (tab) per date, named DD.MM.YYYY; existing tabs are appended to.
 * - Failures leave the record in `pending` for automatic retry.
 */
import { auth as gauth, sheets as sheetsApi, type sheets_v4 } from '@googleapis/sheets';
import { env } from '../env.js';
import { query } from '../db/pool.js';

const HEADER = [
  'Күні',
  'Уақыты',
  'Студент ID',
  'Аты-жөні',
  'Google пошта',
  'Топ',
  'Пән',
  'Оқытушы',
  'Сабақ',
  'Қатысу мәртебесі',
  'Attendance Session ID',
  'QR Session ID',
];

let client: sheets_v4.Sheets | null = null;

export function sheetsEnabled(): boolean {
  const cfg = env();
  return Boolean(cfg.GOOGLE_SHEETS_ID && cfg.GOOGLE_SERVICE_ACCOUNT_JSON);
}

function sheets(): sheets_v4.Sheets {
  if (client) return client;
  const cfg = env();
  const creds = JSON.parse(cfg.GOOGLE_SERVICE_ACCOUNT_JSON) as {
    client_email: string;
    private_key: string;
  };
  const jwt = new gauth.JWT({
    email: creds.client_email,
    key: creds.private_key.replace(/\\n/g, '\n'),
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });
  client = sheetsApi({ version: 'v4', auth: jwt });
  return client;
}

function tabName(isoDate: string): string {
  const [y, m, d] = isoDate.split('-');
  return `${d}.${m}.${y}`;
}

async function ensureTab(title: string): Promise<void> {
  const api = sheets();
  const spreadsheetId = env().GOOGLE_SHEETS_ID;
  const meta = await api.spreadsheets.get({ spreadsheetId, fields: 'sheets.properties.title' });
  const exists = (meta.data.sheets ?? []).some((s) => s.properties?.title === title);
  if (exists) return;

  await api.spreadsheets.batchUpdate({
    spreadsheetId,
    requestBody: { requests: [{ addSheet: { properties: { title } } }] },
  });
  await api.spreadsheets.values.update({
    spreadsheetId,
    range: `'${title}'!A1`,
    valueInputOption: 'RAW',
    requestBody: { values: [HEADER] },
  });
}

export interface SyncRow {
  id: string;
  date: string;
  time: string;
  studentNumber: string;
  fullName: string;
  email: string;
  groupName: string;
  subject: string;
  teacher: string;
  lesson: string;
  status: string;
  attendanceSessionId: string;
  qrSessionId: string;
}

/**
 * Pushes pending attendance records to Google Sheets.
 * Returns how many rows were synced. Never throws to the caller.
 */
export async function syncPending(limit = 200): Promise<{ synced: number; failed: number }> {
  if (!sheetsEnabled()) return { synced: 0, failed: 0 };

  const pending = await query<SyncRow>(
    `SELECT ar.id,
            to_char(ar.local_date, 'YYYY-MM-DD')                            AS date,
            to_char(ar.marked_at AT TIME ZONE 'Asia/Almaty', 'HH24:MI:SS')  AS time,
            s.student_id                                                    AS "studentNumber",
            s.full_name                                                     AS "fullName",
            s.email,
            g.name                                                          AS "groupName",
            sub.name                                                        AS subject,
            t.full_name                                                     AS teacher,
            sub.name || ' ' || to_char(l.start_time, 'HH24:MI')             AS lesson,
            ar.status,
            ar.id::text                                                     AS "attendanceSessionId",
            ar.session_id::text                                             AS "qrSessionId"
       FROM attendance_records ar
       JOIN students s   ON s.id  = ar.student_id
       JOIN groups g     ON g.id  = s.group_id
       JOIN lessons l    ON l.id  = ar.lesson_id
       JOIN subjects sub ON sub.id = l.subject_id
       JOIN teachers t   ON t.id  = l.teacher_id
      WHERE ar.sync_status IN ('pending', 'failed')
        AND ar.sync_attempts < 20
      ORDER BY ar.marked_at ASC
      LIMIT $1`,
    [limit],
  );

  if (pending.rowCount === 0) return { synced: 0, failed: 0 };

  const byDate = new Map<string, SyncRow[]>();
  for (const row of pending.rows) {
    const list = byDate.get(row.date) ?? [];
    list.push(row);
    byDate.set(row.date, list);
  }

  let synced = 0;
  let failed = 0;
  const api = sheets();
  const spreadsheetId = env().GOOGLE_SHEETS_ID;

  for (const [date, rows] of byDate) {
    const title = tabName(date);
    // §11 sort by time, group, subject, student name
    rows.sort(
      (a, b) =>
        a.time.localeCompare(b.time) ||
        a.groupName.localeCompare(b.groupName) ||
        a.subject.localeCompare(b.subject) ||
        a.fullName.localeCompare(b.fullName),
    );
    try {
      await ensureTab(title);
      await api.spreadsheets.values.append({
        spreadsheetId,
        range: `'${title}'!A1`,
        valueInputOption: 'RAW',
        insertDataOption: 'INSERT_ROWS',
        requestBody: {
          values: rows.map((r) => [
            tabName(r.date),
            r.time,
            r.studentNumber,
            r.fullName,
            r.email,
            r.groupName,
            r.subject,
            r.teacher,
            r.lesson,
            r.status,
            r.attendanceSessionId,
            r.qrSessionId,
          ]),
        },
      });
      await query(
        `UPDATE attendance_records
            SET sync_status = 'synced', synced_at = now(), sync_error = NULL
          WHERE id = ANY($1::uuid[])`,
        [rows.map((r) => r.id)],
      );
      synced += rows.length;
    } catch (e) {
      failed += rows.length;
      await query(
        `UPDATE attendance_records
            SET sync_status = 'failed',
                sync_attempts = sync_attempts + 1,
                sync_error = $2
          WHERE id = ANY($1::uuid[])`,
        [rows.map((r) => r.id), String((e as Error).message).slice(0, 400)],
      );
    }
  }

  return { synced, failed };
}

/** Background retry loop (§12). */
export function startSyncWorker(intervalMs = 60_000): NodeJS.Timeout | null {
  if (!sheetsEnabled()) return null;
  return setInterval(() => {
    void syncPending().catch(() => undefined);
  }, intervalMs);
}
