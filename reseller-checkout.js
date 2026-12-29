import { S, sb, routes, handlers, persist, go, render, toast } from './core.js?v=20261221h';
import { esc, fcfa } from './lib.js?v=20261221h';
import { startSession } from './auth.js?v=20261221h';

async function requireReseller() {
  const ok = await startSession();
  if (!ok) return document.getElementById('view')?.innerHTML || '<section class="availability-cart-page">Connexion requise.</section>';
  if (!S.profile?.profile_completed_at) { go('/profil'); return '<section class="availability-cart-page">Redirection vers tes coordonnées…</section>'; }
  return null;
}

const modes = [
  ['offstep', 'Livraison OFFSTEP', 'OFFSTEP livre directement le client final.'],
  ['pickup', 'Retrait chez OFFSTEP', 'Le revendeur ou son représentant récupère la commande.'],
  ['reseller', 'Mon propre livreur', 'Le revendeur organise lui-même la livraison.'],
];
const payments = [
  ['collected', 'Déjà encaissé', 'Le revendeur a déjà reçu le paiement du client final.'],
  ['cod', 'Paiement à la livraison', 'Le livreur encaisse le client final, puis reverse les fonds selon le décompte OFFSTEP.'],
];
const val = (key, fallback='') => esc(S.checkout[key] ?? fallback);
const choice = (group, key, selected, title, desc) => `
  <button type="button" class="availability-choice ${selected ? 'is-selected' : ''}" data-act="resellerChoice" data-group="${group}" data-value="${key}" aria-pressed="${selected}">
    <span class="availability-choice-copy"><b>${title}</b><small>${desc}</small></span><span class="availability-choice-mark">${selected ? '✓' : ''}</span>
  </button>`;
const field = (key, label, placeholder='', type='text', required=false) => `
  <label class="availability-field"><span>${label}${required ? ' *' : ''}</span>
  <input class="availability-search" type="${type}" data-bind="checkout.${key}" value="${val(key)}" placeholder="${placeholder}" ${required ? 'required' : ''}></label>`;

function shell(step, title, body) {
  return `<section class="availability-cart-page">
    <a class="availability-back" href="#/panier">← Retour à ma sélection</a>
    <div class="availability-eyebrow">OFFSTEP · DEMANDE REVENDEUR · ÉTAPE 0${step}/2</div>
    <h1 class="availability-checkout-title">${title}</h1>${body}
  </section>`;
}

routes.livraison = async () => {
  const gate = await requireReseller(); if (gate) return gate;
  if (!S.cart.items.length) return shell(1, 'Ta sélection est vide', '<a class="availability-cart-cta" href="#/catalogue">Explorer le catalogue</a>');
  const c = S.checkout;
  if (!['offstep','pickup','reseller'].includes(c.reseller_delivery)) c.reseller_delivery = 'offstep';
  if (!['collected','cod'].includes(c.collection_mode)) c.collection_mode = 'collected';
  return shell(1, 'Comment la commande sera-t-elle remise ?', `
    <p class="availability-checkout-intro">Choisis qui remettra les chaussures au client final.</p>
    <div class="availability-choice-list">${modes.map(([k,t,d]) => choice('reseller_delivery',k,c.reseller_delivery===k,t,d)).join('')}</div>
    <div class="availability-checkout-section"><h2>Qui encaisse le client final ?</h2>
      <div class="availability-choice-list">${payments.map(([k,t,d]) => choice('collection_mode',k,c.collection_mode===k,t,d)).join('')}</div>
    </div>
    <div class="availability-checkout-section"><h2>Coordonnées de la livraison</h2>
      ${field('final_customer_name','Nom du client final','Nom et prénom')}
      ${field('final_customer_phone','Téléphone du client final','+229…','tel',true)}
      ${field('final_customer_area','Ville / quartier','Ex. Cotonou, Akpakpa', 'text',true)}
      ${field('final_customer_address','Adresse ou repère','Précisions pour trouver le client')}
      ${field('delivery_note','Instructions','Instructions complémentaires')}
      ${c.reseller_delivery==='reseller' ? field('reseller_courier_name','Nom du livreur du revendeur','Nom du livreur') : ''}
      ${c.reseller_delivery==='reseller' ? field('reseller_courier_phone','Téléphone du livreur','+229…','tel') : ''}
    </div>
    <p class="availability-checkout-note">Les frais de livraison et les montants définitifs seront calculés et confirmés par OFFSTEP. Aucun prix de livraison n'est inventé ici.</p>
    <button class="availability-cart-cta" data-act="resellerContinue">Continuer</button>`);
};

handlers.resellerChoice = (el) => {
  S.checkout[el.dataset.group] = el.dataset.value;
  persist(); render(true);
};
handlers.resellerContinue = () => {
  const c=S.checkout;
  if (!String(c.final_customer_phone||'').trim() || !String(c.final_customer_area||'').trim()) throw new Error('Renseigne le téléphone et la zone du client final.');
  if (c.reseller_delivery==='reseller' && !String(c.reseller_courier_phone||'').trim()) throw new Error('Renseigne le téléphone de ton livreur.');
  persist(); go('/paiement');
};
routes.paiement = async () => {
  const gate = await requireReseller(); if (gate) return gate;
  if (!S.cart.items.length) return shell(2,'Ta sélection est vide','<a class="availability-cart-cta" href="#/catalogue">Explorer le catalogue</a>');
  const c=S.checkout;
  const delivery=modes.find(x=>x[0]===c.reseller_delivery);
  const payment=payments.find(x=>x[0]===c.collection_mode);
  const subtotal=S.cart.items.reduce((sum,item)=> {
    const model=(S.publicCatalogue?.models||[]).find(m=>Number(m.id)===Number(item.modelId));
    return sum+Math.max(0,Number(model?.price_fcfa||0))*Math.max(1,Number(item.qty)||1);
  },0);
  return shell(2,'Vérifie ta demande',`
    <div class="availability-checkout-summary">
      <div><small>Remise</small><b>${esc(delivery?.[1]||'À confirmer')}</b></div>
      <div><small>Encaissement</small><b>${esc(payment?.[1]||'À confirmer')}</b></div>
      <div><small>Client final</small><b>${val('final_customer_name','Non renseigné')} · ${val('final_customer_phone')}</b></div>
      <div><small>Destination</small><b>${val('final_customer_area')}</b></div>
      <div class="availability-checkout-total"><span>Sous-total catalogue indicatif</span><b>${subtotal?fcfa(subtotal):'À confirmer'}</b></div>
    </div>
    <p class="availability-checkout-note">Cette demande doit encore être contrôlée par le serveur : disponibilité, substitutions autorisées, prix définitif, frais éventuels et modalités de reversement. Le stock ne sera jamais affiché au revendeur.</p>
    <button class="availability-cart-cta" disabled aria-disabled="true">Envoi sécurisé bientôt disponible</button>
    <a class="availability-back" href="#/livraison">Modifier les informations</a>`);
};
