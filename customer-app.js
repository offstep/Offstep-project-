import { sb, S, routes, handlers, persist, go, render, toast, view } from './core.js?v=20261221h';
import { esc, fcfa, label, fmtDate, cartTotals } from './lib.js?v=20261221h';
import { showLogin, startSession } from './auth.js?v=20261231c';
import { orderBundle, momoPanel } from './checkout.js?v=20261221h';

const catalog = () => S.publicCatalogue || { models: [], photos: [] };
async function ensurePublicCatalogue() {
  if (S.publicCatalogue) return S.publicCatalogue;
  const { data, error } = await sb.rpc('offstep_public_catalogue');
  if (error) throw error;
  S.publicCatalogue = {
    models: Array.isArray(data?.models) ? data.models : [],
    photos: Array.isArray(data?.photos) ? data.photos : [],
  };
  return S.publicCatalogue;
}
const modelFor = (id) => catalog().models.find((m) => Number(m.id) === Number(id));
const photoFor = (id) => catalog().photos.filter((p) => Number(p.model_id) === Number(id)).sort((a,b)=>(a.position||0)-(b.position||0))[0];
const cartQty = () => S.cart.items.reduce((n, x) => n + Math.max(0, Number(x.qty) || 0), 0);
function updateCartBadge() {
  const el = document.getElementById('cartCount');
  if (el) { el.textContent = cartQty(); el.hidden = cartQty() === 0; }
}
function photoHtml(modelId) {
  const p = photoFor(modelId);
  return p && /^https?:\/\//i.test(p.url || '') ? `<img src="${esc(p.url)}" alt="" loading="lazy">` : '<div class="availability-no-photo">OFFSTEP</div>';
}
function cartTotalsNow() { return cartTotals(S.cart, S.settings, 0); }

