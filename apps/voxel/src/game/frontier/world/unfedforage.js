/**
 * Step E of the unfed ladder (need1; invented, not approved by the owner): a hungry villager with no food at home and nobody to buy from picks wild food with his bare hands, the way a player with an empty pack can, and eats it.
 * What he may pick is what the player eats as it is, with no tool and no fire (berries, blueberries, apples, cherries: WILD_FOOD_BLOCKS); fish, meat, eggs and wheat need a kiln and are not offered. Nothing is given to him.
 * WHERE: he goes only to wild food he has SEEN by the game's own sight rule (knownplaces.js PlaceBook: every body out of doors looks round every GLANCE_SECONDS and remembers what it saw); knowing none, he walks on in search legs
 * (the hunter's own, huntwork.js searchSpotOf) and looks as he goes. No scan of the world: the only reading of blocks is the glance. Places told by other people are NOT built here (PlaceBook.meet is not called for this kind of thing).
 * HOW: the gatherer's errand (actor/gather.js forageSteps: walk to the plant, break it by hand, pick up what dropped), then the player's own eat act. Wild food does not come back (a broken bush stays broken), so the forage runs out with the bushes.
 * BOOKS: the pick-up is booked by the actor's own collect (place "work": bush to pack, near_up) and every bite is booked pack to "eaten" (withPlace "used", the same as packdesk wildBite); `bites` counts them for the tests.
 *
 * Glossary: wild food = a plant block the player eats the drop of raw; place = a remembered patch of wild food (knownplaces.js); leg = one walk of the search; bite = one wild item eaten (booked).
 */
import {Errand} from "../../actor/errands.js";
import {forageSteps, cellKey} from "../../actor/gather.js";
import {searchHeading} from "../../actor/hunt.js";
import {bodyWalker} from "./actorwork.js";
import {currentOf} from "./day/run.js";
import {canEat, SPRINT_BLOCKED} from "./day/hunger.js";
import {lightOf, searchSpotOf} from "./huntwork.js";
import {PlaceBook, GLANCE_SECONDS, saying} from "./knownplaces.js";
import {START_TIME} from "./calendar.js";
import {blocks, ID} from "../../blocks.js";
import {items, ITEM} from "../../items.js";
import {HUNGER_MAX, ActorRefusal} from "../../actor/actor.js";
import {withPlace} from "../../actor/carry.js";
import {DAY_SECONDS} from "../../weather/model.js";

/** Game seconds between two looks round of a man who is not hungry: he walks about 4 blocks a second and sees 48 (sight.js), so between two looks he moves less than his sight reaches and the ground he passes stays seen. A cost reason (a look read 6.8 ms real time with the headless rig; every body every 2 s cost 99 s over 2 game days). Invented, not approved by the owner: 10. */
const NOTICE_SECONDS = 10;
/** The block keys of wild food the player eats the drop of as it is: berry bush, blueberry bush (3 and 2 points), apples and cherries on trees (4 and 3). Read from items.js / nature, not chosen: see the list sent to main. */
/** Search legs a man walks looking for wild food before he gives up for the day: one compass of legs (huntwork.js COMPASS 8; a leg is 24 blocks and he sees 48, so 8 legs cover a ring of his reach). Without an end the search ran until dusk, every day, when the bushes were all gone or none were near (found with the 7-day rig of town 2, 0 bites). Invented, not approved by the owner. */
export const FORAGE_LEGS = 8;
export const WILD_FOOD_BLOCKS =["berry_bush", "blueberry_bush", "fruit_apple", "fruit_cherry"];

/**
 * Pure function. The hunger points one wild item gives (the player's own number, items.js).
 * @param {string} item - an item key @returns {number}
 * @example pointsOfItem("berries") // 3
 * @example pointsOfItem("apple") // 4
 */
export const pointsOfItem = item => { const def = items[ITEM[item]]; if (def?.kind !== "food") throw new Error(`pointsOfItem: ${item} is not a food item`); return def.hunger; };

