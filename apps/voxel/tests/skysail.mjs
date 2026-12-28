// Sails on sky islands (owner msg 290/294): a mast and a cloth sail on every island, and a freed island runs before the wind, faster with more cloth.
// Run: node tests/skysail.mjs     Exit code 1 when a check fails.
import {createTerrain} from "../src/game/terrain.js";
import {siteOfCell} from "../src/game/skyisland/layout.js";
import {buildIsland} from "../src/game/skyisland/island.js";
import {steerDrift, turnDrift, sailSpeed, SwayController} from "../src/game/skyisland/sway.js";
import {sailArea} from "../src/game/assembly/sail.js";
import {ID} from "../src/game/blocks.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };
const same = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 1e-9);
const area = grid => { const cells = []; grid.forEach((x, y, z, id) => { if (id === ID.oak_log || id === ID.fluff_white) cells.push([x, y, z, id]); }); return sailArea(cells, id => id === ID.oak_log, id => id === ID.fluff_white); };

/* the pieces */
check("a calm wind keeps the course", same(steerDrift([1, 0], [0, 0], 1, 1), [1, 0]));
check("it turns at most rate * dt toward the wind", same(steerDrift([1, 0], [0, 1], 0.5, 1), [Math.cos(0.5), Math.sin(0.5)]));
check("it arrives and stays", same(steerDrift([0, 1], [0, 5], 1, 1), [0, 1]));
check("cloth adds speed, up to a limit", sailSpeed(10, 1, [1, 0], [1, 0]) > sailSpeed(0, 1, [1, 0], [1, 0]) && sailSpeed(1e6, 1, [1, 0], [1, 0]) - sailSpeed(0, 1, [1, 0], [1, 0]) <= 6);
check("the wind gives all its push running, half across, none head on", sailSpeed(10, 1, [1, 0], [1, 0]) > sailSpeed(10, 1, [0, 1], [1, 0]) && sailSpeed(10, 1, [0, 1], [1, 0]) > sailSpeed(10, 1, [-1, 0], [1, 0]) && sailSpeed(10, 1, [-1, 0], [1, 0]) === sailSpeed(0, 1, [1, 0], [1, 0]));
check("a spilled sail gives only the plain drift", sailSpeed(10, 0, [1, 0], [1, 0]) === sailSpeed(0, 1, [1, 0], [1, 0]));
check("the helm turns left and right, and keeps a heading with no key", turnDrift([0, -1], 1, 1)[0] < 0 && turnDrift([0, -1], -1, 1)[0] > 0 && same(turnDrift([0, -1], 0, 1), [0, -1]));

/* the islands: every site we find has its mast, and the sail is the blocks that stand */
const gen = createTerrain(1234), sites = [];
for (let ix = -6; ix <= 6; ix++) for (let iz = -6; iz <= 6; iz++) { const s = siteOfCell(gen, ix, iz); if (s) sites.push(s); }
check("sites exist", sites.length > 5, `${sites.length}`);
const withSail = sites.filter(s => area(buildIsland(s).grid) > 0);
check("almost every island has a sail", withSail.length >= sites.length * 0.8, `${withSail.length} of ${sites.length}, big ${sites.filter(s => s.big).length}`);
const sample = sites.find(s => area(buildIsland(s).grid) > 0), built = buildIsland(sample).grid, before = area(built);
let removed = 0; built.forEach((x, y, z, id) => { if (id === ID.fluff_white) { removed++; } });
check("the sail is some cloth beside a mast", before >= 8 && before === removed, `${before} blocks`);
const cloth = []; built.forEach((x, y, z, id) => { if (id === ID.fluff_white) cloth.push([x, y, z]); });
for (const [x, y, z] of cloth) built.set(x, y, z, 0);
check("breaking the cloth takes the sail away", area(built) === 0);

