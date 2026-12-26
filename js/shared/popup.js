// shared/popup.js — rendu commun des popups (hebdo + mensu)
//
// Les adaptateurs (js/adapters/*.js) transforment les données de chaque projet en
// un « modèle de popup » ; ce module ne connaît que ce modèle.
//
// ── Modèle ───────────────────────────────────────────────────────────────────
// PopupModel = {
//   support: {
//     idLabel,            // 'Support n°' | 'Station n°'
//     id,                 // identifiant affiché
//     supportId?,         // identifiant SUP ANFR (carte-fh, partage) — absent si inconnu
//     operator,           // exploitant (clé de CONFIG.operators, sinon MISC)
//     operatorLabel?,     // nom de l'exploitant écrit dans le bandeau
//     address, lat, lon,
//     type?, height?, owner?,         // pied de popup
//     details?: [[label, valeur]],    // bloc repliable « Détails du support »
//     badges?: [{ kind, label }]      // kind : zb | new | add | del | mod
//   },
//   sections: [{ title, status?, bare?, collapsible?, items: Item[] }],  // status : added | deleted | modified
//   extras?: Item[],                  // après le bloc de contenu
//   azimuths?: [{ angle, state }]     // diagramme dans le popup (voir azimuth.js)
// }
// Item =
//   { kind:'text', text, note? }
//   { kind:'diff', label, old, new?, hint? }          // new absent → « ancienne valeur » seule
//   { kind:'label', text, status? }
//   { kind:'bands', bands:[{from,to,unit}], status?, sys? }
//   { kind:'group', status, type, omni, azimuths:[angle], systems:[…],
//     emitters:[{sys,bands,dates}], dateLabel, changes:[diff|bands], specs:[…] }
//   { kind:'azimuth-change', changes:[{frequency, oldValue, newValue}] }
//   { kind:'azimuth-list', title, entries:[{label, value}] }

import { CONFIG, RNC_OPERATORS, operatorConfig, cellmapperIds } from './config.js';
import { esc, formatDate, techChip, frNum } from './html.js';
import { parseAzimuths, formatAzimuthList, azimuthSvg, azimuthLegend } from './azimuth.js';
import { sortSys } from './config.js';

export const POPUP_OPTIONS = {
  narrow: { maxWidth: 320 },
  wide:   { maxWidth: 380, maxHeight: 460, className: 'popup--wide' },
};

const cx = (...c) => c.filter(Boolean).join(' ');
const INLINE_KINDS = new Set(['text', 'diff']);

// ── Items ────────────────────────────────────────────────────────────────────
function renderDiff(it) {
  if (it.new === undefined) {
    // Style hebdo : seule l'ancienne valeur est connue, la nouvelle est ailleurs dans le popup
    return `${esc(it.label)} :<br><strong>${esc(it.old || 'N/A')}</strong>${it.hint ? `<br><br><em>${esc(it.hint)}</em>` : ''}`;
  }
  const empty = '(vide)';
  return `<div class="diff-row"><span class="diff-key">${esc(it.label)}</span>` +
    `<del class="diff-old">${esc(it.old ?? empty)}</del>` +
    `<span class="diff-arrow"><span aria-hidden="true">→</span><span class="visually-hidden"> devient </span></span>` +
    `<ins class="diff-new">${esc(it.new ?? empty)}</ins></div>`;
}

function renderBands(bands = []) {
  const UNIT = { M: 'MHz', K: 'kHz', G: 'GHz' };
  return bands.map(b =>
    `<div class="band-line"><span aria-hidden="true">↝ </span>${b.from != null && b.to != null && b.from !== b.to ? `${esc(frNum(b.from))} – ${esc(frNum(b.to))}` : esc(frNum(b.from ?? b.to))} ${esc(UNIT[b.unit] || b.unit || '')}</div>`
  ).join('');
}

