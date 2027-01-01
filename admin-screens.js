import { sb, S, routes, handlers, go, render, toast, once, copyText, NAVCONF, hex } from './core.js';
import { esc, fcfa, label, fmtDate, parseStockBlock, planImport, strip, brandKey, uniqueBrands, BRANDS, sortPhotos, phFill, isKnownColor } from './lib.js';
NAVCONF.group.import = 'plus';
NAVCONF.group.couleurs = 'plus';
NAVCONF.group.vitrine = 'plus';
NAVCONF.group.categories = 'plus';
NAVCONF.group.inscriptions = 'plus';
import './icons3d.js';
import { autoClassifyQuiet } from './admin-categories.js';
import { splitSection, setSplitVars } from './admin-split.js';
import './admin-vitrine.js';
import './notifications.js';
import { orderVisuals } from './admin-order-visuals.js';
import { loadUnpaidProductsTotal } from './admin-unpaid-products.js';
import { shrinkBoth as shrink } from './img-shrink.js';

const must = (r) => { if (r.error) throw r.error; return r.data; };
const tag = (kind, v) => `<span class="tag ${['paye', 'livree', 'terminee', 'confirmee'].includes(v) ? 'dark' : ''}">${esc(label(kind, v))}</span>`;
const back = (to) => `<a href="#/${to}" aria-label="Retour" style="display:inline-block;font-size:28px;min-height:44px">‹</a>`;
const title = (t, sub = '') => `<h1 class="h1" style="font-size:32px;margin-top:8px">${t}</h1>${sub ? `<div class="mono" style="margin-top:10px">${esc(sub)}</div>` : ''}`;
const kpi = (l, v, s = '', href = '') => `<${href ? `a href="${href}"` : 'div'} class="glass" style="padding:16px;display:block"><div class="mono" style="font-size:9px;letter-spacing:1.2px">${l}</div><div style="font-size:30px;font-weight:600;letter-spacing:-1px;margin-top:8px">${v}</div><div style="font-size:12px;color:#667085;margin-top:2px">${s}</div></${href ? 'a' : 'div'}>`;
const count = async (table, f) => { let q = sb.from(table).select('id', { count: 'exact', head: true }); if (f) q = f(q); const r = await q; return r.count || 0; };
const names = async (ids) => {
  ids = [...new Set(ids.filter(Boolean))];
  if (!ids.length) return {};
  const { data } = await sb.from('profiles').select('id,name,phone').in('id', ids);
  return Object.fromEntries((data || []).map((p) => [p.id, p]));
};


// ───────── Comptes revendeurs : inscription automatique, blocage manuel
routes.revendeurs = async () => {
  const rows = must(await sb.from('profiles')
    .select('id,name,first_name,last_name,email,phone,active,created_at')
    .eq('role', 'revendeur')
    .order('created_at', { ascending: false })
    .limit(500));
  const activeCount = rows.filter((p) => p.active).length;
  const card = (p) => {
    const name = p.name || [p.first_name, p.last_name].filter(Boolean).join(' ') || 'Revendeur';
    return `<div class="glass" style="padding:15px 16px;margin-top:10px">
      <div class="row" style="gap:10px;align-items:flex-start">
        <span style="min-width:0;flex:1"><b style="font-size:16px">${esc(name)}</b>
          <span class="mono" style="display:block;margin-top:5px;overflow-wrap:anywhere">${esc(p.email || 'E-mail non renseigné')}</span>
          ${p.phone ? `<span class="mono" style="display:block;margin-top:3px">${esc(p.phone)}</span>` : ''}
          <span class="mono" style="display:block;margin-top:5px">Inscrit le ${esc(fmtDate(p.created_at))}</span>
        </span>
        <span class="tag ${p.active ? 'dark' : ''}">${p.active ? 'Actif' : 'Bloqué'}</span>
      </div>
      <button class="chip" style="margin-top:12px" data-act="resellerToggle" data-id="${esc(p.id)}" data-active="${p.active}">
        ${p.active ? 'Bloquer ce compte' : 'Réactiver ce compte'}
      </button>
    </div>`;
  };
  return `<div class="pad">${back('plus')}${title('Comptes<br>revendeurs', `${activeCount} actif(s) · ${rows.length - activeCount} bloqué(s)`)}
    <div class="glass" style="padding:14px 16px;margin-top:14px;font-size:13px;line-height:1.5;color:#4A5160">
      Toute nouvelle inscription est automatiquement approuvée comme compte revendeur. Depuis cet écran, vous pouvez suspendre ou rétablir l’accès à tout moment.
    </div>
    ${rows.map(card).join('') || '<div class="glass" style="padding:18px;margin-top:12px">Aucun compte revendeur pour le moment.</div>'}
  </div>`;
};
handlers.resellerToggle = (el) => once('reseller', async () => {
  const active = el.dataset.active !== 'true';
  must(await sb.rpc('admin_set_reseller_active', { p_profile_id: el.dataset.id, p_active: active }));
  toast(active ? 'Compte revendeur réactivé' : 'Compte revendeur bloqué');
  render(true);
});

// ───────── Accueil
routes.accueil = async () => {
  const day = new Date(); day.setHours(0, 0, 0, 0);
  const [pay, rev, prep, today, unpaidProducts] = await Promise.all([
    count('payments', (q) => q.eq('status', 'a_verifier')),
    count('orders', (q) => q.eq('needs_review', true).neq('status', 'annulee')),
    count('orders', (q) => q.eq('delivery_status', 'a_preparer').not('status', 'in', '(annulee,refusee)')),
    count('orders', (q) => q.gte('created_at', day.toISOString())),
    loadUnpaidProductsTotal(),
  ]);
  S.badgePay = pay;

  return `<div class="pad">${title('Tableau<br>de bord', 'Mis à jour en direct')}
    <div class="grid2" style="margin-top:18px">${kpi('Paiements à vérifier', pay, 'Captures en attente', '#/paiements')}${kpi('Commandes du jour', today, 'Stock unique OFFSTEP', '#/commandes')}${kpi('À préparer', prep, 'Prêtes à sortir', '#/commandes')}${kpi('Produits impayés', fcfa(unpaidProducts), 'À régler à OFFSTEP', '#/produitsimpayes')}</div>
    <div class="sec">À traiter</div>
    <div class="glass" style="padding:0 18px">
      <a class="row" style="min-height:64px" href="#/paiements"><span><span class="t1">Paiements à vérifier</span><span class="t2">Captures Mobile Money</span></span><span class="tag dark">${pay}</span></a>
      <a class="row" style="min-height:64px;border-top:1px solid rgba(10,12,20,.07)" href="#/commandes" data-act="filterReview"><span><span class="t1">Commandes à vérifier</span><span class="t2">Vente passée avec un stock insuffisant</span></span><span class="tag dark">${rev}</span></a>
      <a class="row" style="min-height:64px;border-top:1px solid rgba(10,12,20,.07)" href="#/produitsimpayes"><span><span class="t1">Produits impayés</span><span class="t2">Montant des produits restant à régler à OFFSTEP</span></span><span class="tag dark">${fcfa(unpaidProducts)}</span></a></div></div>`;
};
handlers.filterReview = () => { S.af = 'review'; };

