/**
 * Backend API client.
 *
 * Every protected call carries the Firebase ID token in the Authorization
 * header. The backend re-verifies the token, the student authorization and the
 * role on EVERY request — the browser is never trusted (§14, §27).
 */
import { loadConfig } from './config';

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export type TokenProvider = () => Promise<string | null>;

let tokenProvider: TokenProvider = async () => null;

export function setTokenProvider(fn: TokenProvider): void {
  tokenProvider = fn;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const cfg = await loadConfig();
  if (!cfg.apiBaseUrl) {
    throw new ApiError('BACKEND_NOT_CONFIGURED', 0, 'BACKEND_NOT_CONFIGURED');
  }

  const token = await tokenProvider();
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');
  if (init.body) headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const res = await fetch(`${cfg.apiBaseUrl}${path}`, {
    ...init,
    headers,
    credentials: 'omit',
    mode: 'cors',
  });

  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }

  if (!res.ok) {
    const body = (data ?? {}) as { message?: string; code?: string };
    throw new ApiError(body.message ?? 'REQUEST_FAILED', res.status, body.code);
  }
  return data as T;
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'POST', body: body ? JSON.stringify(body) : undefined }),
  patch: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'PATCH', body: body ? JSON.stringify(body) : undefined }),
  del: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
};

/* ---------- Domain types (mirror the backend contract) ---------- */

export type StudentStatus = 'active' | 'inactive' | 'blocked';
export type Role = 'student' | 'teacher' | 'admin';

export interface Me {
  role: Role;
  email: string;
  authorized: boolean;
  student?: {
    studentId: string;
    fullName: string;
    email: string;
    groupName: string;
    status: StudentStatus;
  };
  teacher?: { teacherId: string; fullName: string; email: string };
}

export interface Lesson {
  id: string;
  subject: string;
  teacher: string;
  groupName: string;
  classroom: string | null;
  date: string;
  startTime: string;
  endTime: string;
  attendanceStatus?: 'present' | 'absent' | null;
}

export interface AttendanceRecord {
  id: string;
  date: string;
  time: string;
  subject: string;
  teacher: string;
  lesson: string;
  status: string;
  syncStatus: 'pending' | 'synced' | 'failed';
}

export interface CheckInResult {
  ok: true;
  subject: string;
  teacher: string;
  date: string;
  time: string;
  lesson: string;
}

export interface QrSession {
  sessionId: string;
  lessonId: string;
  payload: string;
  expiresAt: string;
  serverNow: string;
  remainingSeconds: number;
}
