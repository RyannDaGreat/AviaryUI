/**
 * Position evaluation and card knowledge for the AI. Values are in "vanilla 2/2 creature" units; the final score
 * is squashed to a win-chance-like number in [0, 1].
 */
import {chars, defOf} from '../engine/chars.js';
import {hasKeyword} from '../engine/cards.js';

/** Weight of one life point, in creature units. */
const LIFE_WEIGHT = 0.12;
/** Below this life total, each missing point costs extra (a loss is near). */
const DANGER_LIFE = 8;
const DANGER_WEIGHT = 0.1;
/** Value of a card in hand and of the first springs on the battlefield. */
const HAND_CARD_VALUE = 0.75;
const MAX_VALUED_HAND = 8;
const SPRING_VALUES = [1.1, 1.1, 1, 1, 0.8, 0.6, 0.4, 0.25];
/** Scale of the tanh squash: a difference of this many units is about a 73% win chance. */
const SQUASH = 5;
const BASE_CREATURE = 0.8;
const POWER_WEIGHT = 0.3;
const TOUGHNESS_WEIGHT = 0.22;
const ABILITY_VALUE = 0.35;
const EVASION_POWER_WEIGHT = 0.16;
const KEYWORD_VALUES = {
  glide: 0.2, lance: 0.25, twinlance: 0.6, overrun: 0.2, venom: 0.5, warmth: 0.3, pack: 0.2, veil: 0.2,
  permafrost: 0.5, slip: 0.4, dread: 0.15, rush: 0.05, steady: 0.1, skywatch: 0.1, snap: 0.05, anchor: -0.4, meek: -0.3, reckless: -0.1,
};
const WIN_SCORE = 1;

/**
 * Query. Value of a permanent on the battlefield (creature units), using its derived characteristics.
 *
 * @param {object} state
 * @param {number} oid
 * @returns {number}
 */
export function permanentValue(state, oid) {
  const c = chars(state, oid);
  const o = state.objs[oid];
  if (c.types.includes('spring')) return 0;
  if (!c.types.includes('creature')) return BASE_CREATURE + 0.08 * c.cmc + (c.abilities.length ? ABILITY_VALUE * 0.5 : 0);
  const tou = Math.max(0, c.tou - o.dmg);
  let v = BASE_CREATURE + POWER_WEIGHT * Math.max(0, c.pow) + TOUGHNESS_WEIGHT * tou;
  const ev = c.kw.some((k) => k === 'glide' || k === 'slip' || k === 'dread' || k === 'pack');
  if (ev) v += EVASION_POWER_WEIGHT * Math.max(0, c.pow);
  for (const k of c.kw) {
    const name = k.split(':')[0];
    v += KEYWORD_VALUES[name] || 0;
  }
  for (const ab of c.abilities) if (ab.type !== 'mana' && !ab.keyword) v += ABILITY_VALUE;
  return v;
}

/**
 * Query. Static value of a card definition (for hand quality, discards, bottoming).
 *
 * @param {object} def - card definition
 * @returns {number}
 * @example cardValue(cardDef('spring_F')) // 0.9
 */
export function cardValue(def) {
  if (def.type === 'spring') return 0.9;
  if (def.type === 'creature') return BASE_CREATURE + POWER_WEIGHT * def.pow + TOUGHNESS_WEIGHT * def.tou + (def.kw.length + def.abilities.length) * 0.15;
  return 0.7 + 0.12 * def.cmc;
}

/**
 * Query. Score of one player's side (life, board, hand, springs), in creature units.
 */
function sideScore(state, p) {
  const pl = state.players[p];
  let s = LIFE_WEIGHT * pl.life;
  if (pl.life < DANGER_LIFE) s -= DANGER_WEIGHT * (DANGER_LIFE - Math.max(pl.life, 0)) ** 1.3;
  s += HAND_CARD_VALUE * Math.min(pl.hand.length, MAX_VALUED_HAND);
  let springs = 0;
  for (const id of state.bf) {
    const c = chars(state, id);
    if (c.controller !== p) continue;
    if (c.types.includes('spring')) {
      s += SPRING_VALUES[Math.min(springs, SPRING_VALUES.length - 1)];
      springs++;
    } else s += permanentValue(state, id);
  }
  if (pl.library.length < 4) s -= (4 - pl.library.length) * 0.8;
  return s;
}

/**
 * Query. Win-chance-like score for player `p`: 1 = won, 0 = lost, 0.5 = even.
 *
 * @param {object} state
 * @param {number} p
 * @returns {number} in [0, 1]
 */
export function evaluate(state, p) {
  if (state.winner !== null) return state.winner === 'draw' ? 0.5 : state.winner === p ? WIN_SCORE : 1 - WIN_SCORE;
  const diff = sideScore(state, p) - sideScore(state, 1 - p);
  return 0.5 + 0.5 * Math.tanh(diff / SQUASH);
}

