/**
 * The Front's runtime (an Age runtime, ages/manager.js): the campaign's state. It knows which mission you are in (from where you stand), which step you are on, counts the
 * soldiers you put down, sets the checkpoint you return to after a death, hands out the reward when a mission ends, and drives the mission panel (hud.js).
 *
 * Steps (route.js): `reach` (x), `clear` (every post of the stretch: 90% of its soldiers down), `kill` (the named soldier of the stretch is down), `board` (get in a vehicle: a tank, a plane or a boat), `drive` (reach x while driving).
 * Act III adds `escort`, `destroy` and `strike` (steps3.js); Act IV adds `rescue`, `capture` and the destroy of dumps (steps4.js).
 * Saved: {mission, step, done: [mission ids], steps: {mission id: furthest step}, dead: [spawn keys], gates: [ids of the opened gates, zones.js], scores: {mission id: best {score, rank, level, ...}}, level: difficulty id} (the soldiers you already put down stay down after a save). Online, `merge` takes in a friend's progress (coop.js).
 */
import {AgeRuntime} from "../ages/mech/base.js";
import {ITEM, items} from "../items.js";
import {MISSIONS, missionIndexAt} from "./route.js";
import {rewardPool} from "./crates.js";
import {FrontHud} from "./hud.js";
import {frontEvents} from "./events.js";
import {HOOKS} from "./hooks.js";
import {ensureTank} from "./tank.js";
import {ensureMotorPool, ensurePlanes} from "./motorpool.js";
import {nightAt, nightTime, nightLook} from "./night.js";
import {FRONT_AGE} from "./age.js";
import {AirSupport} from "./air.js";
import {mergeProgress, broadcastFront} from "./coop.js";
import {DEFAULT_LEVEL, setLevel as setLevelInForce, level, levelOf} from "./difficulty.js";
import {scoreOf, better, parSeconds} from "./score.js";
import {showCard, CARD_SECONDS} from "./board.js";
import {topUpSquad} from "./squad.js";
import {ActThree} from "./steps3.js";
import {ActFour} from "./steps4.js";
import {Zones} from "./zones_rt.js";

/** The share of a stretch's soldiers that must be down for a `clear` step to end (a post nobody can reach must not hold the campaign). */
export const CLEAR_SHARE = 0.9;
/** Seconds after arriving before the first briefing shows, and seconds a checkpoint note stays on the panel. */
const GREET_AFTER = 1.5, NOTE_SECONDS = 6;
/** While a mission waits for you to board a plane, the parked planes are looked at this often (seconds): the work is a list scan. */
const RESTOCK_SECONDS = 5;
/** A soldier's key in mobs.js (`addSpawnPoints`): kind and the rounded cell. */
export const keyOf = s => `${s.kind}:${Math.round(s.x)},${Math.round(s.y)},${Math.round(s.z)}`;

/**
 * Pure function. How a `clear` step stands: how many of its soldiers are down and whether the step is done.
 * @param {string[]} keys - the keys of every soldier of the stretch @param {(key: string) => boolean} isDown
 * @returns {{down: number, total: number, done: boolean}}
 * @example clearProgress(["a", "b", "c", "d"], k => k !== "d") // {down: 3, total: 4, done: false}
 * @example clearProgress(Array.from({length: 10}, (_, i) => `k${i}`), k => k !== "k9").done // true (9 of 10)
 */
export function clearProgress(keys, isDown) {
  const down = keys.filter(isDown).length;
  return {down, total: keys.length, done: keys.length === 0 || down >= Math.ceil(keys.length * CLEAR_SHARE)};
}

