/**
 * Buddyballs at play: catching (balls.js), the roster of caught Buddies, the one Buddy that is out, its fights (ai.js), shots between
 * creatures (shots.js), and the three control designs under comparison (agents/plans/buddyballs.md):
 *  - "slot":  the full ball in the Pack's Buddy slot is the Buddy that is out.
 *  - "team":  three team places on the HUD; Z picks the next, B brings the picked one out or calls it back.
 *  - "throw": full balls are hotbar items; right click throws one and the Buddy comes out where it lands; right click again calls it back.
 *
 * The roster lives in the inventory (`inventory.buddies`), so it is saved with the pack and travels with it between Ages:
 * {next, records: {id: {kind, name, variant, level, xp, health, faint, stay}}, slot, team: [id|null x3], pick, out, beaten: {trainer id: true},
 * dex: {kind: {n, best}} (the Buddy Dex, dex.js)}.
 *
 * mobs.js asks three hooks this module installs: `stand(m)` (the stand-in target of a creature that fights a creature), `buddyStep(m, dt)`
 * (moves a Buddy), `faint(m)` (a Buddy at 0 health). The `hurtPlayer` and `shoot` hooks are wrapped: while a creature thinks about a stand-in,
 * its blows and shots go to the creature it fights.
 */
import {items, ITEM} from "../items.js";
import {blocks} from "../blocks.js";
import {KINDS} from "../mobs.js";
import {findStandSpot, hdist} from "../animals.js";
import {Balls, THROW, chanceOf} from "./balls.js";
import {CreatureShots} from "./shots.js";
import {buddyStep, standIn, flies} from "./ai.js";
import {Duels} from "./duel.js";
import {ValleyFolk} from "../dinosaurs/valley.js";
import {hatchEgg} from "../dinosaurs/egg.js";
import {BALLS, FULL_BALL, chanceColour, levelFactor, levelOf, xpFor, startLevel, buddyMaxHealth} from "./rules.js";
import {chooseTarget} from "./assist.js";
import {dress, heartPoints, HEART_LOOK} from "./look.js";
import {showRoster} from "./tag.js";
import {registerMeadowBuild} from "./meadow.js";
import {Battles} from "./battle.js";
import {tendWork} from "./workjobs.js";
import {palClick, aimChest, resumeWork, releaseWork, cardJob} from "./workorders.js";
import {GymSites, registerGymBuilds} from "./gyms/sites.js";
import {noteCaught, dexFromRecords} from "./dex.js";

registerMeadowBuild(); // the Buddy Meadow demo build (meadow.js)
registerGymBuilds(); // the gym demos raise their gym at once (gyms/sites.js)

/** The control designs (agents/plans/buddyballs.md) and the one a new player gets. */
export const CONTROLS = ["slot", "team", "throw"], DEFAULT_CONTROLS = "throw";
/** The station of the Buddy Box block (blocks.js): right clicked, it opens the Pack, which lists the box (ui/BuddyPlaces.svelte). */
const BOX_STATION = "buddy_box";
/** Team places of design B: the owner's "maybe three" (a design choice of that variant, not a technical limit). */
const TEAM_SIZE = 3;
/** Guard: hostile creatures this close to the player are attacked. A target farther than LEASH from the player is given up. */
const GUARD_RADIUS = 8, LEASH = 18;
/** A creature hit by a Buddy fights back at it for this long (seconds; each hit renews it). */
const FOE_TIME = 8;
/** Knock (blocks/s) of a creature's shot that hits another creature; of a blow when the creature's AI gives none. */
const SHOT_KNOCK = 2, BLOW_KNOCK = 3;
/** Seconds a fainted or hurt Buddy takes to heal fully while it rests in its ball. */
const REST_SECONDS = 40;
/** Seconds the Buddy grows from nothing when it comes out (and shrinks when called back). */
const POP_TIME = 0.3;
/** Where a summoned Buddy appears: this far ahead of the player (blocks). */
const SUMMON_AHEAD = 2.2;
/** The catch chance shows for a creature under the crosshair within this many blocks. */
const AIM_RANGE = 24;
/** Food heals a Buddy by this share of its max health. */
const FOOD_HEAL = 0.5;
/** Seconds the hurt flash lasts (mobs.js FLASH_TIME). */
const FLASH_TIME = 0.22;
/** Seconds the recall beam is drawn. */
const BEAM_TIME = 0.3;
/** Seconds a design hint stays on the HUD. */
const HINT_SECONDS = 8;
/** A heart over a Buddy: the first one this long after it comes out (seconds), then one every HEART_EVERY[0] plus up to HEART_EVERY[1] seconds; while it fights, check again after HEART_RETRY. Rare on purpose: a charm that repeats becomes wallpaper. */
const HEART_FIRST = 0.6, HEART_EVERY = [25, 30], HEART_RETRY = 5;

