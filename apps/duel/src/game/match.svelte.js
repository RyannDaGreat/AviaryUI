/**
 * The match controller: owns one game's state, applies actions from people and from the AI, drives the AI in a
 * Web Worker, and offers undo/redo, replay and save/load. Components read `match.s` (the state to draw) and call
 * `match.act(action)`.
 *
 * A match is fully described by its config (decks, names, seed, who goes first, seats) and the list of actions taken,
 * because every random choice comes from the RNG stored in the game state (see RULES.md). Saving a match saves those two.
 */
import {apply, legalActions} from '../engine/rules.js';
import {clone} from '../engine/util.js';
import {describeAction} from '../ai/describe.js';
import {autoAction} from './auto.js';
import {initState} from './setups.js';

export const MATCH_FORMAT = 'penguin-duel-match';
/** Delay before the AI's action shows, per speed setting, in ms (the board needs time to be read). Instant means no delay. */
export const SPEEDS = [
  {value: 'slow', label: 'Slow', ms: 1800},
  {value: 'normal', label: 'Normal', ms: 800},
  {value: 'fast', label: 'Fast', ms: 250},
  {value: 'instant', label: 'Instant', ms: 0},
];
/** A pass or a no-op decision is shown this fraction as long as other AI actions. */
const QUIET_ACTION_SHARE = 0.35;
/** While paused, the AI loop checks this often for a resume or a step. */
const PAUSE_POLL_MS = 100;
/** Actions by the opponent that reveal nothing and so keep the player's undo history. */
const HARMLESS = new Set(['pass']);

let worker = null;
let nextRequest = 1;
const pendingRequests = new Map();

/**
 * Command. Asks the AI worker for a decision. Creates the worker on first use.
 *
 * @param {object} state - pending decision belongs to the AI
 * @param {string} level - AI level key
 * @returns {Promise<{action: object, why: string, stats?: object[], ms: number}>}
 */
function askAI(state, level) {
  if (!worker) {
    worker = new Worker(new URL('../ai/worker.js', import.meta.url), {type: 'module'});
    worker.onmessage = ({data}) => {
      const request = pendingRequests.get(data.id);
      pendingRequests.delete(data.id);
      if (data.error) request.reject(new Error(data.error));
      else request.resolve(data);
    };
    worker.onerror = (e) => {
      for (const request of pendingRequests.values()) request.reject(new Error(e.message));
      pendingRequests.clear();
    };
  }
  return new Promise((resolve, reject) => {
    const id = nextRequest++;
    pendingRequests.set(id, {resolve, reject});
    worker.postMessage({id, state: clone(state), level});
  });
}