async function ensureCustomer() {
  const { data, error } = await sb.auth.getSession();
  if (error) throw error;
  if (!data.session) {
    S.session = null;
    S.profile = null;
    localStorage.setItem('offstep.afterAuth', location.hash || '#/panier');
    showLogin();
    return 'login';
  }
  S.session = data.session;
  if (!S.profile) {
    const ok = await startSession();
    if (!ok) return 'blocked';
  }
  if (!S.profile || S.profile.role !== 'revendeur') return 'blocked';
  if (!S.profile.profile_completed_at) { S.pendingRoute = (location.hash.replace(/^#/, '') || '/compte') === '/profil' ? '/compte' : (location.hash.replace(/^#/, '') || '/compte'); return 'profile'; }
  return 'ok';
}
function profileMarkup() {
  const p = S.profile || {};
  const back = p.profile_completed_at ? '<a class="availability-back" href="#/compte">← Retour au compte</a>' : '<a class="availability-back" href="#/panier">← Retour au panier</a>';
  S.profileEdit = S.profileEdit || {
    last_name: p.last_name || '',
    first_name: p.first_name || '',
    phone: p.phone || '',
  };
  return `<section class="availability-cart-page">
    ${back}
    <div class="availability-eyebrow">COMPTE CLIENT OFFSTEP</div>
    <h1 style="font-size:clamp(32px,6vw,52px);letter-spacing:-.05em">Tes informations</h1>
    <p style="color:var(--off-muted);line-height:1.6">Complète tes coordonnées pour sécuriser ta commande et permettre à OFFSTEP de te contacter.</p>
    <div class="availability-cart-summary">
      <label class="availability-filter-label" for="clientFirst">Prénom</label>
      <input class="availability-search" id="clientFirst" value="${esc(S.profileEdit.first_name)}" data-bind="profileEdit.first_name" autocomplete="given-name">
      <label class="availability-filter-label" for="clientLast" style="margin-top:14px">Nom</label>
      <input class="availability-search" id="clientLast" value="${esc(S.profileEdit.last_name)}" data-bind="profileEdit.last_name" autocomplete="family-name">
      <label class="availability-filter-label" for="clientPhone" style="margin-top:14px">Téléphone</label>
      <input class="availability-search" id="clientPhone" type="tel" value="${esc(S.profileEdit.phone)}" data-bind="profileEdit.phone" autocomplete="tel">
      <button class="availability-cart-cta" data-act="saveCustomerProfile">Enregistrer mes informations</button>
    </div>
  </section>`;
}
async function protectedPage(fn) {
  const state = await ensureCustomer();
  if (state === 'ok') return fn();
  if (state === 'profile') return profileMarkup();
  return view().innerHTML || '<div class="availability-cart-page">Connexion requise.</div>';
}

routes.panier = async () => {
  await ensurePublicCatalogue();
  updateCartBadge();
  if (!S.cart.items.length) return `<section class="availability-cart-page">
    <a class="availability-back" href="#/catalogue">← Retour au catalogue</a>
    <div class="availability-eyebrow">OFFSTEP · DEMANDE</div><h1 style="font-size:clamp(34px,6vw,56px);letter-spacing:-.05em">Ma sélection</h1>
    <div class="availability-empty"><strong>Aucun article sélectionné.</strong><p>Choisis des modèles dans le catalogue pour préparer ta demande.</p><a class="availability-cart-cta" href="#/catalogue">Explorer le catalogue</a></div>
  </section>`;
  const rows = S.cart.items.map((item, index) => {
    const model = modelFor(item.modelId);
    const name = model?.name || item.name || 'Chaussure';
    const price = Number(model?.price_fcfa || item.price || 0);
    const photo = photoFor(item.modelId);
    const photoHtml = photo && /^https?:\/\//i.test(photo.url || '') ? `<img src="${esc(photo.url)}" alt="" loading="lazy">` : '<div class="availability-no-photo">OFFSTEP</div>';
    return `<article class="availability-cart-item">
      ${photoHtml}
      <div class="availability-cart-item-main">
        <strong>${esc(name)}</strong>
        <small>${esc(item.color || 'Couleur à confirmer')} · Pointure souhaitée ${esc(item.requestedSize || item.size || '')}</small>
        <small>${price > 0 ? fcfa(price) : 'Prix à confirmer'} · ${Number(item.qty)} paire(s)</small>
        <div class="availability-cart-actions">
          <button data-act="cartDec" data-i="${index}" aria-label="Diminuer">−</button><b>${item.qty}</b><button data-act="cartInc" data-i="${index}" aria-label="Augmenter">+</button>
          <button class="availability-cart-remove" data-act="cartRemove" data-i="${index}">Retirer</button>
        </div>
      </div><b>${price > 0 ? fcfa(price * Number(item.qty)) : '—'}</b>
    </article>`;
  }).join('');
  const subtotal = S.cart.items.reduce((sum, item) => {
    const model = modelFor(item.modelId);
    return sum + Math.max(0, Number(model?.price_fcfa || item.price || 0)) * Math.max(1, Number(item.qty) || 1);
  }, 0);
  return `<section class="availability-cart-page">
    <a class="availability-back" href="#/catalogue">← Continuer la sélection</a>
    <div class="availability-eyebrow">OFFSTEP · DEMANDE REVENDEUR</div><h1 style="font-size:clamp(34px,6vw,56px);letter-spacing:-.05em">Ma sélection</h1>
    <p style="color:var(--off-muted);line-height:1.6">Vérifie les modèles, les couleurs et les pointures souhaitées avant de poursuivre.</p>
    <div style="display:grid;gap:12px;margin-top:20px">${rows}</div>
    <div class="availability-cart-summary">
      <div style="display:flex;justify-content:space-between;gap:10px"><span>Sous-total indicatif</span><b>${subtotal > 0 ? fcfa(subtotal) : 'À confirmer'}</b></div>
      <small style="display:block;margin-top:10px;color:var(--off-muted)">La disponibilité et les éventuelles substitutions sont vérifiées en privé par OFFSTEP. Aucune information de stock n'est communiquée dans cet espace.</small>
      <button class="availability-cart-cta" data-act="startCustomerCheckout">Continuer vers la commande</button>
    </div>
  </section>`;
};
handlers.cartInc = async (el) => {
  const item = S.cart.items[Number(el.dataset.i)];
  if (!item) return;
  item.qty = Math.min(99, Math.max(1, Number(item.qty) + 1));
  persist(); await render(true); updateCartBadge();
};
handlers.cartDec = async (el) => {
  const i = Number(el.dataset.i), item = S.cart.items[i];
  if (!item) return;
  item.qty--;
  if (item.qty <= 0) S.cart.items.splice(i, 1);
  persist(); await render(true); updateCartBadge();
};
handlers.cartRemove = async (el) => {
  S.cart.items.splice(Number(el.dataset.i), 1); persist(); await render(true); updateCartBadge();
};
handlers.startCustomerCheckout = () => { S.checkout.token = null; go('/livraison'); };

for (const name of ['livraison', 'paiement', 'confirmation']) {
  const original = routes[name];
  if (!original) continue;
  routes[name] = async (...args) => {
    if (S.cart.items.some((item) => !item.variantId)) {
      return `<section class="availability-cart-page">
        <a class="availability-back" href="#/panier">← Retour à ma sélection</a>
        <div class="availability-eyebrow">OFFSTEP · COMMANDE REVENDEUR</div>
        <h1 style="font-size:clamp(32px,6vw,48px);letter-spacing:-.05em">Finalisation en préparation</h1>
        <p style="color:var(--off-muted);line-height:1.6">Le nouveau parcours de commande vérifie les demandes auprès du système OFFSTEP sans exposer le stock interne. Il sera activé lorsque les règles de substitution et les options de livraison seront raccordées.</p>
        <a class="availability-cart-cta" href="#/catalogue">Retourner au catalogue</a>
      </section>`;
    }
    return protectedPage(() => original(...args));
  };
}

routes.commandes = () => protectedPage(async () => {
  await ensurePublicCatalogue();
  const [orders, items] = await Promise.all([
    sb.from('my_orders').select('*').order('created_at', { ascending: false }),
    sb.from('my_order_items').select('*'),
  ]);
  if (orders.error) throw orders.error;
  const lines = items.data || [];
  return `<section class="availability-cart-page">
    <a class="availability-back" href="#/catalogue">← Catalogue</a>
    <div class="availability-eyebrow">ESPACE CLIENT</div><h1 style="font-size:clamp(34px,6vw,56px);letter-spacing:-.05em">Mes commandes</h1>
    ${(orders.data || []).map((o) => {
      const mine = lines.filter((x) => Number(x.order_id) === Number(o.id));
      const first = mine[0], v = first && variantFor(first.variant_id), m = v && modelFor(v.model_id);
      return `<a class="availability-cart-summary" href="#/commande/${o.id}" style="display:block;text-decoration:none;margin-top:12px">
        <div style="display:flex;justify-content:space-between;gap:10px"><b>N° ${esc(o.number)}</b><small>${esc(fmtDate(o.created_at))}</small></div>
        <div style="margin-top:9px;font-weight:600">${esc(m?.name || 'Commande')}${v ? ' · ' + esc(v.color) + ' · ' + v.size : ''}${mine.length > 1 ? ' +' + (mine.length - 1) + ' article(s)' : ''}</div>
        <div style="display:flex;justify-content:space-between;gap:10px;margin-top:12px"><span>${esc(label('commande',o.status))} · ${esc(label('livraison',o.delivery_status))}</span><b>${fcfa(o.total)}</b></div>
      </a>`;
    }).join('') || '<div class="availability-empty" style="margin-top:18px">Aucune commande pour le moment.</div>'}
  </section>`;
});

routes.commande = (id) => protectedPage(async () => {
  await ensurePublicCatalogue();
  const b = await orderBundle(Number(id));
  const { order, items, pay, courier } = b;
  const lines = items.map((i) => {
    const v = variantFor(i.variant_id), m = v && modelFor(v.model_id);
    return `<div style="display:flex;justify-content:space-between;gap:12px;padding:12px 0;border-bottom:1px solid var(--off-line)"><span>${esc(m?.name || 'Article')} · ${esc(v?.color || '')} · ${esc(v?.size || '')}</span><b>× ${i.qty}</b></div>`;
  }).join('');
  const cancellable = ['a_preparer','prete','en_attente_retrait'].includes(order.delivery_status) && !['annulee','refusee','terminee'].includes(order.status);
  return `<section class="availability-cart-page">
    <a class="availability-back" href="#/commandes">← Mes commandes</a>
    <div class="availability-eyebrow">SUIVI DE COMMANDE</div><h1 style="font-size:clamp(32px,6vw,48px);letter-spacing:-.05em">N° ${esc(order.number)}</h1>
    <div class="availability-cart-summary" style="margin-top:18px">
      <div style="display:flex;gap:8px;flex-wrap:wrap"><span class="availability-chip active">${esc(label('commande',order.status))}</span><span class="availability-chip">${esc(label('livraison',order.delivery_status))}</span><span class="availability-chip">${esc(label('paiement',order.payment_status))}</span></div>
      <h3>Articles</h3>${lines || '<p>Aucun article.</p>'}
      <div style="display:flex;justify-content:space-between;padding-top:14px"><span>Total</span><b>${fcfa(order.total)}</b></div>
      <div style="display:flex;justify-content:space-between;margin-top:8px"><span>Point de vente</span><b>OFFSTEP</b></div>
      <div style="display:flex;justify-content:space-between;margin-top:8px"><span>Mode de retrait</span><b>${esc(label('mode',order.delivery_mode))}</b></div>
      ${order.quartier ? `<div style="display:flex;justify-content:space-between;margin-top:8px"><span>Quartier</span><b>${esc(order.quartier)}</b></div>` : ''}
      ${courier ? `<div style="display:flex;justify-content:space-between;margin-top:8px"><span>Livreur</span><b>${esc(courier.name)}</b></div>` : ''}
    </div>
    ${pay && pay.method === 'momo' && pay.status === 'en_attente' && order.status === 'recue' ? `<div style="margin-top:14px">${momoPanel(order.total)}<button class="availability-cart-cta" style="margin-top:10px" data-act="sendProof" data-pay="${pay.id}" data-order="${order.id}">Envoyer la capture</button></div>` : ''}
    ${courier ? `<button class="availability-cart-cta" style="margin-top:12px" data-act="writeCourier" data-order="${order.id}" data-courier="${courier.id}">Contacter le livreur</button>` : ''}
    ${cancellable ? `<button class="availability-cart-cta" style="margin-top:12px;background:#fff;color:var(--off-red);border:1px solid var(--off-red)" data-act="cancelCustomerOrder" data-order="${order.id}">Annuler la commande</button>` : ''}
  </section>`;
});
handlers.cancelCustomerOrder = (el) => {
  if (!confirm('Annuler cette commande ?')) return;
  return sb.rpc('cancel_order', { p_order: Number(el.dataset.order), p_reason: 'client' }).then(({ error }) => {
    if (error) throw error;
    toast('Commande annulée');
    render(true);
  });
};

routes.compte = () => protectedPage(async () => {
  const p = S.profile || {};
  const item = (href, title, subtitle = '') => `<a href="${href}" class="availability-account-row" style="display:flex;align-items:center;justify-content:space-between;gap:14px;padding:16px 0;border-top:1px solid var(--off-line);color:var(--off-ink);text-decoration:none"><span><strong style="display:block;font-size:15px">${title}</strong>${subtitle ? `<small style="display:block;margin-top:4px;color:var(--off-muted)">${subtitle}</small>` : ''}</span><span aria-hidden="true" style="font-size:22px;color:var(--off-muted)">→</span></a>`;
  return `<section class="availability-cart-page">
    <div class="availability-eyebrow">ESPACE REVENDEUR OFFSTEP</div>
    <h1 style="font-size:clamp(34px,6vw,56px);letter-spacing:-.05em">Mon compte</h1>
    <div class="availability-cart-summary" style="margin-top:18px">
      <strong style="font-size:20px">${esc(p.name || [p.first_name,p.last_name].filter(Boolean).join(' ') || 'Compte revendeur')}</strong>
      <p style="color:var(--off-muted);line-height:1.6;margin-bottom:8px">${esc(p.email || '')}${p.phone ? `<br>${esc(p.phone)}` : ''}</p>
      ${item('#/profil','Mes informations','Consulter et modifier mes coordonnées')}
      ${item('#/commandes','Mes commandes','Suivre vos commandes')}
      ${item('#/lieux-remise','Lieux de remise','Consulter les informations de retrait')}
      ${item('#/notifications','Notifications','Vos alertes et mises à jour')}
      ${item('#/aide','Aide','Contacter l’équipe OFFSTEP')}
      ${S.session ? '<button class="availability-cart-cta" data-act="logout" style="margin-top:16px;background:#fff;color:var(--off-red);border:1px solid var(--off-line)">Se déconnecter</button>' : ''}
    </div>
  </section>`;
});

routes['lieux-remise'] = () => protectedPage(async () => {
  const { data, error } = await sb.from('public_settings').select('value').eq('key','pickup_location').maybeSingle();
  if (error) throw error;
  const place = data?.value;
  const configured = typeof place === 'string' ? place.trim() : (place && typeof place === 'object' ? [place.name,place.address,place.hours].filter(Boolean).join(' · ') : '');
  return `<section class="availability-cart-page">
    <a class="availability-back" href="#/compte">← Mon compte</a>
    <div class="availability-eyebrow">RETRAIT OFFSTEP</div><h1 style="font-size:clamp(32px,6vw,48px);letter-spacing:-.05em">Lieux de remise</h1>
    <div class="availability-cart-summary" style="margin-top:18px">
      ${configured ? `<strong>Point de retrait OFFSTEP</strong><p style="line-height:1.6;color:var(--off-muted);margin-top:8px">${esc(configured)}</p>` : '<strong>Aucun lieu de remise renseigné</strong><p style="line-height:1.6;color:var(--off-muted);margin-top:8px">Le point de retrait unique OFFSTEP n’a pas encore d’adresse ni d’horaires publiés dans les paramètres. Nous ne voulons pas afficher une adresse approximative.</p>'}
    </div>
  </section>`;
});

routes.aide = () => protectedPage(async () => {
  const { data, error } = await sb.from('staff_contacts').select('id,name,phone').eq('active',true).order('name');
  if (error) throw error;
  const contacts = (data || []).filter(x => x.name && x.phone);
  return `<section class="availability-cart-page">
    <a class="availability-back" href="#/compte">← Mon compte</a>
    <div class="availability-eyebrow">ASSISTANCE OFFSTEP</div><h1 style="font-size:clamp(32px,6vw,48px);letter-spacing:-.05em">Aide</h1>
    <p style="color:var(--off-muted);line-height:1.6">Pour une question sur votre compte ou une commande, contactez l’équipe OFFSTEP.</p>
    <div style="display:grid;gap:10px;margin-top:18px">
      ${contacts.map(x => { const digits = String(x.phone).replace(/\\D/g,''); return `<div class="availability-cart-summary"><strong>${esc(x.name)}</strong><p style="margin:6px 0 12px;color:var(--off-muted)">${esc(x.phone)}</p><a class="availability-cart-cta" href="https://wa.me/${digits}" target="_blank" rel="noopener">Contacter sur WhatsApp</a></div>`; }).join('') || '<div class="availability-empty">Aucun contact d’assistance n’est actuellement publié.</div>'}
    </div>
  </section>`;
});

routes.profil = () => { S.pendingRoute = '/compte'; return protectedPage(async () => profileMarkup()); };
handlers.saveCustomerProfile = async () => {
  const p = S.profileEdit || {};
  const nom = String(p.last_name || '').trim(), prenom = String(p.first_name || '').trim(), phone = String(p.phone || '').trim();
  if (!nom || !prenom || !phone) throw new Error('Renseigne ton prénom, ton nom et ton téléphone.');
  const { error } = await sb.rpc('complete_profile', { p_nom: nom, p_prenom: prenom, p_phone: phone });
  if (error) throw error;
  const { data, error: readError } = await sb.from('profiles').select('*').eq('auth_user_id', S.session.user.id).single();
  if (readError) throw readError;
  S.profile = data; S.profileEdit = null;
  toast('Informations enregistrées');
  go(S.pendingRoute || '/compte');
};
