// adapters/hebdo.js — lignes CSV hebdo (une ligne = une action sur un support/opérateur)
// → modèle de popup commun (voir shared/popup.js)

import { CONFIG } from '../shared/config.js';
import { formatDate } from '../shared/html.js';
import {
  parseAzimuths, azimuthEntries, statesFromSets, currentStates, azimuthSvg
} from '../shared/azimuth.js';

const CHANGE_LABELS = {
  CHI: { label: 'Ancien identifiant', hint: 'Nouvel identifiant support en haut du pop-up.' },
  CHA: { label: 'Ancienne adresse', hint: 'Nouvelle adresse ci-dessus.' },
  CHL: { label: 'Ancienne localisation', hint: '' },
  CHT: { label: 'Ancien type', hint: 'Nouveau type de support ci-dessous.' },
  CHH: { label: 'Ancienne hauteur', hint: 'Nouvelle hauteur ci-dessous.' },
  CHP: { label: 'Ancien propriétaire', hint: 'Nouveau propriétaire ci-dessous.' },
  CHZ: { label: 'Ancien azimut', hint: 'Nouvel azimut représenté ci-dessous.' },
};

const ACTIVATION_LABELS = {
  ALL: 'Activation le', ACT: 'Activation le', AAV: 'Activation prévue le',
  AJO: 'Activation le', AJA: 'Activation le',
  AJR: 'Déclaré actif depuis le', ART: 'Déclaré actif depuis le',
};

/** « CHZ (fréquences: LTE 700): 10|120 -> 10|130 » → [{frequency, oldValue, newValue}] */
export function parseAzimuthChanges(rows) {
  const pattern = /CHZ\s*\((?:(?:fréquences|frequences):\s*([^)]*)|site)\s*\)\s*:\s*([^;]+?)\s*->\s*([^;]+)/gi;
  const changes = [];
  rows.filter(r => r.action === 'CHZ').forEach(r => {
    const infos = String(r.infos || '');
    let m;
    while ((m = pattern.exec(infos)) !== null) {
      changes.push({ frequency: (m[1] || 'Site').trim(), oldValue: m[2].trim(), newValue: m[3].trim() });
    }
    pattern.lastIndex = 0;
  });
  return changes;
}

/** États d'azimut pour le marqueur (null s'il n'y a rien à dessiner). */
export function hebdoAzimuthStates(rows) {
  const value = rows.map(r => r.liste_azimut || r.list_azimut_last || '').find(Boolean) || '';
  const entries = azimuthEntries(value);
  const current = entries.flatMap(e => parseAzimuths(e.value));
  if (!current.length) return null;
  const changes = parseAzimuthChanges(rows);
  if (!changes.length) return currentStates(current);
  return statesFromSets(
    changes.flatMap(c => parseAzimuths(c.oldValue)),
    changes.flatMap(c => parseAzimuths(c.newValue)),
    current
  );
}

export function hebdoAzimuthOverlay(rows) {
  const states = hebdoAzimuthStates(rows);
  return states ? azimuthSvg(states, { operator: rows[0]?.operateur, variant: 'overlay' }) : '';
}

export function hebdoModel(rows, lat, lon) {
  const first = rows[0];
  if (lat === undefined || lon === undefined) {
    [lat, lon] = first.coordonnees.split(',').map(s => parseFloat(s.trim()));
  }

  const badges = [];
  if (first.is_zb === 'true') badges.push({ kind: 'zb', label: 'ZB' });
  if (first.is_new === 'true') badges.push({ kind: 'new', label: 'Site neuf' });

  const byAction = {};
  rows.forEach(r => (byAction[r.action] ||= []).push(r));

  const sections = [];
  for (const [action, list] of Object.entries(byAction)) {
    const actionTitle = CONFIG.actions[action] || action;

    if (ACTIVATION_LABELS[action]) {
      sections.push({
        title: `${action === 'ALL' || action === 'ACT' ? 'Activation fréquence' : actionTitle} :`,
        items: list.map(a => ({
          kind: 'text',
          text: a.technologie,
          note: a.date_activ ? `[${ACTIVATION_LABELS[action]} : ${formatDate(a.date_activ)}]` : ''
        }))
      });
    } else if (action === 'CHZ') {
      sections.push({ bare: true, items: [{ kind: 'azimuth-change', changes: parseAzimuthChanges(list) }] });
    } else if (CHANGE_LABELS[action]) {
      const { label, hint } = CHANGE_LABELS[action];
      sections.push({
        title: `${actionTitle} :`,
        items: list.map(a => ({ kind: 'diff', label, old: a.infos, hint }))
      });
    } else {
      sections.push({
        title: `${actionTitle} :`,
        items: list.map(a => ({ kind: 'text', text: a.technologie }))
      });
    }
  }

  const extras = [];
  if (!rows.some(r => r.action === 'CHZ')) {
    const withAz = rows.find(r => r.liste_azimut || r.list_azimut_last);
    const entries = azimuthEntries(withAz?.liste_azimut || withAz?.list_azimut_last || '');
    if (entries.length > 1 && entries.some(e => e.label)) {
      extras.push({ kind: 'azimuth-list', title: 'Azimuts par fréquence', entries });
    }
  }

  return {
    support: {
      idLabel: 'Support n°',
      id: first.id_support,
      supportId: first.id_support,
      operator: first.operateur,
      address: first.adresse,
      lat, lon,
      type: first.type_support,
      height: first.hauteur_support,
      owner: first.proprietaire_support,
      badges,
    },
    sections,
    extras,
  };
}
