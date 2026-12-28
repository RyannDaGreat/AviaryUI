/**
 * A duel session: the game, who controls each seat, the AI loop, undo/redo, replay and save/load.
 * The whole duel is reproducible from its config and the list of answers (the engine is deterministic), so saving a duel
 * saves those, and undo and replay rebuild the game from them.
 */
import {Game} from '../engine/index.js';
import {position} from '../engine/position.js';
import {hasCard} from '../engine/registry.js';
import {decide, resetAgents, aiNotice} from './aiClient.js';

export const FILE_FORMAT = 'penguin-summoner-duel';
export const FILE_VERSION = 1;
const BASE_DELAY_MS = 1200;            // pause between AI actions at speed 1
const HUMAN_GAME_DELAY_MS = 450;       // pause between AI actions when a human plays (so they can follow)
const THINK_MS = {veteran: 700, master: 2500};  // wall-clock limit of one AI decision
export const SPEEDS = [0.5, 1, 2, 4, 8, 32];

let counter = 0;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

/** Query. Plain text for an answer to the pending question. */
export function sayAnswer(game, answer) {
  const pend = game.s.pending;
  if (pend.type === 'menu') return game.describe(pend.options[answer]);
  if (pend.kind === 'yesno') return answer ? 'Yes' : 'No';
  if (pend.kind === 'choice') return String(pend.options[answer]);
  return answer.length ? answer.map(u => game.name(u)).join(', ') : 'Nothing';
}

export class Session {
  version = $state(0);
  thinking = $state(false);
  paused = $state(false);
  speed = $state(1);
  notice = $state(null);
  viewIndex = $state(null);
  answers = $state([]);
  who = $state([]);
  notes = $state([]);
  removed = $state([]);

  /**
   * @param {{kind: string, title: string, decks?: Array<{main: string[], vault: string[]}>, position?: object, names: string[],
   *   controllers: Array<{type: 'human'|'ai', level?: string, script?: (g: Game) => {answer: any, why: string}}>, seed: number, first?: number|null,
   *   guide?: object}} cfg
   */
  constructor(cfg) {
    this.cfg = cfg; this.id = ++counter;
    this.replayCache = null; this.token = 0; this.loop = null; this.stepOnce = false;
    this.speed = cfg.speed ?? 1;
    this.build();
  }

  /** Command. (Re)creates the game and replays the answers. */
  build() {
    const {cfg} = this;
    this.token++;
    this.game = this.makeGame();
    for (const a of this.answers) this.game.step($state.snapshot(a));
    this.thinking = false;
    this.version++;
  }
  makeGame() {
    const {cfg} = this;
    return cfg.position ? position({...cfg.position, seed: cfg.seed, names: cfg.names}) : Game.create({decks: cfg.decks, seed: cfg.seed, first: cfg.first ?? null, names: cfg.names});
  }

  /** Query. The game being shown: the live one, or a past position while scrubbing the replay. */
  get shown() {
    void this.version;
    if (this.viewIndex === null) return this.game;
    if (this.replayCache?.index !== this.viewIndex) {
      const g = this.makeGame();
      for (const a of this.answers.slice(0, this.viewIndex)) g.step($state.snapshot(a));
      this.replayCache = {index: this.viewIndex, game: g};
    }
    return this.replayCache.game;
  }
  get live() { return this.viewIndex === null; }
  get pending() { void this.version; return this.game.s.pending; }
  get over() { void this.version; return this.game.over; }
  /** Query. Whether the seat is played by a human (or by nobody: both seats human). */
  isHuman(seat) { return this.cfg.controllers[seat].type === 'human'; }
  get humanTurn() { void this.version; return !this.game.over && this.live && this.isHuman(this.game.s.pending.p); }

  /** Command. Applies an answer for the pending question's player. The value may be a reactive proxy (a list the screen built); the game keeps a plain copy. */
  answer(value) {
    if (this.game.over || !this.live) return;
    const seat = this.game.s.pending.p;
    this.apply($state.snapshot(value), seat);
    this.removed = [];
    this.schedule();
  }
  apply(value, seat) {
    this.game.step(value);
    this.answers.push(value); this.who.push(seat);
    this.version++;
  }

  // ---------- AI ----------
  /** Command. Runs the AI loop if the pending question belongs to an AI. */
  schedule() {
    if (this.loop || this.game.over) return;
    this.loop = this.runAi().catch(error => { this.notice = `AI error: ${error.message}`; console.error(error); }).finally(() => { this.loop = null; this.thinking = false; });
  }
  delayMs() { return this.cfg.controllers.every(c => c.type === 'ai') ? BASE_DELAY_MS / this.speed : HUMAN_GAME_DELAY_MS; }

