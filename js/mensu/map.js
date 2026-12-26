/* map.js — ANFR Mensu */
import { renderPopup, POPUP_OPTIONS } from '../shared/popup.js';
import { mensuModel, mensuAzimuthStates } from './adapter.js';
import { normalizeEntry, actionCodes } from './normalize.js';
import { azimuthSvg } from '../shared/azimuth.js';
import { CONFIG, operatorConfig, sortSys } from '../shared/config.js';
import { esc, techChip } from '../shared/html.js';
import { showNotification, copyToClipboard } from '../core/notifications.js';

// ── Constantes ────────────────────────────────────────────────────────────────
const AZIMUTH_PREF = 'mensu-azimuts';
const KIND_LABELS = { add: 'ajout', del: 'suppression', mod: 'modification' };

// ── État global ───────────────────────────────────────────────────────────────
let DIFF = null;
let SITES = [];   // un par (exploitant, position) : {operator, entries, types, sys, marker}
let map, cluster;
let allSys = new Set();
let filters = defaultFilters();
let showAzimuths = readAzimuthPref();

function defaultFilters() {
  return {
    types: new Set(['add', 'del', 'mod']),
    mode: 'any',                    // 'any' (au moins un) | 'exclusive'
    sys: new Set(allSys),           // mode 'any' : tout coché par défaut
    exclusiveSys: new Set(),        // mode 'exclusive' : rien de coché par défaut
    match: 'contains',              // 'contains' | 'exact'
  };
}

function readAzimuthPref() {
  try { return localStorage.getItem(AZIMUTH_PREF) !== 'off'; } catch { return true; }
}

// ── Carte ─────────────────────────────────────────────────────────────────────
function initMap() {
  map = L.map('map', { zoomControl: true, preferCanvas: true }).setView([46.5, 2.5], 6);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    maxZoom: 19,
  }).addTo(map);

  cluster = L.markerClusterGroup({ maxClusterRadius: 50, chunkedLoading: true });
  cluster.addTo(map);

  // Un bloc déplié agrandit le popup vers le haut : on recadre la carte.
  map.on('popupopen', ({ popup }) => {
    const el = popup.getElement();
    if (el.dataset.toggleBound) return;
    el.dataset.toggleBound = '1';
    el.addEventListener('toggle', () => popup._adjustPan?.(), true);
  });
}

// ── Collecte des systèmes d'un item ──────────────────────────────────────────
function collectSys(type, d) {
  const s = new Set();
  const addFromAnts = ants => ants.forEach(a => {
    (a.emr || a.emetteurs || []).forEach(e => { const v = e.sys||e.systeme; if(v) s.add(v); });
  });
  if (type === 'add' || type === 'del') {
    addFromAnts(d.ant || d.antennes || []);
  } else {
    addFromAnts(d['ant+'] || []);
    addFromAnts(d['ant-'] || []);
    (d['ant~'] || []).forEach(a => {
      (a.ctx?.sys || []).forEach(v => s.add(v));
      (a['emr+'] || []).forEach(e => { if(e.sys) s.add(e.sys); });
      (a['emr-'] || []).forEach(e => { if(e.sys) s.add(e.sys); });
      (a['emr~'] || []).forEach(e => {
        if(e.sys) s.add(e.sys);
        if(e.diff?.sys) { s.add(e.diff.sys[0]); s.add(e.diff.sys[1]); }
      });
    });
  }
  return s;
}

// ── Création d'un marker ─────────────────────────────────────────────────────
/** ex. byt_all.svg ; plusieurs actions différentes → byt.svg ; exploitant sans icône → misc_*.svg */
function iconUrl(site) {
  const codes = new Set(site.entries.flatMap(e => actionCodes(e.kind, e.d)));
  const suffix = codes.size === 1 ? `_${[...codes][0]}` : '';
  return `${CONFIG.baseIconUrl}${operatorConfig(site.operator).id}${suffix}.svg`;
}

function makeIcon(site) {
  const overlay = showAzimuths
    ? azimuthSvg(mensuAzimuthStates(site.entries), { operator: site.operator, variant: 'overlay' })
    : '';
  return L.divIcon({
    className: 'antenna-marker',
    html: `${overlay}<img src="${iconUrl(site)}" alt="" aria-hidden="true">`,
    iconSize: [120, 120],
    iconAnchor: [60, 60],
    popupAnchor: [0, -24],
  });
}

