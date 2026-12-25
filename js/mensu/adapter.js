// adapters/mensu.js — diff mensuel ANFR (station → antennes → émetteurs → bandes)
// → modèle de popup commun (voir shared/popup.js)
//
// Un popup = un exploitant sur un site, avec toutes ses entrées {kind, d}.
// kind : 'add' | 'del' | 'mod'. Les formes longues (antennes, ant, emr…) et les
// formes courtes de diff.json sont toutes deux acceptées.

import { formatDate, formatHeight } from '../shared/html.js';
import { statesFromSets } from '../shared/azimuth.js';
import { sortSys } from '../shared/config.js';
import { actionCodes } from './normalize.js';

const FIELD_LABELS = {
  nat: 'Nature', haut: 'Hauteur (m)', prop: 'Propriétaire', exp: 'Exploitant',
  lieu: 'Lieu', adr: 'Adresse', cp: 'Code postal', insee: 'INSEE',
  dt_impl: 'Date implantation', dt_mod: 'Date modification', dt_svc: 'Date service',
  lat: 'Latitude', lon: 'Longitude',
  type: 'Type antenne', dim: 'Dimension (m)', ray: 'Rayon', az: 'Azimut (°)', alt: 'Altitude bas (m)',
  sys: 'Système',
};

const KIND_BADGE = {
  add: { kind: 'add', label: 'Ajout' },
  del: { kind: 'del', label: 'Suppression' },
  mod: { kind: 'mod', label: 'Modification' },
  on: { kind: 'add', label: 'Activation' },
};

// Une modification qui n'est qu'une activation est annoncée comme telle.
function badgeKey({ kind, d }) {
  if (kind !== 'mod' || Object.keys(d.diff).length) return kind;
  const codes = actionCodes(kind, d);
  const tweaked = d['ant~'].some(a => Object.keys(a.diff).length);
  return codes.length === 1 && codes[0] === 'all' && !tweaked ? 'on' : kind;
}

const plural = (n, one, many = `${one}s`) => (n > 1 ? many : one);
const fmtValue = (k, v) => (v != null && k.startsWith('dt_') ? formatDate(v) : v);

function diffItems(diff = {}, skip = []) {
  return Object.entries(diff)
    .filter(([k]) => !skip.includes(k))
    .map(([k, [before, after]]) => ({
      kind: 'diff', label: FIELD_LABELS[k] || k,
      old: fmtValue(k, before), new: fmtValue(k, after) ?? null,
    }));
}

const antMeta = a => [
  a.type,
  a.az != null ? `Az. ${a.az}°` : '',
  a.alt != null ? `Alt. ${a.alt} m` : '',
  a.dim != null ? `Dim. ${a.dim} m` : '',
].filter(Boolean);

// ANFR fournit parfois des bandes vides ({}) : on les écarte plutôt que d'afficher « undefined ».
const emrBands = e => (e.ban || e.bandes || [])
  .map(b => ({ from: b.fd ?? b.f_debut, to: b.ff ?? b.f_fin, unit: b.u || b.unite }))
  .filter(b => b.from != null || b.to != null);

const emitterItem = (e, status) => ({
  kind: 'emitter', status,
  sys: e.sys || e.systeme || '',
  date: e.dt_svc || e.date_service || '',
  bands: emrBands(e),
});

const antennaItem = (a, status) => {
  const emrs = a.emr || a.emetteurs || [];
  return {
    kind: 'antenna', status,
    id: a.aer || a.aer_id || '',
    meta: antMeta({
      type: a.type || a.type_antenne,
      az: a.az ?? a.azimut, alt: a.alt ?? a.alt_bas, dim: a.dim ?? a.dimension,
    }),
    systems: [...new Set(emrs.map(e => e.sys || e.systeme).filter(Boolean))],
    children: emrs.map(e => emitterItem(e)),
  };
};

// Activations et extinctions ont leur propre section : ici, le reste seulement.
const hasEmitterDetail = e => Object.keys(e.diff).length || e['ban+'].length || e['ban-'].length;
const hasAntennaDetail = a => Object.keys(a.diff).length || a['emr+']?.length
  || a['emr-']?.length || a['emr~'].some(hasEmitterDetail);

