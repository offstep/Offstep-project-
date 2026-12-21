import { S, sb, routes, NAVCONF, handlers, render, persist, go, toast } from './core.js?v=20261221e';
import { esc, fcfa } from './lib.js?v=20261221e';

NAVCONF.home = 'catalogue';
NAVCONF.items = [];
NAVCONF.badge = () => 0;

const clean = (value) => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const photoUrl = (value) => /^https?:\/\//i.test(String(value || '')) ? String(value) : '';
const all = () => S.publicCatalogue || { models: [], variants: [], photos: [] };

async function loadCatalogue(force = false) {
  if (S.publicCatalogue && !force) return S.publicCatalogue;
  const { data, error } = await sb.rpc('offstep_public_catalogue');
  if (error) throw error;
  if (!data || !Array.isArray(data.models) || !Array.isArray(data.variants)) {
    throw new Error('Le catalogue est momentanément indisponible.');
  }
  S.publicCatalogue = {
    models: data.models,
    variants: data.variants,
    photos: Array.isArray(data.photos) ? data.photos : [],
  };
  return S.publicCatalogue;
}

const variantsFor = (id) => all().variants.filter((v) => Number(v.model_id) === Number(id));
const photosFor = (id) => all().photos.filter((p) => Number(p.model_id) === Number(id));
const totalFor = (id, size = null) => variantsFor(id)
  .filter((v) => size == null || Number(v.size) === Number(size))
  .reduce((sum, v) => sum + Math.max(0, Number(v.qty) || 0), 0);

function availability(qty) {
  if (qty <= 0) return { label: 'Épuisé', cls: 'out' };
  if (qty <= 2) return { label: 'Stock limité', cls: 'low' };
  return { label: 'Disponible', cls: 'ok' };
}
function quantityLabel(qty) {
  return qty > 0 ? `${qty} paire${qty > 1 ? 's' : ''} disponible${qty > 1 ? 's' : ''}` : 'Aucune paire disponible';
}
function firstPhoto(id) {
  return photosFor(id).slice().sort((a, b) => (a.position || 0) - (b.position || 0))[0] || null;
}
function photoMarkup(photo, alt, cls = '') {
  const url = photoUrl(photo && photo.url);
  return url
    ? `<img class="${cls}" src="${esc(url)}" alt="${esc(alt)}" loading="lazy" decoding="async">`
    : `<div class="availability-no-photo ${cls}">OFFSTEP</div>`;
}
function stackedPhotoMarkup(photo, alt) {
  const url = photoUrl(photo && photo.url);
  if (!url) return '<div class="availability-no-photo">OFFSTEP</div>';
  return `<img class="availability-card-bg" src="${esc(url)}" alt="" aria-hidden="true" loading="lazy" decoding="async">
    <img class="availability-card-fg" src="${esc(url)}" alt="${esc(alt)}" loading="lazy" decoding="async">`;
}

function cardMarkup(model) {
  const size = S.publicSize || null;
  const qty = totalFor(model.id, size);
  const state = availability(qty);
  const photo = firstPhoto(model.id);
  return `<a class="availability-card" href="#/produit/${model.id}">
    <div class="availability-card-photo">${stackedPhotoMarkup(photo, model.name)}
      <span class="availability-card-index">OFFSTEP SELECT</span>
    </div>
    <div class="availability-card-info">
      <div class="availability-brand">${esc(model.brand || 'Sneakers')}</div>
      <h2>${esc(model.name)}</h2>
      <div class="availability-card-bottom">
        <div class="availability-stock ${state.cls}"><span class="availability-dot"></span>${state.label}</div>
        <span class="availability-card-arrow" aria-hidden="true">↗</span>
      </div>
      ${model.price_fcfa ? `<div class="availability-card-price">${fcfa(model.price_fcfa)}</div>` : ''}
      <div class="availability-qty">${quantityLabel(qty)}${size ? ` · pointure ${size}` : ''}</div>
    </div>
  </a>`;
}

