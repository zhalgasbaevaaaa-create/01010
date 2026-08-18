/**
 * Real Google authentication via Firebase Authentication (§7).
 *
 * - No fake login form.
 * - The e-mail always comes from the verified provider, never typed by hand.
 * - After authentication the backend decides whether the account is an
 *   authorized student / teacher / admin (§8).
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  browserLocalPersistence,
  getAuth,
  onAuthStateChanged,
  setPersistence,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import { isBackendConfigured, isFirebaseConfigured, loadConfig, type AppConfig } from './config';
import { ApiError, api, setTokenProvider, type Me } from './api';

export type AuthPhase =
  | 'loading'
  | 'unconfigured'
  | 'signed-out'
  | 'checking'
  | 'unauthorized'
  | 'blocked'
  | 'inactive'
  | 'ready'
  | 'backend-missing';

interface AuthState {
  phase: AuthPhase;
  user: User | null;
  me: Me | null;
  config: AppConfig | null;
  error: string | null;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<AuthPhase>('loading');
  const [user, setUser] = useState<User | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [error, setError] = useState<string | null>(null);
  const authRef = useRef<Auth | null>(null);
  const appRef = useRef<FirebaseApp | null>(null);

  const verifyWithBackend = useCallback(async (cfg: AppConfig) => {
    if (!isBackendConfigured(cfg)) {
      setPhase('backend-missing');
      return;
    }
    setPhase('checking');
    try {
      const profile = await api.get<Me>('/api/me');
      setMe(profile);
      if (!profile.authorized) {
        setPhase('unauthorized');
        return;
      }
      if (profile.role === 'student') {
        if (profile.student?.status === 'blocked') return setPhase('blocked');
        if (profile.student?.status !== 'active') return setPhase('inactive');
      }
      setPhase('ready');
    } catch (e) {
      if (e instanceof ApiError && (e.status === 403 || e.status === 404)) {
        setPhase('unauthorized');
        return;
      }
      setError('Серверге қосылу мүмкін болмады. Кейінірек қайталаңыз.');
      setPhase('unauthorized');
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const cfg = await loadConfig();
      if (cancelled) return;
      setConfig(cfg);

      if (!isFirebaseConfigured(cfg)) {
        setPhase('unconfigured');
        return;
      }

      appRef.current = initializeApp({
        apiKey: cfg.firebase.apiKey,
        authDomain: cfg.firebase.authDomain,
        projectId: cfg.firebase.projectId,
        appId: cfg.firebase.appId,
      });
      const auth = getAuth(appRef.current);
      authRef.current = auth;
      await setPersistence(auth, browserLocalPersistence).catch(() => undefined);

      setTokenProvider(async () => {
        const current = auth.currentUser;
        return current ? current.getIdToken() : null;
      });

      onAuthStateChanged(auth, (u) => {
        setUser(u);
        setError(null);
        if (!u) {
          setMe(null);
          setPhase('signed-out');
          return;
        }
        void verifyWithBackend(cfg);
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [verifyWithBackend]);

  const signInWithGoogle = useCallback(async () => {
    const auth = authRef.current;
    if (!auth) return;
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    try {
      await signInWithPopup(auth, provider);
    } catch (e) {
      const code = (e as { code?: string }).code ?? '';
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
        await signInWithRedirect(auth, provider);
        return;
      }
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return;
      setError('Кіру сәтсіз аяқталды. Қайталап көріңіз.');
    }
  }, []);

  const logout = useCallback(async () => {
    const auth = authRef.current;
    if (auth) await signOut(auth);
    setMe(null);
  }, []);

  const refresh = useCallback(async () => {
    if (config) await verifyWithBackend(config);
  }, [config, verifyWithBackend]);

  const value = useMemo<AuthState>(
    () => ({ phase, user, me, config, error, signInWithGoogle, logout, refresh }),
    [phase, user, me, config, error, signInWithGoogle, logout, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