function modifiedAntennaItem(a) {
  const ctx = a.ctx || {};
  const children = [...diffItems(a.diff)];

  if (a['emr+']?.length) {
    children.push({ kind: 'label', status: 'added', text: '+ Émetteurs ajoutés' },
      ...a['emr+'].map(e => emitterItem(e, 'added')));
  }
  if (a['emr-']?.length) {
    children.push({ kind: 'label', status: 'deleted', text: '- Émetteurs supprimés' },
      ...a['emr-'].map(e => emitterItem(e, 'deleted')));
  }
  const modified = (a['emr~'] || []).filter(hasEmitterDetail);
  if (modified.length) {
    children.push({ kind: 'label', status: 'modified', text: '~ Émetteurs modifiés' });
    modified.forEach(e => {
      const sys = e.diff?.sys ? `${e.diff.sys[0]} → ${e.diff.sys[1]}` : (e.sys || '?');
      const sub = [...diffItems(e.diff, ['sys'])];
      if (e['ban+']?.length) sub.push({ kind: 'label', status: 'added', text: '+ Bandes' }, { kind: 'bands', bands: emrBands({ ban: e['ban+'] }) });
      if (e['ban-']?.length) sub.push({ kind: 'label', status: 'deleted', text: '- Bandes' }, { kind: 'bands', bands: emrBands({ ban: e['ban-'] }) });
      children.push({ kind: 'emitter', sys, children: sub });
    });
  }
  return { kind: 'antenna', status: 'modified', id: a.aer, meta: antMeta(ctx), systems: ctx.sys || [], children };
}

// ── Azimuts (dessinés autour de l'icône, pas dans le popup) ──────────────────

// Antennes à large ouverture : secteur. Tout le reste (parabole FH, Yagi…) : flèche.
const SECTOR_TYPES = /panneau|faisceaux? orientable/i;
const shapeOf = type => (SECTOR_TYPES.test(type || '') ? 'sector' : 'beam');
const normAngle = v => ((Number(v) % 360) + 360) % 360;
// ANFR : rayonnement 'N' = non directif → cercle. Le câble rayonnant (tunnels…) n'en est pas un.
const isOmni = (ray, type) => ray === 'N' && !/c[aâ]ble rayonnant/i.test(type || '');

/** États d'azimut avant/après, toutes entrées du marqueur confondues, séparés par forme. */
export function mensuAzimuthStates(entries) {
  const before = { sector: [], beam: [] }, after = { sector: [], beam: [] };
  const omni = { before: false, after: false };
  const push = (side, az, type, ray, when) => {
    if (isOmni(ray, type)) omni[when] = true;
    else if (az != null && az !== '') side[shapeOf(type)].push(normAngle(az));
  };
  const pushAnt = (side, a) => push(side, a.az ?? a.azimut, a.type || a.type_antenne,
    a.ray, side === before ? 'before' : 'after');

  entries.forEach(({ kind, d }) => {
    if (kind === 'add') (d.ant || d.antennes || []).forEach(a => pushAnt(after, a));
    else if (kind === 'del') (d.ant || d.antennes || []).forEach(a => pushAnt(before, a));
    else {
      (d['ant+'] || []).forEach(a => pushAnt(after, a));
      (d['ant-'] || []).forEach(a => pushAnt(before, a));
      (d['ant~'] || []).forEach(a => {
        const ctx = a.ctx || {};
        const [az0, az1] = a.diff?.az || [ctx.az, ctx.az];
        const [type0, type1] = a.diff?.type || [ctx.type, ctx.type];
        const [ray0, ray1] = a.diff?.ray || [ctx.ray, ctx.ray];
        push(before, az0, type0, ray0, 'before');
        push(after, az1, type1, ray1, 'after');
      });
    }
  });

  const circle = omni.before || omni.after
    ? [{ angle: null, shape: 'omni', state: !omni.after ? 'removed' : !omni.before ? 'added' : 'unchanged' }]
    : [];
  return [...circle, ...['sector', 'beam'].flatMap(shape =>
    statesFromSets(before[shape], after[shape]).map(s => ({ ...s, shape })))];
}

// ── Modèle de popup ──────────────────────────────────────────────────────────

