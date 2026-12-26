// shared/config.js — configuration commune hebdo + mensu
// Source de vérité unique : opérateurs, libellés d'actions, ordre des technologies.

export const CONFIG = {
  operators: {
    'ORANGE': { id: 'ora', color: '#FD7B02', mcc: 208, mnc: 1 },
    'FREE MOBILE': { id: 'fmb', color: '#6D6E71', mcc: 208, mnc: 15 },
    'SFR': { id: 'sfr', color: '#E40012', mcc: 208, mnc: 10 },
    'BOUYGUES TELECOM': { id: 'byt', color: '#009BCE', mcc: 208, mnc: 20 },
    'TELCO OI': { id: 'fmb', color: '#6D6E71', mcc1: 647, mnc1: 2, mcc2: 647, mnc2: 3 },
    'SRR': { id: 'sfr', color: '#E40012', mcc: 647, mnc: 10 },
    'FREE CARAIBES': { id: 'fmb', color: '#6D6E71', mcc: 340, mnc: 4 },
    'ZEOP': { id: 'zop', color: '#681260', mcc: 647, mnc: 4 },
    'DIGICEL': { id: 'dig', color: '#E4002B', mcc: 340, mnc: 20 },
    'Gouv Nelle Calédonie (OPT)': { id: 'opt', color: '#292C83' },
    'OUTREMER TELECOM': { id: 'ott', color: '#DE006F' },
    'PMT-VODAFONE': { id: 'pmt', color: '#FF0E00', mcc: 547, mnc: 15 },
    // EDF
    // TDF
    // SNCF Réseau
    // RTE
    // Towercast
    // ONATI (Polynésie Française)
    // VITI (Polynésie Française)
    // BPT/SPT (Wallis & Futuna)
    // SPM (St-Pierre-et-Miquelon)
    // GLOBALTEL (St-Pierre-et-Miquelon)
    // Dauphin Telecom (St-Martin)
    // UTS Caraïbes (St-Martin)
    // Tout exploitant inconnu (réseaux privés, TDF, SNCF Réseau…) : voir MISC
    'MISC': { id: 'misc', color: '#000000' }
  },
  actions: {
    'ALL': 'Activation fréquence',
    'AAV': 'Activation prévisionnelle',
    'AJO': 'Ajout fréquence',
    'AJA': 'Ajout & activation',
    'AJR': 'Ajout & activation rattrapée',
    'ART': 'Activation rattrapée',
    'SUP': 'Suppression fréquence',
    'EXT': 'Extinction fréquence',
    'CHI': 'Changement identifiant support',
    'CHA': 'Changement adresse',
    'CHL': 'Changement localisation',
    'CHT': 'Changement type support',
    'CHH': 'Changement hauteur support',
    'CHP': 'Changement propriétaire support',
    'CHZ': 'Changement d’azimut'
  },
  technologies: {
    'GSM': 'GSM (2G)',
    'UMTS': 'UMTS (3G)',
    'LTE': 'LTE (4G)',
    '5G NR': 'NR (5G)'
  },
  techOrder: ['GSM', 'UMTS', 'LTE', '5G NR'],
  baseIconUrl: '/icons/',
  baseDataUrl: '/files/'
};

// Opérateurs pour lesquels RNC Mobile a une page support
export const RNC_OPERATORS = ['FREE MOBILE', 'TELCO OI'];

// Ordre d'affichage des systèmes (données mensuelles : tous services, pas que la téléphonie)
export const SYS_ORDER = [
  'FM', 'DAB', 'DAB+', 'AM', 'TNT', 'DVB-T2', 'DVB-T', 'FH',
  'PMR', 'TETRAPOL', 'TETRA',
  'GSM 900', 'GSM 1800', 'UMTS 900', 'UMTS 2100',
  'LTE 700', 'LTE 800', 'LTE 900', 'LTE 1800', 'LTE 2100', 'LTE 2600',
  '5G NR 700', '5G NR 2100', '5G NR 3500', '5G NR 26000',
  'NR 700', 'NR 2100', 'NR 3500',
];

export function sortSys(arr) {
  return [...arr].sort((a, b) => {
    const ia = SYS_ORDER.indexOf(a), ib = SYS_ORDER.indexOf(b);
    if (ia === -1 && ib === -1) return a.localeCompare(b);
    if (ia === -1) return 1;
    if (ib === -1) return -1;
    return ia - ib;
  });
}

export function operatorConfig(name) {
  return CONFIG.operators[name] || CONFIG.operators['MISC'];
}

// MCC/MNC pour CellMapper, ou null si l'exploitant n'a pas de réseau mobile connu.
export function cellmapperIds(operator, address = '') {
  const op = CONFIG.operators[operator];
  if (!op) return null;
  if (operator === 'TELCO OI') {
    const cp = String(address).match(/\b(974\d{2}|976\d{2})\b/)?.[1] || '';
    return cp.startsWith('974')
      ? { mcc: op.mcc2, mnc: op.mnc2 }
      : { mcc: op.mcc1, mnc: op.mnc1 };   // 976xx et défaut
  }
  return op.mcc != null && op.mnc != null ? { mcc: op.mcc, mnc: op.mnc } : null;
}
