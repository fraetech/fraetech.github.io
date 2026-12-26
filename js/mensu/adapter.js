// adapters/mensu.js — diff mensuel ANFR (station → antennes → émetteurs → bandes)
// → modèle de popup commun (voir shared/popup.js)
//
// Un popup = un exploitant sur un site, avec toutes ses entrées {kind, d}.
// kind : 'add' | 'del' | 'mod'. Les formes longues (antennes, ant, emr…) et les
// formes courtes de diff.json sont toutes deux acceptées.

import { formatDate, formatHeight } from '../shared/html.js';
import { statesFromSets, normalizeAngle } from '../shared/azimuth.js';
import { operatorConfig, sortSys } from '../shared/config.js';
import { actionCodes } from './normalize.js';

const FIELD_LABELS = {
  nat: 'Nature', haut: 'Hauteur (m)', prop: 'Propriétaire', exp: 'Exploitant',
  lieu: 'Lieu', adr: 'Adresse', cp: 'Code postal', insee: 'INSEE',
  dt_impl: 'Date implantation', dt_mod: 'Date modification', dt_svc: 'Date service',
  lat: 'Latitude', lon: 'Longitude', sup: 'Identifiant support',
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

// ANFR fournit parfois des bandes vides ({}) : on les écarte plutôt que d'afficher « undefined ».
const emrBands = list => (list || [])
  .map(b => ({ from: b.fd ?? b.f_debut, to: b.ff ?? b.f_fin, unit: b.u || b.unite }))
  .filter(b => b.from != null || b.to != null);

const hasEmitterDetail = e => Object.keys(e.diff).length || e['ban+'].length || e['ban-'].length;

// ── Azimuts (dessinés autour de l'icône, pas dans le popup) ──────────────────

// Antennes à large ouverture : secteur. Tout le reste (parabole FH, Yagi…) : flèche.
const SECTOR_TYPES = /panneau|faisceaux? orientable/i;
const shapeOf = type => (SECTOR_TYPES.test(type || '') ? 'sector' : 'beam');
// ANFR : rayonnement 'N' = non directif → cercle. Le câble rayonnant (tunnels…) n'en est pas un.
const isOmni = (ray, type) => ray === 'N' && !/c[aâ]ble rayonnant/i.test(type || '');

/** États d'azimut avant/après, toutes entrées du marqueur confondues, séparés par forme. */
export function mensuAzimuthStates(entries) {
  const before = { sector: [], beam: [] }, after = { sector: [], beam: [] };
  const omni = { before: false, after: false };
  const push = (side, az, type, ray, when) => {
    if (isOmni(ray, type)) omni[when] = true;
    else if (az != null && az !== '') side[shapeOf(type)].push(normalizeAngle(az));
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

// ── Regroupement par couple (groupe de technos, azimuts) ─────────────────────
// Le numéro d'antenne n'intéresse pas l'utilisateur : on regroupe par type et azimut,
// puis on fusionne les azimuts qui portent exactement les mêmes technos et changements.

const unique = list => [...new Map(list.map(v => [JSON.stringify(v), v])).values()];

/** Caractéristiques d'une antenne avant (side 0) ou après (side 1) le changement. */
function antennaInfo(a, side = 1) {
  const ctx = a.ctx || a;
  const pick = (key, long) => (a.diff?.[key] ? a.diff[key][side] : ctx[key] ?? ctx[long]);
  const type = pick('type', 'type_antenne') || 'Antenne';
  const az = pick('az', 'azimut');
  return {
    type,
    omni: isOmni(pick('ray'), type),
    az: az == null || az === '' ? null : normalizeAngle(az),
    alt: pick('alt', 'alt_bas'),
    dim: pick('dim', 'dimension'),
  };
}

const emitterFact = (e, date) => ({
  sys: e.sys || e.systeme || '',
  date: date || '',
  bands: emrBands(e.ban || e.bandes),
});

/** @param {{info:object, facts:object[]}[]} records  une entrée par antenne concernée */
function groupAntennas(records, status, dateLabel) {
  const byAzimuth = new Map();
  records.forEach(({ info, facts }) => {
    const key = JSON.stringify([info.type, info.omni, info.az]);
    if (!byAzimuth.has(key)) byAzimuth.set(key, { info, facts: [], specs: [] });
    const g = byAzimuth.get(key);
    g.facts.push(...facts);
    g.specs.push(info);
  });

  const merged = new Map();
  byAzimuth.forEach(({ info, facts, specs }) => {
    const systems = sortSys([...new Set(facts.flatMap(f => (f.systems || [f.sys])).filter(Boolean))]);
    const changes = unique(facts.filter(f => f.change).map(f => f.change));
    const key = JSON.stringify([info.type, info.omni, systems, changes.map(c => JSON.stringify(c)).sort()]);
    if (!merged.has(key)) {
      merged.set(key, { type: info.type, omni: info.omni, azimuths: [], systems, changes, facts: [], specs: [] });
    }
    const g = merged.get(key);
    if (info.az != null) g.azimuths.push(info.az);
    g.facts.push(...facts);
    g.specs.push(...specs);
  });

  const values = (specs, key, label) => {
    const list = [...new Set(specs.map(s => s[key]).filter(v => v != null))].sort((a, b) => a - b);
    return list.length ? `${label} ${list.join(' / ')} m` : '';
  };

  return [...merged.values()].map(g => ({
    kind: 'group', status, type: g.type, omni: g.omni, systems: g.systems, changes: g.changes,
    azimuths: [...new Set(g.azimuths)].sort((a, b) => a - b),
    emitters: g.systems.map(sys => {
      const facts = g.facts.filter(f => f.sys === sys);
      return {
        sys,
        bands: unique(facts.flatMap(f => f.bands || [])).sort((a, b) => a.from - b.from),
        dates: [...new Set(facts.map(f => f.date).filter(Boolean))].sort(),
      };
    }).filter(e => e.bands.length || e.dates.length),
    dateLabel,
    specs: [values(g.specs, 'alt', 'Alt.'), values(g.specs, 'dim', 'Dim.')].filter(Boolean),
  })).sort((a, b) => (a.azimuths[0] ?? 361) - (b.azimuths[0] ?? 361));
}

/** Changements d'une antenne modifiée : un « fait » par système concerné. */
function modificationFacts(a) {
  const antennaSystems = a.ctx?.sys || [];
  const facts = diffItems(a.diff).map(change => ({ systems: antennaSystems, change }));
  (a['emr~'] || []).filter(hasEmitterDetail).forEach(e => {
    const sys = e.sys || e.diff.sys?.[1] || '';
    diffItems(e.diff).forEach(change => facts.push({ sys, change: { ...change, sys } }));
    const added = emrBands(e['ban+']), removed = emrBands(e['ban-']);
    if (added.length) facts.push({ sys, change: { kind: 'bands', status: 'added', sys, bands: added } });
    if (removed.length) facts.push({ sys, change: { kind: 'bands', status: 'deleted', sys, bands: removed } });
  });
  return facts;
}

// ── Modèle de popup ──────────────────────────────────────────────────────────

/** Sections repliables, une par type d'action, communes à toutes les stations du marqueur. */
function buildSections(entries) {
  const added = [], removed = [], on = [], off = [], modified = [];
  const fields = [], activations = [];
  const bareAdded = [], bareRemoved = [];
  const several = entries.length > 1;

  // Station entière, ou antennes ajoutées / supprimées, ou émetteurs d'une antenne existante.
  const whole = (list, a, side) => list.push({
    info: antennaInfo(a, side),
    facts: (a.emr || a.emetteurs || []).map(e => emitterFact(e, e.dt_svc || e.date_service)),
  });

  entries.forEach(({ kind, d }) => {
    if (kind !== 'mod') {
      const ants = d.ant || d.antennes || [];
      ants.forEach(a => whole(kind === 'add' ? added : removed, a, kind === 'add' ? 1 : 0));
      if (!ants.length) {
        (kind === 'add' ? bareAdded : bareRemoved).push({ kind: 'text', text: `Station n° ${d.sta} : aucune antenne détaillée` });
      }
      return;
    }
    (d['ant+'] || []).forEach(a => whole(added, a, 1));
    (d['ant-'] || []).forEach(a => whole(removed, a, 0));
    (d['ant~'] || []).forEach(a => {
      const record = (list, side, emitters, date) => {
        if (emitters.length) {
          list.push({ info: antennaInfo(a, side), facts: emitters.map(e => emitterFact(e, date(e))) });
        }
      };
      record(added, 1, a['emr+'] || [], e => e.dt_svc);
      record(removed, 0, a['emr-'] || [], e => e.dt_svc);
      record(on, 1, (a['emr~'] || []).filter(e => e.on), e => e.on);
      record(off, 0, (a['emr~'] || []).filter(e => e.off), e => e.off);
      const facts = modificationFacts(a);
      if (facts.length) modified.push({ info: antennaInfo(a, 1), facts });
    });
    const items = diffItems(d.diff);
    if (items.length && several) fields.push({ kind: 'label', text: `Station n° ${d.sta}` });
    fields.push(...items);
    if (d.activation) activations.push({ kind: 'text', text: `Station mise en service le ${formatDate(d.activation)}` });
  });

  // Titre identique pour toutes les actions : « symbole Action : technos ».
  const section = (status, symbol, label, items, groups = items) => {
    if (!items.length) return [];
    const systems = sortSys([...new Set(groups.flatMap(g => g.systems || []))]).join(', ');
    return [{ status, title: `${symbol} ${label}${systems ? ` : ${systems}` : ''}`, items, collapsible: true }];
  };

  const activated = groupAntennas(on, 'added', 'Activé le');
  return [
    ...section('added', '+', 'Ajout', [...groupAntennas(added, 'added', 'En service le'), ...bareAdded]),
    ...section('added', '✓', 'Activation', [...activated, ...unique(activations)], activated),
    ...section('deleted', '✕', 'Extinction', groupAntennas(off, 'deleted', 'Éteint le')),
    ...section('deleted', '−', 'Suppression', [...groupAntennas(removed, 'deleted', 'En service depuis le'), ...bareRemoved]),
    ...section('modified', '~', 'Modification', groupAntennas(modified, 'modified', 'Date')),
    ...section('modified', '~', 'Support', fields),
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
      supportId: d.sup,   // active Carte-FH et le partage
      operator,
      operatorLabel: operatorConfig(operator).id === 'misc' && operator ? operator : undefined,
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
