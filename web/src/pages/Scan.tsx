/**
 * §13-§18 — Real QR attendance.
 *
 * - Camera permission is requested ONLY here (never at login).
 * - The scanned payload is sent to the backend; the backend alone validates the
 *   token, the expiry (server time), the group, the status and duplicates.
 * - The browser never decides whether attendance is valid.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { Layout } from '../components/Layout';
import { ApiError, api, type CheckInResult } from '../api';

type Phase = 'idle' | 'starting' | 'scanning' | 'submitting' | 'success' | 'failure';

const READER_ID = 'qr-reader';

const ERROR_MESSAGES: Record<string, string> = {
  QR_EXPIRED: 'QR кодтың мерзімі аяқталған.',
  QR_INVALID: 'QR код жарамсыз.',
  QR_REVOKED: 'QR код жарамсыз.',
  QR_REPLAY: 'QR код жарамсыз.',
  DUPLICATE: 'Сіз бұл сабаққа бұрын тіркелдіңіз.',
  WRONG_GROUP: 'Сабаққа тіркелу мүмкін болмады.',
  NOT_AUTHORIZED: 'Сабаққа тіркелу мүмкін болмады.',
  SESSION_CLOSED: 'QR кодтың мерзімі аяқталған.',
  RATE_LIMITED: 'Тым жиі әрекет жасалды. Сәл күтіңіз.',
};

export function ScanPage() {
  const navigate = useNavigate();
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState<string | null>(null);
  const [permissionError, setPermissionError] = useState<string | null>(null);
  const [result, setResult] = useState<CheckInResult | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const busyRef = useRef(false);

  const stopScanner = useCallback(async () => {
    const scanner = scannerRef.current;
    scannerRef.current = null;
    if (!scanner) return;
    try {
      await scanner.stop();
      scanner.clear();
    } catch {
      /* already stopped */
    }
  }, []);

  useEffect(() => () => void stopScanner(), [stopScanner]);

  const submit = useCallback(
    async (payload: string) => {
      if (busyRef.current) return;
      busyRef.current = true;
      setPhase('submitting');
      await stopScanner();
      try {
        const res = await api.post<CheckInResult>('/api/attendance/check-in', { payload });
        setResult(res);
        setPhase('success');
        if (navigator.vibrate) navigator.vibrate(120);
      } catch (e) {
        const code = e instanceof ApiError ? e.code ?? '' : '';
        setError(ERROR_MESSAGES[code] ?? 'Сабаққа тіркелу мүмкін болмады.');
        setPhase('failure');
        if (navigator.vibrate) navigator.vibrate([80, 60, 80]);
      } finally {
        busyRef.current = false;
      }
    },
    [stopScanner],
  );

  const startScanner = useCallback(async () => {
    setError(null);
    setPermissionError(null);
    setPhase('starting');
    try {
      const scanner = new Html5Qrcode(READER_ID, {
        formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
        verbose: false,
      });
      scannerRef.current = scanner;
      await scanner.start(
        { facingMode: 'environment' },
        {
          fps: 10,
          qrbox: (w, h) => {
            const size = Math.floor(Math.min(w, h) * 0.75);
            return { width: size, height: size };
          },
          aspectRatio: 1,
        },
        (decoded) => void submit(decoded),
        () => undefined,
      );
      setPhase('scanning');
    } catch (e) {
      const name = (e as { name?: string })?.name ?? '';
      const msg = String((e as Error)?.message ?? '');
      if (name === 'NotAllowedError' || /permission/i.test(msg)) {
        setPermissionError(
          'Камераға рұқсат берілмеді. Браузер параметрлерінен камераға рұқсат беріп, қайта әрекеттеніңіз.',
        );
      } else if (name === 'NotFoundError' || /no camera/i.test(msg)) {
        setPermissionError('Құрылғыдан камера табылмады.');
      } else if (window.location.protocol !== 'https:' && window.location.hostname !== 'localhost') {
        setPermissionError('Камера тек қауіпсіз (HTTPS) байланыста жұмыс істейді.');
      } else {
        setPermissionError('Камераны іске қосу мүмкін болмады. Қайталап көріңіз.');
      }
      setPhase('idle');
    }
  }, [submit]);

  const retry = () => {
    setResult(null);
    setError(null);
    setPhase('idle');
  };

  if (phase === 'success' && result) {
    return (
      <Layout title="Сабаққа тіркелу" back={false}>
        <div style={{ textAlign: 'center', paddingTop: 8 }}>
          <div className="result-badge ok">✓</div>
          <h2 style={{ fontSize: 22, margin: '0 0 18px', color: 'var(--success)' }}>Сіз сабақтасыз!</h2>
        </div>
        <div className="card">
          <div className="kv">
            <span>Пән</span>
            <span>{result.subject}</span>
          </div>
          <div className="kv">
            <span>Оқытушы</span>
            <span>{result.teacher}</span>
          </div>
          <div className="kv">
            <span>Күні</span>
            <span>{result.date}</span>
          </div>
          <div className="kv">
            <span>Уақыты</span>
            <span>{result.time}</span>
          </div>
        </div>
        <button className="btn" onClick={() => navigate('/')}>
          Басты бетке
        </button>
        <button className="btn secondary" onClick={() => navigate('/history')}>
          Қатысу тарихы
        </button>
      </Layout>
    );
  }

  if (phase === 'failure') {
    return (
      <Layout title="Сабаққа тіркелу" back={false}>
        <div style={{ textAlign: 'center', paddingTop: 8 }}>
          <div className="result-badge fail">✕</div>
          <h2 style={{ fontSize: 22, margin: '0 0 8px', color: 'var(--danger)' }}>
            Қайтадан тіркеліңіз!
          </h2>
          <p className="muted" style={{ marginBottom: 22 }}>{error}</p>
        </div>
        <button className="btn" onClick={retry}>
          🔄 Қайталау
        </button>
        <button className="btn secondary" onClick={() => navigate('/')}>
          Басты бетке
        </button>
      </Layout>
    );
  }

  return (
    <Layout title="Сабаққа тіркелу" subtitle="QR кодты сканерлеңіз">
      {permissionError && <div className="alert error">{permissionError}</div>}

      {phase === 'idle' && (
        <div className="card">
          <h2>📷 QR кодты сканерлеу</h2>
          <p>
            Оқытушы экрандағы QR кодты сканерлеу үшін камераға рұқсат беруіңіз қажет. QR код тек 15
            минут жарамды.
          </p>
          <button className="btn" onClick={() => void startScanner()}>
            Камераны қосу
          </button>
        </div>
      )}

      {phase === 'submitting' && (
        <div className="card" style={{ textAlign: 'center' }}>
          <div className="spinner" />
          <p style={{ marginTop: 14 }}>Тексерілуде…</p>
        </div>
      )}

      <div className="card" style={{ display: phase === 'scanning' || phase === 'starting' ? 'block' : 'none' }}>
        <div id={READER_ID} />
        {phase === 'starting' && (
          <p className="muted" style={{ textAlign: 'center', marginTop: 12 }}>
            Камера іске қосылуда…
          </p>
        )}
        {phase === 'scanning' && (
          <>
            <p className="muted" style={{ textAlign: 'center', marginTop: 12 }}>
              QR кодты рамканың ішіне бағыттаңыз
            </p>
            <button
              className="btn secondary"
              style={{ marginTop: 10 }}
              onClick={() => {
                void stopScanner();
                setPhase('idle');
              }}
            >
              Тоқтату
            </button>
          </>
        )}
      </div>
    </Layout>
  );
}
