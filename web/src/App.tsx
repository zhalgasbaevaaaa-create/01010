import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth';
import { Loading } from './components/Layout';
import { InstallPage } from './pages/Install';
import { LoginPage } from './pages/Login';
import { NotAuthorizedPage } from './pages/NotAuthorized';
import { StudentHome } from './pages/StudentHome';
import { ScanPage } from './pages/Scan';
import { CalendarPage } from './pages/Calendar';
import { HistoryPage } from './pages/History';
import { MessagePage } from './pages/Message';
import { AssignmentsPage } from './pages/Assignments';
import { ProfilePage } from './pages/Profile';
import { TeacherPage } from './pages/Teacher';
import { AdminPage } from './pages/Admin';

function Gate() {
  const { phase, me } = useAuth();

  if (phase === 'loading') return <Loading />;
  if (phase === 'checking') return <Loading text="Студент тізімі тексерілуде…" />;
  if (phase === 'signed-out' || phase === 'unconfigured') return <LoginPage />;
  if (phase === 'unauthorized' || phase === 'blocked' || phase === 'inactive')
    return <NotAuthorizedPage phase={phase} />;
  if (phase === 'backend-missing') {
    return (
      <div className="center-screen">
        <div className="brand-mark">⚙️</div>
        <h1 style={{ fontSize: 19 }}>Сервер бапталмаған</h1>
        <p className="muted" style={{ maxWidth: 340 }}>
          Әкімші <code>config.json</code> файлында <code>apiBaseUrl</code> мәнін көрсетуі қажет.
        </p>
      </div>
    );
  }

  if (me?.role === 'admin') {
    return (
      <Routes>
        <Route path="/" element={<AdminPage />} />
        <Route path="/teacher" element={<TeacherPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    );
  }

  if (me?.role === 'teacher') {
    return (
      <Routes>
        <Route path="/" element={<TeacherPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route path="/" element={<StudentHome />} />
      <Route path="/scan" element={<ScanPage />} />
      <Route path="/calendar" element={<CalendarPage />} />
      <Route path="/history" element={<HistoryPage />} />
      <Route path="/message" element={<MessagePage />} />
      <Route path="/assignments" element={<AssignmentsPage />} />
      <Route path="/profile" element={<ProfilePage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <HashRouter>
        <Routes>
          <Route path="/install" element={<InstallPage />} />
          <Route path="*" element={<Gate />} />
        </Routes>
      </HashRouter>
    </AuthProvider>
  );
}
