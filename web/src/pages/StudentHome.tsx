import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth';

interface Tile {
  key: string;
  label: string;
  emoji: string;
  to?: string;
  primary?: boolean;
  external?: boolean;
  action?: 'logout';
}

export function StudentHome() {
  const navigate = useNavigate();
  const { me, user, logout, config } = useAuth();
  const student = me?.student;

  const tiles: Tile[] = [
    { key: 'scan', label: 'Сабаққа тіркелу', emoji: '📷', to: '/scan', primary: true },
    { key: 'calendar', label: 'Күнтізбе', emoji: '🗓️', to: '/calendar' },
    { key: 'message', label: 'Оқытушыға жазу', emoji: '✉️', to: '/message' },
    { key: 'assignments', label: 'Қосымша тапсырмалар', emoji: '📚', to: '/assignments' },
    { key: 'history', label: 'Қатысу тарихы', emoji: '📋', to: '/history' },
    { key: 'profile', label: 'Профиль', emoji: '👤', to: '/profile' },
  ];

  return (
    <div className="app-shell">
      <header className="appbar">
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1>Қош келдіңіз!</h1>
          <div className="sub">{student?.fullName ?? user?.displayName ?? user?.email}</div>
        </div>
        <button className="icon-btn" onClick={() => navigate('/profile')} aria-label="Профиль">
          👤
        </button>
      </header>

      <main>
        {student && (
          <div className="card">
            <div className="kv">
              <span>Студент ID</span>
              <span>{student.studentId}</span>
            </div>
            <div className="kv">
              <span>Топ</span>
              <span>{student.groupName}</span>
            </div>
            <div className="kv">
              <span>Мәртебе</span>
              <span>
                <span className="pill ok">Белсенді</span>
              </span>
            </div>
          </div>
        )}

        <div className="grid-2">
          {tiles.map((t) => (
            <button
              key={t.key}
              className={`tile${t.primary ? ' primary' : ''}`}
              onClick={() => t.to && navigate(t.to)}
            >
              <span className="emoji">{t.emoji}</span>
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        <button className="btn danger" style={{ marginTop: 16 }} onClick={() => void logout()}>
          Аккаунттан шығу
        </button>

        {!config?.apiBaseUrl && (
          <div className="alert warn" style={{ marginTop: 14 }}>
            Backend сервері бапталмаған — деректер жүктелмейді.
          </div>
        )}
      </main>
    </div>
  );
}
