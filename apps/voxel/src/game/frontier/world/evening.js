/**
 * The evening at home. After supper a household stays at its own door until bed; this file gives those hours something to do with the things of the house lot (homekit.js: the lantern's cell, the bench, the chopping
 * block) and the things the household keeps (the lantern on the peg of the tool post). Each person who is home gets a PLAN of the evening (eveningplans.js) that begins at their doorstep when the evening begins and ends
 * there before bed: the household's keeper takes the lantern from its peg at dusk, sets it down lit at the lantern cell, sits on the bench, then takes it up and hangs it back; the next person of the house sits on the
 * bench beside them. Who the keeper is, how long the evening lasts and where everyone stands is a pure function of the household, the day and the clock, so the same at any speed.
 *
 * Glossary: evening span = the evening leg and the home leg after it (schedule.js LEGS), the hours between supper and bed; u = seconds since this person's evening began (the leg's start, and their start delay or the
 * end of their supper, whichever is later); keeper = the first grown member of a household who is home for the evening: they light the lantern; lit = the lantern block stands at its cell (from the moment the hand lets go
 * until the hand closes on it again); stay = who is home: grown (KID_AGE up), not away, not a performer, not off to call on someone, not a guest of the town's occasion.
 * Every number here not taken from the game is invented and not approved by the owner.
 */
import {stateAt} from "./rigplan.js";
import {keeperPlan, benchPlan, plannedSeconds, handAt} from "./eveningplans.js";
import {housePlaces} from "./places.js";
import {LEGS, visitsOn, homeOf, lotsOf, KID_AGE} from "./schedule.js";
import {sitLift, sitFigure} from "./meals/seatpose.js";
import {sinkTo} from "../../occupations/poses.js";
import {settleJoints} from "../../people/joints.js";
import {BENCH_TOP} from "./meals/hall.js";
import {ITEM} from "../../items.js";
import {inventoryOver} from "../../inventory.js";
import {endow, hasLantern, tend, wantAt, crateKey, LANTERN_ITEM} from "./homelight.js";

/** LEGS indexes of the two legs of the evening span (schedule.js). */
const EVENING_IDX = LEGS.findIndex(l => l.name === "evening"), HOME_IDX = LEGS.findIndex(l => l.name === "home");
/** The word of what a person does (peoplecard.js and thoughts.js know these) by the tag of the plan step they are in; steps with no tag are the walks between and the standing at the door. */
export const EVENING_DOING = {take_lantern: "takes the lantern from its peg", set_lantern: "sets the lantern down", sit: "sits on the bench by the door", take_lamp: "takes up the lantern", hang_lantern: "hangs the lantern on its peg"};
export const WALKING_DOING = "is walking", HOME_DOING = "is at home for the evening";
/** Seconds the evening's plan is kept short of the span's end (the walk in to bed starts at the end of the home leg from the doorstep, so the plan ends there well before), and the least bench time worth a walk to the bench. Not approved by owner. */
const END_MARGIN = 3, LEAST_SIT = 6;
/** Seconds a person takes to settle onto the seat after the turn (the pose blends from standing to sitting over it; the body's rest height blends with it). Not approved by owner. */
export const SIT_DOWN_SECONDS = 0.8;

/**
 * Command. Poses a figure sitting on the bench, over the stance the rig just gave it: every part the seated figure moves turns from where it is to the seated angle by `k` (0 standing .. 1 seated), the hips sink with it.
 * Mutates the figure's parts. Called by Activities.playRig after the rig applied, for a place result whose rig carries `sit`.
 * @param {{model: {parts: object, rig: object}}} mob - the creature @param {number} k - 0..1 how far down
 */
export function sitOver(mob, k) {
  const P = mob.model.parts, {fig} = sitFigure(mob.model.rig);
  for (const [name, r] of Object.entries(fig.angles)) if (P[name]) P[name].rotation.set(...P[name].rotation.toArray().slice(0, 3).map((v, i) => v + (r[i] - v) * k));
  sinkTo(P, fig.drop * k);
  settleJoints(P);
}

export class Evening {
  /** Command. @param {object} avatars - life.js Avatars (rt, g, entries, whereLeg, legSeconds, lagOf) */
  constructor(avatars) { this.av = avatars; this.kits = new WeakMap(); this.homes = new Map(); this.dark = new Map(); this.endowed = new Set(); }

  /** Query. The places of a house lot (places.js housePlaces), worked out once per lot. @param {object} lot @returns {object} */
  placesOf(lot) {
    if (!this.kits.has(lot)) this.kits.set(lot, housePlaces(lot));
    return this.kits.get(lot);
  }

  /**
   * Query. The households of a town for a sim day: the people who share each house lot (schedule.js homeOf, the same lots placesOf gives them), in id order. Kept for the day and the plan.
   * @param {object} town - the live plan's town @returns {Map<object, Array<object>>} lot -> people
   */
  householdsOf(town) {
    const people = this.av.rt.state.people[town.id] ?? [], key = `${this.av.version}|${this.av.rt.state.snap.day}|${people.length}`, kept = this.homes.get(town.id);
    if (kept?.key === key) return kept.table;
    const houses = lotsOf(town, "house").filter(l => l.kind === "house"), table = new Map();
    for (const p of [...people].sort((a, b) => a.id - b.id)) { const home = homeOf(houses, p, people); if (home) table.set(home.lot, [...(table.get(home.lot) ?? []), p]); }
    this.homes.set(town.id, {key, table});
    return table;
  }

