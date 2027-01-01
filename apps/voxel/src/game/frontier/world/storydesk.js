/**
 * The story desk: what the Frontier UI (ui/FrontierDock.svelte, FrontierStories.svelte, FrontierPerson.svelte) reads about the towns and the people. It keeps the answers the
 * sim worker gave to questions about the whole history (queries.js), turns them and the snapshot into cards and stories (towncard.js, peoplecard.js, storyview.js), keeps the
 * live log, and owns the camera follow (follow.js) and the labels (labels.js). It decides nothing about the sim: every text is made by the pure functions from the sim's own state.
 *
 * Glossary: digest = trade flows and big events per town (digest.js); plate = the small name plate with a town's one sentence, shown when the player comes into a town;
 * selected = the resident whose click card is up; answer cache = a worker answer with the sim day it was asked on, asked again when stale.
 */
import {townCard} from "./towncard.js";
import {townOf} from "./townof.js";
import {personCard, formerTrade, bodyDoing} from "./peoplecard.js";
import {houseCard, lotNotes} from "./housecard.js";
import {pairBuildings} from "./mend.js";
import {tiesOf} from "./ties.js";
import {BIOME_MATERIALS} from "./palette.js";
import {ID} from "../../blocks.js";
import {plainEvent, liveLine} from "./storyview.js";
import {legAt, whereIn, ownTime, RETIRED_AGE, homeOf} from "./schedule.js";
import {Follow} from "./follow.js";
import {Labels} from "./labels.js";
import {zombieComesBy} from "./scenes/stage.js";
import {bornText} from "./scenes/births.js";

/** Sim days after which a worker answer about the history is asked for again (one year: it changes slowly, and each question reads the whole history). */
const STALE_DAYS = 12;
/** Seconds the plate of a town stays up after the player comes into it. */
const PLATE_SECONDS = 8;
/** Lines the live log keeps in memory (the window shows the newest that fit; at the fastest speed events arrive faster than anyone reads, and memory must not grow for ever). */
const LOG_KEEP = 200;
/** Event kinds that matter to the player wherever they happen, not only in the town they stand in (the road is everyone's business). */
const EVERYWHERE = ["raid", "camp_formed", "camp_cleared", "town_founded"];
/** Key prefixes of the blocks a building is built of (every biome's wall, post and roof, and their stairs and slabs): a click on anything else in a lot (a door, a bed, a chest) keeps its own use. */
const STRUCTURE_PREFIXES = [...new Set(Object.values(BIOME_MATERIALS).flatMap(m => [m.wall, m.post, m.roof]))];
const KEY_OF = id => Object.keys(ID).find(k => ID[k] === id);

export class StoryDesk {
  /** @param {object} rt - the FrontierRuntime (sim, state, townHere, plan, avatars, events, g) */
  constructor(rt) {
    this.rt = rt; this.answers = new Map(); this.pending = new Set();
    this.plateTown = -1; this.plateUntil = 0; this.cardCache = null;
    this.selected = null; this.building = null; this.log = []; this.logSeen = null; // building: the card of the lot last clicked (pickBuilding)
    this.notes = true; // the town name tags and the live log are drawn (toggleNotes)
    this.follow = new Follow(rt); this.labels = new Labels(rt);
  }

  /**
   * Query. A worker answer by key, or undefined while it is not there. Asks the worker again (once at a time per key) when there is none or it is a year old, so a window that
   * keeps asking keeps its text fresh. @param {string} key - cache key @param {string} name - query name (queries.js) @param {object} [args] @returns {any}
   */
  ask(key, name, args) {
    const have = this.answers.get(key), day = this.rt.state?.snap.day ?? 0;
    if ((!have || day - have.day >= STALE_DAYS) && !this.pending.has(key)) {
      this.pending.add(key);
      this.rt.sim.query(name, args).then(value => { this.answers.set(key, {day, value}); this.pending.delete(key); this.cardCache = null; });
    }
    return have?.value;
  }

  /** Query. The digest (trade and big events), asked for when stale. */
  digest() { return this.ask("digest", "digest"); }
  /** Query. The notable lives, most eventful first. */
  lives() { return this.ask("lives", "lives"); }
  /** Query. One person's story. @param {number} id */
  life(id) { return this.ask(`life${id}`, "life", {id}); }
  /**
   * Query. A resident's family and friends as the sim holds them (ties.js tiesOf), or null when they are in no town now. The kin wait for the worker's answer about their life.
   * @param {number} id @returns {ReturnType<typeof tiesOf>|null}
   */
  ties(id) {
    const f = this.find(id);
    return f ? tiesOf(this.life(id), f.person) : null;
  }

