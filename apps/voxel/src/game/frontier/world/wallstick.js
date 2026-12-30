/**
 * The wall that stands is the wall that was drawn. The plan (layout.js) works out the wall's size and its gates afresh from every snapshot, from the outermost lot and the roads, and both
 * move by a block or several as the sim's lots come and go (a lot under way appears and disappears). A wall drawn at a new size is a different wall: the old one would stay behind
 * with its holes while the world drew another, and a damaged chunk would be refilled by a repaint. So the world keeps the size and the gates of each wall at the time it was first drawn
 * (the baseline's, or the first live plan that had it) and lays them over every later plan. A second finished ring is a new wall (a new design); a new road is a new gate.
 *
 * Glossary: design = {wall, gates, rings}: the half-size, the gates and the count of finished rings the wall was drawn with.
 */
import {gateWithin, sameGate} from "./walls.js";

/**
 * Pure function. The designs after this plan and the plan's towns with their walls held to the designs.
 *
 * @param {Map<number, {wall: number, gates: object[], rings: number}>} held - designs so far (not changed)
 * @param {Array<{id: number, wall: number, gates: object[], cx: number, cz: number}>} towns - plan towns of the newest snapshot
 * @param {(id: number) => number} ringsOf - finished rings of a town in the snapshot
 * @param {Array<{id: number, wall: number, gates: object[]}>} base - the baseline plan's towns (what the world was drawn with)
 * @returns {{held: Map<number, object>, towns: object[]}} towns are copies with `wall` and `gates` replaced where a design holds
 * @example const r = stickWalls(new Map(), [{id: 0, wall: 30, gates: [], cx: 0, cz: 0}], () => 1, []); r.towns[0].wall // 30
 * @example const r2 = stickWalls(r.held, [{id: 0, wall: 33, gates: [], cx: 0, cz: 0}], () => 1, []); r2.towns[0].wall // 30 (the wall that was drawn)
 * @example stickWalls(r.held, [{id: 0, wall: 33, gates: [], cx: 0, cz: 0}], () => 2, []).towns[0].wall // 33 (a second ring is a new wall)
 */
export function stickWalls(held, towns, ringsOf, base) {
  const next = new Map();
  const out = towns.map(t => {
    if (!t.wall) return t;
    const rings = ringsOf(t.id), baseTown = base.find(b => b.id === t.id), old = held.get(t.id) ?? (baseTown?.wall ? {wall: baseTown.wall, gates: baseTown.gates ?? [], rings} : null);
    const secondRing = old && old.rings >= 1 && rings > old.rings;
    if (!old || secondRing) { next.set(t.id, {wall: t.wall, gates: t.gates, rings}); return t; }
    const gates = [...old.gates];
    for (const g of t.gates) if (!gates.some(h => sameGate(h, g))) gates.push(gateWithin({...t, wall: old.wall}, g));
    next.set(t.id, {wall: old.wall, gates, rings});
    return {...t, wall: old.wall, gates};
  });
  return {held: next, towns: out};
}