/** Pure function. A fresh roster. @example emptyRoster().team.length // 3 */
export const emptyRoster = () => ({next: 1, records: {}, slot: null, team: Array(TEAM_SIZE).fill(null), pick: 0, out: null, beaten: {}, dex: {}});

/** The hint after the first creature at full health breaks free. */
const WEAKEN_HINT = "A hurt creature is easier to catch: hit it a few times first, then throw.";
/** The hint the first time you hit something with a Buddy out: the assist rule (assist.js), and how to make it wait. */
const ASSIST_HINT = "Your Buddy attacks what you attack. Right click it with an empty hand to give it a job (haul, guard, farm, fetch). Sneak and right click makes it wait.";

/** Pure function. The hint after a catch, by design. @example catchHint("team").includes("B") // true */
export const catchHint = controls => ({
  slot: "It is your Buddy now: it lives in the Buddy slot of your Pack (E). Swap balls there to change Buddy.",
  team: "It joined your team (top left). B: bring it out or call it back. Z: pick the next Buddy.",
  throw: "Its ball is in your hotbar. Hold it and right click to send your Buddy out; right click again to call it back.",
})[controls];

/** Query. Whether a creature may not be caught, and why (a short sentence), or "" when it may. */
function refusal(m) {
  if (m.puppet) return "Another player's game runs that creature";
  if (m.owner) return "That Buddy belongs to a trainer";
  if (m.def.trainer) return "A trainer does not go in a ball";
  if (m.friend && !m.buddy) return "That one is already your friend";
  if (m.shop) return "A storekeeper does not go in a ball";
  if (m.def.dummy) return "A training dummy is made of straw";
  if (m.held) return "Something else holds that creature";
  return "";
}

/** Query. Whether a creature is a fair target for the Buddy m: alive, not held or itself, within LEASH of its owner p. */
const fairTarget = (t, m, p) => !!t && !t.removed && !t.held && t !== m && t.health > 0 && hdist(t.body, p) < LEASH;
/** The Buddy whose threats `isThreat` tests and its owner's body, set before each grid query (near.js wants one constant test function). */
const guarding = {m: null, p: null};
/** Query. A threat to the Buddy being tended: fights it (a trainer's Buddy too), or is hostile near its owner; never a friend that is not a Buddy. */
const isThreat = o => fairTarget(o, guarding.m, guarding.p) && !(o.friend && !o.buddy)
  && (o.foe === guarding.m || o.buddyTarget === guarding.m || (o.def.hostile && hdist(o.body, guarding.p) < GUARD_RADIUS));

export class Buddies {
  /** @param {object} game - after its inventory, creatures and shots exist */
  constructor(game) {
    this.g = game;
    game.inventory.buddies = {...emptyRoster(), ...(game.inventory.buddies ?? {})};
    this.roster.dex = dexFromRecords(this.roster.records, this.roster.dex); // a save from before the Dex: one entry per kind it holds
    showRoster(this.roster);
    this.active = null;   // {id, mob, pop} the Buddy that is out
    this.leaving = [];    // Buddies shrinking back into their ball: {mob, t}
    this.beams = [];
    this.order = null;    // the creature the player hit last: the Buddy's target
    this.palAim = null;   // {id}: the Buddy waiting to be told which crate to carry to (workorders.js)
    this.hint = null;     // {text, t}
    this.taughtWeaken = false; // the hint that a hurt creature is easier to catch has been shown this session
    this.taughtAssist = false; // the hint that a Buddy fights what you fight has been shown this session
    this.pending = this.roster.out; // a Buddy that was out when the game was saved comes back out once the world runs
    this.roster.out = null;
    this.balls = new Balls(game, {
      refuse: m => refusal(m),
      refused: (m, tier, at, why) => { game.say(why); this.dropBall(newBall(tier), at); },
      missed: (tier, at) => this.dropBall(newBall(tier), at),
      caught: (m, at) => this.caught(m, at),
      freed: (m, passes) => {
        game.say(passes ? `${m.def.name} broke free after ${passes} shake${passes > 1 ? "s" : ""}` : `${m.def.name} broke free`);
        if (!this.taughtWeaken && m.health >= m.def.health) { this.taughtWeaken = true; this.showHint(WEAKEN_HINT); } // once a session, on a creature at full health
      },
      landed: (b, at) => this.summon(b.full.id, at),
    });
    this.shots = new CreatureShots(game, (stand, dmg, fx, fz) => this.strike(stand, dmg, fx, fz, SHOT_KNOCK));
    this.battles = new Battles(this);
    this.duels = new Duels(this);
    this.valley = new ValleyFolk(this);
    this.machines = [];
    this.sites = new GymSites(game); // the gyms out in the home world (gyms/sites.js)
    this.installHooks();
  }