/** Command. Waits for a number of ms (resolves at once for 0). */
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export class Match {
  /** @type {object} config: {decks, names, seats: ('human'|'ai')[], levels: string[], seed, first, setup?, reveal?, title?} */
  config;
  /** The live game state (mutated by the engine; `rev` says when to redraw). */
  state = $state.raw(null);
  rev = $state(0);
  /** Every action applied, in order: replay = initState(config) + these. */
  actions = [];
  /** AI explanations: {at: log length when decided, player, text, action text}. */
  explain = $state.raw([]);
  paused = $state(false);
  speed = $state('normal');
  stops = $state('smart');
  thinking = $state(null);
  error = $state(null);
  /** Index into `actions` while replaying, else null. */
  replayAt = $state(null);
  /** Player whose hand is shown face up (the decider; in spectate, nobody is hidden). */
  viewer = $state(0);
  /** Hot-seat: player who must confirm the curtain before their hand shows (null when none). */
  curtain = $state(null);
  undoDepth = $state(0);
  redoDepth = $state(0);
  #replayState = null;
  #view = null;
  #viewRev = -1;
  #undo = [];
  #redo = [];
  #gen = 0;
  #stepOnce = false;
  #lastActor = null;

  /** @param {object} config */
  constructor(config) {
    this.config = {seats: ['human', 'ai'], levels: ['hard', 'hard'], seed: 1, ...config};
    this.state = initState(this.config);
    this.viewer = this.config.seats.indexOf('human') === -1 ? 0 : this.config.seats.indexOf('human');
    this.#redraw();
  }

  /**
   * Query. The state to draw: the replay position if replaying, else the live game. Reading it tracks changes. The engine
   * changes its state in place, so this returns a shallow copy that is new after every change: Svelte compares by identity,
   * and a `$derived` that returned the same object would never tell its readers to redraw.
   */
  get s() {
    const rev = this.rev;
    if (this.#viewRev !== rev) {
      this.#view = {...(this.replayAt === null ? this.state : this.#replayState)};
      this.#viewRev = rev;
    }
    return this.#view;
  }

  /** Query. Whether the game is over (live game). */
  get over() {
    void this.rev;
    return this.state.winner !== null;
  }

  /** Query. Seats a person plays. */
  get humans() {
    return [0, 1].filter((p) => this.config.seats[p] === 'human');
  }

  /** Query. The player a person must decide for right now, or null (AI to move, paused, replaying, game over). */
  get waitingFor() {
    void this.rev;
    const s = this.state;
    if (this.replayAt !== null || s.winner !== null || !s.pending) return null;
    return this.config.seats[s.pending.player] === 'human' ? s.pending.player : null;
  }

  /** Query. Whether the hand of a player is visible in the current view. */
  handVisible(p) {
    if (this.config.reveal) return true;
    if (this.humans.length === 0) return false;
    return this.viewer === p && this.curtain === null;
  }

  /** Command. Marks the state changed so views redraw. */
  #redraw() {
    this.rev++;
  }

  /** Command. Begins (or resumes) play: runs automatic passes and AI turns until a person must decide. */
  start() {
    this.#pump();
  }

  /** Command. Stops all pending work (a new match or leaving the table). */
  dispose() {
    this.#gen++;
  }

  /**
   * Command. A person's decision. Throws (and leaves the state unchanged) if the action is illegal.
   *
   * @param {object} action
   */
  act(action) {
    const p = this.waitingFor;
    if (p === null) throw new Error('It is not a person\'s turn to decide');
    this.#remember(p);
    this.#redo = [];
    this.#commit(action, p);
    this.#pump();
  }

  /** Command. Saves the state before a person's action so it can be undone. */
  #remember(p) {
    if (this.#lastActor !== null && this.#lastActor !== p) this.#undo = [];  // hot-seat: never undo the other player's turn
    const s = this.state;
    this.#undo.push({snapshot: clone(s), length: this.actions.length, rng: s.rng, info: s.infoStamp, explain: this.explain.length});
    this.#lastActor = p;
    this.undoDepth = this.#undo.length;
    this.redoDepth = 0;
  }

  /** Command. Applies one action to the live state, records it, and drops undo history if hidden information changed. */
  #commit(action, p) {
    const s = this.state;
    const before = {rng: s.rng, info: s.infoStamp};
    apply(s, action, {trusted: false});
    this.actions.push(action);
    const top = this.#undo.at(-1);
    const humanAction = this.config.seats[p] === 'human';
    if (top && !humanAction && !HARMLESS.has(action.t)) this.#clearUndo();
    else if (top && humanAction && (s.rng !== before.rng || s.infoStamp !== before.info)) this.#clearUndo();
    this.#redraw();
  }

  /** Command. Forgets undo history (something random or hidden happened). */
  #clearUndo() {
    this.#undo = [];
    this.undoDepth = 0;
  }

  /** Query. Whether the last person action can be undone: nothing random or hidden has happened since. */
  get canUndo() {
    void this.rev;
    return this.#undo.length > 0 && this.replayAt === null && this.state.winner === null;
  }

  /** Query. Whether an undone action can be redone. */
  get canRedo() {
    void this.rev;
    return this.#redo.length > 0 && this.replayAt === null && this.state.winner === null;
  }

  /** Command. Goes back to just before the person's last action. */
  undo() {
    if (!this.canUndo) return;
    const entry = this.#undo.pop();
    const action = this.actions[entry.length];
    this.#gen++;
    this.thinking = null;
    this.state = clone(entry.snapshot);
    this.actions.length = entry.length;
    this.explain = this.explain.slice(0, entry.explain);
    this.#redo.push({action, player: entry.snapshot.pending.player});
    this.undoDepth = this.#undo.length;
    this.redoDepth = this.#redo.length;
    this.#redraw();
    this.#pump();
  }

  /** Command. Repeats the last undone action. */
  redo() {
    if (!this.canRedo) return;
    const {action, player} = this.#redo.pop();
    this.#remember(player);
    this.#commit(action, player);
    this.redoDepth = this.#redo.length;
    this.#pump();
  }

  /** Command. Pauses or resumes the AI (spectate and vs AI). */
  setPaused(paused) {
    this.paused = paused;
    if (!paused) this.#pump();
  }

  /** Command. Lets the AI make exactly one decision while paused. */
  step() {
    this.#stepOnce = true;
    this.#pump();
  }

  /** Command. Concedes: the other player wins. */
  concede(p) {
    const s = this.state;
    if (s.winner !== null) return;
    s.winner = 1 - p;
    s.players[p].forcedLoss = true;
    s.pending = null;
    this.#gen++;
    this.#redraw();
  }

  /**
   * Command. The main loop: while nobody needs to decide, make decisions. Re-entrancy is handled by a generation
   * counter: starting a pump cancels the one before it.
   */
  async #pump() {
    const gen = ++this.#gen;
    try {
      while (gen === this.#gen && this.replayAt === null) {
        const s = this.state;
        if (s.winner !== null || !s.pending) break;
        const p = s.pending.player;
        if (this.config.seats[p] === 'human') {
          const auto = autoAction(s, this.stops);
          if (!auto) {
            this.#arrive(p);
            break;
          }
          this.#commit(auto, p);
          continue;
        }
        if (this.paused && !this.#stepOnce) break;
        this.thinking = p;
        const answer = await askAI(s, this.config.levels[p]);
        if (gen !== this.#gen) return;
        this.thinking = null;
        const quiet = answer.action.t === 'pass' || answer.action.t === 'keep';
        const wait = SPEEDS.find((x) => x.value === this.speed).ms * (quiet ? QUIET_ACTION_SHARE : 1);
        const shown = describeAction(s, answer.action);
        this.explain = [...this.explain, {at: s.log.length, player: p, text: answer.why, action: shown, ms: Math.round(answer.ms), stats: answer.stats}];
        if (wait) await sleep(wait);
        if (gen !== this.#gen) return;
        while (this.paused && !this.#stepOnce) await sleep(PAUSE_POLL_MS);
        if (gen !== this.#gen) return;
        this.#stepOnce = false;
        this.#commit(answer.action, p);
      }
      if (gen === this.#gen && this.state.winner !== null) this.thinking = null;
    } catch (e) {
      this.thinking = null;
      this.error = e;
      throw e;
    }
  }

  /** Command. A person is about to decide: in hot-seat, the curtain hides hands when the player changes. */
  #arrive(p) {
    if (this.humans.length === 2 && this.viewer !== p) {
      this.viewer = p;
      this.curtain = p;
    } else if (this.humans.length === 1) this.viewer = p;
    this.#redraw();
  }

  /** Command. The player confirmed the curtain: hand shows. */
  openCurtain() {
    this.curtain = null;
    this.#redraw();
  }

  /**
   * Command. Shows the game as it was after the first `k` actions (replay). `null` returns to the live game.
   *
   * @param {number | null} k
   */
  seek(k) {
    if (k === null || k >= this.actions.length) {
      this.replayAt = null;
      this.#replayState = null;
      this.#redraw();
      this.#pump();
      return;
    }
    this.#gen++;
    this.thinking = null;
    const s = initState(this.config);
    for (const a of this.actions.slice(0, k)) apply(s, a, {trusted: true});
    this.#replayState = s;
    this.replayAt = k;
    this.#redraw();
  }

  /** Query. Plain data for saving: config and actions. @returns {object} */
  toJSON() {
    return {format: MATCH_FORMAT, version: 1, config: this.config, actions: this.actions, explain: this.explain.map(({stats, ...rest}) => rest)};
  }

  /**
   * Command. Rebuilds a saved match: replays every action and returns the match ready to continue.
   * Throws if the data is not a saved match.
   *
   * @param {object} data - parsed JSON from `toJSON`
   * @returns {Match}
   */
  static fromJSON(data) {
    if (!data || data.format !== MATCH_FORMAT) throw new Error('This file is not a saved Penguin Duel match.');
    const match = new Match(data.config);
    for (const a of data.actions) apply(match.state, a, {trusted: true}), match.actions.push(a);
    match.explain = data.explain || [];
    match.#redraw();
    return match;
  }
}

export {legalActions};