  /**
   * Query. Whether a person is home for this evening and gives it to the house: grown, not away, not a performer (they play at the hall), not off to call on someone, not a guest of the town's occasion.
   * @param {object} person @param {object} town @returns {boolean}
   */
  stays(person, town) {
    const guests = this.av.eveningOf(town)?.guests;
    return person.age >= KID_AGE && !person.away && !person.performer && !visitsOn(person, this.av.rt.state.snap.day) && !guests?.has(person.id);
  }

  /**
   * Query. A resident's part in their household's evening: {keeper, seat} or null (not home, no lot, or no seat left on the bench: the bench holds two, the others stand about the door as before).
   * @param {object} e - entry @returns {{keeper: boolean, seat: number}|null}
   */
  roleOf(e) {
    const lot = e.places.homeLot;
    if (!lot) return null;
    const staying = (this.householdsOf(e.town).get(lot) ?? []).filter(p => this.stays(p, e.town)), at = staying.findIndex(p => p.id === e.person.id);
    return at < 0 || at > 1 ? null : {keeper: at === 0, seat: at};
  }

  /**
   * Query. The seconds this resident's evening span has: from when their evening begins (after their start delay and the end of supper) to the end of the home leg, less the margin.
   * @param {object} e @returns {number}
   */
  spanOf(e) {
    const av = this.av, lag = av.lagOf(e, EVENING_IDX)?.lag ?? 0;
    return av.legSeconds(EVENING_IDX) + av.legSeconds(HOME_IDX) - Math.max(e.delay, lag) - END_MARGIN;
  }

  /**
   * Query. The plan of this resident's evening today, kept on the entry for the day: {plan, keeper, tool, times, kit, span} or null (no role, no time, not home at the start of the evening). The bench time is what is
   * left of the span after the walks and the lantern; with less than LEAST_SIT of it the bench is left out, and a keeper with no time even for the lantern does nothing.
   * @param {object} e - entry @returns {object|null}
   */
  timelineOf(e) {
    const day = this.av.rt.state.snap.day, key = `evening${day}|${this.av.version}`;
    if (e.paths.has(key)) return e.paths.get(key);
    const role = this.roleOf(e), start = this.av.whereLeg(e, EVENING_IDX), span = this.spanOf(e);
    let made = null;
    if (role && start.doing === HOME_DOING && !start.hidden) {
      const lot = e.places.homeLot, places = this.placesOf(lot), base = {start: {x: start.spot[0], z: start.spot[1], yaw: 0}, key: `${lot.x0},${lot.z0}`, kit: places.kit, post: places.tool, face: lot.face, ground: places.kit.lantern.y, home: start.spot, seat: role.seat};
      const make = sit => (role.keeper ? keeperPlan({...base, sit}) : benchPlan({...base, sit: sit ?? 0}));
      const sit = span - plannedSeconds(make(0)), plan = sit >= LEAST_SIT ? make(sit) : role.keeper && plannedSeconds(make(null)) <= span ? make(null) : null; // the bench time is what the span has left after the walks and the lantern
      if (plan) made = {plan, keeper: role.keeper, kit: places.kit, tool: places.tool, times: role.keeper ? {takeAt: handAt(plan, "take_lantern"), setAt: handAt(plan, "set_lantern"), takeLampAt: handAt(plan, "take_lamp"), hangAt: handAt(plan, "hang_lantern")} : null, span};
    }
    e.paths.set(key, made);
    return made;
  }

  /**
   * Query. Seconds since this resident's evening began, at a point of the leg the day has them in: from the leg's start, less their start delay or the end of their supper (placeNormal's own `elapsed`), plus the
   * evening leg's length in the home leg.
   * @param {object} e @param {number} idx - EVENING_IDX or HOME_IDX @param {number} raw - seconds into that leg @returns {number}
   */
  uOf(e, idx, raw) {
    const av = this.av, lag = av.lagOf(e, EVENING_IDX)?.lag ?? 0;
    return (idx === HOME_IDX ? av.legSeconds(EVENING_IDX) : 0) + raw - Math.max(e.delay, lag);
  }

