// The vehicles of the military places (army camp, police station, checkpoint, gun shop) come from the planner worker as plan cards (vehicles/index.js load), not from a plan
// made on the page's thread (a cold cell took up to a second of one frame).
//  - on 3 seeds, over a grid of cells, every plan has a card, and the vehicles the card gives are the vehicles of the plan (what the old code spawned),
//  - `load` spawns them once, and a cell the worker has not answered for goes back to the end of the queue and is spawned after the answer.
// Run: node tests/vehicle_cards.mjs     Exit code 1 when a check fails.
import {Vehicles, spawnKey} from "../src/game/vehicles/index.js";
import {planAt} from "../src/game/structures.js";
import {NATURAL} from "../src/game/structures/kinds.js";
import {cardsOf} from "../src/game/structures/cards.js";
import {PlanScout} from "../src/game/planner.js";
import {createTerrain} from "../src/game/terrain.js";
import {ERA_VARIETY} from "../src/game/world/era.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };
const json = JSON.stringify, KINDS = ["army_camp", "police_station", "checkpoint", "gun_shop"];

/** Command. A scout whose stand-in worker answers at once, or holds its answers until `release()`. */
const scoutOf = (gen, hold = false) => {
  const held = [];
  const scout = new PlanScout(gen.seed, () => { const w = {postMessage: m => { const answer = () => w.onmessage({data: {kind: m.kind, results: cardsOf(gen, m.kind, m.cells)}}); hold ? held.push(answer) : answer(); }, terminate() {}}; return w; }, gen.era);
  return {scout, release: () => { while (held.length) held.shift()(); }};
};
/** Command. Runs Vehicles.load on a stand-in that records what it spawns: [[kind, centre, yaw, palette, key], ...]. */
const loadOn = (scout, items) => {
  const spawned = [], host = {g: {world: {scout}}, pending: [...items], seen: null, spawned: new Set(), spawn: (kind, centre, yaw, palette, key) => spawned.push([kind, centre, yaw, palette, key])};
  return {host, spawned, step: () => { const next = host.pending.shift(); if (next) Vehicles.prototype.load.call(host, next); }};
};

for (const seed of [1, 2, 3]) {
  const oldGen = createTerrain(seed, ERA_VARIETY), {scout} = scoutOf(createTerrain(seed, ERA_VARIETY));
  let cells = 0, withVehicles = 0, same = true;
  for (const name of KINDS) {
    const cell = NATURAL.find(k => k.name === name).cell, range = Math.ceil(2400 / cell);
    for (let iz = -range; iz <= range; iz++) for (let ix = -range; ix <= range; ix++) {
      cells++;
      const plan = planAt(oldGen, name, ix, iz), [card] = scout.cells(name, [[ix, iz]]);
      if (!plan !== !card || (plan && json(plan.vehicles ?? []) !== json(card.vehicles ?? []))) { same = false; console.log("  differs", name, ix, iz); }
      if (plan?.vehicles?.length) withVehicles++;
    }
  }
  check(`seed ${seed}: the cards of ${cells} cells give the vehicles of the plans (${withVehicles} cells carry some)`, same);
}

{ // load spawns each vehicle once, and a cell not yet answered is carried
  const seed = 1, oldGen = createTerrain(seed, ERA_VARIETY);
  let found = null;
  for (const name of KINDS) { const cell = NATURAL.find(k => k.name === name).cell; for (let iz = -6; iz <= 6 && !found; iz++) for (let ix = -6; ix <= 6 && !found; ix++) if (planAt(oldGen, name, ix, iz)?.vehicles?.length) found = {name, ix, iz, plan: planAt(oldGen, name, ix, iz)}; }
  check("a cell with vehicles exists on seed 1 for the load check", !!found);
  if (found) {
    const {name, ix, iz, plan} = found, want = plan.vehicles.map((v, n) => [v.kind, [v.x, v.y, v.z], v.yaw, v.palette, spawnKey(name, ix, iz, n)]);
    const slow = scoutOf(createTerrain(seed, ERA_VARIETY), true), run = loadOn(slow.scout, [{name, ix, iz}]);
    run.step(); run.step();
    check("while the worker is busy nothing is spawned and the cell stays queued", run.spawned.length === 0 && run.host.pending.length === 1 && !run.host.seen?.has(`${name}:${ix},${iz}`));
    slow.release(); run.step(); run.step();
    check("after the answer the vehicles of the plan are spawned, once, and the queue is empty", json(run.spawned) === json(want) && run.host.pending.length === 0, `${run.spawned.length} of ${want.length}`);
  }
}

{ // scan asks the cards a card's time ahead, and queues only the cells within the scan radius
  const seed = 1, {scout, release} = scoutOf(createTerrain(seed, ERA_VARIETY), true);
  const host = {g: {player: {body: {x: 0, z: 0}}, world: {scout, topSpeed: 6.6}}, pending: [], seen: null};
  Vehicles.prototype.scan.call(host);
  const inRadius = host.pending.length, asked = scout.asked.size;
  const flat = {g: {player: {body: {x: 0, z: 0}}, world: {scout: scoutOf(createTerrain(seed, ERA_VARIETY), true).scout, topSpeed: 0}}, pending: [], seen: null};
  Vehicles.prototype.scan.call(flat);
  check("scan with a top speed asks more cards (a card's time ahead) than a player standing still, and queues the same cells", asked > flat.g.world.scout.asked.size && inRadius === flat.pending.length, `asked ${asked} against ${flat.g.world.scout.asked.size}, queued ${inRadius}`);
  release();
}

process.exit(failed ? 1 : 0);
