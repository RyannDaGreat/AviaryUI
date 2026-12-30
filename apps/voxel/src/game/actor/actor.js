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
import {REACH, CONTAINER_SLOTS, breakTime, dropsOfBlock, leftBehind, spillSlots, stationsNear, resolvePlacement, commitPlacement, tillCell, sproutFor, waterPatch, canPlace, pourPail, scoopPail, doorFlips, fellsOnBreak} from "../blockwork.js";
import {CAST_RANGE, FLIGHT_SECONDS, WATER_TOP, waitSeconds, pickCatch} from "../gaps/fishing/rules.js";
import {PICKUP_RADIUS, throwOf} from "../droplist.js";
import {eyeOf, centreOf, distance, blockedBetween, nearestPoint} from "./reach.js";
import {moveItems} from "./carry.js";

/** Times the player's time an actor takes to break a block (1: the same; the stated way to make villagers slower than a player). Not approved by owner. */
export const BREAK_SLOWDOWN = 1;
/** Seconds a swing takes: till, plant, water (the player's swing cooldown, interact.js). */
export const ACTION_SECONDS = 0.4;
/** Where in its cell (0 bottom, 1 top) a click lands when an actor aims at the lower or the upper half of a side face (the player's raycast gives any height; stairs and slabs read only which half). */
const LOWER_CLICK = 0.25, UPPER_CLICK = 0.75;
/** Seconds to place a block (the player's place repeat, interact.js PLACE_REPEAT). */
export const PLACE_SECONDS = 0.25;
/** Seconds a craft takes at skill 0 (the player's takes none: that is the stated difference). Divided by 1 + the crafting skill. Not approved by owner. */
export const CRAFT_SECONDS = 4;
/** Seconds to take or put a stack in a container. Not approved by owner. */
export const CARRY_SECONDS = 0.5;
/** Seconds after a pour before the liquid is first simulated (the player's, interact.js usePail). */
export const POUR_SETTLE = 0.1;
/** Seconds an actor takes to see a bite and reel in (a player has the bite window, BITE_WINDOW 1.4 s, to click). Not approved by owner. */
export const REEL_REACTION = 0.5;
/** Hunger (of 20, the player's bar) that refuses more food, as the player's does (interact.js eat). */
export const HUNGER_FULL = 19.5, HUNGER_MAX = 20;
/** The Frontier's ore sense: a miner finds ore this much more likely than blind chance (a share: 0.15 is 15 % more). A sixth sense, slight, so the simulation does not grind. Not approved by owner. */
export const ORE_SENSE = 0.15;

