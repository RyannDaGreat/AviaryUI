/*
  The game: scoring, balls, modes, lights, timers, tilt and the table's rules on top of the physics World.
  No DOM and no audio here. The game collects what the outside should show or play in `out` (take it with takeOutput()):
    {kind: "sfx", name, pan, volume, rate}   {kind: "fx", type, x, y, id}   {kind: "music", action, mood}   {kind: "shake", amount}
    {kind: "stinger", name}   {kind: "gameOver", score}
  Flow: attract -> launch (ball on the plunger) -> play -> (drain) -> bonus -> next ball -> ... -> over -> attract.
*/
import {World, BALL_SEARCH_SECONDS} from "./physics.js";
import {clamp, mulberry32} from "./geom.js";
import {compileExprCached, runExpr} from "./expr.js";
import {BUILTIN_FUNCTIONS, VERBS, checkRules, matchesEvent, parseAction} from "./rules.js";
import {SOUND_NAMES} from "./sounds.js";

const TICK_SECONDS = 1;                 // the `tick` event
const SKILL_SECONDS = 6;                // skill-shot window after a launch
const COMBO_SECONDS = 4;                // time allowed between combo shots
const BONUS_SECONDS = 2.6;              // the end-of-ball bonus screen
const GAME_OVER_SECONDS = 6;
const AUTO_LAUNCH_DELAY = 1.1;          // a saved ball waits this long, then the game plunges it itself
const AUTO_LAUNCH_POWER = 0.85;
const SERVE_GAP_SECONDS = 1.6;          // between balls entering a multiball
const MULTIBALL_SAVE_SECONDS = 12;
const NUDGE_HEAT = 1.15, HEAT_DECAY = 0.7, WARN_HEAT = 2.4, TILT_HEAT = 3.6;   // heat per nudge, cooling per second, warning level, tilt level
const MESSAGE_SECONDS = 1.7;
const FLOATER_SECONDS = 1.1;
const MIN_FLOATER_POINTS = 100;
const HIT_SOUND_GAP = 0.04;             // seconds between wall-hit sounds, so a pinball in a corner does not buzz
const FIRE_LIMIT = 4000;                // events fired by rules in one frame; more means two rules start each other forever
const STUCK_KICK_SPEED = 520;
const COUNTDOWN_FROM = 3;               // timers beep in their last seconds

/** Pure function. Ids of the form "name1" "name2" share a text pattern; this is just a glob test for light ids. @example globMatch("l*", "l3") // true */
export const globMatch = matchesEvent;

export class Game {
  /**
   * Command. Creates a game on a table, in attract mode. Throws if the table's rules have errors (a half-working table is worse than none).
   * @param {object} rawTable
   * @param {{seed?: number}} [options]
   */
  constructor(rawTable, {seed = 1} = {}) {
    this.world = new World(rawTable);
    this.table = this.world.table;
    const errors = checkRules(this.table).filter(problem => problem.level === "error");
    if (errors.length) throw new Error(`The rules of "${this.table.name}" have errors:\n${errors.map(e => `${e.where}: ${e.message}`).join("\n")}`);
    this.rng = mulberry32(seed);
    this.compiled = this.table.rules.rules.map(rule => ({rule, actions: rule.do.map(line => this.compileAction(line))}));
    this.out = [];
    this.queue = [];
    this.delays = [];
    this.warned = new Set();
    this.touched = new Set();  // every event name fired so far (tests use it to prove each part can be reached)
    this.clock = 0;
    this.lastHitSound = -1;
    this.resetAll();
  }

  /** Command. Parses one action line and compiles its expression arguments. */
  compileAction(line) {
    const {verb, args} = parseAction(line);
    const spec = VERBS[verb];
    return {verb, args, exprs: args.map((text, i) => (spec.args[i]?.kind === "expr" ? compileExprCached(text) : null))};
  }

  /** Command. Back to attract mode with a clean state. */
  resetAll() {
    this.phase = "attract";
    this.score = 0;
    this.ballNo = 0;
    this.totalBalls = this.table.balls;
    this.extra = 0;
    this.vars = {};
    this.lights = new Map();
    this.modes = new Map();
    this.timers = new Map();
    this.saucerHold = new Map();
    this.ballSaveLeft = 0;
    this.mult = 1;
    this.bonus = 0;
    this.combo = 0;
    this.comboLeft = 0;
    this.multiball = false;
    this.locked = 0;
    this.pendingServes = 0;
    this.serveWait = 0;
    this.skillLeft = 0;
    this.heat = 0;
    this.tilted = false;
    this.warned.clear();
    this.autoLaunch = null;
    this.messages = [];
    this.floaters = [];
    this.tickLeft = TICK_SECONDS;
    this.phaseLeft = 0;
    this.ballTime = 0;
    this.mood = "normal";
    this.applyLightStarts();
  }

