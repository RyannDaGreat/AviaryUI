/**
 * The daily life of the gnomes (gnomelife295; owner R199 "how do those gnomes go home from the cave, how do they eat", R200 "gnomes by themselves still have to live").
 * Rules and hours are in alive/daily.js (read its overview table first); this file walks gnomes through them:
 *
 *   night   a gnome goes to a bed (a cot or a multiblock bed near its home; else it lays a bedroll in a flat spot by its home), lies down, "zzz", and gets up
 *           at dawn. It wakes when the player comes within WAKE_RADIUS and lies down again WOKEN_SECONDS after the player has gone.
 *   meals   three a day. A gnome walks to a cook (a gnome whose trade is the pot, occupations/table.js `cook`) and queues, or helps itself at a stove or a campfire, or buys at a
 *           stall, or eats at the camp fire of its cave camp, or (a lone gnome) at its own little fire; it eats from a bowl, or from a ration in its pocket when there is no food.
 *   lone    a gnome with no village and no camp carries a kit (a bedroll and a cooking fire with a pot, alive/kit.js), sets it up where it works, packs it up when it moves on.
 *
 * The goal owner (alive/drives.js) decides which of these a gnome does: this file only sets the gnome's spots (`spots.bed`, `spots.meal`) and, for the goal that wins, steps it
 * (a walk, a lie, a bite). Cost: once a second `tick` looks at each gnome near the player (a few comparisons, and at most one world scan of a few hundred columns); per frame
 * `step` of a thinking gnome is a few comparisons, `update` runs the zzz and the steam of the few sleepers and cooks near the player. Gnomes farther than LIFE_RANGE are left alone.
 */
import {GOAL} from "./drives.js";
import {sleepWanted, mealDue, mealSerial, staggerOf, cookOnDuty, MEAL_WINDOW, EAT_SECONDS, LONE_EAT_SECONDS, COOK_SECONDS, WAKE_RADIUS, WOKEN_SECONDS, LIFE_WORDS} from "./daily.js";
import {newScan, stepScan, clusterBeds, bedStand, freeCells, headingTo, SCAN_CELL, SCAN_AGE} from "./lifefind.js";
import {Kits} from "./kit.js";
import {clearWalk} from "../occupations/find.js";
import {poseOf, applyPose} from "../occupations/poses.js";
import {ensureGear} from "../occupations/gear.js";
import {sell} from "../occupations/economy.js";
import {GO_TIMEOUT} from "../occupations/schedule.js";
import {hash3, seedToInt} from "../noise.js";

/** Gnomes farther than this from the player (blocks) are left to the creature manager's own wandering (it removes them at 72). */
export const LIFE_RANGE = 64;
/** How far (blocks) a gnome looks for a bed, a kitchen or a stall from its home. */
export const BED_REACH = 16, FOOD_REACH = 28;
/** Another gnome's home this close (blocks) makes a gnome part of a village or camp; with none it is a lone gnome. */
export const LONE_RADIUS = 24;
/** Seconds a gnome takes to climb into bed (and out), the height of the little hop over the bed's edge (blocks), and to lay or pack a bedroll. */
export const SETTLE_SECONDS = 0.9, HOP = 0.35, CAMP_SECONDS = 2.5;
/** A walking gnome has arrived this close (blocks) to its spot; a gnome this far from the player (blocks) that cannot reach its spot is put there, else it tries once more. */
const ARRIVE = 0.45, UNSEEN_DISTANCE = 12;
/** A gnome counts as new this long (s) after the life system first sees it: one that is new at night and out of the player's sight starts in its bed. */
const NEW_SECONDS = 3;
/** Walking speed of a gnome on its way, a share of its speed. */
const LIFE_PACE = 0.85;
/** The camp fire burns this many seconds after its last diner; a lone gnome packs its kit away when it has moved more than this far (blocks) from it. */
const FIRE_BURN_SECONDS = 30, CAMP_MOVE_DISTANCE = 18;
/** A diner waits for a bowl or a fire this long (s) before it eats the ration in its pocket, and a cook serves one bowl every SERVE_SECONDS. */
const PATIENCE = 40, SERVE_SECONDS = 2.5;
/** Two diners at a pot stand at least this far apart (blocks). */
const SLOT_GAP = 0.9;
/** Free cells for a bedroll or a fire are looked for this far (blocks) from the spot. */
const SPOT_REACH = 3;
/** The zzz: seconds between two, the little rising puff (colour, count, speed, size, life, gravity), the snore (volume, pitch) and how near the player must be (blocks) to see or hear them. */
const ZZZ_PERIOD = 2.6, ZZZ = [[0.78, 0.84, 1], 1, 0.12, 0.1, 2.4, -0.3], SNORE = {volume: 0.12, pitch: 0.55}, SNORE_PERIOD = 9, ZZZ_RANGE = 14;
/** The steam of a pot being stirred (colour, count, speed, size, life, gravity), every STEAM_PERIOD seconds. */
const STEAM = [[0.92, 0.92, 0.9], 3, 0.45, 0.1, 1.2, -1.5], STEAM_PERIOD = 1.4;
/** Seconds between two bites (a soft sound). */
const BITE_PERIOD = 3;
/** How much of the model's height lies along the bed, and the thickness of a lying gnome (blocks): the figure is turned a quarter turn about its feet, so it is slid back by half its height and lifted by half its thickness. */
const LIE_FRACTION = 0.5, LIE_THICKNESS = 0.16;

