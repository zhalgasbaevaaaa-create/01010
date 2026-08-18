import { Link } from 'react-router-dom';
import { InstallButton } from '../components/InstallButton';

export function InstallPage() {
  return (
    <div className="app-shell">
      <main style={{ paddingTop: 'calc(28px + var(--safe-top))' }}>
        <div style={{ textAlign: 'center', marginBottom: 22 }}>
          <div className="brand-mark" style={{ margin: '0 auto 18px' }}>
            🎓
          </div>
          <h1 style={{ fontSize: 22, margin: '0 0 8px' }}>Студенттік қосымшаны орнату</h1>
          <p className="muted" style={{ margin: 0 }}>
            QR код арқылы сабаққа тіркелу жүйесі
          </p>
        </div>

        <div className="card">
          <InstallButton />
        </div>

        <div className="card">
          <h2>Не үшін орнату керек?</h2>
          <ul style={{ margin: 0, paddingLeft: 20, color: 'var(--muted)', fontSize: 14, lineHeight: 1.7 }}>
            <li>Басты экраннан бір рет басып ашылады</li>
            <li>Камера QR сканері жылдам жұмыс істейді</li>
            <li>Толық экранды мобильді интерфейс</li>
            <li>Күнтізбе мен қатысу тарихы қол жетімді</li>
          </ul>
        </div>

        <div className="card">
          <h2>Қалай жұмыс істейді?</h2>
          <ol className="steps">
            <li>«Google арқылы кіру» түймесін басыңыз</li>
            <li>Жүйе сізді студенттер тізімінен тексереді</li>
            <li>Сабақта «Сабаққа тіркелу» → QR кодты сканерлеңіз</li>
            <li>«Сіз сабақтасыз!» хабарламасын көресіз</li>
          </ol>
        </div>

        <Link to="/" className="btn secondary" style={{ textDecoration: 'none' }}>
          Қосымшаны ашу →
        </Link>
      </main>
    </div>
  );
}
