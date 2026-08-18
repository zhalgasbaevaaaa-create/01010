import { useEffect, useState } from 'react';
import { Layout } from '../components/Layout';
import { api, type AttendanceRecord } from '../api';

export function HistoryPage() {
  const [records, setRecords] = useState<AttendanceRecord[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<{ records: AttendanceRecord[] }>('/api/attendance/my')
      .then((r) => setRecords(r.records))
      .catch(() => setError('Тарих жүктелмеді. Интернет байланысын тексеріңіз.'));
  }, []);

  return (
    <Layout title="Қатысу тарихы">
      {error && <div className="alert error">{error}</div>}
      {!records && !error && <div className="spinner" style={{ marginTop: 30 }} />}
      {records && records.length === 0 && (
        <div className="card">
          <p style={{ margin: 0 }}>Әзірге тіркелген сабақ жоқ.</p>
        </div>
      )}
      {records && records.length > 0 && (
        <div className="card">
          {records.map((r) => (
            <div className="list-item" key={r.id}>
              <div className="when">
                {r.date}
                <br />
                {r.time}
              </div>
              <div style={{ flex: 1 }}>
                <div className="title">{r.subject}</div>
                <div className="meta">{r.teacher}</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <span className="pill ok">Қатысты</span>
                {r.syncStatus === 'pending' && (
                  <div style={{ marginTop: 6 }}>
                    <span className="pill pending">Синхрондалуда</span>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </Layout>
  );
}