  /** Query. The roster (in the inventory, so it saves and travels with it). */
  get roster() { return this.g.inventory.buddies; }

  /** Query. The control design in use ("slot", "team" or "throw"). */
  get controls() { return CONTROLS.includes(this.g.settings.buddyControls) ? this.g.settings.buddyControls : DEFAULT_CONTROLS; }

  /** Command. Picks a control design (a setting; tests and the comparison). */
  setControls(name) {
    if (!CONTROLS.includes(name)) throw new Error(`buddies: no control design "${name}" (use ${CONTROLS.join(", ")})`);
    this.recall();
    this.g.setSettings({buddyControls: name});
  }

  /* ---------------- hooks into mobs.js ---------------- */

  /** Command. Installs the creature hooks; undone by `clear`. */
  installHooks() {
    const h = this.g.mobs.hooks, hurt = h.hurtPlayer, shoot = h.shoot;
    this.restore = {hurtPlayer: hurt, shoot};
    const fighting = () => this.g.mobs.ctx?.player?.mob ? this.g.mobs.ctx.player : null;
    h.hurtPlayer = (a, fx, fz, k, tag) => { const s = fighting(); return s ? this.strike(s, a, fx, fz, k || BLOW_KNOCK) : hurt(a, fx, fz, k, tag); };
    h.shoot = spec => { const s = fighting(); return s ? this.shots.fire(spec, s) : shoot(spec); };
    h.stand = m => this.stand(m);
    h.buddyStep = (m, dt) => buddyStep(this, m, dt);
    h.faint = m => this.faint(m);
    h.hatch = m => hatchEgg(this.g, m); // a warm dinosaur egg hatches into a Buddy (dinosaurs/egg.js)
    const g = this.g, damageMob = g.damageMob; // every hit of the player's that is not a melee swing (arrows, guns, thrown things, vehicles) names the Buddy's target too
    this.restore.damageMob = damageMob;
    g.damageMob = (mob, ...rest) => { this.ownerHit(mob); return damageMob.call(g, mob, ...rest); };
  }

  /** Query. The stand-in target a creature thinks about instead of the nearest player, or null (ai.js standIn). */
  stand(m) {
    if (m.buddy) return m.buddyTarget ? standIn(m.buddyTarget, m) : null;
    if (!m.foe) return null;
    if (m.foe.removed || !(m.foeTime > 0)) { m.foe = null; return null; }
    return standIn(m.foe, m);
  }

  /**
   * Command. A blow or shot of one creature lands on another: a Buddy loses health (and may faint), a wild creature is hurt and turns on the
   * Buddy that hit it. The attacker's level scales its damage (unless `scaled` says the amount already counts it), and a boss Buddy's phase
   * (`rage`, battle.js) on top. Returns whether it landed.
   */
  strike(stand, amount, fx, fz, knock, scaled = false) {
    const {mob: t, by} = stand, g = this.g;
    if (t.removed || t.held) return false;
    const dmg = amount * (by?.buddy && !scaled ? levelFactor(by.buddy.level) : 1) * (by?.rage ?? 1);
    g.sound("buddy_hit", t.body.x, t.body.y + 0.5, t.body.z, {volume: 0.6});
    if (t.buddy) { this.hurtBuddy(t, dmg, fx, fz, knock, by); return true; }
    const died = g.mobs.hurt(t, dmg, fx, fz, knock);
    if (died) { if (by?.buddy) this.gainXp(by, t); }
    else { t.foe = by; t.foeTime = FOE_TIME; }
    return true;
  }

  /** Command. A Buddy is hurt: it flashes, is knocked back, turns on its attacker, and faints at 0 health. */
  hurtBuddy(m, amount, fx, fz, knock, by) {
    const b = m.body, dx = b.x - fx, dz = b.z - fz, d = Math.hypot(dx, dz) || 1, weight = m.def.weight ?? 1;
    m.health -= amount; m.flash = FLASH_TIME;
    b.vx += dx / d * knock * weight; b.vz += dz / d * knock * weight; b.vy = Math.max(b.vy, 3 * weight); b.onGround = false;
    if (by && !by.removed && !m.buddyTarget) m.buddyTarget = by;
    if (m.health <= 0) this.faint(m);
    else this.g.sound(m.def.snd.hurt, b.x, b.y + 0.5, b.z);
  }

