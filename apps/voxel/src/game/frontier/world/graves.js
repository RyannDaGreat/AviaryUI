/**
 * Graves: every resident the sim logs as dead (a "died" event of the town) gets a grave plot (a mound of earth; a stone only when someone places one) in the town's graveyard (graveground.js: the ground the town plan chose for it), laid in rows.
 * They are drawn through the same repaint items as the lots (live.js setGraves), so a death shows as a new mound while you watch and the graveyard grows over the years. Only deaths the runtime has seen
 * are drawn (the first state carries the newest 200 events of the pre-sim; older ones are not in the log). A funeral gathers at the newest grave (schedule.js alarmOf).
 * Every distance and size here is invented, not approved by owner.
 *
 * Glossary: graveyard = the rows of graves of one town; row = GRAVES_PER_ROW graves along x; plot = the cell where the stone would stand (graveSpot).
 */
import {GROUND_Y, idOf} from "./paint.js";
import {GRAVE_GAP, GRAVE_STEP, GRAVES_PER_ROW, graveSpotIn} from "./graveground.js";

export {GRAVE_GAP, GRAVE_STEP, GRAVES_PER_ROW}; // the sizes live in graveground.js (the plan chooses the ground)

/**
 * Pure function. The "died" events of one town, in order (a grave each).
 * @param {Array<{kind: string, town: number, index: number}>} events @param {number} townId @returns {object[]}
 * @example deathsOf([{kind: "died", town: 1, index: 3}, {kind: "died", town: 2, index: 4}, {kind: "born", town: 1, index: 5}], 1).length // 1
 */
export const deathsOf = (events, townId) => events.filter(e => e.kind === "died" && e.town === townId);

/**
 * Pure function. Where the nth grave of a town is: the block cell of its headstone, in the town's graveyard (town.grave, the rectangle the town plan chose: graveground.js). Throws for a town with no graveyard.
 * @param {{grave: number[]}} town - plan town (layout.js townPlan) @param {number} n - 0, 1, 2... @returns {number[]} [x, z]
 * @example graveSpot({grave: [92, 244, 107, 283]}, 0) // [92, 244]
 * @example graveSpot({grave: [92, 244, 107, 283]}, 9) // [94, 246]
 */
export function graveSpot(town, n) {
  if (!town.grave) throw new Error(`frontier graves: town ${town.id ?? "?"} has no graveyard in its plan (layout.js townPlan makes one)`);
  return graveSpotIn(town.grave, n);
}

/**
 * Command. The repaint items (live.js shape) for the graves of the living towns: one grave per death: the mound, a gravel patch of filled earth. NO stone is painted (main's ruling 12-30, not approved by the owner): a stone stands on a grave only when someone PLACES one (burial.js).
 * @param {{towns: Array<{id: number, grave: number[]}>}} plan - live plan @param {object[]} events @param {{heightAt: (x: number, z: number) => number}} ground
 * @param {Set<number>} [awaiting] - ids of the dead whose bodies are not buried yet: no grave is drawn for them
 * @returns {Array<{id: string, sig: string, isBase: boolean, rect: number[], paint: (put: Function) => void}>}
 * @example graveItems({towns: [{id: 1, grave: [0, 20, 15, 59]}]}, [{kind: "died", town: 1, index: 0}], {heightAt: () => 40})[0].id // "grave:1:0"
 */
export function graveItems(plan, events, ground, awaiting = new Set()) {
  const items = [];
  for (const town of plan.towns) deathsOf(events, town.id).forEach((e, n) => {
    if (awaiting.has(e.actors?.[0])) return; // the body lies unburied (deaths.js): the grave is not drawn before anyone is buried there; its place (the index n) stays reserved
    const [x, z] = graveSpot(town, n);
    items.push({id: `grave:${town.id}:${n}`, sig: "grave", isBase: false, rect: [x, z, x, z], paint: put => {
      const y = ground.heightAt(x, z) + 1;
      put(x, y - 1, z, idOf("gravel")); put(x, y - 1, z + 1, idOf("gravel")); // the mound
    }});
  });
  return items;
}