/** A verb the player could not do either: the reason is the message. */
export class ActorRefusal extends Error {}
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
   * @param {Record<string, number>} [o.skills] - skill levels, 0 up (crafting)
   * @param {number} [o.yaw] - which way it faces, radians (stairs and torches follow it)
   */
  constructor({realm, body, inventory = new Inventory(), skills = {}, yaw = 0, hunger = HUNGER_MAX}) {
    this.realm = realm; this.body = body; this.inv = inventory; this.skills = skills; this.yaw = yaw; this.hunger = hunger;
    this.job = null;
    /** What the last cut that severed a tree said ({logs, leaves, seconds}): the seconds the tree takes to land before its logs lie as drops. */
    this.lastFelled = null;
  }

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

  /** Command. Starts a job. Refuses when another is under way. @param {{verb: string, seconds: number, finish: Function}} job */
  begin(job) {
    if (this.job) refuse(`is busy (${this.job.verb})`);
    this.job = {...job, left: job.seconds};
  }

  /**
   * Command. Advances the job under way by dt seconds; when its time is up its effect lands.
   * @returns {{verb: string, result: any}|null} the finished job, or null
   */
  update(dt) {
    if (!this.job) return null;
    this.job.left -= dt;
    if (this.job.left > 0) return null;
    const {verb, finish} = this.job;
    this.job = null;
    return {verb, result: finish()};
  }

  /** Command. Begins a job and finishes it at once (a headless run). @returns {{verb: string, seconds: number, result: any}} the time it would have taken, and what it gave */
  runNow(job) {
    this.begin(job);
    const {verb, seconds} = this.job;
    this.job = null;
    return {verb, seconds, result: job.finish()};
  }

  /* ---------- touching the world ---------- */

  /** Query. Refuses unless the cell (an aimed block) is within reach and in sight: the player's REACH.survival from the eye, and no solid block between. */
  mustTouch(cell, except = []) {
    const eye = eyeOf(this.body), point = nearestPoint(cell, eye);
    if (distance(eye, point) > REACH.survival) refuse(`cannot reach ${cell.x},${cell.y},${cell.z} (${distance(eye, point).toFixed(1)} blocks, reach ${REACH.survival})`);
    if (blockedBetween(this.getBlock, eye, point, [cell, ...except])) refuse(`cannot see ${cell.x},${cell.y},${cell.z}: a block is in the way`);
  }

  /** The block reader of the realm. */
  getBlock = (x, y, z) => this.realm.world.getBlock(x, y, z);

  /** Query. Whether a body overlaps a box: any body of the realm (the actor's own included). */
  occupied = box => this.realm.bodies().some(b => overlaps(b, box));

  /** Command. Tells the realm something happened here (a sound, chips), if it listens. */
  fx(name, x, y, z, extra = {}) { this.realm.fx?.({name, x, y, z, ...extra}); }

  /** Command. Wears the held tool by one use; true when it broke. */
  wear() { return this.inv.wear(this.inv.selected, 1); }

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
    const {time} = check();
    return {verb: "break", seconds: time * BREAK_SLOWDOWN, finish: () => {
      const {id, def, harvest} = check(), {x, y, z} = cell, key = `${x},${y},${z}`;
      if (def.container) {
        spillSlots(this.realm.drops, this.slotsAt(cell), x, y, z);
        this.realm.containers.set(key, Array(CONTAINER_SLOTS).fill(null));
      }
      this.realm.hooks?.broke?.(def, x, y, z, harvest);
      const dropped = {};
      for (const d of dropsOfBlock(def, harvest, this.realm.rng)) { this.realm.drops.spawn(newStack(ITEM[d.key], d.n), [x + 0.5, y + d.dy, z + 0.5]); dropped[d.key] = (dropped[d.key] ?? 0) + d.n; }
      this.realm.sim.set(x, y, z, leftBehind(def, harvest));
      this.fx("break", x, y, z, {id});
      // a log cut with an axe may sever its tree (nature/fellrun.js, the player's rule fellsOnBreak): the tree tips for `seconds` and then lies as real drops, to be picked up
      const felled = fellsOnBreak(def, this.held) ? (this.realm.felling ? this.realm.felling.cut(x, y, z, [this.body.x, this.body.z], {drops: true}) : {why: "no felling system in this realm"}) : null;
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
      if (kindKey) return this.resolveConstruct(kindKey, cell);
      let problem = `nothing to place ${def.name} against at ${cell.x},${cell.y},${cell.z}`;
      for (const hit of this.facesFor(cell)) for (const aim of this.aimsAt(hit, wanted !== undefined)) {
        const p = resolvePlacement(held, aim.hit, aim.yaw, this.realm.world, this.occupied);
        if (p.problem) { problem = p.problem; continue; }
        if (p.x !== cell.x || p.y !== cell.y || p.z !== cell.z) continue; // this face puts it elsewhere
        if (wanted !== undefined && p.id !== wanted) { problem = `no aim from here places ${blocks[wanted].name} (the nearest gives ${blocks[p.id].name})`; continue; }
        try { this.mustTouch(hit, [cell]); } catch (e) { if (!(e instanceof ActorRefusal)) throw e; problem = e.message; break; } // not this face: another may be in reach
        return {...p, yaw: aim.yaw, aim: aim.hit}; // the click, for whoever wants to compare it with the player's
      }
      return refuse(problem);
    };
    resolve();
    return {verb: "place", seconds: PLACE_SECONDS, finish: () => {
      const p = resolve();
      if (p.construct) return this.commitConstruct(p);
      const done = commitPlacement(this.realm.sim, p);
      if (done.problem) refuse(done.problem);
      this.yaw = p.yaw; // it turned to face the way the click needed
      if (blocks[p.id].container) this.realm.containers.set(`${p.x},${p.y},${p.z}`, Array(CONTAINER_SLOTS).fill(null));
      this.fx("place", p.x, p.y, p.z, {id: p.id});
      this.spend();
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

  /** Query. Plans a multi-cell construct (a door, a gate) of a kind into a cell against a face, as the player's `place` does (the multiblock manager's `planFor`). Refuses with no doors in the realm or no free face. */
  resolveConstruct(kindKey, cell) {
    if (!this.realm.doors) refuse("cannot place a door or gate: this world has no multiblock manager");
    for (const t of this.facesFor(cell)) {
      const point = [t.x + 0.5 + t.nx * 0.5, t.z + 0.5 + t.nz * 0.5], plan = this.realm.doors.plan(kindKey, t, this.yaw, point);
      if (!plan || plan.cell.some((v, i) => v !== [cell.x, cell.y, cell.z][i])) continue;
      this.mustTouch(t, [cell]);
      return {construct: true, kindKey, plan, x: cell.x, y: cell.y, z: cell.z, id: plan.parts[0][3]};
    }
    return refuse(`no room for a ${kindKey} at ${cell.x},${cell.y},${cell.z}, or nothing to stand it against`);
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
    return {verb: "door", seconds: ACTION_SECONDS, finish: () => {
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
    const {held} = aim();
    const apply = {
      hoe: ({t}) => { if (!tillCell(this.realm.sim, this.getBlock, t)) refuse(`${blocks[t.id].name} cannot be tilled here (grass or dirt with open air above)`); if (this.wear()) this.fx("break_tool", t.x, t.y, t.z); this.fx("till", t.x, t.y, t.z); return {what: "tilled", blocksPlaced: [{x: t.x, y: t.y, z: t.z, id: ID.tilled}]}; },
      seed: ({t, held: h}) => { const sprout = sproutFor(h, this.getBlock, t); if (!sprout) refuse(`${h.name} needs crop soil with room above`); this.realm.sim.set(t.x, t.y + 1, t.z, sprout); this.spend(); this.fx("sow", t.x, t.y + 1, t.z); return {what: "planted", blocksPlaced: [{x: t.x, y: t.y + 1, z: t.z, id: sprout}]}; },
      can: ({t}) => { const patch = waterPatch(this.realm.sim, this.getBlock, t); if (!patch) refuse("the watering can needs crop soil"); this.fx("water", t.x, patch.soilY, t.z); return {what: `wetted ${patch.wetted}`, wetted: patch.wetted}; },
    }[held.tool === "hoe" ? "hoe" : held.crop ? "seed" : held.key === "watering_can" ? "can" : null];
    if (!apply) refuse(`does not know how to use ${held.name} on a block`);
    return {verb: "use", seconds: ACTION_SECONDS, finish: () => apply(aim())};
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
    const resolve = () => {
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
    return {verb: "pour", seconds: ACTION_SECONDS, finish: () => {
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
    const aim = () => {
      if (this.held.key !== "pail") refuse(`holds ${this.held.name}, not an empty pail`);
      const scoop = scoopPail({...cell, id: this.getBlock(cell.x, cell.y, cell.z)});
      if (!scoop) refuse(`no full block of water or lava at ${cell.x},${cell.y},${cell.z}`);
      this.mustTouch(cell);
      return scoop;
    };
    aim();
    return {verb: "scoop", seconds: ACTION_SECONDS, finish: () => {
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
    const check = () => {
      if (this.held?.key !== "fishing_rod") refuse(`holds ${this.held?.name ?? "nothing"}, not a fishing rod`);
      const id = this.getBlock(cell.x, cell.y, cell.z);
      if (id <= 0 || blocks[id].liquid !== "water") refuse(`no water at ${cell.x},${cell.y},${cell.z} to cast at`);
      const eye = eyeOf(this.body), at = [cell.x + 0.5, cell.y + WATER_TOP, cell.z + 0.5]; // the bobber lands on the surface
      if (distance(eye, at) > CAST_RANGE) refuse(`cannot cast to ${cell.x},${cell.y},${cell.z} (${distance(eye, at).toFixed(1)} blocks, cast range ${CAST_RANGE})`);
      if (blockedBetween(this.getBlock, eye, at, [cell])) refuse(`cannot see the water at ${cell.x},${cell.y},${cell.z}: a block is in the way`);
    };
    check();
    const baited = this.inv.count("bait") > 0, wait = waitSeconds(this.realm.rng(), baited);
    return {verb: "fish", seconds: FLIGHT_SECONDS + wait + REEL_REACTION, finish: () => {
      check();
      if (baited) this.inv.remove("bait", 1); // the bait was put on the hook at the cast
      const got = pickCatch(this.realm.rng(), this.realm.rng()), left = this.inv.add(ITEM[got.key], got.n);
      if (left) this.realm.drops.spawn(newStack(ITEM[got.key], left), [this.body.x, this.body.y + 1, this.body.z]);
      this.fx("fish", cell.x, cell.y, cell.z, {key: got.key});
      if (this.wear()) this.fx("break_tool", cell.x, cell.y, cell.z);
      return {what: `caught ${got.key}`, caught: got};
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
    return {verb: "drop", seconds: CARRY_SECONDS, finish: () => {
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
    for (const d of this.realm.drops.pickableAt(this.feet)) {
      const left = this.inv.add(d.stack.id, d.stack.n, d.stack.dur);
      if (left < d.stack.n) got.push({id: d.stack.id, n: d.stack.n - left});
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
      for (const [spec, n] of r.in) if (this.inv.count(spec) < n) refuse(`${r.out} needs ${n} ${spec}, has ${this.inv.count(spec)}`);
      return r;
    };
    const r = check();
    return {verb: "craft", seconds: CRAFT_SECONDS / (1 + (this.skills.crafting ?? 0)), finish: () => {
      const made = check(), left = this.inv.craft(made);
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

  carry(cell, spec, n, verb) {
    const check = () => {
      this.mustTouch(cell);
      const chest = inventoryOver(this.slotsAt(cell)), [from, to] = verb === "take" ? [chest, this.inv] : [this.inv, chest];
      if (!from.count(spec)) refuse(`no ${spec} to ${verb}`);
      return {from, to};
    };
    check();
    return {verb, seconds: CARRY_SECONDS, finish: () => {
      const {from, to} = check(), moved = moveItems(from, to, spec, n);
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
    return {verb: "eat", seconds: ACTION_SECONDS, finish: () => {
      const held = check();
      this.hunger = Math.min(HUNGER_MAX, this.hunger + held.hunger);
      this.spend();
      if (held.leaves) this.inv.slots[this.inv.selected] ??= {id: ITEM[held.leaves], n: 1}; // a pail of milk leaves its pail
      this.fx("eat", this.body.x, this.body.y, this.body.z, {key: held.key});
      return {fed: held.hunger};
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
