/**
 * The actor layer: one way for something that is not the player (a Frontier villager) to do what a player does to the world, with the player's own
 * functions (blockwork.js, inventory.js, items.js recipes). An Actor has a body (feet position), a reach, an inventory of real game items, a held item
 * and skills. Its verbs: breakBlock, placeBlock, useItem (hoe, seed, watering can), pickUp, craft, smelt, take, put, eat. Each verb is checked the way the
 * game checks the player (a tool, reach, line of sight, the ingredients, a station in reach) and REFUSES LOUDLY (ActorRefusal with the reason) when the player
 * could not do it either. Nothing is put into the world except through `sim.set`, and everything that comes out of a block is a real drop that must be picked up.
 *
 * A verb does not act at once: it returns a Job (`{verb, seconds, finish}`) and the effect lands when `finish()` runs, after `seconds` of the actor's time
 * (`begin` + `update(dt)` for a clock, `runNow` for a headless run that only wants the result and the time). `finish` checks everything again, so a
 * block the player took meanwhile is a refusal, not a ghost.
 *
 * The realm (what the actor lives in, `{world, sim, drops, containers, bodies, rng, ...}`) is given, never found by globals, so the same Actor runs on the
 * real game and on a headless world of Maps. Differences from the player, each "not approved by owner": crafting takes time (CRAFT_SECONDS, shorter with
 * skill); breaking takes BREAK_SLOWDOWN times the player's time; the Frontier's ore sense (ORE_SENSE) is offered to the miner's planner.
 *
 * Not done yet (a verb refuses these loudly): multi-cell doors and gates, rails, a ship's keel, slab merging, snow stacking, the mallet's area, buckets, smelting
 * that takes time at a burning furnace (a smelt is a kiln recipe, as for the player).
 */
import {blocks, ID, facingOfYaw} from "../blocks.js";
import {items, ITEM, recipes} from "../items.js";
import {Inventory, inventoryOver, newStack} from "../inventory.js";
import {overlaps} from "../physics.js";
import {STEP} from "../multiblock/geometry.js";
import {REACH, CONTAINER_SLOTS, breakTime, dropsOfBlock, leftBehind, spillSlots, stationsNear, resolvePlacement, commitPlacement, tillCell, sproutFor, cropOf, waterPatch, canPlace, pourPail, scoopPail, doorFlips, fellsOnBreak} from "../blockwork.js";
import {CAST_RANGE, FLIGHT_SECONDS, WATER_TOP, waitSeconds, pickCatch, rodTip} from "../gaps/fishing/rules.js";
import {PICKUP_RADIUS, throwOf, deadOfTag} from "../droplist.js";
import {eyeOf, centreOf, distance, blockedBetween, nearestPoint, nearestPointOnBody, aimPointOf} from "./reach.js";
import {GUNS, AMMO, ammoOrder, reloadTime, viewAxes} from "../military/data.js";
import {MUZZLE, shotDirection, viewOf} from "../military/arrowflight.js";
import {muzzleAt} from "../arsenal/sights.js";
import {asHolder} from "./holder.js";
import {canRoot} from "../sim.js";
import {actSeconds, skillLaw, skillOfUnits} from "./skilltime.js";
import {mobReachOf, swingDamage, swingCooldown, wearsOnStrike} from "../mobwork.js";
import {moveItems, takeStacks, putStacks, withPlace} from "./carry.js";
import {kilnFire, kindOfBlock, hotKilnNear, STATION_RADIUS, KILN_FIRE, wheatPerLoaf, breadRecipeOf} from "./kilnfire.js";
import {KILN_SPECS, canFeed, feedKiln, canLoad, loadKiln, shutKiln, tendKiln, takeLoaves, kilnWords} from "./kilnheat.js";
import {buyerProblem, sellerProblem} from "../exchange.js";

/** Times the player's time an actor takes to break a block (1: the same; the stated way to make villagers slower than a player). Not approved by owner. */
export const BREAK_SLOWDOWN = 1;
/** Seconds a swing takes: till, plant, water (the player's swing cooldown, interact.js). */
export const ACTION_SECONDS = 0.4;
/** Seconds a person takes to butcher a deer by hand on the spot (skinning, cutting the meat off): "at least somewhat tedious". Invented, not approved by owner. */
export const BUTCHER_SECONDS = 20;
/** Where in its cell (0 bottom, 1 top) a click lands when an actor aims at the lower or the upper half of a side face (the player's raycast gives any height; stairs and slabs read only which half). */
const LOWER_CLICK = 0.25, UPPER_CLICK = 0.75;
/** How far off the face's centre a click lands to choose the hinge side of a door (multiblock/manager.js planFor: the side is the click's offset to the player's right), and the sides tried: centre, right, left. */
const HINGE_CLICK = 0.25, HINGE_SIDES = [0, 1, -1];
/** Seconds to place a block (the player's place repeat, interact.js PLACE_REPEAT). */
export const PLACE_SECONDS = 0.25;
/** Seconds a craft takes at skill 0 (the player's takes none: that is the stated difference). Divided by 1 + the crafting skill. Not approved by owner. */
export const CRAFT_SECONDS = 4;
/** Seconds to take or put a stack in a container. Not approved by owner. */
export const CARRY_SECONDS = 0.5;
/** Blocks above a person's feet that a hand-over reaches for (the middle of the smallest body, 1.25 blocks tall: not approved by owner). */
export const PERSON_CENTRE = 0.6;

/** Pure function. How a person is named in a refusal or in the record. @example personName({name: "Mara"}) // "Mara" @example personName({}) // "someone" */
export const personName = person => person.name ?? "someone";

/** Pure function. How a creature is named in a refusal: its own name, else its kind's name, else "the creature". @example mobName({name: "Dolly", def: {name: "Sheep"}}) // "Dolly" @example mobName({def: {name: "Chicken"}}) // "Chicken" @example mobName({}) // "the creature" */
export const mobName = mob => mob?.name ?? mob?.def?.name ?? "the creature";
/** Seconds after a pour before the liquid is first simulated (the player's, interact.js usePail). */
export const POUR_SETTLE = 0.1;
/** Seconds an actor takes to see a bite and reel in (a player has the bite window, BITE_WINDOW 1.4 s, to click). Not approved by owner. */
export const REEL_REACTION = 0.5;
/** Hunger (of 20, the player's bar) that refuses more food, as the player's does (interact.js eat). */
export const HUNGER_FULL = 19.5, HUNGER_MAX = 20;
/** The Frontier's ore sense: a miner finds ore this much more likely than blind chance (a share: 0.15 is 15 % more). A sixth sense, slight, so the simulation does not grind. Not approved by owner. */
export const ORE_SENSE = 0.15;
/** The plain arrow, the kind a bow takes first. */
const PLAIN_ARROW = "rnd_arrow";
/** The fields of an arrow kind that do something when it lands (weapons/ammofx.js): fire, blast, shock, frost. The villager's bow does none of them yet. */
const ARROW_EFFECTS = ["fire", "blast", "shock", "chill"];

/** A verb the player could not do either: the reason is the message; `code` is a short machine-readable kind of the reason (null when the refusal has none), for the layer that decides what to do next. */
export class ActorRefusal extends Error {
  constructor(message, code = null) { super(message); this.code = code; }
}
const refuse = reason => { throw new ActorRefusal(reason); };

/**
 * Pure function. The odds of finding ore with the actor's sense: the base odds raised by ORE_SENSE. A probability is at most 1 (a hard bound of what a probability is).
 *
 * @example oreOdds(0.1) // 0.115
 * @example oreOdds(0.95) // 1
 */
export const oreOdds = base => Math.min(1, base * (1 + ORE_SENSE));

export class Actor {
  /**
   * @param {object} o
   * @param {object} o.realm - {world: {getBlock, minY}, sim, drops: DropList, containers: Map, bodies: () => body[], rng: () => number, fx?: (event) => void, crateSlots?: (x, y, z) => slots[], hooks?: {broke?: (def, x, y, z, harvest) => void}}
   * @param {{x: number, y: number, z: number}} o.body - feet position; the physics body (w, h) when it has one
   * @param {Inventory} [o.inventory]
   * @param {Record<string, number>} [o.skills] - skill in each kind of act (the verb names), 0 novice to 100 master: see skilltime.js
   * @param {number} [o.yaw] - which way it faces, radians (stairs and torches follow it)
   */
  constructor({realm, body, inventory = new Inventory(), skills = {}, yaw = 0, hunger = HUNGER_MAX, name = null}) {
    this.name = name; // who it is, for the record of what changed hands
    this.realm = realm; this.body = body; this.inv = inventory; this.skills = skills; this.yaw = yaw; this.hunger = hunger;
    this.job = null;
    /** Acts done in each domain of skill (skilltime.js: "break:pick", "craft:bench", "shoot:hunting_bow"; a verb with no domain counts under its own name): the practice the skill law turns into skill while it is on. */
    this.practice = {};
    /** The domain of the act whose job was made last (timeOf names it; begin copies it onto the job). */
    this.lastDomain = null;
    /** What the last cut that severed a tree said ({logs, leaves, seconds}): the seconds the tree takes to land before its logs lie as drops. */
    this.lastFelled = null;
    /** Whose the drops of this actor's cuts are (a farmer's field id), or null for nobody's (the player's way). With `ownOnly` set, `collect` takes only drops of this tag. */
    this.dropTag = null;
    this.ownOnly = false;
    /** Every drop `collect` took while `dropTag` was set: {from: the drop's tag, key, n}. A record for the farm books (a farmer taking a neighbour's crop shows as from != dropTag). */
    this.pickLog = [];
  }

