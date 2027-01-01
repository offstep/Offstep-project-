import { sb, S, routes, go } from './core.js';
import { esc, fcfa, fmtDate } from './lib.js';
import { unpaidProductAmount, unpaidProductsTotal } from './unpaid-products.js';

const readUnpaidOrders = async () => {
  const { data, error } = await sb.from('orders')
    .select('id,number,reseller_id,shoes_total,socks_total,laces_total,status,payment_status,created_at')
    .not('status', 'in', '(annulee,refusee)')
    .not('payment_status', 'in', '(paye,a_rembourser,rembourse,annule)')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data || [];
};

export async function loadUnpaidProductsTotal() {
  return unpaidProductsTotal(await readUnpaidOrders());
}

routes.produitsimpayes = async () => {
  const rows = await readUnpaidOrders();
  const ids = [...new Set(rows.map((row) => row.reseller_id).filter(Boolean))];
  let profiles = [];
  if (ids.length) {
    const { data, error } = await sb.from('profiles').select('id,name,phone').in('id', ids);
    if (error) throw error;
    profiles = data || [];
  }
  const byId = Object.fromEntries(profiles.map((profile) => [profile.id, profile]));
  const total = unpaidProductsTotal(rows);
  const dueRows = rows.filter((row) => unpaidProductAmount(row) > 0);
  return `<div class="pad">
    <a href="#/accueil" aria-label="Retour" style="display:inline-block;font-size:28px;min-height:44px">‹</a>
    <h1 class="h1" style="font-size:30px;margin-top:8px">Produits impayés</h1>
    <div class="mono" style="margin-top:8px">Montant des produits restant à régler à OFFSTEP</div>
    <div class="glass" style="padding:18px;margin-top:16px">
      <div class="mono">TOTAL PRODUITS IMPAYÉS</div>
      <div style="font-size:34px;font-weight:600;letter-spacing:-1px;margin-top:8px">${fcfa(total)}</div>
    </div>
    <div class="sec">Détail par commande</div>
    <div class="stack">${dueRows.map((row) => {
      const reseller = byId[row.reseller_id] || {};
      const products = Number(row.shoes_total || 0) + Number(row.socks_total || 0) + Number(row.laces_total || 0);
      return `<article class="glass" style="padding:16px">
        <div class="row"><b>N° ${esc(row.number)}</b><span class="mono">${esc(fmtDate(row.created_at))}</span></div>
        <div style="font-size:13px;color:#667085;margin-top:6px">${esc(reseller.name || 'Revendeur')}</div>
        <div class="kv" style="margin-top:10px"><span>Produits à régler</span><b>${fcfa(products)}</b></div>
        <div class="mono" style="margin-top:6px">Paiement : ${esc(row.payment_status || 'en_attente')}</div>
      </article>`;
    }).join('') || '<div class="glass" style="padding:18px">Aucun produit impayé.</div>'}</div>
  </div>`;
};