// ───────── Paiements
routes.paiements = async () => {
  const rows = must(await sb.from('payments').select('*, orders(number,total,reseller_id), subscriptions(reseller_id,plan)').eq('status', 'a_verifier').order('id'));
  const who = await names(rows.map((r) => (r.orders || r.subscriptions || {}).reseller_id));
  S.badgePay = rows.length;
  return `<div class="pad">${title('Paiements<br>à vérifier', rows.length + ' en attente')}
    <div class="stack" style="margin-top:16px">${rows.map((r) => { const o = r.orders || r.subscriptions || {}; const w = who[o.reseller_id] || {}; return `<a class="glass" style="padding:16px;display:block" href="#/paiement/${r.id}"><div class="row"><b>${r.kind === 'order' ? 'N° ' + esc(r.orders.number) : 'Abonnement'}</b><span class="mono">${esc(fmtDate(r.created_at))}</span></div><div style="font-size:13px;color:#667085;margin-top:4px">${esc(w.name || 'Revendeur')} · ${fcfa(r.amount_expected)}</div></a>`; }).join('') || '<div class="glass" style="padding:18px">Aucun paiement à vérifier.</div>'}</div></div>`;
};
const CHECKS = [['date_heure', 'Date et heure visibles'], ['montant', 'Montant conforme'], ['numero', 'Numéro destinataire correct'], ['reference', 'Référence de transaction notée (facultatif)']];
routes.paiement = async (id) => {
  id = Number(id);
  const p = must(await sb.from('payments').select('*, orders(number,total,reseller_id), subscriptions(reseller_id,plan)').eq('id', id).single());
  if (!S.checks || S.checks.id !== id) S.checks = { id, date_heure: false, montant: false, numero: false, reference: false };
  let url = '';
  if (p.proof_url) { const s = await sb.storage.from('preuves').createSignedUrl(p.proof_url, 900); url = (s.data || {}).signedUrl || ''; }
  const rid = (p.orders || p.subscriptions || {}).reseller_id;
  const w = (await names([rid]))[rid] || {};
  const ready = S.checks.date_heure && S.checks.montant && S.checks.numero;
  return `<div class="pad">${back('paiements')}<div class="mono">${p.kind === 'order' ? 'Commande' : 'Abonnement'}</div><h1 class="h1" style="font-size:30px;margin-top:6px">${p.kind === 'order' ? 'N° ' + esc(p.orders.number) : esc(label('mode', 'x') && 'Abonnement')}</h1>
    <div style="font-size:13px;color:#667085;margin-top:6px">${esc(w.name || '')} ${esc(w.phone || '')}</div>
    <div class="ph" style="margin-top:14px;min-height:220px;border-radius:20px">${url ? `<a href="${esc(url)}" target="_blank" rel="noopener"><img src="${esc(url)}" alt="Capture du paiement" style="max-height:420px;width:100%;object-fit:contain"></a>` : 'Aucune capture'}</div>
    <div class="kv" style="margin-top:12px"><span>Montant attendu</span><b>${fcfa(p.amount_expected)}</b></div>
    <div class="mono" style="margin:14px 0 6px">Contrôles</div>
    <div class="stack">${CHECKS.map(([k, l]) => `<button class="opt" style="min-height:56px" role="checkbox" aria-checked="${S.checks[k]}" data-act="toggleCheck" data-k="${k}"><span class="t1">${l}</span><span class="rad"><span class="dot"></span></span></button>`).join('')}</div>
    <div class="row" style="gap:10px;margin-top:16px"><button class="btn2" style="flex:1" data-act="reviewNo" data-id="${p.id}">Refuser</button><button class="btn" style="flex:1.4" data-act="reviewOk" data-id="${p.id}" ${ready ? '' : 'disabled'}>Valider</button></div></div>`;
};
handlers.toggleCheck = (el) => { S.checks[el.dataset.k] = !S.checks[el.dataset.k]; render(true); };
handlers.reviewOk = (el) => once('review', async () => {
  const { id: _i, ...checks } = S.checks;
  must(await sb.rpc('review_payment', { p_payment: Number(el.dataset.id), p_decision: 'valide', p_checks: checks, p_reason: null }));
  toast('Paiement validé'); go('/paiements');
});
handlers.reviewNo = (el) => once('review', async () => {
  const reason = prompt('Motif du refus ? (ex : date et heure absentes)');
  if (reason === null) return;
  const { id: _i, ...checks } = S.checks;
  must(await sb.rpc('review_payment', { p_payment: Number(el.dataset.id), p_decision: 'refuse', p_checks: checks, p_reason: reason || null }));
  toast('Paiement refusé : commande annulée et stock rendu'); go('/paiements');
});

// ───────── Commandes
const AF = { prep: 'À préparer', review: 'À vérifier', open: 'En cours', all: 'Toutes' };
S.af = S.af || 'prep';
routes.commandes = async () => {
  let q = sb.from('orders').select('*').order('id', { ascending: false }).limit(100);
  if (S.af === 'prep') q = q.eq('delivery_status', 'a_preparer').not('status', 'in', '(annulee,refusee)');
  if (S.af === 'review') q = q.eq('needs_review', true);
  if (S.af === 'open') q = q.in('status', ['recue', 'confirmee']);
  const rows = await q.then(must);
  const who = await names(rows.map((r) => r.reseller_id));
  return `<div class="pad">${title('Commandes')}
    <div class="chips" style="margin-top:14px">${Object.entries(AF).map(([k, l]) => `<button class="chip" aria-pressed="${S.af === k}" data-act="setAf" data-v="${k}">${l}</button>`).join('')}</div>
    ${rows.map((r) => `<a class="glass" style="display:block;padding:16px;margin-top:12px" href="#/commande/${r.id}"><div class="row"><b>N° ${esc(r.number)} · ${esc((who[r.reseller_id] || {}).name || '')}</b><span class="mono">${esc(fmtDate(r.created_at))}</span></div><div style="font-size:13px;color:#667085;margin-top:4px">${esc(label('mode', r.delivery_mode))} · OFFSTEP · ${fcfa(r.total)}</div><div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px">${tag('commande', r.status)}${tag('livraison', r.delivery_status)}${tag('paiement', r.payment_status)}${r.needs_review ? '<span class="tag dark">À vérifier</span>' : ''}</div></a>`).join('') || '<div class="glass" style="padding:18px;margin-top:14px">Aucune commande.</div>'}</div>`;
};
handlers.setAf = (el) => { S.af = el.dataset.v; render(true); };