  /**
   * Query. The living residents of a town, for the list a player picks someone from: id, name, who (name, age, trade), and what they do now. The notable-lives list holds the dead
   * (a life is only notable after many events), so this is how a player finds someone alive.
   * @param {number} townId @returns {Array<{id: number, name: string, who: string, now: string}>} sorted by name
   */
  residents(townId) {
    return (this.rt.state?.people[townId] ?? []).map(p => this.personView(p.id)).filter(Boolean).map(v => ({id: v.id, name: v.name, who: v.who, now: v.now})).sort((a, b) => a.name.localeCompare(b.name));
  }

  /**
   * Query. What happened in a town today and yesterday: the sim's events of those two days, newest first.
   * @param {number} townId @returns {Array<{day: number, text: string}>}
   */
  today(townId) {
    const day = this.rt.state?.snap.day ?? 0;
    return this.rt.events.filter(e => e.town === townId && e.day >= day - 1).map(e => ({day: e.day, text: plainEvent(e.text)})).reverse();
  }

  /** Query. A town's chronicle. @param {number} town */
  chronicle(town) { return this.ask(`chronicle${town}`, "chronicle", {town}); }

  /** Query. The cards of every living town (cached until the snapshot or an answer changes). @returns {object[]} */
  cards() {
    const snap = this.rt.state?.snap;
    if (!snap) return [];
    const digest = this.digest(), key = `${snap.day}|${this.answers.get("digest")?.day}`;
    if (this.cardCache?.key !== key) this.cardCache = {key, cards: snap.towns.filter(t => t.alive !== false && t.pop > 0).map(t => townCard(t, snap, digest ?? null))};
    return this.cardCache.cards;
  }

  /** Query. The card of one town by id, or undefined. */
  card(id) { return this.cards().find(c => c.id === id); }

  /** Query. The plate to show now: {card} for the town the player came into lately, else null. */
  plate() { return performance.now() < this.plateUntil ? {card: this.card(this.plateTown)} : null; }

  /** Query. A resident of the live state by id: {person, town} (the snapshot town), or null when they are in no town now. @param {number} id */
  find(id) {
    const state = this.rt.state;
    for (const t of this.rt.plan.towns) { const person = state?.people[t.id]?.find(x => x.id === id); if (person) return {person, town: townOf(state.snap, t.id), planTown: t}; }
    return null;
  }

  /**
   * Query. The click card of a resident now: their words (peoplecard.js personCard) from where their schedule has them, and where they are walking to.
   * @param {number} id @returns {object|null} null when they are not in a town (dead or gone)
   */
  personView(id) {
    const f = this.find(id);
    if (!f) return null;
    const av = this.rt.avatars, e = av.entry(f.person, f.planTown), tod = this.rt.timeOfDay(), w = av.placeAt(e, tod);
    const said = av.notes.get(f.person.id) ?? e.goTo?.doing; // words a task puts on the card in place of the plan's (life.js notes: a mend, news of damage, the reason a mend was refused); an errand that owns the body says what its hands do (goTo.doing: "is felling a tree"), not the day's word for the duty it holds ("heading to the market stall": a woodcutter breaking a log by hand)
    const body = e.chat ? {doing: `is talking with ${e.chat.with.person.name}`, dest: null} : said ? {doing: said, dest: null} : bodyDoing(w.doing, w, e.mob ? {x: e.mob.body.x, z: e.mob.body.z, vx: e.mob.body.vx, vz: e.mob.body.vz, moving: e.mob.body.moving, resting: !!e.bd?.resting} : null), doing = body.doing; // the words follow the body, not the plan's leg name (peoplecard.js bodyDoing)
    const dest = body.dest ?? (w.moving ? av.emergent.destinationOf(e) ?? whereIn(e.places, legAt(ownTime(f.person, tod)).name, f.person.away).doing : null); // a body on its own day walks to its task's place, not the clock's next leg
    return {...personCard(f.person, f.town, doing, dest, w.note, f.person.job === "idle" && f.person.age >= RETIRED_AGE ? formerTrade(this.rt.events, id) : null), town: f.town.id, doing, talk: e.chat ? e.lastTalk : e.lastTalk ? {...e.lastTalk, past: true} : null};
  }

  /**
   * Command. A plain click on a creature: when it is one of the Frontier's residents their card goes up. Returns whether it was one.
   * @param {object} mob @returns {boolean}
   */
  pick(mob) {
    if (!mob.frontier) return false;
    this.selected = mob.frontier.id; this.building = null;
    this.freeCursor();
    return true;
  }