  // ---- Game flow -----------------------------------------------------------------------------------------------

  /** Command. Starts a new game (from attract, or restarts). */
  start() {
    for (const ball of [...this.world.balls]) this.world.removeBall(ball);
    this.resetAll();
    this.vars = {...this.table.rules.vars};
    this.ballNo = 1;
    this.phase = "launch";
    this.out.push({kind: "music", action: "play", mood: "normal"});
    this.fire("game:start");
    this.startBall();
  }

  /** Command. Begins the current ball: resets ball-scoped state and puts a ball on the plunger. */
  startBall() {
    Object.assign(this.vars, this.table.rules.ballVars);
    this.modes.clear();
    this.timers.clear();
    this.saucerHold.clear();
    this.mult = 1; this.bonus = 0; this.combo = 0; this.comboLeft = 0;
    this.multiball = false; this.locked = 0; this.pendingServes = 0;
    this.tilted = false; this.heat = 0; this.warned.clear();
    this.ballSaveLeft = 0; this.skillLeft = 0; this.ballTime = 0;
    this.world.tilted = false;
    this.world.resetDrops("*");
    for (const magnet of this.world.magnets) this.world.setMagnet(magnet.part.id, magnet.part.always);
    this.applyLightStarts();
    this.serveBall(false);
    this.launches = 0;
    this.fire("ball:start");
    this.flush();
    this.say(`BALL ${this.ballNo}`, this.extra ? "SHOOT AGAIN" : "", MESSAGE_SECONDS);
  }

  /** Command. Puts a ball on the plunger; `auto` makes the game plunge it after a moment. */
  serveBall(auto) {
    this.world.serve();
    this.phase = "launch";
    this.autoLaunch = auto ? {delay: AUTO_LAUNCH_DELAY, power: AUTO_LAUNCH_POWER} : null;
  }

  /** Command. Light states from the parts' `start` field. */
  applyLightStarts() {
    for (const part of this.table.parts) if (part.type === "light") this.lights.set(part.id, part.start);
  }

  /** Command. The last live ball is gone: ball save, bonus, next ball or game over. */
  onLastBallDrained() {
    // A drain costs the ball even while a ball is locked: the lock already gave one free replacement ball (see lockBall),
    // and a second free ball would let a player drain for ever. The lock ends with the ball (startBall resets it).
    if (this.ballSaveLeft > 0 && !this.tilted) {
      this.say("BALL SAVED", "", MESSAGE_SECONDS);
      this.sfx("ballSave");
      this.ballSaveLeft = this.multiball ? this.ballSaveLeft : 0;
      this.fire("ball:saved");
      this.serveBall(true);
      return;
    }
    this.endBall();
  }

  /** Command. Pays the bonus, then moves on. */
  endBall() {
    this.fire("ball:end");
    this.flush();
    const bonus = this.tilted ? 0 : this.bonus * this.mult;
    this.score += bonus;
    this.phase = "bonus";
    this.phaseLeft = BONUS_SECONDS;
    this.bonusShown = bonus;
    this.modes.clear();
    this.multiball = false;
    this.say(this.tilted ? "TILT" : "BONUS", this.tilted ? "NO BONUS" : `${bonus.toLocaleString("en-US")}`, BONUS_SECONDS);
    this.out.push({kind: "music", action: "mood", mood: "normal"});
  }

  /** Command. After the bonus: shoot again, next ball, or game over. */
  afterBonus() {
    if (this.extra > 0) { this.extra--; this.startBall(); return; }
    if (this.ballNo >= this.totalBalls) { this.gameOver(); return; }
    this.ballNo++;
    this.startBall();
  }

  /** Command. The game ends; the outside decides about the high-score list. */
  gameOver() {
    this.phase = "over";
    this.phaseLeft = GAME_OVER_SECONDS;
    this.fire("game:over");
    this.flush();
    this.say("GAME OVER", `${this.score.toLocaleString("en-US")}`, GAME_OVER_SECONDS);
    this.out.push({kind: "music", action: "stop"}, {kind: "stinger", name: "gameOver"}, {kind: "gameOver", score: this.score});
  }