  /** Query. The tag `collect` is restricted to, or null (takes everything in reach). */
  pickTag() { return this.ownOnly ? this.dropTag : null; }

  /** Query. The item definition in hand, or null. */
  get held() { const s = this.inv.held; return s ? items[s.id] : null; }

  /** Query. Seconds left of the job under way, or 0 when idle. */
  get busy() { return this.job ? this.job.left : 0; }

  /** Query. The feet position as [x, y, z]. */
  get feet() { return [this.body.x, this.body.y, this.body.z]; }

  /**
   * Command. Takes an item (by key) in hand: selects the slot that holds it. Refuses when it carries none.
   * @param {string} key
   */
  hold(key) {
    const slot = this.inv.slots.findIndex(s => s && items[s.id].key === key);
    if (slot < 0) refuse(`has no ${items[ITEM[key]]?.name ?? key}`);
    this.inv.selected = slot;
  }

  /**
   * Command (returns a function). Notes the item in hand now (by key) and returns `regrip`: called when a job lands, it puts that item in hand again wherever it sits in the pack now.
   * A job lasts seconds and the pack can change under it (a stall's hand-over moves stacks: Glenrock 24 days, kernel13 trace), so a job never trusts the slot it chose at the start.
   * `regrip` keeps the slot in hand when it still holds the item (two stacks of one tool stay as they were) and refuses by name when the pack no longer holds the item. A bare hand stays as it is.
   *
   * @returns {() => void}
   * @example const regrip = actor.grip(); // the pickaxe is in hand; later regrip() selects it wherever it moved, or refuses "has no Pickaxe"
   */
  grip() {
    const key = this.held?.key ?? null;
    return () => { if (key && this.held?.key !== key) this.hold(key); };
  }

  /**
   * Command. Takes the first slot that matches `spec` (an item key or "#tag") in hand; changes nothing when none matches.
   * @param {string} spec
   * @example actor.holdSpec("copper_coin") // the coins are the held item
   */
  holdSpec(spec) {
    const slot = this.inv.slots.findIndex(s => s && this.inv.matches(s.id, spec));
    if (slot >= 0) this.inv.selected = slot;
  }

  /** Command. Starts a job. Refuses when another is under way. @param {{verb: string, seconds: number, finish: Function}} job */
  begin(job) {
    if (this.job) refuse(`is busy (${this.job.verb})`);
    this.job = {...job, left: job.seconds, domain: job.domain ?? this.lastDomain};
    job.start?.(); // what a job shows from its first moment (a line cast)
  }

  /**
   * Command. Advances the job under way by dt seconds; when its time is up its effect lands. Sets `spare` to the seconds of dt the job did not need (0 while it goes on): the errand starts the next step with them,
   * so a frame that ends a job does not waste the rest of its time (the pace of work was bound to the length of the frame).
   * @returns {{verb: string, result: any}|null} the finished job, or null
   */
  update(dt) {
    this.spare = 0;
    if (!this.job) return null;
    this.job.left -= dt;
    if (this.job.left > 0) return null;
    this.spare = -this.job.left;
    const {verb, finish, domain} = this.job;
    this.job = null;
    const result = finish();
    this.learn(domain);
    return {verb, result};
  }

  /** Command. Begins a job and finishes it at once (a headless run). @returns {{verb: string, seconds: number, result: any}} the time it would have taken, and what it gave */
  runNow(job) {
    this.begin(job);
    const {verb, seconds, domain} = this.job;
    this.job = null;
    const result = job.finish();
    this.learn(domain);
    return {verb, seconds, result};
  }

  /* ---------- touching the world ---------- */

  /**
   * Query. Why the cell (an aimed block) cannot be touched from where the body stands, or null when it can: within the player's REACH.survival of the eye and no solid block between.
   * @param {{x: number, y: number, z: number}} cell @param {Array} [except] - cells that may lie between @returns {string|null}
   * @example actor.touchProblem({x: 5, y: 40, z: 5}) // null (in reach and in sight), or "cannot see 5,40,5: a block is in the way"
   */
  touchProblem(cell, except = []) {
    const eye = eyeOf(this.body), point = nearestPoint(cell, eye);
    if (distance(eye, point) > REACH.survival) return `cannot reach ${cell.x},${cell.y},${cell.z} (${distance(eye, point).toFixed(1)} blocks, reach ${REACH.survival})`;
    if (blockedBetween(this.getBlock, eye, point, [cell, ...except])) return `cannot see ${cell.x},${cell.y},${cell.z}: a block is in the way`;
    return null;
  }

  /** Query. Refuses unless the cell (an aimed block) is within reach and in sight (touchProblem). */
  mustTouch(cell, except = []) {
    const problem = this.touchProblem(cell, except);
    if (problem) refuse(problem);
  }

  /** The block reader of the realm. */
  getBlock = (x, y, z) => this.realm.world.getBlock(x, y, z);

  /** Query. Whether a body overlaps a box: any body of the realm (the actor's own included). */
  occupied = box => this.realm.bodies().some(b => overlaps(b, box));

  /** Command. Tells the realm something happened here (a sound, chips), if it listens. */
  fx(name, x, y, z, extra = {}) { this.realm.fx?.({name, x, y, z, ...extra}); }

  /** Command. Wears the held tool by one use; true when it broke. */
  wear() { return this.inv.wear(this.inv.selected, 1); }

  /**
   * Query. The seconds this actor takes for an act whose base (the player's) time is `base`: through the ONE skill-time law (skilltime.js), with its skill in that kind of act
   * (`skills[kind]`, 0 novice to 100 master; none: 0). While the law is off this is `base`. Every verb puts its Job seconds through here.
   *
   * @param {string} kind - the kind of act (the verb: "break", "place", "craft", ...)
   * @param {number} base - seconds the player takes
   */
  timeOf(kind, base, domain = kind) { this.lastDomain = domain; return actSeconds(base, this.skillIn(domain, kind)); }

  /**
   * Query. Skill (0 to 100) in a domain of act: what the actor was given for the domain, else for the verb, else (while the law is on) what its practice in the domain has taught (skilltime.js skillOfUnits), else 0.
   * @param {string} domain - "break:pick" @param {string} kind - the verb, "break"
   */
  skillIn(domain, kind) { return this.skills[domain] ?? this.skills[kind] ?? (skillLaw.enabled ? skillOfUnits(this.practice[domain] ?? 0, skillLaw.firstStep, skillLaw.exponent) : 0); }

  /** Command. Counts an act done in a domain as practice, while the skill law is on (off: nothing is recorded). Mutates `practice`. @param {string|null} domain */
  learn(domain) { if (skillLaw.enabled && domain) this.practice[domain] = (this.practice[domain] ?? 0) + 1; }

  /** Command. Takes one of the held stack (a block placed, a seed planted, food eaten). */
  spend() { this.inv.takeOne(this.inv.selected); }

  /* ---------- verbs ---------- */

  /**
   * Command (returns a Job). Breaks the block in a cell with what is in hand, in the time a player would take with it (times BREAK_SLOWDOWN). The block goes
   * through the game's own rules: the drops are real items lying in the cell (to be picked up), a chest spills its contents, the tool wears.
   *
   * @param {{x: number, y: number, z: number}} cell
   */
  breakJob(cell) {
    const check = () => {
      const id = this.getBlock(cell.x, cell.y, cell.z);
      if (id <= 0) refuse(`nothing to break at ${cell.x},${cell.y},${cell.z}`);
      if (blocks[id].hardness < 0) refuse(`${blocks[id].name} cannot be broken`);
      this.mustTouch(cell);
      return {id, def: blocks[id], ...breakTime(blocks[id], this.held)};
    };
    const {time} = check(), regrip = this.grip();
    return {verb: "break", at: cell, seconds: this.timeOf("break", time * BREAK_SLOWDOWN, `break:${this.held?.tool ?? "hand"}`), finish: () => {
      regrip();
      const {id, def, harvest} = check(), {x, y, z} = cell, key = `${x},${y},${z}`;
      if (def.container) {
        spillSlots(this.realm.drops, this.slotsAt(cell), x, y, z);
        this.realm.containers.set(key, Array(CONTAINER_SLOTS).fill(null));
      }
      this.realm.hooks?.broke?.(def, x, y, z, harvest);
      const dropped = {};
      const back = this.placedBack?.(cell); // a block this body's town registered as placed by a near body goes back into the pack (place {broke: cell}), not onto the ground: one unit, one holder
      for (const d of dropsOfBlock(def, harvest, this.realm.rng)) {
        const left = back ? withPlace([this.inv], {broke: cell}, () => this.inv.add(ITEM[d.key], d.n)) : d.n;
        if (left > 0) this.realm.drops.spawn(newStack(ITEM[d.key], left), [x + 0.5, y + d.dy, z + 0.5], undefined, this.dropTag);
        dropped[d.key] = (dropped[d.key] ?? 0) + d.n;
      }
      this.realm.sim.set(x, y, z, leftBehind(def, harvest));
      this.fx("break", x, y, z, {id});
      // a log cut with an axe may sever its tree (nature/fellrun.js, the player's rule fellsOnBreak): the tree tips for `seconds` and then lies as real drops, to be picked up
      const felled = fellsOnBreak(def, this.held) ? (this.realm.felling ? this.realm.felling.cut(x, y, z, [this.body.x, this.body.z], {drops: true}) : {why: "no felling system in this realm"}) : null;
      this.lastFellTry = felled; // what the last axe cut said (a tree, or why not), null when it was no log cut with an axe
      if (felled?.seconds !== undefined) this.lastFelled = felled;
      if (this.held?.kind === "tool") this.wear();
      return {id, harvest, dropped, blocksBroken: [{x, y, z, id}], ...(felled ? {felled} : {})};
    }};
  }