const DELIV = ['a_preparer', 'prete', 'en_attente_retrait', 'en_cours', 'livree', 'echouee', 'retour_en_cours'];
routes.commande = async (id) => {
  id = Number(id);
  const o = must(await sb.from('orders').select('*').eq('id', id).single());
  const [items, opts, pays, cols, bs] = await Promise.all([
    sb.from('order_items').select('*').eq('order_id', id).then(must),
    sb.from('order_options').select('*').eq('order_id', id).then(must),
    sb.from('payments').select('*').eq('order_id', id).then(must),
    sb.from('courier_collections').select('*').eq('order_id', id).then(must),
  ]);
  const vids = [...new Set(items.flatMap((i) => [i.variant_requested, i.variant_assigned]).filter(Boolean))];
  const vs = vids.length ? must(await sb.from('variants').select('*').in('id', vids)) : [];
  const ms = vs.length ? must(await sb.from('models').select('id,name').in('id', [...new Set(vs.map((v) => v.model_id))])) : [];
  const vname = (vid) => { const v = vs.find((x) => x.id === vid); const m = v && ms.find((x) => x.id === v.model_id); return m ? `${m.name} · ${v.color} · ${v.size}` : '—'; };
  const w = (await names([o.reseller_id]))[o.reseller_id] || {};
  const pay = pays[0], col = cols[0];
  const vis = await orderVisuals({ o, w, items, opts, vs, ms, pays, bn: 'OFFSTEP', vname });
  const cancellable = ['a_preparer', 'prete', 'en_attente_retrait'].includes(o.delivery_status) && !['annulee', 'refusee', 'terminee'].includes(o.status);
  const act = (a, text, cls = 'btn2') => `<button class="${cls}" data-act="${a}" data-order="${o.id}">${text}</button>`;
  return `<div class="pad">${back('commandes')}<div class="mono">Commande</div><h1 class="h1" style="font-size:30px;margin-top:6px">N° ${esc(o.number)}</h1>
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:12px">${tag('commande', o.status)}${tag('livraison', o.delivery_status)}${tag('paiement', o.payment_status)}${o.needs_review ? '<span class="tag dark">À vérifier</span>' : ''}</div>
    ${vis}
    <div class="sec">Articles</div>
    <div class="glass" style="padding:6px 18px">${items.map((i) => `<div class="kv"><span>Demandé : ${esc(vname(i.variant_requested))}${i.substituted ? `<br><b>À sortir : ${esc(vname(i.variant_assigned))}</b> <span class="tag dark">Remplacement</span>` : ''}</span><b>× ${i.qty}</b></div>`).join('')}${opts.map((x) => `<div class="kv"><span>${esc(x.kind)} ${esc(x.color || '')} ${esc(x.subtype || '')}</span><b>× ${x.qty}</b></div>`).join('')}<div class="kv"><span>Carton</span><b>${o.carton ? 'Oui' : 'Non'}</b></div></div>
    <div class="sec">Livraison</div>
    <div class="glass" style="padding:6px 18px"><div class="kv"><span>Client</span><b>${esc(w.name || '')} ${esc(w.phone || '')}</b></div><div class="kv"><span>Mode</span><b>${esc(label('mode', o.delivery_mode))}</b></div><div class="kv"><span>Boutique</span><b>${esc(bn)}</b></div>${o.quartier ? `<div class="kv"><span>Quartier</span><b>${esc(o.quartier)}</b></div>` : ''}${o.client_phone ? `<div class="kv"><span>Client</span><b>${esc(o.client_phone)}</b></div>` : ''}${o.wished_time ? `<div class="kv"><span>Horaire</span><b>${esc(String(o.wished_time).slice(0, 5))}</b></div>` : ''}${o.address_hint ? `<div class="kv"><span>Repère</span><b>${esc(o.address_hint)}</b></div>` : ''}${o.instructions ? `<div class="kv"><span>Précisions</span><b>${esc(o.instructions)}</b></div>` : ''}</div>
    <div class="mono" style="margin:14px 0 6px">Statut de livraison</div>
    <div class="chips" style="flex-wrap:wrap">${DELIV.map((s) => `<button class="chip" aria-pressed="${o.delivery_status === s}" data-act="setDelivery" data-order="${o.id}" data-v="${s}">${esc(label('livraison', s))}</button>`).join('')}</div>
    <div class="sec">Paiement</div>
    <div class="glass" style="padding:6px 18px"><div class="kv"><span>Mode</span><b>${esc(pay ? pay.method : '—')}</b></div><div class="kv"><span>Chaussures</span><b>${fcfa(o.shoes_total)}</b></div><div class="kv"><span>Chaussettes et lacets</span><b>${fcfa(o.socks_total + o.laces_total)}</b></div>${o.service_fee ? `<div class="kv"><span>Frais de service</span><b>${fcfa(o.service_fee)}</b></div>` : ''}<div class="kv"><span>Total</span><b>${fcfa(o.total)}</b></div>${col ? `<div class="kv"><span>Encaissé par le livreur</span><b>${col.amount_collected == null ? 'Pas encore' : fcfa(col.amount_collected)}</b></div><div class="kv"><span>Reversé</span><b>${fcfa(col.amount_remitted)}</b></div>` : ''}</div>
    <div class="stack" style="margin-top:18px">
      ${pay && pay.method === 'especes' && pay.status !== 'paye' && o.status !== 'annulee' ? act('cashIn', 'Espèces reçues', 'btn') : ''}
      ${col && col.amount_collected == null ? act('courierPaid', 'Le livreur a encaissé', 'btn') : ''}
      ${col && col.amount_collected != null && col.amount_remitted < col.amount_collected ? `<button class="btn" data-act="remit" data-v="${col.id}" data-due="${col.amount_collected - col.amount_remitted}">Enregistrer un reversement</button>` : ''}
      ${o.needs_review ? act('resolve', 'Marquer comme vérifiée') : ''}
      ${o.payment_status === 'a_rembourser' ? act('refunded', 'Remboursement fait') : ''}
      ${['retour_en_cours', 'echouee'].includes(o.delivery_status) ? act('returnOk', 'Retour confirmé en boutique') : ''}
      ${o.courier_id ? act('courierMsg', 'Copier le message au livreur') : ''}
      ${cancellable ? `<button class="btn2" style="color:#B42318;border-color:rgba(180,35,24,.35)" data-act="cancelAdmin" data-order="${o.id}">Annuler la commande</button>` : ''}</div></div>`;
};
const rpcThen = (name, args, msg) => async () => { must(await sb.rpc(name, args)); toast(msg); render(true); };
handlers.setDelivery = (el) => once('o', rpcThen('set_delivery_status', { p_order: Number(el.dataset.order), p_status: el.dataset.v }, 'Statut mis à jour'));
handlers.cashIn = (el) => once('o', rpcThen('record_cash_payment', { p_order: Number(el.dataset.order) }, 'Espèces enregistrées'));
handlers.resolve = (el) => once('o', rpcThen('resolve_review', { p_order: Number(el.dataset.order) }, 'Commande vérifiée'));
handlers.refunded = (el) => once('o', rpcThen('mark_refunded', { p_order: Number(el.dataset.order) }, 'Remboursement noté'));
handlers.returnOk = (el) => once('o', rpcThen('confirm_return', { p_order: Number(el.dataset.order) }, 'Retour confirmé, stock rendu'));
handlers.courierPaid = (el) => once('o', async () => {
  const v = prompt('Montant encaissé par le livreur (FCFA)');
  if (v === null) return;
  const n = parseInt(v, 10);
  if (isNaN(n) || n <= 0) throw new Error('Montant invalide');
  must(await sb.rpc('record_courier_collection', { p_order: Number(el.dataset.order), p_amount: n }));
  toast('Encaissement noté'); render(true);
});
handlers.remit = (el) => once('o', async () => {
  const v = prompt('Montant reversé par le livreur (FCFA)', el.dataset.due);
  if (v === null) return;
  const n = parseInt(v, 10);
  if (isNaN(n) || n <= 0) throw new Error('Montant invalide');
  const left = must(await sb.rpc('record_remittance', { p_collection: Number(el.dataset.v), p_amount: n }));
  toast('Reversement noté. Reste : ' + fcfa(left)); render(true);
});
handlers.courierMsg = (el) => once('o', async () => { const m = must(await sb.rpc('courier_message', { p_order: Number(el.dataset.order) })); await copyText(m.text); });
handlers.cancelAdmin = (el) => once('o', async () => {
  if (!confirm('Annuler cette commande ?')) return;
  const r = must(await sb.rpc('cancel_order', { p_order: Number(el.dataset.order), p_reason: 'admin' }));
  toast(`Annulée. Remboursement : ${fcfa(r.refund)} · crédit client : ${fcfa(r.credit)}`); render(true);
});

