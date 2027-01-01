/**
 * The chest of a workplace: a crate (a real container block, 27 slots) that the town's builders set beside the tool post of a workshop when they build it. It is where a villager's work ends up
 * (the woodcutter's logs, the farmer's harvest): the villager walks to it and puts the goods in with the player's own "put into a container" (actor/actor.js putJob). It is drawn with the town
 * (terrain.js, after paintTown) and NOT inside paintTown, so the recorded look of the towns (tests/frontier_paint_golden.mjs) does not move.
 * Every position and choice here is invented and not approved by owner.
 *
 * Glossary: store = the chest cell of a workplace lot; storeCell = [x, y, z] of that cell (y = the block level the crate stands in).
 */
import {levelOf, idOf} from "./paint.js";
import {sideCell} from "./places.js";
import {kilnFire} from "../../actor/kilnfire.js";

/** The chest block each trade has at its workplace, by job (a job not listed has no chest yet). Invented, not approved by owner. */
export const STORE_OF = {woodcutter: "crate", farmer: "crate", quarrier: "crate", miner: "crate", hunter: "crate", fletcher: "crate", bowyer: "crate", gatherer: "crate"};
/** Cells from the door's outside cell, along the frontage, where the chest stands: next to the tool post (places.js TOOL_SIDE is -3), on the side away from the doorway. Invented, not approved by owner. */
export const STORE_SIDE = -4;

/**
 * Query (reads the switch kilnFire). The chest block of a trade, or undefined: the table STORE_OF, and with the switch on a baker has one too (his logs and wheat for the oven; need13, not approved by the owner).
 * @param {string} job
 * @example chestOf("woodcutter") // "crate"
 * @example chestOf("baker") // undefined (switch off); "crate" with kilnFire on
 */
export const chestOf = job => STORE_OF[job] ?? (kilnFire.enabled && job === "baker" ? "crate" : undefined);

/**
 * Query (reads the switch kilnFire, by chestOf). The cell of the chest of a workplace lot, or null when its trade has none.
 *
 * @param {{x0: number, z0: number, x1: number, z1: number, face: string, y?: number}} lot @param {string} job
 * @returns {{x: number, y: number, z: number}|null}
 * @example storeCell({x0: 10, z0: 10, x1: 16, z1: 16, face: "s"}, "woodcutter") // {x: 9, y: 41, z: 17}
 * @example storeCell({x0: 10, z0: 10, x1: 16, z1: 16, face: "s"}, "smith") // null
 */
export function storeCell(lot, job) {
  if (!chestOf(job)) return null;
  const [x, z] = sideCell(lot, STORE_SIDE);
  return {x, y: levelOf(lot) + 1, z};
}

/**
 * What a trade's builders set beside its chest so the trade can make its own tools with the player's craft verb: block key -> cells from the door along the frontage (as STORE_SIDE). A miner smelts the ingots of his
 * pick at a kiln and makes the pick at a workbench (items.js recipes: copper_ingot at a kiln, copper_pickaxe at a bench). Invented, not approved by owner.
 */
export const STATIONS_OF = {miner: {kiln: STORE_SIDE - 1, workbench: STORE_SIDE - 2, forge: STORE_SIDE - 3}, quarrier: {workbench: STORE_SIDE - 2}, woodcutter: {workbench: STORE_SIDE - 2}, fletcher: {workbench: STORE_SIDE - 2}, bowyer: {workbench: STORE_SIDE - 2}}; // the fletcher and the bowyer craft by the player's recipes (arrows, bow: items.js, at a bench)

/**
 * Pure function. The cell of a station block of a workplace lot, or null when its trade has none.
 *
 * @param {{x0: number, z0: number, x1: number, z1: number, face: string, y?: number}} lot @param {string} job @param {string} key - "kiln" or "workbench"
 * @returns {{x: number, y: number, z: number}|null}
 * @example stationCell({x0: 10, z0: 10, x1: 16, z1: 16, face: "s"}, "miner", "kiln") // {x: 8, y: 41, z: 17}
 * @example stationCell({x0: 10, z0: 10, x1: 16, z1: 16, face: "s"}, "smith", "kiln") // null
 */
export function stationCell(lot, job, key) {
  const side = STATIONS_OF[job]?.[key];
  if (side === undefined) return null;
  const [x, z] = sideCell(lot, side);
  return {x, y: levelOf(lot) + 1, z};
}

/**
 * Pure function. The post of a hunt-job villager at his workplace lot: his crate and (the makers) his workbench, from the lot (the cells paintStores sets), or null when the lot is none of his trade's or has no chest.
 *
 * @param {{kind: string, x0: number, z0: number, x1: number, z1: number, face: string, y?: number}|undefined} lot @param {string} job
 * @returns {{crate: {x: number, y: number, z: number}, bench?: {x: number, y: number, z: number}}|null}
 * @example postOfLot({kind: "workplace:fletcher", x0: 10, z0: 10, x1: 16, z1: 16, face: "s"}, "fletcher").bench // {x: 8, y: 41, z: 17}
 * @example postOfLot({kind: "workplace:smith", x0: 10, z0: 10, x1: 16, z1: 16, face: "s"}, "hunter") // null (not his trade's lot)
 */
export function postOfLot(lot, job) {
  const crate = lot?.kind === `workplace:${job}` ? storeCell(lot, job) : null;
  if (!crate) return null;
  const bench = stationCell(lot, job, "workbench");
  return bench ? {crate, bench} : {crate};
}

/**
 * Command. Sets the crates (and the stations beside them) of a town's workplaces with `put` (the generator's block writer).
 * @param {(x: number, y: number, z: number, id: number) => void} put @param {{lots: Array<{kind: string}>}} town
 */
export function paintStores(put, town) {
  for (const lot of town.lots) {
    const job = lot.kind.startsWith("workplace:") ? lot.kind.slice("workplace:".length) : null, cell = job && storeCell(lot, job);
    if (!cell) continue;
    put(cell.x, cell.y, cell.z, idOf(chestOf(job)));
    for (const key of Object.keys(STATIONS_OF[job] ?? {})) { const s = stationCell(lot, job, key); put(s.x, s.y, s.z, idOf(key)); }
  }
}