  /**
   * Command (returns a Job). Places the block of the item in hand into a cell, against a face of a block that is there (the player needs a face to aim at):
   * the same target, orientation, waterlogging and room rules as the player's `place` (`resolvePlacement` is the judge). The item leaves the pack.
   *
   * With `opts.id` the result must be exactly that block (an upper stair, a top slab, a log on its side): the actor tries the aims a player could make from where the
   * body stands (each face in reach and sight, a click on the lower or the upper half of a side face, each of the four ways to look), and the first that makes that
   * block is the click. It turns to face that way. When no aim makes it, the placement is refused with the reason.
   *
   * @param {{x: number, y: number, z: number}} cell - where the block should be
   * @param {string} [key] - item to place (taken in hand first)
   * @param {{id?: number}} [opts] - the block id the placement must make
   */
  placeJob(cell, key, {id: wanted} = {}) {
    if (key) this.hold(key);
    const resolve = () => {
      const held = this.held;
      if (!held || held.kind !== "block") refuse(`holds ${held?.name ?? "nothing"}, not a block`);
      const def = blocks[held.block];
      if (blocks[held.block].rail || def.shipKit) refuse(`cannot place ${def.name} yet (a rail or ship block)`);
      const kindKey = def.mbItem ?? (def.place === "door" ? "door_oak" : null); // the old single-cell door item places the oak door (interact.js)
      if (kindKey) return this.resolveConstruct(kindKey, cell, {wanted});
      let problem = `nothing to place ${def.name} against at ${cell.x},${cell.y},${cell.z}`;
      for (const hit of this.facesFor(cell)) for (const aim of this.aimsAt(hit, wanted !== undefined)) {
        const p = resolvePlacement(held, aim.hit, aim.yaw, this.realm.world, this.occupied);
        if (p.problem) { problem = p.problem; continue; }
        if (p.x !== cell.x || p.y !== cell.y || p.z !== cell.z) continue; // this face puts it elsewhere
        if (wanted !== undefined && p.id !== wanted) { problem = `no aim from here places ${blocks[wanted].name} (the nearest gives ${blocks[p.id].name})`; continue; }
        if (blocks[p.id].attached && !this.realm.sim.supported(p.x, p.y, p.z, blocks[p.id])) { problem = `${p.name} needs something to ${blocks[p.id].attached === "wall" ? "stand against" : "rest on"}`; continue; } // this face would leave it hanging (a torch against a ladder has no wall): a player clicks another face
        try { this.mustTouch(hit, [cell]); } catch (e) { if (!(e instanceof ActorRefusal)) throw e; problem = e.message; break; } // not this face: another may be in reach
        return {...p, yaw: aim.yaw, aim: aim.hit}; // the click, for whoever wants to compare it with the player's
      }
      return refuse(problem);
    };
    resolve();
    return {verb: "place", at: cell, seconds: this.timeOf("place", PLACE_SECONDS), finish: () => {
      const p = resolve();
      if (p.construct) { this.yaw = p.yaw; return this.commitConstruct(p); } // it turned to face the way the plan needed
      const done = commitPlacement(this.realm.sim, p);
      if (done.problem) refuse(done.problem);
      this.yaw = p.yaw; // it turned to face the way the click needed
      if (blocks[p.id].container) this.realm.containers.set(`${p.x},${p.y},${p.z}`, Array(CONTAINER_SLOTS).fill(null));
      this.fx("place", p.x, p.y, p.z, {id: p.id});
      withPlace([this.inv], {placed: {x: p.x, y: p.y, z: p.z}}, () => this.spend()); // the pack desk books the block as set in the world at this cell (place {placed: cell})
      return {...p, blocksPlaced: [{x: p.x, y: p.y, z: p.z, id: p.id}]};
    }};
  }

  /** Query. The faces a block could be placed against to land in `cell`, as hits (the replaceable block itself first, then the block under, beside, over). */
  facesFor(cell) {
    const hits = [], here = this.getBlock(cell.x, cell.y, cell.z);
    if (here > 0 && blocks[here].replaceable && !blocks[here].liquid) hits.push({...cell, id: here, nx: 0, ny: 1, nz: 0});
    for (const [dx, dy, dz] of [[0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]]) {
      const x = cell.x + dx, y = cell.y + dy, z = cell.z + dz, id = this.getBlock(x, y, z);
      if (id > 0 && !blocks[id].replaceable && !blocks[id].liquid) hits.push({x, y, z, id, nx: -dx, ny: -dy, nz: -dz});
    }
    return hits;
  }

  /**
   * Query. The aims a player could make at a face: with `all` false just the face as the actor stands (the way it looks now); with `all` true, a click on the lower
   * or the upper half of a side face (a top face is one aim) and each of the four ways to look, the way it looks now first. An aim is `{hit, yaw}`; the hit carries `fy`,
   * the height of the click in the cell (what the player's raycast gives).
   */
  aimsAt(hit, all) {
    if (!all) return [{hit, yaw: this.yaw}];
    const here = facingOfYaw(this.yaw), looks = [here, ...[1, 2, 3].map(k => (here + k) % 4)].map(f => -f * Math.PI / 2);
    return (hit.ny === 0 ? [LOWER_CLICK, UPPER_CLICK] : [UPPER_CLICK]).flatMap(fy => looks.map(yaw => ({hit: {...hit, fy}, yaw})));
  }

  /**
   * Query. Plans a multi-cell construct (a door, a gate) of a kind into a cell against a face, as the player's `place` does (the multiblock manager's `planFor`). Refuses with no doors in the realm or no free face.
   * The way a door lies follows the player's facing and the hinge follows where he clicks on the face (left or right of its centre). With `wanted` (a block id the construct must put down) the actor turns the four ways
   * and clicks left, centre and right, the way it looks now and the centre first, until a plan has that block; without it, it plans the way it looks now with the click on `side` (-1 left, 0 centre, 1 right).
   * @param {string} kindKey @param {{x: number, y: number, z: number}} cell @param {{side?: number, wanted?: number}} [opts] @returns {{construct: true, kindKey: string, plan: object, x: number, y: number, z: number, id: number, yaw: number, side: number}}
   */
  resolveConstruct(kindKey, cell, {side = this.hingeSide ?? 0, wanted} = {}) {
    if (!this.realm.doors) refuse("cannot place a door or gate: this world has no multiblock manager");
    const here = facingOfYaw(this.yaw), searching = wanted !== undefined;
    const yaws = searching ? [here, ...[1, 2, 3].map(k => (here + k) % 4)].map(f => -f * Math.PI / 2) : [this.yaw], sides = searching ? HINGE_SIDES : [side];
    for (const yaw of yaws) for (const s of sides) {
      const right = STEP[(facingOfYaw(yaw) + 1) % 4]; // the click lands to the right (side 1) or left (side -1) of the player's view of the face
      for (const t of this.facesFor(cell)) {
        const point = [t.x + 0.5 + t.nx * 0.5 + right[0] * s * HINGE_CLICK, t.z + 0.5 + t.nz * 0.5 + right[1] * s * HINGE_CLICK], plan = this.realm.doors.plan(kindKey, t, yaw, point);
        if (!plan || plan.cell.some((v, i) => v !== [cell.x, cell.y, cell.z][i]) || (searching && !plan.parts.some(p => p[3] === wanted))) continue;
        this.mustTouch(t, [cell]);
        return {construct: true, kindKey, plan, x: cell.x, y: cell.y, z: cell.z, id: plan.parts[0][3], yaw, side: s};
      }
    }
    return refuse(searching ? `no way to turn that places ${blocks[wanted].name} from ${kindKey} at ${cell.x},${cell.y},${cell.z}, or nothing to stand it against` : `no room for a ${kindKey} at ${cell.x},${cell.y},${cell.z}, or nothing to stand it against`);
  }

  /** Command. Writes a planned construct: every part through the sim, the item spent. */
  commitConstruct({kindKey, plan, x, y, z, id}) {
    this.realm.doors.commit(kindKey, plan);
    this.fx("place", x, y, z, {id});
    this.spend();
    return {kindKey, x, y, z, id, blocksPlaced: plan.parts.map(([px, py, pz, pid]) => ({x: px, y: py, z: pz, id: pid}))};
  }

  /**
   * Command (returns a Job). Opens or closes the door or gate at a cell (any part of it), as the player's use does: a multi-cell construct that moves (its pair
   * moves with it) or an old single-block door. `to` "open" or "close" refuses a door that is already so; none toggles it. A door is refused while a body stands
   * where it would close, or while it is still moving.
   *
   * @param {{x: number, y: number, z: number}} cell
   * @param {"open"|"close"} [to]
   */
  doorJob(cell, to) {
    const check = () => {
      const id = this.getBlock(cell.x, cell.y, cell.z);
      if (id <= 0) refuse(`no door at ${cell.x},${cell.y},${cell.z}`);
      this.mustTouch(cell);
      const c = this.realm.doors?.constructAt(cell.x, cell.y, cell.z);
      if (c?.kind.moves) {
        if (to && Boolean(c.open) === (to === "open")) refuse(`the ${blocks[id].name} is already ${to === "open" ? "open" : "closed"}`);
        return {construct: c};
      }
      const flips = doorFlips(this.getBlock, {...cell, id});
      if (!flips.length) refuse(`${blocks[id].name} at ${cell.x},${cell.y},${cell.z} is not a door or gate`);
      if (to && Boolean(blocks[id].open) === (to === "open")) refuse(`the ${blocks[id].name} is already ${to === "open" ? "open" : "closed"}`);
      return {flips};
    };
    check();
    return {verb: "door", at: cell, seconds: this.timeOf("door", ACTION_SECONDS), finish: () => {
      const {construct, flips} = check();
      if (construct) {
        if (!this.realm.doors.toggle(construct)) refuse("the door is moving or something stands in its way");
      } else {
        for (const [x, y, z, id] of flips) this.realm.sim.set(x, y, z, id);
        this.fx("door", cell.x, cell.y, cell.z, {open: !blocks[flips.at(-1)[3]].open}); // a multi-cell door sounds itself (multiblock/manager.js)
      }
      return {what: "toggled a door"};
    }};
  }