/** Pure function. The yaw that looks from (ax, az) toward (bx, bz) (yaw 0 faces -z). @example lookAt(0, 0, 0, -5) // 0 */
const lookAt = (ax, az, bx, bz) => Math.atan2(-(bx - ax), -(bz - az));
/** Pure function. Smooth step 0..1. @example ease(0.5) // 0.5 */
const ease = k => { const c = Math.min(1, Math.max(0, k)); return c * c * (3 - 2 * c); };

export class Life {
  /**
   * @param {object} g - the game (`mobs`, `world`, `renderer.scene`, `timeOfDay`, `player`, `particles`, `sound`)
   * @param {object} jobs - the occupations runtime (occupations/runtime.js): its cook kitchens and stalls
   * @param {(x: number, y: number, z: number) => number} lightAt - world light 0..1 (occupations/runtime.js lightAt)
   */
  constructor(g, jobs, lightAt) {
    this.g = g; this.jobs = jobs;
    this.kits = new Kits(g.renderer.scene, lightAt, g.particles);
    this.scans = new Map();     // cell key -> {scan, beds, done}
    this.scanning = null;       // the scan being read {key, scan}
    this.claims = new Map();    // bed key -> the gnome that sleeps there
    this.pots = new Map();      // pot key -> {kind, x, y, z, kit, lit, readyAt, cook, users, cells, lastUse}
    this.owned = new Map();     // gnome -> {roll, fire} kits it set up
    this.active = new Set();    // gnomes asleep or cooking: the ones `update` animates
    this.day = 0; this.lastTod = g.timeOfDay;
    this.stats = {snaps: 0, rations: 0, bowls: 0, slept: 0, packed: 0};
    this.zzzIn = 0; this.snoreIn = 0; this.steamIn = 0;
  }

  /* ------------------------------------------------------------------ who takes part */

  /** Query. Whether a mob lives a day: an ordinary gnome of a village, a camp, a shop or a post. Colony miners, hall staff, residents of the big structures, couriers, pets and puppets have their own routines, and so has a gnome that is singing (performers/runtime.js: its day waits for the song). */
  takesPart(m) {
    return m.kind === "gnome" && !m.removed && !m.colony && !m.staff && !m.resident && !m.puppet && !m.escort && !m.buddy && !m.owner && !m.friend && !m.role && !m.plan && !m.was && !m.performer;
  }

  /** Query. A shopkeeper at its counter does not walk off to bed or a meal (the player must find it where its stall is): it lies down beside its stall and eats where it stands. The people of a cave camp live in a few blocks: they walk to the camp's cot and fire. A soldier is a villager like the rest until a fight starts (alive/soldiers.js runs first and wakes it). */
  postBound(m) { return !!m.shop && !m.folk; }

  /** Command. The life record of a gnome (made when first seen): its delay, whether it is alone. */
  ensure(m) {
    if (m.life) return m.life;
    const h = hash3(seedToInt(m.spawnKey ?? `${Math.round(m.home[0])},${Math.round(m.home[1])}`), 8, 3, 0), now = this.g.mobs.time;
    return m.life = {state: "free", t0: now, off: staggerOf(h), lone: false, peersAt: -Infinity, bed: null, wantBed: false, wokenUntil: -Infinity, lie: 0, meal: null, ate: -1, carry: null, from: null, nextBite: 0, born: now, gear: false, stir: false};
  }

  /** Query. Whether a gnome has nobody: no other gnome's spawn point within LONE_RADIUS of its home (the spawn points are the villages and camps, loaded or not), and no loaded gnome without one. */
  isLone(m) {
    if (m.folk || m.shop) return false; // a camp's people and a shopkeeper are never alone: a camp or a stall is their place
    const [hx, hz] = m.home;
    for (const s of this.g.mobs.spawnPoints.values()) if (s.kind === "gnome" && s.key !== m.spawnKey && Math.hypot(s.x - hx, s.z - hz) <= LONE_RADIUS) return false;
    for (const o of this.g.mobs.list) if (o !== m && o.kind === "gnome" && !o.removed && !o.spawnKey && this.takesPart(o) && Math.hypot(o.home[0] - hx, o.home[1] - hz) <= LONE_RADIUS) return false;
    return true;
  }

  /* ------------------------------------------------------------------ once a second */