// ---------------------------------------------------------------------------------------------------------------
// Which targets make sense for a card

const HOSTILE_OPS = new Set(['damage', 'destroy', 'exile', 'tap', 'freeze', 'bounce', 'counter', 'counterUnless', 'control', 'tuck', 'lose', 'mill', 'discard', 'sacrifice']);
const FRIENDLY_OPS = new Set(['pump', 'grant', 'untap', 'attach', 'gain', 'setPT', 'continuous', 'return', 'extraTurn']);
const TARGET_KEYS = ['sel', 'to', 'who', 'a', 'b', 'of'];

/**
 * Pure function. For a list of ops, who each target index should belong to: 'hostile' (an opponent's), 'friendly'
 * (yours) or 'any'.
 *
 * @param {object[]} ops
 * @param {number} n - number of target specs
 * @returns {string[]}
 * @example polarityOfOps([{op: 'damage', to: 't0', n: 3}], 1) // ['hostile']
 */
export function polarityOfOps(ops, n) {
  const out = new Array(n).fill('any');
  const mark = (sel, pol) => {
    const m = typeof sel === 'string' && /^t(\d)$/.exec(sel);
    if (m && +m[1] < n) out[+m[1]] = out[+m[1]] === 'any' || out[+m[1]] === pol ? pol : 'any';
  };
  const walk = (list) => {
    for (const op of list) {
      let pol = HOSTILE_OPS.has(op.op) ? 'hostile' : FRIENDLY_OPS.has(op.op) ? 'friendly' : 'any';
      if (op.op === 'counters') pol = op.kind === 'm1' || (typeof op.n === 'number' && op.n < 0) ? 'hostile' : 'friendly';
      if (op.op === 'fight') {
        mark(op.a, 'friendly');
        mark(op.b, 'hostile');
        continue;
      }
      if (op.op === 'attach') {
        mark(op.to, 'friendly');
        continue;
      }
      if (op.op === 'becomeCopy') {
        mark(op.sel, 'friendly');
        continue;
      }
      if (op.op === 'gain' || op.op === 'return') pol = 'friendly';
      if (op.op === 'continuous' && op.control !== undefined) pol = 'any';
      for (const k of TARGET_KEYS) if (op[k] !== undefined) mark(op[k], pol);
      for (const key of ['then', 'else', 'do', 'effect']) if (Array.isArray(op[key])) walk(op[key]);
      if (op.options) for (const o of op.options) walk(o.do);
    }
  };
  walk(ops);
  return out;
}

const POLARITY_CACHE = new Map();

/**
 * Query. Target polarity list for a spell mode or an ability of a card (cached).
 *
 * @param {object} def
 * @param {{kind: 'spell'|'ability', mode?: number, ab?: object}} what
 * @returns {string[]}
 */
export function polarityOf(def, what) {
  const key = def.id + ':' + (what.kind === 'spell' ? 's' + (what.mode || 0) : 'a' + what.ab.i);
  let r = POLARITY_CACHE.get(key);
  if (!r) {
    let ops;
    let specs;
    if (what.kind === 'spell') {
      if (def.modes) {
        ops = def.modes[what.mode || 0].effect;
        specs = def.modes[what.mode || 0].targets || [];
      } else {
        ops = def.effect || [];
        specs = def.attach ? [def.attach] : def.targets || [];
      }
      if (def.attach) r = ['friendly'];
    } else {
      ops = what.ab.effect || [];
      specs = what.ab.targets || [];
    }
    r = r || polarityOfOps(ops, specs.length);
    POLARITY_CACHE.set(key, r);
  }
  return r;
}

/**
 * Query. Do these targets make sense for `p` (hostile at opponents, friendly at yourself)?
 *
 * @param {object} state
 * @param {number} p - the acting player
 * @param {(number|string|null)[]} targets
 * @param {string[]} polarity
 * @returns {boolean}
 */
export function targetsSensible(state, p, targets, polarity) {
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    if (t === null || t === undefined) continue;
    const pol = polarity[i] || 'any';
    if (pol === 'any') continue;
    let controller;
    if (typeof t === 'string') controller = +t.slice(1);
    else {
      const o = state.objs[t];
      controller = o.zone === 'battlefield' ? chars(state, t).controller : o.zone === 'stack' ? stackController(state, t) : o.owner;
    }
    if (pol === 'hostile' && controller === p) return false;
    if (pol === 'friendly' && controller !== p) return false;
  }
  return true;
}

/** Query. Controller of the spell with card id `oid` on the stack. */
function stackController(state, oid) {
  const it = state.stack.find((x) => x.oid === oid);
  return it ? it.controller : state.objs[oid].owner;
}

export {defOf, hasKeyword};
