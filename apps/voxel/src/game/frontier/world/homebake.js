/**
 * A villager who bought wheat bakes it before he takes it home (main's ruling 12-30, not approved by the owner: a villager uses the player's mechanics). The recipe is the game's own (gaps/larder/items.js: 3 wheat make 1 bread, at a "kiln"
 * station); the kiln is the real kiln block of the town's baker workshop (paint.js stationsOf: the baker's WORKSHOP station, the one he stands at when he bakes). No fuel: the game's kiln recipe has none. The duty "bake" walks the
 * buyer to the stand beside that kiln, then the body crafts with the actor's own craft verb (actor.craft("bread")): the pack desk hears each craft as ONE pack_make (wheat leaves the pack as used in work, the loaf comes in as made), so the
 * sim books it. The loaves go into the shopping the stow duty puts in the house crate (rt.shop.carrying), or a hungry body eats them from its pack on the way (day/packmeal.js).
 * Far and near agree: far, bakeHome turns 3 wheat into 1 bread (JOB.baker.inputs.grain = 3, GOOD.bread.food = 1 meal), so a wheat is 1/3 meal; near, the recipe is 3 wheat for 1 bread (8 hunger points, hunger.js WHEAT_PER_BREAD and wheatPoints): the same loaf.
 * A kiln is somebody's property (main's ruling 12-30, not approved by the owner): a person bakes only at the kiln of his OWN workplace (a baker, at his workshop). A household with no kiln of its own buys bread from the baker; the baker's kiln for another's wheat is his to allow (free for kin and friends, else a fee he sets): not built, so until then nobody uses another's kiln. No common kiln.
 */
import {recipes, ITEM} from "../../items.js";
import {stationsNear} from "../../blockwork.js";
import {stationsOf} from "./paint.js";
import {GOOD_ITEM} from "./goods.js";
import {currentOf} from "./day/run.js";
import {Errand} from "../../actor/errands.js";
import {ActorRefusal} from "../../actor/actor.js";
import {bodyWalker} from "./actorwork.js";
import {kilnFire, KILN_FIRE, loadCap} from "../../actor/kilnfire.js";
import {KILN_SPECS} from "../../actor/kilnheat.js";
import {heatSteps, loadSteps, takeSteps, lotCells, waitStep} from "./homekiln.js";
import {storeCell} from "./stores.js";
import {stockAt, houseCrateCell} from "./crateladder.js";
import {ID} from "../../blocks.js";

/** The kiln kind of the baker's own fired path (switch kilnFire): a baker bakes at an oven block (its numbers are the oven row of KILN_SPECS, kilnheat.js: invented, not approved by the owner). */
const OVEN = "oven";
/** The sim good a baker buys for his oven (the sim's name for logs: pitdig.js buyLogs). */
const GOOD_WOOD = "wood";

/** The recipe the body follows: the first bread recipe made of wheat (items.js `recipes`). @returns {{out: string, n: number, in: Array<[string, number]>, station: string}} */
export const breadRecipe = () => recipes.find(r => r.out === "bread" && r.in.some(([key]) => key === GOOD_ITEM.grain));

/**
 * Pure function. The loaves a pack's wheat makes, whole ones only.
 * @param {number} wheat - wheat items in the pack @param {{in: Array<[string, number]>, n: number}} recipe
 * @returns {number} loaves
 * @example loavesOf(7, {in: [["wheat", 3]], n: 1}) // 2
 * @example loavesOf(2, {in: [["wheat", 3]], n: 1}) // 0
 */
export const loavesOf = (wheat, recipe) => Math.floor(wheat / recipe.in.find(([key]) => key === GOOD_ITEM.grain)[1]) * recipe.n;

/**
 * Pure function. The spot a body stands at to use the kiln of a baker's workshop and the cell it faces (cell centres), or null for a lot with no kiln.
 * @param {{x0: number, z0: number, x1: number, z1: number, face: string}} lot
 * @returns {{spot: number[], target: number[]}|null} [x, z] each
 * @example ovenSpot({x0: 0, z0: 0, x1: 10, z1: 6, face: "s"}) // {spot: [1.5, 2.5], target: [1.5, 3.5]} (the first station of the shop)
 */
