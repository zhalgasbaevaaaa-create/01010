/**
 * §7 — Google authentication verification.
 * The Firebase ID token is verified server-side with the Admin SDK; the e-mail
 * therefore always originates from the verified provider, never from the client.
 */
import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import { env } from '../env.js';

let app: App | null = null;

function admin(): App {
  if (app) return app;
  const cfg = env();
  const existing = getApps();
  if (existing.length > 0) {
    app = existing[0];
    return app;
  }
  const serviceAccount = JSON.parse(cfg.FIREBASE_SERVICE_ACCOUNT_JSON) as {
    project_id: string;
    client_email: string;
    private_key: string;
  };
  app = initializeApp({
    credential: cert({
      projectId: serviceAccount.project_id,
      clientEmail: serviceAccount.client_email,
      privateKey: serviceAccount.private_key.replace(/\\n/g, '\n'),
    }),
    projectId: cfg.FIREBASE_PROJECT_ID,
  });
  return app;
}

export async function verifyIdToken(idToken: string): Promise<DecodedIdToken> {
  // checkRevoked = true so a disabled/blocked Google account cannot keep using
  // an old token.
  return getAuth(admin()).verifyIdToken(idToken, true);
}
