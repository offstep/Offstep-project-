// OFFSTEP · icônes en relief (3D) : barre du bas, en-tête, panier, cloche, recherche. Aucune image : tout est dessiné en SVG.
// Couleurs selon le contexte (voir style.css) : graphite au repos, bleu aqua quand l'onglet est actif, argent dans l'en-tête noir.
const sh = '<ellipse class="f-s" cx="24" cy="44.5" rx="14" ry="3"/>';
const ART = {
  home: sh + '<path class="f-d" d="M10 26.5h28V41a3 3 0 0 1-3 3H13a3 3 0 0 1-3-3z"/><path class="f-d" d="M4.5 26 24 9l19.5 17c1.2 1.1.4 3-1.2 3H5.7c-1.6 0-2.4-1.9-1.2-3z"/><path class="f-a" d="M10 24h28v14.5a3 3 0 0 1-3 3H13a3 3 0 0 1-3-3z"/><path class="f-b" d="M4.5 23.5 24 6.5l19.5 17c1.2 1.1.4 3-1.2 3H5.7c-1.6 0-2.4-1.9-1.2-3z"/><rect class="f-k" x="20" y="29" width="8" height="12.5" rx="2.2"/><path class="f-g" d="M8 22.4 24 8.8l5.6 4.9L12 26.2z"/>',
  grid: sh + [[6, 6, 'f-a'], [26, 6, 'f-b'], [6, 26, 'f-b'], [26, 26, 'f-a']].map(([x, y, c]) => `<rect class="f-d" x="${x}" y="${y + 2.5}" width="16" height="16" rx="4.5"/><rect class="${c}" x="${x}" y="${y}" width="16" height="16" rx="4.5"/><rect class="f-g" x="${x + 1.6}" y="${y + 1.4}" width="10" height="5.4" rx="2.7"/>`).join(''),
  camera: sh + '<rect class="f-d" x="4" y="16.5" width="40" height="26" rx="7"/><path class="f-b" d="M16 15l2.6-5.5a2 2 0 0 1 1.8-1.1h7.2a2 2 0 0 1 1.8 1.1L32 15z"/><rect class="f-a" x="4" y="14" width="40" height="26" rx="7"/><circle class="f-k" cx="24" cy="27" r="9.6"/><circle class="f-b" cx="24" cy="27" r="6.4"/><circle class="f-g" cx="21.8" cy="24.6" r="2.4"/><circle class="f-k" cx="37.5" cy="19.5" r="1.8"/><path class="f-g" d="M8 14h32a4 4 0 0 1 4 4v3H4v-3a4 4 0 0 1 4-4z" opacity=".7"/>',
  receipt: sh + '<path class="f-d" d="M12 8.5h24v35l-4-3-4 3-4-3-4 3-4-3-4 3z"/><path class="f-a" d="M12 6h24v35l-4-3-4 3-4-3-4 3-4-3-4 3z"/><rect class="f-k" x="17" y="13" width="14" height="3" rx="1.5"/><rect class="f-k" x="17" y="20" width="14" height="3" rx="1.5"/><rect class="f-k" x="17" y="27" width="8" height="3" rx="1.5"/><path class="f-g" d="M12 6h24v9H12z" opacity=".8"/>',
  user: sh + '<circle class="f-d" cx="24" cy="17.5" r="8.5"/><path class="f-d" d="M7 43.5C7 32 14 29.5 24 29.5s17 2.5 17 14z"/><path class="f-a" d="M7 41C7 30 14 27 24 27s17 3 17 14z"/><circle class="f-b" cx="24" cy="15" r="8.5"/><path class="f-g" d="M17.5 9.8a8.5 8.5 0 0 1 11.6-1.4c-4.5-.6-9 1.8-10.4 7z"/><path class="f-g" d="M10 36c1.2-5 5-7.4 9.5-8.2-4.4 1.4-7.6 4-9.5 8.2z" opacity=".8"/>',
  bag: sh + '<path class="f-d" d="M10 20.5h28l-2 22a3 3 0 0 1-3 2.5H15a3 3 0 0 1-3-2.5z"/><path class="s-b" d="M17 20v-4a7 7 0 0 1 14 0v4"/><path class="f-a" d="M10 18h28l-2 22a3 3 0 0 1-3 2.7H15a3 3 0 0 1-3-2.7z"/><circle class="f-k" cx="18" cy="24.5" r="2"/><circle class="f-k" cx="30" cy="24.5" r="2"/><path class="f-g" d="M10 18h28l-.4 4.6H10.4z" opacity=".8"/>',
  search: sh + '<circle class="s-d" cx="21" cy="23.5" r="11"/><path class="s-d" d="M29.5 32 40 42.5"/><circle class="f-lens" cx="21" cy="21" r="10"/><circle class="f-g" cx="21" cy="21" r="9" opacity=".3"/><circle class="s-a" cx="21" cy="21" r="11"/><path class="s-a" d="M29.5 29.5 40 40"/><path class="s-g" d="M14.2 18.6a7.2 7.2 0 0 1 5-4.9"/>',
  bell: sh + '<path class="f-d" d="M24 8.5c-7.5 0-11 5.5-11 12.5v6.5L9 34h30l-4-6.5V21c0-7-3.5-12.5-11-12.5z"/><path class="f-b" d="M19 36a5 5 0 0 0 10 0z"/><path class="f-a" d="M24 6c-7.5 0-11 5.5-11 12.5V25L9 31.5h30L35 25v-6.5C35 11.5 31.5 6 24 6z"/><path class="f-g" d="M17 11.5c2-2.6 5.2-3.6 8.4-3.3-3.2.7-6.6 3.2-7.6 8z"/>',
  card: sh + '<rect class="f-d" x="4" y="13.5" width="40" height="28" rx="6"/><rect class="f-a" x="4" y="11" width="40" height="28" rx="6"/><rect class="f-k" x="4" y="17.5" width="40" height="6.5"/><rect class="f-b" x="9" y="29" width="12" height="5.5" rx="2.2"/><path class="f-g" d="M10 11h28a6 6 0 0 1 6 6H4a6 6 0 0 1 6-6z" opacity=".5"/>',
  box: sh + '<path class="f-b" d="M24 5 42 14.5 24 24 6 14.5z"/><path class="f-a" d="M6 14.5 24 24v19L6 33.5z"/><path class="f-d" d="M42 14.5 24 24v19l18-9.5z"/><path class="f-k" d="M15 9.8 33 19.3v4.9L15 14.7z" opacity=".55"/><path class="f-g" d="M24 5 42 14.5l-6 3.2L18 8.2z" opacity=".85"/>',
  more: sh + [9, 24, 39].map((x) => `<circle class="f-d" cx="${x}" cy="26.6" r="5.8"/><circle class="f-a" cx="${x}" cy="24" r="5.8"/><circle class="f-g" cx="${x - 1.8}" cy="21.8" r="2.3"/>`).join(''),
};
// clé de l'onglet (ou son nom affiché) → icône
const KEY = { accueil: 'home', catalogue: 'grid', photos: 'camera', commandes: 'receipt', compte: 'user', panier: 'bag', paiements: 'card', paiement: 'card', stocks: 'box', stock: 'box', plus: 'more', recherche: 'search', notifications: 'bell' };
const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
export const hasIcon = (k, label) => KEY[norm(k)] || KEY[norm(label)] || null;
export const icon3d = (name) => (ART[name] ? `<svg class="i3" viewBox="0 0 48 48" width="30" height="30" aria-hidden="true" focusable="false">${ART[name]}</svg>` : '');