  /** Command. Once a second: the clock, the gnomes' wants (bed, meal), one world scan step, and the kits of gnomes that are gone. */
  tick() {
    const g = this.g, tod = g.timeOfDay, p = g.player.body, now = g.mobs.time;
    if (tod < this.lastTod - 0.5) this.day++; // the clock wrapped past sunrise
    this.lastTod = tod;
    for (const m of g.mobs.list) {
      if (!this.takesPart(m)) { if (m.life) this.release(m); continue; }
      if (Math.hypot(m.body.x - p.x, m.body.z - p.z) > LIFE_RANGE) continue;
      const L = this.ensure(m);
      if (now - L.peersAt > SCAN_AGE) { L.lone = this.isLone(m); L.peersAt = now; }
      L.wantBed = sleepWanted(tod, L.off, L.lone);
      if (L.wantBed) this.wantBed(m, L, now); else if (L.bed && L.state === "free") this.dropBed(m, L);
      this.wantMeal(m, L, tod, now);
      if (m.job) m.job.lone = L.lone; // a lone gnome keeps its trade all hours (occupations/runtime.js dutyOf)
      if (L.lone) this.moveOn(m, L);
    }
    this.scanStep();
    for (const [m, k] of this.owned) if (m.removed) { this.kits.remove(k.roll); this.kits.remove(k.fire); this.owned.delete(m); this.release(m); }
    for (const [key, pot] of this.pots) if (!pot.users.length && !pot.cook && now - pot.lastUse > FIRE_BURN_SECONDS) { if (pot.kit) { this.kits.remove(pot.kit); this.stats.packed++; } this.pots.delete(key); } // a fire burns out and its kit is packed; a stove or campfire block cools
    for (const m of this.active) if (m.removed) this.active.delete(m);
  }

  /** Command. A gnome leaves the life system (removed, or no longer takes part): its claims and kit go. */
  release(m) {
    const k = this.owned.get(m);
    if (k) { this.kits.remove(k.roll); this.kits.remove(k.fire); this.owned.delete(m); }
    for (const [key, who] of this.claims) if (who === m) this.claims.delete(key);
    for (const [key, pot] of this.pots) {
      pot.users = pot.users.filter(u => u !== m);
      if (pot.cook === m && !pot.users.length) { if (pot.kit) { this.kits.remove(pot.kit); pot.kit = null; } this.pots.delete(key); } // the one who lit a fire and is gone: the fire goes out and its kit is packed
    }
    this.active.delete(m);
    if (m.life) { m.spots.bed = null; m.spots.meal = null; m.life = null; }
  }

  /** Command. A lone gnome that has moved on (its work or its wandering is far from its kit) packs the kit away: the next night or meal sets it up where it is. */
  moveOn(m, L) {
    const k = this.owned.get(m);
    if (!k || L.state !== "free" || L.meal || L.bed) return;
    for (const key of ["roll", "fire"]) if (k[key] && Math.hypot(k[key].x - m.body.x, k[key].z - m.body.z) > CAMP_MOVE_DISTANCE) { this.kits.remove(k[key]); k[key] = null; this.stats.packed++; }
  }

  /* ------------------------------------------------------------------ the scan */

  /** Query. The done scan for a gnome's home, or null while it is read (one scan at a time; `scanStep` reads it). */
  scanFor(m) {
    const [hx, hz] = m.home, key = `${Math.floor(hx / SCAN_CELL)},${Math.floor(m.body.y)},${Math.floor(hz / SCAN_CELL)}`, now = this.g.mobs.time, have = this.scans.get(key);
    if (have && now - have.at < SCAN_AGE) return have.done ? have : null;
    if (!this.scanning && this.g.world.getBlock(Math.floor(hx), Math.floor(m.body.y), Math.floor(hz)) >= 0) this.scanning = {key, scan: newScan(hx, m.body.y, hz)};
    return have?.done ? have : null; // an old scan still serves while the new one is read
  }

  /** Command. Reads the next columns of the scan in progress; when done it keeps the beds (joined) and the kitchens. */
  scanStep() {
    const s = this.scanning;
    if (!s || !stepScan(s.scan, (x, y, z) => this.g.world.getBlock(x, y, z))) return;
    const cells = s.scan.cells;
    this.scans.set(s.key, {done: true, at: this.g.mobs.time, beds: clusterBeds(cells.filter(c => c.kind === "bed")), kitchens: cells.filter(c => c.kind === "kitchen")});
    this.scanning = null;
  }

  /* ------------------------------------------------------------------ bed */

  /** Command. A gnome that should sleep gets a bed (once its scan is read): a free bed near its home, else a bedroll in a flat spot. Sets `spots.bed`. */
  wantBed(m, L, now) {
    if (L.bed) { m.spots.bed = L.bed.stand; return; }
    const get = (x, y, z) => this.g.world.getBlock(x, y, z);
    let bed = null;
    if (!this.postBound(m)) {
      const scan = this.scanFor(m);
      if (!scan) return; // wanders until its home is read
      const [hx, hz] = m.home, jitter = bd => (hash3(seedToInt(m.spawnKey ?? "gnome"), Math.floor(bd.x), Math.floor(bd.z), 5) % 100) / 100;
      const beds = scan.beds.filter(bd => (!this.claims.get(bd.key) || this.claims.get(bd.key).removed || this.claims.get(bd.key) === m) && Math.hypot(bd.x - hx, bd.z - hz) <= BED_REACH).sort((a, b) => Math.hypot(a.x - hx, a.z - hz) + jitter(a) - Math.hypot(b.x - hx, b.z - hz) - jitter(b));
      for (const bd of beds) {
        const stand = bedStand(get, bd);
        if (!stand || (!clearWalk(get, m.body.x, m.body.z, stand.x, stand.z, stand.y) && Math.hypot(stand.x - m.body.x, stand.z - m.body.z) > 6)) continue;
        this.claims.set(bd.key, m);
        const yaw = bd.axis === "x" ? Math.PI / 2 : 0, head = (hash3(seedToInt(m.spawnKey ?? "gnome"), 1, 1, 1) & 1) * Math.PI;
        bed = {kind: "bed", key: bd.key, stand: [stand.x, stand.z], standY: stand.y, lie: [bd.x, bd.z], lieY: bd.y + bd.top, yaw: yaw + head};
        break;
      }
    }
    bed ??= this.rollBed(m, get);
    if (!bed) return;
    L.bed = bed; m.spots.bed = bed.stand;
    if (now - L.born < NEW_SECONDS && Math.hypot(this.g.player.body.x - m.body.x, this.g.player.body.z - m.body.z) > UNSEEN_DISTANCE) this.startAsleep(m, L, now); // it only just came into range, out of sight: it is already in bed (a gnome seen at the start of the night walks)
  }

