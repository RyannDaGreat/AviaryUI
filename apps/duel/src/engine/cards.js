/**
 * Card registry. Card definitions are plain data (see DSL.md / RULES.md). `registerCards` normalizes and freezes
 * them; frozen data is shared between game states (see util.clone), so a game state only holds ids.
 */
import {parseCost, costColors, COLORS} from './mana.js';
import {deepFreeze, arr} from './util.js';

export const FACTION_CODES = ['F', 'T', 'A', 'E', 'K', 'N'];
export const TYPES = ['creature', 'spring', 'instant', 'ritual', 'enchantment', 'relic'];
export const PERMANENT_TYPES = ['creature', 'spring', 'enchantment', 'relic'];
export const RARITIES = ['common', 'uncommon', 'rare', 'mythic'];

/** Keywords the engine reads directly, plus the shorthand keywords that expand into abilities. */
export const KEYWORDS = {
  glide: {name: 'Glide', text: 'Can only be blocked by creatures with Glide or Skywatch.'},
  skywatch: {name: 'Skywatch', text: 'Can block creatures with Glide.'},
  rush: {name: 'Rush', text: 'Can attack and use tap abilities the turn it arrives.'},
  steady: {name: 'Steady', text: 'Attacking does not tap it.'},
  lance: {name: 'Lance', text: 'Deals combat damage before creatures without Lance or Twin Lance.'},
  twinlance: {name: 'Twin Lance', text: 'Deals combat damage in the Lance round and again in the normal round.'},
  overrun: {name: 'Overrun', text: 'Combat damage beyond what is lethal to its blockers goes to the defending player.'},
  venom: {name: 'Venom', text: 'Any damage it deals to a creature is lethal.'},
  warmth: {name: 'Warmth', text: 'Damage it deals also gains its controller that much life.'},
  pack: {name: 'Pack', text: 'Cannot be blocked except by two or more creatures.'},
  anchor: {name: 'Anchor', text: 'Cannot attack.'},
  meek: {name: 'Meek', text: 'Cannot block.'},
  reckless: {name: 'Reckless', text: 'Attacks each turn if able.'},
  veil: {name: 'Veil', text: 'Cannot be the target of spells or abilities your opponents control.'},
  permafrost: {name: 'Permafrost', text: 'Is not destroyed by lethal damage or by destroy effects.'},
  snap: {name: 'Snap', text: 'May be cast any time you could cast an instant.'},
  slip: {name: 'Slip', text: 'Cannot be blocked.'},
  dread: {name: 'Dread', text: 'Cannot be blocked except by Abyss or relic creatures.'},
  shield: {name: 'Shield', param: true, text: 'Damage from, blocks by and targeting by sources of that colour are stopped.'},
  scorch: {name: 'Scorch', param: true, text: 'When this enters, it deals N damage to any target.'},
  rally: {name: 'Rally', param: true, text: 'Whenever this attacks, your other attackers get +N/+0 until end of turn.'},
  frenzy: {name: 'Frenzy', param: true, text: 'Whenever this attacks, it gets +N/+0 until end of turn.'},
  sprout: {name: 'Sprout', param: true, text: 'Enters with N +1/+1 counters.'},
  bloom: {name: 'Bloom', text: 'At the start of your upkeep, put a +1/+1 counter on it.'},
  siphon: {name: 'Siphon', param: true, text: 'When this enters, each opponent loses N life and you gain N life.'},
  recycle: {name: 'Recycle', param: true, text: 'Pay the cost, discard this card: draw a card.'},
  revive: {name: 'Revive', param: true, text: 'Pay the cost: return this card from your graveyard to your hand.'},
  peer: {name: 'Peer', param: true, text: 'When this enters, look at the top N cards of your library; put any on the bottom.'},
};

