/**
 * §21 — Teacher panel.
 * §15/§16 — QR valid for exactly 15 minutes, countdown driven by SERVER time
 * (the server returns remainingSeconds + serverNow; the browser clock is only
 * used to tick between server responses and is re-synced on every poll).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Layout } from '../components/Layout';
import { useAuth } from '../auth';
import { api, type AttendanceRecord, type Lesson, type QrSession } from '../api';

function mmss(total: number): string {
  const t = Math.max(0, Math.floor(total));
  const m = Math.floor(t / 60);
  const s = t % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function TeacherPage() {
  const { me, logout } = useAuth();
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [lessonId, setLessonId] = useState('');
  const [session, setSession] = useState<QrSession | null>(null);
  const [remaining, setRemaining] = useState(0);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [messages, setMessages] = useState<{ id: string; from: string; group: string; body: string; at: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'qr' | 'attendance' | 'messages'>('qr');
  const tickRef = useRef<number | null>(null);

  useEffect(() => {
    api
      .get<{ lessons: Lesson[] }>('/api/teacher/lessons')
      .then((r) => {
        setLessons(r.lessons);
        if (r.lessons[0]) setLessonId(r.lessons[0].id);
      })
      .catch(() => setError('Сабақтар тізімі жүктелмеді.'));
    api
      .get<{ messages: typeof messages }>('/api/teacher/messages')
      .then((r) => setMessages(r.messages))
      .catch(() => undefined);
  }, []);

  // local tick between server syncs
  useEffect(() => {
    if (!session) return;
    tickRef.current = window.setInterval(() => setRemaining((r) => Math.max(0, r - 1)), 1000);
    return () => {
      if (tickRef.current) window.clearInterval(tickRef.current);
    };
  }, [session]);

  // authoritative re-sync with the server every 20 s
  useEffect(() => {
    if (!session) return;
    const id = window.setInterval(async () => {
      try {
        const s = await api.get<QrSession>(`/api/teacher/qr/${session.sessionId}`);
        setRemaining(s.remainingSeconds);
      } catch {
        /* keep local countdown */
      }
    }, 20000);
    return () => window.clearInterval(id);
  }, [session]);

  const generate = useCallback(async () => {
    if (!lessonId) return;
    setBusy(true);
    setError(null);
    try {
      const s = await api.post<QrSession>('/api/teacher/qr', { lessonId });
      setSession(s);
      setRemaining(s.remainingSeconds);
      const url = await QRCode.toDataURL(s.payload, { width: 640, margin: 1, errorCorrectionLevel: 'M' });
      setQrDataUrl(url);
    } catch {
      setError('QR код жасалмады. Қайталап көріңіз.');
    } finally {
      setBusy(false);
    }
  }, [lessonId]);

  const revoke = useCallback(async () => {
    if (!session) return;
    setBusy(true);
    try {
      await api.post(`/api/teacher/qr/${session.sessionId}/revoke`);
      setSession(null);
      setQrDataUrl('');
      setRemaining(0);
    } catch {
      setError('QR кодты жою мүмкін болмады.');
    } finally {
      setBusy(false);
    }
  }, [session]);

  const loadAttendance = useCallback(async () => {
    if (!lessonId) return;
    try {
      const r = await api.get<{ records: AttendanceRecord[] }>(`/api/teacher/lessons/${lessonId}/attendance`);
      setRecords(r.records);
    } catch {
      setError('Қатысу тізімі жүктелмеді.');
    }
  }, [lessonId]);

  useEffect(() => {
    if (tab === 'attendance') void loadAttendance();
  }, [tab, loadAttendance]);

  const expired = session !== null && remaining <= 0;

  return (
    <Layout
      title="Оқытушы панелі"
      back={false}
      subtitle={me?.teacher?.fullName ?? me?.email}
      action={
        <button className="icon-btn" onClick={() => void logout()} aria-label="Шығу">
          ⎋
        </button>
      }
    >
      {error && <div className="alert error">{error}</div>}

      <div className="tabs">
        <button className={`tab${tab === 'qr' ? ' active' : ''}`} onClick={() => setTab('qr')}>
          QR код
        </button>
        <button className={`tab${tab === 'attendance' ? ' active' : ''}`} onClick={() => setTab('attendance')}>
          Қатысу
        </button>
        <button className={`tab${tab === 'messages' ? ' active' : ''}`} onClick={() => setTab('messages')}>
          Хабарламалар
        </button>
      </div>

      {tab === 'qr' && (
        <>
          <div className="card">
            <label htmlFor="lesson">Сабақты таңдаңыз</label>
            <select id="lesson" value={lessonId} onChange={(e) => setLessonId(e.target.value)}>
              {lessons.length === 0 && <option value="">Сабақ жоқ</option>}
              {lessons.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.date} {l.startTime} · {l.subject} · {l.groupName}
                </option>
              ))}
            </select>
            <button className="btn" onClick={() => void generate()} disabled={busy || !lessonId}>
              {busy ? 'Жасалуда…' : 'Жаңа QR код жасау'}
            </button>
          </div>

          {session && (
            <div className="card">
              {expired ? (
                <>
                  <div className="countdown expired">00:00</div>
                  <div className="alert error" style={{ marginTop: 14 }}>
                    QR кодтың мерзімі аяқталды.
                  </div>
                </>
              ) : (
                <>
                  <div className="countdown">{mmss(remaining)}</div>
                  <p className="muted" style={{ textAlign: 'center' }}>
                    QR код осы уақыт біткенде жарамсыз болады
                  </p>
                  <div className="qr-frame">
                    {qrDataUrl && <img src={qrDataUrl} alt="Сабақтың QR коды" />}
                  </div>
                </>
              )}
              <button className="btn secondary" onClick={() => void generate()} disabled={busy}>
                🔄 Жаңа QR код жасау
              </button>
              <button className="btn danger" onClick={() => void revoke()} disabled={busy}>
                QR кодты жою
              </button>
            </div>
          )}
        </>
      )}

      {tab === 'attendance' && (
        <div className="card">
          <div className="row" style={{ marginBottom: 10 }}>
            <h2 style={{ margin: 0 }}>Қатысқандар</h2>
            <button className="btn ghost" style={{ width: 'auto' }} onClick={() => void loadAttendance()}>
              🔄
            </button>
          </div>
          {records.length === 0 ? (
            <p style={{ margin: 0 }}>Әзірге тіркелген студент жоқ.</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Уақыт</th>
                  <th>Студент</th>
                  <th>Күй</th>
                </tr>
              </thead>
              <tbody>
                {records.map((r) => (
                  <tr key={r.id}>
                    <td>{r.time}</td>
                    <td>{r.lesson}</td>
                    <td>
                      <span className="pill ok">Қатысты</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {tab === 'messages' && (
        <div className="card">
          <h2>Студент хабарламалары</h2>
          {messages.length === 0 ? (
            <p style={{ margin: 0 }}>Хабарламалар жоқ.</p>
          ) : (
            messages.map((m) => (
              <div className="list-item" key={m.id}>
                <div style={{ flex: 1 }}>
                  <div className="title">
                    {m.from} <span className="muted">· {m.group}</span>
                  </div>
                  <div className="meta">{m.body}</div>
                  <div className="muted" style={{ fontSize: 11, marginTop: 4 }}>
                    {m.at}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </Layout>
  );
}
