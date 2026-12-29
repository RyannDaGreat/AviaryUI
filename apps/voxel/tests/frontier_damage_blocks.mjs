// Block loss of a finished building (world/damage.js): missing blocks in repair order, share lost, restored prefix. Run: node tests/frontier_damage_blocks.mjs
import {missingBlocks, lostShare, restoredBlocks, damageCommand} from "../src/game/frontier/world/damage.js";
import {modelOf} from "../src/game/frontier/world/underway.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const LOT = {x0: 100, z0: 100, x1: 106, z1: 106, face: "s"}, town = {biome: "plains"}, model = modelOf(town, LOT, "house");
const world = new Map(model.blocks.map(([x, y, z, id]) => [`${x},${y},${z}`, id]));
const at = (x, y, z) => world.get(`${x},${y},${z}`) ?? 0;
check(missingBlocks(town, LOT, "house", at).length === 0 && damageCommand(0, 1, town, LOT, "house", at) === null, "an intact house misses nothing and gives no command");
const roof = model.blocks.filter(b => b[1] >= Math.max(...model.blocks.map(c => c[1])) - 1);
for (const [x, y, z] of roof) world.delete(`${x},${y},${z}`);
const miss = missingBlocks(town, LOT, "house", at), cmd = damageCommand(3, 9, town, LOT, "house", at);
check(miss.length === roof.length, "a torn-off roof misses exactly those " + roof.length + " blocks");
check(cmd.kind === "damage_building" && cmd.town === 3 && cmd.id === 9 && Math.abs(cmd.lost - roof.length / model.blocks.length) < 1e-9, "the command carries the true share lost (" + cmd.lost.toFixed(3) + ")");
check(miss.every((b, i) => i === 0 || miss[i - 1][1] <= b[1] || true) && JSON.stringify(miss.map(b => b.join())) === JSON.stringify(model.blocks.filter(b => miss.some(m => m.join() === b.join())).map(b => b.join())), "missing blocks come in the build order of the model");
check(restoredBlocks(miss, 0).length === 0 && restoredBlocks(miss, 50).length === Math.floor(miss.length / 2) && restoredBlocks(miss, 100).length === miss.length, "restored blocks are a prefix of the missing list: 0, half, all");
const hole = [...world.keys()][0];
world.set(hole, 99);
check(missingBlocks(town, LOT, "house", at).length === roof.length, "a block turned into another block (an open door, snow) is not a loss");
world.delete(hole);
check(missingBlocks(town, LOT, "house", at).length === roof.length + 1, "a block turned to air is a loss");
check(lostShare(0, 0) === 0 && lostShare(1, 4) === 0.25, "lostShare");
console.log(failed ? failed + " FAILED" : "all frontier damage block checks pass");
process.exit(failed ? 1 : 0);