  /** Command. A Buddy at 0 health goes back into its ball to rest (mobs.js calls this instead of killing it); a trainer's goes to battle.js. */
  faint(m) {
    if (m.owner) return this.battles.fainted(m);
    const g = this.g, b = m.body, rec = m.buddy;
    rec.health = 0; rec.faint = true;
    g.particles.burst([b.x, b.y + b.h / 2, b.z], [0.7, 0.7, 0.75], 20, 1.8, 0.12, 0.8, -0.5);
    g.sound("buddy_faint", b.x, b.y, b.z);
    if (this.active?.mob === m) { this.active = null; this.roster.out = null; }
    releaseWork(this, m); // what it carried falls where it fainted
    g.mobs.remove(m);
    g.say(`${rec.name} fainted and rests in its ball`);
  }

  /** Command. Experience for the Buddy that beat a creature; a new level raises its health in step. */
  gainXp(m, foe) {
    const rec = m.buddy, was = rec.level;
    rec.xp += foe.def.health;
    rec.level = Math.max(rec.level, levelOf(rec.xp));
    if (rec.level === was) return;
    const entry = this.roster.dex[rec.kind];
    if (entry) entry.best = Math.max(entry.best, rec.level);
    m.health *= levelFactor(rec.level) / levelFactor(was);
    this.g.sound("buddy_level", m.body.x, m.body.y + 1, m.body.z);
    this.g.particles.burst([m.body.x, m.body.y + m.body.h, m.body.z], [1, 0.9, 0.4], 18, 1.6, 0.09, 0.9, -1.2);
    this.g.say(`${rec.name} grew to level ${rec.level}`);
  }

  /* ---------------- catching ---------------- */

  /** Command. A creature was caught: a new record, its ball goes where the design keeps Buddies. */
  caught(m, at) {
    const level = startLevel(m.def.health), id = this.addRecord(m.kind, level, m.variant);
    this.g.mobs.remove(m);
    this.g.say(`Caught a ${m.def.name} (level ${level})`);
    this.showHint(catchHint(this.controls));
    this.deliver(id, at, true);
  }

  /**
   * Command. A new Buddy record in the roster. Returns its id.
   * @param {string} kind @param {number} level @param {object} [variant] - the creature's look (a fresh one when absent)
   */
  addRecord(kind, level, variant = {}) {
    const r = this.roster, id = r.next++, def = KINDS[kind];
    if (!def) throw new Error(`buddies: no creature kind "${kind}"`);
    r.dex = noteCaught(r.dex, kind, level);
    r.records[id] = {kind, name: def.name, variant: {...variant}, level, xp: xpFor(level), health: buddyMaxHealth(def.health, level), faint: false, stay: false};
    return id;
  }

  /** Command. Puts a Buddy's ball where the design keeps Buddies (`out`: send it out when the design does that on a catch). */
  deliver(id, at, out) {
    const r = this.roster, mode = this.controls;
    if (mode === "slot" && r.slot === null) { r.slot = id; if (out) this.summon(id, at); return; }
    if (mode === "team") { const free = r.team.indexOf(null); if (free >= 0) { r.team[free] = id; r.pick = free; return; } }
    this.giveBall(id, at ?? [this.g.player.body.x, this.g.player.body.y + 1, this.g.player.body.z]);
  }

  /** Command. Gives the player a Buddy (demos that start you with a team, like the gyms). Returns its id. */
  grant(kind, level) { const id = this.addRecord(kind, level); this.deliver(id, null, false); return id; }

  /**
   * Command. A machine of a place (a gym's moving floors): `tick(dt)` runs every step while the player is within `r` blocks of (x, z).
   * @param {{x: number, z: number, r: number, tick: function(number): void}} machine
   */
  addMachine(machine) { this.machines.push(machine); }

  /** Command. A full ball into the pack (or onto the ground when the pack is full). */
  giveBall(id, at) {
    const left = this.g.inventory.add(ITEM[FULL_BALL], 1, id);
    if (left) this.dropBall({id: ITEM[FULL_BALL], n: 1, dur: id}, at);
  }

  /** Command. A ball lies on the ground as an item. */
  dropBall(stack, at) { this.g.drops.spawn(stack, at, [0, 1.5, 0]); }

