import { S, sb, routes, handlers, persist, go, render, toast, once, resetOrder } from './core.js?v=20261221h';
import { esc, fcfa, uuid } from './lib.js?v=20261221h';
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
  if (c.reseller_delivery !== 'offstep' && c.collection_mode === 'cod') c.collection_mode = 'collected';
  let couriers = [];
  if (c.reseller_delivery === 'offstep') {
    const result = await sb.from('couriers').select('id,name').eq('active', true).order('name');
    if (result.error) throw result.error;
    couriers = result.data || [];
    if (!c.courier_id && couriers.length === 1) c.courier_id = couriers[0].id;
  }
  return shell(1, 'Comment la commande sera-t-elle remise ?', `
    <p class="availability-checkout-intro">Choisis qui remettra les chaussures au client final.</p>
    <div class="availability-choice-list">${modes.map(([k,t,d]) => choice('reseller_delivery',k,c.reseller_delivery===k,t,d)).join('')}</div>
    ${c.reseller_delivery==='offstep' ? `<div class="availability-checkout-section"><h2>Livreur OFFSTEP</h2>
      <div class="availability-choice-list">${couriers.map(k => choice('courier_id',String(k.id),Number(c.courier_id)===Number(k.id),esc(k.name),'Livraison organisée par OFFSTEP')).join('') || '<p class="availability-checkout-note">Aucun livreur OFFSTEP actif. Contacte OFFSTEP avant de valider.</p>'}</div>
    </div>` : ''}
    <div class="availability-checkout-section"><h2>Qui encaisse le client final ?</h2>
      <div class="availability-choice-list">${payments.filter(([k]) => k !== 'cod' || c.reseller_delivery === 'offstep').map(([k,t,d]) => choice('collection_mode',k,c.collection_mode===k,t,d)).join('')}</div>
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
  if (!String(c.final_customer_name||'').trim()) throw new Error('Renseigne le nom du client final.');
  if (c.reseller_delivery==='offstep' && !c.courier_id) throw new Error('Sélectionne un livreur OFFSTEP.');
  if (c.reseller_delivery==='reseller' && (!String(c.reseller_courier_name||'').trim() || !String(c.reseller_courier_phone||'').trim())) throw new Error('Renseigne le nom et le téléphone de ton livreur.');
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
    <button class="availability-cart-cta" data-act="submitResellerOrder">Envoyer la demande à OFFSTEP</button>
    <a class="availability-back" href="#/livraison">Modifier les informations</a>`);
};


handlers.submitResellerOrder = () => once('reseller-order', async () => {
  const gate = await requireReseller();
  if (gate) throw new Error('Connexion revendeur requise.');
  const c = S.checkout;
  if (!S.cart.items.length) throw new Error('Ton panier est vide.');
  if (!c.token) c.token = uuid();
  const payload = {
    token: c.token,
    reseller_delivery: c.reseller_delivery,
    collection_mode: c.collection_mode,
    courier_id: c.reseller_delivery === 'offstep' ? c.courier_id : null,
    final_customer_name: c.final_customer_name,
    final_customer_phone: c.final_customer_phone,
    final_customer_area: c.final_customer_area,
    final_customer_address: c.final_customer_address || null,
    delivery_note: c.delivery_note || null,
    reseller_courier_name: c.reseller_courier_name || null,
    reseller_courier_phone: c.reseller_courier_phone || null,
    items: S.cart.items.map(item => ({
      model_id: item.modelId,
      color: item.color,
      requested_size: item.requestedSize || item.size,
      qty: item.qty
    }))
  };
  const { data, error } = await sb.rpc('place_reseller_order_once', { p: payload });
  if (error) throw error;
  resetOrder();
  toast('Demande enregistrée : ' + (data.number || 'commande'));
  go('/confirmation/' + data.id);
});
