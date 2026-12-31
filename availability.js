import { S, sb, routes, NAVCONF, handlers, render, persist, go, toast } from './core.js?v=20261221h';
import { esc, fcfa } from './lib.js?v=20261221h';

NAVCONF.home = 'catalogue';
NAVCONF.items = [];
NAVCONF.badge = () => 0;

const clean = (value) => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const safePhoto = (value) => /^https?:\/\//i.test(String(value || '')) ? String(value) : '';
const all = () => S.publicCatalogue || { models: [], photos: [] };
const sizes = Array.from({ length: 11 }, (_, i) => i + 36);

async function loadCatalogue(force = false) {
  if (S.publicCatalogue && !force) return S.publicCatalogue;
  const { data, error } = await sb.rpc('offstep_public_catalogue');
  if (error) throw error;
  if (!data || !Array.isArray(data.models)) throw new Error('Le catalogue est momentanément indisponible.');
  // Défense en profondeur : ne conserve que les champs nécessaires à la vitrine.
  S.publicCatalogue = {
    models: data.models.map((m) => ({
      id: m.id, name: m.name, ref: m.ref, brand: m.brand,
      price_fcfa: m.price_fcfa, description: m.description,
      category_id: m.category_id,
      colors: Array.isArray(m.colors) ? m.colors : [],
    })),
    photos: (Array.isArray(data.photos) ? data.photos : []).map((p) => ({
      id: p.id, model_id: p.model_id, color: p.color,
      url: p.url, thumb_url: p.thumb_url, position: p.position,
    })),
  };
  return S.publicCatalogue;
}