  /**
   * Command (returns a Job). Uses the item in hand on a block: a hoe tills grass or dirt (and wears), a seed or root plants on crop soil (the cell is the soil),
   * the watering can wets the soil round it. Anything else is refused: the verb for it is another one.
   *
   * @param {{x: number, y: number, z: number}} cell - the block aimed at
   * @param {string} [key] - item to use (taken in hand first)
   */
  useJob(cell, key) {
    if (key) this.hold(key);
    const aim = () => {
      const id = this.getBlock(cell.x, cell.y, cell.z), held = this.held;
      if (id <= 0) refuse(`nothing to use ${held?.name ?? "a hand"} on at ${cell.x},${cell.y},${cell.z}`);
      if (!held) refuse("holds nothing to use");
      this.mustTouch(cell);
      return {t: {...cell, id}, held};
    };
    const {held} = aim(), regrip = this.grip();
    const apply = {
      hoe: ({t}) => { if (!tillCell(this.realm.sim, this.getBlock, t)) refuse(`${blocks[t.id].name} cannot be tilled here (grass or dirt with open air above)`); if (this.wear()) this.fx("break_tool", t.x, t.y, t.z); this.fx("till", t.x, t.y, t.z); return {what: "tilled", blocksPlaced: [{x: t.x, y: t.y, z: t.z, id: ID.tilled}]}; },
      seed: ({t, held: h}) => { const sprout = sproutFor(h, this.getBlock, t, !!this.realm.realRules); if (!sprout) refuse(`${h.name} needs crop soil with room above`); this.realm.sim.set(t.x, t.y + 1, t.z, sprout); withPlace([this.inv], "used", () => this.spend()); /* a seed sown is used up (sink used_in_work); the crop it grows is the world's work (source work near) when picked up */ this.fx("sow", t.x, t.y + 1, t.z); return {what: "planted", blocksPlaced: [{x: t.x, y: t.y + 1, z: t.z, id: sprout}]}; },
      can: ({t}) => { const patch = waterPatch(this.realm.sim, this.getBlock, t); if (!patch) refuse("the watering can needs crop soil"); this.fx("water", t.x, patch.soilY, t.z); return {what: `wetted ${patch.wetted}`, wetted: patch.wetted}; },
    }[held.tool === "hoe" ? "hoe" : cropOf(held, !!this.realm.realRules) ? "seed" : held.key === "watering_can" ? "can" : null];
    if (!apply) refuse(`does not know how to use ${held.name} on a block`);
    return {verb: "use", at: cell, seconds: this.timeOf("use", ACTION_SECONDS), finish: () => { regrip(); return apply(aim()); }};
  }

  /**
   * Command (returns a Job). Plants a seed item that names a sapling block (an acorn: items `plants`) on the soil in a cell, the way the player does (interact.js plantSeedling): the sapling stands in the cell above the soil, the seed leaves the pack, the sim grows it into a tree.
   * Refuses when the cell is not soil the tree roots in, or the cell above is not free.
   * @param {{x: number, y: number, z: number}} soil - the soil block @param {string} key - the seed item, taken in hand first
   */
  plantJob(soil, key) {
    this.hold(key);
    const regrip = this.grip();
    const check = () => {
      regrip();
      const held = this.held, below = this.getBlock(soil.x, soil.y, soil.z), above = this.getBlock(soil.x, soil.y + 1, soil.z);
      if (!held?.plants) refuse(`${held?.name ?? "a hand"} does not plant`);
      const sprout = ID[held.plants];
      if (below <= 0 || !canRoot(below, blocks[sprout].grows ?? "oak")) refuse(`${held.name} needs soil to grow in`);
      if (above !== 0 && !blocks[above].replaceable) refuse("no room there");
      this.mustTouch(soil);
      return sprout;
    };
    check();
    return {verb: "use", at: soil, seconds: this.timeOf("use", ACTION_SECONDS), finish: () => { const sprout = check(); this.realm.sim.set(soil.x, soil.y + 1, soil.z, sprout); this.inv.remove(this.held.key, 1); this.fx("place", soil.x, soil.y + 1, soil.z, {id: sprout}); return {what: "planted", at: [soil.x, soil.y + 1, soil.z]}; }};
  }

  /**
   * Command (returns a Job). Pours the pail in hand (water or lava) so the liquid lands in a cell, as the player pours it against a face: a full source block
   * (a slab, stair, fence or pane there is waterlogged instead). The pail becomes an empty pail. Refuses a pail with nothing in it or a cell no liquid fits.
   *
   * @param {{x: number, y: number, z: number}} cell - where the liquid should be
   * @param {string} [key] - the pail item (water_pail, lava_pail), taken in hand first
   */
  pourJob(cell, key) {
    if (key) this.hold(key);
    const regrip = this.grip();
    const resolve = () => {
      regrip();
      const held = this.held;
      if (!held?.fluid) refuse(`holds ${held?.name ?? "nothing"}, not a full pail`);
      let problem = `no liquid fits at ${cell.x},${cell.y},${cell.z}`;
      const here = this.getBlock(cell.x, cell.y, cell.z), waterlogs = here > 0 && blocks[here].wetId ? [{...cell, id: here, nx: 0, ny: 1, nz: 0}] : []; // a slab, stair, fence or pane is aimed at itself
      for (const hit of [...waterlogs, ...this.facesFor(cell)]) {
        const at = pourPail(held.fluid, hit, (id, x, y, z) => canPlace(id, x, y, z, this.realm.world, this.occupied));
        if (!at || at.x !== cell.x || at.y !== cell.y || at.z !== cell.z) continue;
        this.mustTouch(hit, [cell]);
        return {at, fluid: held.fluid};
      }
      return refuse(problem);
    };
    resolve();
    return {verb: "pour", seconds: this.timeOf("pour", ACTION_SECONDS), finish: () => {
      const {at, fluid} = resolve();
      this.realm.sim.set(at.x, at.y, at.z, at.id); this.realm.sim.schedule(at.x, at.y, at.z, POUR_SETTLE);
      this.inv.slots[this.inv.selected] = newStack(ITEM.pail, 1);
      this.fx("pour", at.x, at.y, at.z, {fluid});
      return {what: `poured ${fluid}`, blocksPlaced: [{x: at.x, y: at.y, z: at.z, id: at.id}]};
    }};
  }

  /**
   * Command (returns a Job). Scoops a full block of water or lava into the empty pail in hand (the cell is the liquid). A waterlogged block leaves its dry block.
   * @param {{x: number, y: number, z: number}} cell @param {string} [key] - the empty pail, taken in hand first
   */
  scoopJob(cell, key = "pail") {
    this.hold(key);
    const regrip = this.grip();
    const aim = () => {
      regrip();
      if (this.held.key !== "pail") refuse(`holds ${this.held.name}, not an empty pail`);
      const scoop = scoopPail({...cell, id: this.getBlock(cell.x, cell.y, cell.z)});
      if (!scoop) refuse(`no full block of water or lava at ${cell.x},${cell.y},${cell.z}`);
      this.mustTouch(cell);
      return scoop;
    };
    aim();
    return {verb: "scoop", seconds: this.timeOf("scoop", ACTION_SECONDS), finish: () => {
      const s = aim(), was = this.getBlock(s.x, s.y, s.z);
      this.realm.sim.set(s.x, s.y, s.z, s.leaves);
      this.inv.slots[this.inv.selected] = newStack(ITEM[`${s.fluid}_pail`], 1);
      this.fx("scoop", s.x, s.y, s.z, {fluid: s.fluid});
      return {what: `scooped ${s.fluid}`, blocksBroken: [{x: s.x, y: s.y, z: s.z, id: was}]};
    }};
  }