export function ovenSpot(lot) {
  const s = stationsOf(lot, "baker").spots[0];
  return s ? {spot: [s.stand[0] + 0.5, s.stand[1] + 0.5], target: [s.target[0] + 0.5, s.target[1] + 0.5]} : null;
}

/** The bake desk of a running Frontier: the duty "bake" and the baking itself. Holds only which people have baked their shopping today. */
export class BakeDesk {
  /** @param {object} rt - the runtime (avatars, stalls, shop, packs) */
  constructor(rt) { this.rt = rt; this.baked = new Map(); this.made = new Map(); this.failed = new Set(); this.said = []; this.firings = new Map(); this.firedLoaves = []; this.claims = new Map(); this.asks = new Map(); this.lightings = new Map(); } // asks: baker id -> {renter, name, cell, note} (switch ovenRent: a renter asked him to light his oven); lightings: baker id -> {errand, e} the errand that does it

  /**
   * Query. The logs a baker holds for his oven: pack, work crate and house crate together (the sum woodFor reads; this one changes nothing). @param {object} e @returns {number}
   */
  logsHeld(e) {
    const actor = this.rt.stalls.actorOf(e);
    return actor.count("#log") + this.logsIn(actor, storeCell(e.places.workLot, "baker")) + this.logsIn(actor, houseCrateCell(e.places.homeLot));
  }

  /**
   * Command (switch ovenRent). A renter asks a baker to light his oven for him: the baker gets the "bake" duty with the words "lights the oven for N" and lights it himself (the renter never touches the baker's logs). Refuses loudly (ActorRefusal)
   * when the oven is cold and the baker holds fewer logs than it takes to light, or he has another renter's ask. Mutates `asks`.
   * @param {object} baker - his entry @param {{renter: number, name: string, cell: {x: number, y: number, z: number}, note: string}} ask
   */
  askLight(baker, ask) {
    const id = baker.person.id, cold = baker.mob && this.rt.stalls.actorOf(baker).kilnsOfRealm().stateAt(ask.cell).phase === "cold";
    if (this.asks.has(id) && this.asks.get(id).renter !== ask.renter) throw new ActorRefusal(`${baker.person.name} has another renter at his oven`);
    if (cold && this.logsHeld(baker) < KILN_SPECS[OVEN].logsToLight) throw new ActorRefusal(`${baker.person.name} has no wood for the oven`);
    this.asks.set(id, ask);
  }

  /** Command (switch ovenRent). Forgets a baker's ask and drops the lighting errand he had for it (he is let go). Mutates `asks`, `lightings`, the baker's body. @param {number} id - the baker */
  endAsk(id) {
    const light = this.lightings.get(id);
    if (light) { light.errand.walker.release(); light.errand.actor.job = null; this.lightings.delete(id); }
    this.asks.delete(id);
  }

  /**
   * Command (switch ovenRent). Starts the baker's errand for an ask: logs from his work crate then his house crate if the oven is cold and his pack is short, walk to the oven, light it, wait for the heat (homekiln.js heatSteps). Mutates `lightings`.
   * @param {object} e @param {object} actor @param {{x: number, y: number, z: number}} cell
   */
  startLighting(e, actor, cell) {
    const {near} = this.rt.actors, spec = KILN_SPECS[OVEN], work = storeCell(e.places.workLot, "baker"), house = houseCrateCell(e.places.homeLot);
    const steps = [{label: "lights his oven", steps: a => {
      const short = a.kilnsOfRealm().stateAt(cell).phase === "cold" ? Math.max(0, spec.logsToLight - a.count("#log")) : 0;
      const fromWork = Math.min(short, this.logsIn(a, work)), fromHouse = Math.min(short - fromWork, this.logsIn(a, house));
      return [
        ...(fromWork > 0 ? [...near(work), {label: `takes ${fromWork} logs from his work crate`, job: c => c.takeJob(work, "#log", fromWork)}] : []),
        ...(fromHouse > 0 ? [...near(house), {label: `takes ${fromHouse} logs from the house crate`, job: c => c.takeJob(house, "#log", fromHouse)}] : []),
        ...near(cell), ...heatSteps(cell, OVEN),
      ];
    }}];
    this.lightings.set(e.person.id, {errand: new Errand(actor, steps, bodyWalker(e)), e});
  }

