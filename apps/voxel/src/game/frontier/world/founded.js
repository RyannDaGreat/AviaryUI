/**
 * Towns the sim founds after the plan was drawn (the settlers of a crowded town make camp on a free site): the world only knows the plan's towns, so a founded town gets its ground made
 * when it first appears. A small flat pad over the natural land (the cost: a step where it meets higher or lower ground, and trees and rises under it are cut), then the town drawn on it by the
 * same painters as every other town (square, lots, piles, wall), so as its lots grow the camp grows. The repaint items go through live.js like all the others.
 * Switched off by `?founded=0` (the world is then exactly the plan's towns, as before). Every number here is invented, not approved by owner.
 *
 * Glossary: pad = the flat rectangle made under a founded town; tile = the part of a pad inside one 16 x 16 world column (one repaint item, so a pad is painted column by column as columns load).
 */
import {diffTown} from "./live.js";
import {paintTown, paintPadColumn, paintRoadCell} from "./paint.js";

/** Blocks the pad reaches beyond the town's wall (or reach when it has none). */
const PAD_MARGIN = 2;
/** Blocks along the side of a world column. */
const COLUMN = 16;

/**
 * Pure function. The rectangle a founded town's pad covers: its reach (or wall) plus a margin, square round its centre.
 * @param {{cx: number, cz: number, reach: number, wall: number}} town @returns {number[]} [x0, z0, x1, z1]
 * @example padRect({cx: 100, cz: 200, reach: 24, wall: 0}) // [74, 174, 126, 226]
 */
export const padRect = town => { const r = Math.max(town.reach, town.wall) + PAD_MARGIN; return [town.cx - r, town.cz - r, town.cx + r, town.cz + r]; };

/**
 * Pure function. The pad's tiles: one rectangle [x0, z0, x1, z1] for each world column the pad touches, cut to the pad.
 * @param {number[]} rect - [x0, z0, x1, z1] @returns {number[][]}
 * @example padTiles([14, 0, 17, 1]) // [[14, 0, 15, 1], [16, 0, 17, 1]]
 */
export function padTiles([x0, z0, x1, z1]) {
  const tiles = [];
  for (let cz = Math.floor(z0 / COLUMN); cz <= Math.floor(z1 / COLUMN); cz++) for (let cx = Math.floor(x0 / COLUMN); cx <= Math.floor(x1 / COLUMN); cx++)
    tiles.push([Math.max(x0, cx * COLUMN), Math.max(z0, cz * COLUMN), Math.min(x1, cx * COLUMN + COLUMN - 1), Math.min(z1, cz * COLUMN + COLUMN - 1)]);
  return tiles;
}

/**
 * Command. The repaint items of a founded town (in the order they must be painted: pad tiles first, then the square, then lots, piles and wall). Makes the ground's pad when the town needs
 * a bigger one than it has (ground.addPad), so heightAt answers flat there from then on.
 *
 * @param {object} live - live plan town not in the baseline @param {string[]} goods @param {object} ground - makeGround result @param {Set<string>} touched - ids painted earlier
 * @param {Map<number, number[]>} padded - town id -> the rectangle already made flat (updated)
 * @returns {Array<{id: string, sig: string, isBase: boolean, rect: number[], paint: (put: Function) => void}>}
 */
export function foundedItems(live, goods, ground, touched, padded, works = null) {
  const rect = padRect(live), old = padded.get(live.id);
  if (!old || rect[0] < old[0] || rect[1] < old[1] || rect[2] > old[2] || rect[3] > old[3]) { ground.addPad(rect); padded.set(live.id, old ? [Math.min(rect[0], old[0]), Math.min(rect[1], old[1]), Math.max(rect[2], old[2]), Math.max(rect[3], old[3])] : rect); }
  const pad = padTiles(padded.get(live.id)).map(t => ({id: `pad:${live.id}:${t[0]},${t[1]}`, sig: "pad", isBase: false, rect: t, paint: put => { for (let z = t[1]; z <= t[3]; z++) for (let x = t[0]; x <= t[2]; x++) paintPadColumn(put, ground, x, z, live.biome); }}));
  const [sx0, sz0, sx1, sz1] = live.square, bare = {...live, lots: [], wall: 0, wallUnderway: false};
  const square = {id: `square:${live.id}`, sig: "square", isBase: false, rect: [sx0 - 1, sz0 - 1, live.cx + 6, sz1 + 1], paint: put => paintTown(put, () => {}, bare, ground, () => true)};
  return [...pad, square, ...diffTown({...live, lots: [], stock: {}, wall: 0, wallUnderway: false}, live, goods, ground, touched, works)];
}

/**
 * Command. The repaint items for the roads the plan does not have (roads to and from founded towns): the cells are made in the ground once (ground.addRoad, with the next free road index),
 * then one item per built segment draws it as a path, the same way a baseline road grows. Planned but unbuilt stretches are not drawn (the baseline roads show stakes; these show nothing until built).
 *
 * @param {{towns: object[], roads: object[]}} plan - live plan @param {{towns: object[], roads: object[]}} base - the baseline plan @param {object} ground - makeGround result
 * @param {Map<string, number>} index - "a-b" -> road index given so far (updated) @returns {Array<{id: string, sig: string, isBase: boolean, rect: number[], paint: (put: Function) => void}>}
 */
export function foundedRoadItems(plan, base, ground, index) {
  const old = new Set(base.roads.map(r => `${r.a}-${r.b}`)), fresh = plan.roads.filter(r => !old.has(`${r.a}-${r.b}`)), known = new Set(base.towns.map(t => t.id));
  const around = [...base.towns, ...plan.towns.filter(t => !known.has(t.id))], items = [];
  for (const r of fresh) {
    const key = `${r.a}-${r.b}`;
    if (!index.has(key)) { index.set(key, base.roads.length + index.size); ground.addRoad(r, index.get(key), around); }
    const ri = index.get(key);
    r.segs.forEach((seg, si) => {
      const cells = ground.segCells(ri, si);
      if (!seg.built || !cells.length) return;
      const xs = cells.map(c => c.x), zs = cells.map(c => c.z);
      items.push({id: `road:${ri}:${si}`, sig: "built", isBase: false, rect: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)], paint: put => { for (const c of cells) paintRoadCell(put, ground, c, 1); }});
    });
  }
  return items;
}
