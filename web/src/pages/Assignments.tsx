/**
 * §25 — "Қосымша тапсырмалар" opens a configurable URL.
 * The URL comes from the backend settings (admin editable, no rebuild) and
 * falls back to the public config.json value.
 */
import { useEffect, useState } from 'react';
import { Layout } from '../components/Layout';
import { api } from '../api';
import { useAuth } from '../auth';

export function AssignmentsPage() {
  const { config } = useAuth();
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    api
      .get<{ assignmentsUrl: string }>('/api/settings/assignments-url')
      .then((r) => alive && setUrl(r.assignmentsUrl || config?.assignmentsUrl || ''))
      .catch(() => alive && setUrl(config?.assignmentsUrl || ''))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [config]);

  const safe = url && /^https:\/\//i.test(url) ? url : '';

  return (
    <Layout title="Қосымша тапсырмалар">
      {loading && <div className="spinner" style={{ marginTop: 30 }} />}
      {!loading && !safe && (
        <div className="alert warn">Қосымша тапсырмалар сілтемесі әлі белгіленбеген.</div>
      )}
      {!loading && safe && (
        <div className="card">
          <h2>📚 Қосымша тапсырмалар</h2>
          <p>Тапсырмалар парақшасы жаңа терезеде ашылады.</p>
          <a className="btn" href={safe} target="_blank" rel="noopener noreferrer">
            Ашу →
          </a>
          <p className="muted" style={{ marginTop: 12, wordBreak: 'break-all' }}>{safe}</p>
        </div>
      )}
    </Layout>
  );
}