function filteredModels() {
  const q = clean(S.publicQuery);
  return all().models.filter((m) => {
    const text = clean([m.name, m.brand, m.ref, m.description].join(' '));
    const rows = variantsFor(m.id);
    const hasSize = !S.publicSize || rows.some((v) => Number(v.size) === Number(S.publicSize));
    const hasStock = !S.publicAvailableOnly || rows.some((v) => Number(v.qty) > 0 && (!S.publicSize || Number(v.size) === Number(S.publicSize)));
    return (!q || text.includes(q)) &&
      (!S.publicBrand || clean(m.brand) === clean(S.publicBrand)) &&
      hasSize && hasStock;
  });
}
function gridMarkup() {
  const models = filteredModels();
  if (!models.length) return '<div class="availability-empty"><strong>Aucun résultat pour le moment.</strong><p>Essaie une autre marque, une autre pointure ou enlève le filtre de disponibilité.</p><button class="availability-reset" data-act="publicReset">Réinitialiser les filtres</button></div>';
  return models.map(cardMarkup).join('');
}
function countLabel() {
  const n = filteredModels().length;
  return `${n} modèle${n > 1 ? 's' : ''}`;
}
function filterMarkup(brands, sizes) {
  return `<div class="availability-toolbar">
    <div class="availability-filter-block">
      <div class="availability-filter-label">Marques</div>
      <div class="availability-chips">
        <button class="availability-chip ${!S.publicBrand ? 'active' : ''}" data-act="publicBrand" data-v="">Toutes</button>
        ${brands.map((b) => `<button class="availability-chip ${clean(S.publicBrand) === clean(b) ? 'active' : ''}" data-act="publicBrand" data-v="${esc(b)}">${esc(b)}</button>`).join('')}
      </div>
    </div>
    <div class="availability-filter-block">
      <div class="availability-filter-label">Pointure</div>
      <div class="availability-chips">
        <button class="availability-chip ${!S.publicSize ? 'active' : ''}" data-act="publicSize" data-v="">Toutes</button>
        ${sizes.map((n) => `<button class="availability-chip ${Number(S.publicSize) === n ? 'active' : ''}" data-act="publicSize" data-v="${n}">${n}</button>`).join('')}
      </div>
    </div>
    <div class="availability-filter-actions">
      <button class="availability-stock-filter ${S.publicAvailableOnly ? 'active' : ''}" data-act="publicAvailable" aria-pressed="${!!S.publicAvailableOnly}">
        <span class="availability-filter-check">${S.publicAvailableOnly ? '✓' : ''}</span> Disponibles uniquement
      </button>
      <button class="availability-reset-link" data-act="publicReset">Effacer</button>
    </div>
  </div>`;
}

