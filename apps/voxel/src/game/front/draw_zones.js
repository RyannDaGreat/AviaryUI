/**
 * The set pieces of the zone design (zones.js; draw.js hands them the same column kit and helpers as draw_big.js and draw_act2.js to draw_act4.js): spike strips, checkpoints, anti-tank gun
 * pits, the plate gate and its switch post, and the pit stop camp. Each takes (c, p, I, K): the column kit, the piece {x, z, gy, mission}, the block ids (draw.js `ids`) and the helpers
 * {pad, hash01, bagOf}. Like every piece they face west. The ones that run across the whole corridor (spikes, checkpoint) are drawn from the corridor's own width, so every column of the
 * piece agrees and a column only draws its share.
 */
import {centreZ, halfAt} from "./route.js";
import {CHECKPOINT, GATE, SPIKES_DEPTH} from "./zones.js";

/** How far (blocks) a wall across the corridor goes into the ground, so a rough floor shows no gap under it, and how far past the cliff line it reaches. */
const SUNK = 5, PAST_CLIFF = 1;
/** Spike strip: half width (blocks) of the dark mat under the wire (the wire itself runs the corridor's whole width). */
const MAT_HALF = 14;
/** Pit stop: half length along x and half width along z of the levelled camp. */
const CAMP = {halfX: 8, halfZ: 9};
/** Switch post: the half side of the sandbag ring and its height. */
const POST = {half: 3, up: 3};

/** How far (blocks) over and under the road's level groundOf looks for the ground of a cell. */
const SCAN = 8;

/**
 * Query. The top of the ground at a cell of the column: from SCAN blocks under `near` up through the solid blocks the generator already wrote there, to the first air (a tree's canopy over the
 * ground does not count). `near - SCAN - 1` when the cell is outside the column. Strips and walls across the corridor follow the ground with it, so they do not float where it falls away from
 * the road or sink where it rises.
 */
function groundOf(c, x, z, near) {
  let y = near - SCAN;
  while (y < near + SCAN && c.get(x, y, z) > 0) y++;
  return y - 1;
}

/** Pure function. Every z the corridor covers at x, from one block past the cliff line on one side to the other. @example corridorZs(100).length // 115 */
export function corridorZs(x) {
  const cz = Math.round(centreZ(x)), half = Math.ceil(halfAt(x)) + PAST_CLIFF, out = [];
  for (let dz = -half; dz <= half; dz++) out.push(cz + dz);
  return out;
}

/** Command. A tent along x: an A-frame of cloth, hollow, its entrance on the east end. (x0, z0) is the west-north corner; it is 5 long and 5 wide. */
function tent(c, I, x0, z0, gy) {
  const heights = [1, 2, 3, 2, 1];
  heights.forEach((h, k) => {
    c.box(x0, gy + 1, z0 + k, x0 + 4, gy + h, z0 + k, I.tent);
    if (k > 0 && k < 4) c.box(x0 + 1, gy + 1, z0 + k, x0 + 4, gy + h - 1, z0 + k, 0); // hollow, open at the east end
  });
}