/**
 * Pure function. How many wild items fill the bar without waste: whole items that fit (the player's rule), at least 1.
 * @param {{hunger: number}} bar @param {number} points - one item's points
 * @example itemsToFill({hunger: 2}, 3) // 6 (18 points of room, 3 a berry)
 * @example itemsToFill({hunger: 19}, 3) // 1
 */
export const itemsToFill = (bar, points) => Math.max(1, Math.floor((HUNGER_MAX - bar.hunger) / points));

/**
 * Pure function. The card words of the walk to a wild plant he has seen, and of the walk of a man who has seen none.
 * @param {"pick"|"look"} step @param {string} [item]
 * @returns {string}
 * @example forageWords("pick", "berries") // "has no food at home and nobody sells food; goes to pick berries"
 * @example forageWords("look") // "has no food at home and nobody sells food; knows no wild food, looks round for some"
 */
export const forageWords = (step, item) => (step === "pick" ? `has no food at home and nobody sells food; goes to pick ${item}` : "has no food at home and nobody sells food; knows no wild food, looks round for some");

/**
 * Pure function. The item key a wild food block drops.
 * @param {string} key - a WILD_FOOD_BLOCKS key @returns {string}
 * @example dropOf("berry_bush") // "berries"
 */
export const dropOf = key => blocks[ID[key]].drop;

export class ForageDesk {
  /** @param {object} rt - the FrontierRuntime (g.world, ground, actors, avatars) */
  constructor(rt) {
    this.rt = rt;
    this.running = new Map(); // person id -> {errand, e}
    this.over = new Map(); // person id -> why the forage is over ("ate", or the refusal), read by the duty's stops
    this.log = []; // how each errand ended, for a test and the town log
    this.failedOn = new Map(); // person id -> sim day of his last forage that failed (found no wild food): the duty does not send him again that day (unfed.js wants)
    this.bites = 0; this.biteBy = new Map(); // wild items eaten (each one booked): all, and by person id
    this.glances = 0; this.glanceMs = 0; // looks round made and the real milliseconds they took (a test prints the cost)
    this.lastGlance = -Infinity; this.lastLook = new Map(); // person id -> game second of his last look round
    this.book = new PlaceBook({
      world: {getBlock: (x, y, z) => rt.g.world.getBlock(x, y, z)}, surfaceAt: (x, z) => rt.ground.heightAt(x, z), lightAt: lightOf(rt.g),
      now: () => Math.floor(rt.clock + START_TIME) + rt.timeOfDay(),
      say: () => { throw new Error("unfedforage: nobody tells wild food places yet (PlaceBook.meet is not called)"); },
    });
    for (const key of WILD_FOOD_BLOCKS) this.book.watch({kind: key, what: dropOf(key), blocks: [key]});
    this.yields = () => false; // set by the unfed desk: whether the person's duty is the kiln errand (homekiln.js), not this one
  }

  /**
   * Command. One look round from where a person stands: what he sees of wild food he remembers. Mutates his memory and the glance counters.
   * @param {object} e - the person's entry
   */
  glance(e) {
    const t0 = performance.now();
    this.book.glance(e.person.id, e.mob.body);
    this.glances++; this.glanceMs += performance.now() - t0;
  }

  /**
   * Query. The nearest place of wild food a person remembers as there (not one given up), or null.
   * @param {object} e @param {Set<object>} [except] @returns {{kind: string, x: number, y: number, z: number, n: number}|null}
   */
  known(e, except = new Set()) { return this.book.of(e.person.id).nearest(WILD_FOOD_BLOCKS, e.mob.body, except); }

