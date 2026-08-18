import { Layout } from '../components/Layout';
import { InstallButton } from '../components/InstallButton';
import { useAuth } from '../auth';

export function ProfilePage() {
  const { me, user, logout } = useAuth();
  const s = me?.student;

  return (
    <Layout title="Профиль">
      <div className="card">
        <div className="kv">
          <span>Аты-жөні</span>
          <span>{s?.fullName ?? user?.displayName ?? '—'}</span>
        </div>
        <div className="kv">
          <span>Студент ID</span>
          <span>{s?.studentId ?? '—'}</span>
        </div>
        <div className="kv">
          <span>Google пошта</span>
          <span style={{ wordBreak: 'break-all' }}>{s?.email ?? user?.email ?? '—'}</span>
        </div>
        <div className="kv">
          <span>Топ</span>
          <span>{s?.groupName ?? '—'}</span>
        </div>
        <div className="kv">
          <span>Мәртебе</span>
          <span>
            <span className="pill ok">Белсенді</span>
          </span>
        </div>
      </div>

      <div className="card">
        <h2>Қосымшаны орнату</h2>
        <InstallButton />
      </div>

      <button className="btn danger" onClick={() => void logout()}>
        Аккаунттан шығу
      </button>
    </Layout>
  );
}