  /** Query. A bed record on the ground: a flat free cell near the gnome's anchor (a lone gnome: where it works; else its home), or null when there is none. */
  rollBed(m, get) {
    const [ax, az] = this.anchorOf(m), taken = (x, z) => [...this.owned.values()].some(k => k.roll && Math.hypot(k.roll.x - x, k.roll.z - z) < 1);
    const cell = freeCells(get, ax, m.body.y, az, SPOT_REACH, taken)[0] ?? freeCells(get, m.body.x, m.body.y, m.body.z, SPOT_REACH, taken)[0];
    if (!cell) return null;
    return {kind: "roll", stand: [cell.x, cell.z], standY: cell.y, lie: [cell.x, cell.z], lieY: cell.y + 0.14, yaw: (hash3(seedToInt(m.spawnKey ?? "gnome"), cell.x * 2, cell.z * 2, 9) % 4) * Math.PI / 2, y: cell.y};
  }

  /** Query. Where a gnome's day happens: a lone gnome's workplace (its stand spot), else its home. */
  anchorOf(m) { return m.job?.place?.stand ?? m.home; }

  /** Command. The gnome does not want its bed any more: its claim and spot go. */
  dropBed(m, L) {
    for (const [key, who] of this.claims) if (who === m) this.claims.delete(key);
    L.bed = null; m.spots.bed = null;
  }

  /** Command. Puts a gnome straight into its bed, asleep (it was not on screen to walk there). */
  startAsleep(m, L, now) {
    const b = m.body, bed = L.bed;
    if (bed.kind === "roll") this.layRoll(m, L);
    Object.assign(b, {x: bed.lie[0], y: bed.lieY, z: bed.lie[1], vx: 0, vy: 0, vz: 0});
    m.yaw = bed.yaw; m.state = "sleep"; L.state = "asleep"; L.lie = 1; L.t0 = now; this.active.add(m); this.stats.slept++;
  }

  /** Command. Lays the gnome's bedroll on its spot (the kit appears; only one a gnome). */
  layRoll(m, L) {
    const k = this.owned.get(m) ?? {roll: null, fire: null}, bed = L.bed;
    this.owned.set(m, k);
    if (!k.roll) k.roll = this.kits.bedroll(bed.stand[0], bed.standY, bed.stand[1], bed.yaw + Math.PI);
  }

  /* ------------------------------------------------------------------ meals */

  /** Command. A gnome that may eat now and has not eaten this meal gets a place to eat. Sets `spots.meal`. A meal window that closes on a gnome still walking sends it to its pocket ration. */
  wantMeal(m, L, tod, now) {
    const cook = m.job?.occ === "cook", due = mealDue(tod, L.off, cook ? MEAL_WINDOW : 0), serial = due >= 0 ? mealSerial(this.day, due) : -1;
    if (L.meal && (due < 0 || mealSerial(this.day, due) !== L.meal.serial) && L.state !== "eat") { this.giveRation(m, L); return; } // the window closed
    if (L.meal || due < 0 || L.ate >= serial || L.wantBed || L.state === "asleep" || (cook && cookOnDuty(tod)) || m.job?.performer === "listener") return; // a listener at a performance (performers/runtime.js) stays for the song; a meal whose window closes meanwhile is missed, as one is by a gnome kept at its trade
    L.meal = {kind: "none", serial, due, since: now, pot: null};
    this.chooseFood(m, L);
  }