  /**
   * Command (switch ovenRent). One frame of every lighting errand: the card says the step; a baker the day took off the duty (or who lost his body) is let go and the ask is dropped; a refusal goes up loudly; when it is over the ask is done.
   * Mutates `lightings`, `asks`, the card. @param {number} dt - game seconds
   */
  stepLightings(dt) {
    const notes = this.rt.avatars.notes;
    this.rt.actors.guardEach("baker lighting", this.lightings, (id, {errand, e}) => { // a lighting that throws ends alone; the ask stays and he lights again after the wait
      const task = e.day && currentOf(e.day), ask = this.asks.get(id);
      if (!e.mob?.body || task?.duty !== "bake" || !ask) { this.endAsk(id); return; }
      errand.update(dt);
      if (errand.now) notes?.set(id, errand.now);
      if (!errand.over) return;
      if (errand.failed) throw new Error(`${e.person.name} could not light the ${OVEN} for ${ask.name}: ${errand.failed.label}: ${errand.failed.why}`);
      this.endAsk(id); notes?.set(id, ask.note);
    });
  }

  /**
   * Query. The cell {x, y, z} of the oven block on a baker's workshop lot (cold or lit), or null: the baker's fired path (switch kilnFire) needs one; a baker with only a kiln block stays refused (no hot kiln for his instant bread).
   * Where a baker's lot gets its oven is the town plan's business and is not done: the plan puts no oven on any lot yet.
   * @param {object} e @returns {{x: number, y: number, z: number}|null}
   */
  ovenCellOf(e) {
    const lot = e.places?.workLot, world = this.rt.g.world;
    if (lot?.kind !== "workplace:baker") return null;
    for (const [x, z] of lotCells(lot, 0)) {
      const y = this.rt.ground.heightAt(x, z) + 1, id = world.getBlock(x, y, z);
      if (id === ID.oven || id === ID.oven_lit) return {x, y, z};
    }
    return null;
  }

  /**
   * Command. Starts the baker's firing at his oven (switch kilnFire): a body at the oven loads as many loaves as his plan and his wheat make, at most what the oven holds, and fires them in one batch. The steps are built when their turn comes:
   * a batch of his that the day's end left in the oven is only tended and taken; else logs are fetched (pack, then the house crate: booked takes), the oven is lit, heats, is loaded, shut, tended and emptied (homekiln.js fireSteps).
   * Mutates `firings`.
   * @param {object} e @param {object} actor @param {{x: number, y: number, z: number}} cell
   */
  startFiring(e, actor, cell) {
    const rt = this.rt, {near} = rt.actors, id = e.person.id, baked = {n: 0}, spec = KILN_SPECS[OVEN], home = e.places.homeLot;
    const day = rt.state.snap.day, sofar = this.made.get(id)?.day === day ? this.made.get(id).loaves : 0, wheat0 = actor.count(GOOD_ITEM.grain);
    const loaves = Math.min(loavesOf(wheat0, breadRecipe()), Math.max(0, rt.bakers.bakesFor(e) - sofar), loadCap(spec).loaves); // the tray holds what he can shape while the oven is hot (kilnfire.js loadCap)
    const steps = [{label: `fires the ${OVEN}`, steps: a => {
      const ks = a.kilnsOfRealm(), key = ks.key(cell), mine = ks.batches.get(key)?.who === a;
      if (mine) return [...near(cell), ...takeSteps(cell, baked, OVEN)];
      if (loaves < 1) return [];
      const short = ks.stateAt(cell).phase === "cold" ? spec.logsToLight - a.count("#log") : 0, work = storeCell(e.places.workLot, "baker"), house = houseCrateCell(home);
      const fromWork = Math.min(Math.max(0, short), this.logsIn(a, work)), fromHouse = Math.min(Math.max(0, short) - fromWork, this.logsIn(a, house)); // his work crate first, then the house crate; not enough: the feed verb refuses loudly (has N logs, needs M)
      const another = b => { const other = b.kilnsOfRealm().batches.get(key), claim = this.claims.get(key); return (!!other && other.who !== b) || (claim !== undefined && claim !== id); }; // bakers of one workshop share its oven: one firing at a time (a claim, taken when he is about to load, held to the end of his errand), the next lights and loads after
      const attempt = () => ({label: `fires the ${OVEN}`, steps: b => (another(b) ? [waitStep("waits for his turn at the oven", KILN_FIRE.pollSeconds), attempt()] : [
        ...(fromWork > 0 ? [...near(work), {label: `takes ${fromWork} logs from his work crate`, job: c => c.takeJob(work, "#log", fromWork)}] : []),
        ...(fromHouse > 0 ? [...near(house), {label: `takes ${fromHouse} logs from the house crate`, job: c => c.takeJob(house, "#log", fromHouse)}] : []), ...near(cell), ...heatSteps(cell, OVEN),
        {label: "looks at the oven", steps: c => { if (another(c)) return [attempt()]; this.claims.set(key, id); return loadSteps(cell, loaves, baked, OVEN); }}, // another baker loaded while he waited for the heat: he starts again
      ])});
      return [attempt()];
    }}];
    this.firings.set(id, {errand: new Errand(actor, steps, bodyWalker(e)), e, baked, wheat0, loaves});
  }

