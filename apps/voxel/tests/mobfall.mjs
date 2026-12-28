// Creatures take fall damage by the player's rule (mobfall.js): safe up to 3.2 blocks, then a point per block; water, flying, friends and cushions take it away.
// Run: node tests/mobfall.mjs     Exit code 1 when a check fails.
import * as THREE from "three";
import {Mobs, KINDS} from "../src/game/mobs.js";
import {ID} from "../src/game/blocks.js";
import {fallDamage, fallStep} from "../src/game/mobfall.js";
import {PLAYER} from "../src/game/player.js";
import {installMobShading} from "../src/game/shaders/mob.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});
let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

/* ---------- the rule ---------- */
check("a fall up to the safe height does nothing", fallDamage(PLAYER.safeFall) === 0 && fallDamage(1) === 0);
check("a fall just over the safe height costs one point", fallDamage(PLAYER.safeFall + 0.1) === 1);
check("ten blocks cost seven points, as for the player", fallDamage(10) === 7, `${fallDamage(10)}`);
check("on the Moon the same drop is nothing", fallDamage(10, 0.3) === 0);
check("the ledger adds up while falling and pays at the landing", (() => {
  let fall = 0;
  for (let i = 0; i < 10; i++) fall = fallStep(fall, {onGround: false, vy: -20, dt: 0.05, free: false, soft: false}).fall;
  const land = fallStep(fall, {onGround: true, vy: 0, dt: 0.05, free: false, soft: false});
  return Math.abs(fall - 10) < 1e-9 && land.damage === 7 && land.fall === 0;
})());

/* ---------- real creatures on a small block world ---------- */
/** A test world: stone below y = 0, a pool (water boxes) and air above. */
class BoxWorld {
  constructor({waters = [], softFloor = null} = {}) { Object.assign(this, {waters, softFloor, minY: -64, seed: "penguin"}); }
  inBox(box, x, y, z) { return x >= box[0] && x <= box[3] && y >= box[1] && y <= box[4] && z >= box[2] && z <= box[5]; }
  getBlock(x, y, z) {
    if (this.waters.some(w => this.inBox(w, x, y, z))) return ID.water_8;
    if (y === -1 && this.softFloor && this.softFloor === "jelly") return ID.jelly_block;
    if (y < 0) return ID.stone;
    return 0;
  }
  getLight() { return {sky: 15, block: 0}; }
  raycast() { return null; }
}
const arena = world => new Mobs(new THREE.Scene(), world, {sound: () => {}, drop: () => {}, particles: {add: () => {}, burst: () => {}}, shoot: () => {}, hurtPlayer: () => {}});
const FAR_PLAYER = {x: 30, y: 0, z: 0, w: 0.6, h: 1.8, yaw: 0, dead: false}; // inside the despawn distance, beyond sight
const NIGHT = {player: FAR_PLAYER, timeOfDay: 0.75, day: 0, lamp: 0, heldKey: null, spawning: false};
const run = (mobs, seconds, dt = 0.05) => { for (let t = 0; t < seconds; t += dt) mobs.update(dt, NIGHT); };
/** Spawns a creature `height` blocks above the floor, lets it fall and settle, returns the health it lost (and whether it is gone). */
const dropFrom = (kind, height, world = new BoxWorld(), extra = {}) => {
  const mobs = arena(world), m = mobs.spawn(kind, 0.5, height, 0.5, extra), start = m.health;
  run(mobs, 4);
  return {lost: start - m.health, gone: !mobs.list.includes(m), start};
};

const small = dropFrom("zombie", 2);
check("a creature that drops two blocks is unhurt", small.lost === 0 && !small.gone, JSON.stringify(small));
const medium = dropFrom("zombie", 7);
check("a creature that drops seven blocks is hurt like the player would be", medium.lost >= fallDamage(7) - 1 && medium.lost <= fallDamage(7) + 1 && medium.lost > 0, `${medium.lost} of ${medium.start} (rule: ${fallDamage(7)})`);
check("a long fall kills it", dropFrom("zombie", 40).gone);
check("a deeper fall hurts more", dropFrom("zombie", 9).lost >= medium.lost);
check("a creature that lands in water is unhurt", dropFrom("zombie", 20, new BoxWorld({waters: [[-4, -1, -4, 4, 6, 4]]})).lost === 0);
check("a flyer does not fall", dropFrom("nightkite", 30).lost === 0 && KINDS.nightkite.fly);
check("a creature landing on a cushion block is unhurt", dropFrom("zombie", 20, new BoxWorld({softFloor: "jelly"})).lost === 0);
process.exit(failed ? 1 : 0);