  /** Command. Where a gnome eats: a cook's kitchen, a kitchen it can help itself at, a stall with food, its camp's fire, a lone gnome's own fire, or the ration in its pocket. */
  chooseFood(m, L) {
    const meal = L.meal, b = m.body, [hx, hz] = m.home, near = (x, z) => Math.hypot(x - b.x, z - b.z) <= FOOD_REACH && Math.hypot(x - hx, z - hz) <= FOOD_REACH;
    if (this.postBound(m)) return this.giveRation(m, L);
    const cook = this.jobs.kitchens().filter(k => near(k.x, k.z)).sort((p, q) => Math.hypot(p.x - b.x, p.z - b.z) - Math.hypot(q.x - b.x, q.z - b.z))[0];
    if (cook && m.job?.place !== cook.place) return this.useCook(m, L, cook);
    const scan = this.scanFor(m), kitchen = scan?.kitchens.filter(c => near(c.x + 0.5, c.z + 0.5)).sort((p, q) => Math.hypot(p.x - b.x, p.z - b.z) - Math.hypot(q.x - b.x, q.z - b.z))[0];
    if (kitchen) return this.useKitchen(m, L, kitchen);
    const stall = this.jobs.stallList.filter(s => near(s.x, s.z) && (s.stall.stock.bread || s.stall.stock.fish)).sort((p, q) => Math.hypot(p.x - b.x, p.z - b.z) - Math.hypot(q.x - b.x, q.z - b.z))[0];
    if (stall) { meal.kind = "stall"; meal.stall = stall; m.spots.meal = [stall.x, stall.z]; return undefined; }
    if (m.folk || L.lone) return this.useFire(m, L);
    return this.giveRation(m, L);
  }

  /** Command. The gnome joins the queue of a cook's pot. */
  useCook(m, L, cook) {
    const pot = this.potOf(`cook:${cook.place.key}`, () => ({kind: "cook", x: cook.x, y: cook.place.y, z: cook.z, place: cook.place, block: [cook.place.x + 0.5, cook.place.z + 0.5], stand: cook.place.stand}));
    this.joinPot(m, L, pot);
  }

  /** Command. The gnome helps itself at a stove or campfire block: it stirs the pot, then eats. */
  useKitchen(m, L, c) {
    const pot = this.potOf(`block:${c.x},${c.y},${c.z}`, () => ({kind: "fire", x: c.x + 0.5, y: c.y, z: c.z + 0.5, kit: null, kitless: true, block: [c.x + 0.5, c.z + 0.5], stand: null}));
    this.joinPot(m, L, pot);
  }

  /** Command. The gnome goes to a camp fire kit: its camp's shared one (cave folk) or its own (a lone gnome), set up near where it works. */
  useFire(m, L) {
    const get = (x, y, z) => this.g.world.getBlock(x, y, z), id = m.folk ? `camp:${m.folk.id}` : `own:${m.spawnKey ?? m.id}`, [ax, az] = this.anchorOf(m);
    let pot = this.pots.get(id);
    if (!pot) {
      const cell = freeCells(get, m.folk ? m.home[0] : ax, m.body.y, m.folk ? m.home[1] : az, SPOT_REACH)[0];
      if (!cell) return this.giveRation(m, L);
      pot = this.potOf(id, () => ({kind: "fire", x: cell.x, y: cell.y, z: cell.z, kit: null, block: [cell.x, cell.z], stand: null}));
    }
    this.joinPot(m, L, pot);
  }

  /** Command. The pot with a key (made by `make` when new): the cells round it are worked out once. */
  potOf(key, make) {
    let pot = this.pots.get(key);
    if (pot) return pot;
    pot = {lit: false, readyAt: Infinity, cook: null, users: [], cells: [], lastUse: this.g.mobs.time, ...make()};
    const get = (x, y, z) => this.g.world.getBlock(x, y, z);
    pot.cells = freeCells(get, pot.x, pot.y, pot.z, 2).filter(c => Math.hypot(c.x - pot.x, c.z - pot.z) >= 0.9 && (!pot.stand || Math.hypot(c.x - pot.stand[0], c.z - pot.stand[1]) >= 1)).map(c => [c.x, c.z]); // cells round it, leaving the cook its own
    this.pots.set(key, pot);
    return pot;
  }

  /** Command. Adds a gnome to a pot's diners and gives it a place to stand: a free cell round the pot that it can walk to in a straight line (gnomes do not find paths round a stove), nearest first. With none, it eats its ration. */
  joinPot(m, L, pot) {
    const get = (x, y, z) => this.g.world.getBlock(x, y, z), b = m.body, y = Math.floor(b.y), taken = pot.users.filter(u => u !== m && u.life?.meal?.slot).map(u => u.life.meal.slot);
    const slot = pot.cells.filter(c => !taken.some(t => Math.hypot(t[0] - c[0], t[1] - c[1]) < SLOT_GAP) && (clearWalk(get, b.x, b.z, c[0], c[1], y) || Math.hypot(c[0] - b.x, c[1] - b.z) <= 1.5))
      .sort((p, q) => Math.hypot(p[0] - b.x, p[1] - b.z) - Math.hypot(q[0] - b.x, q[1] - b.z))[0];
    if (!slot) return this.giveRation(m, L);
    L.meal.kind = pot.kind; L.meal.pot = pot; L.meal.slot = slot;
    if (!pot.users.includes(m)) pot.users.push(m);
    m.spots.meal = slot;
    return undefined;
  }

  /** Command. The gnome eats the ration in its pocket where it stands (nothing to eat nearby, or the meal window is closing). */
  giveRation(m, L) {
    if (L.state === "eat" || L.meal.kind === "ration") return;
    const pot = L.meal.pot;
    if (pot) pot.users = pot.users.filter(u => u !== m);
    L.meal = {kind: "ration", serial: L.meal.serial, pot: null, since: this.g.mobs.time};
    this.stats.rations++;
    m.spots.meal = [m.body.x, m.body.z];
  }

