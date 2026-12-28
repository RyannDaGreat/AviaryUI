// Soldier tactics (src/game/front/tactics.js, grenade.js): who carries grenades, how much a blast hurts, and a soldier in a fake world that is scared, hides, peeks and retreats.
// Run: node tests/tactics.mjs     Exit code 1 on a failure.
import {grenadesOf, usesCover, tactics} from "../src/game/front/tactics.js";
import {damageShare, BLAST} from "../src/game/front/grenade.js";
import {ID} from "../src/game/blocks.js";
import {ENEMY_LOADOUTS} from "../src/game/front/loadouts.js";

let failed = 0;
const eq = (a, b, label) => { if (JSON.stringify(a) !== JSON.stringify(b)) { failed++; console.log("FAIL", label, JSON.stringify(a), "!=", JSON.stringify(b)); } else console.log("ok  ", label); };

eq([grenadesOf({role: "line", tier: 0}), grenadesOf({role: "line", tier: 2}), grenadesOf({role: "officer", tier: 5}), grenadesOf({role: "heavy", tier: 5})], [0, 1, 2, 0], "grenades by tier and role");
eq([usesCover({role: "scout"}), usesCover({role: "sniper"}), usesCover({role: "heavy"})], [true, false, false], "who uses cover");
eq([damageShare(0, false), damageShare(BLAST.radius, false), damageShare(BLAST.radius / 2, true)], [1, 0, 0.1], "a blast: full at the centre, nothing at the edge, a tenth behind a wall at half range");
eq(ENEMY_LOADOUTS.some(r => grenadesOf(r) > 0), true, "some soldiers of the Front carry grenades");

// A flat field with a wall 8 blocks west of the soldier; the player is far east: the wall is no cover (it is behind him). With the player west, the wall is cover.
const FLOOR = 10, walls = new Set();
for (const z of [-2, -1, 0, 1, 2]) for (const y of [FLOOR, FLOOR + 1]) walls.add(`2,${y},${z}`);
const getBlock = (x, y, z) => (y < FLOOR ? ID.stone : walls.has(`${x},${y},${z}`) ? ID.stone : 0);
const world = {getBlock, raycast(o, d, range) { for (let t = 0.05; t <= range; t += 0.05) { const x = Math.floor(o[0] + d[0] * t), y = Math.floor(o[1] + d[1] * t), z = Math.floor(o[2] + d[2] * t); if (getBlock(x, y, z) > 0) return {t, id: getBlock(x, y, z)}; } return null; }};
const hooksLog = {shots: [], sounds: []};
const makeStep = (player, m) => ({m, dt: 0.1, dist: Math.hypot(player.x - m.body.x, player.z - m.body.z), toP: Math.atan2(-(player.x - m.body.x), -(player.z - m.body.z)), face: () => {}, ctx: {player},
  mobs: {world, hooks: {particles: {add: () => {}}, tracer: () => {}, bulletLanded: () => {}, bulletPassed: () => {}, sound: () => {}, shoot: s => hooksLog.shots.push(s), say: () => {}, grenadeBlast: () => {}}}});
const soldier = () => ({id: 1, kind: "fr_trooper", state: "chase", timer: 0, health: 16, provoked: 0, yaw: 0, home: [6, 0], def: {leash: 60}, body: {x: 6.5, y: FLOOR, z: 0.5, vx: 0, vy: 0, vz: 0, w: 0.6, h: 1.8, onGround: true}, bst: {maxHealth: 16, grenades: 0}});
const row = {id: "trooper", role: "line", tier: 0, weight: 6, keep: [8, 20], aim: 0.6, speed: 3.2, gun: "buzz_smg"};

{
  const m = soldier(), player = {x: -20.5, y: FLOOR, z: 0.5};
  m.bst.suppT = 1;
  const handled = tactics(makeStep(player, m), row);
  eq([handled, m.state], [true, "duck"], "shot at with a wall between him and you: he goes to cover (duck)");
  eq(m.bst.hold.spot[0] > 3, true, "the cover is on his side of the wall (east of it)");
}
{
  const m = soldier(), player = {x: 30.5, y: FLOOR, z: 0.5};
  m.bst.suppT = 1;
  eq([tactics(makeStep(player, m), row), m.state], [false, "chase"], "the wall is behind him from where you stand: no cover, he fights on");
}
{
  const m = soldier(), player = {x: -20.5, y: FLOOR, z: 0.5};
  m.health = 3;
  eq([tactics(makeStep(player, m), row), m.state], [true, "retreat"], "low health: he runs behind the wall, away from you");
  const p2 = player;
  m.state = "patch"; m.timer = 0;
  tactics(makeStep(p2, m), row);
  eq([m.bst.patched, m.health > 3, m.state], [true, true, "chase"], "he bandages himself once, then fights");
}
{
  const m = soldier(), player = {x: -20.5, y: FLOOR, z: 0.5};
  m.state = "fumble"; m.bst.blindT = 0.25; m.timer = 0.25;
  for (let i = 0; i < 4; i++) tactics(makeStep(player, m), row);
  eq(m.state !== "fumble" && !(m.bst.blindT > 0), true, "a blinded soldier recovers");
}
{
  const m = soldier(), player = {x: -20.5, y: FLOOR, z: 0.5};
  player.x = -17.5; // 24 blocks from the soldier: the edge of grenade range
  m.bst.grenades = 1; m.bst.unseenT = 5; m.bst.grenadeCd = 0; m.bst.lookT = 5; // out of sight for 5 seconds
  eq([tactics(makeStep(player, m), row), m.state], [false, "chase"], "a grenade is not thrown from too far");
  m.body.x = -8.5; m.home = [-8.5, 0]; // 12 blocks from the player
  eq([tactics(makeStep(player, m), row), m.state], [true, "throw"], "out of sight at range: he winds up a grenade");
  m.timer = 0; tactics(makeStep(player, m), row);
  eq([hooksLog.shots.length, hooksLog.shots[0]?.kind, m.bst.grenades], [1, "grenade", 0], "the grenade flies and he has none left");
}

console.log(failed ? `${failed} failed` : "tactics: ok");
process.exit(failed ? 1 : 0);
