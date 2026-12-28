// Forge Gym plates (buddies/gyms/forge.js): a plate never just vanishes. Over a whole cycle every row goes up -> warn -> sinking -> swallowed ->
// down -> rising -> up, each state is its own block at the plate level, each change plays a sound (near the player) and the right effect, and a
// row far from the player stays quiet. Also counts the block edits the machine makes (its cost) and checks the new blocks and inspect lines.
// Run: node apps/voxel/tests/forge_plates.mjs     Exit code 1 when a check fails.
import {ID, blocks} from "../src/game/blocks.js";
import {painter, PLAN} from "../src/game/buddies/gyms/kit.js";
import {plateMachine, plateState, plateRows, plateUp} from "../src/game/buddies/gyms/forge.js";
import {blockEntry} from "../src/game/inspect/registry.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

/** Seconds between machine steps in the scene (a fast frame rate) and how many seconds to run: three cycles. */
const FRAME = 1 / 30, RUN_SECONDS = 13;
const ORIGIN = {x: 200, y: 64, z: 400};
const FLOOR_Y = ORIGIN.y - 1;

/** Command (allocates). A world in memory, a painter on it and a fake game that records the effects; the player stands at (px, pz). */
function scene(px, pz) {
  const cells = new Map(), key = (x, y, z) => `${x},${y},${z}`, log = {sounds: [], bursts: 0, steam: 0, edits: 0};
  const world = {edits: new Map(), column: () => ({ready: true}),
    getBlock: (x, y, z) => cells.get(key(x, y, z)) ?? 0,
    setBlock: (x, y, z, id) => { const old = cells.get(key(x, y, z)) ?? 0; if (old !== id) log.edits++; cells.set(key(x, y, z), id); return old; }};
  const g = {player: {body: {x: px, z: pz}}, particles: {burst: () => { log.bursts++; }}, sound: name => log.sounds.push(name), quench: () => { log.steam++; }};
  return {cells, log, world, g, p: painter(world, ORIGIN)};
}

/** Pure function. The block names at a plate row's level in each frame, collapsed to the changes. */
const changes = seq => seq.filter((s, i) => i === 0 || s !== seq[i - 1]);

check("the new plate blocks exist", ["forge_plate", "forge_plate_hot", "forge_plate_low"].every(k => ID[k] > 0));
check("the low plate is a half block", blocks[ID.forge_plate_low].boxes[0][4] === 8 && blocks[ID.forge_plate_low].solid);
check("each plate look has a line when you look at it", ["forge_plate", "forge_plate_hot", "forge_plate_low"].every(k => blockEntry(k, k)));
check("the plate states repeat every cycle", plateState(0, 0.1) === plateState(0, 0.1 + 4.35) && plateState(1, 0.1) === plateState(1, 0.1 + 4.35));
check("the two groups are half a cycle apart", plateState(1, 0) === plateState(0, 4.35 / 2));
check("a glowing plate still holds you, a swallowed one does not", plateUp(0, 2.5) && !plateUp(0, 3.3));

{ // the near player: a row goes through every state in order, and every change makes a sound
  const {cells, log, p, g} = scene(ORIGIN.x, ORIGIN.z - 20);
  const machine = plateMachine(p, g), row = machine.rows[0];
  const cell = [ORIGIN.x, FLOOR_Y, ORIGIN.z - row.z];
  const seen = [];
  for (let t = 0; t <= RUN_SECONDS; t += FRAME) { machine.step(t); seen.push(blocks[cells.get(cell.join()) ?? 0].key); }
  const states = changes(seen);
  const cycle = ["forge_plate", "forge_plate_hot", "forge_plate_low", "forge_plate_swell", "air", "forge_plate_low", "forge_plate"];
  check("a row passes through every state in order, then repeats", cycle.every((k, i) => states[i] === k), states.slice(0, 8).join(" > "));
  check("a plate is never up one frame and gone the next", states.every((s, i) => !(s === "forge_plate" && states[i + 1] === "air")));
  const changeCount = states.length - 1;
  check("each change of a row made a sound (the player is near)", log.sounds.length >= changeCount * machine.rows.length * 0.9, `${log.sounds.length} sounds, ${changeCount} changes of ${machine.rows.length} rows`);
  check("hot sparks, steam and a hiss show up", log.bursts > 0 && log.steam > 0 && log.sounds.includes("steam_hiss") && log.sounds.includes("lava_bubble") && log.sounds.includes("break_metal"));
  console.log(`      block edits: ${log.edits} in ${RUN_SECONDS} s (${(log.edits / RUN_SECONDS).toFixed(0)} per second) for ${machine.rows.length} rows`);
  check("the lava under the plates is never touched", [...cells.entries()].filter(([k]) => k.split(",")[1] === String(ORIGIN.y - 2)).every(([, id]) => id === ID.lava_8 || id === 0));
}

{ // a far player: the plates still move, but there are no sounds, sparks or steam
  const {cells, log, p, g} = scene(ORIGIN.x + 500, ORIGIN.z);
  const machine = plateMachine(p, g);
  for (let t = 0; t <= RUN_SECONDS; t += FRAME) machine.step(t);
  check("a player far away hears and sees nothing", log.sounds.length === 0 && log.bursts === 0 && log.steam === 0, JSON.stringify({s: log.sounds.length, b: log.bursts}));
  check("the plates still move for a far player", log.edits > machine.rows.length * 6);
}

check("plate rows exist between the landings", plateRows().length >= 5 && plateRows().every(r => r.z > 0 && r.z < PLAN.arenaStart));

console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
