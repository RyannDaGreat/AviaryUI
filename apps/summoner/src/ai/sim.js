/**
 * Simulation helpers for the AI: candidate answers, auto-play ("settle"), the default policies, hidden-information sampling
 * (determinization) and state fingerprints for transposition pruning.
 */
import {subsets, other} from '../engine/util.js';
import {evaluate, creatureWorth} from './eval.js';
import {CARD} from '../engine/registry.js';

const MAX_PICK_CANDIDATES = 40;    // answers tried for a pick question (the best-ranked first)
const MAX_PICK_GENERATE = 400;     // subsets generated before filtering by a level-sum rule
const RECENT_STEPS = 12;  // steps named in the error when a simulation loops
const SETTLE_GUARD = 600;          // a simulation that needs more steps than this is a rules loop
const SUB_ASK_BRANCH = 12;         // answers tried for a follow-up question inside one greedy option
const NON_CREATURE_WORTH = 500;
const CREATURE_IN_HAND_BASE = 200;
const CREATURE_ATK_WEIGHT = 0.8;

/** Query. A rough worth of a card wherever it is (for ranking answers). */
export function uidWorth(g, uid) {
  const c = g.card(uid), d = CARD(c.id);
  if (d.type !== 'creature') return NON_CREATURE_WORTH;
  return c.zone === 'mon' ? creatureWorth(g, uid) : CREATURE_ATK_WEIGHT * d.atk + CREATURE_IN_HAND_BASE;
}

/** Query. The legal answers to the pending question, best-ranked first. Menu: indexes. Pick: uid arrays. Choice: indexes. Yes/no: booleans. */
export function candidates(g, max = MAX_PICK_CANDIDATES) {
  const pend = g.s.pending;
  if (pend.type === 'menu') return pend.options.map((_, i) => i);
  if (pend.kind === 'yesno') return [true, false];
  if (pend.kind === 'choice') return pend.options.map((_, i) => i);
  const cost = pend.role === 'cost';
  const ranked = [...pend.options].sort((a, b) => (cost ? uidWorth(g, a) - uidWorth(g, b) : uidWorth(g, b) - uidWorth(g, a)));
  let sets = subsets(ranked, pend.min, pend.max, MAX_PICK_GENERATE);
  if (pend.sumLevel) {
    const {target, atLeast} = pend.sumLevel;
    sets = sets.filter(set => { const sum = set.reduce((t, u) => t + g.level(u), 0); return atLeast ? sum >= target : sum === target; });
  }
  return sets.slice(0, max);
}

/** Query. A stable text key of an answer: for menus the action itself (so it matches across clones). */
export function answerKey(g, answer) {
  const pend = g.s.pending;
  return pend.type === 'menu' ? JSON.stringify(pend.options[answer]) : JSON.stringify(answer);
}
/** Query. The index (or value) in the pending question that matches a key, or -1. */
export function findAnswer(g, key) {
  const pend = g.s.pending;
  if (!pend) return -1;
  if (pend.type === 'menu') return pend.options.findIndex(a => JSON.stringify(a) === key);
  const all = candidates(g, MAX_PICK_GENERATE);
  return all.findIndex(a => JSON.stringify(a) === key) < 0 ? -1 : all.find(a => JSON.stringify(a) === key);
}

/** Command. Steps a game with `policy` until `stop(g)`. */
export function settle(g, stop, policy) {
  const recent = [];
  for (let i = 0; i < SETTLE_GUARD; i++) {
    if (g.over || stop(g)) return g;
    const answer = policy(g), pend = g.s.pending;
    recent.push(`turn ${g.s.turn} ${g.s.phase} p${pend.p}: ${pend.type === 'menu' ? g.describe(pend.options[answer]) : `${pend.title} -> ${JSON.stringify(answer)}`}`);
    if (recent.length > RECENT_STEPS) recent.shift();
    g.step(answer);
  }
  throw new Error(`settle: simulation did not finish after ${SETTLE_GUARD} steps. Last steps:\n${recent.join('\n')}`);
}

const menuIndex = (pend, type, to) => pend.options.findIndex(a => a.type === type && (to === undefined || a.to === to));

/** Query. Cheapest legal answer: pass in windows, end the phase in menus, first-ranked answer to questions. */
export function passPolicy(g) {
  const pend = g.s.pending;
  if (pend.type === 'menu') {
    const pass = menuIndex(pend, 'pass');
    return pass >= 0 ? pass : menuIndex(pend, 'phase', 'end');
  }
  return candidates(g, 1)[0];
}

const isMenuOf = (pend, p) => pend.type === 'menu' && pend.p === p;
const isTurnMenu = pend => pend.type === 'menu' && pend.ctx !== 'respond';