function renderAzimuthChange(changes) {
  if (!changes.length) return '';
  const sig = new Set(changes.map(c =>
    `${parseAzimuths(c.oldValue).join('|')}->${parseAzimuths(c.newValue).join('|')}`));
  if (sig.size === 1) {
    const c = changes[0];
    const oldA = parseAzimuths(c.oldValue), newA = parseAzimuths(c.newValue);
    const oldSet = new Set(oldA), newSet = new Set(newA);
    const note = oldA.length > newA.length
      ? (oldA.length - newA.length > 1 ? 'Secteurs supprimés' : 'Secteur supprimé')
      : oldA.length < newA.length
        ? (newA.length - oldA.length > 1 ? 'Secteurs ajoutés' : 'Secteur ajouté')
        : [...oldSet].some(a => !newSet.has(a)) ? 'Secteurs modifiés' : '';
    return `<div class="azimut-change-details azimut-change-details--simple">
        <div class="azimut-change-heading">Changement d’azimut commun aux fréquences</div>
        <div class="azimut-change-summary"><span class="azimut-old">${esc(formatAzimuthList(c.oldValue))}</span><span class="azimut-arrow">→</span><span class="azimut-new">${esc(formatAzimuthList(c.newValue))}</span>${note ? ` <span class="azimut-change-note">(${note})</span>` : ''}</div>
      </div>`;
  }
  const rows = (field, cls) => changes.map(c => `
      <div class="azimut-change-row">
        <span class="azimut-change-frequency">${esc(c.frequency)}</span>
        <span class="azimut-change-value ${cls}">${esc(formatAzimuthList(c[field]))}</span>
      </div>`).join('');
  return `<div class="azimut-change-details">
      <div class="azimut-change-heading">Azimuts concernés</div>
      <div class="azimut-change-table" data-azimut-mode="old">${rows('oldValue', 'azimut-old')}</div>
      <div class="azimut-change-table" data-azimut-mode="new" hidden>${rows('newValue', 'azimut-new')}</div>
      <button type="button" class="azimut-toggle" data-azimut-mode="old" aria-pressed="false">Afficher les nouveaux azimuts</button>
    </div>`;
}

function renderItems(items = []) {
  if (!items.length) return '';
  return items.every(i => INLINE_KINDS.has(i.kind))
    ? items.map(renderItem).join('<br>')
    : items.map(renderItem).join('');
}

function renderChange(c) {
  const sys = c.sys ? `${techChip(c.sys)} ` : '';
  if (c.kind !== 'bands') return `<div class="change-row">${sys}${renderDiff(c)}</div>`;
  const label = c.status === 'added' ? '+ Bandes' : '− Bandes';
  return `<div class="change-row">${sys}<span class="label-sm ${esc(c.status)}">${label}</span>${renderBands(c.bands)}</div>`;
}

/** Antennes de même type portant les mêmes technos : replié sur « type · azimuts · technos ». */
function renderGroup(g) {
  const direction = g.omni ? 'Non directif'
    : g.azimuths.length ? `Az. ${g.azimuths.map(a => `${a}°`).join(' · ')}` : 'Azimut non renseigné';
  const chips = g.systems.map(techChip).join(' ');
  const head = `<span class="ant-title">${esc(g.type)} · ${esc(direction)}</span>` +
    (chips ? `<span class="ant-systems">${chips}</span>` : '');

  // En modification, les bandes actuelles ne sont pas connues : seuls les changements comptent.
  const body = g.changes.map(renderChange).join('') +
    g.emitters.map(e => `<div class="emr-block">
        <div class="emr-title">${techChip(e.sys)}${e.dates.length ? `<span class="emr-date">${esc(g.dateLabel)} ${esc(e.dates.map(formatDate).join(', '))}</span>` : ''}</div>
        ${renderBands(e.bands)}
      </div>`).join('') +
    (g.specs.length ? `<div class="ant-meta">${esc(g.specs.join(' · '))}</div>` : '');

  const cls = cx('ant-block', g.status);
  return body
    ? `<details class="${cls}"><summary>${head}</summary>${body}</details>`
    : `<div class="${cls}">${head}</div>`;
}

function renderItem(it) {
  switch (it.kind) {
    case 'text':
      return `${esc(it.text)}${it.note ? `<br> ${esc(it.note)}` : ''}`;
    case 'diff':
      return renderDiff(it);
    case 'label':
      return `<div class="${cx('label-sm', it.status)}">${esc(it.text)}</div>`;
    case 'bands':
      return renderBands(it.bands);
    case 'group':
      return renderGroup(it);
    case 'azimuth-change':
      return renderAzimuthChange(it.changes);
    case 'azimuth-list':
      return `<div class="azimut-actions"><div class="azimut-titre">${esc(it.title)}</div><div class="azimut-valeurs">${
        it.entries.map(e => `<span class="azimut-legende">${esc(e.label)}: ${esc(formatAzimuthList(e.value))}</span>`).join('')
      }</div></div>`;
    default:
      return '';
  }
}

function renderSection(s) {
  const body = renderItems(s.items);
  if (!body) return '';
  if (s.bare) return body;
  if (s.collapsible) {
    return `<details class="${cx('action-groupe', 'popup-action', s.status)}">
      <summary class="action-titre">${esc(s.title)}</summary>
      <div>${body}</div>
    </details>`;
  }
  return `<div class="${cx('action-groupe', s.status)}">
      <div class="action-titre">${esc(s.title)}</div>
      <div>${body}</div>
    </div>`;
}

// ── Coquille commune ─────────────────────────────────────────────────────────
function bandeau(sp) {
  const link = `https://data.anfr.fr/visualisation/map/?id=observatoire_2g_3g_4g&location=17,${sp.lat},${sp.lon}`;
  const color = CONFIG.operators[sp.operator]?.color || '#000000';
  return `<div class="bandeau" style="background-color:${color};">
      ${sp.operatorLabel ? `<span class="bandeau-exploitant">${esc(sp.operatorLabel)}</span>` : ''}
      <a href="${link}" target="_blank" rel="noopener">${esc(sp.idLabel)}${esc(sp.id)}</a>
    </div>`;
}