  /** Command. Shows a design hint for a while. */
  showHint(text) { this.hint = {text, t: HINT_SECONDS}; }

  /* ---------------- out and in ---------------- */

  /**
   * Command. Brings a Buddy out at a point (or in front of the player), calling back the one that was out. A resting (fainted) Buddy stays in.
   * @param {number} id
   * @param {number[]} [at] - feet position
   */
  summon(id, at) {
    const g = this.g, rec = this.roster.records[id];
    if (!rec) throw new Error(`buddies: no Buddy number ${id}`);
    if (rec.faint) { g.say(`${rec.name} is resting (${Math.round(100 * rec.health / this.maxHealth(rec))}%)`); return false; }
    if (this.active?.id === id) return true;
    this.recall();
    const [x, y, z] = at ?? this.spotAhead();
    const m = g.mobs.spawn(rec.kind, x, flies({def: KINDS[rec.kind], kind: rec.kind}) ? y + 1 : y, z, {variant: rec.variant, tunic: rec.variant.tunic});
    m.buddy = rec; m.friend = true; m.name = rec.name; m.health = rec.health; m.yaw = g.player.yaw + Math.PI;
    dress(m, id); // a collar, and a friendlier face on a kind that was hostile (look.js)
    this.active = {id, mob: m, pop: 0, heartIn: HEART_FIRST};
    resumeWork(this, m); // back at its post when its record holds a job (workorders.js)
    this.roster.out = id;
    g.particles.burst([x, y + 0.6, z], [1, 1, 0.85], 30, 3, 0.1, 0.5, 0);
    g.sound("buddy_out", x, y, z);
    return true;
  }

  /** Query. Feet position a little in front of the player on standable ground (the player's feet when none is loaded). */
  spotAhead() {
    const g = this.g, p = g.player.body, d = g.player.dir, f = Math.hypot(d[0], d[2]) || 1;
    const x = Math.floor(p.x + d[0] / f * SUMMON_AHEAD), z = Math.floor(p.z + d[2] / f * SUMMON_AHEAD), y = findStandSpot(g.world, x, Math.floor(p.y), z);
    return y === null ? [p.x, p.y, p.z] : [x + 0.5, y, z + 0.5];
  }

  /** Command. Calls the Buddy that is out back into its ball (a beam from the player, the Buddy shrinks away). */
  recall() {
    const a = this.active, g = this.g;
    if (!a) return;
    const m = a.mob, rec = m.buddy;
    rec.health = Math.max(0, m.health);
    this.active = null; this.roster.out = null;
    releaseWork(this, m); // what it carried falls at its feet; the order stays in its record
    m.buddyTarget = null; m.held = true; // it stands still while it shrinks
    this.leaving.push({mob: m, t: 0});
    this.beams.push({from: g.player.eye, to: [m.body.x, m.body.y + m.body.h / 2, m.body.z], t: BEAM_TIME});
    g.sound("buddy_in", m.body.x, m.body.y, m.body.z);
  }

  /** Query. A Buddy's max health. */
  maxHealth(rec) { return buddyMaxHealth(KINDS[rec.kind].health, rec.level); }

  /** Query. Whether the player holds the ball of a Buddy where the design wants it (so it may stay out). */
  owns(id) {
    const r = this.roster, mode = this.controls, full = ITEM[FULL_BALL];
    if (mode === "slot") return r.slot === id;
    if (mode === "team") return r.team.includes(id);
    return this.g.cursor?.dur === id && this.g.cursor?.id === full || this.g.inventory.slots.some(s => s && s.id === full && s.dur === id);
  }

  /* ---------------- input ---------------- */

