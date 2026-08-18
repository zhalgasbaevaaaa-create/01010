import { query } from '../db/pool.js';

/** Audit logging (§27). Secrets and tokens are never written here. */
export async function audit(entry: {
  actor?: string | null;
  role?: string | null;
  action: string;
  target?: string | null;
  outcome: 'success' | 'denied' | 'error';
  ip?: string | null;
  detail?: Record<string, unknown>;
}): Promise<void> {
  try {
    await query(
      `INSERT INTO audit_logs (actor, role, action, target, outcome, ip, detail)
       VALUES ($1, $2, $3, $4, $5, $6::inet, $7::jsonb)`,
      [
        entry.actor ?? null,
        entry.role ?? null,
        entry.action,
        entry.target ?? null,
        entry.outcome,
        entry.ip ?? null,
        JSON.stringify(entry.detail ?? {}),
      ],
    );
  } catch {
    // Audit failures must never break the request path.
  }
}
