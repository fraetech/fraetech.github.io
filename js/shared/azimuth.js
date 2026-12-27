// shared/azimuth.js — secteurs d'azimut (marqueur hebdo + diagramme de popup mensu)
//
// Modèle commun : une liste d'états [{ angle, state }] avec
//   state ∈ 'added' | 'removed' | 'unchanged' | 'current'
// ('current' = pas de notion de changement, couleur opérateur).

import { esc } from './html.js';
import { CONFIG } from './config.js';

export const AZ_COLORS = { added: '#2e9f5b', removed: '#d64545' };
export const AZ_LABELS = { added: 'ajouté', removed: 'supprimé', unchanged: 'inchangé', current: '' };

/** Ramène un angle dans [0, 360[, au dixième de degré (précision des données ANFR).
 *  Sans arrondi, le modulo en virgule flottante donne 359.7 → 359.70000000000005. */
export function normalizeAngle(value) {
  return (Math.round((((Number(value) % 360) + 360) % 360) * 10) / 10) % 360;
}

export function parseAzimuths(value) {
  if (!value) return [];
  const matches = String(value).match(/-?\d+(?:\.\d+)?/g) || [];
  return [...new Set(matches.map(Number.parseFloat)
    .filter(Number.isFinite)
    .map(normalizeAngle))];
}

export function formatAzimuthList(value) {
  return parseAzimuths(value).map(a => `${a}°`).join(' · ');
}

export function azimuthEntries(value) {
  return String(value || '').split(';').map(part => {
    const i = part.indexOf(':');
    return i < 0
      ? { label: '', value: part.trim() }
      : { label: part.slice(0, i).trim(), value: part.slice(i + 1).trim() };
  }).filter(e => e.value);
}

