-- ============================================================
-- Production schema (§26): foreign keys, indexes, unique
-- constraints, server-side timestamps.
-- ============================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------- Roles / accounts ----------
CREATE TABLE IF NOT EXISTS users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email         TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('student', 'teacher', 'admin')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS users_email_role_uidx ON users (lower(email), role);

-- ---------- Groups ----------
CREATE TABLE IF NOT EXISTS groups (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name       TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS groups_name_uidx ON groups (lower(name));

-- ---------- Students (§8 authorized student database) ----------
CREATE TABLE IF NOT EXISTS students (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id  TEXT NOT NULL,
  full_name   TEXT NOT NULL,
  email       TEXT NOT NULL,
  group_id    UUID NOT NULL REFERENCES groups (id) ON DELETE RESTRICT,
  status      TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'blocked')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS students_student_id_uidx ON students (student_id);
CREATE UNIQUE INDEX IF NOT EXISTS students_email_uidx      ON students (lower(email));
CREATE INDEX        IF NOT EXISTS students_group_idx       ON students (group_id);
CREATE INDEX        IF NOT EXISTS students_status_idx      ON students (status);

-- ---------- Teachers ----------
CREATE TABLE IF NOT EXISTS teachers (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id TEXT NOT NULL,
  full_name  TEXT NOT NULL,
  email      TEXT NOT NULL,
  status     TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'blocked')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS teachers_teacher_id_uidx ON teachers (teacher_id);
CREATE UNIQUE INDEX IF NOT EXISTS teachers_email_uidx      ON teachers (lower(email));

-- ---------- Subjects ----------
CREATE TABLE IF NOT EXISTS subjects (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name       TEXT NOT NULL,
  code       TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS subjects_name_uidx ON subjects (lower(name));

-- ---------- Lessons (calendar, §23) ----------
CREATE TABLE IF NOT EXISTS lessons (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id  UUID NOT NULL REFERENCES subjects (id) ON DELETE RESTRICT,
  teacher_id  UUID NOT NULL REFERENCES teachers (id) ON DELETE RESTRICT,
  group_id    UUID NOT NULL REFERENCES groups   (id) ON DELETE RESTRICT,
  classroom   TEXT,
  lesson_date DATE NOT NULL,
  start_time  TIME NOT NULL,
  end_time    TIME NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT lessons_time_valid CHECK (end_time > start_time)
);
CREATE INDEX IF NOT EXISTS lessons_group_date_idx   ON lessons (group_id, lesson_date);
CREATE INDEX IF NOT EXISTS lessons_teacher_date_idx ON lessons (teacher_id, lesson_date);
CREATE UNIQUE INDEX IF NOT EXISTS lessons_slot_uidx
  ON lessons (group_id, lesson_date, start_time, subject_id);

-- ---------- QR attendance sessions (§14-§16) ----------
CREATE TABLE IF NOT EXISTS attendance_sessions (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lesson_id     UUID NOT NULL REFERENCES lessons  (id) ON DELETE CASCADE,
  teacher_id    UUID NOT NULL REFERENCES teachers (id) ON DELETE RESTRICT,
  nonce         TEXT NOT NULL,                 -- cryptographically secure random token
  token_hash    TEXT NOT NULL,                 -- SHA-256 of the signed payload token
  status        TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked', 'expired')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at    TIMESTAMPTZ NOT NULL,
  revoked_at    TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS attendance_sessions_nonce_uidx ON attendance_sessions (nonce);
CREATE INDEX IF NOT EXISTS attendance_sessions_lesson_idx ON attendance_sessions (lesson_id, status);
-- only ONE active QR per lesson at a time (§16 — replacing invalidates the old one)
CREATE UNIQUE INDEX IF NOT EXISTS attendance_sessions_one_active_uidx
  ON attendance_sessions (lesson_id) WHERE status = 'active';

-- ---------- Attendance records (§10, §19) ----------
CREATE TABLE IF NOT EXISTS attendance_records (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id      UUID NOT NULL REFERENCES attendance_sessions (id) ON DELETE CASCADE,
  lesson_id       UUID NOT NULL REFERENCES lessons  (id) ON DELETE CASCADE,
  student_id      UUID NOT NULL REFERENCES students (id) ON DELETE CASCADE,
  status          TEXT NOT NULL DEFAULT 'present' CHECK (status IN ('present', 'late', 'absent')),
  marked_at       TIMESTAMPTZ NOT NULL DEFAULT now(),   -- server-side timestamp
  local_date      DATE NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Almaty')::date,
  sync_status     TEXT NOT NULL DEFAULT 'pending' CHECK (sync_status IN ('pending', 'synced', 'failed')),
  sync_attempts   INTEGER NOT NULL DEFAULT 0,
  synced_at       TIMESTAMPTZ,
  sync_error      TEXT
);
-- §19 duplicate protection enforced at the database level
CREATE UNIQUE INDEX IF NOT EXISTS attendance_unique_student_lesson
  ON attendance_records (lesson_id, student_id);
CREATE INDEX IF NOT EXISTS attendance_sync_idx    ON attendance_records (sync_status, sync_attempts);
CREATE INDEX IF NOT EXISTS attendance_date_idx    ON attendance_records (local_date);
CREATE INDEX IF NOT EXISTS attendance_student_idx ON attendance_records (student_id, marked_at DESC);

-- ---------- Messages (§24) ----------
CREATE TABLE IF NOT EXISTS messages (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES students (id) ON DELETE CASCADE,
  teacher_id UUID NOT NULL REFERENCES teachers (id) ON DELETE CASCADE,
  body       TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  read_at    TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS messages_teacher_idx ON messages (teacher_id, created_at DESC);

-- ---------- Assignments / settings (§25) ----------
CREATE TABLE IF NOT EXISTS assignments (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title      TEXT NOT NULL,
  url        TEXT NOT NULL,
  group_id   UUID REFERENCES groups (id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------- Audit log (§27) ----------
CREATE TABLE IF NOT EXISTS audit_logs (
  id         BIGSERIAL PRIMARY KEY,
  actor      TEXT,
  role       TEXT,
  action     TEXT NOT NULL,
  target     TEXT,
  outcome    TEXT NOT NULL,
  ip         INET,
  detail     JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS audit_logs_created_idx ON audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS audit_logs_actor_idx   ON audit_logs (actor, created_at DESC);