  /**
   * Command (returns a Job). Fishes with the rod in hand, as the player does with the same rules (gaps/fishing/rules.js): the line is cast onto a water cell within
   * CAST_RANGE that it can see, a bait from the pack goes on the hook (it is used up; bites come sooner), the wait to the first bite is `waitSeconds`, the actor
   * reels in at the bite (REEL_REACTION later) and what comes up is `pickCatch`: fish most of the time, junk and rare finds the rest. The rod wears.
   *
   * @param {{x: number, y: number, z: number}} cell - a water block to cast at
   * @param {string} [key] - the rod item (fishing_rod), taken in hand first
   */
  fishJob(cell, key) {
    if (key) this.hold(key);
    const regrip = this.grip();
    const check = () => {
      regrip();
      if (this.held?.key !== "fishing_rod") refuse(`holds ${this.held?.name ?? "nothing"}, not a fishing rod`);
      const id = this.getBlock(cell.x, cell.y, cell.z);
      if (id <= 0 || blocks[id].liquid !== "water") refuse(`no water at ${cell.x},${cell.y},${cell.z} to cast at`);
      const eye = eyeOf(this.body), at = [cell.x + 0.5, cell.y + WATER_TOP, cell.z + 0.5]; // the bobber lands on the surface
      if (distance(eye, at) > CAST_RANGE) refuse(`cannot cast to ${cell.x},${cell.y},${cell.z} (${distance(eye, at).toFixed(1)} blocks, cast range ${CAST_RANGE})`);
      if (blockedBetween(this.getBlock, eye, at, [cell])) refuse(`cannot see the water at ${cell.x},${cell.y},${cell.z}: a block is in the way`);
    };
    check();
    const baited = this.inv.count("bait") > 0, wait = waitSeconds(this.realm.rng(), baited);
    const eye = eyeOf(this.body), target = [cell.x + 0.5, cell.y + WATER_TOP, cell.z + 0.5], reach = distance(eye, target);
    const tip = rodTip(eye, target.map((t, i) => (t - eye[i]) / reach)); // the line leaves the rod's tip, as the player's does when looking at the water
    const cast = {tip, x: target[0], z: target[2], surface: target[1], flight: FLIGHT_SECONDS, wait};
    return {verb: "fish", at: cell, seconds: this.timeOf("fish", FLIGHT_SECONDS + REEL_REACTION) + wait, // the bite is the fish's time, not the hands'
       start: () => this.fx("cast", cell.x, cell.y, cell.z, {who: this, cast}), finish: () => {
      let caught = false;
      try {
        check();
        if (baited) this.inv.remove("bait", 1); // the bait was put on the hook at the cast
        const got = pickCatch(this.realm.rng(), this.realm.rng()), left = withPlace([this.inv], "water", () => this.inv.add(ITEM[got.key], got.n)); // the catch comes from the water (source "water")
        if (left) this.realm.drops.spawn(newStack(ITEM[got.key], left), [this.body.x, this.body.y + 1, this.body.z]);
        caught = true;
        if (this.wear()) this.fx("break_tool", cell.x, cell.y, cell.z);
        return {what: `caught ${got.key}`, caught: got};
      } finally { this.fx("reel", cell.x, cell.y, cell.z, {who: this, caught}); } // the line comes in; a fish that bit splashes up
    }};
  }

  /**
   * Command (returns a Job). Drops up to n items matching `spec` (key or "#tag") from the pack straight down at its feet, as the player's drop key does looking down
   * (droplist.js `throwOf`): they lie there as drops, and drops of the same item within a block of each other heap into one stack. A GROUND PILE is a spot where
   * actors drop goods; taking from it is `collect` (walk onto it). Refuses when the pack holds none.
   *
   * @param {string} spec @param {number} n
   */
  dropJob(spec, n) {
    const check = () => { if (!this.inv.count(spec)) refuse(`has no ${spec} to drop`); };
    check();
    return {verb: "drop", seconds: this.timeOf("drop", CARRY_SECONDS), finish: () => {
      check();
      const {pos, vel} = throwOf(eyeOf(this.body), [0, -1, 0]), dropped = {};
      let left = n;
      this.inv.slots.forEach((s, i) => {
        if (!s || left <= 0 || !this.inv.matches(s.id, spec)) return;
        const take = Math.min(s.n, left);
        this.realm.drops.spawn({...s, n: take}, pos, vel);
        s.n -= take; left -= take; dropped[items[s.id].key] = (dropped[items[s.id].key] ?? 0) + take;
        if (s.n <= 0) this.inv.slots[i] = null;
      });
      this.fx("drop", this.body.x, this.body.y, this.body.z, {});
      return {what: "dropped", dropped};
    }};
  }

  /**
   * Command. Picks up every drop within the player's pickup radius that is old enough. A stack that does not fit stays on the ground with what is left.
   * Takes no time (the player collects by walking over it). Refuses when nothing is there.
   *
   * @returns {Array<{id: number, n: number}>} what went into the pack
   */
  collect() {
    const got = [];
    for (const d of this.realm.drops.pickableAt(this.feet, this.pickTag())) {
      const dead = deadOfTag(d.tag), left = withPlace([this.inv], dead === null ? "work" : {estate: dead}, () => this.inv.add(d.stack.id, d.stack.n, d.stack.dur)); // a drop in the world comes from the world's work (felled, dug, dropped): the pack's source "work"; the goods of a dead person come from their estate: an heir takes his own, anyone else takes without consent (booked: v9 pack_up from "estate")
      if (left < d.stack.n) got.push({id: d.stack.id, n: d.stack.n - left});
      if (this.dropTag !== null && left < d.stack.n) this.pickLog.push({from: d.tag, key: items[d.stack.id].key, n: d.stack.n - left});
      if (left === 0) this.realm.drops.remove(d); else d.stack.n = left;
    }
    if (!got.length) refuse(`has nothing to pick up within ${PICKUP_RADIUS} blocks (or no room)`);
    return got;
  }

  /**
   * Command (returns a Job). Crafts a recipe: it must be at a station in reach (stationsNear its feet; "hand" needs none) with every ingredient in the pack.
   * Takes CRAFT_SECONDS shorter by skill; consumes the ingredients and gives the product (what does not fit lies at its feet).
   *
   * @param {object|string} recipe - a recipe of items.js `recipes`, or the key of the item to make (the first recipe for it that can be made)
   */
  craftJob(recipe) {
    const pick = () => typeof recipe === "string" ? this.recipeFor(recipe) : recipe;
    const check = () => {
      const r = pick(), at = stationsNear(this.getBlock, this.feet);
      if (r.station !== "hand" && !at.has(r.station)) refuse(`${r.out} needs a ${r.station} station within reach`);
      if (kilnFire.enabled && r.station === "kiln" && r.out === "bread" && !hotKilnNear(this.kilnsOfRealm(), this.getBlock, this.feet, STATION_RADIUS)) refuse("bread needs a hot kiln within reach: the kiln is cold");
      for (const [spec, n] of r.in) if (this.inv.count(spec) < n) refuse(`${r.out} needs ${n} ${spec}, has ${this.inv.count(spec)}`);
      // A told pack (the pack desk listens: inv.tap) never crafts a product that does not fit: the product would lie at his feet with no book (a told craft is ONE change that must lose the inputs and gain the product; kernel16)
      if (this.inv.tap && !this.inv.craftFits(r)) refuse(`${r.out} has no room in the pack`);
      return r;
    };
    const r = check();
    return {verb: "craft", seconds: this.timeOf("craft", CRAFT_SECONDS, `craft:${r.station}`), finish: () => {
      const made = check(), left = withPlace([this.inv], {make: made}, () => this.inv.craft(made)); // the pack desk hears the inputs and the product as ONE craft (place {make: recipe})
      if (left > 0) this.realm.drops.spawn(newStack(ITEM[made.out], left), [this.body.x, this.body.y + 1, this.body.z]);
      this.fx("craft", this.body.x, this.body.y, this.body.z, {station: made.station});
      return {out: made.out, n: made.n};
    }, recipe: r};
  }

  /** Query. The recipe that makes an item and can be made now (ingredients and station), else the first recipe for it (so `craft` says what is missing). */
  recipeFor(outKey) {
    const all = recipes.filter(r => r.out === outKey);
    if (!all.length) refuse(`there is no recipe for ${outKey}`);
    const at = stationsNear(this.getBlock, this.feet);
    return all.find(r => this.inv.canCraft(r, at)) ?? all[0];
  }

  /** Command (returns a Job). Smelts: a recipe of a kiln or forge for the item (coal and the lump make the ingot). Refuses an item no furnace makes. @param {string} outKey */
  smeltJob(outKey) {
    const r = recipes.find(x => x.out === outKey && (x.station === "kiln" || x.station === "forge"));
    if (!r) refuse(`no kiln or forge makes ${outKey}`);
    return this.craftJob(r);
  }

  /** Query. The kilns of the realm (kilnfire.js), for the switch kilnFire; refuses a realm that has none. */
  kilnsOfRealm() { return this.realm.kilns ?? refuse("this world has no kilns that burn wood (the realm has no kilns)"); }

  /**
   * Query. The kiln in a cell, its state and spec, for the kiln verbs: refuses with the reason when the switch is off, the block is no kiln, or it is out of reach.
   * @param {{x: number, y: number, z: number}} cell @returns {{kilns: object, state: object, spec: object, key: string}}
   */
  kilnAtCell(cell) {
    if (!kilnFire.enabled) refuse("kilns do not burn wood in this game (switch kilnFire is off)");
    const kind = kindOfBlock(this.getBlock(cell.x, cell.y, cell.z));
    if (!kind) refuse(`no kiln at ${cell.x},${cell.y},${cell.z}`);
    this.mustTouch(cell);
    const kilns = this.kilnsOfRealm();
    return {kilns, state: kilns.stateAt(cell), spec: KILN_SPECS[kind], key: kilns.key(cell)};
  }

  /**
   * Command (returns a Job). Puts `logs` logs into the kiln in a cell: a cold kiln needs the spec's logsToLight to light (fewer is refused), a lit one takes any. The logs are used up ("used", through the pack desk) and the kiln heats: the block shows
   * the fire from the next frame. Only logs extend the heat.
   * @param {{x: number, y: number, z: number}} cell @param {number} logs
   */
  feedKilnJob(cell, logs) {
    const check = () => {
      const k = this.kilnAtCell(cell);
      if (this.inv.count("#log") < logs) refuse(`has ${this.inv.count("#log")} logs, needs ${logs} for the kiln`);
      if (!canFeed(k.state, logs, k.spec)) refuse(`the kiln is cold: it needs ${k.spec.logsToLight} logs to light, not ${logs}`);
      return k;
    };
    check();
    return {verb: "use", at: cell, seconds: this.timeOf("use", KILN_FIRE.lightSeconds), finish: () => {
      const k = check();
      if (withPlace([this.inv], "used", () => this.inv.remove("#log", logs)) !== logs) refuse("the logs went missing from the pack");
      k.kilns.put(cell, feedKiln(k.state, logs, k.spec));
      return {what: "fed", logs};
    }};
  }

