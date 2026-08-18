import { Link } from 'react-router-dom';
import { useAuth } from '../auth';

export function LoginPage() {
  const { signInWithGoogle, error, phase } = useAuth();

  return (
    <div className="center-screen">
      <div className="brand-mark">🎓</div>
      <h1 style={{ fontSize: 21, margin: '0 0 6px' }}>Студенттік қатысу жүйесі</h1>
      <p className="muted" style={{ margin: '0 0 26px', maxWidth: 320 }}>
        Сабаққа QR код арқылы тіркеліңіз. Жүйеге кіру үшін университет берген Google аккаунтыңызды
        пайдаланыңыз.
      </p>

      {error && (
        <div className="alert error" style={{ maxWidth: 360, width: '100%' }}>
          {error}
        </div>
      )}

      {phase === 'unconfigured' && (
        <div className="alert warn" style={{ maxWidth: 360, width: '100%', textAlign: 'left' }}>
          Google аутентификациясы әлі бапталмаған. Әкімші <code>config.json</code> файлында Firebase
          параметрлерін толтыруы қажет.
        </div>
      )}

      <div style={{ width: '100%', maxWidth: 360 }}>
        <button className="btn btn-google" onClick={signInWithGoogle} disabled={phase === 'unconfigured'}>
          <GoogleIcon /> Google арқылы кіру
        </button>
        <Link
          to="/install"
          className="btn ghost"
          style={{ textDecoration: 'none', marginTop: 10, display: 'flex' }}
        >
          📲 Қосымшаны орнату
        </Link>
      </div>

      <p className="muted" style={{ marginTop: 24, fontSize: 12, maxWidth: 320 }}>
        Кіру Google арқылы қорғалған түрде жүзеге асады. Құпия сөзіңіз бұл қосымшада сақталмайды.
      </p>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.5 0 6.6 1.2 9 3.6l6.7-6.7C35.6 2.6 30.2 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.8 6.1C12.3 13.2 17.6 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.1 24.6c0-1.6-.1-3.1-.4-4.6H24v9.1h12.4c-.5 2.9-2.2 5.4-4.7 7l7.6 5.9c4.4-4.1 6.8-10.1 6.8-17.4z"
      />
      <path
        fill="#FBBC05"
        d="M10.4 28.7c-.5-1.5-.8-3-.8-4.7s.3-3.2.8-4.7l-7.8-6.1C1 16.4 0 20.1 0 24s1 7.6 2.6 10.8l7.8-6.1z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.8 2.3-8.3 2.3-6.4 0-11.7-3.7-13.6-9.9l-7.8 6.1C6.5 42.6 14.6 48 24 48z"
      />
    </svg>
  );
}
