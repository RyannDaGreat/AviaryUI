/**
 * Paying energy costs from a player's springs and other energy sources.
 */
import {chars} from './chars.js';
import {planPayment} from './mana.js';
import {isSick, touch} from './core.js';

/**
 * Query. Untapped energy sources a player controls: permanents with a `mana` ability. A creature with a mana
 * ability is a source only if it is not summoning sick.
 *
 * @param {object} state
 * @param {number} p - player index
 * @returns {{oid: number, colors: string[], amount: number}[]}
 */
export function manaSources(state, p) {
  const out = [];
  for (const oid of state.bf) {
    const o = state.objs[oid];
    if (o.tapped) continue;
    const c = chars(state, oid);
    if (c.controller !== p) continue;
    for (const ab of c.abilities) {
      if (ab.type !== 'mana') continue;
      if (c.types.includes('creature') && isSick(state, oid)) continue;
      out.push({oid, colors: ab.produces, amount: ab.amount || 1});
      break;
    }
  }
  return out;
}

/**
 * Query. Can player `p` pay `cost` (parsed, with X already applied) right now?
 *
 * @param {object} state
 * @param {number} p
 * @param {{generic: number, pips: object}} cost
 * @returns {boolean}
 */
export function canPay(state, p, cost) {
  return planPayment(cost, manaSources(state, p), state.players[p].pool) !== null;
}

/**
 * Command. Pays a cost: spends floating energy first, then taps sources. Returns false (and changes nothing)
 * if it cannot be paid.
 *
 * @param {object} state
 * @param {number} p
 * @param {{generic: number, pips: object}} cost
 * @param {{oid: number, colors: string[], amount: number}[]} [sources] - restricts which sources may be used
 * @returns {boolean}
 */
export function payMana(state, p, cost, sources = manaSources(state, p)) {
  const plan = planPayment(cost, sources, state.players[p].pool);
  if (!plan) return false;
  const pool = state.players[p].pool;
  for (const c in plan.pool) pool[c] -= plan.pool[c];
  const done = new Set();
  for (const t of plan.taps) {
    if (done.has(t.oid)) continue;
    done.add(t.oid);
    state.objs[t.oid].tapped = true;
  }
  touch(state);
  return true;
}
