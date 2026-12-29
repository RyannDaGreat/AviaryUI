/**
 * The Frontier runtime (an Age runtime, ages/manager.js): runs the Frontier economy sim next to the world you walk in. The sim lives in a
 * Web Worker (simclient.js); this class keeps its newest state, advances it with game time (one Frontier day is one game day, at the
 * speed the panel sets), and hands the state to the parts that draw it: the corner panel (hud.js).
 *
 * Glossary: sim day = whole days the sim has run since the first camp (the pre-sim ends at day DEMO.years * 12); clock = fractional days
 * since the world opened, the one number time of day and the sim's step requests come from; state = the worker's {snap, people, events}.
 * Not saved: the world comes back from the demo's seed and plan, and the sim starts again from its pre-sim (a demo is a fresh visit).
 */
import {AgeRuntime} from "../../ages/mech/base.js";
import {SimClient} from "./simclient.js";
import {FrontierHud} from "./hud.js";
import {calendar, timeOfDay, nextDawn} from "./calendar.js";
import {DEMO, foundedOf} from "./age.js";
import {mindLine} from "./diagnose.js";
import {worldPlan, withGravestones} from "./layout.js";
import {LiveWorld} from "./live.js";
import {Avatars} from "./life.js";
import {townSignLines, stockSignLines, priceRatios, speechOf} from "./diagnose.js";
import {boardLines} from "./paint.js";
import {JOB_GOOD} from "./goods.js";
import {Player} from "./player.js";
import {Bandits, campStory, banditLine} from "./camps.js";
import {Caravans} from "./caravans.js";
import {Chat} from "./chat.js";
import {FrontierPanel} from "./panel.js";
import {squareSpots, spotY, pileHeight, GROUND_Y} from "./paint.js";

/** Longest animation step (seconds): the quickest stroke (mining, 0.9 s a swing) must still show four frames, or a big step skips it and the tool jumps instead of moving. */
const ANIM_STEP_MAX = 0.25;

export class FrontierRuntime extends AgeRuntime {
  /** @param {object} game */
  /** @param {object} game @param {object|null} saved - toJSON of an earlier visit (the player's standing, jobs and earnings) */
  constructor(game, saved) {
    super(game);
    this.player = new Player(this, saved?.player);
    this.base = game.world.terrain.frontierPlan; // the plan the world was drawn from (its own sim's year-100 state); the sim to run is that plan's
    this.simId = this.base.sim;
    this.signs = new Map(); // "x,y,z" of every sign and board of every town -> {town id, tab the panel opens on} (useBlock)
    for (const t of this.base.towns) { const s = squareSpots(t, Object.keys(t.stock)); for (const [at, tab] of [[s.sign, "town"], [s.board, "board"], ...s.piles.map(p => [p.sign, "store"])]) this.signs.set(spotY(at, GROUND_Y + 1).join(","), {town: t.id, tab}); }
    this.hud = new FrontierHud(game, {onPanel: () => this.togglePanel()});
    this.ground = game.world.terrain.frontierGround;
    this.goods = Object.keys(this.base.towns[0].stock); this.plan = this.base; this.planSig = null;
    this.live = new LiveWorld(game, this.ground, this.goods, this.base, foundedOf(location.search));
    this.avatars = new Avatars(this);
    this.bandits = new Bandits(this);
    this.caravans = new Caravans(this);
    this.chat = new Chat(this);
    this.panel = new FrontierPanel(this);
    this.clock = 0; this.asked = 0; this.speed = 1; this.state = null; this.ready = false; this.events = []; this.presimMs = null;
    this.sim = new SimClient({
      onProgress: (year, years) => this.hud.progress(year, years),
      onState: s => this.take(s),
      onError: text => { this.failed = text; this.hud.fail(text); console.error("frontier sim:", text); },
    });
    this.sim.start(this.simId, DEMO.seed, DEMO.years).then(s => {
      this.presimMs = s.presimMs;
      this.check(s.snap);
      this.ready = true; this.hud.ready();
      console.log(`frontier: sim ${this.simId}, pre-sim of ${DEMO.years} years took ${Math.round(s.presimMs)} ms`);
    });
    this.onSleep = () => { this.clock = nextDawn(this.clock); this.say("You sleep until the next dawn"); };
    (game.listeners.sleep ??= []).push(this.onSleep);
  }