// ───────── Stocks · gestionnaire d'inventaire
routes.stocks = async () => {
  const [ms, vs, st] = await Promise.all([
    sb.from('models').select('id,name').order('name').then(must),
    sb.from('variants').select('*').order('color').order('size').then(must),
    sb.from('stock').select('*').then(must),
  ]);
  const bs = [{ id: 1, name: 'OFFSTEP' }];
  const q = (S.sq || '').trim().toLowerCase();
  const selectedStore = 'all';
  const filter = S.stockFilter || 'all';
  const qty = (v, b) => Number((st.find((s) => s.variant_id === v && s.boutique_id === b) || {}).qty || 0);
  const totalFor = (v) => bs.reduce((sum, b) => sum + qty(v.id, b.id), 0);
  const allVariants = vs.filter((v) => {
    const model = ms.find((m) => m.id === v.model_id);
    if (!model || (q && !model.name.toLowerCase().includes(q) && !v.color.toLowerCase().includes(q) && !String(v.size).includes(q))) return false;
    const n = selectedStore === 'all' ? totalFor(v) : qty(v.id, Number(selectedStore));
    if (filter === 'available') return n > 0;
    if (filter === 'empty') return n <= 0;
    if (filter === 'low') return n > 0 && n <= 2;
    return true;
  });
  const groups = ms.map((m) => ({ m, rows: allVariants.filter((v) => v.model_id === m.id) })).filter((g) => g.rows.length);
  const units = vs.reduce((sum, v) => sum + totalFor(v), 0);
  const empty = vs.filter((v) => totalFor(v) <= 0).length;
  const low = vs.filter((v) => totalFor(v) > 0 && totalFor(v) <= 2).length;
  const short = (n) => n.replace('Ancien ', '').replace('PK3 — ', '');
  const storeLabel = 'Stock global OFFSTEP';
  return `<div class="pad">
    ${title('Inventaire', 'Vue globale des stocks · mise à jour en direct')}
    <a href="#/historique" class="btn2" style="display:inline-flex;margin-top:12px">Voir l'historique des mouvements ↗</a>
    <div class="grid2" style="margin-top:16px">
      ${kpi('Paires en stock', units.toLocaleString('fr-FR'), 'Stock unique OFFSTEP')}
      ${kpi('Variantes épuisées', empty, 'À réapprovisionner')}
      ${kpi('Stocks limités', low, '1 à 2 paires')}
      ${kpi('Modèles suivis', ms.length, 'Catalogue interne')}
    </div>
    <div style="margin-top:18px">
      <input class="inp" type="search" placeholder="Rechercher un modèle, une couleur, une pointure…" aria-label="Rechercher dans l’inventaire" value="${esc(S.sq || '')}" data-input-act="stockSearch">
    </div>
    <div class="mono" style="margin:12px 0 8px">Afficher</div>
    <div class="chips">
      ${[['all','Tout'],['available','Disponible'],['low','Stock limité'],['empty','Épuisé']].map(([v,l]) => `<button class="chip" aria-pressed="${filter === v}" data-act="stockFilter" data-v="${v}">${l}</button>`).join('')}
    </div>
    <div class="row" style="margin-top:18px;align-items:center">
      <div><b style="font-size:15px">${allVariants.length} variante(s)</b><div class="t2">${esc(storeLabel)}</div></div>
      <span class="mono">${groups.length} modèle(s)</span>
    </div>
    ${vs.length ? (groups.length ? groups.map(({m,rows}) => `
      <section class="glass" style="padding:14px;margin-top:12px">
        <div class="row" style="align-items:center;margin-bottom:10px">
          <div style="min-width:0"><b style="font-size:16px">${esc(m.name)}</b><div class="t2">${rows.length} variante(s) affichée(s)</div></div>
          <span class="tag dark">${rows.reduce((n,v)=>n+totalFor(v),0)} paire(s)</span>
        </div>
        <div class="stack" style="gap:10px">
          ${rows.map((v) => {
            const total = totalFor(v);
            const status = total <= 0 ? ['Épuisé','#B42318'] : total <= 2 ? ['Stock limité','#B54708'] : ['Disponible','#067647'];
            const stores = selectedStore === 'all' ? bs : bs.filter((b) => b.id === Number(selectedStore));
            return `<div style="border-top:1px solid rgba(10,12,20,.08);padding-top:10px">
              <div class="row" style="align-items:center">
                <div style="min-width:0"><b style="font-size:14px">${esc(v.color)} · ${esc(String(v.size))}</b><div style="font-size:11px;color:${status[1]};margin-top:3px">${status[0]} · ${total} paire(s) au total</div></div>
                <button class="sw" style="margin:0" role="checkbox" aria-checked="${v.can_substitute}" aria-label="Autoriser la substitution" data-act="toggleSub" data-v="${v.id}" data-cur="${v.can_substitute}"><span class="rad" style="${v.can_substitute ? 'background:#0A0C14;border-color:#0A0C14' : ''}"></span></button>
              </div>
              <div style="display:grid;grid-template-columns:repeat(${Math.max(1,stores.length)},minmax(0,1fr));gap:7px;margin-top:9px">
                ${stores.map((b) => {
                  const n = qty(v.id,b.id);
                  return `<button class="glass" style="padding:8px 5px;text-align:center;border-radius:14px;min-width:0" data-act="adjust" data-v="${v.id}" data-b="1" data-q="${n}">
                    <span class="mono" style="display:block;font-size:9px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(short(b.name))}</span>
                    <b style="display:block;font-size:19px;margin-top:3px;color:${n <= 0 ? '#98A0AE' : '#0A0C14'}">${n}</b>
                    <span style="font-size:9px;color:#667085">Modifier</span>
                  </button>`;
                }).join('')}
              </div>
            </div>`;
          }).join('')}
        </div>
      </section>`).join('') : '<div class="glass" style="padding:18px;margin-top:14px">Aucun résultat. Modifie ta recherche ou tes filtres.</div>') : `
      <div class="glass" style="padding:18px;margin-top:14px">
        <b>Aucune variante configurée</b>
        <p style="font-size:13px;color:#667085;line-height:1.5">Les modèles existent, mais leurs couleurs et pointures ne sont pas encore définies. Les quantités resteront à zéro jusqu’à la saisie du stock réel.</p>
        <div class="stack" style="margin-top:12px;gap:8px">
          <a class="btn" href="#/produits">Configurer les modèles et variantes</a>
          <a class="btn2" href="#/import">Importer une liste de stock réelle</a>
        </div>
      </div>`}
    <div style="font-size:12px;color:#667085;margin-top:14px;line-height:1.5">Toutes les quantités sont gérées dans un inventaire unique. L’option de substitution autorise l’utilisation d’une pointure voisine (±1) lorsqu’une taille manque.</div>
  </div>`;
};
handlers.stockSearch = (el) => { S.sq = el.value; clearTimeout(handlers.stockSearch._t); handlers.stockSearch._t = setTimeout(() => render(true), 350); };
handlers.stockFilter = (el) => { S.stockFilter = el.dataset.v; render(true); };
handlers.adjust = (el) => once('o', async () => {
  const v = prompt(`Nouvelle quantité (actuelle : ${el.dataset.q})`, el.dataset.q);
  if (v === null) return;
  const n = parseInt(v, 10);
  if (isNaN(n) || n < 0) throw new Error('Quantité invalide');
  must(await sb.rpc('adjust_stock', { p_variant: Number(el.dataset.v), p_boutique: Number(el.dataset.b), p_mode: 'set', p_qty: n }));
  toast('Stock enregistré'); render(true);
});
handlers.toggleSub = (el) => once('o', async () => {
  must(await sb.from('variants').update({ can_substitute: el.dataset.cur !== 'true' }).eq('id', Number(el.dataset.v)));
  render(true);
});

