/**
 * Runtime configuration.
 *
 * Loaded from `<base>/config.json` at startup so the administrator can change
 * the API URL / assignments URL WITHOUT rebuilding the application (§25).
 *
 * SECURITY: this file is public. It must only ever contain public identifiers
 * (the Firebase *web* config is public by design) and public URLs.
 * Service-account keys, DB passwords and API secrets live server-side only.
 */

export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
}

export interface AppConfig {
  apiBaseUrl: string;
  assignmentsUrl: string;
  firebase: FirebaseWebConfig;
}

const EMPTY: AppConfig = {
  apiBaseUrl: '',
  assignmentsUrl: '',
  firebase: { apiKey: '', authDomain: '', projectId: '', appId: '' },
};

let cached: AppConfig | null = null;

export function baseUrl(): string {
  return import.meta.env.BASE_URL || '/';
}

export async function loadConfig(): Promise<AppConfig> {
  if (cached) return cached;
  try {
    const res = await fetch(`${baseUrl()}config.json`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`config ${res.status}`);
    const json = (await res.json()) as Partial<AppConfig>;
    cached = {
      apiBaseUrl: (json.apiBaseUrl ?? '').replace(/\/$/, ''),
      assignmentsUrl: json.assignmentsUrl ?? '',
      firebase: { ...EMPTY.firebase, ...(json.firebase ?? {}) },
    };
  } catch {
    cached = EMPTY;
  }
  return cached;
}

export function isFirebaseConfigured(cfg: AppConfig): boolean {
  return Boolean(cfg.firebase.apiKey && cfg.firebase.authDomain && cfg.firebase.projectId);
}

export function isBackendConfigured(cfg: AppConfig): boolean {
  return Boolean(cfg.apiBaseUrl);
}

/** Test-only helper: clears the memoised configuration. */
export function resetConfigCache(): void {
  cached = null;
}
