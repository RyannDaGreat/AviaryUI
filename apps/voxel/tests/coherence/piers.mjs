// Coherence checker: fishing piers. The generic grounding check calls a deck over water "hanging" (plans.mjs GROUNDED has no pier), so a pier gets its own rules:
// every post goes down to the bed through the water, the head is over water, and a player can walk from the shore to the head, the stall keeper and the fishers.
import {blocks, ID, columnsOfRect} from "./world.mjs";
import {Walker} from "./walk.mjs";
import {postCells} from "../../src/game/structures/pier.js";
import {rotateOffset} from "../../src/game/structures/kit.js";

/** Pure function. Whether a block id is ground a post can stand on: solid, not a liquid, not another post. @example isBed(ID.sand) // true */
const isBed = id => blocks[id].solid && !blocks[id].liquid && id !== ID.oak_log;

/**
 * Query (reads blocks, floods). The rules of a pier plan, as violations:
 * `piers.post_floating` (a post column does not run from the deck down to ground), `piers.head_not_over_water` (no water under the head),
 * `piers.unreachable` (the head, a fisher or the stall keeper cannot be walked to from the shore).
 *
 * @param {object} world - CohWorld
 * @param {Array<{name: string, plan: object}>} plans
 * @param {(v: object) => void} push
 */
export function checkPiers(world, plans, push) {
  for (const {plan} of plans.filter(q => q.name === "pier")) {
    const {x, z, rot, len, P} = plan.spec, tag = `pier@${plan.rect[0]},${plan.rect[1]}`;
    const cell = (u, v, y) => { const [dx, dz] = rotateOffset(u, v, rot); return [x + dx, y, z + dz]; };
    for (const [u, v] of postCells(len)) {
      const [wx, , wz] = cell(u, v, 0);
      let y = P - 1;
      while (y > 0 && world.getBlock(wx, y, wz) === ID.oak_log) y--;
      if (y === P - 1 || !isBed(world.getBlock(wx, y, wz))) { push({kind: "piers.post_floating", x: wx, y, z: wz, note: `${tag}: post at u=${u} v=${v} ends on ${blocks[world.getBlock(wx, y, wz)].key} at y=${y}`}); break; }
    }
    const [hx, , hz] = cell(0, -len - 1, 0);
    let wet = false;
    for (let y = P - 1; y > 0 && !wet; y--) wet = blocks[world.getBlock(hx, y, hz)].liquid === "water";
    if (!wet) push({kind: "piers.head_not_over_water", x: hx, y: P, z: hz, note: `${tag}: no water under the head`});

    const walker = new Walker(world), root = walker.stand(...cell(0, 0, P + 1), 0, 2);
    if (!root) { push({kind: "piers.unreachable", x, y: P, z, note: `${tag}: nowhere to stand at the root of the deck`}); continue; }
    const start = walker.component(...root), joined = s => { const c = s && walker.component(...s); return c && (c === start || (c.open && start.open)); };
    const goals = [["the head", ...cell(0, -len - 1, P + 1)]];
    const spawns = new Set(plan.parts.flatMap(p => columnsOfRect(p.rect).flatMap(([cx, cz]) => world.spawnsOf(cx, cz)))); // the parts share columns
    for (const s of spawns) if (s.kind === "gnome" && s.x >= plan.rect[0] && s.x <= plan.rect[2] && s.z >= plan.rect[1] && s.z <= plan.rect[3]) goals.push([s.shop ? "the stall keeper" : "a fisher", s.x, s.y, s.z]);
    for (const [what, gx, gy, gz] of goals) if (!joined(walker.stand(gx, gy, gz, 1, 2))) push({kind: "piers.unreachable", x: gx, y: gy, z: gz, note: `${tag}: ${what} cannot be walked to from the shore`});
  }
}