/** Keywords that are derived from the keyword list but that only appear as abilities. */
const EXPANDERS = {
  scorch: (n) => [{type: 'trigger', on: 'etb', targets: [{what: 'any'}], effect: [{op: 'damage', to: 't0', n: +n}], keyword: 'scorch'}],
  rally: (n) => [{type: 'trigger', on: 'attacks', effect: [{op: 'pump', to: {all: {type: 'creature', controller: 'you', attacking: true, other: true}}, pow: +n, tou: 0}], keyword: 'rally'}],
  frenzy: (n) => [{type: 'trigger', on: 'attacks', effect: [{op: 'pump', to: 'self', pow: +n, tou: 0}], keyword: 'frenzy'}],
  bloom: () => [{type: 'trigger', on: 'step', step: 'upkeep', whose: 'you', effect: [{op: 'counters', to: 'self', kind: 'p1', n: 1}], keyword: 'bloom'}],
  siphon: (n) => [{type: 'trigger', on: 'etb', effect: [{op: 'lose', who: 'opp', n: +n}, {op: 'gain', who: 'you', n: +n}], keyword: 'siphon'}],
  peer: (n) => [{type: 'trigger', on: 'etb', effect: [{op: 'scry', n: +n}], keyword: 'peer'}],
  recycle: (c) => [{type: 'activated', zone: 'hand', cost: {mana: c, discardSelf: true}, effect: [{op: 'draw', who: 'you', n: 1}], keyword: 'recycle'}],
  revive: (c) => [{type: 'activated', zone: 'graveyard', cost: {mana: c}, effect: [{op: 'return', sel: 'self', zone: 'hand'}], keyword: 'revive'}],
};

const DEFS = new Map();

/**
 * Pure function. Splits "scorch:2" into ["scorch", "2"].
 *
 * @example splitKeyword('shield:E') // ['shield', 'E']; splitKeyword('glide') // ['glide', undefined]
 */
export function splitKeyword(k) {
  const i = k.indexOf(':');
  return i < 0 ? [k, undefined] : [k.slice(0, i), k.slice(i + 1)];
}

/**
 * Pure function. Whether a keyword set (array of strings) has `name`, with or without a parameter.
 *
 * @example hasKeyword(['glide', 'shield:E'], 'shield') // true
 */
export function hasKeyword(kws, name) {
  return kws.some((k) => k === name || k.startsWith(name + ':'));
}

/**
 * Pure function. Static ability shorthand (fields like pow, tou, kw) to an array of layered parts.
 *
 * @param {object} ab - a `static` ability object
 * @returns {{layer: string}[]}
 * @example staticParts({pow: 1, tou: 1}) // [{layer: 'pt', pow: 1, tou: 1}]
 */
export function staticParts(ab) {
  const parts = [];
  if (ab.copyOf !== undefined) parts.push({layer: 'copy', copyOf: ab.copyOf});
  if (ab.control !== undefined) parts.push({layer: 'control', control: ab.control});
  if (ab.addTypes || ab.setTypes || ab.addSubtypes || ab.setSubtypes || ab.removeTypes) {
    parts.push({layer: 'type', addTypes: ab.addTypes, setTypes: ab.setTypes, addSubtypes: ab.addSubtypes, setSubtypes: ab.setSubtypes, removeTypes: ab.removeTypes});
  }
  if (ab.setColors || ab.addColors) parts.push({layer: 'color', setColors: ab.setColors, addColors: ab.addColors});
  if (ab.kw || ab.lose || ab.grant) parts.push({layer: 'ability', kw: ab.kw, lose: ab.lose, grant: ab.grant});
  if (ab.setPow !== undefined || ab.setTou !== undefined) parts.push({layer: 'base', setPow: ab.setPow, setTou: ab.setTou});
  if (ab.pow !== undefined || ab.tou !== undefined) parts.push({layer: 'pt', pow: ab.pow || 0, tou: ab.tou || 0});
  if (ab.switch) parts.push({layer: 'switch'});
  return parts;
}