  /**
   * Command (returns a Job). Puts `loaves` loaves of wheat (3 each) in the tray of a HOT kiln. Refused when the kiln is cold or still heating, the tray is full or baking, or the pack holds too little wheat. The wheat stays in the pack
   * (and is his) until the loaves are taken out: then it is bread, or burnt_loaf when the batch burnt (takeLoavesJob).
   * @param {{x: number, y: number, z: number}} cell @param {number} loaves
   */
  loadKilnJob(cell, loaves) {
    const check = () => {
      const k = this.kilnAtCell(cell), mine = k.kilns.batches?.get(k.key), wheat = loaves * wheatPerLoaf();
      if (!canLoad(k.state, k.spec)) refuse(k.state.phase === "hot" ? "the tray is not open for loaves (baking or full)" : `the kiln is ${k.state.phase === "cold" ? "cold" : "still heating"}: cannot load loaves`);
      if (k.state.loaves + loaves > k.spec.capacity) refuse(`the tray holds ${k.spec.capacity} loaves, has ${k.state.loaves}`);
      if (mine && mine.who !== this) refuse("the loaves in the tray are another's");
      if (this.inv.count("wheat") < wheat) refuse(`needs ${wheat} wheat for ${loaves} loaves, has ${this.inv.count("wheat")}`);
      return k;
    };
    check();
    return {verb: "use", at: cell, seconds: this.timeOf("use", loaves * KILN_FIRE.doughSeconds), finish: () => { // each loaf is shaped and set on the tray by hand: the act lasts loaves * doughSeconds, and the kiln must still be hot when it ends (check)
      const k = check(), had = k.kilns.batches.get(k.key)?.n ?? 0;
      k.kilns.put(cell, loadKiln(k.state, loaves)); k.kilns.batches.set(k.key, {n: had + loaves, who: this});
      return {what: "loaded", loaves};
    }};
  }

  /** Command (returns a Job). Shuts the door on a loaded tray: the batch starts to bake. @param {{x: number, y: number, z: number}} cell */
  shutKilnJob(cell) {
    const check = () => { const k = this.kilnAtCell(cell); if (k.state.tray !== "loading" || !k.state.loaves) refuse("no loaves in the tray to bake"); return k; };
    check();
    return {verb: "use", at: cell, seconds: this.timeOf("use", KILN_FIRE.tendSeconds), finish: () => { const k = check(); k.kilns.put(cell, shutKiln(k.state, k.spec)); return {what: "shut"}; }};
  }

  /** Command (returns a Job). Stokes and turns the loaves: the time untended starts again. (The heat is only extended by logs: feedKilnJob.) @param {{x: number, y: number, z: number}} cell */
  tendKilnJob(cell) {
    return {verb: "use", at: cell, seconds: this.timeOf("use", KILN_FIRE.tendSeconds), finish: () => { const k = this.kilnAtCell(cell); k.kilns.put(cell, tendKiln(k.state)); return {what: "tended"}; }};
  }

  /**
   * Command (returns a Job). Takes his batch out: a done tray gives bread (his wheat is baked: 3 wheat make a loaf, booked as a craft), a burnt one gives burnt_loaf (the same wheat, booked as made). Refused while it still bakes or when the batch is another's.
   * @param {{x: number, y: number, z: number}} cell
   * @returns {object} a Job; its result is {out, n}
   */
  takeLoavesJob(cell) {
    const check = () => {
      const k = this.kilnAtCell(cell), batch = k.kilns.batches?.get(k.key);
      if (!batch) refuse("no batch of his in the kiln");
      if (batch.who !== this) refuse("the batch in the kiln is another's");
      const burnt = k.state.tray === "burnt" || (k.state.tray === "idle" && k.state.burnt > 0);
      if (!burnt && k.state.tray !== "done") refuse("the loaves are not done: the tray is " + k.state.tray);
      if (this.inv.count("wheat") < batch.n * wheatPerLoaf()) refuse("the wheat of the batch is no longer in his pack");
      return {k, batch, burnt};
    };
    check();
    return {verb: "use", at: cell, seconds: this.timeOf("use", KILN_FIRE.tendSeconds), finish: () => {
      const {k, batch, burnt} = check(), r = breadRecipeOf(), made = {...r, in: [["wheat", batch.n * wheatPerLoaf()]], n: batch.n * r.n, ...(burnt ? {out: "burnt_loaf"} : {})};
      if (this.inv.tap && !this.inv.craftFits(made)) refuse(`${made.out} has no room in the pack`);
      const left = withPlace([this.inv], {make: made}, () => this.inv.craft(made));
      if (left > 0) this.realm.drops.spawn(newStack(ITEM[made.out], left), [this.body.x, this.body.y + 1, this.body.z]);
      const [after] = takeLoaves(k.state); k.kilns.put(cell, {...after, burnt: 0}); k.kilns.batches.delete(k.key);
      return {out: made.out, n: made.n};
    }};
  }

  /** Query. The words for the card about the kiln in a cell (kilnheat.js kilnWords), or null. @param {{x: number, y: number, z: number}} cell */
  kilnSays(cell) { return kilnWords(this.kilnAtCell(cell).state); }

  /**
   * Query. How many items matching `spec` this body may TAKE from the container in a cell: what it holds of them, less what the world's rules keep from him (the pack desk's takeAllowance: the goods of another household in a house crate several households share).
   * A reader that plans a take from a crate (the tool, pick, torch and bake ladders) reads this and never the crate's whole stock. Refuses a block that is not a container (slotsAt).
   * @param {{x: number, y: number, z: number}} cell @param {string} spec - item key or "#tag" @returns {number}
   * @example actor.countAt({x: 2, y: 40, z: 5}, "plank") // 3 of the 7 planks in a crate two households share: the other 4 are not his
   */
  countAt(cell, spec) { return this.takeAllowance?.(cell, spec, this.slotsAt(cell)) ?? inventoryOver(this.slotsAt(cell)).count(spec); }

  /** Query. The slots of the container in a cell: the realm's (the game makes a generated crate's loot on first look), else the one it holds. Refuses a block that is not a container. */
  slotsAt(cell) {
    const id = this.getBlock(cell.x, cell.y, cell.z);
    if (id <= 0 || !blocks[id].container) refuse(`${id > 0 ? blocks[id].name : "nothing"} at ${cell.x},${cell.y},${cell.z} is not a container`);
    const key = `${cell.x},${cell.y},${cell.z}`, slots = this.realm.crateSlots?.(cell.x, cell.y, cell.z) ?? this.realm.containers.get(key);
    if (slots) return slots;
    const fresh = Array(CONTAINER_SLOTS).fill(null); // a container nobody has opened is empty here (the game's crates generate loot: realm.crateSlots)
    this.realm.containers.set(key, fresh);
    return fresh;
  }

  /**
   * Command (returns a Job). Takes up to n items matching `spec` (key or "#tag") from a container into the pack.
   * @param {{x: number, y: number, z: number}} cell @param {string} spec @param {number} n
   */
  takeJob(cell, spec, n) { return this.carry(cell, spec, n, "take"); }

  /** Command (returns a Job). Puts up to n items matching `spec` from the pack into a container. */
  putJob(cell, spec, n) { return this.carry(cell, spec, n, "put"); }

  /**
   * Command. Says whether a person is within the player's reach and in view; refuses when not (a hand-over is two people standing together).
   * @param {{body: object, name?: string}} person
   */
  mustReachPerson(person) {
    if (person === this) refuse("cannot hand things to itself");
    const eye = eyeOf(this.body), at = [person.body.x, person.body.y + PERSON_CENTRE, person.body.z], d = distance(eye, at);
    if (d > REACH.survival) refuse(`${personName(person)} is out of reach (${d.toFixed(1)} blocks, reach ${REACH.survival})`);
    if (blockedBetween(this.getBlock, eye, at)) refuse(`cannot see ${personName(person)}: a block is in the way`);
  }

  /**
   * Command (returns a Job). Hands up to n items matching `spec` (key or "#tag") from its pack to a person within reach: the person's pack gets them (what does not fit stays here; none fits:
   * refused). Only who HOLDS the items changes; the event is told to the realm (`hooks.handed`) with both names, and who owns what is nobody's business here (the same verb serves a gift,
   * a loan, a theft: the beliefs about it live elsewhere).
   *
   * @param {{inv: Inventory, body: object, name?: string}} to - another Actor, or `playerPerson(g)` (actor/stall.js)
   * @param {string} spec @param {number} n
   */
  giveJob(to, spec, n) {
    const check = () => { this.mustReachPerson(to); if (!this.inv.count(spec)) refuse(`has no ${spec} to give`); };
    check();
    this.holdSpec(spec); // the goods are in the hand while they are handed over
    return {verb: "give", at: to, seconds: this.timeOf("give", CARRY_SECONDS), finish: () => {
      check();
      const moved = withPlace([this.inv, to.inv], {give: [this.inv, to.inv]}, () => moveItems(this.inv, to.inv, spec, n)); // the pack desk reads the pair: from this pack to that one
      if (!moved) refuse(`${personName(to)} has no room for ${spec}`);
      this.handed(to, [{spec, n: moved}], []);
      return {moved};
    }};
  }