function photosFor(id) {
  return all().photos.filter((p) => Number(p.model_id) === Number(id)).sort((a,b) => (a.position || 0) - (b.position || 0));
}
function photoFor(id, color = '') {
  const photos = photosFor(id);
  return (color && photos.find((p) => clean(p.color) === clean(color))) || photos[0] || null;
}
function photoMarkup(photo, alt, cls = '') {
  const url = safePhoto(photo && (photo.url || photo.thumb_url));
  return url
    ? `<img class="${cls}" src="${esc(url)}" alt="${esc(alt)}" loading="lazy" decoding="async">`
    : `<div class="availability-no-photo ${cls}">OFFSTEP</div>`;
}
function priceMarkup(model) {
  const price = Number(model.price_fcfa);
  return Number.isFinite(price) && price > 0 ? fcfa(price) : 'Prix sur demande';
}
function colorMarkup(colors, selected = '') {
  if (!colors.length) return '<span class="offstep-color-note">Couleurs à confirmer</span>';
  return colors.map((color) => `<button type="button" class="offstep-color-chip ${color === selected ? 'is-selected' : ''}" data-act="publicSelectColor" data-v="${esc(color)}" aria-pressed="${color === selected}"><span class="offstep-color-dot" aria-hidden="true"></span>${esc(color)}</button>`).join('');
}
function filteredModels() {
  const q = clean(S.publicQuery);
  return all().models.filter((m) => {
    const text = clean([m.name, m.brand, m.ref, m.description, ...(m.colors || [])].join(' '));
    return !q || text.includes(q);
  });
}
function cardMarkup(model) {
  const colors = model.colors || [];
  const photo = photoFor(model.id);
  return `<a class="availability-card offstep-product-card" href="#/produit/${encodeURIComponent(model.id)}">
    <div class="availability-card-photo">${photoMarkup(photo, model.name)}
      <span class="availability-card-index">OFFSTEP · COLLECTION</span>
    </div>
    <div class="availability-card-info">
      <div class="availability-brand">${esc(model.brand || 'Sélection OFFSTEP')}</div>
      <h2>${esc(model.name)}</h2>
      <div class="offstep-card-colors">${colors.slice(0, 4).map((c) => `<span>${esc(c)}</span>`).join('')}</div>
      <div class="availability-card-bottom">
        <strong class="offstep-product-price">${priceMarkup(model)}</strong>
        <span class="availability-card-arrow" aria-hidden="true">↗</span>
      </div>
    </div>
  </a>`;
}
function gridMarkup() {
  const models = filteredModels();
  if (!models.length) return '<div class="availability-empty"><strong>Aucun modèle trouvé.</strong><p>Essaie un autre nom ou une autre référence.</p><button class="availability-reset" data-act="publicReset">Effacer la recherche</button></div>';
  return models.map(cardMarkup).join('');
}
function countLabel() {
  const n = filteredModels().length;
  return `${n} modèle${n > 1 ? 's' : ''}`;
}
routes.catalogue = async () => {
  await loadCatalogue();
  return `<section class="availability-page offstep-reseller-page">
    <div class="availability-hero offstep-reseller-hero">
      <div class="availability-eyebrow"><span class="availability-eyebrow-mark"></span> OFFSTEP · ESPACE REVENDEURS</div>
      <h1>Votre prochain<br><span>best-seller.</span></h1>
      <p>Découvrez notre sélection de chaussures et préparez vos demandes de commande en quelques instants.</p>
      <a class="availability-hero-link" href="#availability-results">Découvrir le catalogue <span aria-hidden="true">↓</span></a>
      <div class="offstep-hero-note">CATALOGUE PROFESSIONNEL · FOURNISSEUR DROPSHIPPING</div>
    </div>
    <div class="availability-discovery" id="availability-results">
      <div class="offstep-catalogue-heading">
        <div><span class="availability-results-kicker">LA SÉLECTION OFFSTEP</span><h2>Catalogue professionnel</h2></div>
        <strong id="availabilityCount">${countLabel()}</strong>
      </div>
      <div class="availability-search-wrap">
        <span aria-hidden="true">⌕</span>
        <input class="availability-search" type="search" placeholder="Rechercher un modèle, une marque…" aria-label="Rechercher un modèle" value="${esc(S.publicQuery || '')}" data-input-act="publicSearch">
        <span class="availability-search-hint">RECHERCHER</span>
      </div>
      <div class="availability-grid offstep-product-grid" id="availabilityGrid">${gridMarkup()}</div>
      <div class="offstep-catalogue-footnote">Chaque demande est vérifiée par notre équipe avant confirmation.</div>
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
handlers.publicReset = async () => { S.publicQuery = ''; await render(true); };

routes.produit = async (id) => {
  await loadCatalogue();
  const model = all().models.find((m) => String(m.id) === String(id));
  if (!model) return '<div class="availability-empty availability-page">Ce modèle n’est pas disponible dans le catalogue.</div>';
  const photos = photosFor(model.id);
  if (Number(S.publicPhotoModel) !== Number(model.id)) {
    S.publicPhotoModel = Number(model.id);
    S.publicPhotoIndex = 0;
  }
  const colors = model.colors || [];
  if (!S.publicSelection || String(S.publicSelection.modelId) !== String(model.id)) {
    S.publicSelection = { modelId: model.id, color: colors[0] || 'À confirmer', size: 40, qty: 1 };
  }
  const selection = S.publicSelection;
  if (!selection.color || (colors.length && !colors.includes(selection.color))) selection.color = colors[0] || 'À confirmer';
  const activePhoto = Math.min(Number(S.publicPhotoIndex) || 0, Math.max(0, photos.length - 1));
  const mainPhoto = photos[activePhoto] || photoFor(model.id, selection.color);
  const colorPhotos = colors.map((color) => {
    const photo = photoFor(model.id, color);
    return `<button type="button" class="offstep-color-photo ${color === selection.color ? 'is-selected' : ''}" data-act="publicSelectColor" data-v="${esc(color)}" aria-pressed="${color === selection.color}">
      <span class="offstep-color-photo-image">${photoMarkup(photo, `${model.name} ${color}`)}</span><span>${esc(color)}</span>
    </button>`;
  }).join('');
  return `<section class="availability-page availability-detail offstep-product-detail">
    <a class="availability-back" href="#/catalogue"><span aria-hidden="true">←</span> Retour au catalogue</a>
    <div class="availability-detail-layout">
      <div class="availability-detail-gallery">
        <div class="availability-main-photo">${photoMarkup(mainPhoto, model.name)}</div>
        ${photos.length > 1 ? `<div class="availability-thumbs">${photos.map((p, i) => `<button class="availability-thumb ${i === activePhoto ? 'active' : ''}" data-act="publicPhoto" data-v="${i}" aria-label="Voir la photo ${i + 1}">${photoMarkup(p, '')}</button>`).join('')}</div>` : ''}
      </div>
      <div class="availability-detail-copy">
        <div class="availability-detail-title">
          <div class="availability-brand">${esc(model.brand || 'Sélection OFFSTEP')}</div>
          <h1>${esc(model.name)}</h1>
          ${model.ref ? `<div class="availability-ref">Référence · ${esc(model.ref)}</div>` : ''}
        </div>
        <div class="offstep-detail-price">${priceMarkup(model)} <span>Prix revendeur</span></div>
        ${model.description ? `<p class="availability-description">${esc(model.description)}</p>` : ''}
        <section class="availability-purchase offstep-request-panel">
          <div class="offstep-request-heading"><span>Préparer une demande</span><small>Le stock est vérifié en interne par OFFSTEP.</small></div>
          <label class="availability-filter-label">Couleur souhaitée</label>
          <div class="offstep-color-photo-list">${colorPhotos || '<span class="offstep-color-note">Couleur à confirmer avec OFFSTEP</span>'}</div>
          <label class="availability-filter-label" for="offstepRequestedSize">Pointure souhaitée</label>
          <select id="offstepRequestedSize" class="availability-search offstep-size-select" data-change-act="publicSizeChange">
            ${sizes.map((n) => `<option value="${n}" ${Number(selection.size) === n ? 'selected' : ''}>${n}</option>`).join('')}
          </select>
          <label class="availability-filter-label" for="offstepRequestedQty">Quantité</label>
          <input id="offstepRequestedQty" class="availability-search offstep-qty-input" type="number" min="1" max="99" step="1" value="${Math.max(1, Number(selection.qty) || 1)}" data-change-act="publicQtyChange">
          <div class="availability-purchase-bottom">
            <button class="availability-add-cart" data-act="addPublicCart">Ajouter à ma demande</button>
          </div>
          <small class="offstep-private-stock-note">La confirmation dépend de la vérification interne et des règles de substitution OFFSTEP.</small>
        </section>
      </div>
    </div>
  </section>`;
};
handlers.publicPhoto = async (el) => { S.publicPhotoIndex = Number(el.dataset.v) || 0; await render(true); };
handlers.publicSelectColor = async (el) => {
  S.publicSelection.color = el.dataset.v || '';
  const index = photosFor(S.publicSelection.modelId).findIndex((p) => clean(p.color) === clean(S.publicSelection.color));
  if (index >= 0) S.publicPhotoIndex = index;
  await render(true);
};
handlers.publicSizeChange = (el) => { S.publicSelection.size = Number(el.value) || 40; };
handlers.publicQtyChange = (el) => { S.publicSelection.qty = Math.min(99, Math.max(1, Number(el.value) || 1)); };
handlers.addPublicCart = () => {
  const model = all().models.find((m) => String(m.id) === String(S.publicSelection.modelId));
  if (!model) throw new Error('Ce modèle n’est plus dans le catalogue.');
  const selection = S.publicSelection;
  const item = {
    modelId: model.id,
    name: model.name,
    color: selection.color || 'À confirmer',
    requestedSize: Number(selection.size) || 40,
    size: Number(selection.size) || 40,
    qty: Math.min(99, Math.max(1, Number(selection.qty) || 1)),
    price: Number(model.price_fcfa) || 0,
  };
  const existing = S.cart.items.find((x) => String(x.modelId) === String(item.modelId) && String(x.color || '') === String(item.color || '') && Number(x.requestedSize || x.size) === item.requestedSize);
  if (existing) existing.qty = Math.min(99, Number(existing.qty) + item.qty);
  else S.cart.items.push(item);
  persist();
  toast('Demande ajoutée au panier');
  go('/panier');
};