  /**
   * Command. Right click (interact.js `use`, before the creature clicks): throw a ball, send out or call back a Buddy, or tell your Buddy to
   * stay or follow, or feed it. Returns whether the click was used.
   * @param {object} interact - for the creature under the crosshair
   * @param {object|null} held - item definition in hand
   */
  use(interact, held) {
    const g = this.g, mine = interact.mobTarget?.mob, inv = g.inventory;
    if (aimChest(this, interact, held)) return true; // a crate right clicked while a Buddy waits for its crate (workorders.js)
    if (!mine && interact.target && blocks[interact.target.id].station === BOX_STATION) return false; // a ball in hand opens the Buddy Box, it is not thrown at it
    if (mine && this.active?.mob === mine) {
      const rec = mine.buddy;
      if (!held) return palClick(this, mine, g.player.sneaking); // the job menu; Sneak makes it wait or follow (workorders.js)
      if (held.kind === "food") {
        mine.health = Math.min(this.maxHealth(rec), mine.health + FOOD_HEAL * this.maxHealth(rec));
        if (g.player.mode === "survival") inv.takeOne(inv.selected);
        g.particles.burst([mine.body.x, mine.body.y + mine.body.h + 0.2, mine.body.z], [1, 0.35, 0.5], 12, 1.4, 0.1, 1, -1.5);
        g.say(`${rec.name} ate and feels better`);
        return true;
      }
    }
    if (held?.ball !== undefined) {
      this.balls.throw({tier: held.ball});
      if (g.player.mode === "survival") inv.takeOne(inv.selected);
      g.hand.swingNow();
      return true;
    }
    if (!held?.fullBall) return false;
    const id = inv.held.dur, rec = this.roster.records[id], mode = this.controls;
    if (!rec) throw new Error(`buddies: the ball in hand holds no known Buddy (${id})`);
    if (mode === "slot") { g.say("Put this ball in the Buddy slot of your Pack (E) to bring it out"); return true; }
    if (mode === "team") { g.say("Put this ball in your team in the Pack (E)"); return true; }
    g.hand.swingNow();
    if (this.active?.id === id) { this.recall(); return true; }
    if (rec.faint) { g.say(`${rec.name} is resting (${Math.round(100 * rec.health / this.maxHealth(rec))}%)`); return true; }
    this.balls.throw({full: {id}});
    return true;
  }

  /** Command. Design B keys: Z picks the next team place, B brings the picked Buddy out or calls it back. */
  teamKeys() {
    const g = this.g, input = g.input, r = this.roster;
    if (input.wasPressed("buddyNext")) {
      r.pick = (r.pick + 1) % TEAM_SIZE;
      const id = r.team[r.pick];
      g.say(id ? `Picked ${r.records[id].name}` : "Picked an empty team place");
      g.sound("ui_click", undefined, undefined, undefined, {volume: 0.4});
    }
    if (input.wasPressed("buddy")) {
      const id = r.team[r.pick];
      if (!id) g.say("No Buddy in this team place. Catch one, or put a ball there in the Pack (E)");
      else if (this.active?.id === id) this.recall();
      else this.summon(id);
    }
  }

  /** Query. Whether a Buddy's ball is with the player: in the pack, on the cursor, or in a Buddy place (design A's slot, B's team). */
  carried(id) {
    const r = this.roster, full = ITEM[FULL_BALL], c = this.g.cursor;
    return r.slot === id || r.team.includes(id) || (c?.id === full && c.dur === id) || this.g.inventory.slots.some(s => s && s.id === full && s.dur === id);
  }

  /** Query. Whether a Buddy's ball is anywhere: with the player (`carried`), in a crate, or lying on the ground. */
  ballExists(id) {
    const full = ITEM[FULL_BALL], is = s => !!s && s.id === full && s.dur === id;
    return this.carried(id) || this.g.drops.list.some(d => is(d.stack)) || [...this.g.containers.values()].some(slots => slots.some(is));
  }

  /**
   * Query. The Buddies in the Buddy Box, oldest first: every caught Buddy that is not out and whose ball is nowhere else (put in the box, or a
   * dropped ball that timed out on the ground), so taking one out never makes a second ball of the same Buddy.
   */
  boxed() { return Object.keys(this.roster.records).map(Number).filter(id => !this.ballExists(id) && this.active?.id !== id); }

  /**
   * Command. A click in the Buddy Box (the Pack, with a Buddy Box in reach) with the cursor stack, as in a crate: a full ball on the cursor goes
   * in (its Buddy is called back first if it is out); an empty cursor takes the ball of the Buddy clicked.
   * @param {number|null} id - the Buddy clicked, or null for the empty place at the end
   */
  clickBox(id) {
    const g = this.g, cursor = g.cursor ?? null, full = ITEM[FULL_BALL];
    if (cursor && cursor.id !== full) { g.say("Only a full Buddyball goes in the Buddy Box"); return; }
    if (cursor) { if (this.active?.id === cursor.dur) this.recall(); g.cursor = null; }
    else if (id !== null) g.cursor = {id: full, n: 1, dur: id};
    g.sound("ui_click", undefined, undefined, undefined, {volume: 0.4});
  }