  // ---- Per-frame update ----------------------------------------------------------------------------------------

  /**
   * Command. Advances the game.
   * @param {number} dt  seconds
   * @param {{left: boolean, right: boolean, plunger: boolean}} input  held controls
   */
  update(dt, input) {
    this.clock += dt;
    this.ageDisplay(dt);
    if (this.phase === "attract" || this.phase === "over") {
      if (this.phase === "over" && (this.phaseLeft -= dt) <= 0) this.resetAll();
      return;
    }
    if (this.phase === "bonus") {
      this.world.input.left = this.world.input.right = this.world.input.plunger = false;
      if ((this.phaseLeft -= dt) <= 0) this.afterBonus();
      return;
    }
    this.applyInput(dt, input);
    this.world.update(dt);
    this.handleWorldEvents();
    this.ballTime += dt;
    this.tickTimers(dt);
    this.servePending(dt);
    this.checkStuck(input);
    this.updateMood();
    this.flush();
  }

  /** Command. Copies the player's input into the world, with the game's own plunging on top. */
  applyInput(dt, input) {
    const world = this.world;
    world.input.left = input.left; world.input.right = input.right;
    world.input.plunger = input.plunger;
    if (this.autoLaunch) {
      this.autoLaunch.delay -= dt;
      const pulling = this.autoLaunch.delay <= 0 && world.plunger.pull < this.autoLaunch.power;
      world.input.plunger = pulling || (this.autoLaunch.delay > 0 && input.plunger);
      if (this.autoLaunch.delay <= 0 && !pulling && world.plunger.pull >= this.autoLaunch.power) this.autoLaunch = null;
    }
    this.heat = Math.max(0, this.heat - HEAT_DECAY * dt);
  }

  /** Command. Turns physics events into sounds, scores, effects and rule events. */
  handleWorldEvents() {
    const width = this.table.width;
    const pan = x => clamp(x / width * 2 - 1, -1, 1) * 0.7;
    for (const e of this.world.takeEvents()) {
      const at = {x: e.x, y: e.y};
      switch (e.type) {
        case "flipper": this.sfx(e.dir === "up" ? "flipperUp" : "flipperDown", pan(e.x)); break;
        case "plungerPull": this.sfx("plungerPull"); break;
        case "launch": this.onLaunch(); this.sfx("launch"); break;
        case "bumper": this.hit("bumper", e, this.partPoints(e.id), pan(e.x)); break;
        case "sling": this.hit("sling", e, this.partPoints(e.id), pan(e.x)); break;
        case "target": this.hit("target", e, this.partPoints(e.id), pan(e.x)); break;
        case "drop": this.onDrop(e, pan(e.x)); break;
        case "rollover": this.hit("rollover", e, this.partPoints(e.id), pan(e.x)); break;
        case "spinner": this.hit("spinner", e, this.partPoints(e.id), pan(e.x)); break;
        case "saucer": this.onSaucer(e, pan(e.x)); break;
        case "saucerKick": this.sfx("saucerKick", pan(e.x)); break;
        case "rampEnter": this.sfx("rampEnter", pan(e.x)); this.fire(`rampEnter:${e.id}`, at); break;
        case "ramp": this.sfx("rampExit", pan(e.x)); this.hit("ramp", e, this.partPoints(e.id), pan(e.x), false); break;
        case "hit": this.onHit(e, pan(e.x)); break;
        case "drain": this.onDrain(e); break;
        case "escaped": this.escaped = (this.escaped ?? 0) + 1; this.say("BALL RETURNED", "", MESSAGE_SECONDS); this.serveBall(true); break;
        default: break;
      }
    }
  }

  /** Query. Points a part awards by itself. */
  partPoints(id) {
    return this.world.parts.get(id)?.points ?? 0;
  }

  /** Command. A scoring hit: points, an effect, a sound and the rule event `kind:id`. */
  hit(kind, e, points, pan, sound = true) {
    if (sound) this.sfx(kind === "sling" ? "sling" : kind, pan, clamp((e.strength ?? 1000) / 1200, 0.5, 1));
    this.award(points, e.x, e.y);
    this.out.push({kind: "fx", type: kind, x: e.x, y: e.y, id: e.id});
    this.fire(`${kind}:${e.id}`, {x: e.x, y: e.y});
  }

