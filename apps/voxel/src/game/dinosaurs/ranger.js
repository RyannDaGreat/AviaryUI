/**
 * The ranger of the Dinosaur Valley outpost: a Buddy trainer (buddies/battle.js) who battles you once, and after that gives quests one at a time.
 * A quest asks you to show the ranger something your Buddies have (a kind at a level, a number of dinosaurs in the Dex, a level); nothing is handed in.
 * Done quests are kept in the roster's `beaten` list (saved with the pack) under the key `quest_<id>`, next to the trainer wins.
 * The valley puts the ranger in with `role: "ranger"` (dinosaurs/valley.js takes it up).
 */

/** The ranger's battle card (buddies/battle.js `Battles.add`): three dinosaurs of rising level. */
export const RANGER = {
  id: "dino_ranger", name: "Ranger Mara",
  party: [{kind: "compsognathus", level: 5}, {kind: "dilophosaur", level: 6}, {kind: "pachycephalosaur", level: 7}],
  lines: {hello: "A trainer in my valley! Show me what your Buddy can do.", next: "Good one. Here comes the next!", win: "Well fought. The valley is yours. Come to me for jobs.", lose: "Rest your Buddies, then try again."},
  reward: [["fossil_bone", 3], ["copper_ball", 3]], ring: [0.85, 0.7, 0.3],
};

/**
 * The quests, in order. `need` is one of: `{kind, level}` (a Buddy of that kind at that level or more), `{dinos}` (that many dinosaur kinds in the Dex),
 * `{level}` (a Buddy of any dinosaur kind at that level or more). `ask` is said while it is open, `thanks` when it is done.
 */
export const QUESTS = [
  {id: "threehorn", ask: "Show me a Three-horn Buddy of level 4 or more. They live by the lake.", thanks: "A fine Three-horn. Take this saddle and ride the big ones.",
    need: {kind: "threehorn", level: 4}, reward: [["saddle", 1]]},
  {id: "dex", ask: "Fill your Dex with 8 kinds of dinosaur. Catch them with Buddyballs.", thanks: "That is a real collection. These skulls are for your museum.",
    need: {dinos: 8}, reward: [["fossil_skull", 2], ["iron_ball", 2]]},
  {id: "veteran", ask: "Raise a dinosaur Buddy to level 10. Fight wild ones and the duel pads.", thanks: "A veteran. You have earned the best ball I have.",
    need: {level: 10}, reward: [["crystal_ball", 2], ["fossil_skull", 1]]},
];

/** The key of a quest in the roster's `beaten` list. @example questKey(QUESTS[0]) // "quest_threehorn" */
export const questKey = q => `quest_${q.id}`;

/**
 * Pure function. Whether a quest's need is met by a roster.
 *
 * @param {{kind?: string, level?: number, dinos?: number}} need
 * @param {{records: Object<string, {kind: string, level: number}>, dex: Object<string, object>}} roster
 * @param {string[]} dinoKinds - the dinosaur kind keys
 * @returns {boolean}
 *
 * @example
 * metBy({kind: "threehorn", level: 4}, {records: {1: {kind: "threehorn", level: 5}}, dex: {}}, ["threehorn"]) // true
 * metBy({kind: "threehorn", level: 4}, {records: {1: {kind: "threehorn", level: 3}}, dex: {}}, ["threehorn"]) // false
 * metBy({dinos: 2}, {records: {}, dex: {raptor: {}, tyrant: {}, sheep: {}}}, ["raptor", "tyrant"]) // true
 * metBy({level: 10}, {records: {1: {kind: "raptor", level: 10}}, dex: {}}, ["raptor"]) // true
 */
export function metBy(need, roster, dinoKinds) {
  const records = Object.values(roster.records);
  if (need.dinos !== undefined) return Object.keys(roster.dex).filter(k => dinoKinds.includes(k)).length >= need.dinos;
  return records.some(r => (need.kind === undefined ? dinoKinds.includes(r.kind) : r.kind === need.kind) && r.level >= need.level);
}

/**
 * Pure function. The first quest a roster has not done, or undefined when all are done.
 * @example nextQuest({beaten: {}}).id // "threehorn"
 * @example nextQuest({beaten: {quest_threehorn: true}}).id // "dex"
 * @example nextQuest({beaten: Object.fromEntries(QUESTS.map(q => [questKey(q), true]))}) // undefined
 */
export const nextQuest = roster => QUESTS.find(q => !roster.beaten[questKey(q)]);
