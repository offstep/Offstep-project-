import { S, render } from './core.js';
import './availability.js';
import './icons3d.js';

// Catalogue public : aucune connexion requise. Les quantités sont recalculées périodiquement.
(async function boot() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
  await render();
  const refresh = async () => {
    if (document.hidden) return;
    S.publicCatalogue = null;
    await render(true);
  };
  setInterval(refresh, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
})();
