/**
 * Express application (§27 security).
 * - helmet security headers
 * - strict CORS allow-list (no wildcard)
 * - rate limiting (global + attendance specific)
 * - JSON body size limit
 * - Bearer-token auth (no cookies -> CSRF surface removed)
 * - centralised error handler that never leaks internals
 */
import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { env } from './env.js';
import { AppError } from './lib/errors.js';
import { authenticate } from './middleware/auth.js';
import { studentRouter } from './routes/student.js';
import { teacherRouter } from './routes/teacher.js';
import { adminRouter } from './routes/admin.js';

export function createApp() {
  const cfg = env();
  const app = express();

  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: true,
        directives: { 'default-src': ["'none'"], 'frame-ancestors': ["'none'"] },
      },
      crossOriginResourcePolicy: { policy: 'same-site' },
      referrerPolicy: { policy: 'no-referrer' },
      hsts: { maxAge: 31_536_000, includeSubDomains: true, preload: true },
    }),
  );

  app.use(
    cors({
      origin(origin, callback) {
        // Same-origin / server-to-server requests have no Origin header.
        if (!origin) return callback(null, true);
        if (cfg.allowedOrigins.includes(origin)) return callback(null, true);
        return callback(new AppError('CORS_DENIED', 403));
      },
      methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Authorization', 'Content-Type', 'Accept'],
      credentials: false,
      maxAge: 600,
    }),
  );

  app.use(express.json({ limit: '32kb' }));

  const globalLimiter = rateLimit({
    windowMs: 60_000,
    limit: 120,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { code: 'RATE_LIMITED', message: 'RATE_LIMITED' },
  });
  const attendanceLimiter = rateLimit({
    windowMs: 60_000,
    limit: 12,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { code: 'RATE_LIMITED', message: 'RATE_LIMITED' },
  });
  const qrLimiter = rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: 'draft-7', legacyHeaders: false });

  app.use(globalLimiter);

  app.get('/health', (_req, res) => res.json({ status: 'ok' }));

  app.use('/api/attendance/check-in', attendanceLimiter);
  app.use('/api/teacher/qr', qrLimiter);

  app.use('/api', authenticate);
  app.use('/api', studentRouter);
  app.use('/api/teacher', teacherRouter);
  app.use('/api/admin', adminRouter);

  app.use((_req, res) => res.status(404).json({ code: 'NOT_FOUND', message: 'NOT_FOUND' }));

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof AppError) {
      return res.status(err.status).json({ code: err.code, message: err.code });
    }
    // Internal details are logged server-side only, never returned (§18).
    console.error('Unhandled error:', err instanceof Error ? err.message : 'unknown');
    return res.status(500).json({ code: 'INTERNAL_ERROR', message: 'INTERNAL_ERROR' });
  });

  return app;
}