  /**
   * Command. Every GLANCE_SECONDS each body out of doors (awake, not indoors) looks round and remembers the wild food it sees. Mutates the memories.
   */
  look() {
    const rt = this.rt, t = rt.clock * (rt.g.ages?.daySeconds ?? DAY_SECONDS);
    if (t >= this.lastGlance && t - this.lastGlance < GLANCE_SECONDS) return;
    this.lastGlance = t;
    const tod = rt.timeOfDay();
    this.book.sharingColumns(() => { // the bodies of one round stand in the same world: a column of the lattice that two of them see is read once
      for (const e of rt.avatars.entries.values()) {
        if (!e.mob || e.indoors) continue;
        if (!e.goTo) { const at = rt.avatars.placeAt(e, tod); if (at.hidden || at.doing === "is asleep") continue; } // an errand is out of doors; else the day says where he is
        const id = e.person.id, hungry = !!e.bar && e.bar.hunger <= SPRINT_BLOCKED; // (a person with no bar yet is not hungry: unfed.js isHungry)
        if (!hungry && t - (this.lastLook.get(id) ?? -Infinity) < NOTICE_SECONDS) continue; // a man not hungry notices what lies about now and then; a hungry man looks round at every glance
        this.lastLook.set(id, t);
        this.glance(e);
      }
    });
  }

  /**
   * Command. The place the duty goes to: the nearest wild food he remembers (he looks round first), or, knowing none, where he stands (the errand then walks on in search legs). Mutates his memory.
   * @param {object} e @returns {{doing: string, spot: number[], hidden: boolean}}
   */
  place(e) {
    this.glance(e);
    const p = this.known(e), b = e.mob.body;
    return p ? {doing: forageWords("pick", dropOf(p.kind)), spot: [p.x + 0.5, p.z + 0.5], hidden: false} : {doing: forageWords("look"), spot: [b.x, b.z], hidden: false};
  }

  /**
   * Query. The errand steps of a man who eats what he picks: look where he knows wild food is (else walk on in legs, looking), go there, see that the plant is still there (else give the place up), pick, eat, and
   * look again while he is still hungry. Commands when run (they move the body, break blocks, fill the pack and the bar).
   * @param {object} e
   */
  steps(e) {
    const rt = this.rt, world = rt.g.world, mind = this.book.of(e.person.id), now = () => this.book.env.now(), leg = searchSpotOf(world), {near, onto} = rt.actors;
    const kindsOf = item => WILD_FOOD_BLOCKS.filter(k => dropOf(k) === item), isWild = (cell, kind) => world.getBlock(cell.x, cell.y, cell.z) === ID[kind];
    let legs = 0;
    const given = new Set();
    const hunt = {label: "decide where to pick", steps: a => {
      const place = mind.nearest(WILD_FOOD_BLOCKS, a.body, given);
      if (!place && legs >= FORAGE_LEGS) throw new ActorRefusal(`found no wild food within ${FORAGE_LEGS} search legs`); // a refusal: the forage is over for today (this.failedOn), the ladder ends and he goes back to work
      if (!place) return [{label: "walk on, looking for wild food", optional: true, walk: a2 => leg(a2, searchHeading(0, legs++)), reached: a2 => !!mind.nearest(WILD_FOOD_BLOCKS, a2.body, given)}, hunt];
      given.add(place);
      const item = dropOf(place.kind), cell = {x: place.x, y: place.y, z: place.z};
      return [
        {label: `go to the ${saying(place, a.body, now())}`, steps: () => near(cell).map(s => ({...s, optional: true}))}, // a way that is not found is not the errand's end: the place is given up below
        {label: "see whether the plant is still there", steps: a2 => {
          if (!isWild(cell, place.kind)) { mind.gone(place, now(), "nothing left"); return [hunt]; }
          return [...this.picking(a2, e, item, (a3, tried) => this.nextCell(e, mind, kindsOf(item), tried, now, isWild)), {label: "still hungry? look again", steps: a3 => (canEat({hunger: e.bar.hunger + (a3.mealPoints ?? 0)}, pointsOfItem(item)) ? [hunt] : [])}];
        }},
      ];
    }};
    return [hunt];
  }