export class FrontRuntime extends AgeRuntime {
  /**
   * @param {object} game @param {{mission: number, step: number, done: string[], dead: string[]}|null} state - toJSON of an earlier session
   * @param {{gen: object, origin: number[]}|null} [site] - the Front inside the shared world (site.js: its generator and where its local (0, 0) lies, [x, z]); null: the Front Age, whose local is the world
   */
  constructor(game, state, site = null) {
    super(game);
    this.site = site ?? {gen: game.world.terrain.front, origin: [0, 0]};
    this.state = {mission: -1, step: 0, done: [], ...state, steps: {...state?.steps}, scores: {...state?.scores}, gates: [...(state?.gates ?? [])], level: state?.level ?? DEFAULT_LEVEL};
    setLevelInForce(this.state.level);
    this.run = {seconds: 0, deaths: 0, wasDead: false}; // this attempt at the mission you are in (score.js)
    this.dead = new Set(state?.dead ?? []);
    this.keysCache = new Map();
    this.air = new AirSupport(game);
    this.act3 = new ActThree(this);
    this.act4 = new ActFour(this);
    this.zones = new Zones(this);
    for (const k of this.dead) game.mobs.deadSpawnKeys.add(k); // the posts you cleared in an earlier session stay empty
    this.note = null; this.noteT = 0; this.restock = 0;
    this.hud = new FrontHud(game);
    this.off = frontEvents.on(e => { if (e.type === "kill" && e.key) { this.dead.add(e.key); broadcastFront(game, {dead: [e.key]}); } });
    this.after(GREET_AFTER, () => { if (this.state.mission < 0) this.enter(missionIndexAt(this.localX), false); });
  }

  /** Query. The Age manager's clock hook: the time of day, dusk to midnight over the Redoubt's stretch; undefined by day (the Age's own clock runs). Only the Front Age asks; see night.js. */
  timeOfDay() { const n = nightAt(this.localX); return n > 0 ? nightTime(FRONT_AGE.look.time, n) : undefined; }

  /** Query. The Age manager's sky hook: the Age look darkened by the night (night.js). */
  skyLook() { return nightLook(FRONT_AGE.look, nightAt(this.localX)); }

  /** Query. The difficulty level in force: its id. */
  get level() { return this.state.level; }

  /** Command. Sets the difficulty (difficulty.js): the soldiers use it from their next step on. @param {string} id */
  setLevel(id) { levelOf(id); this.state.level = id; setLevelInForce(id); this.say(`Difficulty: ${level().name}. ${level().blurb}`); }

  /** Query. The Front's generator (local coordinates). */
  get gen() { return this.site.gen; }

  /** Query. The player's x in the Front's local coordinates (the mission rows of route.js are in them). */
  get localX() { return this.g.player.body.x - this.site.origin[0]; }

  /** Query. The mission the player is in. */
  get mission() { return MISSIONS[Math.max(0, this.state.mission)]; }

  /** Query. The current step of the mission, or null when all are done. */
  get step() { return this.mission.steps[this.state.step] ?? null; }

  /** Query. The keys of every soldier of a stretch (cached: the generator is deterministic). @param {number} x0 @param {number} x1 */
  keysOf(x0, x1) {
    const id = `${x0}:${x1}`;
    if (!this.keysCache.has(id)) this.keysCache.set(id, this.gen.soldiersBetween(x0, x1).map(s => keyOf({...s, x: s.x + this.site.origin[0], y: s.y, z: s.z + this.site.origin[1]})));
    return this.keysCache.get(id);
  }

  /** Query. Whether a soldier is down: killed this session or held in the creature manager's list of the dead posts. */
  isDown = key => this.dead.has(key) || this.g.mobs.deadSpawnKeys.has(key);