// ───────── Historique des mouvements de stock
routes.historique = async () => {
  const { data, error } = await sb.rpc('admin_stock_history');
  if (error) throw error;
  const rows = Array.isArray(data) ? data : [];
  const reasons = {
    sale_offstep: 'Vente OFFSTEP', sale_notes: 'Vente enregistrée', reception: 'Réception',
    transfer_out: 'Transfert sortant', transfer_in: 'Transfert entrant', return: 'Retour',
    exchange: 'Échange', adjustment: 'Ajustement manuel', correction: 'Correction'
  };
  const date = (value) => new Date(value).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });
  return `<div class="pad">
    <a href="#/stocks" class="mono" style="display:inline-flex;align-items:center;gap:7px;margin:4px 0 10px">‹ Retour à l'inventaire</a>
    ${title('Historique des stocks', 'Les 150 derniers mouvements enregistrés')}
    <div class="glass" style="padding:14px;margin-top:18px">
      <div class="row" style="align-items:center"><b>${rows.length} mouvements</b><span class="mono">Journal chronologique</span></div>
      <div class="stack" style="gap:0;margin-top:8px">
        ${rows.map((r) => {
          const incoming = Number(r.delta) > 0;
          return `<article style="padding:13px 0;border-top:1px solid rgba(10,12,20,.08)">
            <div class="row" style="align-items:center;gap:12px">
              <div style="width:38px;height:38px;border-radius:13px;display:grid;place-items:center;background:${incoming ? 'rgba(6,118,71,.09)' : 'rgba(180,35,24,.08)'};color:${incoming ? '#067647' : '#B42318'};font-size:19px;font-weight:700;flex:none">${incoming ? '+' : '−'}</div>
              <div style="min-width:0;flex:1">
                <b style="font-size:14px">${esc(r.model || 'Modèle inconnu')}</b>
                <div class="t2" style="margin-top:3px">${esc(r.color || '')} · pointure ${esc(String(r.size || '—'))}</div>
              </div>
              <b style="font-size:18px;color:${incoming ? '#067647' : '#B42318'};font-variant-numeric:tabular-nums">${incoming ? '+' : ''}${Number(r.delta)}</b>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:6px 12px;margin:9px 0 0 50px">
              <span class="tag">${esc(reasons[r.reason] || r.reason || 'Mouvement')}</span>
              <span class="t2">Stock unique OFFSTEP</span>
              <span class="t2">${esc(r.author || 'Utilisateur')}</span>
              <span class="t2">${esc(date(r.created_at))}</span>
            </div>
          </article>`;
        }).join('') || '<div class="t2" style="padding:20px 0">Aucun mouvement enregistré.</div>'}
      </div>
    </div>
  </div>`;
};

