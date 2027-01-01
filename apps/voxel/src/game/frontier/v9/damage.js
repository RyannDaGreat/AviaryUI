// Play-god and block-loss damage to one building (v7 bf61a0b95, ported to v8): the demo's mend.js sends damage_building when real blocks of a house are gone.
// mend1: the town wall (a "ring" building) can be damaged too, and the command may name the person who saw the damage (the event then says who noticed it).
import {ID, JOBS, BUILD, REPAIR_SHARE, RING_COST} from "./data.js";
import {log, addProject, houseSpec, scaled, nameOf} from "./sim.js";
import * as bl from "./buildings.js";

/**
 * Pure function. What mending a share of a town's wall costs: stone and labor of a new ring (its cost grows with the ring's number, sim.js wallOrClearing) times the share.
 * Like scaled(): whole units, rounded up, so even a small hole costs one stone and one day.
 * @param {number} ordinal - 1 for the first ring built, 2 for the second @param {number} k - share of a new ring
 * @returns {{plots: number, cost: {stone: number}, labor: number}}
 * @example ringSpec(1, 0.5 * 0.25) // {plots: 0, cost: {stone: 5}, labor: 4}
 * @example ringSpec(2, 0.01) // {plots: 0, cost: {stone: 1}, labor: 1}
 */
export const ringSpec = (ordinal, k) => scaled({cost: {stone: RING_COST.stone * ordinal}, labor: RING_COST.labor * ordinal}, k);

/**
 * Pure function. The words for the event of damage: who saw it (when someone did) and what lost how much.
 * @param {string} subject - "a house in Coldfield", "the wall of Coldfield" @param {number} damage - share lost so far, 0..1 @param {string|null} by - the name of the person who saw it, or null
 * @returns {string}
 * @example damageText("a house in Coldfield", 0.25, null) // "A house in Coldfield lost 25 percent of its blocks"
 * @example damageText("the wall of Coldfield", 0.1, "Edda Carter") // "Edda Carter saw that the wall of Coldfield lost 10 percent of its blocks"
 */
export const damageText = (subject, damage, by) => (by ? by + " saw that " + subject : subject[0].toUpperCase() + subject.slice(1)) + " lost " + Math.round(damage * 100) + " percent of its blocks";

/**
 * Command. A standing building loses a share of its blocks. A share of 1 (or more) ruins it like a storm does (counts move, an urgent repair project of REPAIR_SHARE of a new
 * building is queued). A smaller share leaves it standing and in use with b.damage = the share lost so far, and queues a "mend" repair project (p.mend = the building id) whose
 * cost and labor are REPAIR_SHARE * share of a new building. Builders do it like any project (materials, someone who can lead it); sim.js finish clears b.damage when it is done.
 * A town wall ring is never ruined: damage 1 is a wall breached everywhere, mended by a "mend" project of stone and labor (ringSpec); its only effect in the sim is that sim.js ringProtection
 * counts it for less in the zombie night chance.
 * Mutates w (building record, an older mend of it replaced, a "hazard" event, a project; a full loss also logs "building_destroyed" and moves the town's counts).
 * @param {object} w - world @param {object} t - town @param {number} id - building id (t.built[i].id) @param {number} lost - share of the building's blocks lost, in (0, 1]
 * @param {number} [by] - id of the person who saw the damage (the event names them and lists them as its actor); omitted: nobody in particular
 * @returns {object} the building record
 * @throws {Error} unknown or ruined building; lost not above 0; a kind that cannot be damaged (library, food works); a witness who is not a person
 * @example damageBuilding(w, t, 7, 0.25) // house 7 stays standing with damage 0.25, a mend project of an eighth of a house is queued
 */
export function damageBuilding(w, t, id, lost, by) {
  if (!t) throw new Error("frontier v9: damage_building names a town that does not exist");
  const b = t.built.find(x => x.id === id);
  if (!b) throw new Error("frontier v9: " + t.name + " has no building " + id);
  if (b.ruined) throw new Error("frontier v9: building " + id + " of " + t.name + " is already ruined");
  if (!(lost > 0)) throw new Error("frontier v9: damage must be above 0, got " + lost);
  const ring = b.kind === "ring", ruinable = b.kind === "house" || b.kind === "workplace" || b.kind === t.venue;
  if (!ruinable && !ring) throw new Error("frontier v9: the sim cannot damage a " + b.kind + " yet (only houses, workplaces, the venue and the town wall)");
  const witness = by === undefined ? null : w.npcs[by];
  if (by !== undefined && !witness) throw new Error("frontier v9: damage_building names a witness " + by + " who is not a person");
  const was = bl.stateOf(b);
  b.damage = Math.min(1, (b.damage || 0) + lost);
  bl.damaged(w, t, b, was, "damage"); // buildings.js: the items the building no longer holds are destroyed (a damage of 1 holds what a ruin does)
  const subject = ring ? "the wall of " + t.name : "a " + (b.kind === "workplace" ? JOBS[b.job] + "s' workshop" : b.kind) + " in " + t.name;
  const ev = log(w, "hazard", t.id, witness ? [witness.id] : [], -1, damageText(subject, b.damage, witness ? nameOf(witness) : null), {hazard: "damage", building: id, damage: b.damage, ...(ring ? {wall: true} : {}), ...(witness ? {witness: witness.id} : {})});
  for (const p of t.projects) if (p.mend === id) bl.dropped(w, t, p); // buildings.js: what was laid in the replaced mend is lost
  t.projects = t.projects.filter(p => p.mend !== id); // an older mend of this building is replaced by one for the new total
  if (ring) {
    const ordinal = t.built.filter(x => x.kind === "ring" && !x.ruined).indexOf(b) + 1;
    addProject(t, {kind: "repair", what: "ring", mend: id, urgent: true, cause: ev}, ringSpec(ordinal, REPAIR_SHARE * b.damage));
    return b;
  }
  const what = b.kind === "workplace" ? "workplace" : b.kind === "house" ? "house" : "venue";
  const household = ID.v9.mendUpkeep && b.kind === "house" ? {household: true} : {}; // mendUpkeep: a hole in a house is the household's to mend (sim.js householdMend), as in the near
  const specOf = k => b.kind === "house" ? houseSpec(t, k) : scaled(b.kind === "workplace" ? BUILD.workplace : BUILD[t.venue], k);
  if (b.damage < 1) { addProject(t, {kind: "repair", what, job: b.job, mend: id, urgent: true, cause: ev, ...household}, specOf(REPAIR_SHARE * b.damage)); return b; }
  b.damage = 0; b.ruined = true; // fully lost: the ordinary ruin path (a full repair project)
  if (b.kind === "house") { t.houses--; t.ruinedHouses++; }
  else if (b.kind === "workplace") { t.workplaces[b.job]--; t.ruinedWork[b.job] = (t.ruinedWork[b.job] || 0) + 1; }
  else t.venueRuined = true;
  const full = specOf(REPAIR_SHARE);
  addProject(t, {kind: "repair", what, job: b.job, urgent: true, cause: ev, ...(b.kind === "house" ? {cabin: full.cabin} : {})}, full);
  log(w, "building_destroyed", t.id, [], ev, "A " + b.kind + " in " + t.name + " was destroyed", {count: 1, building: id});
  return b;
}
