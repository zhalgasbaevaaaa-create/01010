#!/usr/bin/env node
/**
 * Writes the PUBLIC runtime configuration consumed by the PWA.
 *
 * SECURITY: this file is served publicly on GitHub Pages. Only public
 * identifiers belong here:
 *   - the backend API base URL
 *   - the assignments URL
 *   - the Firebase *web* config (public by design, protected by Firebase
 *     Auth domain allow-lists and backend token verification)
 *
 * Service-account keys, database passwords and API secrets are NEVER written.
 */
import { writeFileSync } from 'node:fs';

const target = process.argv[2] ?? 'dist/config.json';

const FORBIDDEN = [
  'GITHUB_TOKEN',
  'GH_TOKEN',
  'FIREBASE_SERVICE_ACCOUNT_JSON',
  'GOOGLE_SERVICE_ACCOUNT_JSON',
  'DATABASE_URL',
  'QR_SIGNING_SECRET',
];

const config = {
  apiBaseUrl: (process.env.API_BASE_URL ?? '').replace(/\/$/, ''),
  assignmentsUrl: process.env.ASSIGNMENTS_URL ?? 'https://classroom.google.com/',
  firebase: {
    apiKey: process.env.FIREBASE_API_KEY ?? '',
    authDomain: process.env.FIREBASE_AUTH_DOMAIN ?? '',
    projectId: process.env.FIREBASE_PROJECT_ID ?? '',
    appId: process.env.FIREBASE_APP_ID ?? '',
  },
};

// Defence in depth: refuse to emit anything that looks like a secret.
const serialised = JSON.stringify(config, null, 2);
for (const name of FORBIDDEN) {
  const value = process.env[name];
  if (value && value.length > 8 && serialised.includes(value)) {
    console.error(`Refusing to write config: it contains the value of ${name}`);
    process.exit(1);
  }
}
if (/-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(serialised) || /\bghp_[A-Za-z0-9]{20,}/.test(serialised)) {
  console.error('Refusing to write config: private key or token material detected');
  process.exit(1);
}

writeFileSync(target, `${serialised}\n`, 'utf8');
console.log(`Wrote ${target} (public values only)`);