  /** Command. A drop target fell. */
  onDrop(e, pan) {
    this.sfx("dropTarget", pan);
    this.award(this.partPoints(e.id), e.x, e.y);
    this.out.push({kind: "fx", type: "drop", x: e.x, y: e.y, id: e.id});
    this.fire(`drop:${e.id}`, {x: e.x, y: e.y});
    const count = this.world.dropCount(e.group);
    if (count.down === count.total) this.fire(`dropbank:${e.group}`, {x: e.x, y: e.y});
  }

  /** Command. A ball fell into a saucer: hold it, then let it out (unless a rule locks it). */
  onSaucer(e, pan) {
    this.sfx("saucerEnter", pan);
    const part = this.world.parts.get(e.id);
    this.saucerHold.set(e.id, {left: part.hold / 1000, lock: false});
    this.award(part.points, e.x, e.y);
    this.out.push({kind: "fx", type: "saucer", x: e.x, y: e.y, id: e.id});
    this.fire(`saucer:${e.id}`, {x: e.x, y: e.y});
  }

  /** Command. A wall, post or flipper hit: a sound with the impact as volume. */
  onHit(e, pan) {
    if (this.clock - this.lastHitSound < HIT_SOUND_GAP) return;
    this.lastHitSound = this.clock;
    const name = e.kind === "flipper" ? null : e.style === "rubber" || e.kind === "post" ? "rubber" : "wall";
    if (name) this.sfx(name, pan, clamp(e.strength / 2400, 0.12, 0.9));
  }

  /** Command. The plunger fired. */
  onLaunch() {
    if (this.phase !== "launch") return;
    this.phase = "play";
    this.skillLeft = SKILL_SECONDS;
    if (this.launches === 0) this.ballSaveLeft = Math.max(this.ballSaveLeft, this.table.ballSave);
    this.launches++;
    this.fire("ball:launch");
  }

  /** Command. A ball left through the drain. */
  onDrain(e) {
    this.fire("ball:drain", {x: e.x, y: e.y});
    const live = this.world.balls.filter(ball => !ball.held).length;
    const held = this.world.balls.length - live;
    if (live > 0) {
      if (this.multiball && this.ballSaveLeft > 0 && !this.tilted) { this.say("BALL SAVED", "", MESSAGE_SECONDS); this.sfx("ballSave"); this.pendingServes++; return; }
      this.sfx("ballLost");
      if (this.multiball && live + held === 1) { this.multiball = false; this.fire("multiball:end"); this.out.push({kind: "music", action: "mood", mood: "normal"}); }
      return;
    }
    this.sfx("ballLost");
    this.onLastBallDrained();
  }

  /** Command. Timers, modes, ball save, combo window, saucer holds and the one-second tick. */
  tickTimers(dt) {
    if (this.ballSaveLeft > 0) this.ballSaveLeft = Math.max(0, this.ballSaveLeft - dt);
    if (this.skillLeft > 0) this.skillLeft = Math.max(0, this.skillLeft - dt);
    if (this.comboLeft > 0 && (this.comboLeft -= dt) <= 0) this.combo = 0;
    for (const [name, left] of [...this.timers]) {
      const next = left - dt;
      if (Math.ceil(next) < Math.ceil(left) && next > 0 && next <= COUNTDOWN_FROM) this.sfx("countdown");
      if (next <= 0) { this.timers.delete(name); this.fire(`timer:${name}`); } else this.timers.set(name, next);
    }
    for (const [id, mode] of [...this.modes]) {
      if (mode.left === Infinity) continue;
      mode.left -= dt;
      if (mode.left <= 0) this.endMode(id, false);
    }
    for (const [id, hold] of [...this.saucerHold]) {
      if (hold.lock) continue;
      hold.left -= dt;
      if (hold.left <= 0 && this.world.kick(id)) this.saucerHold.delete(id);
    }
    if ((this.tickLeft -= dt) <= 0) { this.tickLeft += TICK_SECONDS; this.fire("tick"); }
  }

