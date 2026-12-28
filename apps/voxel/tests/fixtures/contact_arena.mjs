// An open arena for creature and player contact checks (tests/contact.mjs): one kind, one player who stands or walks at it and turns round.
import * as THREE from "three";
import {Mobs, KINDS} from "../../src/game/mobs.js";
import {ID} from "../../src/game/blocks.js";
import {offView} from "../../src/game/enemies/kit.js";
import {enemyVariant} from "../../src/game/enemies/index.js";
import {penetration, contactDistance} from "../../src/game/contact.js";
import {installMobShading} from "../../src/game/shaders/mob.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0}); // the renderer installs the shared creature uniforms; the models need them, the checks do not draw

/** The player's body in the arena (blocks): the game's own width and height (player.js PLAYER). */
export const PLAYER = {w: 0.6, h: 1.8};
/** Player walking speed in the scenarios (blocks per second): the game's sprint is about 7. */
export const WALK = 4.3;
const ARENA = 24, WATER_TOP = 6, STEP = 1 / 60;

/** Offers what mobs.js, kit.js and physics.js read. Stone below y = 0; with `water`, a full water box from y = 0 to WATER_TOP; sky light everywhere. */
export class Arena {
  constructor(water) { Object.assign(this, {water, edits: new Map(), minY: -64, seed: "penguin", terrain: {frontMission: () => 0, surfaceY: () => 0}}); } // the Front soldiers read their mission and the ground height (officer reinforcements)
  /** Command. A creature's edit (the gardener plants, the burrowers dig): kept in `edits`, read back by getBlock. */
  setBlock(x, y, z, id) { this.edits.set(`${x},${y},${z}`, id); }
  getBlock(x, y, z) {
    if (this.edits.has(`${x},${y},${z}`)) return this.edits.get(`${x},${y},${z}`);
    if (y < 0) return ID.stone;
    if (this.water && y <= WATER_TOP && Math.abs(x) <= ARENA && Math.abs(z) <= ARENA) return ID.water_8;
    return 0;
  }
  getLight() { return {sky: 15, block: 0}; }
  topY() { return -1; }
  raycast() { return null; }
}

/**
 * Command (runs the creature manager). One scenario of one kind at night: `count` creatures start at `from(i)` = [x, z] around a player at the origin
 * looking toward -z. A standing player stays; a `walker` repeats a 4 s cycle: walks at the nearest creature, stands facing it, then turns round and stands.
 *
 * @param {string} kind
 * @param {object} o - {seconds, walker, from: (i) => [x, z], water, count, contact: false lets creatures overlap the player (the old behaviour, for comparison), onStep(t, foes, player)}
 * @returns {{clearance: number, minCentre: number, hits: {tag: string, from: number, at: number}[], shots: {by: string, kind: string, at: number}[], foes: object[]}} (`at`: seconds into the scenario) clearance: least gap (blocks) between the
 *   bodies' edges while their height ranges overlap (negative: inside each other); minCentre: least distance between the middles (3D); each hit's `from`
 *   is how far (radians) the attacker was from the middle of the player's view
 */
export function scenario(kind, {seconds, walker = false, from, water = false, count = 1, contact = true, onStep = () => {}}) {
  const hits = [], shots = [], player = {x: 0, y: water ? 1 : 0, z: 0, ...PLAYER, yaw: 0, dead: false};
  let now = 0; // seconds since the scenario began: stamps each hit and shot
  const mobs = new Mobs(new THREE.Scene(), new Arena(water), {
    sound: () => {}, drop: () => {}, particles: {add: () => {}, burst: () => {}}, shoot: spec => shots.push({by: spec.by, kind: spec.kind, at: now}), say: () => {}, tracer: () => {}, bulletLanded: () => {}, bulletPassed: () => {}, rayShot: () => null, hitAssembly: () => {}, // the arena holds no vehicle and no wall: an outlaw's bullet flies free (bestiary/outlaws.js fireGun)
    hurtPlayer: (amount, fx, fz, knock, tag) => hits.push({tag, from: offView(player, {x: fx, z: fz}), at: now}), // fx, fz: where the hit comes from
    pushPlayer: (dx, dz) => { player.x += dx; player.z += dz; },
    drops: {list: [], remove: () => {}, spawn: () => {}}, // the packrat and the slag grub look for loose items
  });
  const foes = [];
  for (let i = 0; i < count; i++) {
    const [x, z] = from(i);
    const height = KINDS[kind].fly ? player.y + 1.4 : water ? player.y + 0.4 : 0;
    const m = mobs.spawn(kind, x, height, z, {variant: enemyVariant(kind)});
    if (!contact) m.ridden = true; // mobs.js skips a mount: the creature is left to overlap the player
    foes.push(m);
  }
  const ctx = {player, timeOfDay: 0.75, day: 0, lamp: 0, heldKey: null, spawning: false, players: [player]};
  let clearance = Infinity, minCentre = Infinity;
  for (let t = 0; t < seconds; t += STEP) {
    now = t;
    if (walker) {
      const phase = t % 4, near = foes.filter(f => !f.removed).sort((a, b) => Math.hypot(a.body.x - player.x, a.body.z - player.z) - Math.hypot(b.body.x - player.x, b.body.z - player.z))[0];
      if (near) {
        const toward = Math.atan2(-(near.body.x - player.x), -(near.body.z - player.z));
        if (phase < 1.5) { player.yaw = toward; player.x += -Math.sin(toward) * WALK * STEP; player.z += -Math.cos(toward) * WALK * STEP; }
        else if (phase < 2.5) player.yaw = toward;
        else player.yaw = toward + Math.PI;
      }
    }
    mobs.update(STEP, ctx);
    for (const f of foes) {
      if (f.removed) continue;
      const d = Math.hypot(f.body.x - player.x, f.body.z - player.z);
      if (f.body.y < player.y + player.h && player.y < f.body.y + f.body.h) clearance = Math.min(clearance, d - contactDistance(f.body, player));
      minCentre = Math.min(minCentre, Math.hypot(d, f.body.y + f.body.h / 2 - (player.y + player.h / 2)));
    }
    onStep(t, foes, player);
  }
  return {clearance, minCentre, hits, shots, foes};
}
