import { S, render } from './core.js?v=20261221g';
import './availability.js?v=20261221g';
import './auth.js?v=20261221g';
import './checkout.js?v=20261221g';
import './customer-app.js?v=20261221g';
import './icons3d.js?v=20261221g';

// Catalogue public : aucune connexion requise. Les quantités sont recalculées périodiquement.
(async function boot() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js?v=20261221g').catch(() => {});
  const afterAuth = localStorage.getItem('offstep.afterAuth');
  if (afterAuth) { localStorage.removeItem('offstep.afterAuth'); location.hash = afterAuth; }
  await render();
  const refresh = async () => {
    if (document.hidden) return;
    S.publicCatalogue = null;
    await render(true);
  };
  setInterval(refresh, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
})();
