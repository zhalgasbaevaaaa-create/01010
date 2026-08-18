/**
 * §20 — Admin dashboard.
 * Every action is a backend call; the backend enforces the admin role (RBAC).
 */
import { useCallback, useEffect, useState } from 'react';
import { Layout } from '../components/Layout';
import { api } from '../api';
import { useAuth } from '../auth';

type Section =
  | 'students'
  | 'teachers'
  | 'groups'
  | 'subjects'
  | 'lessons'
  | 'sessions'
  | 'attendance'
  | 'sheets'
  | 'messages'
  | 'settings'
  | 'audit';

const SECTIONS: { key: Section; label: string; endpoint: string }[] = [
  { key: 'students', label: 'Студенттер', endpoint: '/api/admin/students' },
  { key: 'teachers', label: 'Оқытушылар', endpoint: '/api/admin/teachers' },
  { key: 'groups', label: 'Топтар', endpoint: '/api/admin/groups' },
  { key: 'subjects', label: 'Пәндер', endpoint: '/api/admin/subjects' },
  { key: 'lessons', label: 'Сабақтар', endpoint: '/api/admin/lessons' },
  { key: 'sessions', label: 'QR сессиялар', endpoint: '/api/admin/sessions' },
  { key: 'attendance', label: 'Қатысу', endpoint: '/api/admin/attendance' },
  { key: 'sheets', label: 'Google Sheets', endpoint: '/api/admin/sheets/status' },
  { key: 'messages', label: 'Хабарламалар', endpoint: '/api/admin/messages' },
  { key: 'settings', label: 'Баптаулар', endpoint: '/api/admin/settings' },
  { key: 'audit', label: 'Аудит журналы', endpoint: '/api/admin/audit' },
];

type Row = Record<string, unknown>;

export function AdminPage() {
  const { logout, me } = useAuth();
  const [section, setSection] = useState<Section>('students');
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (key: Section) => {
    const cfg = SECTIONS.find((s) => s.key === key)!;
    setLoading(true);
    setError(null);
    try {
      const data = await api.get<{ items?: Row[] } & Row>(cfg.endpoint);
      const items = Array.isArray(data.items) ? data.items : [data];
      setRows(items);
    } catch {
      setError('Деректер жүктелмеді.');
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(section);
  }, [section, load]);

  const columns = rows.length > 0 ? Object.keys(rows[0]).slice(0, 6) : [];

  const resync = async () => {
    try {
      await api.post('/api/admin/sheets/resync');
      await load(section);
    } catch {
      setError('Синхрондау сәтсіз аяқталды.');
    }
  };

  return (
    <Layout
      title="Әкімші панелі"
      back={false}
      subtitle={me?.email}
      action={
        <button className="icon-btn" onClick={() => void logout()} aria-label="Шығу">
          ⎋
        </button>
      }
    >
      <div className="tabs">
        {SECTIONS.map((s) => (
          <button
            key={s.key}
            className={`tab${section === s.key ? ' active' : ''}`}
            onClick={() => setSection(s.key)}
          >
            {s.label}
          </button>
        ))}
      </div>

      {error && <div className="alert error">{error}</div>}

      {section === 'sheets' && (
        <div className="card">
          <h2>Google Sheets синхрондау</h2>
          <p>Күтіп тұрған жазбаларды қайта синхрондау.</p>
          <button className="btn" onClick={() => void resync()}>
            🔄 Күтудегі жазбаларды синхрондау
          </button>
        </div>
      )}

      <div className="card" style={{ overflowX: 'auto' }}>
        {loading && <div className="spinner" />}
        {!loading && rows.length === 0 && <p style={{ margin: 0 }}>Жазба жоқ.</p>}
        {!loading && rows.length > 0 && (
          <table>
            <thead>
              <tr>
                {columns.map((c) => (
                  <th key={c}>{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={String(r.id ?? i)}>
                  {columns.map((c) => (
                    <td key={c}>{String(r[c] ?? '—')}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </Layout>
  );
}
