import { useAuth } from '../auth';
import type { AuthPhase } from '../auth';

const MESSAGES: Record<string, { title: string; body: string }> = {
  unauthorized: {
    title: 'Сіз студенттер тізімінде жоқсыз.',
    body: 'Оқытушыға хабарласыңыз.',
  },
  blocked: {
    title: 'Аккаунтыңыз бұғатталған.',
    body: 'Оқытушыға хабарласыңыз.',
  },
  inactive: {
    title: 'Аккаунтыңыз белсенді емес.',
    body: 'Оқытушыға хабарласыңыз.',
  },
};

export function NotAuthorizedPage({ phase }: { phase: AuthPhase }) {
  const { user, logout, refresh } = useAuth();
  const msg = MESSAGES[phase] ?? MESSAGES.unauthorized;

  return (
    <div className="center-screen">
      <div className="result-badge fail">✕</div>
      <h1 style={{ fontSize: 19, margin: '0 0 8px' }}>{msg.title}</h1>
      <p className="muted" style={{ margin: '0 0 20px' }}>{msg.body}</p>

      {user?.email && (
        <div className="card" style={{ width: '100%', maxWidth: 360, textAlign: 'left' }}>
          <div className="kv">
            <span>Кірген аккаунт</span>
            <span style={{ wordBreak: 'break-all' }}>{user.email}</span>
          </div>
        </div>
      )}

      <div style={{ width: '100%', maxWidth: 360 }}>
        <button className="btn secondary" onClick={() => void refresh()}>
          🔄 Қайта тексеру
        </button>
        <button className="btn danger" onClick={() => void logout()}>
          Аккаунттан шығу
        </button>
      </div>
    </div>
  );
}