  /** Command. Ends a baker's firing: forgets it, takes its words off his card and gives up his claim on the oven. Mutates `firings`, `claims`, the card. @param {number} id */
  endFiring(id) {
    this.firings.delete(id); this.rt.avatars.notes?.delete(id);
    for (const [key, who] of this.claims) if (who === id) this.claims.delete(key);
  }

  /** Command. One frame of every baker's firing, from the frame that has dt (actorwork.js, beside the unfed duty's errands). Mutates what stepFiring mutates. @param {number} dt - game seconds */
  stepFirings(dt) { this.rt.actors.guardEach("baker firing", this.firings, (id, firing) => this.stepFiring(firing.e, firing, dt), id => this.endFiring(id)); this.stepLightings(dt); } // a firing that throws ends alone and gives up his claim on the oven (actorwork.js guardEach)

  /**
   * Command. One frame of a baker's firing: the errand goes on (its step is the card's words); one the day took him off the duty of is dropped (the batch stays in the oven, his, and is taken on the next day he bakes); one that ended
   * moves the shopping list on. A refusal goes up loudly. Mutates `firings`, `baked`, `made`, `said`, the shopping list, the card.
   * @param {object} e @param {object} firing @param {number} dt - game seconds
   */
  stepFiring(e, firing, dt) {
    const id = e.person.id, {errand} = firing, notes = this.rt.avatars.notes, task = e.day && currentOf(e.day);
    if (!e.mob?.body || task?.duty !== "bake") { errand.walker.release(); errand.actor.job = null; this.endFiring(id); this.firedLoaves.push({id, why: "the day took him off the duty"}); return; }
    errand.update(dt);
    if (errand.now) notes?.set(id, errand.now);
    if (!errand.over) return;
    this.endFiring(id);
    if (errand.failed) { this.failed.add(id); throw new Error(`${e.person.name} could not fire the ${OVEN}: ${errand.failed.label}: ${errand.failed.why}`); }
    const actor = errand.actor, day = this.rt.state.snap.day, used = firing.wheat0 - actor.count(GOOD_ITEM.grain), list = this.rt.shop.carrying.get(id) ?? [], bread = firing.baked.n;
    const wheatLeft = list.map(l => (l.good === "grain" ? {...l, units: Math.max(0, l.units - used)} : l)).filter(l => l.units > 0);
    this.rt.shop.carrying.set(id, [...wheatLeft, ...(bread > 0 ? [{good: "bread", units: bread}] : [])]);
    this.baked.set(id, day); this.made.set(id, {day, loaves: (this.made.get(id)?.day === day ? this.made.get(id).loaves : 0) + bread});
    this.firedLoaves.push({id, loaves: firing.loaves, bread, used});
    this.said.push(`${e.person.name} fired the ${OVEN} for ${firing.loaves} loaves: ${bread > 0 ? `${bread} bread` : firing.loaves < 1 ? "nothing to bake" : "the batch burnt"}, ${used} wheat`);
  }

  /** Query. Whether the person has baked today (`baked` maps person id to the sim day): a baker whose plan left wheat in his pack bakes again tomorrow. @param {number} id @returns {boolean} */
  bakedToday(id) { return this.baked.get(id) === this.rt.state.snap.day; }