function makeMarker(site) {
  const { d } = site.entries[0];
  const actions = [...site.types].map(t => KIND_LABELS[t]).join(', ');
  return L.marker([d.lat, d.lon], {
    icon: makeIcon(site),
    title: `${site.operator || 'Exploitant inconnu'} — ${actions}`,
  }).bindPopup(
    () => renderPopup(mensuModel(site.entries), { share: true }),   // construit à l'ouverture seulement
    // pas de maxHeight Leaflet : la hauteur est bornée en CSS pour suivre les blocs dépliés
    {
      maxWidth: POPUP_OPTIONS.wide.maxWidth, className: POPUP_OPTIONS.wide.className,
      autoPanPaddingTopLeft: [10, 60],   // ne pas passer sous le bouton Filtres
    }
  );
}

// ── Partage d'un support (?sup=…&op=…) ───────────────────────────────────────
window.shareLocation = (supportId, operator) => {
  const url = new URL(location.href);       // conserve ?diff= s'il est présent
  url.searchParams.set('sup', supportId);
  url.searchParams.set('op', operator);
  copyToClipboard(url.toString());
};

function openSharedSupport() {
  const params = new URLSearchParams(location.search);
  const supportId = params.get('sup');
  if (!supportId) return;
  const site = SITES.find(s => s.operator === (params.get('op') || '')
    && s.entries.some(({ d }) => d.sup === supportId));
  if (!site) {
    showNotification('Support introuvable dans cette mise à jour', 'error');
    return;
  }
  // chunkedLoading : le marqueur peut ne pas être encore dans le cluster
  const show = () => (site.marker.__parent
    ? cluster.zoomToShowLayer(site.marker, () => site.marker.openPopup())
    : setTimeout(show, 100));
  show();
}

// ── Chargement des données ────────────────────────────────────────────────────
async function loadDiff() {
  const qs = new URLSearchParams(location.search).get('diff');
  const candidates = [qs, 'diff.json'].filter(Boolean);
  for (const url of candidates) {
    try {
      const r = await fetch(url);
      if (r.ok) return r.json();
    } catch {}
  }
  return null;
}

// ── Filtrage ─────────────────────────────────────────────────────────────────
function matchesFilters({ entries, sys }) {
  const ofType = entries.filter(e => filters.types.has(e.kind));
  if (!ofType.length) return false;

  if (filters.mode === 'exclusive') {
    const wanted = [...filters.exclusiveSys];
    if (!wanted.length) return true;
    return wanted.every(s => sys.has(s)) && (filters.match !== 'exact' || sys.size === wanted.length);
  }

  // « Au moins un » : tout coché = aucun filtre (y compris les entrées sans système)
  if (filters.sys.size === allSys.size) return true;
  return ofType.some(e => [...e.sys].some(s => filters.sys.has(s)));
}

function applyFilters() {
  const visible = SITES.filter(matchesFilters);
  cluster.clearLayers();
  cluster.addLayers(visible.map(s => s.marker));
  document.querySelector('#btn-filtres .count-badge').textContent = visible.length;
}

// ── Construction du panneau filtres ──────────────────────────────────────────
function checkboxRows(container, values, checked, labelHtml, onChange) {
  container.innerHTML = values.map((v, i) => `
    <div class="filter-row">
      <label><input type="checkbox" data-index="${i}"${checked.has(v) ? ' checked' : ''} />${labelHtml(v)}</label>
    </div>`).join('');
  container.querySelectorAll('input').forEach(cb => cb.addEventListener('change', () => {
    onChange(values[cb.dataset.index], cb.checked);
    syncToggleAll();
    applyFilters();
  }));
}

function syncToggleAll() {
  document.getElementById('btn-sys-toggle').textContent = filters.sys.size ? 'Tout décocher' : 'Tout cocher';
}

function renderFilterPanel() {
  const toggle = set => (v, on) => (on ? set.add(v) : set.delete(v));
  const systems = sortSys([...allSys]);

  checkboxRows(document.getElementById('filter-types'), ['add', 'del', 'mod'], filters.types,
    t => `<span class="dot dot-${t}"></span>${{ add: 'Ajouts', del: 'Suppressions', mod: 'Modifications' }[t]} (${esc(DIFF.stats[t])})`,
    toggle(filters.types));
  checkboxRows(document.getElementById('filter-sys'), systems, filters.sys, techChip, toggle(filters.sys));
  checkboxRows(document.getElementById('filter-sys-exclusive'), systems, filters.exclusiveSys, techChip, toggle(filters.exclusiveSys));

  document.querySelector(`input[name="filterMode"][value="${filters.mode}"]`).checked = true;
  document.querySelector(`input[name="matchMode"][value="${filters.match}"]`).checked = true;
  document.getElementById('group-any').hidden = filters.mode !== 'any';
  document.getElementById('group-exclusive').hidden = filters.mode !== 'exclusive';
  document.getElementById('toggle-azimuts').checked = showAzimuths;
  syncToggleAll();
}

