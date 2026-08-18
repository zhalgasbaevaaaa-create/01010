/**
 * Authentication + authorization middleware (§7, §8, §27).
 *
 * 1. verify the Firebase ID token  -> trusted e-mail
 * 2. look the e-mail up in the authorized databases (students / teachers / admins)
 * 3. attach the resolved principal; routes then enforce roles (RBAC)
 */
import type { NextFunction, Request, Response } from 'express';
import { query } from '../db/pool.js';
import { env } from '../env.js';
import { Errors } from '../lib/errors.js';
import { verifyIdToken } from '../lib/firebase.js';

export type Role = 'student' | 'teacher' | 'admin';

export interface StudentPrincipal {
  id: string;
  studentId: string;
  fullName: string;
  email: string;
  groupId: string;
  groupName: string;
  status: 'active' | 'inactive' | 'blocked';
}

export interface TeacherPrincipal {
  id: string;
  teacherId: string;
  fullName: string;
  email: string;
}

export interface Principal {
  uid: string;
  email: string;
  emailVerified: boolean;
  role: Role | null;
  authorized: boolean;
  student?: StudentPrincipal;
  teacher?: TeacherPrincipal;
}

declare module 'express-serve-static-core' {
  interface Request {
    principal?: Principal;
  }
}

export async function authenticate(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const header = req.header('authorization') ?? '';
    const match = /^Bearer\s+(.+)$/i.exec(header.trim());
    if (!match) throw Errors.unauthenticated();

    const decoded = await verifyIdToken(match[1]).catch(() => null);
    if (!decoded || !decoded.email) throw Errors.unauthenticated();
    if (decoded.email_verified !== true) throw Errors.unauthenticated();

    const email = decoded.email.toLowerCase();
    const principal: Principal = {
      uid: decoded.uid,
      email,
      emailVerified: true,
      role: null,
      authorized: false,
    };

    if (env().adminEmails.includes(email)) {
      principal.role = 'admin';
      principal.authorized = true;
      req.principal = principal;
      return next();
    }

    const teacher = await query<{
      id: string;
      teacher_id: string;
      full_name: string;
      email: string;
      status: string;
    }>(
      `SELECT id, teacher_id, full_name, email, status
         FROM teachers WHERE lower(email) = $1 LIMIT 1`,
      [email],
    );
    if (teacher.rowCount && teacher.rows[0].status === 'active') {
      const t = teacher.rows[0];
      principal.role = 'teacher';
      principal.authorized = true;
      principal.teacher = {
        id: t.id,
        teacherId: t.teacher_id,
        fullName: t.full_name,
        email: t.email,
      };
      req.principal = principal;
      return next();
    }

    const student = await query<{
      id: string;
      student_id: string;
      full_name: string;
      email: string;
      group_id: string;
      group_name: string;
      status: 'active' | 'inactive' | 'blocked';
    }>(
      `SELECT s.id, s.student_id, s.full_name, s.email, s.group_id,
              g.name AS group_name, s.status
         FROM students s
         JOIN groups g ON g.id = s.group_id
        WHERE lower(s.email) = $1
        LIMIT 1`,
      [email],
    );
    if (student.rowCount) {
      const s = student.rows[0];
      principal.role = 'student';
      principal.authorized = true;
      principal.student = {
        id: s.id,
        studentId: s.student_id,
        fullName: s.full_name,
        email: s.email,
        groupId: s.group_id,
        groupName: s.group_name,
        status: s.status,
      };
    }

    req.principal = principal;
    return next();
  } catch (e) {
    return next(e);
  }
}

export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const p = req.principal;
    if (!p) return next(Errors.unauthenticated());
    if (!p.authorized || !p.role || !roles.includes(p.role)) return next(Errors.notAuthorized());
    if (p.role === 'student' && p.student?.status !== 'active') return next(Errors.notAuthorized());
    return next();
  };
}
