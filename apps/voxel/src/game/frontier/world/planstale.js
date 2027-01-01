/**
 * Whether the town plan the world was built from (the baked plan: terrain.frontierPlan) is the one the sim lives in (the live plan). When the sim's defaults change and the plan is not baked again,
 * the people have work lots and homes the land never got: bodies are put where nothing was built. This module only counts; runtime.js says it loudly.
 *
 * Glossary: baked plan = the plan the land was built from; live plan = the plan of the sim's own year-100 state the people live in; lot key = kind and corners of a lot (the same lot in both plans has the same key).
 */

/**
 * Pure function. The key a lot has in both plans: its kind and its four corners.
 * @param {{kind: string, x0: number, z0: number, x1: number, z1: number}} lot @returns {string}
 * @example lotKey({kind: "workplace:farmer", x0: 785, z0: 348, x1: 790, z1: 353}) // "workplace:farmer@785,348..790,353"
 */
export const lotKey = lot => `${lot.kind}@${lot.x0},${lot.z0}..${lot.x1},${lot.z1}`;

/**
 * Pure function. How many lots of the two plans differ: the lots in only one plan, over all the lots in either (towns met by id).
 * @param {{towns: Array<{id: number, lots: object[]}>}} baked @param {{towns: Array<{id: number, lots: object[]}>}} live
 * @returns {{differ: number, total: number, towns: Array<{id: number, differ: number, total: number}>}}
 * @example planStaleness({towns: [{id: 0, lots: [{kind: "house", x0: 1, z0: 1, x1: 4, z1: 4}, {kind: "inn", x0: 6, z0: 1, x1: 9, z1: 4}]}]}, {towns: [{id: 0, lots: [{kind: "house", x0: 1, z0: 1, x1: 4, z1: 4}, {kind: "inn", x0: 7, z0: 1, x1: 10, z1: 4}]}]}) // {differ: 2, total: 3, towns: [{id: 0, differ: 2, total: 3}]}
 */
export function planStaleness(baked, live) {
  const towns = live.towns.map(t => {
    const a = new Set((baked.towns.find(b => b.id === t.id)?.lots ?? []).map(lotKey)), b = new Set(t.lots.map(lotKey)), both = [...b].filter(k => a.has(k)).length;
    return {id: t.id, differ: a.size + b.size - 2 * both, total: a.size + b.size - both};
  });
  return {differ: towns.reduce((s, t) => s + t.differ, 0), total: towns.reduce((s, t) => s + t.total, 0), towns};
}

/**
 * Pure function. The sentence for a stale plan, or null when the plans agree.
 * @param {{differ: number, total: number}} staleness @returns {string|null}
 * @example staleWords({differ: 89, total: 101}) // "this world's town plan is stale: 89 of 101 lots differ; re-bake needed"
 * @example staleWords({differ: 0, total: 65}) // null
 */
export const staleWords = ({differ, total}) => (differ ? `this world's town plan is stale: ${differ} of ${total} lots differ; re-bake needed` : null);