  /** Query. Throws unless the sim's towns at the start are exactly the towns the world was drawn with, by id and name (plan.js is stale: run tests/frontier_world.mjs --write). */
  check(snap) {
    const mine = this.base.towns.map(t => `${t.id}:${t.name}`), theirs = snap.towns.filter(t => t.alive !== false && t.pop > 0).map(t => `${t.id}:${t.name}`);
    if (mine.join() !== theirs.join()) throw new Error(`frontier: the world was drawn from ${mine.join()} but sim ${this.simId} has ${theirs.join()} (run tests/frontier_world.mjs --write)`);
  }

  /** Command. Takes a new state from the worker: the live plan, the repaints and the sign texts that follow from it. */
  take(s) {
    s.snap.towns = withGravestones(s.snap.towns, this.base.towns); // before anyone indexes towns by id
    this.state = s;
    this.events.push(...s.events);
    this.plan = worldPlan(s.snap);
    const sig = JSON.stringify([this.plan.towns.map(t => [t.id, t.lots.map(l => l.kind), t.wall, t.wallUnderway, Object.values(t.stock).map(pileHeight)]), this.plan.roads.map(r => r.segs.map(g => g.built).join(""))]);
    if (sig !== this.planSig) { this.planSig = sig; this.avatars.planChanged(); this.live.setPlan(this.plan); }
    this.bandits.setSnapshot(s.snap, this.live);
    this.caravans.take(s.events, s.snap);
    this.live.setSigns(this.plan, t => this.signTexts(t, s.snap));
  }

  /** Query. The texts of a town's signs from the snapshot: its sign (with the diagnosis), its board, and one stock sign per good. */
  signTexts(planTown, snap) {
    const t = snap.towns[planTown.id], ratio = priceRatios(t, snap.towns);
    return {sign: townSignLines(t, snap), board: boardLines(t.bounties),
      piles: Object.fromEntries(this.goods.map(g => [g, stockSignLines(g, t.stock[g], t.price[g], ratio[g])]))};
  }

  /** Query. What a resident of the Frontier says when spoken to (null when the creature is not one of ours). */
  speech(mob) {
    const f = mob.frontier, snap = this.state?.snap;
    if (!f || !snap) return null;
    const person = this.state.people[f.town]?.find(p => p.id === f.id);
    return person ? {name: person.name, job: person.job, line: speechOf(person, snap.towns[f.town], snap, JOB_GOOD), heard: this.avatars.entries.get(f.id)?.heard ?? null, doing: mob.doing, mind: mindLine(person, this.events)} : null;
  }

  /** Command. Right click on a block: a sign or board of a town opens its panel. Returns whether it did. */
  useBlock(t, held, sneaking) {
    const sign = t ? this.signs.get(`${t.x},${t.y},${t.z}`) : undefined;
    if (!sign || (sneaking && held) || !this.ready) return false;
    this.g.emit("frontier-town", sign);
    return true;
  }

  /** Query. What is saved with the world: the player's standing, jobs and earnings. The sim is not saved (a visit starts from the pre-sim). */
  toJSON() { return {player: this.player.toJSON()}; }