  /**
   * Command (returns a Job). Sells to a person within reach: the buyer's pack pays `offer.give` and gets `offer.get` (the game's offer shape, seen from the buyer), here the seller's pack
   * gives the goods and gets the payment. All or nothing: refused with the reason when the buyer cannot pay or has no room, or this pack lacks the goods or room for the payment.
   * Both sides' goods leave first and arrive after, so a full pack that sells a stack may take the payment into its slot.
   *
   * @param {{inv: Inventory, body: object, name?: string}} buyer
   * @param {{give: [string, number], get: [string, number]}} offer - e.g. {give: ["copper_coin", 12], get: ["wheat", 4]}
   */
  tradeJob(buyer, offer) {
    const check = () => {
      this.mustReachPerson(buyer);
      const why = buyerProblem(buyer.inv, offer);
      if (why) refuse(`${personName(buyer)} ${why}`);
      const mine = sellerProblem(this.inv, offer);
      if (mine) refuse(`${personName(this)} ${mine}`);
    };
    check();
    this.holdSpec(offer.get[0]); // the goods are in the hand while they are handed over
    return {verb: "trade", at: buyer, seconds: this.timeOf("trade", 2 * CARRY_SECONDS), finish: () => {
      check();
      const [giveKey, giveN] = offer.give, [getKey, getN] = offer.get;
      const goods = takeStacks(this.inv, getKey, getN), pay = takeStacks(buyer.inv, giveKey, giveN);
      if (putStacks(buyer.inv, goods) || putStacks(this.inv, pay)) throw new Error("trade: a pack lost room between the check and the hand-over"); // checked above: cannot happen
      this.handed(buyer, [{spec: getKey, n: getN}], [{spec: giveKey, n: giveN}]);
      return {sold: {key: getKey, n: getN}, paid: {key: giveKey, n: giveN}};
    }};
  }

  /** Command. Tells the realm that items changed hands: `{from, to, fromName, toName, gave, got}` (gave: what this pack gave, got: what it got back), and the game's trade sound. */
  handed(to, gave, got) {
    this.realm.hooks?.handed?.({from: this, to, fromName: personName(this), toName: personName(to), gave, got});
    this.fx("give", this.body.x, this.body.y, this.body.z);
  }

  carry(cell, spec, n, verb) {
    const check = () => {
      this.mustTouch(cell);
      const chest = inventoryOver(this.slotsAt(cell)), [from, to] = verb === "take" ? [chest, this.inv] : [this.inv, chest];
      if (!from.count(spec)) refuse(`no ${spec} to ${verb}`);
      const allowed = verb === "take" ? this.takeAllowance?.(cell, spec, this.slotsAt(cell)) ?? Infinity : Infinity; // set by the pack desk: a house crate shared by several households holds other households' goods, which are not his to take
      if (allowed < 1) refuse(`the ${spec} in that crate is not his`);
      if (verb === "put" && this.mustWait?.(cell)) refuse(`waits to be counted in before he stores ${spec}`); // set by the pack desk (mustWaitForMark): the sim has not marked him near yet and would refuse the put
      return {from, to, allowed};
    };
    check();
    return {verb, at: cell, seconds: this.timeOf(verb, CARRY_SECONDS), finish: () => {
      const {from, to, allowed} = check(), place = this.crateOf?.(cell, verb), moved = withPlace([this.inv], place, () => moveItems(from, to, spec, Math.min(n, allowed))); // crateOf (set by the pack desk): where the crate is for the sim, e.g. "store" for the person's own house crate
      if (!moved) refuse(`no room to ${verb} ${spec}`);
      return {moved};
    }};
  }

  /**
   * Command (returns a Job). Eats the food in hand: one item is used up and the hunger bar fills by its hunger points. Refuses when not hungry, as the player is.
   * (A villager's hunger is this plain number, not the player's saturation model: not approved by owner.)
   */
  eatJob() {
    const check = () => {
      const held = this.held;
      if (!held || held.kind !== "food") refuse(`holds ${held?.name ?? "nothing"}, not food`);
      if (this.hunger >= HUNGER_FULL) refuse("is not hungry");
      return held;
    };
    check();
    return {verb: "eat", seconds: this.timeOf("eat", ACTION_SECONDS), finish: () => {
      const held = check();
      this.hunger = Math.min(HUNGER_MAX, this.hunger + held.hunger);
      this.spend();
      if (held.leaves) this.inv.slots[this.inv.selected] ??= {id: ITEM[held.leaves], n: 1}; // a pail of milk leaves its pail
      this.fx("eat", this.body.x, this.body.y, this.body.z, {key: held.key});
      return {fed: held.hunger};
    }};
  }

  /* ---------- creatures ---------- */

  /**
   * Query. Refuses unless the creature is alive, within the hand's reach (the player's: the block reach shortened to the held item's, a bare hand 3 blocks, to the nearest
   * point of its body) and in sight (no solid block between the eye and that point).
   *
   * @param {object} mob - a creature of the realm's `mobs` (body {x, y, z, w, h}, health)
   */
  mustTouchMob(mob, carcass = false) {
    const name = mobName(mob);
    if (!mob?.body || mob.removed || (mob.health <= 0 && !carcass)) refuse(`${name} is not there to touch`);
    const eye = eyeOf(this.body), point = nearestPointOnBody(mob.body, eye), reach = mobReachOf(REACH.survival, this.held), d = distance(eye, point);
    if (d > reach) refuse(`${name} is out of reach (${d.toFixed(1)} blocks, reach ${reach})`);
    if (blockedBetween(this.getBlock, eye, point)) refuse(`cannot see ${name}: a block is in the way`);
  }

  /** Query. Refuses when the realm spares this creature (`realm.spares(mob)` gives the reason, or null): the Frontier's residents, whom the player's click does not strike either. */
  mustNotSpare(mob) {
    const spared = this.realm.spares?.(mob);
    if (spared) refuse(spared);
  }

  /**
   * Command (returns a Job). One swing at a creature with what is in hand, as the player's left click: the damage of the held item (a bare fist if none), through the realm's own
   * `mobs.hurt` (the creature's hurt path: knockback, cry, drops at its feet on death), the player's swing time (the item's cooldown), the player's sounds, and the tool wears.
   * Repeat it until the creature is gone. A realm may name creatures it spares (`realm.spares(mob)` -> reason or null): those are refused.
   *
   * @param {object} mob
   * @param {string} [key] - item to strike with (taken in hand first)
   */
  attackJob(mob, key) {
    if (key) this.hold(key);
    const regrip = this.grip();
    const check = () => {
      regrip();
      if (!this.realm.mobs) refuse("there are no creatures in this realm");
      this.mustNotSpare(mob);
      this.mustTouchMob(mob);
    };
    check();
    return {verb: "attack", at: mob, seconds: this.timeOf("attack", swingCooldown(this.held)), finish: () => {
      check();
      const held = this.held;
      mob.byPerson = true; // a person's kill of game lies as a carcass to be butchered (carcass.js)
      const died = this.realm.mobs.hurt(mob, swingDamage(held), this.body.x, this.body.z);
      this.fx("strike", mob.body.x, mob.body.y + 0.5, mob.body.z, {weapon: held?.kind === "weapon"});
      if (wearsOnStrike(held) && this.wear()) this.fx("break_tool", this.body.x, this.body.y, this.body.z);
      return {what: "struck", died};
    }};
  }

  /**
   * Command (returns a Job). Butchers a carcass (carcass.js: game a person killed lies where it fell) on the spot with the hands: a timed act, then the goods it carried fall at its place (mobs.butcher),
   * where they are picked up as any drop. The player's own kills drop at once and need no butchering.
   *
   * @param {object} mob - a creature with a `carcass`
   */
  butcherJob(mob) {
    const check = () => {
      if (!this.realm.mobs?.butcher) refuse("there are no carcasses in this realm");
      if (!mob.carcass) refuse(`${mobName(mob)} is not a carcass`);
      this.mustTouchMob(mob, true);
    };
    check();
    return {verb: "butcher", at: mob, seconds: this.timeOf("butcher", BUTCHER_SECONDS), finish: () => {
      check();
      this.realm.mobs.butcher(mob, [this.body.x, this.body.y, this.body.z]); // the goods fall at his feet: he holds what he cuts off
      return {what: "butchered"};
    }};
  }

  /**
   * Command (returns a Job). The player's right click on a creature with an item in hand (a bird fed wheat, a sheep sheared, a cow milked...): the farm's own `use`, so the same rules
   * and numbers run; what the code spends comes out of THIS pack (holder.js). Refused when the hand does nothing there, and when the farm only said why not and nothing changed
   * (a full bird: the words are the reason).
   *
   * @param {object} mob
   * @param {string} [key] - item to use (taken in hand first); none: the hand in use as it is
   */
  useOnMobJob(mob, key) {
    if (key) this.hold(key);
    const regrip = this.grip();
    const check = () => {
      regrip();
      if (!this.realm.farm) refuse("there is no farm work in this realm");
      this.mustTouchMob(mob);
    };
    check();
    const mark = () => JSON.stringify([this.packCounts(), this.realm.drops.list.reduce((sum, d) => sum + d.stack.n, 0)]); // what a use changes: the pack, or goods lying on the ground (a shearing)
    return {verb: "useOnMob", at: mob, seconds: this.timeOf("useOnMob", ACTION_SECONDS), finish: () => {
      check();
      const held = this.held, before = mark();
      const {result: used, said} = this.realm.asHolder(this, () => this.realm.farm.use(mob, held ?? undefined, false));
      if (!used) refuse(`${held?.name ?? "an empty hand"} does nothing on ${mobName(mob)}`);
      if (mark() === before && said.length) refuse(said.join("; "));
      return {what: "used", said};
    }};
  }