  /**
   * Command. The nearest remembered plant of the kinds that is still standing and not tried; one that is gone or was tried and not cut is given up in his memory. Mutates his memory.
   * @param {object} e @param {object} mind @param {string[]} kinds @param {Set<string>} tried - cellKeys @param {() => number} now @param {Function} isWild @returns {{x: number, y: number, z: number}|null}
   */
  nextCell(e, mind, kinds, tried, now, isWild) {
    for (;;) {
      const place = mind.nearest(kinds, e.mob.body);
      if (!place) return null;
      const cell = {x: place.x, y: place.y, z: place.z};
      if (isWild(cell, place.kind) && !tried.has(cellKey(cell))) return cell;
      mind.gone(place, now(), isWild(cell, place.kind) ? "could not be picked" : "nothing left");
    }
  }

  /**
   * Query. The steps that pick `item` where `find` says and eat it: the gatherer's forageSteps without its last step (carrying the goods to a crate: not his), then eat what fills the bar.
   * @param {object} a - the actor @param {object} e @param {string} item @param {Function} find @returns {object[]}
   */
  picking(a, e, item, find) {
    const rt = this.rt, desk = this, points = pointsOfItem(item);
    const pick = forageSteps({goods: item, target: itemsToFill(e.bar, points), crate: null, find, near: rt.actors.near, onto: rt.actors.onto, what: item}).slice(0, -1);
    const eat = {label: `eat the ${item}`, steps: b => (b.count(item) > 0 && canEat({hunger: e.bar.hunger + (b.mealPoints ?? 0)}, points) ? [{label: `eat one ${item}`, job: c => {
      c.hold(item); c.hunger = e.bar.hunger + (c.mealPoints ?? 0);
      const job = c.eatJob(), land = job.finish, inv = c.inv;
      job.finish = () => { const result = withPlace([inv], "used", land); /* booked: pack to "eaten" (packdesk wildBite books the same) */ c.mealPoints = (c.mealPoints ?? 0) + points; desk.bites++; desk.biteBy.set(e.person.id, (desk.biteBy.get(e.person.id) ?? 0) + 1); return result; }; // the points reach the bar when the act lands: packmeal.js eatFromPack settles `mealPoints` every frame
      return job;
    }}, eat] : [])};
    return [...pick, eat];
  }

  /**
   * Command. Starts the errand of a person at his duty. Mutates `running`.
   * @param {object} e
   */
  start(e) {
    const actor = this.rt.actors.actorOfPerson(e);
    this.running.set(e.person.id, {errand: new Errand(actor, this.steps(e), bodyWalker(e)), e});
  }

  /**
   * Command. One frame: every body looks round when its time comes; a person at the duty "unfed" with no forage under way starts one; every forage under way goes on. An errand that ends says why in `over` (the duty's stops reads it).
   * @param {number} dt - game seconds
   */
  update(dt) {
    this.look();
    for (const e of this.rt.avatars.entries.values()) {
      const id = e.person.id, task = e.day && currentOf(e.day);
      if (task?.duty === "unfed" && task.kind === "work" && !this.running.has(id) && !this.over.has(id) && e.mob && !this.yields(id) && !this.rt.actors.cooling(id)) this.start(e);
    }
    this.rt.actors.guardEach("forage errand", this.running, (id, run) => { // a run that throws ends alone (actorwork.js guardEach)
      const task = run.e.day && currentOf(run.e.day);
      if (!run.e.mob || task?.duty !== "unfed") { run.errand.walker.release(); run.errand.actor.job = null; this.running.delete(id); this.log.push({id, why: run.e.mob ? "the day took him off the duty (dusk, dark)" : "the body is gone", at: run.errand.now}); return; } // the day ended his duty (the dusk and the dark end it like any work): the errand does not go on beside it
      run.errand.update(dt);
      if (!run.errand.over) return;
      this.running.delete(id);
      this.over.set(id, run.errand.failed ? `failed: ${run.errand.failed.why}` : "ate");
      if (run.errand.failed) { // said in the town log, and no second forage today
        this.failedOn.set(id, this.rt.state.snap.day);
        this.rt.events.push({kind: "stuck", day: this.rt.state.snap.day, town: run.e.town.id, actors: [id], text: `${run.e.person.name} ${run.errand.failed.why}: no more looking for wild food today`, body: true});
      }
      this.log.push({id, why: this.over.get(id), failed: run.errand.failed});
    });
  }
}