  /** Command. Right click on a creature: a resident says their line, and what they heard lately from someone else (chat.js). Returns whether it was one of ours. */
  talk(mob) {
    if (mob.frontierCamp !== undefined) { // a bandit: the story of its camp from the sim's events
      const snap = this.state.snap, member = snap.camps.find(c => c.edge === mob.frontierCamp)?.members?.find(x => x.id === mob.frontierMember);
      if (member) { this.g.say(banditLine(member, snap.towns[member.fromTown].name)); return true; }
      const story = campStory(mob.frontierCamp, this.events, snap.daysPerYear, snap.camps.find(c => c.edge === mob.frontierCamp)?.strength);
      this.g.say(story ?? "A bandit of a camp whose beginning the sim did not record.");
      return true;
    }
    const s = this.speech(mob);
    if (!s) return false;
    this.g.say(`${s.name}, ${s.job}: "${s.line}"${s.heard ? ` ${s.heard.from} told them: "${s.heard.text}"` : ""}${s.mind ? ` On my mind: ${s.mind}` : ""}`);
    return true;
  }

  /** Command. Opens or closes the debug panel (panel.js). */
  togglePanel() { this.panel.toggle(); }

  /**
   * Query. How many seconds the walk and work animations advance this frame: real seconds times the one speed, capped (the walk cycle and tool swings are
   * stepped per frame: one step beyond ANIM_STEP_MAX seconds would skip whole strokes and look like jitter, not motion).
   * @param {number} dt - real seconds @returns {number}
   */
  animStep(dt) { return Math.min(dt * this.speed, ANIM_STEP_MAX); }

  /** Command. Sets the clock speed (game days per day of play; 0 pauses). @param {number} speed */
  setSpeed(speed) { this.speed = speed; }

  /** Command. Lets years pass at once: the clock moves on and the worker is asked for the days. @param {number} years whole years, 0 or more */
  jump(years) {
    const days = Math.floor(years) * this.state.snap.daysPerYear;
    if (!(days > 0)) return;
    this.clock += days; this.asked += days; this.sim.step(days);
  }

  /** Query. The sim day the clock is at (whole days). */
  get day() { return (this.state?.snap.day ?? DEMO.years * 12); }

  /** Query. The town the player stands in or nearest to, and whether the player is inside its reach. */
  townHere() {
    const b = this.g.player.body, {town, out} = this.ground.nearTown(b.x, b.z);
    return {town, inside: out <= 0, out};
  }

  /** Query. The two corner panel lines. */
  lines() {
    const s = this.state?.snap;
    if (!s) return {date: "", where: ""};
    const cal = calendar(s.day, s.daysPerYear), {town, inside, out} = this.townHere(), t = s.towns[town.id];
    const x = this.speed === 0 ? "paused" : `x${this.speed}`;
    return {date: `Year ${cal.year}, ${cal.season} day ${cal.dayOfYear} (${x})`,
      where: inside ? `${t.name}: ${t.stage}, ${t.pop} people` : `On the road, ${Math.round(out)} blocks from ${t.name}`};
  }

  /** Command. Advances the clock by game time and asks the worker for the whole days that passed. */
  update(dt) {
    this.tickTimers(dt);
    if (!this.ready) return;
    this.clock += dt * this.speed / this.g.ages.daySeconds;
    const due = Math.floor(this.clock) - this.asked; // whole days the worker has not been asked for yet
    if (due > 0) { this.asked += due; this.sim.step(due); }
    this.avatars.update(dt);
    this.bandits.update();
    this.caravans.update(dt);
    this.chat.update(dt);
    this.live.update();
    this.hud.update(dt, this.lines());
    this.panel.update(dt);
  }

  /** Query. Time of day the sky follows (the Age manager reads it each step). */
  timeOfDay() { return timeOfDay(this.clock); }

  /** Command. Stops the worker and removes the panel. */
  dispose() {
    this.avatars.clear(); this.bandits.clear(); this.caravans.clear(); this.chat.dispose(); this.sim.dispose(); this.hud.dispose(); this.panel.dispose();
    this.g.listeners.sleep = this.g.listeners.sleep.filter(f => f !== this.onSleep);
  }
}