// ───────── Produits
routes.produits = async () => {
  const ms = must(await sb.from('models').select('*').order('name'));
  return `<div class="pad">${back('plus')}${title('Produits et<br>variantes', 'Catalogue public OFFSTEP')}
    <div class="stack" style="margin-top:16px">${ms.map((m) => `<a class="glass" style="padding:16px;display:block" href="#/produit/${m.id}"><div class="row"><b>${esc(m.name)}</b><span class="tag ${m.published ? 'dark' : ''}">${m.published ? 'Publié' : 'Masqué'}</span></div><div style="font-size:13px;color:#667085;margin-top:4px">Réf. ${esc(m.ref || '—')} · ${fcfa(m.price_fcfa)}</div></a>`).join('') || '<div class="glass" style="padding:18px">Aucun modèle.</div>'}</div>
    <div class="bar row" style="bottom:90px;gap:8px"><a class="btn2" style="flex:1;display:flex;align-items:center;justify-content:center" href="#/produit/new">Un modèle</a><a class="btn" style="flex:1.4;display:flex;align-items:center;justify-content:center" href="#/import">Importer du stock</a></div></div>`;
};
routes.produit = async (id) => {
  const isNew = id === 'new';
  let m = {}, vars = [], photos = [];
  if (!isNew) {
    m = must(await sb.from('models').select('*').eq('id', Number(id)).single());
    vars = must(await sb.from('variants').select('*').eq('model_id', m.id));
    photos = sortPhotos(must(await sb.from('model_photos').select('*').eq('model_id', m.id)));
  }
  const soft = async (q) => { try { const r = await q; return r.error ? [] : r.data || []; } catch { return []; } }; // tables de l'étape 19 : vides si le SQL n'est pas lancé
  const [dbBrands, catRows] = [await soft(sb.from('brands').select('name').order('name')), await soft(sb.from('categories').select('id,name,parent_id').order('name'))];
  const brandList = uniqueBrands([...dbBrands.map((x) => x.name), ...must(await sb.from('models').select('category')).map((x) => x.category), ...BRANDS]);
  if (!S.edit || S.edit.key !== String(id)) S.edit = { key: String(id), id: isNew ? null : m.id, name: m.name || '', ref: m.ref || '', category: m.category || '', description: m.description || '', price: m.price_fcfa ?? '', published: isNew ? true : m.published, colors: '', sizes: '', photoColor: '' };
  const e = S.edit;
  const fld = (k, l, type = 'text') => `<label class="mono" for="e_${k}">${l}</label><input class="inp" id="e_${k}" type="${type}" value="${esc(e[k])}" data-bind="edit.${k}">`;
  const catOpts = catRows.filter((c) => !c.parent_id).map((t) => `<option value="${t.id}" ${String(e.category_id) === String(t.id) ? 'selected' : ''}>${esc(t.name)}</option>` + catRows.filter((s) => s.parent_id === t.id).map((s) => `<option value="${s.id}" ${String(e.category_id) === String(s.id) ? 'selected' : ''}>${esc(t.name)} › ${esc(s.name)}</option>`).join('')).join('');
  const catFld = catRows.length ? `<label class="mono" for="e_category_id">Catégorie</label><select class="inp" id="e_category_id" data-bind="edit.category_id"><option value="">Aucune</option>${catOpts}</select>` : '';
  const brandFld = `<label class="mono" for="e_category">Marque</label><input class="inp" id="e_category" list="brands" autocomplete="off" value="${esc(e.category)}" data-bind="edit.category"><datalist id="brands">${brandList.map((b) => `<option value="${esc(b)}"></option>`).join('')}</datalist>`;
  return `<div class="pad">${back('produits')}<div class="mono">Modèle</div><h1 class="h1" style="font-size:30px;margin-top:6px">${esc(e.name || 'Nouveau modèle')}</h1>
    ${fld('name', 'Nom du modèle')}${fld('ref', 'Référence interne')}${brandFld}${catFld}${fld('price', 'Prix, identique pour tous (FCFA)', 'number')}
    <label class="mono" for="e_description">Description</label><textarea class="inp" id="e_description" style="height:90px;padding:14px 16px;resize:none" data-bind="edit.description">${esc(e.description)}</textarea>
    <div class="glass" style="margin-top:14px;padding:0 18px;display:flex;align-items:center;justify-content:space-between;min-height:64px"><div><div class="t1">Publié</div><div class="t2">Visible dans le catalogue</div></div><button class="chip" aria-pressed="${e.published}" data-act="togglePub">${e.published ? 'Oui' : 'Non'}</button></div>
    <div class="sec">Ajouter des variantes</div>
    <div style="font-size:13px;color:#667085;line-height:1.4">Séparez par des virgules. Chaque couleur × pointure crée une variante, à 0 dans le stock unique.</div>
    ${fld('colors', 'Couleurs (ex : Noir, Blanc)')}${fld('sizes', 'Pointures (ex : 40, 41, 42)')}
    ${vars.length ? `<div style="font-size:13px;color:#667085;margin-top:10px">${vars.length} variante(s) existante(s) : ${[...new Set(vars.map((v) => v.color))].map(esc).join(', ')}</div>` : ''}
    ${isNew ? '<div style="font-size:13px;color:#667085;margin-top:14px">Enregistrez le modèle pour ajouter des photos.</div>' : photoManager(photos, vars, e)}${isNew ? '' : (setSplitVars(vars), splitSection(vars))}
    </div><div class="bar" style="bottom:90px"><button class="btn" data-act="saveModel">Enregistrer</button></div>`;
};
handlers.togglePub = () => { S.edit.published = !S.edit.published; render(true); };
handlers.saveModel = () => once('save', async () => {
  const e = S.edit;
  if (!e.name.trim()) throw new Error('Indiquez le nom du modèle.');
  const price = parseInt(e.price, 10);
  if (isNaN(price) || price < 0) throw new Error('Prix invalide.');
  const known = uniqueBrands(must(await sb.from('models').select('category')).map((x) => x.category)), typed = (e.category || '').trim().replace(/\s+/g, ' ');
  e.category = known.find((b) => brandKey(b) === brandKey(typed)) || typed;
  const row = { name: e.name.trim(), ref: e.ref || null, category: e.category || null, ...('category_id' in e ? { category_id: e.category_id ? Number(e.category_id) : null } : {}), description: e.description || null, price_fcfa: price, published: e.published };
  let id = e.id;
  if (id) must(await sb.from('models').update(row).eq('id', id));
  else id = must(await sb.from('models').insert(row).select('id').single()).id;
  const colorsRaw = e.colors.split(',').map((x) => x.trim()).filter(Boolean);
  const sizesRaw = e.sizes.split(',').map((x) => x.trim()).filter(Boolean);
  if (Boolean(colorsRaw.length) !== Boolean(sizesRaw.length)) throw new Error('Renseigne les couleurs et les pointures ensemble.');
  const colors = [...new Map(colorsRaw.map((x) => [x.toLocaleLowerCase('fr'), x])).values()];
  if (colors.some((x) => x.length > 60)) throw new Error('Une couleur dépasse 60 caractères.');
  if (sizesRaw.some((x) => !/^\d+$/.test(x) || Number(x) < 20 || Number(x) > 60)) throw new Error('Chaque pointure doit être un entier compris entre 20 et 60.');
  const sizes = [...new Set(sizesRaw.map(Number))];
  if (colors.length && sizes.length) must(await sb.rpc('create_variants_for_model', { p_model: id, p_colors: colors, p_sizes: sizes }));
  await autoClassifyQuiet({ ids: [id] }); // marque et catégorie déduites du nom, si elles manquent
  S.edit = null; toast('Modèle enregistré');
  if (location.hash === '#/produit/' + id) await render(); else go('/produit/' + id);
});
const needSql = (err) => { throw /position|thumb_url|column/i.test(String((err && err.message) || '')) ? new Error('Lancez d’abord le script SQL « étape 15 » dans Supabase.') : err; };
const storagePath = (u) => { const m = String(u || '').match(/\/object\/public\/photos\/([^?]+)/); return m ? decodeURIComponent(m[1]) : null; };
function photoManager(photos, vars, e) {
  const cols = [...new Set(vars.map((v) => v.color))];
  const opts = (sel) => `<option value="">Toutes</option>${cols.map((c) => `<option value="${esc(c)}" ${c === sel ? 'selected' : ''}>${esc(c)}</option>`).join('')}`;
  return `<div class="sec">Photos réelles</div>
    ${photos.map((p, i) => `<div class="glass" style="padding:10px;display:flex;gap:10px;align-items:center;margin-top:10px"><div class="ph ph-fill" style="width:72px;height:72px;border-radius:16px;flex:none">${phFill(p.thumb_url || p.url, p.thumb_url || p.url, { eager: true })}</div><div style="flex:1;min-width:0">${i === 0 ? '<span class="tag dark">Couverture</span>' : `<span class="mono">Photo ${i + 1}</span>`}<select class="inp" style="height:44px;margin-top:6px" aria-label="Couleur de la photo ${i + 1}" data-change-act="photoColor" data-v="${p.id}">${opts(p.color)}</select></div><div class="stack" style="gap:6px"><button class="sb" style="width:40px;height:40px" aria-label="Monter" data-act="photoMove" data-v="${p.id}" data-d="-1" ${i === 0 ? 'disabled' : ''}>↑</button><button class="sb" style="width:40px;height:40px" aria-label="Descendre" data-act="photoMove" data-v="${p.id}" data-d="1" ${i === photos.length - 1 ? 'disabled' : ''}>↓</button></div><button class="sb" aria-label="Supprimer la photo ${i + 1}" data-act="delPhoto" data-v="${p.id}">×</button></div>`).join('') || '<div style="font-size:13px;color:#667085;margin-top:8px">Aucune photo.</div>'}
    <label class="mono" for="e_photoColor">Couleur des nouvelles photos</label><select class="inp" id="e_photoColor" data-bind="edit.photoColor">${opts(e.photoColor)}</select>
    <label class="drop" style="margin-top:10px;cursor:pointer" for="photoFile">Ajouter des photos (plusieurs à la fois)</label><input id="photoFile" type="file" accept="image/*" multiple data-change-act="uploadPhotos">
    <div class="pbar" aria-hidden="true"><i id="upbar"></i></div>`;
}
handlers.uploadPhotos = (el) => once('photo', async () => {
  const e = S.edit;
  if (!e || !e.id) throw new Error('Enregistrez d’abord le modèle.');
  const files = [...el.files]; el.value = '';
  if (!files.length) return;
  const bar = document.getElementById('upbar');
  let pos = 0, ok = 0; const fail = [];
  try { pos = must(await sb.from('model_photos').select('position').eq('model_id', e.id)).reduce((m, x) => Math.max(m, x.position ?? -1), -1) + 1; } catch (err) { needSql(err); }
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    try {
      const { full, thumb } = await shrink(f);
      const base = `modele/${e.id}/${Date.now()}-${f.name.replace(/\.[^.]*$/, '').replace(/[^a-z0-9]/gi, '_').slice(0, 40)}`;
      must(await sb.storage.from('photos').upload(base + '.jpg', full, { contentType: 'image/jpeg' }));
      must(await sb.storage.from('photos').upload(base + '-t.jpg', thumb, { contentType: 'image/jpeg' }));
      const url = sb.storage.from('photos').getPublicUrl(base + '.jpg').data.publicUrl, tu = sb.storage.from('photos').getPublicUrl(base + '-t.jpg').data.publicUrl;
      must(await sb.from('model_photos').insert({ model_id: e.id, color: e.photoColor || null, url, thumb_url: tu, position: pos++ }));
      ok++;
    } catch (err) { fail.push(`${f.name} : ${(err && err.message) || err}`); }
    if (bar) bar.style.width = Math.round(((i + 1) / files.length) * 100) + '%';
  }
  toast(fail.length ? `${ok} photo(s) ajoutée(s), ${fail.length} échec(s). ${fail[0]}` : `${ok} photo(s) ajoutée(s)`);
  render(true);
});
handlers.photoColor = (el) => once('photo', async () => { must(await sb.from('model_photos').update({ color: el.value || null }).eq('id', Number(el.dataset.v))); toast('Couleur enregistrée'); render(true); });
handlers.photoMove = (el) => once('photo', async () => {
  const ps = sortPhotos(must(await sb.from('model_photos').select('*').eq('model_id', S.edit.id)));
  const i = ps.findIndex((p) => p.id === Number(el.dataset.v)), j = i + Number(el.dataset.d);
  if (i < 0 || j < 0 || j >= ps.length) return;
  [ps[i], ps[j]] = [ps[j], ps[i]];
  try { for (let k = 0; k < ps.length; k++) if ((ps[k].position || 0) !== k) must(await sb.from('model_photos').update({ position: k }).eq('id', ps[k].id)); } catch (err) { needSql(err); }
  render(true);
});
handlers.delPhoto = (el) => once('photo', async () => {
  const id = Number(el.dataset.v), row = must(await sb.from('model_photos').select('*').eq('id', id).single());
  must(await sb.from('model_photos').delete().eq('id', id));
  const used = (await sb.from('model_photos').select('id').eq('url', row.url).limit(1)).data || []; // même fichier encore utilisé par un modèle séparé ?
  const paths = used.length ? [] : [storagePath(row.url), storagePath(row.thumb_url)].filter(Boolean);
  if (paths.length) await sb.storage.from('photos').remove(paths); // un échec ici ne bloque pas
  render(true);
});

