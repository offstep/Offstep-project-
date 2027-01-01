import { render } from './core.js?v=20261221h';
import './availability.js?v=20261230b';
import './home.js?v=20270101a';
import './auth.js?v=20261231c';
import './checkout.js?v=20261221h';
import './customer-app.js?v=20261231c';
import './reseller-checkout.js?v=20261231a';
import './icons3d.js?v=20261221h';
import './notifications.js?v=20261231c';

// Le catalogue revendeur ne reçoit plus de données de stock : aucun rafraîchissement d'inventaire côté navigateur.
(async function boot() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js?v=20261229a').catch(() => {});
  const afterAuth = localStorage.getItem('offstep.afterAuth');
  if (afterAuth) { localStorage.removeItem('offstep.afterAuth'); location.hash = afterAuth; }
  await render();
})();