const stops = (id, a, b, x2 = 1, y2 = 1) => `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
const DEFS = stops('gGrA', '#7A8294', '#2B303B') + stops('gGrB', '#9AA2B2', '#454B59') + stops('gGrD', '#1B1F29', '#07080C')
  + stops('gAqA', '#B4E1FF', '#2F72EE') + stops('gAqB', '#D6F0FF', '#68AAFF') + stops('gAqD', '#2358C4', '#122C73')
  + stops('gSiA', '#FFFFFF', '#AEB7C7') + stops('gSiB', '#FFFFFF', '#D9DFEA') + stops('gSiD', '#7B8497', '#4A5160')
  + '<linearGradient id="gGl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".85"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>'
  + '<radialGradient id="gSh"><stop offset="0" stop-color="#0A0C14" stop-opacity=".34"/><stop offset="1" stop-color="#0A0C14" stop-opacity="0"/></radialGradient>';
function sprite() {
  if (document.getElementById('i3-defs')) return;
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.id = 'i3-defs'; s.setAttribute('width', '0'); s.setAttribute('height', '0'); s.setAttribute('aria-hidden', 'true'); s.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
  s.innerHTML = '<defs>' + DEFS + '</defs>'; document.body.prepend(s);
}
function fill(root = document) { root.querySelectorAll('[data-i3]').forEach((el) => { if (!el._i3) { el._i3 = 1; el.innerHTML = icon3d(el.dataset.i3); } }); }

if (typeof document !== 'undefined') {
  sprite(); fill();
  // la barre du bas demande ses icônes à cette fonction (voir renderNav dans core.js)
  window.__icon3d = (k, label) => { const n = hasIcon(k, label); return n ? icon3d(n) : ''; };
  new MutationObserver(() => fill()).observe(document.body, { childList: true, subtree: true });
}