export function lightenColor(color, amount = 0.55) {
  const m = String(color || '').match(/^#([\da-f]{6})$/i);
  if (!m) return '#9aa4ad';
  return '#' + m[1].match(/[\da-f]{2}/gi)
    .map(v => parseInt(v, 16))
    .map(c => Math.round(c + (255 - c) * amount).toString(16).padStart(2, '0'))
    .join('');
}

/** Tous les angles sont « courants » (aucun changement connu). */
export function currentStates(angles) {
  return [...new Set(angles)].sort((a, b) => a - b).map(angle => ({ angle, state: 'current' }));
}

/** États déduits d'un avant/après (+ angles connus par ailleurs, considérés inchangés). */
export function statesFromSets(before, after, others = []) {
  const b = new Set(before), a = new Set(after);
  const all = new Set([...b, ...a, ...others]);
  return [...all].sort((x, y) => x - y).map(angle => ({
    angle,
    state: b.has(angle) && !a.has(angle) ? 'removed'
         : !b.has(angle) && a.has(angle) ? 'added'
         : 'unchanged'
  }));
}

function colorFor(state, operatorColor, unchangedFade) {
  return AZ_COLORS[state] || (state === 'unchanged'
    ? lightenColor(operatorColor, unchangedFade)
    : operatorColor);
}

/**
 * @param {{angle:number|null,state:string,shape?:'sector'|'beam'|'omni'}[]} states
 *   shape 'omni' (angle null) : cercle complet, en pointillés si supprimé
 *   shape 'beam' (faisceau étroit, ex. parabole FH) : flèche seule, sans secteur
 * @param {{operator?:string, variant?:'overlay'|'diagram', unchangedFade?:number}} opts
 *   overlay : posé sous l'icône du marqueur (décoratif, avec flèches et libellés)
 *   diagram : dans le popup (role=img, légende textuelle fournie à part)
 */
export function azimuthSvg(states, { operator, variant = 'overlay', unchangedFade = 0.55 } = {}) {
  if (!states?.length) return '';
  const size = 120, c = size / 2, r = 47;
  const opColor = CONFIG.operators[operator]?.color || '#718096';
  const pt = (angle, d) => {
    const rad = (angle - 90) * Math.PI / 180;
    return [c + Math.cos(rad) * d, c + Math.sin(rad) * d];
  };
  const f = n => n.toFixed(1);
  const sectors = [], arrows = [], labels = [];

  // Faisceau étroit : flèche plus longue pour ne pas la confondre avec un secteur.
  // Uniquement autour du marqueur, le diagramme du popup est borné par son viewBox.
  const tipRadius = shape => r + (shape === 'beam' && variant === 'overlay' ? 28 : 9);
  // Un seul libellé par angle, placé au bout de la flèche la plus longue.
  const labelRadius = new Map();
  states.forEach(({ angle, shape }) => labelRadius.set(angle,
    Math.max(labelRadius.get(angle) || 0, tipRadius(shape) + 10)));

  // Un secteur presque aligné avec un faisceau : son libellé s'écarte pour rester lisible.
  const beams = states.filter(s => s.shape === 'beam').map(s => s.angle);
  const labelAngle = angle => {
    for (const beam of beams) {
      const gap = ((angle - beam + 540) % 360) - 180;
      if (gap !== 0 && Math.abs(gap) < 12) return angle + (gap > 0 ? 12 : -12);
    }
    return angle;
  };

  const labelled = new Set();
  states.forEach(({ angle, state, shape }) => {
    const color = colorFor(state, opColor, unchangedFade);
    if (shape === 'omni') {
      const dash = state === 'removed' ? ' stroke-dasharray="4 3"' : '';
      sectors.push(`<circle class="azimut-secteur" cx="${c}" cy="${c}" r="34" fill="${color}" stroke="${color}"${dash}/>`);
      return;
    }
    const [sx, sy] = pt(angle - 60, r), [ex, ey] = pt(angle + 60, r);
    if (shape !== 'beam') sectors.push(`<path class="azimut-secteur" d="M ${c} ${c} L ${f(sx)} ${f(sy)} A ${r} ${r} 0 0 1 ${f(ex)} ${f(ey)} Z" fill="${color}" stroke="${color}"/>`);
    const tip = tipRadius(shape);
    const spread = shape === 'beam' && variant === 'overlay' ? 5 : 7;   // degrés
    const [x, y] = pt(angle, tip);
    const [lx, ly] = pt(angle - spread, tip - 8), [rx, ry] = pt(angle + spread, tip - 8);
    arrows.push(`<line class="azimut-fleche" x1="${c}" y1="${c}" x2="${f(x)}" y2="${f(y)}" stroke="${color}"/><polygon class="azimut-pointe" points="${f(x)},${f(y)} ${f(lx)},${f(ly)} ${f(rx)},${f(ry)}" fill="${color}"/>`);
    if (variant === 'overlay' && !labelled.has(angle)) {
      labelled.add(angle);
      const [tx, ty] = pt(shape === 'beam' ? angle : labelAngle(angle), labelRadius.get(angle));
      labels.push(`<text class="azimut-label" x="${f(tx)}" y="${f(ty)}" fill="${color}">${angle}°</text>`);
    }
  });

  const body = `${sectors.join('')}${arrows.join('')}${labels.join('')}<circle class="azimut-centre" cx="${c}" cy="${c}" r="2.5"/>`;
  if (variant === 'overlay') {
    return `<svg class="azimut-overlay" viewBox="0 0 ${size} ${size}" aria-hidden="true">${body}</svg>`;
  }
  const label = `Diagramme des azimuts : ${states.map(s => `${s.angle}°`).join(', ')}`;
  return `<svg class="azimut-diagramme" viewBox="0 0 ${size} ${size}" role="img" aria-label="${esc(label)}"><circle class="azimut-cercle" cx="${c}" cy="${c}" r="${r}"/>${body}</svg>`;
}

/** Légende textuelle (la couleur seule ne porte jamais l'information). */
export function azimuthLegend(states, operator, unchangedFade = 0.55) {
  const opColor = CONFIG.operators[operator]?.color || '#718096';
  return states.map(({ angle, state }) => {
    const note = AZ_LABELS[state];
    return `<span class="azimut-legende"><i style="background:${colorFor(state, opColor, unchangedFade)}"></i>${angle}°${note ? ` (${note})` : ''}</span>`;
  }).join('');
}