  /** Query. How the current step stands: {done, progress: string|null}. */
  stepState() {
    const s = this.step, p = {x: this.localX}, vehicles = this.g.military.vehicles;
    if (!s) return {done: false, progress: null};
    switch (s.kind) {
      case "reach": return {done: p.x >= s.x, progress: `${Math.max(0, Math.round(s.x - p.x))} blocks to go`};
      case "drive": return {done: vehicles.driving && p.x >= s.x, progress: vehicles.driving ? `${Math.max(0, Math.round(s.x - p.x))} blocks to go` : "Get back in the tank"};
      case "board": return {done: s.vehicle === "plane" ? !!this.g.fleet?.piloted : s.vehicle === "boat" ? !!this.g.boats.riding : vehicles.driven?.kind === s.vehicle, progress: null};
      case "clear": { const r = clearProgress(this.keysOf(s.x0, s.x1), this.isDown); return {done: r.done, progress: `${r.down} of ${r.total} soldiers down`}; }
      case "kill": { const r = clearProgress(this.keysOf(s.x0, s.x1).filter(k => k.startsWith(`fr_${s.who}:`)), this.isDown); return {done: r.done, progress: r.total ? `${r.total - r.down} to defeat` : null}; }
      default: { const r = this.zones.stepState(s) ?? this.act4.stepState(s) ?? this.act3.stepState(s); if (!r) throw new Error(`front: unknown step kind "${s.kind}"`); return r; }
    }
  }

  /** Command. Enters a mission (by walking into it, or by a warp): its checkpoint is where you stand, its briefing shows. @param {number} index @param {boolean} announce */
  enter(index, announce = true) {
    const first = this.state.mission !== index, m = MISSIONS[index];
    this.state.mission = index;
    this.state.step = this.state.done.includes(m.id) ? m.steps.length : this.state.steps[m.id] ?? 0; // a step a friend finished online is finished here too (coop.js)
    this.checkpoint(`Checkpoint: ${m.name}`);
    if (first) this.run = {seconds: 0, deaths: 0, wasDead: false};
    topUpSquad(this.g, level().squad);
    if (first || announce) this.say(`Mission ${index + 1}: ${m.name}. ${m.brief}`);
    if (m.id === "tankrun" && !this.state.done.includes(m.id)) ensureTank(this.g, this.site);
    ensureMotorPool(this.g, this.site, m.id, this.captured());
    this.air.reset();
    this.act3.enter(m);
    this.act4.enter(m);
    HOOKS.onMissionStart[m.id]?.(this);
  }

  /** Query. Whether the mission's capture step (Kestrel Field) is behind you: its planes may park. */
  captured() {
    const m = this.mission, at = m.steps.findIndex(s => s.kind === "capture");
    return at >= 0 && (this.state.done.includes(m.id) || this.state.step > at);
  }

  /** Command. Sets the spot you return to after a death, tops health up and says so on the panel. @param {string} text */
  checkpoint(text) {
    const b = this.g.player.body;
    this.g.player.spawn = [b.x, b.y, b.z];
    this.note = text; this.noteT = NOTE_SECONDS;
  }

  /** Command. Ends a mission: the fixed reward and one pick from the reward pool go to the pack, the rest drops at your feet. */
  complete() {
    const m = this.mission, g = this.g, b = g.player.body, pool = rewardPool(this.state.mission);
    if (!this.state.done.includes(m.id)) this.state.done.push(m.id);
    const gifts = [...m.reward];
    if (pool.length) {
      const total = pool.reduce((s, r) => s + r[3], 0);
      let roll = Math.random() * total, pick = pool[0];
      for (const r of pool) { roll -= r[3]; if (roll <= 0) { pick = r; break; } }
      gifts.push([pick[0], pick[1] + Math.floor(Math.random() * (pick[2] - pick[1] + 1))]);
    }
    for (const [key, n] of gifts) { const left = g.inventory.add(ITEM[key], n); if (left) g.drops.spawn({id: ITEM[key], n: left}, [b.x, b.y + 1, b.z]); }
    g.player.health = Math.max(g.player.health, 20); // full health at a safe line (PLAYER.maxHealth)
    const stats = {down: this.keysOf(m.x0, m.x1).filter(this.isDown).length, total: this.keysOf(m.x0, m.x1).length, seconds: Math.round(this.run.seconds), deaths: this.run.deaths};
    const result = {...scoreOf(stats, parSeconds(m), level().score), level: level().id};
    this.last = result; // the attempt just finished (the hooks read it)
    if (better(result, this.state.scores[m.id])) this.state.scores[m.id] = result;
    this.card?.remove(); this.card = {remove: showCard(g, m, {...stats, ...result, level: level().name}), left: CARD_SECONDS};
    this.say(`Mission complete: ${m.name}. Reward: ${gifts.map(([k, n]) => `${n} ${items[ITEM[k]].name}`).join(", ")}`);
    this.checkpoint(`Checkpoint: end of ${m.name}`);
    HOOKS.onMissionEnd[m.id]?.(this);
    for (const hook of HOOKS.onAnyMissionEnd) hook(this);
  }

