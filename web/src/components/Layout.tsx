import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

interface Props {
  title: string;
  subtitle?: string;
  back?: boolean;
  action?: ReactNode;
  children: ReactNode;
}

export function Layout({ title, subtitle, back = true, action, children }: Props) {
  const navigate = useNavigate();
  return (
    <div className="app-shell">
      <header className="appbar">
        {back && (
          <button className="icon-btn" onClick={() => navigate(-1)} aria-label="Артқа">
            ←
          </button>
        )}
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1>{title}</h1>
          {subtitle && <div className="sub">{subtitle}</div>}
        </div>
        {action}
      </header>
      <main>{children}</main>
    </div>
  );
}

export function Loading({ text = 'Жүктелуде…' }: { text?: string }) {
  return (
    <div className="center-screen">
      <div className="spinner" />
      <p className="muted" style={{ marginTop: 16 }}>
        {text}
      </p>
    </div>
  );
}