// ───────── Couleurs : teintes des pastilles
const canProduits = () => { const p = S.profile; return !p || p.role === 'admin' || !!(p.rights && (p.rights.produits === true || (Array.isArray(p.rights) && p.rights.includes('produits')))); };
const solid = (c) => (/^#[0-9a-f]{6}$/i.test(c || '') ? c : '#C9CDD6');
routes.couleurs = async () => {
  if (!canProduits()) return `<div class="pad">${back('plus')}<div class="glass" style="padding:18px;margin-top:12px">Le droit « Produits » est nécessaire pour cet écran.</div></div>`;
  const vs = must(await sb.from('variants').select('color')), cs = must(await sb.from('colors').select('*'));
  S.colorHex = Object.fromEntries(cs.map((x) => [strip(x.name), x.hex]));
  const saved = Object.fromEntries(cs.map((x) => [strip(x.name), x.name])), seen = new Map();
  [...vs.map((v) => v.color), ...cs.map((x) => x.name)].forEach((n) => { const k = strip(n); if (k && !seen.has(k)) seen.set(k, String(n).trim()); });
  const rows = [...seen.entries()].map(([k, n]) => ({ n, t: saved[k] || '', known: isKnownColor(n, S.colorHex) })).sort((a, b) => (a.known - b.known) || a.n.localeCompare(b.n, 'fr'));
  return `<div class="pad">${back('plus')}${title('Couleurs', 'Teinte de chaque pastille')}
    <div style="font-size:13px;color:#667085;margin-top:12px;line-height:1.5">« À définir » : le nom n’est pas reconnu, la pastille est grise. Choisissez une teinte puis enregistrez.</div>
    <div class="stack" style="margin-top:14px">${rows.map((r, i) => `<div class="glass" style="padding:12px 14px"><div class="row"><span style="display:flex;align-items:center;gap:10px;min-width:0"><i class="dot-c" style="width:26px;height:26px;background:${hex(r.n)}"></i><b style="font-size:15px">${esc(r.n)}</b></span>${r.known ? (r.t ? '<span class="tag">Teinte fixée</span>' : '') : '<span class="tag dark">À définir</span>'}</div>
      <div class="row" style="margin-top:10px"><input type="color" id="col_${i}" value="${solid(hex(r.n)).toLowerCase()}" aria-label="Teinte de ${esc(r.n)}" style="width:56px;height:44px;border:1px solid rgba(10,12,20,.12);border-radius:12px;padding:2px;background:#fff"><span style="display:flex;gap:8px"><button class="chip" data-act="saveColor" data-n="${esc(r.n)}" data-t="${esc(r.t)}" data-f="col_${i}">Enregistrer</button>${r.t ? `<button class="chip" data-act="delColor" data-t="${esc(r.t)}">Supprimer la teinte</button>` : ''}</span></div></div>`).join('') || '<div class="glass" style="padding:18px">Aucune couleur pour le moment.</div>'}</div></div>`;
};
handlers.saveColor = (el) => once('col', async () => {
  const v = document.getElementById(el.dataset.f).value.toUpperCase();
  must(await sb.from('colors').upsert({ name: el.dataset.t || el.dataset.n, hex: v }, { onConflict: 'name' }));
  toast('Teinte enregistrée'); render(true);
});
handlers.delColor = (el) => once('col', async () => { must(await sb.from('colors').delete().eq('name', el.dataset.t)); toast('Teinte supprimée'); render(true); });

// ───────── Livreurs
routes.livreurs = async () => {
  const rows = must(await sb.from('couriers').select('*').order('name'));
  if (!S.nc) S.nc = { name: '', whatsapp: '', zones: '' };
  return `<div class="pad">${back('plus')}${title('Livreurs', 'Services de livraison OFFSTEP')}
    <div class="stack" style="margin-top:16px">${rows.map((c) => `<div class="glass" style="padding:16px"><div class="row"><div><b>${esc(c.name)}</b><div style="font-size:13px;color:#667085;margin-top:2px">${esc(c.whatsapp)} · ${esc((c.zones || []).join(', '))}</div></div><button class="chip" aria-pressed="${c.active}" data-act="toggleCourier" data-v="${c.id}" data-cur="${c.active}">${c.active ? 'Actif' : 'Inactif'}</button></div></div>`).join('') || '<div class="glass" style="padding:18px">Aucun livreur.</div>'}</div>
    <div class="sec">Ajouter un livreur</div>
    <label class="mono" for="n1">Nom</label><input class="inp" id="n1" value="${esc(S.nc.name)}" data-bind="nc.name">
    <label class="mono" for="n2">Numéro WhatsApp (avec +229)</label><input class="inp" id="n2" type="tel" value="${esc(S.nc.whatsapp)}" data-bind="nc.whatsapp">
    <label class="mono" for="n3">Quartiers desservis (séparés par des virgules)</label><input class="inp" id="n3" value="${esc(S.nc.zones)}" data-bind="nc.zones">
    <button class="btn" style="margin-top:16px" data-act="addCourier">Ajouter le livreur</button></div>`;
};
handlers.addCourier = () => once('o', async () => {
  const c = S.nc;
  if (!c.name.trim() || !c.whatsapp.trim()) throw new Error('Indiquez le nom et le numéro WhatsApp.');
  must(await sb.from('couriers').insert({ name: c.name.trim(), whatsapp: c.whatsapp.trim(), zones: c.zones.split(',').map((x) => x.trim()).filter(Boolean) }));
  S.nc = null; toast('Livreur ajouté'); render(true);
});
handlers.toggleCourier = (el) => once('o', async () => { must(await sb.from('couriers').update({ active: el.dataset.cur !== 'true' }).eq('id', Number(el.dataset.v))); render(true); });

// ───────── Reversements
routes.reversements = async () => {
  const rows = must(await sb.from('courier_collections').select('*, couriers(name), orders(number)').not('amount_collected', 'is', null).order('id', { ascending: false }));
  const byC = {};
  rows.forEach((r) => { const n = (r.couriers || {}).name || 'Livreur'; (byC[n] ||= []).push(r); });
  const total = rows.reduce((t, r) => t + (r.amount_collected - r.amount_remitted), 0);
  return `<div class="pad">${back('plus')}${title('Reverse-<br>ments', 'Sommes encaissées par les livreurs')}
    <div class="glass" style="padding:18px;margin-top:16px"><div class="mono">Total à reverser</div><div style="font-size:34px;font-weight:600;letter-spacing:-1px;margin-top:8px">${fcfa(total)}</div></div>
    ${Object.entries(byC).map(([n, list]) => { const due = list.reduce((t, r) => t + (r.amount_collected - r.amount_remitted), 0); return `<div class="glass" style="padding:16px;margin-top:12px"><div class="row"><b style="font-size:17px">${esc(n)}</b><span class="tag ${due ? 'dark' : ''}">${due ? 'Solde dû' : 'À jour'}</span></div><div class="kv" style="margin-top:6px"><span>Reste à reverser</span><b>${fcfa(due)}</b></div>${list.filter((r) => r.amount_collected > r.amount_remitted).map((r) => `<div class="row" style="margin-top:8px"><span style="font-size:13px">N° ${esc((r.orders || {}).number || '')} · reste ${fcfa(r.amount_collected - r.amount_remitted)}</span><button class="chip" data-act="remit" data-v="${r.id}" data-due="${r.amount_collected - r.amount_remitted}">Reversement</button></div>`).join('')}</div>`; }).join('')}</div>`;
};

// ───────── Plus
routes.plus = async () => `<div class="pad">${title('Plus', 'Gestion de la plateforme')}
  <div class="glass" style="padding:0 18px;margin-top:16px">
    ${[['produits', 'Produits et variantes', 'Modèles, couleurs, pointures, photos'], ['livreurs', 'Livreurs', 'Ajouter et gérer les livreurs'], ['reversements', 'Reversements', 'Sommes encaissées par les livreurs'], ['couleurs', 'Couleurs', 'Teintes des pastilles'], ['vitrine', 'Vitrine', 'Accueil du catalogue OFFSTEP'], ['categories', 'Catégories', 'Marques et catégories, classées automatiquement'], ['revendeurs', 'Comptes revendeurs', 'Consulter, bloquer ou réactiver les comptes']].map(([k, t, d], i) => `<a class="row" style="min-height:72px;${i ? 'border-top:1px solid rgba(10,12,20,.07)' : ''}" href="#/${k}"><span><span class="t1">${t}</span><span class="t2">${d}</span></span><span>›</span></a>`).join('')}
    ${[['Zones et frais de livraison', 'Quartiers et tarifs'], ['Utilisateurs et horaires', 'Administrateurs et équipe'], ['Réglages', 'Prix et priorité de substitution']].map(([t, d]) => `<div class="row" style="min-height:72px;border-top:1px solid rgba(10,12,20,.07);opacity:.5"><span><span class="t1">${t}</span><span class="t2">${d} · bientôt</span></span></div>`).join('')}</div>
  <button class="btn2" style="margin-top:22px" data-act="logout">Se déconnecter</button></div>`;

// ───────── Import du stock par bloc de texte
function impPreview() {
  const { models, errors } = parseStockBlock(S.imp.text);
  const total = models.reduce((t, m) => t + m.colors.reduce((a, c) => a + c.sizes.reduce((x, z) => x + z.qty, 0), 0), 0);
  const plan = planImport(models, S.imp.existing || []);
  S.imp.ok = models.length > 0 && !errors.length && !plan.some((p) => p.action === 'error');
  if (!S.imp.text.trim()) return '';
  return `${errors.length ? `<div class="glass" style="padding:14px 16px;margin-top:14px;color:#B42318;font-size:13px;line-height:1.5">${errors.map((e) => `${e.line ? 'Ligne ' + e.line + ' : ' : ''}${esc(e.msg)}`).join('<br>')}</div>` : ''}
    ${models.map((m, i) => `<div class="glass" style="padding:14px 16px;margin-top:12px"><div class="mono" style="margin-bottom:6px;color:${plan[i].action === 'error' ? '#B42318' : '#4A5160'}">${esc(plan[i].note)}</div><div class="row"><b>${esc(m.name)}${m.category ? ` <span class="mono" style="font-size:10px">Marque ${esc(m.category)}</span>` : ''}</b><span style="font-size:13px">${m.price == null ? 'prix inchangé' : fcfa(m.price)}</span></div>${m.colors.map((c) => `<div class="row" style="justify-content:flex-start;align-items:flex-start;gap:10px;margin-top:8px"><i class="dot-c" style="background:${hex(c.hex || c.name)};margin-top:3px"></i><span style="font-size:13px"><b>${esc(c.name)}</b> : ${c.sizes.map((z) => z.size + (z.qty !== 1 ? '×' + z.qty : '')).join('  ')}</span></div>`).join('')}</div>`).join('')}
    ${S.imp.ok ? `<div class="mono" style="margin-top:12px">${models.length} modèle(s) · ${models.reduce((t, m) => t + m.colors.reduce((a, c) => a + c.sizes.length, 0), 0)} variante(s) · ${total} paire(s)</div>` : ''}`;
}
routes.import = async () => {
  if (!S.imp) S.imp = { text: '', mode: 'add', ok: false };
  S.imp.existing = (await sb.from('models').select('id,name,price_fcfa')).data || [];
  const prev = impPreview();
  return `<div class="pad">${back('produits')}${title('Importer<br>du stock', 'Collez votre liste')}
    <div class="glass" style="padding:12px 14px;margin-top:14px"><b>Stock unique OFFSTEP</b><div class="t2">Les quantités importées alimentent la disponibilité globale du catalogue.</div></div>
    <div class="mono">Mode</div>
    <div class="chips"><button class="chip" aria-pressed="${S.imp.mode === 'add'}" data-act="impMode" data-v="add">Ajouter au stock</button><button class="chip" aria-pressed="${S.imp.mode === 'set'}" data-act="impMode" data-v="set">Remplacer le stock</button></div>
    <label class="mono" for="imp">Votre liste</label>
    <textarea class="inp" id="imp" style="height:220px;padding:14px 16px;font-family:'JetBrains Mono',monospace;font-size:13px" placeholder="Saisissez votre liste de stock ici…" data-input-act="impInput">${esc(S.imp.text)}</textarea>
    <div style="font-size:12px;color:#667085;margin-top:8px;line-height:1.5">Une ligne par modèle (nom | prix | marque facultative), puis une ligne par couleur avec ses pointures. « 42x2 » = 2 paires en 42. Sans « x », c’est 1 paire. Pour fixer une teinte : « Jaune #F2C200 : 39 40 ». Les modèles créés sont <b>masqués</b> jusqu’à ce que vous les publiiez.</div>
    <div id="impPreview">${prev}</div></div>
    <div class="bar" style="bottom:90px"><button class="btn" id="impGo" data-act="impCreate" ${S.imp.ok ? '' : 'disabled'}>Créer le stock</button></div>`;
};
handlers.impInput = (el) => {
  S.imp.text = el.value;
  document.getElementById('impPreview').innerHTML = impPreview();
  document.getElementById('impGo').disabled = !S.imp.ok;
};
handlers.impMode = (el) => { S.imp.mode = el.dataset.v; render(true); };
handlers.impCreate = () => once('imp', async () => {
  const { models, errors } = parseStockBlock(S.imp.text);
  if (errors.length || !models.length) throw new Error('Corrigez les erreurs avant de créer.');
  const r = must(await sb.rpc('import_stock', { p_boutique: 1, p_mode: S.imp.mode, p_data: models }));
  toast(`${r.models_created} modèle(s) créé(s)${r.models_separated ? ` (dont ${r.models_separated} séparé(s) par prix)` : ''} · ${r.variants_created} variante(s) · ${r.units} paire(s)`);
  await autoClassifyQuiet(); // nouveaux modèles : marque et catégorie déduites des noms
  S.imp.text = ''; go('/produits');
});