/* the mast only adds: every cell the island had without it is the same with it, and the new cells are mast and cloth (so saved edits, which sit on top, mean what they did) */
{
  let kept = 0, added = 0, bad = 0;
  for (const site of sites) {
    const bare = buildIsland(site, {mast: false}).grid, rigged = buildIsland(site).grid;
    bare.forEach((x, y, z, id) => { if (rigged.get(x, y, z) === id) kept++; else bad++; });
    rigged.forEach((x, y, z, id) => { if (bare.get(x, y, z) === 0) { if (id === ID.oak_log || id === ID.fluff_white || id === ID.ship_helm) added++; else bad++; } });
  }
  check("the mast changes no cell the island had before", bad === 0 && added > 0, `${kept} cells kept, ${added} added, ${bad} changed`);
}

/* a free island with a sail runs before the wind: the drift turns toward it and the speed picks up */
{
  const wind = [0, 3];
  const island = {site: {seed: 7}, free: {x: 0, y: 100, z: 0, vy: 0}, site_: null, heldCount: () => 0, total: 1, rest: [0, 100, 0], sailArea: () => 12, windAt: () => wind, tethers: {update() {}}};
  island.site.pos = [0, 100, 0];
  const ctl = new SwayController(island, {drift: [1, 0], freed: 1});
  for (let t = 0; t < 600; t += 0.05) ctl.fly(island, 0.05);
  check("a sailing island ends up heading with the wind", Math.abs(ctl.drift[0]) < 0.01 && ctl.drift[1] > 0.99, ctl.drift.map(v => v.toFixed(2)).join());
  check("it moved that way", island.free.z > 100 && Math.abs(island.free.x) < 100, `${island.free.x.toFixed(0)}, ${island.free.z.toFixed(0)}`);
  const plain = {...island, sailArea: () => 0}, c2 = new SwayController(plain, {drift: [1, 0], freed: 1});
  for (let t = 0; t < 100; t += 0.05) c2.fly(plain, 0.05);
  check("without a sail the drift is left as it was", same(c2.drift, [1, 0]));
}

/* the helm: a player at it sets the course (A and D) and the trim (W and S); another player's machine carries on from the last pose it was given */
{
  const stub = () => ({site: {seed: 9, pos: [0, 100, 0]}, free: {x: 0, y: 100, z: 0, vy: 0}, heldCount: () => 0, total: 1, rest: [0, 100, 0], sailArea: () => 12, windAt: () => [0, 3], tethers: {update() {}}});
  const input = keys => ({isDown: k => keys.includes(k)});
  const island = stub(), ctl = new SwayController(island, {drift: [0, -1], freed: 1});
  ctl.drive(0.05, input(["left", "back"]));
  check("a helm turns it left while A is held and the wind does not take over", (() => { for (let t = 0; t < 2; t += 0.05) ctl.fly(island, 0.05); return ctl.drift[0] < -0.3 && ctl.trim < 1; })(), ctl.drift.map(v => v.toFixed(2)).join() + " trim " + ctl.trim.toFixed(2));
  ctl.release();
  for (let t = 0; t < 600; t += 0.05) ctl.fly(island, 0.05);
  check("after letting go, the sail runs before the wind again", ctl.drift[1] > 0.99, ctl.drift.map(v => v.toFixed(2)).join());
  const other = stub(), c2 = new SwayController(other, {drift: [1, 0], freed: 1});
  c2.netHanded({pos: [50, 130, 20], prevPos: [49.9, 130, 20], followDt: 0.05});
  check("a stand-in handed back carries on from its last pose, heading and speed", other.free.x === 50 && other.free.z === 20 && Math.abs(c2.drift[0] - 1) < 1e-9 && Math.abs(c2.flightSpeed - 2) < 1e-6, JSON.stringify([other.free, c2.drift, c2.flightSpeed]));
}

console.log(failed ? `${failed} check(s) failed` : "all checks pass");
process.exit(failed ? 1 : 0);