  /** Query. The oven spot of the kiln the person owns: the workshop of his own baker's workplace (his entry's work lot), or null (a person with no kiln of his own bakes nowhere). @param {object} e */
  ovenFor(e) {
    const lot = e.places?.workLot;
    return lot?.kind === "workplace:baker" ? ovenSpot(lot) : null;
  }

  /**
   * Query. Whether the person's pack holds a stall's goods now (their own listing is open or being opened or closed): their wheat may be the stall's, which the pack desk does not count as theirs, so a craft would take wheat the sim was never told they carry (frontier_homebake on master: "the pack holds less grain than the sim was told"). They bake once the stall has closed.
   * @param {object} e @returns {boolean}
   */
  holdsStall(e) { return this.rt.stalls.busy.has(e.person.id) || [...this.rt.stalls.open.values()].some(rec => rec.entry === e); }

  /** Query. How many loaves the wheat the person carries makes. @param {object} e @returns {number} */
  loavesIn(e) { return loavesOf(this.rt.stalls.actorOf(e).count(GOOD_ITEM.grain), breadRecipe()); }

  /**
   * Query. The duty "bake" for the day's addDuty: wants = the wheat in the pack (bought this trip, not yet put away) makes a loaf or more and a baker's kiln exists; the place is the stand beside it; stops once baked or when the wheat is gone.
   * Registered BEFORE the stow duty, so a buyer bakes before he takes the shopping home. `feeds`: baking is how a hungry person gets bread (hunger does not stop it).
   * @returns {{id: string, wants: Function, stops: Function, feeds: boolean, homeward: boolean}}
   */
  duty() {
    return {
      id: "bake", feeds: true,
      wants: e => {
        const id = e.person.id, ask = this.asks.get(id);
        if (ask && e.mob?.body) { const spot = this.ovenFor(e); return spot && {doing: `lights the oven for ${ask.name}`, spot: spot.spot, target: spot.target, hidden: false}; } // switch ovenRent: a renter asked him to light his oven
        if (this.failed.has(id) || !this.rt.shop.carrying.has(id) || !e.mob?.body || this.holdsStall(e)) return null;
        if (this.bakedToday(id)) { if (this.loavesIn(e) === 0) this.baked.delete(id); return null; }
        const oven = this.loavesIn(e) > 0 && this.ovenFor(e);
        return oven ? {doing: "is baking the wheat they bought", spot: oven.spot, target: oven.target, hidden: false} : null;
      },
      stops: e => (this.asks.has(e.person.id) ? null : this.bakedToday(e.person.id) || this.loavesIn(e) === 0 ? "baked" : null), // an asked baker stays until the oven is lit
    };
  }

  /**
   * Query. The logs a baker may take from a crate: Actor.countAt, so in a SHARED crate (bakers of one workshop each have a share; the pack desk refuses a take beyond one's own) only his own share; 0 where no crate stands or there is no cell.
   * @param {object} actor @param {{x: number, y: number, z: number}|null} cell @returns {number}
   */
  logsIn(actor, cell) { return cell ? stockAt(actor, cell, "#log") : 0; }

  /**
   * Command (when it answers false: sets his card, starts a shop errand). Whether a baker has the wood to light a COLD oven: logs in his pack, his work crate and his house crate together reach KILN_SPECS.oven.logsToLight (a hot oven, or a batch of his own left in it, needs none).
   * Short: his card says "has no wood for the oven" and, once, he is sent to buy the missing logs (rt.shop.errand: a stall that lists wood, paid in his coin, put in his house crate); he does not bake until they are in a crate. Not approved by the owner. Mutates the card, the shop desk (one errand).
   * @param {object} e @param {object} actor @param {{x: number, y: number, z: number}} cell - the oven @returns {boolean}
   */
  woodFor(e, actor, cell) {
    const ks = actor.kilnsOfRealm(), id = e.person.id, spec = KILN_SPECS[OVEN], work = storeCell(e.places.workLot, "baker"), house = houseCrateCell(e.places.homeLot);
    if (work) this.rt.packs?.registerHouseCrate(work, id, e.person.home?.head ?? id); // his work crate is his own store for the sim (bakers of one workshop each have a share, as in a shared house crate)
    if (ks.stateAt(cell).phase !== "cold" || ks.batches.get(ks.key(cell))?.who === actor) return true;
    const missing = spec.logsToLight - actor.count("#log") - this.logsIn(actor, work) - this.logsIn(actor, house);
    if (missing <= 0) return true;
    this.rt.avatars.notes?.set(id, "has no wood for the oven");
    if (this.rt.shop && !this.rt.shop.activeErrand(id)) this.rt.shop.errand(id, GOOD_WOOD, missing);
    return false;
  }