  /* ------------------------------------------------------------------ one step of a gnome's day (per think) */

  /**
   * Command. One step of a gnome's day, called by the creature AI each time it thinks about the gnome (mobs.js gnome case). Returns what the gnome should do:
   * {yaw, speed} walk that way, {state, face} stand in that state facing that way ("sleep", "eat", "cook", "queue", "camp"), or null (nothing for its day to say now: its trade or wandering goes on).
   *
   * @param {object} m - a gnome @param {number} dt @param {number} dist - blocks to the nearest player
   * @returns {{yaw?: number, speed?: number, state?: string, face?: number}|null}
   */
  step(m, dt, dist) {
    const L = m.life;
    if (!L) return null;
    const now = this.g.mobs.time;
    if ((m.goal === GOAL.bed && L.bed) || (m.goal === GOAL.meal && L.meal)) this.jobs.pause(m); // its trade waits
    if (m.goal === GOAL.bed && L.bed) return this.stepBed(m, L, dist, now);
    if (m.goal === GOAL.meal && L.meal) return this.stepMeal(m, L, now);
    if (L.state !== "free" && L.state !== "toBed" && L.state !== "toMeal" && L.state !== "queue") this.stand(m, L); // another goal took the gnome (rain, a scare): it is up at once
    L.state = "free";
    return null;
  }

  /** Command. The gnome is up and about (its lie is over, its meal is not eaten). */
  stand(m, L) { L.state = "free"; L.lie = 0; L.carry = null; this.active.delete(m); if (L.stir) { L.stir = false; } }

  /** Command. The bed goal: walk to the bed, climb in, sleep, get up. */
  stepBed(m, L, dist, now) {
    const bed = L.bed, b = m.body;
    if (dist < WAKE_RADIUS) L.wokenUntil = now + WOKEN_SECONDS;
    const awake = now < L.wokenUntil, face = bed.yaw;
    switch (L.state) {
      case "asleep":
        if (awake || !L.wantBed || m.state !== "sleep") { L.state = "rise"; L.t0 = now; return {state: "sleep", face}; }
        b.vx = b.vz = 0; b.x = bed.lie[0]; b.z = bed.lie[1]; b.y = Math.max(b.y, bed.lieY);
        return {state: "sleep", face};
      case "settle": case "rise": {
        const k = ease((now - L.t0) / SETTLE_SECONDS), up = L.state === "rise", [x0, y0, z0] = up ? [bed.lie[0], bed.lieY, bed.lie[1]] : L.from, [x1, y1, z1] = up ? [bed.stand[0], bed.standY, bed.stand[1]] : [bed.lie[0], bed.lieY, bed.lie[1]];
        Object.assign(b, {x: x0 + (x1 - x0) * k, y: y0 + (y1 - y0) * k + Math.sin(Math.PI * k) * HOP, z: z0 + (z1 - z0) * k, vx: 0, vy: 0, vz: 0});
        L.lie = up ? 1 - k : k;
        if (k < 1) return {state: "sleep", face};
        if (up) { this.stand(m, L); if (bed.kind === "roll") { L.state = "pack"; L.t0 = now; this.stats.packed++; } return null; }
        L.state = "asleep"; this.active.add(m); this.stats.slept++;
        return {state: "sleep", face};
      }
      case "pack": // a bedroll is rolled up when its sleeper has got up
        if (now - L.t0 < CAMP_SECONDS) return {state: "camp", face};
        { const k = this.owned.get(m); if (k) { this.kits.remove(k.roll); k.roll = null; } L.state = "free"; }
        return null;
      case "camp": // the bedroll goes down, then the gnome lies on it
        if (now - L.t0 < CAMP_SECONDS) return {state: "camp", face};
        this.layRoll(m, L); L.state = "settle"; L.t0 = now; L.from = [b.x, b.y, b.z];
        return {state: "sleep", face};
      default: {
        if (awake || !L.wantBed) return null; // up and about, or the night is over and the gnome only waits for the goal owner to let its bed go
        const d = Math.hypot(bed.stand[0] - b.x, bed.stand[1] - b.z);
        if (d <= ARRIVE) {
          if (bed.kind === "roll" && !this.owned.get(m)?.roll) { L.state = "camp"; L.t0 = now; return {state: "camp", face}; }
          L.state = "settle"; L.t0 = now; L.from = [b.x, b.y, b.z];
          return {state: "sleep", face};
        }
        return this.walkTo(m, L, bed.stand, "toBed", now, dist, () => this.noBed(m, L));
      }
    }
  }

  /** Command. A walk to `spot`: sets `L.state`, returns the step. A walk that takes longer than GO_TIMEOUT puts the gnome on its spot when nobody is looking (counted in `stats.snaps`), else it tries once more, then `fail()` runs. */
  walkTo(m, L, spot, state, now, dist, fail) {
    if (L.state !== state) { L.state = state; L.t0 = now; L.tries = 0; }
    if (now - L.t0 > GO_TIMEOUT) {
      if (L.tries++ === 0 && dist < UNSEEN_DISTANCE) L.t0 = now;
      else if (dist >= UNSEEN_DISTANCE) { Object.assign(m.body, {x: spot[0], z: spot[1], vx: 0, vz: 0}); this.stats.snaps++; L.t0 = now; }
      else { L.state = "free"; fail(); return null; }
    }
    const b = m.body, d = Math.hypot(spot[0] - b.x, spot[1] - b.z);
    return {yaw: headingTo((x, y, z) => this.g.world.getBlock(x, y, z), b.x, b.z, spot[0], spot[1], Math.floor(b.y)), speed: Math.min(m.def.speed * LIFE_PACE, d * 3 + 0.2)};
  }

