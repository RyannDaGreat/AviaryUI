/* The play loop: runs one level in a browser canvas. It owns the keyboard/gamepad reader, the fixed-timestep clock, the
   drawing, and the translation of the engine's events into sound, music and the UI's phase callbacks. The simulation
   itself (engine.js) knows nothing about any of this. */

import {TILE, STEP_HZ, MAX_STEPS_PER_FRAME, CAMERA} from "./constants.js";
import {createGame, tick} from "./engine.js";
import {drawGame} from "./render.js";
import {createInput} from "./input.js";
import {initAudio, sfx} from "./audio.js";
import {playMusic, stopMusic, setHurry, pauseMusic, playJingle} from "./music.js";

const STEP_MS = 1000 / STEP_HZ;
const MIN_SCALE = 1;  // device px per art px: never smaller than the art itself

/**
 * Pure function. The integer art scale (device px per art px) that shows at least CAMERA.viewTilesHigh tiles top to
 * bottom; whole numbers keep every art pixel the same size.
 *
 * @param {number} deviceHeight - canvas height in device px
 * @returns {number}
 *
 * @example playScale(900) // 3
 * @example playScale(200) // 1
 */
export function playScale(deviceHeight) {
  return Math.max(MIN_SCALE, Math.floor(deviceHeight / (CAMERA.viewTilesHigh * TILE)));
}

/**
 * Pure function. The track a level asks for: "theme" means the music of its theme, "none" means silence (null).
 *
 * @example trackFor({music: "theme", theme: "aurora"}) // "theme:aurora"
 * @example trackFor({music: "castle", theme: "aurora"}) // "castle"
 * @example trackFor({music: "none", theme: "aurora"}) // null
 */
export function trackFor(level) {
  if (level.music === "none") return null;
  return level.music === "theme" ? `theme:${level.theme}` : level.music;
}

/**
 * Pure function. The level with some entities removed (star gems already collected before a respawn).
 *
 * @example withoutEntities({entities: [{id: 1}, {id: 2}]}, new Set([1])).entities // [{id: 2}]
 */
export function withoutEntities(level, ids) {
  return {...level, entities: level.entities.filter(e => !ids.has(e.id))};
}

/**
 * Pure function. The ids of the star gems that are gone from a game (collected).
 *
 * @example collectedGemIds({level: {entities: [{id: 4, type: "gem"}]}, actors: []}) // Set {4}
 */
export function collectedGemIds(game) {
  const alive = new Set(game.actors.filter(a => a.kind === "gem").map(a => a.entity.id));
  return new Set(game.level.entities.filter(e => e.type === "gem" && !alive.has(e.id)).map(e => e.id));
}

export class Runner {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {object} art - from createArt()
   * @param {{onphase: (phase: string, info: object) => void}} hooks - phase: "playing" | "paused" | "clear"
   */
  constructor(canvas, art, hooks) {
    this.canvas = canvas; this.art = art; this.hooks = hooks;
    this.input = createInput(window);
    this.game = null; this.level = null; this.options = null;
    this.phase = "idle"; this.raf = 0; this.last = 0; this.accumulator = 0; this.time = 0;
    this.deaths = 0; this.gems = new Set(); this.carry = null;
    this.source = null;  // a test hook: a function returning the input for a step, instead of the keyboard
    this.frame = this.frame.bind(this);
  }

  /**
   * Command. Starts a level from the beginning of its attempt. Call from a user gesture (it starts the audio).
   *
   * @param {object} level
   * @param {{spawn?: {x: number, y: number}, big?: boolean, power?: string}} [options] - spawn: tile to start on
   */
  start(level, options = {}) {
    initAudio();
    this.level = level; this.options = options; this.deaths = 0; this.gems = new Set(); this.carry = null;
    this.begin({...options});
    if (!this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame(this.frame); }
  }