function bindFilterPanel() {
  const button = document.getElementById('btn-filtres');
  button.addEventListener('click', () => {
    const open = document.getElementById('panel-filtres').classList.toggle('open');
    button.setAttribute('aria-expanded', String(open));
  });

  document.querySelectorAll('input[name="filterMode"], input[name="matchMode"]').forEach(radio =>
    radio.addEventListener('change', () => {
      if (radio.name === 'filterMode') filters.mode = radio.value;
      else filters.match = radio.value;
      renderFilterPanel();
      applyFilters();
    }));

  document.getElementById('btn-sys-toggle').addEventListener('click', () => {
    if (filters.sys.size) filters.sys.clear();
    else allSys.forEach(s => filters.sys.add(s));
    renderFilterPanel();
    applyFilters();
  });

  document.getElementById('toggle-azimuts').addEventListener('change', e => {
    showAzimuths = e.target.checked;
    try { localStorage.setItem(AZIMUTH_PREF, showAzimuths ? 'on' : 'off'); } catch {}
    SITES.forEach(site => site.marker.setIcon(makeIcon(site)));
  });

  document.getElementById('btn-filtres-reset').addEventListener('click', () => {
    filters = defaultFilters();
    renderFilterPanel();
    applyFilters();
  });
}

// ── Légende ───────────────────────────────────────────────────────────────────
function addLegend() {
  const fmt = s => s.length === 6
    ? ['Jan','Fév','Mar','Avr','Mai','Jun','Jul','Aoû','Sep','Oct','Nov','Déc'][+s.slice(4)-1] + ' ' + s.slice(0,4)
    : s;

  const legend = L.control({ position: 'bottomright' });
  legend.onAdd = () => {
    const div = L.DomUtil.create('div');
    div.style.cssText = 'background:white;padding:10px 14px;border-radius:6px;box-shadow:0 1px 5px rgba(0,0,0,.3);font-size:13px;line-height:1.9';
    div.innerHTML = `<b style="display:block;margin-bottom:4px">ANFR Mensu — ${fmt(DIFF.old)} → ${fmt(DIFF.new)}</b>
      <span class="dot dot-add"></span> Ajouts (${DIFF.stats.add})<br>
      <span class="dot dot-del"></span> Suppressions (${DIFF.stats.del})<br>
      <span class="dot dot-mod"></span> Modifications (${DIFF.stats.mod})`;
    return div;
  };
  legend.addTo(map);
}

// ── Init principale ───────────────────────────────────────────────────────────
async function init() {

  initMap();

  const loading = document.getElementById('loading-overlay');
  loading.querySelector('p').textContent = 'Chargement du diff…';

  DIFF = await loadDiff();
  if (!DIFF) {
    loading.querySelector('p').textContent = 'diff.json introuvable. Placez-le à la racine ou passez ?diff=url';
    return;
  }

  loading.querySelector('p').textContent = 'Construction des marqueurs…';

  const sites = new Map();
  if (DIFF.format !== 2) {
    console.warn('diff.json à l’ancien format : à régénérer avec anfr_mensu/compare.py.');
  }
  ['add', 'del', 'mod'].forEach(kind => {
    DIFF[kind] = (DIFF[kind] || []).map(d => normalizeEntry(kind, d));
  });
  ['add', 'del', 'mod'].forEach(kind => DIFF[kind].forEach(d => {
    if (d.lat == null || d.lon == null) return;
    const operator = d.exp || d.exploitant || '';
    const key = `${d.lat},${d.lon},${operator}`;
    if (!sites.has(key)) sites.set(key, { operator, entries: [], types: new Set(), sys: new Set() });
    const site = sites.get(key);
    const sys = collectSys(kind, d);
    sys.forEach(s => { site.sys.add(s); allSys.add(s); });
    site.types.add(kind);
    site.entries.push({ kind, d, sys });
  }));

  SITES = [...sites.values()];
  SITES.forEach(site => { site.marker = makeMarker(site); });

  filters = defaultFilters();
  renderFilterPanel();
  bindFilterPanel();
  addLegend();
  applyFilters();

  loading.classList.add('hidden');
  openSharedSupport();
}

init();