  /** Command. Serves queued multiball balls one at a time when the lane is free. */
  servePending(dt) {
    if (this.serveWait > 0) this.serveWait -= dt;
    if (this.pendingServes <= 0 || this.serveWait > 0 || this.autoLaunch) return;
    const p = this.world.plunger;
    if (this.world.balls.some(ball => Math.abs(ball.x - p.x) < p.width && ball.y > p.y - this.world.r * 3 && !ball.held)) return;
    this.pendingServes--;
    this.serveWait = SERVE_GAP_SECONDS;
    this.world.serve();
    this.autoLaunch = {delay: 0.3, power: AUTO_LAUNCH_POWER};
  }

  /** Command. A ball that has not moved for a long time outside a held flipper gets a kick. */
  checkStuck(input) {
    if (input.left || input.right) return;
    for (const ball of this.world.balls) {
      const inLane = ball.x > this.world.plunger.x - this.world.plunger.width && ball.y > this.world.plunger.y - 40;
      if (ball.held || inLane || ball.slowTime < BALL_SEARCH_SECONDS) continue;
      ball.slowTime = 0;
      ball.vy = -STUCK_KICK_SPEED;
      ball.vx = (this.rng() - 0.5) * STUCK_KICK_SPEED;
      this.say("BALL SEARCH", "", MESSAGE_SECONDS);
    }
  }

  /** Command. Tells the music what the game feels like. */
  updateMood() {
    const mood = this.tilted ? "normal" : this.multiball ? "multiball" : this.modes.size ? "mode" : "normal";
    if (mood !== this.mood) { this.mood = mood; this.out.push({kind: "music", action: "mood", mood}); }
  }

  // ---- Player actions --------------------------------------------------------------------------------------------

  /**
   * Command. A nudge: shakes the balls, heats the tilt counter; too much heat tilts the table.
   * @param {number} dx  -1 left, 1 right
   * @param {number} dy  -1 up (toward the top of the table)
   */
  nudge(dx, dy) {
    if (this.phase !== "play" || this.tilted) return;
    this.world.nudge(dx, dy);
    this.heat += NUDGE_HEAT;
    this.sfx("nudge");
    this.out.push({kind: "shake", amount: 1, dx, dy});
    if (this.heat > TILT_HEAT) {
      this.tilted = true; this.world.tilted = true;
      this.say("TILT", "", MESSAGE_SECONDS * 2);
      this.sfx("tilt");
    } else if (this.heat > WARN_HEAT && !this.warned.has("warn")) {
      this.warned.add("warn");
      this.say("DANGER", "", MESSAGE_SECONDS);
      this.sfx("warning");
    }
  }

  // ---- Rules -----------------------------------------------------------------------------------------------------

  /** Command. Queues an event for the rules (and for sounds that depend on it). */
  fire(name, data = {}) {
    this.touched.add(name);
    this.queue.push({name, ...data});
  }

  /** Command. Runs queued events through the rules until none are left. */
  flush() {
    let count = 0;
    while (this.queue.length) {
      if (++count > FIRE_LIMIT) { this.queue.length = 0; throw new Error(`Rules fired over ${FIRE_LIMIT} events in one frame: two rules probably start each other forever`); }
      const event = this.queue.shift();
      for (const {rule, actions} of this.compiled) {
        if (!matchesEvent(rule.on, event.name)) continue;
        if (rule.mode && !this.modes.has(rule.mode)) continue;
        if (rule.if && !runExpr(compileExprCached(rule.if), this.scope())) continue;
        for (const action of actions) this.run(action, event);
      }
    }
  }

  /** Query. What names and functions mean inside rule expressions. */
  scope() {
    const game = this;
    const builtins = {
      score: () => game.score, ball: () => game.ballNo, balls: () => game.totalBalls, inplay: () => game.world.balls.length, mult: () => game.mult, combo: () => game.combo, bonus: () => game.bonus,
      multiball: () => game.multiball, locked: () => game.locked, extra: () => game.extra, saved: () => game.ballSaveLeft > 0, time: () => Math.floor(game.ballTime),
      mode: () => [...game.modes.keys()].at(-1) ?? "", skill: () => game.skillLeft > 0,
    };
    const functions = {
      lit: id => (game.lights.get(id) ?? "off") !== "off", active: id => game.modes.has(id), drops: group => game.world.dropCount(group).down,
      rand: n => Math.floor(game.rng() * n), min: Math.min, max: Math.max, floor: Math.floor, abs: Math.abs, ceil: Math.ceil,
    };
    return {
      get: name => (name in game.vars ? game.vars[name] : name in builtins ? builtins[name]() : game.unknown(name)),
      call: (name, args) => { if (!(name in BUILTIN_FUNCTIONS)) throw new Error(`Unknown function ${name}`); return functions[name](...args); },
    };
  }