  /**
   * Command (sets or clears the real lantern block of the household's cell: the one world change of the evening, in `setLantern`). Where a resident is in the evening and what they do, or null when the ordinary day has
   * them (not at home for the evening, no plan, or the evening has not begun for them).
   *
   * @param {object} e - entry @param {number} idx - the leg's index (EVENING_IDX or HOME_IDX) @param {number} raw - seconds into the leg
   * @returns {object|null} placeAt result with `rig` (the plan and the seconds into it), `exact`, `needs`, and for the bench `lift` and `sit`
   */
  place(e, idx, raw) {
    if (idx !== EVENING_IDX && idx !== HOME_IDX) return null;
    const tl = this.timelineOf(e);
    if (!tl || this.dark.get(crateKey(tl.tool)) === this.av.rt.state.snap.day) return null; // a house with no lantern: nobody sits out in the dark
    const u = this.uOf(e, idx, raw);
    if (u <= 0) return null;
    const st = stateAt(tl.plan, u), step = st.s, sitting = step.tag === "sit", base = {x: st.x, z: st.z, dx: -Math.sin(st.yaw), dz: -Math.cos(st.yaw), moving: st.walking, hidden: false, exact: !st.walking, lift: 0, carry: null, act: null, actT: 0};
    const doing = st.walking ? WALKING_DOING : EVENING_DOING[step.tag] ?? HOME_DOING, rig = {plan: tl.plan, t: u, act: "evening", mode: step.tag ?? (st.walking ? "walk" : "stand")};
    const lamp = tl.keeper ? {tl, u} : null; // for `sync`: the lantern block follows the plan
    if (!sitting) return {...base, doing, rig, lamp};
    const seatAt = Math.min(1, Math.max(0, (st.u - 0.4) / SIT_DOWN_SECONDS)), mob = e.mob, bench = tl.kit.bench;
    return {...base, doing, lamp, rig: {...rig, sit: {k: seatAt, u: st.u}}, lift: seatAt * (mob?.model?.rig ? sitLift(mob.model.rig, BENCH_TOP, mob.model.group.scale.x) : BENCH_TOP), liftTo: BENCH_TOP, // with no drawn body (a query, or a headless town) the seat height stands for the lift, so the layers of people are told apart the same way; liftTo: the full seat height, so bodies.js restTop finds the bench while the lift is still growing
      sit: {top: BENCH_TOP, cell: [Math.floor(bench.x), bench.y, Math.floor(bench.z)]},
      needs: {cell: [Math.floor(bench.x), bench.y, Math.floor(bench.z)], kind: "at", solid: true}};
  }

  /**
   * Command. Keeps the real lantern where the plan has it (homelight.js wantAt: in the crate, in the pack of the keeper, a block at the lamp cell), with the player's verbs (actor/actor.js) of the keeper's
   * body: called by life.js for every resident it places, for a place result of `place` that carries a `lamp`. A refusal (the body is not within reach yet, the dropped lantern is too fresh) is tried again
   * next frame. A house with no lantern anywhere gets no evening at the door (`dark`: house -> day) and a "need" event for the economy. Mutates the world, the crate and the keeper's pack.
   * @param {object} e @param {{lamp: ?{tl: object, u: number}}} where
   */
  sync(e, where) {
    if (!where.lamp || !e.mob || !this.av.rt.actors) return; // a town with no actor layer (the headless match, match/headtown.js) has no verbs to carry a lantern with;  a resident with no body is not in the world to carry anything: nothing is carried there (release gives the lantern back when the body goes)
    const {tl, u} = where.lamp, rt = this.av.rt, actor = rt.actors.actorOf(e.mob), realm = rt.actors.realm, lamp = tl.kit.lantern.lamp;
    endow(realm.containers, tl.tool, this.endowed);
    if (!hasLantern(realm, tl.tool, lamp, actor)) { this.noLight(e, tl); return; }
    e.lanternCrate = tl.tool; // where a lantern in this keeper's pack goes back to: remembered, because the timeline can be null by the time the body is dropped (a later lookup remakes it from a shorter span)
    const r = tend(actor, tl.tool, lamp, wantAt(tl.times, u));
    e.lanternWhy = r.ok ? null : r.why; // the player's refusal, if any (read by the browser checks)
  }

  /**
   * Command. Records that a house has no lantern: the evening at the door is not played for its people today, and a "need" event tells the economy (once for the house each day). Mutates `dark` and `rt.events`.
   * @param {object} e @param {{tool: object}} tl - the timeline `sync` was given (not looked up again: the plan of the day is the one the lantern was wanted by)
   */
  noLight(e, tl) {
    const rt = this.av.rt, day = rt.state.snap.day, key = crateKey(tl.tool);
    if (this.dark.get(key) === day) return;
    this.dark.set(key, day);
    rt.events.push({kind: "need", good: LANTERN_ITEM, day, town: e.town.id, actors: [e.person.id], text: `${e.person.name}'s house has no lantern: no light by the door this evening`});
  }

  /**
   * Command. A body that leaves the scene (life.js drop) cannot carry the lantern on: what its pack holds goes back to the crate of its house. Mutates the crate and the pack.
   * @param {object} e - an entry that still has its body
   */
  release(e) {
    const actors = this.av.rt.actors, actor = actors?.actors.get(e.mob), held = actor?.count(LANTERN_ITEM) ?? 0, tool = held ? e.lanternCrate ?? this.timelineOf(e)?.tool : null;
    if (!held) return;
    if (!tool) throw new Error(`evening: ${e.person.name} carries a lantern but has no evening plan with a crate to give it back to`);
    actor.inv.remove(LANTERN_ITEM, held);
    inventoryOver(actors.realm.containers.get(crateKey(tool))).add(ITEM[LANTERN_ITEM], held);
  }
}

