/**
 * Position evaluation for the AI. Scores are in "life point equivalents": a card in hand is about 500, 1000 ATK on the board is about 800.
 * evaluate(g, p) > 0 means player p is ahead. The numbers live in a weight table so they can be tuned by self-play (scripts/tune.mjs)
 * and so the plain "greedy" baseline can keep the original hand-set table while the strong levels use the tuned one (weights.js).
 */
import {other} from '../engine/util.js';

export const WIN_SCORE = 1e7;
const LOW_LIFE = 2500;          // below this the player is in danger and life counts extra
const DECK_SAFE = 6;           // fewer cards than this in the deck is dangerous (decking out)

/** The hand-set weights (the baseline). */
export const DEFAULT_WEIGHTS = {
  life: 0.5, lowLife: 1.2, hand: 500, setCard: 540, faceUpSupport: 350, terrain: 250, cryptCard: 30, vaultCard: 200,
  faceDownCreature: 900, effectBonus: 250, charge: 300, mainStat: 0.8, offStat: 0.25, deckPenalty: 600, pressure: 0.2,
  creatureFlat: 0, oppScale: 1,
};

let W = DEFAULT_WEIGHTS;

/**
 * Command (changes the weights in use for the duration of `fn`). Runs `fn` with another weight table; the AI is single-threaded per page or worker.
 * @example withWeights({...DEFAULT_WEIGHTS, hand: 300}, () => evaluate(g, 0))
 */
export function withWeights(weights, fn) {
  const before = W;
  W = weights ?? DEFAULT_WEIGHTS;
  try { return fn(); } finally { W = before; }
}

/** Query. Worth of one creature on the field. */
export function creatureWorth(g, uid) {
  const c = g.card(uid), d = g.def(uid);
  if (!c.face) return W.faceDownCreature;
  const atk = g.atk(uid), def = g.dfn(uid);
  const stats = c.pos === 'atk' ? W.mainStat * atk + W.offStat * def : W.mainStat * def + W.offStat * atk;
  const effects = d.effects.length ? W.effectBonus : 0;
  return stats + effects + W.charge * c.charges.length + W.creatureFlat;
}

/** Query. How much one player's side is worth (own view, no opponent terms). */
export function sideWorth(g, p) {
  const s = g.s, pl = s.players[p];
  let v = pl.life * W.life - Math.max(0, LOW_LIFE - pl.life) * W.lowLife;
  v += pl.z.hand.length * W.hand;
  for (const uid of g.mons(p)) v += creatureWorth(g, uid);
  for (const uid of g.sups(p)) v += s.c[uid].face ? W.faceUpSupport : W.setCard;
  if (pl.z.terrain[0] !== null) v += W.terrain;
  v += pl.z.crypt.length * W.cryptCard + pl.z.vault.length * W.vaultCard;
  v -= Math.max(0, DECK_SAFE - pl.z.deck.length) * W.deckPenalty;
  return v;
}

/** Query. Sum of ATK of a player's creatures that could attack (face-up, attack position). */
export function attackPotential(g, p) {
  return g.mons(p).reduce((t, uid) => (g.card(uid).face && g.card(uid).pos === 'atk' ? t + g.atk(uid) : t), 0);
}

/**
 * Query. Position score from player p's view. A finished duel scores +-WIN_SCORE (draw 0).
 * @param {import('../engine/game.js').Game} g
 * @param {number} p
 * @returns {number}
 */
export function evaluate(g, p) {
  const s = g.s, o = other(p);
  if (s.winner !== null) return s.winner === 'draw' ? 0 : s.winner === p ? WIN_SCORE : -WIN_SCORE;
  const pressureMe = Math.min(attackPotential(g, p), s.players[o].life) * W.pressure;
  const pressureOpp = Math.min(attackPotential(g, o), s.players[p].life) * W.pressure;
  return sideWorth(g, p) - W.oppScale * sideWorth(g, o) + pressureMe - pressureOpp;
}
