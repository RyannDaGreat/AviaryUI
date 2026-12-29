/**
 * Graves: every resident the sim logs as dead (a "died" event of the town) gets a headstone in the town's graveyard, a strip of ground just outside the town's reach on its south side, laid in rows.
 * They are drawn through the same repaint items as the lots (live.js setGraves), so a death shows as a new stone while you watch and the graveyard grows over the years. Only deaths the runtime has seen
 * are drawn (the first state carries the newest 200 events of the pre-sim; older ones are not in the log). A funeral gathers at the newest grave (schedule.js alarmOf).
 * Every distance and size here is invented, not approved by owner.
 *
 * Glossary: graveyard = the rows of headstones of one town; row = GRAVES_PER_ROW headstones along x.
 */
import {GROUND_Y, idOf} from "./paint.js";

/** Blocks from the town's reach (or wall) to the first row, between one headstone and the next, and headstones per row (a row is 2 * 8 blocks wide, about a lot and a half). */
export const GRAVE_GAP = 4, GRAVE_STEP = 2, GRAVES_PER_ROW = 8;
/** How high a headstone stands (blocks above the ground). */
const STONE_HEIGHT = 2;

/**
 * Pure function. The "died" events of one town, in order (a grave each).
 * @param {Array<{kind: string, town: number, index: number}>} events @param {number} townId @returns {object[]}
 * @example deathsOf([{kind: "died", town: 1, index: 3}, {kind: "died", town: 2, index: 4}, {kind: "born", town: 1, index: 5}], 1).length // 1
 */
export const deathsOf = (events, townId) => events.filter(e => e.kind === "died" && e.town === townId);

/**
 * Pure function. Where the nth grave of a town is: the block cell of its headstone.
 * @param {{cx: number, cz: number, reach: number, wall: number}} town @param {number} n - 0, 1, 2... @returns {number[]} [x, z]
 * @example graveSpot({cx: 100, cz: 200, reach: 40, wall: 0}, 0) // [92, 244]
 * @example graveSpot({cx: 100, cz: 200, reach: 40, wall: 0}, 9) // [94, 246]
 */
export function graveSpot(town, n) {
  const edge = Math.max(town.reach, town.wall) + GRAVE_GAP, row = Math.floor(n / GRAVES_PER_ROW), col = n % GRAVES_PER_ROW;
  return [town.cx - GRAVES_PER_ROW + col * GRAVE_STEP, town.cz + edge + row * GRAVE_STEP];
}

/**
 * Command. The repaint items (live.js shape) for the graves of the living towns: one headstone per death, a stone block over a gravel patch.
 * @param {{towns: Array<{id: number, cx: number, cz: number, reach: number, wall: number}>}} plan - live plan @param {object[]} events @param {{heightAt: (x: number, z: number) => number}} ground
 * @returns {Array<{id: string, sig: string, isBase: boolean, rect: number[], paint: (put: Function) => void}>}
 * @example graveItems({towns: [{id: 1, cx: 0, cz: 0, reach: 10, wall: 0}]}, [{kind: "died", town: 1, index: 0}], {heightAt: () => 40})[0].id // "grave:1:0"
 */
export function graveItems(plan, events, ground) {
  const items = [];
  for (const town of plan.towns) deathsOf(events, town.id).forEach((e, n) => {
    const [x, z] = graveSpot(town, n);
    items.push({id: `grave:${town.id}:${n}`, sig: "grave", isBase: false, rect: [x, z, x, z], paint: put => {
      const y = ground.heightAt(x, z) + 1;
      put(x, y - 1, z, idOf("gravel")); put(x, y - 1, z + 1, idOf("gravel")); // the mound
      for (let h = 0; h < STONE_HEIGHT; h++) put(x, y + h, z, idOf("cobble"));
    }});
  });
  return items;
}
