// Fallen villages: how rare they are, what the fallen builder changes (panes to planks, webs and a post or a crate at doors, citizens as hooded zombies, no stalls),
// and that the real planner makes a few in far country. No browser. Usage: node apps/voxel/tests/plague_village.mjs   (exit code 1 when a check fails)
import {ID} from "../src/game/blocks.js";
import {isFallen, fallenSpawn, fallenLook, doorCells, fallenBuilder, FALLEN_ONE_IN} from "../src/game/plague/fallen.js";
import {zombieLook} from "../src/game/enemies/night.js";
import {createTerrain} from "../src/game/terrain.js";
import {planAt} from "../src/game/structures.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

/* ---------- pure rules ---------- */
check("the origin keeps its living villages", !isFallen(1, 0, 0) && !isFallen(5, 100, 100) && !isFallen(5, -300, 200));
{
  let n = 0; const total = 14000;
  for (let i = 0; i < total; i++) if (isFallen(7, 500 + i * 37, 900 + (i % 13) * 101)) n++;
  check(`about one village in ${FALLEN_ONE_IN} has fallen`, Math.abs(n / total - 1 / FALLEN_ONE_IN) < 0.01, `${n} of ${total}`);
}
check("the fallen look is a hooded gnome zombie in its tunic", zombieLook(fallenLook(0)).cone && zombieLook(fallenLook(0)).hat && zombieLook(fallenLook(0)).shirt === "#5a6f8a" && zombieLook(fallenLook(7)).shirt === "#6a7a4a");
check("a stall keeper is not a citizen of a fallen village", fallenSpawn({shop: "potion"}, 1) === null);
check("a citizen can be cured back into the gnome it was", fallenSpawn({}, 2).was.kind === "gnome" && fallenSpawn({}, 2).was.tunic === "#6a7a4a" && fallenSpawn({}, 2).gen === 1);
check("door cells: out, left and right of a north door", JSON.stringify(doorCells(10, 10, 0)) === JSON.stringify({out: [10, 9], left: [9, 9], right: [11, 9]}));
check("door cells turn with the facing", doorCells(10, 10, 1).out[0] === 11 && doorCells(10, 10, 2).out[1] === 11 && doorCells(10, 10, 3).out[0] === 9);

/* ---------- the fallen builder, on a recording builder ---------- */
{
  const log = {sets: [], spawns: [], doors: []};
  const base = {
    set: (x, y, z, id) => log.sets.push([x, y, z, id]), mb: (key, x, y, z, facing) => log.doors.push([key, x, y, z, facing]), inside: () => true,
    spawn: (kind, x, y, z, extra) => log.spawns.push({kind, x, y, z, ...extra}), fill: () => {},
  };
  const b = fallenBuilder(base);
  b.set(1, 5, 1, ID.pane_clear);
  b.set(2, 5, 2, ID.stone);
  check("window panes are boarded with planks, other blocks stay", log.sets[0][3] === ID.oak_planks && log.sets[1][3] === ID.stone);
  b.mb("door_oak", 10, 5, 10, 0);
  check("the door itself is drawn as it was", log.doors.length === 1 && log.doors[0][0] === "door_oak");
  const webs = log.sets.filter(s => s[3] === ID.web);
  check("two cobwebs hang in the doorway outside it", webs.length === 2 && webs.every(w => w[0] === 10 && w[2] === 9), JSON.stringify(webs));
  b.spawn("gnome", 3, 5, 3);
  b.spawn("gnome", 4, 5, 4, {shop: "potion"});
  b.spawn("fluffback", 5, 5, 5);
  check("a gnome becomes a fallen citizen, a stall keeper is dropped, other creatures stay", log.spawns.length === 2 && log.spawns[0].kind === "zombie" && log.spawns[0].was.kind === "gnome" && log.spawns[1].kind === "fluffback", JSON.stringify(log.spawns.map(s => s.kind)));
  let posts = 0, crates = 0;
  for (let i = 0; i < 400; i++) { const before = log.sets.length; b.mb("door_oak", i * 3, 5, 100 + i * 5, i % 4); for (const s of log.sets.slice(before)) { if (s[3] === ID.bone_block) posts++; if (s[3] === ID.crate) crates++; } }
  check("a quarter of the doors get a skull on a stake, a quarter a crate", Math.abs(posts / 400 - 0.25) < 0.07 && Math.abs(crates / 400 - 0.25) < 0.07, `${posts} posts, ${crates} crates of 400`);
}

/* ---------- the real planner ---------- */
{
  const gen = createTerrain("penguin");
  let villages = 0, fallen = 0, sample = null;
  for (let ix = -25; ix <= 25; ix++) for (let iz = -25; iz <= 25; iz++) {
    const plan = planAt(gen, "village", ix, iz);
    if (!plan) continue;
    villages++;
    if (plan.fallen) { fallen++; sample ??= plan; }
  }
  check("the planner makes fallen villages among the living ones", villages > 150 && fallen >= 3 && fallen < villages / 4, `${fallen} of ${villages}`);
  check("a fallen village is far from the origin and still has its parts", sample && Math.hypot(...sample.centre) >= 400 && sample.parts.length > 3, sample ? `at ${sample.centre}` : "none");
}

console.log(failed ? `${failed} failed` : "plague_village: ok");
process.exit(failed ? 1 : 0);