function icons(sp, opts) {
  const base = CONFIG.baseIconUrl;
  const ext = (href, img, alt) =>
    `<a href="${href}" target="_blank" rel="noopener" class="icone" title="${alt}"><img loading="lazy" src="${base}${img}" alt="${alt}"></a>`;
  const out = [
    ext(`https://cartoradio.fr/index.html#/cartographie/lonlat/${sp.lon}/${sp.lat}`, 'cartoradio.svg', 'Cartoradio'),
    ext(`https://www.google.fr/maps/place/${sp.lat},${sp.lon}`, 'maps.svg', 'Google Maps'),
  ];
  if (RNC_OPERATORS.includes(sp.operator)) out.push(ext(`https://rncmobile.net/site/${sp.lat},${sp.lon}`, 'rnc.avif', 'RNC Mobile'));
  const cm = cellmapperIds(sp.operator, sp.address);
  if (cm) out.push(ext(`https://www.cellmapper.net/map?MCC=${cm.mcc}&MNC=${cm.mnc}&type=LTE&latitude=${sp.lat}&longitude=${sp.lon}&zoom=16`, 'cellmapper.avif', 'Cellmapper'));
  if (sp.supportId) {
    out.push(ext(`https://carte-fh.lafibre.info/index.php?no_sup_init=${encodeURIComponent(sp.supportId)}`, 'carte-fh.avif', 'Carte-FH'));
    if (opts.share) {
      out.push(`<button type="button" class="icone" data-share-support="${esc(sp.supportId)}" data-share-operator="${esc(sp.operator)}" title="Partager ce support"><img loading="lazy" src="${base}share.svg" alt="Partager ce support"></button>`);
    }
  }
  return `<div class="icone-container">${out.join('')}</div>`;
}

function title(sp) {
  const badges = (sp.badges || []).map(b =>
    `<span class="popup-badge popup-badge--${esc(b.kind)}">${esc(b.label)}</span>`).join('');
  return `<div class="titre"><strong>${esc(sp.address)}</strong>${badges ? `<br><span class="popup-badge-row">${badges}</span>` : ''}</div>`;
}

function details(sp) {
  const rows = (sp.details || []).filter(([, v]) => v != null && v !== '');
  if (!rows.length) return '';
  return `<details class="popup-details"><summary>Détails du support</summary><dl>${
    rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')
  }</dl></details>`;
}

function azimuthBlock(states, operator) {
  if (!states?.length) return '';
  return `<div class="azimut-bloc"><div class="azimut-titre">Azimuts</div><div class="azimut-rendu">${azimuthSvg(states, { operator, variant: 'diagram' })}<div class="azimut-valeurs">${azimuthLegend(states, operator)}</div></div></div>`;
}

function footer(sp) {
  const text = [sp.type, sp.height, sp.owner].filter(Boolean).join(' - ');
  return text ? `<div class="titre">${esc(text)}</div>` : '';
}

/** @param {PopupModel} model  @param {{share?:boolean}} opts */
export function renderPopup(model, opts = {}) {
  const sp = model.support;
  const logo = `${CONFIG.baseIconUrl}opes/L_${operatorConfig(sp.operator).id}.avif`;
  return `
      <div class="popup-operator-bg" style="--logo-url: url('${logo}');">
        ${bandeau(sp)}
        <div class="popup-content-wrapper">
          ${icons(sp, opts)}
          ${title(sp)}
          ${details(sp)}
          <div class="contenu">${model.sections.map(renderSection).join('')}</div>
          ${renderItems(model.extras)}
          ${azimuthBlock(model.azimuths, sp.operator)}
          ${footer(sp)}
        </div>
      </div>
    `;
}

// ── Interactions (délégation : une seule fois, quel que soit le nombre de popups) ──
if (typeof document !== 'undefined') {
  document.addEventListener('click', e => {
    const toggle = e.target.closest('.azimut-toggle');
    if (toggle) {
      const box = toggle.closest('.azimut-change-details');
      if (!box) return;
      const next = toggle.dataset.azimutMode === 'new' ? 'old' : 'new';
      box.querySelectorAll('.azimut-change-table').forEach(t => { t.hidden = t.dataset.azimutMode !== next; });
      toggle.dataset.azimutMode = next;
      toggle.setAttribute('aria-pressed', String(next === 'new'));
      toggle.textContent = next === 'old' ? 'Afficher les nouveaux azimuts' : 'Afficher les anciens azimuts';
      return;
    }
    const share = e.target.closest('[data-share-support]');
    if (share && typeof window.shareLocation === 'function') {
      window.shareLocation(share.dataset.shareSupport, share.dataset.shareOperator);
    }
  });
}