export const ZONE_DRAW = {
  /** A spike strip: a dark mat across the road with razor wire over it, and wire posts, from cliff to cliff. A wheeled vehicle that rolls over it bursts its tires (zones_rt.js); a person on foot takes a scratch from the wire. */
  spikes(c, p, I) {
    const {x, gy} = p, cz = Math.round(centreZ(x));
    for (let dx = 0; dx < SPIKES_DEPTH; dx++) for (const z of corridorZs(x + dx)) {
      const g = groundOf(c, x + dx, z, gy);
      if (Math.abs(z - Math.round(centreZ(x + dx))) <= MAT_HALF) c.set(x + dx, g, z, I.plate);
      c.set(x + dx, g + 1, z, I.wire);
    }
    for (const dz of [-MAT_HALF, -MAT_HALF / 2, MAT_HALF / 2, MAT_HALF]) c.box(x - 1, gy + 1, cz + dz, x - 1, gy + 2, cz + dz, I.log); // none on the road itself: a post there would stop a car dead
    for (const dz of [-MAT_HALF, MAT_HALF]) c.set(x - 1, gy + 3, cz + dz, I.lantern);
  },
  /**
   * A checkpoint: a sandbag wall across the whole corridor with hull plate posts, a wooden gate for vehicles on the road (planks: a jeep at speed or a tank breaks them) and a 2 block gap for
   * people on foot beside it. The guards stand behind it.
   */
  checkpoint(c, p, I) {
    const {x, gy} = p, {thick, up, gateHalf, gateUp, footGap} = CHECKPOINT;
    for (let dx = 0; dx < thick; dx++) {
      const cz = Math.round(centreZ(x + dx));
      for (const z of corridorZs(x + dx)) {
        const dz = z - cz, ad = Math.abs(dz);
        if (ad <= gateHalf) { c.box(x + dx, gy - 1, z, x + dx, gy, z, I.planks); c.box(x + dx, gy + 1, z, x + dx, gy + gateUp, z, I.planks); }
        else if (ad === gateHalf + 1) c.box(x + dx, gy - SUNK, z, x + dx, gy + gateUp + 1, z, I.hull);
        else if (dz >= footGap[0] && dz <= footGap[1]) c.box(x + dx, groundOf(c, x + dx, z, gy) + 1, z, x + dx, gy + up + 4, z, 0);
        else { const g = groundOf(c, x + dx, z, gy); c.box(x + dx, g - 1, z, x + dx, Math.max(g, gy) + up, z, I.bagOlive); }
      }
    }
    const cz = Math.round(centreZ(x));
    for (const dz of [-gateHalf - 1, gateHalf + 1]) c.set(x, gy + gateUp + 2, cz + dz, I.lantern);
    c.set(x + thick + 1, gy + 1, cz - 3, I.ammo); c.set(x + thick + 1, gy + 1, cz + 3, I.supply);
    for (const [dx, dz] of p.posts) c.box(x + dx - 1, gy, p.z + dz - 1, x + dx + 1, gy, p.z + dz + 1, I.planks); // a floor under each guard: the ground may fall away from the road's level
  },
  /** An anti-tank gun pit: a ring of sandbags two high open to the road, ammunition behind. The gun is a creature posted at the middle (machines3.js). */
  atgunpit(c, p, I, K) {
    const {x, z, gy} = p, bag = K.bagOf(I, p), toRoad = Math.sign(Math.round(centreZ(x)) - z) || 1;
    K.pad(c, I, p, x - 4, z - 4, x + 4, z + 4);
    for (let d = -3; d <= 3; d++) {
      c.box(x - 3, gy + 1, z + d, x - 3, gy + 2, z + d, bag); c.box(x + 3, gy + 1, z + d, x + 3, gy + 2, z + d, bag);
      c.box(x + d, gy + 1, z - toRoad * 3, x + d, gy + 2, z - toRoad * 3, bag);
    }
    c.set(x + 2, gy + 1, z - toRoad * 2, I.ammo); c.set(x + 2, gy + 1, z - toRoad, I.ammo);
  },
  /** The plate gate: a gate of iron plate three thick filling the gap of a gate wall, with grating stripes and a lamp each side. Blast it or press its switch. */
  gate(c, p, I) {
    const {x, z, gy} = p, {half, up, thick} = GATE;
    for (let dz = -half; dz <= half; dz++) c.box(x - thick, gy - 3, z + dz, x + thick, gy + up, z + dz, dz % 2 === 0 ? I.plate : I.grating);
    for (const dz of [-half, half]) c.set(x - thick - 1, gy + up + 1, z + dz, I.lantern);
  },
  /** A switch post: a sandbag ring open to the west, a plate floor and a lamp post. The switch itself is a creature standing in the middle (gateswitch.js). */
  switchpost(c, p, I, K) {
    const {x, z, gy} = p, {half, up} = POST, bag = K.bagOf(I, p);
    K.pad(c, I, p, x - half - 2, z - half - 2, x + half + 2, z + half + 2);
    c.box(x - half + 1, gy, z - half + 1, x + half - 1, gy, z + half - 1, I.plate);
    for (let d = -half; d <= half; d++) {
      if (Math.abs(d) > 1) c.box(x - half, gy + 1, z + d, x - half, gy + up, z + d, bag); // the west side keeps a door
      c.box(x + half, gy + 1, z + d, x + half, gy + up, z + d, bag);
      c.box(x + d, gy + 1, z - half, x + d, gy + up, z - half, bag); c.box(x + d, gy + 1, z + half, x + d, gy + up, z + half, bag);
    }
    c.box(x + half - 1, gy + 1, z, x + half - 1, gy + 4, z, I.plate); c.set(x + half - 1, gy + 5, z, I.lantern);
  },
  /** A pit stop: two tents, a campfire with benches round it, a field kitchen (two fridges with food), two supply crates with medicine and ammunition, and a lamp on a post. */
  pitstop(c, p, I, K) {
    const {x, z, gy} = p, {halfX, halfZ} = CAMP;
    K.pad(c, I, p, x - halfX, z - halfZ, x + halfX, z + halfZ);
    tent(c, I, x - 7, z - 8, gy); tent(c, I, x - 7, z + 4, gy);
    c.set(x, gy + 1, z, I.campfire);
    for (const [dx, dz] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) c.set(x + dx, gy + 1, z + dz, I.bench);
    c.set(x + 5, gy + 1, z - 3, I.fridge); c.set(x + 5, gy + 1, z - 2, I.fridge);
    c.set(x + 5, gy + 1, z + 2, I.supply); c.set(x + 5, gy + 1, z + 3, I.supply);
    c.set(x + 6, gy + 1, z, I.barrel); c.set(x + 4, gy + 1, z + 5, I.hay); c.set(x + 4, gy + 1, z - 5, I.hay);
    c.box(x - 4, gy + 1, z, x - 4, gy + 4, z, I.plate); c.set(x - 4, gy + 5, z, I.lantern);
  },
};