routes.catalogue = async () => {
  await loadCatalogue();
  const brands = [...new Set(all().models.map((m) => m.brand).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'));
  const sizes = [...new Set(all().variants.map((v) => Number(v.size)).filter((n) => n > 0))].sort((a, b) => a - b);
  return `<section class="availability-page">
    <div class="availability-hero">
      <div class="availability-eyebrow"><span class="availability-eyebrow-mark"></span> LE CATALOGUE OFFSTEP</div>
      <h1>Trouve ta paire.<br><span>Vérifie son stock.</span></h1>
      <p>Explore les modèles, compare les couleurs et consulte les pointures disponibles chez OFFSTEP.</p>
      <a class="availability-hero-link" href="#availability-results">Explorer le catalogue <span aria-hidden="true">↓</span></a>
    </div>
    <div class="availability-discovery" id="availability-results">
      <div class="availability-search-wrap">
        <span aria-hidden="true">⌕</span>
        <input class="availability-search" type="search" placeholder="Nom d’une paire, marque, référence…" aria-label="Rechercher une paire" value="${esc(S.publicQuery || '')}" data-input-act="publicSearch">
        <span class="availability-search-hint">RECHERCHER</span>
      </div>
      ${filterMarkup(brands, sizes)}
      <div class="availability-results-head"><div><span class="availability-results-kicker">SÉLECTION OFFSTEP</span><strong id="availabilityCount">${countLabel()}</strong></div><span>Disponibilité globale · Stock OFFSTEP</span></div>
      <div class="availability-grid" id="availabilityGrid">${gridMarkup()}</div>
      <div class="availability-footnote"><span class="availability-footnote-mark"></span> Les disponibilités sont calculées à partir des stocks enregistrés et peuvent évoluer à tout moment.</div>
    </div>
  </section>`;
};

function refreshResults() {
  const grid = document.getElementById('availabilityGrid');
  const count = document.getElementById('availabilityCount');
  if (grid) grid.innerHTML = gridMarkup();
  if (count) count.textContent = countLabel();
}
handlers.publicSearch = (el) => { S.publicQuery = el.value; refreshResults(); };
handlers.publicBrand = async (el) => { S.publicBrand = el.dataset.v || ''; await render(true); };
handlers.publicSize = async (el) => { S.publicSize = Number(el.dataset.v) || null; await render(true); };
handlers.publicAvailable = async () => { S.publicAvailableOnly = !S.publicAvailableOnly; await render(true); };
handlers.publicReset = async () => {
  S.publicQuery = ''; S.publicBrand = ''; S.publicSize = null; S.publicAvailableOnly = false;
  await render(true);
};

routes.produit = async (id) => {
  await loadCatalogue();
  const model = all().models.find((m) => Number(m.id) === Number(id));
  if (!model) return '<div class="availability-empty availability-page">Cette paire est introuvable ou n’est plus publiée.</div>';
  if (Number(S.publicPhotoModel) !== Number(model.id)) {
    S.publicPhotoModel = Number(model.id);
    S.publicPhotoIndex = 0;
  }
  const variants = variantsFor(model.id);
  const colors = [...new Set(variants.map((v) => v.color).filter(Boolean))];
  const photos = photosFor(model.id).slice().sort((a, b) => (a.position || 0) - (b.position || 0));
  if (!S.publicSelection || Number(S.publicSelection.modelId) !== Number(model.id)) {
    const firstAvailable = variants.find((v) => Number(v.qty) > 0) || variants[0] || null;
    S.publicSelection = { modelId: Number(model.id), color: firstAvailable ? firstAvailable.color : (variants[0] && variants[0].color) || '', size: firstAvailable ? Number(firstAvailable.size) : null, qty: 1 };
  }
  const selection = S.publicSelection;
  const colorRows = variants.filter((v) => v.color === selection.color).sort((a, b) => Number(a.size) - Number(b.size));
  const selectedVariant = colorRows.find((v) => Number(v.size) === Number(selection.size));
  const selectedQty = selectedVariant ? Math.max(0, Number(selectedVariant.qty) || 0) : 0;
  const purchasable = !!selectedVariant && selectedQty > 0 && Number(model.price_fcfa) > 0;
  const purchaseMarkup = `<section class="availability-purchase">
    <div class="availability-purchase-top"><div><span class="availability-filter-label">Prix</span><strong>${model.price_fcfa ? fcfa(model.price_fcfa) : 'Prix à confirmer'}</strong></div><span class="availability-stock ${selectedQty > 0 ? availability(selectedQty).cls : 'out'}"><span class="availability-dot"></span>${selectedQty > 0 ? quantityLabel(selectedQty) : 'Indisponible'}</span></div>
    <div class="availability-filter-label">Couleur</div>
    <div class="availability-chips">${colors.map((c) => `<button class="availability-chip ${c === selection.color ? 'active' : ''}" data-act="publicSelectColor" data-v="${esc(c)}">${esc(c)}</button>`).join('')}</div>
    <div class="availability-filter-label" style="margin-top:12px">Pointure</div>
    <div class="availability-chips">${colorRows.map((v) => `<button class="availability-chip ${Number(v.size) === Number(selection.size) ? 'active' : ''}" ${Number(v.qty) <= 0 ? 'disabled' : ''} data-act="publicSelectSize" data-v="${Number(v.size)}">${Number(v.size)} ${Number(v.qty) <= 0 ? '· Épuisé' : ''}</button>`).join('')}</div>
    <div class="availability-purchase-bottom"><div class="availability-qty-control"><button data-act="publicQtyDec" aria-label="Diminuer">−</button><strong>${selection.qty}</strong><button data-act="publicQtyInc" aria-label="Augmenter">+</button></div>
    <button class="availability-add-cart" data-act="addPublicCart" ${purchasable ? '' : 'disabled'}>Ajouter au panier</button></div>
    <small>La disponibilité sera vérifiée à nouveau au moment de la validation.</small>
  </section>`;
  const qty = totalFor(model.id);
  const state = availability(qty);
  const activePhoto = Math.min(Number(S.publicPhotoIndex) || 0, Math.max(0, photos.length - 1));
  const mainPhoto = photos[activePhoto] || firstPhoto(model.id);
  const grouped = colors.map((color) => {
    const rows = variants.filter((v) => v.color === color).sort((a, b) => Number(a.size) - Number(b.size));
    const colorQty = rows.reduce((sum, v) => sum + Math.max(0, Number(v.qty) || 0), 0);
    const colorState = availability(colorQty);
    return `<section class="availability-color-group">
      <div class="availability-color-head"><h3>${esc(color)}</h3><span class="availability-stock ${colorState.cls}"><span class="availability-dot"></span>${colorState.label}</span></div>
      <div class="availability-size-list">
        ${rows.map((v) => {
          const n = Math.max(0, Number(v.qty) || 0);
          const s = availability(n);
          return `<div class="availability-size-row">
            <strong>${Number(v.size)}</strong>
            <span class="availability-stock ${s.cls}"><span class="availability-dot"></span>${s.label}</span>
            <small>${quantityLabel(n)}</small>
          </div>`;
        }).join('')}
      </div>
    </section>`;
  }).join('');
  return `<section class="availability-page availability-detail">
    <a class="availability-back" href="#/catalogue"><span aria-hidden="true">←</span> Retour au catalogue</a>
    <div class="availability-detail-layout">
      <div class="availability-detail-gallery">
        <div class="availability-main-photo">${photoMarkup(mainPhoto, model.name)}</div>
        ${photos.length > 1 ? `<div class="availability-thumbs">${photos.map((p, i) => `<button class="availability-thumb ${i === activePhoto ? 'active' : ''}" data-act="publicPhoto" data-v="${i}" aria-label="Voir la photo ${i + 1}">${photoMarkup(p, '')}</button>`).join('')}</div>` : ''}
      </div>
      <div class="availability-detail-copy">
        <div class="availability-detail-title">
          <div class="availability-brand">${esc(model.brand || 'Sneakers')}</div>
          <h1>${esc(model.name)}</h1>
          ${model.ref ? `<div class="availability-ref">Référence · ${esc(model.ref)}</div>` : ''}
        </div>
        <div class="availability-total-card">
          <div><span class="availability-filter-label">Disponibilité globale</span><strong class="availability-stock ${state.cls}"><span class="availability-dot"></span>${state.label}</strong></div>
          <b>${quantityLabel(qty)}</b>
          <small>Quantité disponible dans le stock unique OFFSTEP.</small>
        </div>
        ${model.description ? `<p class="availability-description">${esc(model.description)}</p>` : ''}
        ${purchaseMarkup}
        <div class="availability-variants-head"><h2>Couleurs & pointures</h2><p>Consulte le stock disponible pour chaque déclinaison.</p></div>
        ${grouped || '<div class="availability-empty">Les pointures ne sont pas encore renseignées pour ce modèle.</div>'}
      </div>
    </div>
  </section>`;
};
handlers.publicPhoto = async (el) => {
  S.publicPhotoIndex = Number(el.dataset.v) || 0;
  await render(true);
};

handlers.publicSelectColor = async (el) => {
  const rows = variantsFor(S.publicSelection.modelId).filter((v) => v.color === el.dataset.v).sort((a, b) => Number(a.size) - Number(b.size));
  const first = rows.find((v) => Number(v.qty) > 0) || rows[0];
  S.publicSelection.color = el.dataset.v;
  S.publicSelection.size = first ? Number(first.size) : null;
  S.publicSelection.qty = 1;
  await render(true);
};
handlers.publicSelectSize = async (el) => { S.publicSelection.size = Number(el.dataset.v); S.publicSelection.qty = 1; await render(true); };
handlers.publicQtyInc = async () => {
  const v = variantsFor(S.publicSelection.modelId).find((x) => x.color === S.publicSelection.color && Number(x.size) === Number(S.publicSelection.size));
  S.publicSelection.qty = Math.min(Math.max(1, Number(v && v.qty) || 1), Number(S.publicSelection.qty || 1) + 1);
  await render(true);
};
handlers.publicQtyDec = async () => { S.publicSelection.qty = Math.max(1, Number(S.publicSelection.qty || 1) - 1); await render(true); };
handlers.addPublicCart = () => {
  const model = all().models.find((m) => Number(m.id) === Number(S.publicSelection.modelId));
  const v = variantsFor(S.publicSelection.modelId).find((x) => x.color === S.publicSelection.color && Number(x.size) === Number(S.publicSelection.size));
  const qty = Math.max(1, Number(S.publicSelection.qty) || 1);
  if (!model || !v || Number(v.qty) < qty || !Number(model.price_fcfa)) throw new Error('Cette pointure n’est plus disponible.');
  const existing = S.cart.items.find((x) => Number(x.variantId) === Number(v.id));
  if (existing) existing.qty = Math.min(Number(v.qty), existing.qty + qty);
  else S.cart.items.push({ variantId: v.id, modelId: model.id, name: model.name, color: v.color, size: Number(v.size), qty, price: Number(model.price_fcfa) });
  persist();
  const count = document.getElementById('cartCount');
  if (count) { count.textContent = S.cart.items.reduce((n, x) => n + Number(x.qty || 0), 0); count.hidden = false; }
  toast('Paire ajoutée au panier');
  go('/panier');
};
