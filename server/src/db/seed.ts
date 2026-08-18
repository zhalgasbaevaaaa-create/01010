/**
 * Optional bootstrap seed: creates a group, a subject, a teacher and a lesson
 * so the system can be smoke-tested end to end.
 *
 * Run:  npm run seed -- --teacher-email you@example.com --teacher-name "Аты Жөні"
 * No secrets are printed.
 */
import { query } from './pool.js';
import { migrate } from './migrate.js';

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

async function main(): Promise<void> {
  await migrate();

  const groupName = arg('group', 'ИС-21');
  const subjectName = arg('subject', 'Информатика');
  const teacherEmail = arg('teacher-email', '').toLowerCase();
  const teacherName = arg('teacher-name', 'Оқытушы');

  const group = await query<{ id: string }>(
    `INSERT INTO groups (name) VALUES ($1)
     ON CONFLICT (lower(name)) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
    [groupName],
  );
  const subject = await query<{ id: string }>(
    `INSERT INTO subjects (name) VALUES ($1)
     ON CONFLICT (lower(name)) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
    [subjectName],
  );

  await query(
    `INSERT INTO settings (key, value) VALUES ('assignments_url', $1)
     ON CONFLICT (key) DO NOTHING`,
    [process.env.ASSIGNMENTS_URL ?? 'https://classroom.google.com/'],
  );

  if (!teacherEmail) {
    console.warn('Seed finished (group + subject). Pass --teacher-email to also create a teacher and a lesson.');
    process.exit(0);
  }

  const teacher = await query<{ id: string }>(
    `INSERT INTO teachers (teacher_id, full_name, email) VALUES ($1, $2, $3)
     ON CONFLICT (lower(email)) DO UPDATE SET full_name = EXCLUDED.full_name RETURNING id`,
    ['T-001', teacherName, teacherEmail],
  );

  await query(
    `INSERT INTO lessons (subject_id, teacher_id, group_id, classroom, lesson_date, start_time, end_time)
     VALUES ($1, $2, $3, '301', (now() AT TIME ZONE 'Asia/Almaty')::date, '09:00', '10:30')
     ON CONFLICT DO NOTHING`,
    [subject.rows[0].id, teacher.rows[0].id, group.rows[0].id],
  );

  console.warn('Seed completed.');
  process.exit(0);
}

main().catch((e) => {
  console.error('Seed failed:', (e as Error).message);
  process.exit(1);
});
