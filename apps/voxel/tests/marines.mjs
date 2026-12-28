// The deck crew on foot (fleet/marines.js): the pure helpers, the registration, and small fights on a block world without a browser.
// - a marine on duty shoots a hostile creature that comes near; right click recruits it (mobs.interact), a second click releases it
// - a recruit follows the player, holds still on `hold`, hunts the squad's target on `attack`, crouches behind a wall on `cover`, and comes back when lost
// Run: node tests/marines.mjs     (exit code 1 on a failure)
import * as THREE from "three";
import {Mobs, KINDS} from "../src/game/mobs.js";
import {ID} from "../src/game/blocks.js";
import {BESTIARY} from "../src/game/bestiary/index.js";
import {ENEMY_KINDS} from "../src/game/enemies/index.js";
import {isDeclared} from "../src/game/universe/profiles.js";
import {installMobShading} from "../src/game/shaders/mob.js";
import {MARINE_KIND, squad, resetSquad, slotAround, followSpeed, isFoe, marineLook, squadSize, recruitAll, stowAll, unstow, squadToJSON, restoreSquad} from "../src/game/fleet/marines.js";
import {CREW_POSTS, SHIP} from "../src/game/fleet/place.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});
let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };
const near = (a, b, tol = 1e-3) => Math.abs(a - b) <= tol;

/* ---------- pure helpers and registration ---------- */
check("followSpeed: still near, base walking, a run far", followSpeed(0.5, 3.4) === 0 && followSpeed(6, 3.4) === 3.4 && near(followSpeed(30, 3.4), 5.1));
check("slotAround: on the ring, different per id", near(Math.hypot(...slotAround(7, 3)), 3) && slotAround(1, 3)[0] !== slotAround(2, 3)[0]);
check("marineLook: a pilot and a marine", marineLook("pilot:2").pilot && marineLook("pilot:2").skin === "#8a5a3a" && !marineLook("marine:0").pilot && marineLook().hue === "marine:0");
check("the kind is in the bestiary, the mob table and the world profile", BESTIARY[MARINE_KIND] && ENEMY_KINDS[MARINE_KIND] && KINDS[MARINE_KIND] && isDeclared(`creature:${MARINE_KIND}`));
check("a marine is not hostile and has no natural habitat (placed, never wild)", !KINDS[MARINE_KIND].hostile && KINDS[MARINE_KIND].habitat === undefined);
check("the crew posts are on the deck, clear of the parked planes' strip", CREW_POSTS.every(p => Math.abs(p.v) < SHIP.halfDeck && p.v > 0 && ["marine", "pilot"].includes(p.kind)));
for (const look of ["marine:0", "pilot:1"]) { const parts = BESTIARY[MARINE_KIND].model(marineLook(look)); check(`${look}: a model with a rifle in the right hand`, parts.some(p => p.name === "rifle" && p.parent === "handR")); }

/* ---------- a block world with one wall ---------- */
const UNLOADED_X = 150; // beyond this |x| the arena's ground is not loaded (getBlock gives -1, as world.js does); a test lowers it to stream the ground away
const WALL = {x0: 3, x1: 4, z0: -3, z1: 3, top: 3};
const inWall = (x, y, z) => x >= WALL.x0 && x < WALL.x1 && z >= WALL.z0 && z < WALL.z1 && y >= 0 && y < WALL.top;
class Arena {
  constructor() { Object.assign(this, {minY: -64, seed: "penguin", limit: UNLOADED_X}); }
  getBlock(x, y, z) { if (Math.abs(x) > this.limit) return -1; return y < 0 || inWall(x, y, z) ? ID.stone : 0; }
  getLight() { return {sky: 15, block: 0}; }
  raycast(o, d, len) { for (let t = 0; t < len; t += 0.1) if (inWall(Math.floor(o[0] + d[0] * t), Math.floor(o[1] + d[1] * t), Math.floor(o[2] + d[2] * t))) return {t}; return null; }
}
function arena(withWall = false) {
  const log = {tracers: 0, says: [], sounds: []};
  const world = new Arena();
  if (!withWall) world.raycast = () => null;
  const mobs = new Mobs(new THREE.Scene(), world, {
    sound: n => log.sounds.push(n), drop: () => {}, particles: {add: () => {}, burst: () => {}}, shoot: () => {}, hurtPlayer: () => {}, shake: () => {},
    tracer: () => log.tracers++, bulletLanded: () => {}, bulletPassed: () => {}, say: t => log.says.push(t),
  });
  return {mobs, log};
}
const player = (x, z) => ({x, y: 0, z, w: 0.6, h: 1.8, yaw: 0, dead: false});
const ctxAt = p => ({player: p, timeOfDay: 0.25, day: 1, lamp: 0, heldKey: null, spawning: false});
const run = (mobs, p, seconds, each = () => {}, dt = 0.05) => { for (let t = 0; t < seconds; t += dt) { mobs.update(dt, ctxAt(p)); each(t); } };
const distTo = (m, x, z) => Math.hypot(m.body.x - x, m.body.z - z);
const foeOf = (mobs, x, z) => { const f = mobs.spawn("mite", x, 0, z, {}); f.health = 1000; return f; };

