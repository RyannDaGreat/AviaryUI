// A PlanScout for tests that fake a game: its stand-in for the planner worker answers at once, with the code the real worker runs, from the terrain the test already has.
import {PlanScout} from "../src/game/planner.js";
import {cardsOf} from "../src/game/structures/cards.js";

/**
 * Command (makes an object). A scout that answers at once.
 *
 * @param {object} terrain - the generator the test plays on (createTerrain(seed))
 * @returns {PlanScout} for `world.scout` of a stand-in game
 */
export function stubScout(terrain) {
  return new PlanScout(terrain.seed, () => { const w = {postMessage: m => w.onmessage({data: {kind: m.kind, results: cardsOf(terrain, m.kind, m.cells)}}), terminate() {}}; return w; });
}