/**
 * Query. Value of the position after the current pending state is played on with default answers, from p's view.
 * Branches on follow-up questions of p while `depth` > 0 (best answer wins).
 */
export function valueAfter(g, p, depth = 1) {
  settle(g, x => { const pend = x.s.pending; return isTurnMenu(pend) || isMenuOf(pend, p) || (depth > 0 && pend.type === 'ask' && pend.p === p); }, passPolicy);
  const pend = g.s.pending;
  if (g.over || !(pend.type === 'ask' && pend.p === p)) return evaluate(g, p);
  let best = -Infinity;
  for (const answer of candidates(g, SUB_ASK_BRANCH)) {
    const c = g.clone(true);
    c.step(answer);
    best = Math.max(best, valueAfter(c, p, depth - 1));
  }
  return best;
}

/** Query. One-step-lookahead choice for the player whose question is pending: the answer whose resulting position scores best. */
export function greedyChoice(g, bias = () => 0) {
  const pend = g.s.pending, p = pend.p, options = candidates(g);
  if (options.length === 1) return options[0];
  let best = options[0], bestScore = -Infinity;
  for (const answer of options) {
    const c = g.clone(true);
    c.step(answer);
    const score = valueAfter(c, p) + bias(g, pend, answer);
    if (score > bestScore) { bestScore = score; best = answer; }
  }
  return best;
}

/** Query. Small bonus so equal-looking options resolve sensibly: go to battle before ending, attack before nothing. */
export function tieBias(g, pend, answer) {
  if (pend.type !== 'menu') return 0;
  const a = pend.options[answer];
  if (a.type === 'phase') return a.to === 'end' ? 0 : a.to === 'battle' ? 1 : 0.5;
  if (a.type === 'pass') return 0;
  return 2;
}

/** The policy for the baseline "greedy" player and for modelling opponents in simulation. */
export const greedyPolicy = g => greedyChoice(g, tieBias);

/**
 * Command (builds a copy). Samples the opponent's hidden cards: the cards in the opponent's hand, deck and face-down slots are
 * shuffled among those places (face-down creatures stay creatures, face-down support cards stay rites/ambushes).
 * Uses the opponent's decklist (the multiset of hidden cards equals that list minus the public cards) and nothing else.
 * @returns {import('../engine/game.js').Game} a light copy.
 */
export function determinize(g, me, random = Math.random) {
  const c = g.clone(true), s = c.s, o = other(me);
  const known = new Set(s.chain.map(link => link.uid));  // a card on the chain was shown when it was activated: it keeps its identity
  const slotsDownMon = c.mons(o).filter(u => !s.c[u].face && !known.has(u)), slotsDownSup = c.sups(o).filter(u => !s.c[u].face && !known.has(u));
  const rest = [...c.z(o, 'hand'), ...c.z(o, 'deck')].filter(u => !known.has(u));
  const ids = [...slotsDownMon, ...slotsDownSup, ...rest].map(u => s.c[u].id);
  const shuffled = [...ids].sort(() => random() - 0.5);
  const take = pred => { const i = shuffled.findIndex(pred); return i < 0 ? shuffled.shift() : shuffled.splice(i, 1)[0]; };
  for (const u of slotsDownMon) s.c[u].id = take(id => CARD(id).type === 'creature' && !CARD(id).vault);
  for (const u of slotsDownSup) s.c[u].id = take(id => CARD(id).type !== 'creature');
  for (const u of rest) s.c[u].id = take(() => true);
  return c;
}

/** Query. A compact string identifying a position for transposition pruning (card ids and states, not uids). */
export function fingerprint(g) {
  const s = g.s;
  const field = (p, zone) => g.z(p, zone).map(u => { if (u === null) return '-'; const c = s.c[u]; return `${c.id}${c.face ? 'u' : 'd'}${c.pos[0]}${c.attacks}${c.charges.length}${c.mods.length}${c.moved === s.turn ? 'm' : ''}${c.on ?? ''}`; }).join(',');
  // a question in the middle of an action (the action and the answers so far) is part of the position: two actions on the same board are different lines
  const asking = s.proc ? JSON.stringify([s.proc.kind, s.proc.a, s.proc.tape]) : '';
  const parts = [s.turn, s.tp, s.phase, s.battle ? `${s.battle.a}>${s.battle.t}` : '', s.chain.length, JSON.stringify(s.used), asking];
  for (let p = 0; p < 2; p++) {
    const pl = s.players[p];
    parts.push(pl.life, pl.normals, field(p, 'mon'), field(p, 'sup'), field(p, 'terrain'));
    for (const zone of ['hand', 'crypt', 'void']) parts.push(g.z(p, zone).map(u => s.c[u].id).sort().join(','));
    parts.push(pl.z.deck.length, pl.z.vault.length);
  }
  return parts.join('|');
}