/* ---------- on duty: shoots what comes near, does not follow ---------- */
resetSquad();
{
  const {mobs, log} = arena();
  const m = mobs.spawn(MARINE_KIND, 0.5, 0, 0.5, {variant: {hue: "marine:1"}}), foe = mobs.spawn("mite", 0.5, 0, -12, {}), p = player(0, 30);
  foe.state = "idle"; const hp = foe.health;
  run(mobs, p, 6);
  check("the hue given to spawn picks the pilot look", mobs.spawn(MARINE_KIND, 9.5, 0, 9.5, {variant: {hue: "pilot:3"}}).variant.pilot === true && m.variant.pilot === false);
  check("a marine on duty shoots a hostile creature in sight", foe.removed || foe.health < hp, `mite health ${foe.health}/${hp}`);
  check("it draws tracers and does not leave its post", log.tracers > 0 && distTo(m, 0.5, 0.5) < 11 /* wander radius 4 plus one walk of 4.5 s at 1.4 */, `${log.tracers} tracers`);
  check("a creature that is not hostile is no foe", !isFoe(m) && !isFoe({def: {hostile: true}, friend: true, health: 5, state: "idle"}));
}

/* ---------- recruit, follow, hold ---------- */
{
  const {mobs, log} = arena();
  const m = mobs.spawn(MARINE_KIND, 0.5, 0, 0.5, {variant: {hue: "pilot:0"}});
  check("right click recruits (mobs.interact), says so, and counts", mobs.interact(m, null) === true && m.bst.squad && squadSize(mobs) === 1 && /joins your squad/.test(log.says.at(-1)), log.says.at(-1));
  const p = player(0, 20);
  run(mobs, p, 12);
  check("a recruit follows the player", distTo(m, p.x, p.z) < 6, `${distTo(m, p.x, p.z).toFixed(1)} blocks away`);
  squad.order = "hold";
  const at = [m.body.x, m.body.z], far = player(30, 20);
  run(mobs, far, 5);
  check("on hold it stays where it stands", distTo(m, at[0], at[1]) < 0.5, `${distTo(m, at[0], at[1]).toFixed(2)} blocks moved`);
  squad.order = "follow";
  const lost = player(100, 20);
  run(mobs, lost, 8);
  check("a recruit that is lost (beyond 60 blocks for 4 s) is put next to the player", distTo(m, lost.x, lost.z) < 6, `${distTo(m, lost.x, lost.z).toFixed(1)} blocks away`);
  check("a second click releases it", mobs.interact(m, null) === true && !m.bst.squad && squadSize(mobs) === 0 && /post/.test(log.says.at(-1)));
  check("recruitAll takes every marine near a point (not the one led far away) and reports the count", (mobs.spawn(MARINE_KIND, 5.5, 0, 5.5, {}), recruitAll(mobs, [5, 0, 5], 30, true)) === 1 && recruitAll(mobs, [5, 0, 5], 30, true) === 0 && recruitAll(mobs, [5, 0, 5], 30, false) === 1);
}

