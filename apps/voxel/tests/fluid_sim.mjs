// Fluid sim reactions (sim.js) on a tiny world in memory: water touching a lava source hardens it to cinder glass, water touching
// flowing lava hardens it to rubble, both whichever liquid moved, each with the quench hook (hiss and steam); two water sources make a
// third between them. Run: node tests/fluid_sim.mjs     Exit code 1 when a check fails.
import {Sim, quenchedId, holdsWater} from "../src/game/sim.js";
import {ID, blocks} from "../src/game/blocks.js";

/** Game seconds the sim runs in each scene: enough for a few flow steps (sim.js FLOW_DELAY). */
const RUN_SECONDS = 3, STEP = 1 / 20;

/** Command (allocates). A world of a stone floor at y 0 and air above, with the cells given as [x, y, z, id]. */
function tinyWorld(cells) {
  const map = new Map(cells.map(([x, y, z, id]) => [`${x},${y},${z}`, id]));
  return {
    getBlock: (x, y, z) => map.get(`${x},${y},${z}`) ?? (y <= 0 ? ID.stone : 0),
    setBlock(x, y, z, id) { const old = this.getBlock(x, y, z); map.set(`${x},${y},${z}`, id); return old; },
  };
}

/** Command. Runs a scene: wakes the given cells and steps the sim; returns the world and the quench calls. */
function run(cells, wake) {
  const world = tinyWorld(cells), quenched = [];
  const sim = new Sim(world, {onBreak: () => {}, sound: () => {}, landed: () => {}, quench: (x, y, z) => quenched.push([x, y, z])});
  for (const [x, y, z] of wake) sim.notify(x, y, z);
  for (let t = 0; t < RUN_SECONDS; t += STEP) sim.update(STEP);
  return {world, quenched};
}

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };
const name = id => blocks[id].key;

check("quenchedId: a source cools to cinder glass, flowing lava to rubble", quenchedId(8) === ID.cinder_glass && quenchedId(3) === ID.rubble);
{
  const {world, quenched} = run([[0, 1, 0, ID.lava_8], [1, 1, 0, ID.water_8]], [[1, 1, 0]]);
  check("water beside a lava source turns it to cinder glass", world.getBlock(0, 1, 0) === ID.cinder_glass, name(world.getBlock(0, 1, 0)));
  check("the reaction calls the quench hook at the lava cell", quenched.some(([x, y, z]) => x === 0 && y === 1 && z === 0), JSON.stringify(quenched));
}
{
  const {world} = run([[0, 1, 0, ID.lava_5], [1, 1, 0, ID.water_8]], [[0, 1, 0]]);
  check("flowing lava that touches water turns to rubble", world.getBlock(0, 1, 0) === ID.rubble, name(world.getBlock(0, 1, 0)));
}
{
  const {world} = run([[0, 1, 0, ID.lava_8], [0, 2, 0, ID.water_8], [1, 1, 0, ID.stone], [-1, 1, 0, ID.stone], [0, 1, 1, ID.stone], [0, 1, -1, ID.stone]], [[0, 2, 0]]);
  check("water poured on top of a lava source hardens it (never a green blend of water over lava)", world.getBlock(0, 1, 0) === ID.cinder_glass, name(world.getBlock(0, 1, 0)));
}
{
  const {world} = run([[0, 1, 0, ID.water_8], [2, 1, 0, ID.water_8], [1, 1, 0, ID.water_7]], [[1, 1, 0]]);
  check("two water sources make a third between them", world.getBlock(1, 1, 0) === ID.water_8, name(world.getBlock(1, 1, 0)));
}
{ // breaking a plant that stands in water leaves water, never an air pocket
  const sea = [[0, 1, 0, ID.water_8], [2, 1, 0, ID.water_8], [1, 2, 0, ID.water_8], [1, 0, 0, ID.sand]];
  for (const key of ["kelp", "seaweed", "coral_fan_pink", "coral_fan_orange", "coral_fan_blue"]) {
    const world = tinyWorld([...sea, [1, 1, 0, ID[key]]]);
    const sim = new Sim(world, {onBreak: () => {}, sound: () => {}, landed: () => {}, quench: () => {}});
    sim.set(1, 1, 0, 0);
    check(`breaking ${key} in the sea leaves a water source`, world.getBlock(1, 1, 0) === ID.water_8, name(world.getBlock(1, 1, 0)));
  }
  const world = tinyWorld([[1, 1, 0, ID.stone]]);
  new Sim(world, {onBreak: () => {}, sound: () => {}, landed: () => {}, quench: () => {}}).set(1, 1, 0, 0);
  check("breaking stone leaves air", world.getBlock(1, 1, 0) === 0);
  const pool = tinyWorld([[1, 1, 0, ID.water_8]]);
  new Sim(pool, {onBreak: () => {}, sound: () => {}, landed: () => {}, quench: () => {}}).set(1, 1, 0, 0);
  check("scooping a water cell really empties it", pool.getBlock(1, 1, 0) === 0);
  check("holdsWater: plants and waterlogged twins, not water or stone", holdsWater(ID.kelp) && holdsWater(ID.coral_fan_pink) && !holdsWater(ID.water_8) && !holdsWater(ID.stone) && !holdsWater(0) && !holdsWater(-1));
}
{
  // sand dropped 3 cells above the floor lands once, at the cell on the floor (the landed hook: thud and dust)
  const world = tinyWorld([[0, 4, 0, ID.sand]]), landed = [];
  const sim = new Sim(world, {onBreak: () => {}, sound: () => {}, landed: (x, y, z, id) => landed.push([x, y, z, id]), quench: () => {}});
  sim.notify(0, 4, 0);
  for (let t = 0; t < RUN_SECONDS; t += STEP) sim.update(STEP);
  check("falling sand lands once, on the floor", landed.length === 1 && landed[0].join() === [0, 1, 0, ID.sand].join(), JSON.stringify(landed));
}
{
  // a water source on the floor spreads: a trickle is heard, not one per cell
  const world = tinyWorld([[0, 1, 0, ID.water_8]]), heard = [];
  const sim = new Sim(world, {onBreak: () => {}, sound: name => heard.push(name), landed: () => {}, quench: () => {}});
  sim.notify(0, 1, 0);
  for (let t = 0; t < RUN_SECONDS; t += STEP) sim.update(STEP);
  const cells = [...Array(9).keys()].filter(i => world.getBlock(i - 4, 1, 0) !== 0).length;
  check("flowing water trickles, not once per cell", heard.length >= 1 && heard.length < cells && heard.every(n => n === "water_trickle"), `${heard.length} trickles for ${cells} cells`);
}
process.exit(failed ? 1 : 0);
