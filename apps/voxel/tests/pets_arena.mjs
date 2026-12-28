// The small world and helpers the pet tests share: stone below y = 0, boxes of lava and water, air above; a manager with recording hooks.
import * as THREE from "three";
import {Mobs} from "../src/game/mobs.js";
import {ID} from "../src/game/blocks.js";
import {installMobShading} from "../src/game/shaders/mob.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});
let failed = 0;
export const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };
/** Ends the test: exit code 1 when a check failed. */
export const done = () => process.exit(failed ? 1 : 0);

export class BoxWorld {
  constructor({lavas = [], waters = []} = {}) { Object.assign(this, {lavas, waters, minY: -64, seed: "penguin"}); }
  inBox(box, x, y, z) { return x >= box[0] && x <= box[3] && y >= box[1] && y <= box[4] && z >= box[2] && z <= box[5]; }
  getBlock(x, y, z) {
    if (this.lavas.some(w => this.inBox(w, x, y, z))) return ID.lava_8;
    if (this.waters.some(w => this.inBox(w, x, y, z))) return ID.water_8;
    return y < 0 ? ID.stone : 0;
  }
  getLight() { return {sky: 15, block: 0}; }
  raycast() { return null; }
}
export const PLAYER = {x: 4, y: 0, z: 0, w: 0.6, h: 1.8, yaw: 0, dead: false};
const NOON = {player: PLAYER, timeOfDay: 0.5, day: 1, lamp: 0, heldKey: null, spawning: false};
/** A manager with recording hooks; `hardcore` is the Hardcore pets setting. */
export function arena(world, hardcore = false) {
  const said = [], sounds = [], held = {n: 0};
  const hooks = {sound: (n) => sounds.push(n), drop: () => {}, drops: {list: [], spawn: () => {}, remove: () => {}}, particles: {add: () => {}, burst: () => {}}, shoot: () => {}, hurtPlayer: () => {}, say: t => said.push(t), petMenu: m => said.push(`menu:${m.name}`), consumeHeld: () => held.n++, hardcorePets: () => hardcore};
  return {mobs: new Mobs(new THREE.Scene(), world, hooks), said, sounds, held};
}
export const run = (mobs, seconds, dt = 0.05) => { for (let t = 0; t < seconds; t += dt) mobs.update(dt, NOON); };
/** A friend of a kind at a spot. */
export function pet(mobs, kind = "dog", x = 0.5, y = 0, z = 0.5, name = "Biscuit") {
  const m = mobs.spawn(kind, x, y, z);
  m.friend = true; m.name = name;
  return m;
}
export const alive = (mobs, m) => mobs.list.includes(m) && !m.removed;
export const down = (mobs, m) => alive(mobs, m) && m.injured === true && m.health > 0 && mobs.downPets.has(m);

