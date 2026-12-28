/**
 * Turn planner: beam search over the player's own sequence of decisions in one turn (summons, effects, chain responses, attacks),
 * on a sampled guess of the opponent's hidden cards; the best lines are then replayed on other samples and after the opponent's
 * reply, and the line with the best average position wins.
 */
import {evaluate} from './eval.js';
import {candidates, answerKey, findAnswer, settle, greedyPolicy, passPolicy, determinize, fingerprint} from './sim.js';

const MAX_DEPTH = 60;            // decisions in one turn line (summons, targets, attacks ...)
const CANDIDATES_PER_NODE = 30;  // answers expanded per node
const TOP_LINES = 8;             // lines kept for the replay stage

// rollout: the best `lines` lines are each played on `samples` guesses of the opponent's hand, both sides with the greedy policy, for `turns` more turns.
export const LEVELS = {
  veteran: {beam: 10, samples: 1, replies: 0, maxNodes: 1500, respondSamples: 3, rollout: {lines: 3, samples: 1, turns: 2}},
  master: {beam: 32, samples: 4, replies: 6, maxNodes: 9000, respondSamples: 8, rollout: {lines: 6, samples: 3, turns: 4}},
};

const myStop = me => g => g.over || g.s.tp !== me || g.s.pending.p === me;
const isTerminal = (g, me) => g.over || g.s.tp !== me;
const myNextMain = me => g => g.over || (g.s.tp === me && g.s.pending.type === 'menu' && g.s.pending.ctx === 'main' && g.s.pending.p === me);

/** Query. Plain readable text of a menu action key (JSON of the action) using names from game `g`. */
function describeKey(g, key) {
  const parsed = JSON.parse(key);
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed) && parsed.type ? g.describe(parsed) : null;
}

/**
 * Command (reads and copies the game; does not change it). Plans the rest of player `me`'s turn.
 * @param {import('../engine/game.js').Game} g Game paused at a decision of `me` in their own turn.
 * @param {number} me
 * @param {{beam: number, samples: number, replies: number, maxNodes: number, deadline?: number, random?: () => number}} o
 * @returns {{keys: string[], score: number, lines: Array<{score: number, text: string[]}>, nodes: number}}
 */
export function planTurn(g, me, o) {
  const random = o.random ?? Math.random;
  const sample0 = determinize(g, me, random);
  const stop = myStop(me);
  settle(sample0, stop, greedyPolicy);
  let beam = [{g: sample0, keys: [], score: evaluate(sample0, me)}];
  const finals = [];
  let nodes = 0;
  const outOfBudget = () => nodes >= o.maxNodes || (o.deadline !== undefined && Date.now() > o.deadline);

  for (let depth = 0; depth < MAX_DEPTH && beam.length && !outOfBudget(); depth++) {
    const next = new Map();
    for (const node of beam) {
      if (outOfBudget()) { finals.push(node); continue; }
      for (const answer of candidates(node.g, CANDIDATES_PER_NODE)) {
        const key = answerKey(node.g, answer);
        const child = node.g.clone(true);
        child.step(answer);
        settle(child, stop, greedyPolicy);
        nodes++;
        const entry = {g: child, keys: [...node.keys, key], score: evaluate(child, me)};
        if (isTerminal(child, me)) finals.push(entry);
        else {
          const fp = fingerprint(child);
          if (!next.has(fp) || next.get(fp).score < entry.score) next.set(fp, entry);
        }
      }
    }
    beam = [...next.values()].sort((a, b) => b.score - a.score).slice(0, o.beam);
  }
  finals.push(...beam);

  const seen = new Set(), top = [];
  for (const line of finals.sort((a, b) => b.score - a.score)) {
    const fp = fingerprint(line.g) + line.g.s.pending?.type;
    if (seen.has(fp)) continue;
    seen.add(fp); top.push(line);
    if (top.length >= TOP_LINES) break;
  }

  // replay stage: other samples of the opponent's hidden cards, and the opponent's reply
  const samples = Array.from({length: Math.max(0, o.samples - 1)}, () => determinize(g, me, random));
  const roll = o.rollout;
  const rolled = roll ? top.slice(0, roll.lines).map(line => {
    const guesses = [line.g, ...Array.from({length: roll.samples - 1}, () => replay(determinize(g, me, random), me, line.keys))];
    return {...line, final: guesses.reduce((t, end) => t + rollout(end, me, roll.turns), 0) / guesses.length};
  }) : null;
  const scored = rolled ?? top.map((line, i) => {
    const scores = [line.score];
    if (o.replies > 0 && i < o.replies) scores[0] = afterReply(line.g, me);
    for (const sample of samples) {
      const end = replay(sample, me, line.keys);
      scores.push(o.replies > 0 && i < o.replies ? afterReply(end, me) : evaluate(end, me));
    }
    return {...line, final: scores.reduce((t, x) => t + x, 0) / scores.length};
  });
  scored.sort((a, b) => b.final - a.final);
  const best = scored[0];
  const lines = scored.slice(0, 3).map(line => ({score: Math.round(line.final), text: line.keys.map(k => describeKey(sample0, k)).filter(Boolean)}));
  return {keys: best.keys, score: Math.round(best.final), lines, nodes};
}

