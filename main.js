import { S, render } from './core.js?v=20261221e';
import './availability.js?v=20261221e';
import './auth.js?v=20261221e';
import './checkout.js?v=20261221e';
import './customer-app.js?v=20261221e';
import './icons3d.js?v=20261221e';

// Catalogue public : aucune connexion requise. Les quantités sont recalculées périodiquement.
(async function boot() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js?v=20261221e').catch(() => {});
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
