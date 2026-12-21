import { S, render } from './core.js?v=20261221c';
import './availability.js?v=20261221c';
import './icons3d.js?v=20261221c';

// Catalogue public : aucune connexion requise. Les quantités sont recalculées périodiquement.
(async function boot() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js?v=20261221c').catch(() => {});
  await render();
  const refresh = async () => {
    if (document.hidden) return;
    S.publicCatalogue = null;
    await render(true);
  };
  setInterval(refresh, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
})();
