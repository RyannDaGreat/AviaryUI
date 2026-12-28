/**
 * The Magic Practice demo build (`spec.build: "magic_practice"`, light/workshop.js BUILDS): a flat grass pad ahead of the player with something to try every starter spell on:
 * a row of wheat sprouts and saplings (Grow), two Slag Mites (Firebolt), a dark stone room with no light (Light) and a stair of blocks to jump off (Feather Fall).
 * It exists only in this demo: nothing from here is placed anywhere else in the world.
 */
import {BUILDS} from "../light/workshop.js";
import {ID} from "../blocks.js";
import {ENTRY_BY_ID} from "../summon/entries.js";

/** Whole blocks of the pad: half its width, how far ahead of the player its middle is, the clear air over it, the length of the wheat row and the height of the jump stair. */
const PAD = {half: 12, ahead: 12, clearance: 8, wheat: 7, stairs: 9};
/** Slag Mites to practise on, and how many blocks beyond the pad's middle they stand. */
const MITES = {count: 2, beyond: 6};

/**
 * Command. Builds the pad around the point `ahead` of the player and puts the practice things on it.
 *
 * @param {import("../light/index.js").Light} light
 */
export function buildPractice(light) {
  const g = light.g, w = g.world, b = g.player.body, y = Math.floor(b.y) - 1;
  const cx = Math.floor(b.x), cz = Math.floor(b.z) - PAD.ahead;
  const put = (x, yy, z, id) => { if (w.getBlock(x, yy, z) !== id) w.setBlock(x, yy, z, id); };
  for (let dz = -PAD.half; dz <= PAD.half; dz++) for (let dx = -PAD.half; dx <= PAD.half; dx++) {
    const x = cx + dx, z = cz + dz;
    put(x, y, z, ID.grass);
    for (let up = 1; up <= PAD.clearance; up++) put(x, y + up, z, 0); // only what is in the way is touched
    if (w.getBlock(x, y - 1, z) === 0) put(x, y - 1, z, ID.dirt); // a hole under the pad would leave the grass floating
  }
  for (let i = 0; i < PAD.wheat; i++) {
    put(cx - PAD.half + 2 + i, y, cz - 3, ID.tilled);
    put(cx - PAD.half + 2 + i, y + 1, cz - 3, ID.crop_wheat_sprout);
    put(cx - PAD.half + 2 + i, y + 1, cz - 5, ID.sapling_oak);
  }
  for (let i = 0; i < PAD.stairs; i++) for (let k = 0; k <= i; k++) put(cx + PAD.half - 2, y + 1 + k, cz + PAD.half - 2 - i, ID.stone); // a stair of full blocks: jump up it, then off the high end
  const room = {x: cx + 2, z: cz + 2, size: 5};
  for (let dz = 0; dz < room.size; dz++) for (let dx = 0; dx < room.size; dx++) for (let dy = 1; dy <= 4; dy++) {
    const wall = dx === 0 || dz === 0 || dx === room.size - 1 || dz === room.size - 1 || dy === 4;
    put(room.x + dx, y + dy, room.z + dz, wall && !(dz === room.size - 1 && dx === 2 && dy < 3) ? ID.stone : 0); // a doorway, two blocks high, in the wall that faces the player
  }
  g.player.yaw = 0; g.player.pitch = 0;
  g.summon.summon(ENTRY_BY_ID.get("mite"), {count: MITES.count, formation: "line", team: "enemy", point: {x: cx + 0.5, y: y + 1, z: cz - MITES.beyond + 0.5, water: false}});
}
BUILDS.magic_practice = buildPractice;