  /** Command. A name no rule declared: reported once, evaluates to 0. */
  unknown(name) {
    if (!this.warned.has(`name:${name}`)) { this.warned.add(`name:${name}`); console.warn(`Rule uses "${name}", which is not a variable`); }
    return 0;
  }

  /** Query. Evaluates an argument: an expression (compiled) or a plain word (as written, quotes removed). */
  arg(action, index, event) {
    const text = action.args[index];
    if (text === undefined) return undefined;
    return action.exprs[index] ? runExpr(action.exprs[index], this.scope()) : text.replace(/^(["'])(.*)\1$/, "$2");
  }

  /** Command. Runs one action. */
  run(action, event) {
    const arg = index => this.arg(action, index, event);
    const at = {x: event.x, y: event.y};
    switch (action.verb) {
      case "score": this.award(arg(0), event.x, event.y); break;
      case "bonus": this.bonus += arg(0); break;
      case "set": this.setVar(arg(0), arg(1)); break;
      case "add": this.setVar(arg(0), this.vars[arg(0)] + arg(1)); break;
      case "light": this.setLights(arg(0), arg(1)); break;
      case "mode": this.startMode(arg(0)); break;
      case "endMode": this.endMode(arg(0), true); break;
      case "message": this.say(String(arg(0)), arg(1) === undefined ? "" : String(arg(1)), MESSAGE_SECONDS); break;
      case "sound": this.sound(arg(0)); break;
      case "mood": this.out.push({kind: "music", action: "mood", mood: arg(0)}); break;
      case "stinger": this.out.push({kind: "stinger", name: arg(0)}); break;
      case "resetDrops": this.world.resetDrops(arg(0)); this.sfx("dropReset"); break;
      case "kick": this.saucerHold.delete(arg(0)); this.world.kick(arg(0)); break;
      case "hold": this.saucerHold.set(arg(0), {left: arg(1), lock: false}); break;
      case "lock": this.lockBall(arg(0)); break;
      case "releaseLocks": this.releaseLocks(); break;
      case "magnet": this.world.setMagnet(arg(0), arg(1) === "on"); if (arg(1) === "on") this.sfx("magnet"); break;
      case "timer": this.timers.set(arg(0), arg(1)); break;
      case "cancel": this.timers.delete(arg(0)); break;
      case "extraBall": this.extra++; this.say("EXTRA BALL", "", MESSAGE_SECONDS * 1.5); this.sfx("extraBall"); this.out.push({kind: "stinger", name: "extraBall"}, {kind: "fx", type: "celebrate", ...at}); break;
      case "ballSave": this.ballSaveLeft = Math.max(this.ballSaveLeft, arg(0)); break;
      case "multiball": this.startMultiball(arg(0)); break;
      case "jackpot": this.jackpot(arg(0), at); break;
      case "combo": this.countCombo(); break;
      case "mult": this.mult = Math.max(1, arg(0)); break;
      default: throw new Error(`Unknown action "${action.verb}"`);
    }
  }

  /** Command. Adds points times the multiplier, with a floating number at the place of the hit. */
  award(points, x, y) {
    if (!points) return;
    const total = points * this.mult;
    this.score += total;
    if (total >= MIN_FLOATER_POINTS && x !== undefined) this.floaters.push({x, y, text: total.toLocaleString("en-US"), age: 0});
  }

  /** Command. Sets a declared variable (an undeclared one is a table bug and throws). */
  setVar(name, value) {
    if (!(name in this.vars)) throw new Error(`"${name}" is not a variable of this table`);
    this.vars[name] = value;
  }

  /** Command. Lights matching an id pattern change state. */
  setLights(pattern, state) {
    for (const id of [...this.lights.keys()]) {
      if (!matchesEvent(pattern, id)) continue;
      if (this.lights.get(id) === "off" && state !== "off") this.sfx("lightOn", 0, 0.5);
      this.lights.set(id, state);
    }
  }

  /** Command. Starts (or restarts) a mode. */
  startMode(id) {
    const def = this.table.rules.modes.find(mode => mode.id === id);
    const fresh = !this.modes.has(id);
    this.modes.set(id, {id, title: def.title, left: def.seconds > 0 ? def.seconds : Infinity, total: def.seconds});
    if (fresh) {
      this.say(def.title, "MODE START", MESSAGE_SECONDS * 1.4);
      this.sfx("modeStart");
      this.out.push({kind: "stinger", name: "modeStart"});
      this.fire(`mode:${id}:start`);
    }
  }

  /** Command. Ends a mode; `won` is true when a rule ended it (an expired timer is not a win). */
  endMode(id, won) {
    if (!this.modes.delete(id)) return;
    this.sfx(won ? "missionComplete" : "modeEnd");
    if (won) this.out.push({kind: "stinger", name: "modeWin"});
    this.fire(`mode:${id}:end`);
  }

  /** Command. Holds the ball in a saucer for good and, if nothing else is live, serves a new ball. */
  lockBall(id) {
    const hold = this.saucerHold.get(id);
    if (!hold) return;
    hold.lock = true;
    this.locked++;
    this.say("BALL LOCKED", `${this.locked}`, MESSAGE_SECONDS);
    if (!this.world.balls.some(ball => !ball.held)) this.serveBall(true);
  }

  /** Command. Lets every locked ball out, one after another. */
  releaseLocks() {
    let delay = 0;
    for (const [id, hold] of this.saucerHold) {
      if (!hold.lock) continue;
      hold.lock = false; hold.left = delay;
      delay += 0.6;
    }
    this.locked = 0;
  }

  /** Command. Multiball: bring the number of balls in play up to n. */
  startMultiball(n) {
    if (this.multiball) return;
    this.multiball = true;
    this.pendingServes += Math.max(0, n - this.world.balls.length);
    this.ballSaveLeft = Math.max(this.ballSaveLeft, MULTIBALL_SAVE_SECONDS);
    this.say("MULTIBALL", "", MESSAGE_SECONDS * 1.6);
    this.sfx("multiball");
    this.out.push({kind: "stinger", name: "multiball"}, {kind: "fx", type: "celebrate", x: this.table.width / 2, y: this.table.height / 3});
    this.fire("multiball:start");
  }

  /** Command. Pays a jackpot with a show. */
  jackpot(points, at) {
    this.award(points, at.x, at.y);
    this.say("JACKPOT", points.toLocaleString("en-US"), MESSAGE_SECONDS * 1.6, "big");
    this.sfx("jackpot");
    this.out.push({kind: "stinger", name: "jackpot"}, {kind: "fx", type: "celebrate", ...at}, {kind: "shake", amount: 2});
  }

  /** Command. A combo shot: a second shot within the window raises the combo count. */
  countCombo() {
    this.combo = this.comboLeft > 0 ? this.combo + 1 : 1;
    this.comboLeft = COMBO_SECONDS;
    if (this.combo >= 2) { this.say(`COMBO X${this.combo}`, "", MESSAGE_SECONDS); this.sfx("combo", 0, 1, 1 + 0.06 * this.combo); }
  }

  // ---- Output and display ----------------------------------------------------------------------------------------

  /** Command. Plays a sound by name from a rule (unknown names are table bugs and throw). */
  sound(name) {
    if (!SOUND_NAMES.includes(name)) throw new Error(`Unknown sound "${name}"`);
    this.sfx(name);
  }

  /** Command. Queues a sound effect for the outside. */
  sfx(name, pan = 0, volume = 1, rate = 1) {
    this.out.push({kind: "sfx", name, pan, volume, rate});
  }

  /** Command. Shows a message on the display (replaces the same text if it is already up). */
  say(text, sub = "", seconds = MESSAGE_SECONDS, style = "") {
    this.messages = this.messages.filter(message => message.text !== text);
    this.messages.push({text, sub, left: seconds, total: seconds, style});
  }

  /** Command. Ages messages and floating scores. */
  ageDisplay(dt) {
    this.messages = this.messages.filter(message => (message.left -= dt) > 0);
    this.floaters = this.floaters.filter(floater => (floater.age += dt) < FLOATER_SECONDS);
  }

  /** Command. Returns and clears what the outside should play or show. */
  takeOutput() {
    const out = this.out;
    this.out = [];
    return out;
  }

  /** Query. 0..1: how busy the game is, for music intensity. */
  intensity() {
    return clamp(0.25 + this.modes.size * 0.25 + (this.multiball ? 0.4 : 0) + Math.min(0.2, this.combo * 0.05), 0, 1);
  }
}