/** Sections repliables, une par type d'action, communes à toutes les stations du marqueur. */
function buildSections(entries) {
  const several = entries.length > 1;
  const withStation = (d, items) => (several && items.length
    ? [{ kind: 'label', text: `Station n° ${d.sta}` }, ...items]
    : items);

  const section = (status, pick, title) => {
    let count = 0;
    const items = entries.flatMap(({ kind, d }) => {
      const picked = pick(kind, d);
      if (!picked) return [];
      count += picked.count;
      return withStation(d, picked.items);
    });
    return items.length ? [{ status, title: title(count), items, collapsible: true }] : [];
  };

  const wholeStation = (wanted, status) => (kind, d) => {
    if (kind !== wanted) return null;
    const ants = d.ant || d.antennes || [];
    return {
      count: ants.length,
      items: ants.length
        ? ants.map(a => antennaItem(a, status))
        : [{ kind: 'text', text: `Station n° ${d.sta} : aucune antenne détaillée` }],
    };
  };
  const antennas = (key, make) => (kind, d) => (kind === 'mod' && d[key]?.length
    ? { count: d[key].length, items: d[key].map(make) }
    : null);
  const fields = (kind, d) => {
    if (kind !== 'mod') return null;
    const items = diffItems(d.diff);
    return { count: items.length, items };
  };
  const ants = n => `${n} ${plural(n, 'antenne')}`;

  // Une ligne par couple système + date, même si plusieurs antennes sont concernées.
  const switched = (test, label) => (kind, d) => {
    if (kind !== 'mod') return null;
    const found = new Map();
    d['ant~'].forEach(a => a['emr~'].filter(test).forEach(e =>
      found.set(`${e.sys}|${e.on}`, { kind: 'emitter', sys: e.sys, date: e.on || '' })));
    const items = sortSys([...new Set([...found.values()].map(i => i.sys))])
      .flatMap(sys => [...found.values()].filter(i => i.sys === sys));
    if (label === 'on' && d.activation) {
      items.push({ kind: 'text', text: `Station mise en service le ${formatDate(d.activation)}` });
    }
    return { count: items.length, items };
  };
  const systems = (kindTest) => {
    const names = entries.flatMap(({ kind, d }) => (kind === 'mod'
      ? d['ant~'].flatMap(a => a['emr~'].filter(kindTest).map(e => e.sys))
      : []));
    const list = sortSys([...new Set(names)]).join(', ');
    return list ? ` : ${list}` : '';
  };
  const changedAntennas = (kind, d) => {
    if (kind !== 'mod') return null;
    const list = d['ant~'].filter(hasAntennaDetail);
    return { count: list.length, items: list.map(modifiedAntennaItem) };
  };

  return [
    ...section('added', switched(e => e.on, 'on'), () => `Activation${systems(e => e.on)}`),
    ...section('deleted', switched(e => e.off, 'off'), () => `Extinction${systems(e => e.off)}`),
    ...section('added', wholeStation('add', 'added'), n => `+ Ajout de station (${ants(n)})`),
    ...section('deleted', wholeStation('del', 'deleted'), n => `- Suppression de station (${ants(n)})`),
    ...section('modified', fields, n => `~ ${n} ${plural(n, 'champ')} ${plural(n, 'modifié')}`),
    ...section('added', antennas('ant+', a => antennaItem(a, 'added')), n => `+ ${ants(n)} ${plural(n, 'ajoutée')}`),
    ...section('deleted', antennas('ant-', a => antennaItem(a, 'deleted')), n => `- ${ants(n)} ${plural(n, 'supprimée')}`),
    ...section('modified', changedAntennas, n => `~ ${ants(n)} ${plural(n, 'modifiée')}`),
  ];
}

/** @param {{kind:'add'|'del'|'mod', d:object}[]} entries  même exploitant, même position */
export function mensuModel(entries) {
  // Les informations du pied de popup viennent de préférence d'une station encore présente.
  const { d } = entries.find(e => e.kind !== 'del') || entries[0];
  const operator = d.exp || d.exploitant || '';
  const stations = entries.map(e => e.d.sta);

  return {
    support: {
      idLabel: 'Station n°',
      id: stations.length > 1 ? `${d.sta} (+${stations.length - 1})` : d.sta,
      // supportId : absent du diff mensuel (STA_NM_ANFR ≠ SUP_ID) → pas de carte-fh ni de partage
      operator,
      address: [d.adr || d.adresse, d.lieu && `(${d.lieu})`, d.cp || d.code_postal].filter(Boolean).join(' ') || 'Adresse non renseignée',
      lat: d.lat, lon: d.lon,
      type: d.nat || d.nature,
      height: formatHeight(d.haut),
      owner: d.prop || d.proprietaire,
      badges: [...new Set(entries.map(badgeKey))].map(k => KIND_BADGE[k]),
      details: [
        ['Exploitant', operator],
        ['Stations', stations.length > 1 ? stations.join(', ') : ''],
        ['INSEE', d.insee],
        ['Date implantation', formatDate(d.dt_impl || d.date_implantation)],
        ['Date service', formatDate(d.dt_svc || d.date_service)],
        ['Latitude / Longitude', d.lat != null ? `${d.lat}, ${d.lon}` : ''],
      ],
    },
    sections: buildSections(entries),
  };
}
