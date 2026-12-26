// mensu/normalize.js — lecture du diff mensuel (format 2, produit par anfr_mensu).
// Le tri du bruit et la qualification des changements sont faits au prétraitement.

// Les clés vides sont absentes de diff.json : on les rétablit pour l'affichage.
const withAntennaDefaults = a => ({
  ...a,
  diff: a.diff || {},
  'emr~': (a['emr~'] || []).map(e => ({
    ...e, diff: e.diff || {}, 'ban+': e['ban+'] || [], 'ban-': e['ban-'] || [],
  })),
});

export function normalizeEntry(kind, d) {
  if (kind !== 'mod') return d;
  return {
    ...d,
    diff: d.diff || {},
    'ant~': (d['ant~'] || []).map(withAntennaDefaults),
    activation: d.on || null,   // mise en service de la station, hors émetteurs
  };
}

// Codes sans icône dédiée : ils ne masquent donc pas une activation ou un ajout.
const WITHOUT_ICON = new Set(['chz']);

/** Codes d'action d'une entrée, au sens des icônes hebdo. */
export function actionCodes(kind, d) {
  return (d.act || []).map(c => c.toLowerCase()).filter(c => !WITHOUT_ICON.has(c));
}