/** Command (copies). Plays the position on for `turns` turns with the greedy policy on both sides, then scores it. A finished duel scores +-WIN_SCORE. */
function rollout(g, me, turns) {
  const c = g.clone(true);
  if (c.over) return evaluate(c, me);
  const end = c.s.turn + turns;
  settle(c, x => x.over || x.s.tp !== me, passPolicy);
  settle(c, x => x.over || x.s.turn >= end, greedyPolicy);
  return evaluate(c, me);
}

/** Command (consumes its copy). Plays the end of my turn with defaults, then the opponent's turn greedily; position at my next main phase. */
function afterReply(g, me) {
  if (g.over) return evaluate(g, me);
  const c = g.clone(true);
  settle(c, x => x.over || x.s.tp !== me, passPolicy);
  settle(c, myNextMain(me), greedyPolicy);
  return evaluate(c, me);
}

/** Command (copies). Replays a line (answer keys) on another sample; stops when a step is no longer legal; ends the turn with defaults. */
function replay(sample, me, keys) {
  const g = sample.clone(true), stop = myStop(me);
  settle(g, stop, greedyPolicy);
  for (const key of keys) {
    if (isTerminal(g, me)) break;
    const answer = findAnswer(g, key);
    if (answer === -1) break;
    g.step(answer);
    settle(g, stop, greedyPolicy);
  }
  if (!isTerminal(g, me)) settle(g, x => isTerminal(x, me), passPolicy);
  return g;
}

/**
 * Command (reads and copies). Chooses an answer for a decision outside the player's planned turn (a chain response, a question during
 * the opponent's turn): each candidate is played on several samples of the opponent's hidden cards to the player's next main phase.
 * @returns {{answer: number|boolean|number[], scores: Array<{answer: any, score: number}>}}
 */
export function chooseByRollout(g, me, o) {
  const random = o.random ?? Math.random;
  const options = candidates(g, 12);
  if (options.length === 1) return {answer: options[0], scores: []};
  const samples = Array.from({length: o.respondSamples}, () => determinize(g, me, random));
  const pend = g.s.pending;
  const scores = options.map(answer => {
    const total = samples.reduce((t, sample) => {
      const c = sample.clone(true);
      c.step(answer);
      settle(c, myNextMain(me), greedyPolicy);
      return t + evaluate(c, me);
    }, 0);
    const bonus = pend.type === 'menu' && pend.options[answer].type === 'pass' ? 1 : 0;  // keep cards when the lines are equal
    return {answer, score: total / samples.length + bonus};
  });
  scores.sort((a, b) => b.score - a.score);
  return {answer: scores[0].answer, scores};
}
