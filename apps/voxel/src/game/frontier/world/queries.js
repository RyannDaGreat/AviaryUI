/**
 * Questions the UI asks the sim worker about the whole event history (simworker.js "query"): the worker is the only place that has it. Each is a function of
 * (sim, args) that returns plain JSON and changes nothing. The answers are made by pure functions (digest.js, storyview.js).
 */
import {digestOf} from "./digest.js";
import {scoreLives, lifeStory, chronicle} from "./storyview.js";

/** Query. The sim's events with their index (position in the full history), oldest first. @param {object} sim @returns {object[]} */
export const indexed = sim => sim.events(0).map((e, index) => ({...e, index}));

/**
 * Query. Every person the sim ever had: {id: {name, born (sim day), alive, sex}}. Read from the sim's world record (`sim.world.npcs`, which v3 to v8 expose though the adapter does
 * not list it); throws for an iteration without one (stories need names and birthdays, and a guess would be a lie).
 * @param {object} sim @returns {Object<number, {name: string, born: number, alive: boolean, sex: string}>}
 */
export function rosterOf(sim) {
  const npcs = sim.world?.npcs;
  if (!npcs) throw new Error("frontier stories: this sim iteration keeps no people record (sim.world.npcs), so it has no life stories");
  return Object.fromEntries(npcs.map(n => [n.id, {name: `${n.name} ${n.fam}`, born: n.born, alive: n.alive, sex: n.sex}]));
}

export const QUERIES = {
  /** Query. Trade flows and big events of every town (digest.js digestOf). */
  digest: sim => digestOf(indexed(sim), sim.snapshot()),
  /** Query. The notable lives, most eventful first (storyview.js scoreLives). */
  lives: sim => scoreLives(indexed(sim), rosterOf(sim), sim.snapshot()),
  /** Query. One person's story (storyview.js lifeStory). @param {object} sim @param {{id: number}} args */
  life: (sim, {id}) => lifeStory(indexed(sim), rosterOf(sim), id, sim.snapshot()),
  /** Query. A town's chronicle, newest year first (storyview.js chronicle). */
  chronicle: (sim, {town}) => chronicle(indexed(sim), town, sim.snapshot()),
  /** Query. Names, birthdays and sex of everyone (rosterOf): the live log links its lines to people with it. */
  roster: sim => rosterOf(sim),
};
