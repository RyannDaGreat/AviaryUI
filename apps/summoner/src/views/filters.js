/**
 * Card filtering for the pool: pure helpers.
 */

/**
 * Pure function. Whether a card passes the filters. An empty filter value means "any". Text matches the name or the rules text, every word must be found.
 * @param {{name: string, text: string, type: string, element?: string, kind?: string, arch: string, level?: number}} card
 * @param {{text: string, type: string, element: string, kind: string, arch: string, level: string}} f
 * @returns {boolean}
 * @example cardMatches({name: 'Frost Imp', text: 'Draw 1 card.', type: 'creature', element: 'frost', kind: 'sprite', arch: 'tidecallers', level: 2}, {text: 'draw imp', type: '', element: 'frost', kind: '', arch: '', level: '2'}) // true
 * @example cardMatches({name: 'Frost Imp', text: '', type: 'creature', arch: 'x', level: 2}, {text: '', type: 'rite', element: '', kind: '', arch: '', level: ''}) // false
 */
export function cardMatches(card, f) {
  if (f.type && card.type !== f.type) return false;
  if (f.element && card.element !== f.element) return false;
  if (f.kind && card.kind !== f.kind) return false;
  if (f.arch && card.arch !== f.arch) return false;
  if (f.level && String(card.level) !== f.level) return false;
  const hay = `${card.name} ${card.text}`.toLowerCase();
  return f.text.toLowerCase().split(/\s+/).filter(Boolean).every(word => hay.includes(word));
}
