// shared/html.js — petits helpers de rendu HTML/format

export function esc(value) {
  return String(value ?? '').replace(/[&<>'"]/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
  }[c]));
}

export function formatDate(value) {
  if (!value) return '';
  return String(value)
    .replace(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/g,
      (_, y, m, d) => `${d.padStart(2, '0')}/${m.padStart(2, '0')}/${y}`)
    .replace(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})\b/g,
      (_, d, m, y) => `${d.padStart(2, '0')}/${m.padStart(2, '0')}/${y}`);
}

/** 35 → "35 m" ; 35.5 → "35,5 m" ; déjà une chaîne ("35,5m") → inchangée. */
export function formatHeight(h) {
  if (h == null || h === '') return '';
  return typeof h === 'number' ? `${String(h).replace('.', ',')} m` : String(h);
}

/** Nombre → notation française (virgule décimale). */
export function frNum(n) {
  return String(n).replace('.', ',');
}

export const joinNonEmpty = (parts, sep) => parts.filter(p => p != null && p !== '').join(sep);

/** Classe de génération radio d'une techno/système, utilisable pour styler (2G/3G/4G/5G/autre). */
export function techGen(label) {
  const s = String(label);
  if (/^GSM/i.test(s)) return 'gsm';
  if (/^UMTS/i.test(s)) return 'umts';
  if (/^LTE/i.test(s)) return 'lte';
  if (/^(5G\s*)?NR/i.test(s)) return 'nr';
  return 'other';
}

export function techChip(label) {
  return `<span class="tech-chip tech-chip--${techGen(label)}">${esc(label)}</span>`;
}