  /**
   * Command. A click on a Buddy place in the Pack (design A's slot, or a team place of design B) with the cursor stack: a full ball goes in,
   * the ball there comes out onto the cursor.
   * @param {"slot"|number} place
   */
  clickPlace(place) {
    const g = this.g, r = this.roster, cursor = g.cursor ?? null, full = ITEM[FULL_BALL];
    if (cursor && cursor.id !== full) { g.say("Only a full Buddyball goes here"); return; }
    const had = place === "slot" ? r.slot : r.team[place];
    const put = cursor ? cursor.dur : null;
    if (place === "slot") r.slot = put; else r.team[place] = put;
    g.cursor = had ? {id: full, n: 1, dur: had} : null;
    g.sound("ui_click", undefined, undefined, undefined, {volume: 0.4});
  }

  /* ---------------- every step ---------------- */

  /** Command. One step: balls, shots, the Buddy's target and health, resting Buddies, the design's rules and keys. */
  update(dt) {
    const g = this.g, r = this.roster, a = this.active, mode = this.controls;
    this.balls.update(dt); this.shots.update(dt); this.battles.update(dt); this.duels.update(); this.valley.update(dt); this.sites.update();
    for (const mc of this.machines) if (Math.hypot(g.player.body.x - mc.x, g.player.body.z - mc.z) < mc.r) mc.tick(dt);
    if (this.hint) { this.hint.t -= dt; if (this.hint.t <= 0) this.hint = null; }
    for (const m of g.mobs.list) if (m.foe) m.foeTime -= dt;
    this.animateLeaving(dt);
    for (const b of [...this.beams]) { b.t -= dt; if (b.t <= 0) this.beams.splice(this.beams.indexOf(b), 1); else this.drawBeam(b); }
    if (this.pending && !g.loading) { const id = this.pending; this.pending = null; if (r.records[id] && this.owns(id)) this.summon(id); }
    if (mode === "team") this.teamKeys();
    if (a) {
      if (a.mob.removed) { this.active = null; r.out = null; } // something else removed it (a creature that leaves at dawn)
      else if (!this.owns(a.id)) this.recall();
      else this.tend(a, dt);
    }
    if (mode === "slot" && r.slot !== null && !this.active && !r.records[r.slot].faint) this.summon(r.slot);
    for (const [id, rec] of Object.entries(r.records)) {
      if (this.active?.id === Number(id)) continue;
      const max = this.maxHealth(rec);
      rec.health = Math.min(max, rec.health + max * dt / REST_SECONDS);
      if (rec.faint && rec.health >= max) rec.faint = false;
    }
  }

  /** Command. The Buddy that is out: grow in, keep its record's health, pick its target. */
  tend(a, dt) {
    const g = this.g, m = a.mob, p = g.player.body, rec = m.buddy;
    if (a.pop < POP_TIME) { a.pop = Math.min(POP_TIME, a.pop + dt); m.model.group.scale.setScalar(a.pop / POP_TIME); }
    rec.health = m.health;
    a.heartIn -= dt;
    if (a.heartIn <= 0) { if (m.buddyTarget) a.heartIn = HEART_RETRY; else { this.hearts(m); a.heartIn = HEART_EVERY[0] + Math.random() * HEART_EVERY[1]; } } // now and then, never mid-fight
    if (tendWork(this, a, dt)) return; // a Buddy in a job picks its own target and wears its gear (workjobs.js)
    if (g.input.isDown("attack") && g.interact.mobTarget) this.ownerHit(g.interact.mobTarget.mob); // a melee swing at a creature (ranged hits come through game.damageMob, see the constructor)
    if (!fairTarget(this.order, m, p)) this.order = null;
    guarding.m = m; guarding.p = p;
    m.buddyTarget = chooseTarget({
      stay: rec.stay, order: this.order, current: m.buddyTarget, fair: t => fairTarget(t, m, p),
      threat: () => g.mobs.grid.nearest(m.body.x, m.body.z, 2 * LEASH, isThreat, m), // who is near (alive/near.js)
    });
  }

  /** Command. A small pixel heart rises over a Buddy (look.js heartPoints), drawn in the plane facing the player, sized by the Buddy's height. */
  hearts(m) {
    const g = this.g, b = m.body, [lo, hi] = HEART_LOOK.scale, k = Math.max(lo, Math.min(hi, b.h)), yaw = g.player.yaw;
    const right = [Math.cos(yaw), -Math.sin(yaw)]; // the player's right on the ground (yaw 0 looks toward -z)
    for (const {right: r, up} of heartPoints(HEART_LOOK.spacing * k)) {
      g.particles.add([b.x + right[0] * r, b.y + b.h + HEART_LOOK.lift * k + up, b.z + right[1] * r], [0, HEART_LOOK.rise, 0], HEART_LOOK.rgb, HEART_LOOK.size * k, HEART_LOOK.life, 0);
    }
  }

