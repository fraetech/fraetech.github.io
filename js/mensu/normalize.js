// mensu/normalize.js — écarte le bruit des modifications avant tout affichage
// (carte, filtres, icônes, popup). À supprimer si le prétraitement s'en charge un jour.
//
//  - dates administratives (dt_mod) et corrections de date : ignorées
//  - date de service vide → renseignée : activation (e.on) ; l'inverse : extinction (e.off)
//  - systèmes d'une antenne : seulement ceux concernés par le changement

const withoutDates = (diff = {}) =>
  Object.fromEntries(Object.entries(diff).filter(([k]) => !k.startsWith('dt_')));
const size = o => Object.keys(o).length;
const realBands = list => (list || []).filter(b => (b.fd ?? b.f_debut ?? b.ff ?? b.f_fin) != null);

function cleanEmitter(e) {
  const [before, after] = e.diff?.dt_svc || [];
  const out = {
    ...e,
    diff: withoutDates(e.diff),
    'ban+': realBands(e['ban+']),
    'ban-': realBands(e['ban-']),
    on: !before && after ? after : null,
    off: Boolean(before) && !after && Boolean(e.diff?.dt_svc),
  };
  const relevant = out.on || out.off || size(out.diff) || out['ban+'].length || out['ban-'].length;
  return relevant ? out : null;
}

function cleanAntenna(a) {
  const diff = withoutDates(a.diff);
  const emrMod = (a['emr~'] || []).map(cleanEmitter).filter(Boolean);
  const emitters = [...(a['emr+'] || []), ...(a['emr-'] || []), ...emrMod];
  if (!size(diff) && !emitters.length) return null;

  // Un changement physique (azimut, hauteur…) touche tous les systèmes de l'antenne ;
  // sinon on ne garde que ceux dont l'émetteur change.
  const changed = emitters.flatMap(e => [e.sys, ...(e.diff?.sys || [])]).filter(Boolean);
  const sys = size(diff) ? a.ctx?.sys || [] : [...new Set(changed)];
  return { ...a, diff, ctx: { ...a.ctx, sys }, 'emr~': emrMod };
}

/** Renvoie l'entrée nettoyée, ou null s'il ne reste rien d'intéressant. */
export function normalizeEntry(kind, d) {
  if (kind !== 'mod') return d;

  const diff = withoutDates(d.diff);
  const antennas = (d['ant~'] || []).map(cleanAntenna).filter(Boolean);
  const [before, after] = d.diff?.dt_svc || [];
  const emitterActivated = antennas.some(a => a['emr~'].some(e => e.on));
  const activation = !before && after && !emitterActivated ? after : null;

  const relevant = size(diff) || antennas.length || activation || d['ant+']?.length || d['ant-']?.length;
  return relevant ? { ...d, diff, 'ant~': antennas, activation } : null;
}

// Champs du support ayant une icône dédiée (mêmes icônes que hebdo)
const FIELD_ICONS = {
  adr: 'cha', lieu: 'cha', cp: 'cha', insee: 'cha',
  haut: 'chh', prop: 'chp', nat: 'cht', lat: 'chl', lon: 'chl',
};

/**
 * Codes d'action (au sens des icônes hebdo) d'une entrée nettoyée.
 * Les retouches d'antenne (azimut, hauteur, dimension…) n'en produisent pas :
 * elles ne masquent donc pas une activation ou un ajout.
 */
export function actionCodes(kind, d) {
  if (kind === 'add') return ['ajo'];
  if (kind === 'del') return ['sup'];

  const codes = new Set(Object.keys(d.diff).map(k => FIELD_ICONS[k]).filter(Boolean));
  if (d.activation) codes.add('all');
  if (d['ant+']?.length) codes.add('ajo');
  if (d['ant-']?.length) codes.add('sup');
  d['ant~'].forEach(a => {
    if (a['emr+']?.length) codes.add('ajo');
    if (a['emr-']?.length) codes.add('sup');
    a['emr~'].forEach(e => {
      if (e.on) codes.add('all');
      if (e.off) codes.add('ext');
      if (e['ban+'].length) codes.add('ajo');
      if (e['ban-'].length) codes.add('sup');
    });
  });
  return [...codes];
}
