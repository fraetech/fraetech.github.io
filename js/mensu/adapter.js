// adapters/mensu.js — diff mensuel ANFR (station → antennes → émetteurs → bandes)
// → modèle de popup commun (voir shared/popup.js)
//
// kind : 'add' | 'del' | 'mod'. Les formes longues (antennes, ant, emr…) et les
// formes courtes de diff.json sont toutes deux acceptées.

import { formatDate, formatHeight } from '../shared/html.js';
import { statesFromSets } from '../shared/azimuth.js';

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
};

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
  if (a['emr~']?.length) {
    children.push({ kind: 'label', status: 'modified', text: '~ Émetteurs modifiés' });
    a['emr~'].forEach(e => {
      const sys = e.diff?.sys ? `${e.diff.sys[0]} → ${e.diff.sys[1]}` : (e.sys || '?');
      const sub = [...diffItems(e.diff, ['sys'])];
      if (e['ban+']?.length) sub.push({ kind: 'label', status: 'added', text: '+ Bandes' }, { kind: 'bands', bands: emrBands({ ban: e['ban+'] }) });
      if (e['ban-']?.length) sub.push({ kind: 'label', status: 'deleted', text: '- Bandes' }, { kind: 'bands', bands: emrBands({ ban: e['ban-'] }) });
      children.push({ kind: 'emitter', sys, children: sub });
    });
  }
  return { kind: 'antenna', status: 'modified', id: a.aer, meta: antMeta(ctx), systems: ctx.sys || [], children };
}

const antennaSection = (list, status, title, make) => list?.length
  ? [{ status, title: `${title(list.length)}`, items: list.map(make) }]
  : [];

/** Azimuts avant/après de toute la station, déduits des antennes présentes dans le diff. */
function collectAzimuthStates(kind, d) {
  const before = [], after = [], same = [];
  const az = a => a.az ?? a.azimut;
  const push = (arr, a) => { if (az(a) != null) arr.push(az(a)); };
  if (kind === 'add') (d.ant || d.antennes || []).forEach(a => push(after, a));
  else if (kind === 'del') (d.ant || d.antennes || []).forEach(a => push(before, a));
  else {
    (d['ant+'] || []).forEach(a => push(after, a));
    (d['ant-'] || []).forEach(a => push(before, a));
    (d['ant~'] || []).forEach(a => {
      if (a.diff?.az) {
        if (a.diff.az[0] != null) before.push(a.diff.az[0]);
        if (a.diff.az[1] != null) after.push(a.diff.az[1]);
      } else if (a.ctx?.az != null) same.push(a.ctx.az);
    });
  }
  const norm = v => ((Number(v) % 360) + 360) % 360;
  const [b, a, s] = [before, after, same].map(l => l.map(norm));
  return statesFromSets([...b, ...s], [...a, ...s]);
}

export function mensuModel(kind, d) {
  const sections = [];

  if (kind === 'mod') {
    const fields = diffItems(d.diff);
    if (fields.length) sections.push({ status: 'modified', title: 'Champs modifiés', items: fields });
    sections.push(
      ...antennaSection(d['ant+'], 'added', n => `+ ${n} ${plural(n, 'antenne')} ${plural(n, 'ajoutée')}`, a => antennaItem(a, 'added')),
      ...antennaSection(d['ant-'], 'deleted', n => `- ${n} ${plural(n, 'antenne')} ${plural(n, 'supprimée')}`, a => antennaItem(a, 'deleted')),
      ...antennaSection(d['ant~'], 'modified', n => `~ ${n} ${plural(n, 'antenne')} ${plural(n, 'modifiée')}`, modifiedAntennaItem),
    );
  } else {
    const ants = d.ant || d.antennes || [];
    const status = kind === 'add' ? 'added' : 'deleted';
    sections.push(...antennaSection(ants, status, n => `${n} ${plural(n, 'antenne')}`, a => antennaItem(a, status)));
  }

  const states = collectAzimuthStates(kind, d);
  const operator = d.exp || d.exploitant || '';

  return {
    support: {
      idLabel: 'Station n°',
      id: d.sta,
      // supportId : absent du diff mensuel (STA_NM_ANFR ≠ SUP_ID) → pas de carte-fh ni de partage
      operator,
      address: [d.adr || d.adresse, d.lieu && `(${d.lieu})`, d.cp || d.code_postal].filter(Boolean).join(' ') || 'Adresse non renseignée',
      lat: d.lat, lon: d.lon,
      type: d.nat || d.nature,
      height: formatHeight(d.haut),
      owner: d.prop || d.proprietaire,
      badges: [KIND_BADGE[kind]],
      details: [
        ['Exploitant', operator],
        ['INSEE', d.insee],
        ['Date implantation', formatDate(d.dt_impl || d.date_implantation)],
        ['Date service', formatDate(d.dt_svc || d.date_service)],
        ['Latitude / Longitude', d.lat != null ? `${d.lat}, ${d.lon}` : ''],
      ],
    },
    sections,
    azimuths: states,
  };
}
