/**
 * The five ages a resident is drawn at, from the sim's own age in years (people(town)[].age): a baby is carried, a child runs about, a youth is nearly grown, an adult, an old person
 * walks slowly. Residents change class as the years go by, so the town visibly grows up. Pure: a class is a function of the age alone.
 *
 * Glossary: class = one row of AGE_CLASSES; look = which figure model the class wears (the game has child, adult and elder figures); scale = size of the figure on top of its look;
 * walk = share of the grown-up walking pace; carrier = the grown-up a baby is carried by.
 * Every age and number here is invented, not approved by owner (the sim itself only knows WORK_AGE 16 and ADULT_AGE 18).
 */
import {hash01} from "./hash.js";

/** The classes by the age they start at (years). */
export const AGE_CLASSES = [
  {name: "baby", from: 0, look: "child", scale: 0.55, walk: 0},
  {name: "child", from: 3, look: "child", scale: 1, walk: 1.2},
  {name: "youth", from: 14, look: "adult", scale: 0.88, walk: 1.1},
  {name: "adult", from: 18, look: "adult", scale: 1, walk: 1},
  {name: "old", from: 60, look: "elder", scale: 0.95, walk: 0.6},
];
/** Ages at which a grown-up is a likely parent of a child (a stand-in parent is picked among these when the sim does not say). */
const PARENT_AGES = [18, 45];

/**
 * Pure function. The class of an age.
 * @param {number} age - years @returns {{name: string, from: number, look: string, scale: number, walk: number}}
 * @example classOf(1).name // "baby"
 * @example classOf(9).name // "child"
 * @example classOf(16).name // "youth"
 * @example classOf(40).name // "adult"
 * @example classOf(72).walk // 0.6
 */
export const classOf = age => [...AGE_CLASSES].reverse().find(c => age >= c.from);

/**
 * Pure function. Who carries or minds a child: the parent the sim's birth event names (a living one), else the head of the child's household (sim v7 `home.head`), else a stand-in picked
 * by the child's id among the grown-ups of the town (so a child always has somebody, and the same somebody every time).
 *
 * @param {{id: number, home?: {head?: number|null}}} person - the child
 * @param {Array<{id: number, age: number}>} people - everyone of the town
 * @param {Map<number, number[]>} [born] - baby id -> parent ids, from the sim's "born" events (parentsFromEvents)
 * @returns {{id: number}|null} null when the town has no grown-up
 * @example parentOf({id: 5}, [{id: 1, age: 30}, {id: 5, age: 1}], new Map([[5, [1]]])).id // 1
 * @example parentOf({id: 5, home: {head: 2}}, [{id: 2, age: 40}, {id: 5, age: 4}]).id // 2
 * @example parentOf({id: 5}, [{id: 5, age: 4}]) // null
 */
export function parentOf(person, people, born = new Map()) {
  const byId = id => people.find(p => p.id === id && p.age >= AGE_CLASSES[2].from);
  const named = (born.get(person.id) ?? []).map(byId).find(Boolean) ?? (person.home?.head != null && person.home.head !== person.id ? byId(person.home.head) : null);
  if (named) return named;
  const grown = people.filter(p => p.age >= PARENT_AGES[0] && p.age < PARENT_AGES[1]), pool = grown.length ? grown : people.filter(p => p.age >= AGE_CLASSES[2].from);
  return pool.length ? pool[Math.floor(hash01(person.id, 41) * pool.length)] : null;
}

/**
 * Pure function. Who the sim says each newborn's parents are: the "born" events (actors [baby, mother, father or household head]).
 * @param {Array<{kind: string, actors: number[]}>} events @returns {Map<number, number[]>}
 * @example parentsFromEvents([{kind: "born", actors: [9, 3, 4]}, {kind: "died", actors: [3]}]).get(9) // [3, 4]
 */
export function parentsFromEvents(events) {
  const out = new Map();
  for (const e of events) if (e.kind === "born") out.set(e.actors[0], e.actors.slice(1));
  return out;
}