  /** Command. The bed cannot be reached: the gnome gives it up and lays a bedroll by its home instead. */
  noBed(m, L) {
    this.dropBed(m, L);
    L.bed = this.rollBed(m, (x, y, z) => this.g.world.getBlock(x, y, z)); m.spots.bed = L.bed?.stand ?? null;
  }

  /** Command. The meal goal: walk to the spot, wait for food, cook or take a bowl, eat. */
  stepMeal(m, L, now) {
    const meal = L.meal, b = m.body, pot = meal.pot, dist = Math.hypot(this.g.player.body.x - b.x, this.g.player.body.z - b.z);
    if (L.state === "eat") return this.eating(m, L, now);
    if (meal.kind === "ration") return this.startEating(m, L, now, "bread");
    if (pot && !this.checkPot(pot, m)) return this.giveRationStep(m, L, now);
    if (meal.kind === "stall") return this.atStall(m, L, now, dist);
    const spot = meal.slot;
    const d = Math.hypot(spot[0] - b.x, spot[1] - b.z), face = lookAt(b.x, b.z, pot.x, pot.z);
    if (d > ARRIVE + 0.3) return this.walkTo(m, L, spot, "toMeal", now, dist, () => this.giveRation(m, L));
    L.state = "queue"; if (L.t0 < meal.since) L.t0 = now;
    if (now - meal.since > PATIENCE) return this.giveRationStep(m, L, now);
    if (pot.kind === "cook") return this.atCook(m, L, now, pot, face);
    return this.atFire(m, L, now, pot, face);
  }

  /** Query. Whether a pot is still good: its cook is at work, its kit is there. A cook that has gone off duty or been lost sends the queue to its rations. */
  checkPot(pot, m) {
    if (pot.kind !== "cook") return true;
    return !pot.place.owner?.removed && pot.place.owner && this.jobs.onDuty(pot.place.owner);
  }

  /** Command. A diner whose pot is gone eats its ration. */
  giveRationStep(m, L, now) { this.giveRation(m, L); return this.startEating(m, L, now, "bread"); }

  /** Command. At the cook's counter: the diner at the front of the line takes a bowl when there is one. */
  atCook(m, L, now, pot, face) {
    if (pot.users[0] === m && pot.place.stock > 0 && now >= (pot.next ?? 0)) {
      pot.place.stock--; pot.next = now + SERVE_SECONDS; this.stats.bowls++;
      this.g.sound("cup_set_down", m.body.x, m.body.y + 1, m.body.z, {volume: 0.4});
      return this.startEating(m, L, now, "stew");
    }
    return {state: "queue", face};
  }

  /** Command. At a fire: the first to arrive lights it (a camp fire kit is set down, a stove or campfire block is only used) and stirs; the others wait; when the pot is ready they eat. */
  atFire(m, L, now, pot, face) {
    if (!pot.lit) {
      pot.lit = true; pot.cook = m; pot.readyAt = now + COOK_SECONDS;
      if (!pot.kitless) {
        pot.kit = this.kits.fire(pot.x, pot.y, pot.z); this.kits.light(pot.kit, true);
        const o = this.owned.get(m) ?? {roll: null, fire: null}; this.owned.set(m, o); o.fire ??= m.folk ? null : pot.kit; // a lone gnome's own fire goes with it when it moves on
      }
    }
    pot.lastUse = now;
    if (pot.cook === m && now < pot.readyAt) { L.stir = true; this.active.add(m); return {state: "cook", face}; }
    if (pot.cook === m) { pot.cook = null; L.stir = false; this.active.delete(m); }
    if (now < pot.readyAt) return {state: "queue", face};
    this.stats.bowls++;
    return this.startEating(m, L, now, "stew");
  }

  /** Command. At a stall: buys a loaf or a fish, then eats it there. A stall that has run out sends the gnome to its ration. */
  atStall(m, L, now, dist) {
    const st = L.meal.stall, b = m.body, d = Math.hypot(st.x - b.x, st.z - b.z);
    if (d > 1.5) return this.walkTo(m, L, [st.x, st.z], "toMeal", now, dist, () => this.giveRation(m, L));
    const good = st.stall.stock.bread ? "bread" : st.stall.stock.fish ? "fish" : null;
    if (!good || !sell(st.stall, good)) return this.giveRationStep(m, L, now);
    this.g.sound("pickup_coin", b.x, b.y + 1, b.z, {volume: 0.5});
    return this.startEating(m, L, now, good === "bread" ? "bread" : "fish");
  }

  /** Command. The gnome begins to eat `good` (what it holds: "stew", "bread" or "fish"). */
  startEating(m, L, now, good) {
    L.state = "eat"; L.t0 = now; L.carry = good; L.nextBite = now + 1;
    if (!L.gear) { ensureGear(m.model, [], ["stew", "bread", "fish"]); L.gear = true; }
    return this.eating(m, L, now);
  }

