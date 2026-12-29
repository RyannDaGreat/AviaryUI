// The people() view of a person's close kin, shared by the sim iterations whose npcs have spouse, mother, father and kids (v3, v7): names, ages and, for the dead, the day and cause.
// A view only: nothing here is read by the sim, so no sim hash moves.

/**
 * Pure function. One relative as a view: id, full name, age (null once dead), and for the dead the sim day and cause of death.
 *
 * @param {object[]} npcs - the world's npcs by id
 * @param {number} id - relative's id, or -1 for none
 * @param {(npc: object) => number} ageOf - age in years now
 * @returns {{id: number, name: string, gender: string, age: number|null, alive: boolean, died: number|null, cause: string|null}|null}
 * @example relativeOf([{id: 0, name: "Ada", fam: "Holt", sex: "f", alive: false, died: 40, cause: "old age"}], 0, () => 70) // {id: 0, name: "Ada Holt", gender: "f", age: null, alive: false, died: 40, cause: "old age"}
 * @example relativeOf([], -1, () => 0) // null
 */
export function relativeOf(npcs, id, ageOf) {
  if (id < 0) return null;
  const r = npcs[id];
  return {id, name: r.name + " " + r.fam, gender: r.gender ?? r.sex, age: r.alive ? Math.floor(ageOf(r)) : null, alive: r.alive, died: r.alive ? null : r.died, cause: r.alive ? null : r.cause};
}

/**
 * Pure function. A person's close kin as a view: spouse, mother, father, children (oldest first, as born), and siblings (the other children of the same mother or father).
 *
 * @param {{spouse: number, mother: number, father: number, kids: number[]}} n
 * @param {object[]} npcs @param {(npc: object) => number} ageOf
 * @returns {{spouse: object|null, mother: object|null, father: object|null, kids: object[]}} each relative as relativeOf
 * @example kinOf({spouse: -1, mother: -1, father: -1, kids: []}, [], () => 0) // {spouse: null, mother: null, father: null, kids: [], sibs: []}
 */
export function kinOf(n, npcs, ageOf) {
  const rel = id => relativeOf(npcs, id, ageOf);
  const sibs = [...new Set([n.mother, n.father].filter(id => id >= 0).flatMap(id => npcs[id].kids))].filter(id => id !== n.id);
  return {spouse: rel(n.spouse), mother: rel(n.mother), father: rel(n.father), kids: n.kids.map(rel), sibs: sibs.map(rel)};
}