  /** Command. One game step. @param {number} dt */
  update(dt) {
    super.update(dt);
    this.noteT = Math.max(0, this.noteT - dt);
    this.zones.update(dt);
    if (this.card && (this.card.left -= dt) <= 0) { this.card.remove(); this.card = null; }
    const g = this.g;
    if (this.state.mission >= 0 && g.player.dead && !this.run.wasDead) this.run.deaths++;
    this.run.wasDead = !!g.player.dead;
    if (this.state.mission >= 0 && !g.player.dead) {
      this.run.seconds += dt;
      const now = missionIndexAt(this.localX);
      if (now !== this.state.mission) this.enter(now);
      this.air.update(dt, this.state.mission);
      this.act3.update(dt, this.mission.id);
      this.act4.update(dt, this.mission.id);
      const s = this.step;
      if (s?.kind === "board" && s.vehicle === "plane" && (this.restock -= dt) <= 0) { this.restock = RESTOCK_SECONDS; ensurePlanes(g, this.site, this.mission.id, this.captured()); } // a plane that was shot down is replaced; the planes that wait for a capture park once it is done
      if (s && this.stepState().done) {
        this.state.step++;
        this.restock = 0; // the planes that waited for a capture park now
        this.state.steps[this.mission.id] = Math.max(this.state.steps[this.mission.id] ?? 0, this.state.step);
        broadcastFront(g, {steps: {[this.mission.id]: this.state.step}});
        if (this.step) { this.say(`Objective done. Next: ${this.step.text}`); this.checkpoint("Checkpoint"); } else { this.complete(); broadcastFront(g, {done: [...this.state.done]}); }
      } else if (!s && !this.state.done.includes(this.mission.id)) this.complete(); // a friend finished the last step while you were in the mission
    }
    this.hud.update(dt, () => this.snapshot());
  }

  /** Command. Progress another player shares (coop.js): their dead posts are down here, their finished steps are finished, and a step done by a friend while you stand in the mission moves you on. @param {{done?: string[], steps?: object, dead?: string[]}} remote */
  merge(remote) {
    const m = mergeProgress({done: this.state.done, steps: this.state.steps, dead: [...this.dead]}, remote);
    for (const k of m.dead) { this.dead.add(k); this.g.mobs.deadSpawnKeys.add(k); }
    this.state.steps = m.steps;
    for (const id of m.done) if (!this.state.done.includes(id) && id !== this.mission?.id) this.state.done.push(id); // the mission you stand in is completed by you, for your own reward
    const reached = this.state.steps[this.mission.id] ?? 0;
    if (this.state.mission >= 0 && reached > this.state.step) { this.state.step = reached; this.say(this.step ? `A friend finished a step. Next: ${this.step.text}` : "A friend finished the mission."); }
  }

  /** Query. What the mission panel shows. */
  snapshot() {
    const m = this.mission, s = this.step, {progress} = s ? this.stepState() : {progress: null};
    return {index: Math.max(0, this.state.mission), count: MISSIONS.length, name: m.name, text: s ? s.text : "Mission complete. Press on.", progress, note: this.noteT > 0 ? this.note : null};
  }

  /** Query. State for the save file. */
  toJSON() { return {mission: this.state.mission, step: this.state.step, done: [...this.state.done], steps: {...this.state.steps}, dead: [...this.dead], scores: {...this.state.scores}, gates: [...this.state.gates], level: this.state.level}; }

  /** Command. Removes the panel and the listener. */
  dispose() { this.card?.remove(); this.air.clear(); this.act3.clear(); this.act4.clear(); this.zones.clear(); this.off(); this.hud.dispose(); super.dispose(); }
}
