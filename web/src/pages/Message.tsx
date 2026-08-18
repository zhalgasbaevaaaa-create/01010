import { useEffect, useState } from 'react';
import { Layout } from '../components/Layout';
import { api } from '../api';

interface TeacherOption {
  id: string;
  fullName: string;
}

export function MessagePage() {
  const [teachers, setTeachers] = useState<TeacherOption[]>([]);
  const [teacherId, setTeacherId] = useState('');
  const [body, setBody] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<{ teachers: TeacherOption[] }>('/api/teachers')
      .then((r) => setTeachers(r.teachers))
      .catch(() => setError('Оқытушылар тізімі жүктелмеді.'));
  }, []);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teacherId || body.trim().length < 2) return;
    setStatus('sending');
    setError(null);
    try {
      await api.post('/api/messages', { teacherId, body: body.trim() });
      setStatus('sent');
      setBody('');
    } catch {
      setError('Хабарлама жіберілмеді. Қайталап көріңіз.');
      setStatus('error');
    }
  };

  return (
    <Layout title="Оқытушыға жазу">
      {status === 'sent' && <div className="alert ok">✅ Хабарлама жіберілді.</div>}
      {error && <div className="alert error">{error}</div>}

      <form className="card" onSubmit={send}>
        <label htmlFor="teacher">Оқытушыны таңдаңыз</label>
        <select id="teacher" value={teacherId} onChange={(e) => setTeacherId(e.target.value)} required>
          <option value="">— таңдаңыз —</option>
          {teachers.map((t) => (
            <option key={t.id} value={t.id}>
              {t.fullName}
            </option>
          ))}
        </select>

        <label htmlFor="body">Хабарлама</label>
        <textarea
          id="body"
          value={body}
          maxLength={2000}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Хабарламаңызды жазыңыз…"
          required
        />
        <div className="muted" style={{ marginTop: -8, marginBottom: 12, textAlign: 'right' }}>
          {body.length}/2000
        </div>

        <button className="btn" type="submit" disabled={status === 'sending' || !teacherId || body.trim().length < 2}>
          {status === 'sending' ? 'Жіберілуде…' : 'Жіберу'}
        </button>
      </form>

      <p className="muted">
        Хабарламаға аты-жөніңіз, студент ID, Google поштаңыз, тобыңыз және сервер уақыты автоматты
        түрде қосылады.
      </p>
    </Layout>
  );
}