/* ---------- a recruit never despawns: it rides along, waits when its ground is unloaded, is saved ---------- */
resetSquad();
{
  const {mobs} = arena();
  const far = mobs.spawn(MARINE_KIND, 140.5, 0, 0.5, {});
  far.bst = {squad: true};
  run(mobs, player(60, 0), 2);
  check("a recruit 80 blocks from the player stays in the world (an unrecruited one would be gone at 72)", !far.removed && mobs.list.includes(far));
  squad.stowed = []; mobs.remove(far);
  const m = mobs.spawn(MARINE_KIND, 100.5, 0, 0.5, {variant: {hue: "pilot:1"}});
  m.bst = {squad: true}; m.health = 17;
  const warp = player(300, 0);
  mobs.world.limit = 50; // the player warped: the ground around the marine is gone, the ground at the player is not loaded either
  run(mobs, warp, 1);
  check("when its ground is not loaded the recruit is stowed, not lost", m.removed && squad.stowed.length === 1 && squad.stowed[0].hue === "pilot:1" && squad.stowed[0].health === 17 && squadSize(mobs) === 1);
  check("it stays stowed while the player stands on unloaded ground", unstow(mobs, warp) === 0 && squad.stowed.length === 1);
  const saved = JSON.parse(JSON.stringify(squadToJSON(mobs)));
  check("the squad is saved: order and each member's look and health", saved.crew.length === 1 && saved.crew[0].hue === "pilot:1" && saved.order === "follow", JSON.stringify(saved));
  const {mobs: later} = arena();
  restoreSquad(saved);
  check("a restored squad starts stowed, then steps out beside the player on loaded ground", squad.stowed.length === 1 && unstow(later, player(10, 10)) === 1 && later.list.length === 1);
  const back = later.list[0];
  check("the one that stepped out is the saved marine: pilot look, same health, in the squad", back.variant.pilot && back.health === 17 && back.bst.squad && squad.stowed.length === 0 && distTo(back, 10, 10) < 5);
  check("riding a plane or tank stows the whole squad", stowAll(later) === 1 && later.list.length === 0 && squad.stowed.length === 1);
  check("an empty squad saves as null", (resetSquad(), squadToJSON(later)) === null);
}

/* ---------- attack: the squad hunts its target ---------- */
resetSquad();
{
  const {mobs} = arena();
  const m = mobs.spawn(MARINE_KIND, 0.5, 0, 0.5, {}), p = player(0, 4);
  m.bst = {squad: true};
  const foe = mobs.spawn("mite", 0.5, 0, -45, {}); foe.state = "idle"; const hp = foe.health;
  squad.order = "attack"; squad.target = foe;
  run(mobs, p, 25);
  check("on attack a recruit walks to its target and hurts it", foe.removed || foe.health < hp, `target ${foe.removed ? "dead" : `${foe.health}/${hp}`}, marine ${distTo(m, foe.body.x, foe.body.z).toFixed(1)} blocks from it`);
}

/* ---------- cover: crouches behind the wall ---------- */
resetSquad();
{
  const {mobs} = arena(true);
  const m = mobs.spawn(MARINE_KIND, 1.5, 0, 0.5, {});
  m.bst = {squad: true}; squad.order = "cover";
  const foe = foeOf(mobs, 12.5, 0.5), p = player(-2, 0);
  foe.state = "idle";
  run(mobs, p, 8);
  const eyes = [foe.body.x, foe.body.y + 1.5, foe.body.z], chest = [m.body.x, m.body.y + 0.7, m.body.z], d = eyes.map((v, i) => v - chest[i]), len = Math.hypot(...d);
  check("on cover a recruit stands where a block shields it from the foe", mobs.world.raycast(chest, d.map(v => v / len), len) !== null && m.body.x < WALL.x0, `at ${m.body.x.toFixed(1)}, ${m.body.z.toFixed(1)} state ${m.state}`);
}

console.log(failed ? `\n${failed} FAILED` : "\nall ok");
process.exit(failed ? 1 : 0);
