/* map.js — ANFR Mensu */
import { renderPopup, POPUP_OPTIONS } from '../shared/popup.js';
import { mensuModel } from './adapter.js';
import { sortSys } from '../shared/config.js';
import { techChip } from '../shared/html.js';

// ── Constantes ────────────────────────────────────────────────────────────────
const COLORS = { add: '#27ae60', del: '#e74c3c', mod: '#f39c12' };

// ── État global ───────────────────────────────────────────────────────────────
let DIFF = null;
let ALL_MARKERS = [];   // [{type, sys:Set, marker}]
let map, clusters;
let activeFilters = { types: new Set(['add','del','mod']), sys: new Set() };
let allSys = new Set();

// ── Carte ─────────────────────────────────────────────────────────────────────
function initMap() {
  map = L.map('map', { zoomControl: true, preferCanvas: true }).setView([46.5, 2.5], 6);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    maxZoom: 19,
  }).addTo(map);

  clusters = {
    add: L.markerClusterGroup({ maxClusterRadius: 50, chunkedLoading: true }),
    del: L.markerClusterGroup({ maxClusterRadius: 50, chunkedLoading: true }),
    mod: L.markerClusterGroup({ maxClusterRadius: 50, chunkedLoading: true }),
  };
  Object.values(clusters).forEach(c => c.addTo(map));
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
function makeMarker(type, d, popup) {
  return L.circleMarker([d.lat, d.lon], {
    radius: 7, color: '#fff', weight: 1.5,
    fillColor: COLORS[type], fillOpacity: 0.85,
  }).bindPopup(popup, POPUP_OPTIONS.wide);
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
function applyFilters() {
  Object.keys(clusters).forEach(t => clusters[t].clearLayers());

  ALL_MARKERS.forEach(({ type, sys, marker }) => {
    if (!activeFilters.types.has(type)) return;
    if (activeFilters.sys.size > 0) {
      const match = [...activeFilters.sys].some(s => sys.has(s));
      if (!match) return;
    }
    clusters[type].addLayer(marker);
  });

  updateFilterCount();
}

function updateFilterCount() {
  let count = 0;
  ALL_MARKERS.forEach(({ type, sys }) => {
    if (!activeFilters.types.has(type)) return;
    if (activeFilters.sys.size > 0 && ![...activeFilters.sys].some(s => sys.has(s))) return;
    count++;
  });
  document.querySelector('#btn-filtres .count-badge').textContent = count;
}

// ── Construction du panneau filtres ──────────────────────────────────────────
function buildFilterPanel() {
  const panel = document.getElementById('panel-filtres');

  // Groupe types
  const statsEl = document.getElementById('filter-types');
  statsEl.innerHTML = [
    ['add', `Ajouts (${DIFF.stats.add})`],
    ['del', `Suppressions (${DIFF.stats.del})`],
    ['mod', `Modifications (${DIFF.stats.mod})`],
  ].map(([t, label]) => `
    <div class="filter-row">
      <input type="checkbox" id="ft-${t}" checked onchange="toggleType('${t}', this.checked)" />
      <label for="ft-${t}"><span class="dot dot-${t}"></span>${label}</label>
    </div>`).join('');

  // Groupe systèmes
  const sysEl = document.getElementById('filter-sys');
  sysEl.innerHTML = sortSys([...allSys]).map(s => `
    <div class="filter-row">
      <input type="checkbox" id="fs-${s.replace(/\s/g,'_')}" onchange="toggleSys('${s}', this.checked)" />
      <label for="fs-${s.replace(/\s/g,'_')}">${techChip(s)}</label>
    </div>`).join('');
}

window.toggleType = (t, checked) => {
  if (checked) activeFilters.types.add(t); else activeFilters.types.delete(t);
  applyFilters();
};

window.toggleSys = (s, checked) => {
  if (checked) activeFilters.sys.add(s); else activeFilters.sys.delete(s);
  applyFilters();
};

window.resetFilters = () => {
  activeFilters = { types: new Set(['add','del','mod']), sys: new Set() };
  document.querySelectorAll('#panel-filtres input[type=checkbox]').forEach(cb => {
    cb.checked = cb.id.startsWith('ft-');
  });
  applyFilters();
};

window.toggleFiltres = () => {
  document.getElementById('panel-filtres').classList.toggle('open');
};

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

  const add = (type, d) => {
    if (d.lat == null || d.lon == null) return;
    const sys = collectSys(type, d);
    sys.forEach(s => allSys.add(s));
    const popup = () => renderPopup(mensuModel(type, d));   // construit à l'ouverture seulement
    const marker = makeMarker(type, d, popup);
    clusters[type].addLayer(marker);
    ALL_MARKERS.push({ type, sys, marker });
  };

  (DIFF.add || []).forEach(d => add('add', d));
  (DIFF.del || []).forEach(d => add('del', d));
  (DIFF.mod || []).forEach(d => add('mod', d));

  buildFilterPanel();
  addLegend();
  updateFilterCount();

  loading.classList.add('hidden');
}

init();