  async runAi() {
    const token = this.token;
    this.notice = aiNotice();
    while (!this.game.over && token === this.token) {
      const pend = this.game.s.pending, ctrl = this.cfg.controllers[pend.p];
      if (ctrl.type === 'human') return;
      if (this.paused && !this.stepOnce) return;
      this.thinking = true;
      const started = performance.now();
      const result = ctrl.script?.(this.game) ?? await decide(this.game, {key: `${this.id}:${pend.p}`, level: ctrl.level, seed: this.cfg.seed + pend.p, thinkMs: THINK_MS[ctrl.level] ?? 0});
      const wait = this.delayMs() - (performance.now() - started);
      if (wait > 0) await sleep(wait);
      if (token !== this.token) return;
      this.notes.push({n: this.answers.length, turn: this.game.s.turn, seat: pend.p, text: sayAnswer(this.game, result.answer), why: result.why});
      this.apply(result.answer, pend.p);
      if (this.stepOnce) { this.stepOnce = false; this.thinking = false; return; }
    }
  }
  /** Command. Pauses or resumes a duel between two AIs. */
  setPaused(value) { this.paused = value; if (!value) this.schedule(); }
  /** Command. Plays exactly one AI decision, then stays paused. */
  stepAi() { this.paused = true; this.stepOnce = true; this.schedule(); }

  // ---------- undo / redo / replay ----------
  /** Query. Whether the last human decision can be taken back. */
  get canUndo() { void this.version; return this.live && this.who.some(seat => this.isHuman(seat)); }
  get canRedo() { void this.version; return this.live && this.removed.length > 0; }
  /** Command. Takes back the last human decision (and the AI decisions after it). */
  undo() {
    if (!this.canUndo) return;
    const index = this.who.findLastIndex(seat => this.isHuman(seat));
    this.removed = [...this.answers.slice(index).map((a, i) => ({a, seat: this.who[index + i]})), ...this.removed];
    this.answers = this.answers.slice(0, index); this.who = this.who.slice(0, index);
    this.notes = this.notes.filter(note => note.n < index);
    resetAgents(`${this.id}:0`); resetAgents(`${this.id}:1`);
    this.build();
  }
  /** Command. Plays the taken-back decisions again. */
  redo() {
    if (!this.canRedo) return;
    const todo = this.removed; this.removed = [];
    for (const {a, seat} of todo) { const plain = $state.snapshot(a); this.game.step(plain); this.answers.push(plain); this.who.push(seat); }
    this.version++;
    this.schedule();
  }
  /** Command. Shows the position after `index` answers (null: the live game). */
  scrub(index) { this.viewIndex = index === null || index >= this.answers.length ? null : Math.max(0, index); this.version++; }

  // ---------- save / load ----------
  /** Query. The duel as a plain object for a file. */
  toJSON() {
    const {script, ...rest} = this.cfg;
    return {format: FILE_FORMAT, version: FILE_VERSION, cfg: {...rest, controllers: this.cfg.controllers.map(({type, level}) => ({type, level}))}, answers: this.answers, who: this.who, notes: this.notes};
  }
  get saveable() { return !this.cfg.controllers.some(c => c.script) && !this.cfg.guide; }

  /**
   * Command (builds a session). Creates a session from a saved duel; throws a readable error for a bad file.
   * @param {any} data parsed JSON
   */
  static fromJSON(data) {
    if (data?.format !== FILE_FORMAT) throw new Error('This file is not a saved Penguin Summoner duel.');
    if (data.version > FILE_VERSION) throw new Error(`This duel was saved by a newer version (${data.version}).`);
    const ids = [...(data.cfg.decks ?? []).flatMap(d => [...d.main, ...d.vault]), ...(data.cfg.position?.players ?? []).flatMap(pl => [...(pl.hand ?? []), ...(pl.deck ?? []), ...(pl.vault ?? [])])];
    const unknown = ids.find(id => typeof id === 'string' && !hasCard(id));
    if (unknown) throw new Error(`The duel uses a card this version does not know: ${unknown}.`);
    const session = new Session({...data.cfg});
    session.answers = data.answers; session.who = data.who; session.notes = data.notes ?? [];
    session.build();
    return session;
  }

  /** Command. Stops all work (leaving the duel). */
  dispose() { this.token++; resetAgents(`${this.id}:0`); resetAgents(`${this.id}:1`); }
}