  /** Command. Builds a fresh game (level start or respawn) and starts its music. */
  begin(gameOptions) {
    const scale = playScale(this.canvas.height);
    const view = {w: this.canvas.width / scale, h: this.canvas.height / scale};
    const level = withoutEntities(this.level, this.gems);
    const game = createGame(level, {...gameOptions, view});
    game.stats.gemsTotal = this.level.entities.filter(e => e.type === "gem").length;
    game.stats.gems = this.gems.size;
    if (this.carry) { game.stats.score = this.carry.score; game.stats.coins = this.carry.coins; game.stats.enemies = this.carry.enemies; }
    this.game = game; this.accumulator = 0;
    setHurry(false); pauseMusic(false);
    const track = trackFor(this.level);
    if (track) playMusic(track); else stopMusic();
    this.setPhase("playing");
  }

  /** Command. Restarts the attempt from the very start (the R key, or the pause menu). */
  restart() {
    this.deaths = 0; this.gems = new Set(); this.carry = null;
    this.begin({...this.options});
  }

  /** Command. Pauses or resumes (ignored once the level is cleared). */
  pause(value) {
    if (this.phase !== "playing" && this.phase !== "paused") return;
    pauseMusic(value);
    this.setPhase(value ? "paused" : "playing");
  }

  /** Command. Stops the loop, the music and the keyboard reader. */
  stop() {
    cancelAnimationFrame(this.raf); this.raf = 0;
    stopMusic(); setHurry(false); pauseMusic(false);
    this.input.stop();
    this.phase = "idle";
  }

  /** Command. Sets the phase and tells the UI. */
  setPhase(phase) {
    this.phase = phase;
    this.hooks.onphase(phase, {stats: this.game?.stats, deaths: this.deaths, game: this.game});
  }

  /** Command. One animation frame: runs the due simulation steps, drains events, draws. */
  frame(now) {
    this.raf = requestAnimationFrame(this.frame);
    this.accumulator = Math.min(this.accumulator + now - this.last, MAX_STEPS_PER_FRAME * STEP_MS);
    this.last = now;
    while (this.accumulator >= STEP_MS) {
      this.accumulator -= STEP_MS;
      this.step();
    }
    this.draw(now);
  }

  /** Command. One fixed simulation step with the current input. */
  step() {
    const input = this.source ? this.source(this.game) : this.input.read();
    if (input.pausePressed && (this.phase === "playing" || this.phase === "paused")) { this.pause(this.phase === "playing"); return; }
    if (this.phase !== "playing") return;
    if (input.restartPressed) { this.restart(); return; }
    tick(this.game, input);
    this.drain();
  }

  /** Command. Plays the sounds the step queued and acts on the events that end an attempt. */
  drain() {
    const game = this.game;
    for (const event of game.events.splice(0)) {
      switch (event.type) {
        case "sfx": sfx(event.name, {pitch: event.pitch}); break;
        case "hurry": setHurry(true); break;
        case "jingle": playJingle(event.name); break;
        case "star": break;  // the sprite palette and the sparkle trail carry it
        case "respawn": this.respawn(); return;
        case "finished": this.setPhase("clear"); return;
        default: throw new Error(`Unknown game event "${event.type}"`);
      }
    }
  }

  /** Command. After a death: back to the last checkpoint (or the start), keeping score, coins and collected gems. */
  respawn() {
    const game = this.game;
    this.deaths += 1;
    this.carry = {score: game.stats.score, coins: game.stats.coins, enemies: game.stats.enemies};
    for (const id of collectedGemIds(game)) this.gems.add(id);
    const checkpoint = game.checkpoint;
    this.begin({checkpoint, spawn: checkpoint ? null : this.options.spawn});
  }

  /** Command. Matches the canvas to its CSS size at the device pixel ratio, and the game's view to the canvas. */
  resize(cssWidth, cssHeight) {
    const dpr = devicePixelRatio;
    const width = Math.max(1, Math.round(cssWidth * dpr)), height = Math.max(1, Math.round(cssHeight * dpr));
    if (this.canvas.width !== width) this.canvas.width = width;
    if (this.canvas.height !== height) this.canvas.height = height;
    if (this.game) {
      const scale = playScale(height);
      this.game.view.w = width / scale; this.game.view.h = height / scale;
    }
  }

  /** Command (draws). The current frame. */
  draw(now) {
    if (!this.game) return;
    const ctx = this.canvas.getContext("2d");
    this.time = now / 1000;
    drawGame(ctx, this.art, this.game, playScale(this.canvas.height), this.canvas, {time: this.time});
  }
}

