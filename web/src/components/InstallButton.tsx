/**
 * §5 — Installation UI.
 * Uses the real `beforeinstallprompt` event where supported.
 * On iOS Safari it shows honest manual instructions instead of pretending
 * that automatic installation is possible.
 */
import { useEffect, useState } from 'react';
import { isIos, isStandalone, type BeforeInstallPromptEvent } from '../pwa';

export function InstallButton() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(isStandalone());
  const [showIosHelp, setShowIosHelp] = useState(false);
  const ios = isIos();

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferred(null);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (installed) {
    return (
      <div className="alert ok" role="status">
        ✅ Қосымша орнатылған. Оны телефонның басты экранынан аша аласыз.
      </div>
    );
  }

  const handleClick = async () => {
    if (deferred) {
      await deferred.prompt();
      const choice = await deferred.userChoice;
      if (choice.outcome === 'accepted') setInstalled(true);
      setDeferred(null);
      return;
    }
    setShowIosHelp(true);
  };

  return (
    <div>
      <button className="btn" onClick={handleClick}>
        📲 Қосымшаны орнату
      </button>

      {ios && !deferred && (
        <div className="card" style={{ marginTop: 14 }}>
          <h2>iPhone / iPad үшін</h2>
          <p>
            <strong>Safari → Бөлісу → Басты экранға қосу</strong>
          </p>
          <ol className="steps">
            <li>Бұл бетті Safari браузерінде ашыңыз.</li>
            <li>
              Төмендегі <strong>Бөлісу</strong> (⬆️) белгісін басыңыз.
            </li>
            <li>
              Тізімнен <strong>«Басты экранға қосу»</strong> (Add to Home Screen) тармағын таңдаңыз.
            </li>
            <li>
              <strong>«Қосу»</strong> түймесін басыңыз.
            </li>
          </ol>
          <p className="muted" style={{ marginTop: 10 }}>
            iPhone Safari автоматты орнатуды қолдамайды — орнату қолмен жасалады.
          </p>
        </div>
      )}

      {showIosHelp && !ios && !deferred && (
        <div className="alert warn" style={{ marginTop: 14 }}>
          Бұл браузер автоматты орнатуды қолдамайды. Chrome немесе Edge браузерінде ашып, мәзірден{' '}
          <strong>«Қосымшаны орнату»</strong> тармағын таңдаңыз. iPhone-да: Safari → Бөлісу → Басты
          экранға қосу.
        </div>
      )}
    </div>
  );
}