  /**
   * Command (the pack desk books each craft). One look at every villager on the duty: one standing within reach of a kiln bakes every loaf his wheat makes. Mutates the pack, the shopping list (the wheat used leaves it, the loaves join it), `baked`.
   * @returns {Promise<void>[]}
   */
  update() {
    for (const e of this.rt.avatars.entries.values()) {
      const id = e.person.id, task = e.day && currentOf(e.day);
      if (this.firings.has(id) || this.lightings.has(id) || this.rt.actors.cooling(id)) continue; // stepFirings(dt) takes it from here; a run of his that threw waits (guardEach)
      if (this.asks.has(id)) { // switch ovenRent: he stands at his oven for a renter: he lights it (his own firing waits: the oven is the renter's first)
        const actor = this.rt.stalls.actorOf(e), cell = this.ovenCellOf(e);
        if (task?.duty === "bake" && cell && !actor.job && stationsNear(actor.getBlock, actor.feet).has(breadRecipe().station)) this.startLighting(e, actor, cell);
        continue;
      }
      if (task?.duty !== "bake" || this.bakedToday(id) || this.failed.has(id) || this.holdsStall(e)) continue;
      const actor = this.rt.stalls.actorOf(e);
      if (actor.job) continue; // his hands are busy (a meal, a take): he bakes when the act is done, not through it (bake() and the firing's errand both refuse a busy actor)
      if (!stationsNear(actor.getBlock, actor.feet).has(breadRecipe().station)) continue; // still walking up to the kiln
      const oven = kilnFire.enabled ? this.ovenCellOf(e) : null;
      if (oven) { if (!this.woodFor(e, actor, oven)) continue; this.startFiring(e, actor, oven); continue; } // switch kilnFire: a baker with an oven fires a batch (his instant bread is refused without a hot kiln)
      try { this.bake(e, actor); } catch (error) { this.failed.add(id); throw error; }
    }
    return [];
  }

  /** Command. Bakes every loaf the pack's wheat makes, then moves the shopping list on. A refusal of the craft goes up loudly. @param {object} e @param {object} actor */
  bake(e, actor) {
    const id = e.person.id, recipe = breadRecipe(), wheat0 = actor.count(GOOD_ITEM.grain);
    const day = this.rt.state.snap.day, sofar = this.made.get(id)?.day === day ? this.made.get(id).loaves : 0; // loaves he has baked today already (more wheat may arrive and he bakes again)
    const planned = this.rt.bakers.bakesFor(e) - sofar, limit = Math.min(loavesOf(wheat0, recipe), Math.max(0, planned)); // a working baker bakes at most his plan in a day (bakerwork.js bakesFor; once he lists loaves the plan falls, so this is the safe side); the rest of his wheat stays wheat in the pack
    let loaves = 0; // a pack with no room for the next loaf stops the baking: the rest of the wheat stays wheat in the pack (a loaf with no room would lie at his feet with no book; kernel16)
    while (loaves < limit && actor.inv.craftFits(recipe)) { const made = actor.craft("bread"); if (!made.ok) throw new Error(`${e.person.name} could not bake: ${made.why}`); loaves += recipe.n; }
    const used = wheat0 - actor.count(GOOD_ITEM.grain), list = this.rt.shop.carrying.get(id) ?? [];
    const wheatLeft = list.map(l => (l.good === "grain" ? {...l, units: Math.max(0, l.units - used)} : l)).filter(l => l.units > 0);
    this.rt.shop.carrying.set(id, [...wheatLeft, {good: "bread", units: loaves}]);
    this.baked.set(id, day); this.made.set(id, {day, loaves: sofar + loaves});
    this.said.push(`${e.person.name} baked ${loaves} bread from ${used} wheat at the kiln`);
  }
}