/**
 * Pure function. Copy of a definition tree in which every `{op: 'token', token: {...}}` carries its normalized
 * token definition as `tdef`.
 *
 * @example withTokens({op: 'token', token: {name: 'Chick', pow: 1, tou: 1}}).tdef.name // 'Chick'
 */
function withTokens(v) {
  if (Array.isArray(v)) return v.map(withTokens);
  if (v === null || typeof v !== 'object') return v;
  const out = {};
  for (const k of Object.keys(v)) out[k] = withTokens(v[k]);
  if (out.op === 'token' && out.token) {
    out.tdef = normalizeDef({id: 'token:' + out.token.name, type: 'creature', ...out.token}, {token: true});
  }
  return out;
}

/**
 * Command. Normalizes and freezes one card definition (adds cmc, colors, parsed cost, expanded keyword
 * abilities, spring mana ability, layer parts). Does not register it.
 *
 * @param {object} raw - card definition, see DSL.md
 * @param {{token?: boolean}} [opts]
 * @returns {object} frozen definition
 */
export function normalizeDef(raw0, {token = false} = {}) {
  const raw = withTokens(raw0);
  const d = {...raw, token};
  d.subtypes = arr(raw.subtypes);
  d.kw = arr(raw.kw);
  d.cost = raw.cost || '';
  d.costP = parseCost(d.cost);
  d.cmc = d.costP.cmc;
  d.rarity = raw.rarity || 'common';
  const baseAbilities = arr(raw.abilities).map((a) => ({...a}));
  if (raw.type === 'spring') {
    const produces = arr(raw.produces);
    if (!produces.length) throw new Error('Spring without produces: ' + raw.id);
    baseAbilities.unshift({type: 'mana', produces, amount: raw.amount || 1, tap: true});
  }
  const expanded = [];
  for (const k of d.kw) {
    const [name, param] = splitKeyword(k);
    if (!KEYWORDS[name]) throw new Error('Unknown keyword ' + k + ' on ' + raw.id);
    if (EXPANDERS[name]) expanded.push(...EXPANDERS[name](param));
    if (name === 'sprout') d.enters = {...d.enters, counters: {...(d.enters && d.enters.counters), p1: +param}};
  }
  d.abilities = [...baseAbilities, ...expanded].map((a, i) => {
    const out = {...a, i};
    if (a.type === 'static') out.parts = staticParts(a);
    return out;
  });
  const colorSet = new Set(costColors(d.costP));
  if (raw.colors) for (const c of raw.colors) colorSet.add(c);
  if (raw.type === 'spring' && !raw.colors) colorSet.clear();
  d.colors = COLORS.filter((c) => colorSet.has(c));
  d.faction = raw.faction || (d.colors.length === 1 ? d.colors[0] : d.colors.length ? 'M' : 'N');
  d.pow = raw.pow;
  d.tou = raw.tou;
  return deepFreeze(d);
}

/**
 * Command. Registers card definitions (array) in the global registry. Throws on a duplicate id.
 *
 * @param {object[]} list
 */
export function registerCards(list) {
  for (const raw of list) {
    if (!raw.id || !raw.name || !raw.type) throw new Error('Card needs id, name, type: ' + JSON.stringify(raw).slice(0, 80));
    if (!TYPES.includes(raw.type)) throw new Error('Bad card type ' + raw.type + ' on ' + raw.id);
    if (DEFS.has(raw.id)) throw new Error('Duplicate card id ' + raw.id);
    DEFS.set(raw.id, normalizeDef(raw));
  }
}

/**
 * Query. Card definition by id. Throws if unknown.
 *
 * @param {string} id
 */
export function cardDef(id) {
  const d = DEFS.get(id);
  if (!d) throw new Error('Unknown card ' + id);
  return d;
}

/** Query. All registered definitions, in registration order. */
export function allCards() {
  return [...DEFS.values()];
}

/** Query. Whether a card id is registered. */
export function hasCard(id) {
  return DEFS.has(id);
}
