import { S, sb, routes, NAVCONF, handlers, render } from './core.js';
import { esc } from './lib.js';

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

function cardMarkup(model) {
  const size = S.publicSize || null;
  const qty = totalFor(model.id, size);
  const state = availability(qty);
  return `<a class="availability-card" href="#/produit/${model.id}">
    <div class="availability-card-photo">${photoMarkup(firstPhoto(model.id), model.name)}</div>
    <div class="availability-card-info">
      <div class="availability-brand">${esc(model.brand || 'Sneakers')}</div>
      <h2>${esc(model.name)}</h2>
      <div class="availability-stock ${state.cls}"><span class="availability-dot"></span>${state.label}</div>
      <div class="availability-qty">${quantityLabel(qty)}${size ? ` · pointure ${size}` : ''}</div>
    </div>
  </a>`;
}

function filteredModels() {
  const q = clean(S.publicQuery);
  return all().models.filter((m) => {
    const text = clean([m.name, m.brand, m.ref, m.description].join(' '));
    const hasSize = !S.publicSize || variantsFor(m.id).some((v) => Number(v.size) === Number(S.publicSize));
    return (!q || text.includes(q)) &&
      (!S.publicBrand || clean(m.brand) === clean(S.publicBrand)) &&
      hasSize;
  });
}
function gridMarkup() {
  const models = filteredModels();
  if (!models.length) return '<div class="availability-empty">Aucune paire ne correspond à cette recherche.</div>';
  return models.map(cardMarkup).join('');
}
function countLabel() {
  const n = filteredModels().length;
  return `${n} modèle${n > 1 ? 's' : ''}`;
}

routes.catalogue = async () => {
  await loadCatalogue();
  const brands = [...new Set(all().models.map((m) => m.brand).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'));
  const sizes = [...new Set(all().variants.map((v) => Number(v.size)).filter((n) => n > 0))].sort((a, b) => a - b);
  return `<section class="availability-page">
    <div class="availability-hero">
      <div class="availability-eyebrow">OFFSTEP · CATALOGUE</div>
      <h1>La paire que tu cherches.<br><span>Son stock, en direct.</span></h1>
      <p>Explore les modèles et vérifie les couleurs et pointures disponibles dans l'ensemble de nos boutiques.</p>
    </div>
    <div class="availability-search-wrap">
      <span aria-hidden="true">⌕</span>
      <input class="availability-search" type="search" placeholder="Rechercher une paire, une marque…" aria-label="Rechercher une paire" value="${esc(S.publicQuery || '')}" data-input-act="publicSearch">
    </div>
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
    <div class="availability-results-head"><span id="availabilityCount">${countLabel()}</span><span>Stocks cumulés · toutes boutiques</span></div>
    <div class="availability-grid" id="availabilityGrid">${gridMarkup()}</div>
    <div class="availability-footnote">Disponibilité calculée à partir des stocks enregistrés. Elle peut évoluer à tout moment.</div>
  </section>`;
};

handlers.publicSearch = (el) => {
  S.publicQuery = el.value;
  const grid = document.getElementById('availabilityGrid');
  const count = document.getElementById('availabilityCount');
  if (grid) grid.innerHTML = gridMarkup();
  if (count) count.textContent = countLabel();
};
handlers.publicBrand = async (el) => { S.publicBrand = el.dataset.v || ''; await render(true); };
handlers.publicSize = async (el) => { S.publicSize = Number(el.dataset.v) || null; await render(true); };

routes.produit = async (id) => {
  await loadCatalogue();
  const model = all().models.find((m) => Number(m.id) === Number(id));
  if (!model) return '<div class="availability-empty availability-page">Cette paire est introuvable ou n’est plus publiée.</div>';
  if (Number(S.publicPhotoModel) !== Number(model.id)) {
    S.publicPhotoModel = Number(model.id);
    S.publicPhotoIndex = 0;
  }
  const variants = variantsFor(model.id);
  const photos = photosFor(model.id).slice().sort((a, b) => (a.position || 0) - (b.position || 0));
  const colors = [...new Set(variants.map((v) => v.color).filter(Boolean))];
  const qty = totalFor(model.id);
  const state = availability(qty);
  const activePhoto = Math.min(Number(S.publicPhotoIndex) || 0, Math.max(0, photos.length - 1));
  const mainPhoto = photos[activePhoto] || firstPhoto(model.id);
  const grouped = colors.map((color) => {
    const rows = variants.filter((v) => v.color === color).sort((a, b) => Number(a.size) - Number(b.size));
    return `<section class="availability-color-group">
      <h3>${esc(color)}</h3>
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
    <a class="availability-back" href="#/catalogue">← Retour au catalogue</a>
    <div class="availability-detail-gallery">
      <div class="availability-main-photo">${photoMarkup(mainPhoto, model.name)}</div>
      ${photos.length > 1 ? `<div class="availability-thumbs">${photos.map((p, i) => `<button class="availability-thumb ${i === activePhoto ? 'active' : ''}" data-act="publicPhoto" data-v="${i}" aria-label="Voir la photo ${i + 1}">${photoMarkup(p, '')}</button>`).join('')}</div>` : ''}
    </div>
    <div class="availability-detail-title">
      <div class="availability-brand">${esc(model.brand || 'Sneakers')}</div>
      <h1>${esc(model.name)}</h1>
      ${model.ref ? `<div class="availability-ref">Référence · ${esc(model.ref)}</div>` : ''}
    </div>
    <div class="availability-total-card">
      <div><span class="availability-filter-label">Disponibilité globale</span><strong class="availability-stock ${state.cls}"><span class="availability-dot"></span>${state.label}</strong></div>
      <b>${quantityLabel(qty)}</b>
      <small>Quantité cumulée dans toutes les boutiques OFFSTEP.</small>
    </div>
    ${model.description ? `<p class="availability-description">${esc(model.description)}</p>` : ''}
    <div class="availability-variants-head"><h2>Couleurs et pointures</h2><p>Vérifie la disponibilité de chaque pointure.</p></div>
    ${grouped || '<div class="availability-empty">Les pointures ne sont pas encore renseignées pour ce modèle.</div>'}
  </section>`;
};
handlers.publicPhoto = async (el) => {
  S.publicPhotoIndex = Number(el.dataset.v) || 0;
  await render(true);
};