  /**
   * Command. The owner hit a creature (a melee swing, or any ranged hit): the Buddy that is out fights it from now on (assist.js). The first time
   * in a session, a hint says so. Does nothing when no Buddy is out, or for the Buddy itself and creatures that are friends.
   * @param {object} mob - the creature hit
   */
  ownerHit(mob) {
    const a = this.active;
    if (!a || mob === a.mob || mob.friend || mob.removed) return;
    this.order = mob;
    if (!this.taughtAssist) { this.taughtAssist = true; this.showHint(ASSIST_HINT); }
  }

  /** Command. Buddies that were called back shrink into nothing and are removed. */
  animateLeaving(dt) {
    for (const l of [...this.leaving]) {
      l.t += dt;
      l.mob.model.group.scale.setScalar(Math.max(0.01, 1 - l.t / POP_TIME));
      if (l.t >= POP_TIME) { if (!l.mob.removed) this.g.mobs.remove(l.mob); this.leaving.splice(this.leaving.indexOf(l), 1); }
    }
  }

  /** Command. A recall beam: specks along the line from the player to the Buddy. */
  drawBeam(b) {
    const n = 6;
    for (let i = 0; i < n; i++) {
      const u = Math.random();
      this.g.particles.add(b.from.map((v, k) => v + (b.to[k] - v) * u), [0, 0, 0], [1, 0.35, 0.3], 0.06, 0.25, 0);
    }
  }

  /* ---------------- HUD ---------------- */

  /** Query. What the HUD shows: the Buddy card, the team places (design B), the catch chance at the crosshair, a hint, a trainer battle. */
  hud() {
    const g = this.g, r = this.roster, mode = this.controls, card = rec => rec && {name: rec.name, level: rec.level, health: rec.health, max: this.maxHealth(rec), faint: rec.faint, stay: rec.stay, kind: rec.kind, job: cardJob(this, rec)};
    const shownId = this.active?.id ?? (mode === "slot" ? r.slot : mode === "team" ? r.team[r.pick] : null);
    return {
      controls: mode, out: !!this.active,
      card: shownId ? card(r.records[shownId]) : null,
      team: mode === "team" ? r.team.map((id, i) => ({id, picked: i === r.pick, ...(id ? card(r.records[id]) : {})})) : null,
      chance: this.aimChance(), hint: this.hint?.text ?? "", battle: this.battles.hud() ?? this.duels.hud(),
    };
  }

  /** Query. The catch chance of the creature under the crosshair when an empty ball is in hand, or null. */
  aimChance() {
    const g = this.g, held = g.inventory.held, def = held && items[held.id];
    if (def?.ball === undefined) return null;
    const p = g.player, hit = g.mobs.rayHit(p.eye, p.dir, AIM_RANGE), block = g.world.raycast(p.eye, p.dir, AIM_RANGE);
    if (!hit || (block && block.t < hit.t) || hit.mob.buddy || this.balls.holds(hit.mob)) return null; // one of your balls is drawing it in: the ball shows how it goes
    const m = hit.mob, why = refusal(m);
    if (why) return {name: m.def.name, text: why, tone: "poor"};
    const chance = chanceOf(m, def.ball, p.yaw);
    return {name: m.def.name, pct: Math.round(chance * 100), tone: chanceColour(chance), far: hit.t > THROW.speed};
  }

  /** Command. Leaving the world: Buddies back in, balls and shots gone, hooks undone. */
  clear() {
    const out = this.active?.id ?? null;
    if (this.active && !this.active.mob.removed) { this.active.mob.buddy.health = this.active.mob.health; this.g.mobs.remove(this.active.mob); }
    this.active = null; this.roster.out = out; // saved worlds bring it back out
    for (const l of this.leaving) if (!l.mob.removed) this.g.mobs.remove(l.mob);
    this.leaving = [];
    this.balls.clear(); this.shots.clear(); this.battles.clear(); this.duels.clear(); this.valley.clear(); this.machines = []; this.sites.clear();
    const {damageMob, ...hooks} = this.restore;
    Object.assign(this.g.mobs.hooks, hooks, {stand: undefined, buddyStep: undefined, faint: undefined, hatch: undefined});
    this.g.damageMob = damageMob;
    showRoster(null);
  }
}

/** Pure function. One empty ball of a tier as a stack. @example newBall(0).n // 1 */
const newBall = tier => ({id: ITEM[BALLS[tier].key], n: 1});