  /** Command. A bite now and then; at the end the meal is eaten. */
  eating(m, L, now) {
    const b = m.body, meal = L.meal, secs = L.lone ? LONE_EAT_SECONDS : EAT_SECONDS;
    if (now >= L.nextBite) { L.nextBite = now + BITE_PERIOD; this.g.sound("eat_soft", b.x, b.y + 1, b.z, {volume: 0.4}); }
    if (now - L.t0 < secs) return {state: "eat", face: meal.pot ? lookAt(b.x, b.z, meal.pot.x, meal.pot.z) : m.yaw};
    L.ate = meal.serial; L.meal = null; m.spots.meal = null; L.carry = null; L.state = "free";
    if (meal.pot) { meal.pot.users = meal.pot.users.filter(u => u !== m); meal.pot.lastUse = now; }
    return null;
  }

  /* ------------------------------------------------------------------ per frame */

  /** Command. One frame: the kits flicker; the zzz, the snore and the steam of the sleepers and the cooks near the player. */
  update(dt) {
    const g = this.g, p = g.player.body, now = g.mobs.time;
    this.kits.update(dt, now, p);
    this.zzzIn -= dt; this.snoreIn -= dt; this.steamIn -= dt;
    const zzz = this.zzzIn <= 0, snore = this.snoreIn <= 0, steam = this.steamIn <= 0;
    if (zzz) this.zzzIn = ZZZ_PERIOD; if (snore) this.snoreIn = SNORE_PERIOD; if (steam) this.steamIn = STEAM_PERIOD;
    for (const m of this.active) {
      const b = m.body, d = Math.hypot(b.x - p.x, b.z - p.z), L = m.life;
      if (!L || d > ZZZ_RANGE * 3) continue;
      if (L.state === "asleep" && d < ZZZ_RANGE) {
        if (zzz) g.particles.burst([b.x, b.y + 0.9, b.z], ...ZZZ);
        if (snore) g.sound("mob_gnome_idle", b.x, b.y + 0.5, b.z, SNORE);
      }
      if (L.stir && steam) g.particles.burst([b.x - Math.sin(m.yaw) * 0.8, b.y + 1, b.z - Math.cos(m.yaw) * 0.8], ...STEAM);
    }
  }

  /**
   * Command. Poses a gnome that is asleep, eating or stirring (mobs.js `animate`): lying on its back on the bed, a bowl or a loaf to the mouth, the spoon going round the pot. Returns whether it
   * posed the gnome (the walk and the trade's pose are then skipped).
   *
   * @param {object} m @param {THREE.Group} g - the figure's root group @param {Record<string, object>} P - parts @param {Function} set - (name, rx, ry, rz)
   * @returns {boolean}
   */
  pose(m, g, P, set) {
    const L = m.life, now = this.g.mobs.time;
    if (!L) return false;
    if (g.rotation.order !== "XYZ" && !(L.lie > 0 && m.state === "sleep")) g.rotation.order = "XYZ"; // the lying pose turns about the figure's own x first
    const lying = L.lie > 0 && m.state === "sleep", eating = L.state === "eat" && m.state === "eat", stirring = L.stir && m.state === "cook", crouch = m.state === "camp";
    if (!lying && !eating && !stirring && !crouch) return false;
    const names = Object.keys(P).filter(k => k.startsWith("g_")).map(k => k.slice(2)), t = now - L.t0;
    if (m.job) { m.job.shown = undefined; m.job.posed = true; } // the trade's pose starts from clean again
    if (lying) {
      applyPose(P, poseOf(null, 0, 0), names, set, now);
      g.rotation.order = "YXZ"; g.rotation.x = L.lie * Math.PI / 2;
      const h = m.def.size[1] * LIE_FRACTION * L.lie;
      g.position.x -= Math.sin(m.yaw) * h; g.position.z -= Math.cos(m.yaw) * h; g.position.y += LIE_THICKNESS * L.lie;
    } else if (crouch) applyPose(P, poseOf("put", Math.min(t, CAMP_SECONDS), CAMP_SECONDS), names, set, now);
    else if (eating) applyPose(P, poseOf("eat", t, L.lone ? LONE_EAT_SECONDS : EAT_SECONDS, {carry: L.carry}), names, set, now);
    else applyPose(P, poseOf("stir", now, COOK_SECONDS), names, set, now);
    return true;
  }

  /** Query. What a gnome is doing, in words, for the card and the talk (daily.js LIFE_WORDS), or null when its day has nothing to say. */
  doing(m) {
    const L = m.life;
    if (!L || L.state === "free") return null;
    if (L.state === "asleep" || L.state === "settle") return LIFE_WORDS.asleep;
    if (L.state === "toBed") return LIFE_WORDS.toBed;
    if (L.state === "cook" || L.stir) return LIFE_WORDS.cook;
    return LIFE_WORDS[L.state] ?? null;
  }

  /** Command. Takes every kit away and the group out of the scene (a world is leaving). */
  dispose() { this.kits.dispose(); }
}
