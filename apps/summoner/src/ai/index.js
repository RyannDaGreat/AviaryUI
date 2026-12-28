/**
 * The AI players. `createAgent(level, seed)` returns an agent with `decide(game)` -> {answer, why}.
 * Levels: novice (sane random), greedy (one-step lookahead), veteran (turn-line beam search), master (beam search + samples + reply check).
 * Strong levels read the opponent's decklist (never their hand): the hidden cards are sampled from it.
 */
import {planTurn, chooseByRollout, LEVELS} from './planner.js';
import {candidates, findAnswer, greedyPolicy, passPolicy} from './sim.js';
import {nextRandom} from '../engine/util.js';
import {withWeights, DEFAULT_WEIGHTS} from './eval.js';
import {STRONG_WEIGHTS} from './weights.js';

export const AI_LEVELS = [
  {id: 'novice', label: 'Novice', blurb: 'Plays legal cards at random and avoids bad attacks.'},
  {id: 'greedy', label: 'Greedy', blurb: 'Picks the move that looks best right now. No planning.'},
  {id: 'veteran', label: 'Veteran', blurb: 'Plans its whole turn and answers chains with a quick look ahead.'},
  {id: 'master', label: 'Master', blurb: 'Plans several lines, guesses your hidden cards, and checks your reply.'},
];

const NOVICE_END_BIAS = 0.15;   // chance a novice ends the phase while it still has actions

/** Pure function. A seeded random source. @example const r = seeded(1); r() === seeded(1)() // true */
export function seeded(seed) {
  let state = seed | 0;
  return () => { const r = nextRandom(state); state = r.seed; return r.value; };
}

/** Query. Whether the pending decision is part of the player's own turn (planned), not a response during the opponent's turn. */
const inOwnTurn = (g, me) => g.s.tp === me;

/**
 * Query. A novice move: random legal action, but not attacks that lose, and the phase ends sometimes early.
 */
function noviceChoice(g, random) {
  const pend = g.s.pending;
  if (pend.type !== 'menu') {
    const all = candidates(g, 20);
    return all[Math.floor(random() * all.length)];
  }
  const sane = pend.options.map((a, i) => i).filter(i => {
    const a = pend.options[i];
    if (a.type === 'attack' && a.target !== null) return g.atk(a.uid) > (g.s.c[a.target].pos === 'atk' ? g.atk(a.target) : g.dfn(a.target)) || !g.s.c[a.target].face;
    return a.type !== 'phase' && a.type !== 'pass';
  });
  const phases = pend.options.map((a, i) => i).filter(i => pend.options[i].type === 'phase' || pend.options[i].type === 'pass');
  const pool = sane.length && random() > NOVICE_END_BIAS ? sane : phases.length ? phases : sane;
  const choice = pool[Math.floor(random() * pool.length)];
  const attackIdx = phases.find(i => pend.options[i].to === 'battle');
  return pend.ctx === 'main' && attackIdx !== undefined && random() < 0.5 && !sane.length ? attackIdx : choice;
}

/** An AI player. Keeps its turn plan between calls. */
export class Agent {
  constructor(level, seed = 1, {thinkMs = null, weights = null} = {}) {
    if (!AI_LEVELS.some(l => l.id === level)) throw new Error(`unknown AI level ${level}`);
    this.level = level; this.random = seeded(seed); this.plan = null; this.thinkMs = thinkMs;
    this.weights = weights ?? (level === 'veteran' || level === 'master' ? STRONG_WEIGHTS : DEFAULT_WEIGHTS);  // strong levels use the tuned table, the baseline the hand-set one
  }

  /**
   * Command (reads the game). Chooses the answer to the game's pending question.
   * @param {import('../engine/game.js').Game} g
   * @returns {{answer: number|boolean|number[], why: string, nodes?: number}}
   */
  decide(g) { return withWeights(this.weights, () => this.think(g)); }

  /** Command (reads the game). The decision itself, with this agent's evaluation weights in force. */
  think(g) {
    const pend = g.s.pending, me = pend.p;
    if (this.level === 'novice') return {answer: noviceChoice(g, this.random), why: 'Random legal move without bad attacks.'};
    if (this.level === 'greedy') return {answer: greedyPolicy(g), why: 'Best position after one move.'};
    const cfg = {...LEVELS[this.level], random: this.random};
    const think = this.thinkMs;
    if (inOwnTurn(g, me)) return this.follow(g, me, cfg, think);
    const {answer, scores} = chooseByRollout(g, me, cfg);
    const text = scores.length ? scores.map(s => `${this.say(g, s.answer)} ${Math.round(s.score)}`).join('; ') : 'Only one choice.';
    return {answer, why: `Response check over ${cfg.respondSamples} guesses of your hand: ${text}.`};
  }

  /** Command. Follows the stored plan while it still matches the game; otherwise plans again. */
  follow(g, me, cfg, think) {
    if (this.plan && this.plan.turn === g.s.turn && this.plan.keys.length) {
      const answer = findAnswer(g, this.plan.keys[0]);
      if (answer !== -1) { this.plan.keys.shift(); return {answer, why: `Plan step (line value ${this.plan.score}). ${this.plan.summary}`}; }
    }
    const result = planTurn(g, me, {...cfg, deadline: think ? Date.now() + think : undefined});
    const first = result.lines[0];
    const summary = first.text.length ? `Plan: ${first.text.join(' -> ')}.` : 'Plan: do nothing more this turn.';
    this.plan = {turn: g.s.turn, keys: result.keys.slice(1), score: result.score, summary};
    const answer = findAnswer(g, result.keys[0]);
    if (answer === -1) return {answer: passPolicy(g), why: 'No plan matched; using the safe default.', nodes: result.nodes};
    const alt = result.lines.slice(1).map(l => `${l.score}`).join(', ');
    return {answer, why: `${summary} Value ${result.score} (other lines: ${alt || 'none'}; ${result.nodes} positions searched).`, nodes: result.nodes};
  }

  /** Query. Short text for an answer. */
  say(g, answer) {
    const pend = g.s.pending;
    if (pend.type === 'menu') return g.describe(pend.options[answer]);
    if (pend.kind === 'yesno') return answer ? 'Yes' : 'No';
    if (pend.kind === 'choice') return String(pend.options[answer]);
    return answer.map(u => g.name(u)).join(' + ') || 'none';
  }
}

/** Command. Creates an AI agent. */
export const createAgent = (level, seed, options) => new Agent(level, seed, options);