  /**
   * Query. What the sim holds of the building on a lot (housecard.js lotNotes): who lives there, what damaged it and when, how its mend goes, who mended it.
   * @param {object} town - plan town @param {object} lot @returns {string[]}
   */
  lotLines(town, lot) {
    const state = this.rt.state, snapTown = townOf(state.snap, town.id), people = state.people[town.id] ?? [], houses = town.lots.filter(l => l.kind === "house");
    const residents = lot.kind === "house" ? people.filter(p => homeOf(houses, p, people)?.lot === lot).map(p => p.name) : [];
    const pair = pairBuildings(town, snapTown).find(q => q.lot === lot);
    const open = [...(this.rt.mender?.structs.values() ?? [])].find(s => s.pair?.lot === lot && s.holes.size); // a hole its household has not mended
    return lotNotes({residents, building: pair?.building ?? null, progress: snapTown.buildings.progress ?? [], events: this.rt.events, townId: town.id, daysPerYear: state.snap.daysPerYear, nameOf: id => this.find(id)?.person.name ?? "someone", mendWhy: open?.mendWhy ?? open?.mendWait ?? null});
  }

  /**
   * Command. A right click on a block of a building: the card of the lot that block stands in (housecard.js) goes up, replacing a resident's card. Returns whether the block is in a lot.
   * @param {number} x - world block x @param {number} z - world block z @param {number} id - the block id there @returns {boolean}
   */
  pickBuilding(x, z, id) {
    const key = KEY_OF(id);
    if (!key || !STRUCTURE_PREFIXES.some(p => key.startsWith(p))) return false;
    for (const town of this.rt.plan.towns) {
      const lot = town.lots.find(l => x >= l.x0 && x <= l.x1 && z >= l.z0 && z <= l.z1);
      if (lot) { const card = houseCard(town, lot); card.lines.push(...this.lotLines(town, lot), ...this.rt.works.cardLines(lot)); this.selected = null; this.building = card; this.freeCursor(); return true; } // plus what the builders are doing on it, and why not when nothing is (works.js)
    }
    return false;
  }

  /** Command. Takes the click card away. */
  deselect() {
    this.selected = null; this.building = null;
    if (this.autoFree && !this.follow.active) this.rt.g.input.setFreeCursor(false); // the card freed the cursor for its buttons: closing it hands the aim back
    this.autoFree = false;
  }

  /** Command. A card with buttons is up: the pointer must be free to click them, as Tab does (input.js setFreeCursor). Remembers it did so, to hand the aim back when the card is closed. */
  freeCursor() {
    const input = this.rt.g.input;
    if (input.freeWanted) return;
    input.setFreeCursor(true); this.autoFree = true;
  }

  /** Query. The lines of the live log to show now, newest first: the real events of the town the player is in, and those that matter everywhere. @returns {object[]} */
  liveLog() { const here = this.rt.townHere().town.id; return this.log.filter(l => l.town === here || l.from === here || EVERYWHERE.includes(l.kind)); }

  /** Command. Shows or hides the notes the Frontier lays over the world: the town name tags and the live log (the key on the shortcut bar). */
  toggleNotes() { this.notes = !this.notes; }

  /** Command. Adds the events that came since the last look to the live log. */
  collectLog() {
    const events = this.rt.events;
    if (this.logSeen === null) { this.logSeen = events.length; return; } // the history before the player arrived is not "happening now"
    const here = this.rt.townHere().town.id;
    for (const e of events.slice(this.logSeen)) {
      const line = liveLine(e);
      if (line && e.kind === "born") line.text = bornText(e, this.rt.state.people[e.town] ?? []); // "a child is born to ..." (the scene acts it, scenes/births.js)
      if (line && e.kind === "hazard" && e.data?.hazard === "zombies" && e.data.victim !== undefined) line.text += ` Tonight at dusk the dead come in by ${zombieComesBy(this.rt.plan.towns.find(t => t.id === e.town), e.index)}.`; // where and when the scene plays (scenes/stage.js)
      const again = line && this.log.some(l => l.day === line.day && l.town === line.town && l.text === line.text); // the same words on the same day print once
      if (line && !again && (line.town === here || line.from === here || EVERYWHERE.includes(line.kind))) this.log.unshift(line);
    }
    this.logSeen = events.length;
    if (this.log.length > LOG_KEEP) this.log.length = LOG_KEEP;
  }

  /** Command. One game step: asks for fresh answers, puts a town's plate up when the player comes into it, collects the live log, moves the camera follow and the labels. @param {number} dt - real seconds */
  update(dt) {
    if (!this.rt.ready || !this.rt.state) return;
    this.digest();
    this.collectLog();
    const {town, inside} = this.rt.townHere();
    if (!inside) { this.plateTown = -1; this.plateUntil = 0; }
    else if (town.id !== this.plateTown) { this.plateTown = town.id; this.plateUntil = performance.now() + PLATE_SECONDS * 1000; } // real time, not game steps: a slow frame rate stretched the steps and the plate never left
    this.follow.update(dt);
    this.labels.update();
  }

  /** Command. Removes everything the desk added to the page and gives the camera back. */
  dispose() { this.follow.dispose(); this.labels.dispose(); }
}