  /**
   * Command (returns a Job). Draws a bow and looses an arrow at a target, as the player does with the bow's own numbers (weapons/bows.js, military/data.js): the arrow is aimed so that
   * it falls onto the target (its drop worked out, the player's aim), then the bow's spread for a shooter standing still is applied; it starts at the muzzle, and from there it flies
   * and hits with the player's flight and blow (actor/arrows.js). No sight line is required, and no lead is given to a moving target: the player's arrow is the same. The draw takes
   * the bow's nock time (or its cooldown if longer); the arrow leaves the pack when it is loosed, the bow wears by one, the actor turns to the target.
   * The arrow lands as a real drop (arrows.js). Only bows nocked arrow by arrow with a plain arrow are done: magazine crossbows and fire, blast, shock and frost arrows are refused.
   *
   * @param {object|number[]|{x: number, y: number, z: number}} target - a creature, a point [x, y, z], or a cell
   * @param {string} [bowKey] - the bow (hunting_bow, longbow, heavy_crossbow), taken in hand first
   */
  shootJob(target, bowKey) {
    if (bowKey) this.hold(bowKey);
    const regrip = this.grip();
    const plan = () => {
      regrip();
      const held = this.held, gun = held?.gun ? GUNS[held.gun] : null;
      if (gun?.proj?.kind !== "arrow") refuse(`holds ${held?.name ?? "nothing"}, not a bow`);
      if (!gun.shell) refuse(`${held.name} takes a magazine of arrows: only bows nocked arrow by arrow are done`);
      if (!this.realm.arrows) refuse("there is no flight of arrows in this realm");
      const key = ammoOrder(gun, PLAIN_ARROW).find(k => this.inv.count(k) > 0);
      if (!key) refuse(`has no arrow for ${held.name}`);
      const ammo = AMMO[key], effect = ARROW_EFFECTS.find(e => ammo[e]);
      if (effect) refuse(`${ammo.name} (${effect}) do what the player's do only for the player: the villager's bow looses plain arrows`);
      if (target?.body) this.mustNotSpare(target); // a creature the realm spares is not shot at either
      const at = aimPointOf(target), range = distance(eyeOf(this.body), at);
      if (range > gun.range) refuse(`the target is out of range of ${held.name} (${range.toFixed(0)} blocks, range ${gun.range})`);
      return {gun, key, ammo, at};
    };
    const {gun} = plan();
    return {verb: "shoot", at: target, seconds: this.timeOf("shoot", Math.max(reloadTime(gun, 1), gun.cooldown), `shoot:${this.held.key}`), finish: () => {
      const {gun, key, ammo, at} = plan(), eye = eyeOf(this.body), toward = at.map((v, i) => v - eye[i]), look = viewOf(toward);
      const muzzle = muzzleAt(eye, toward.map(v => v / Math.hypot(...toward)), viewAxes(look.yaw, look.pitch), MUZZLE, 0);
      const dir = shotDirection(gun, ammo, muzzle, at, this.realm.rng() * 2 - 1, this.realm.rng() * 2 - 1);
      this.yaw = look.yaw;
      this.inv.remove(key, 1);
      if (this.wear()) this.fx("break_tool", this.body.x, this.body.y, this.body.z);
      this.realm.arrows.launch({key, gun, ammo, muzzle, dir, by: this});
      this.fx("shoot", muzzle[0], muzzle[1], muzzle[2], {sfx: gun.sfx});
      return {what: "loosed", arrow: key};
    }};
  }

  /* ---------- the verbs in one call: do it now, say what happened ---------- */

  /** Query. How many of an item (key or "#tag") the pack holds. @param {string} spec */
  count(spec) { return this.inv.count(spec); }

  /** Query. Whether the pack holds any of an item (key or "#tag"). @param {string} spec */
  has(spec) { return this.inv.count(spec) > 0; }

  /** Query. The pack as {item key: count}. */
  packCounts() {
    const out = {};
    for (const s of this.inv.slots) if (s) out[items[s.id].key] = (out[items[s.id].key] ?? 0) + s.n;
    return out;
  }

  /** Query. Seconds the player would take to break the block at [x, y, z] (or {x, y, z}) with what is in hand (times BREAK_SLOWDOWN). Refuses a cell with nothing breakable. */
  digSeconds(x, y, z) {
    const cell = toCell(x, y, z), id = this.getBlock(cell.x, cell.y, cell.z);
    if (id <= 0 || blocks[id].hardness < 0) refuse(`nothing breakable at ${cell.x},${cell.y},${cell.z}`);
    return breakTime(blocks[id], this.held).time * BREAK_SLOWDOWN;
  }

  /**
   * Command. Runs a verb's job at once and reports what happened as a record: {ok: true, verb, seconds, consumed, produced, blocksPlaced, blocksBroken, ...} or
   * {ok: false, why} when the verb is refused (the reason is a sentence: the caller must look at `ok`; nothing is hidden). `consumed` and `produced` are the
   * pack's change in items by key. Anything that is not a refusal (a bug) is thrown.
   *
   * @param {() => {verb: string, seconds: number, result: object}} run
   */
  report(run) {
    const before = this.packCounts();
    try {
      const {verb, seconds, result} = run();
      const after = this.packCounts(), diff = (a, b) => Object.fromEntries(Object.keys({...a, ...b}).map(k => [k, (b[k] ?? 0) - (a[k] ?? 0)]).filter(([, d]) => d > 0));
      return {blocksPlaced: [], blocksBroken: [], ...result, ok: true, verb, seconds, consumed: diff(after, before), produced: diff(before, after), item: Object.keys(result?.dropped ?? {})[0]};
    } catch (e) {
      if (!(e instanceof ActorRefusal)) throw e;
      return {ok: false, why: e.message, seconds: 0, consumed: {}, produced: {}, blocksPlaced: [], blocksBroken: []};
    }
  }

  /** Command. Breaks the block at [x, y, z] (or {x, y, z}) now. See `breakJob` and `report`. `item` is the item key that dropped. */
  breakBlock(cell) { return this.report(() => this.runNow(this.breakJob(toCell(cell)))); }

  /** Command. Places the block item `key` (or the held one) at [x, y, z] now. See `placeJob`. */
  placeBlock(cell, key, opts) { return this.report(() => this.runNow(this.placeJob(toCell(cell), key, opts))); }

  /** Command. Uses the held item (or `key`) on the block at [x, y, z] now. See `useJob`. */
  useItem(cell, key) { return this.report(() => this.runNow(this.useJob(toCell(cell), key))); }

  /** Command. Hands items to a person within reach now. See `giveJob`. */
  give(to, spec, n) { return this.report(() => this.runNow(this.giveJob(to, spec, n))); }

  /** Command. Sells to a person within reach now. See `tradeJob`. */
  trade(buyer, offer) { return this.report(() => this.runNow(this.tradeJob(buyer, offer))); }

  /** Command. Drops up to n items matching `spec` at its feet now (a ground pile). See `dropJob`. */
  drop(spec, n) { return this.report(() => this.runNow(this.dropJob(spec, n))); }

  /** Command. Casts at the water block at [x, y, z] and reels in the catch, now (the job's seconds say how long it would take). See `fishJob`. */
  fish(cell, key) { return this.report(() => this.runNow(this.fishJob(toCell(cell), key))); }

  /** Command. Opens or closes the door or gate at [x, y, z] now. See `doorJob`. */
  door(cell, to) { return this.report(() => this.runNow(this.doorJob(toCell(cell), to))); }

  /** Command. Pours the pail in hand (or `key`) so the liquid lands at [x, y, z] now. See `pourJob`. */
  pour(cell, key) { return this.report(() => this.runNow(this.pourJob(toCell(cell), key))); }

  /** Command. Scoops the water or lava block at [x, y, z] into the empty pail now. See `scoopJob`. */
  scoop(cell) { return this.report(() => this.runNow(this.scoopJob(toCell(cell)))); }

  /** Command. Picks up the drops at its feet now. `produced` says what went into the pack. */
  pickUp() { return this.report(() => ({verb: "pickUp", seconds: 0, result: {got: this.collect()}})); }

  /** Command. Crafts a recipe (or the item key) now. See `craftJob`. */
  craft(recipe) { return this.report(() => this.runNow(this.craftJob(recipe))); }

  /** Command. Smelts an item key now. See `smeltJob`. */
  smelt(outKey) { return this.report(() => this.runNow(this.smeltJob(outKey))); }

  /** Command. Takes items from the container at [x, y, z] now. */
  take(cell, spec, n) { return this.report(() => this.runNow(this.takeJob(toCell(cell), spec, n))); }

  /** Command. Puts items into the container at [x, y, z] now. */
  put(cell, spec, n) { return this.report(() => this.runNow(this.putJob(toCell(cell), spec, n))); }

  /** Command. One swing at a creature now. See `attackJob`. `died` says whether the blow killed it. */
  attack(mob, key) { return this.report(() => this.runNow(this.attackJob(mob, key))); }

  /** Command. Draws the bow and looses an arrow at a target now. See `shootJob`. */
  shoot(target, bowKey) { return this.report(() => this.runNow(this.shootJob(target, bowKey))); }

  /** Command. Uses the held item (or `key`) on a creature now. See `useOnMobJob`. */
  useOnMob(mob, key) { return this.report(() => this.runNow(this.useOnMobJob(mob, key))); }

  /** Command. Eats the held food now. */
  eat() { return this.report(() => this.runNow(this.eatJob())); }
}

/**
 * Pure function. A cell as {x, y, z} from [x, y, z], {x, y, z} or three numbers.
 *
 * @example toCell([1, 2, 3]) // {x: 1, y: 2, z: 3}
 * @example toCell(1, 2, 3) // {x: 1, y: 2, z: 3}
 * @example toCell({x: 1, y: 2, z: 3}) // {x: 1, y: 2, z: 3}
 */
export const toCell = (a, b, c) => Array.isArray(a) ? {x: a[0], y: a[1], z: a[2]} : typeof a === "number" ? {x: a, y: b, z: c} : {x: a.x, y: a.y, z: a.z};
