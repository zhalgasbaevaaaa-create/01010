import { useEffect, useState } from 'react';
import { Layout } from '../components/Layout';
import { api, type Lesson } from '../api';

function fmtDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  const days = ['Жексенбі', 'Дүйсенбі', 'Сейсенбі', 'Сәрсенбі', 'Бейсенбі', 'Жұма', 'Сенбі'];
  const months = [
    'қаңтар', 'ақпан', 'наурыз', 'сәуір', 'мамыр', 'маусым',
    'шілде', 'тамыз', 'қыркүйек', 'қазан', 'қараша', 'желтоқсан',
  ];
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getDate()} ${months[d.getMonth()]}, ${days[d.getDay()]}`;
}

export function CalendarPage() {
  const [lessons, setLessons] = useState<Lesson[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<{ lessons: Lesson[] }>('/api/lessons/my')
      .then((r) => setLessons(r.lessons))
      .catch(() => setError('Кесте жүктелмеді. Интернет байланысын тексеріңіз.'));
  }, []);

  const grouped = (lessons ?? []).reduce<Record<string, Lesson[]>>((acc, l) => {
    (acc[l.date] ||= []).push(l);
    return acc;
  }, {});

  return (
    <Layout title="Күнтізбе" subtitle="Тобыңыздың сабақ кестесі">
      {error && <div className="alert error">{error}</div>}
      {!lessons && !error && <div className="spinner" style={{ marginTop: 30 }} />}
      {lessons && lessons.length === 0 && (
        <div className="card">
          <p style={{ margin: 0 }}>Жоспарланған сабақтар табылмады.</p>
        </div>
      )}

      {Object.entries(grouped).map(([date, items]) => (
        <div className="card" key={date}>
          <h2>{fmtDate(date)}</h2>
          {items.map((l) => (
            <div className="list-item" key={l.id}>
              <div className="when">
                {l.startTime}
                <br />
                {l.endTime}
              </div>
              <div style={{ flex: 1 }}>
                <div className="title">{l.subject}</div>
                <div className="meta">
                  {l.teacher}
                  {l.classroom ? ` · ${l.classroom}` : ''}
                </div>
              </div>
              <div>
                {l.attendanceStatus === 'present' ? (
                  <span className="pill ok">Қатысты</span>
                ) : l.attendanceStatus === 'absent' ? (
                  <span className="pill no">Қатыспады</span>
                ) : (
                  <span className="pill neutral">—</span>
                )}
              </div>
            </div>
          ))}
        </div>
      ))}
    </Layout>
  );
}
