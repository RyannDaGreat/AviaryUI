/**
 * Clockwork Ruins (owner msg 301: "make each one special"): a giant clock under the Glowcap Deep. It was a cave with brass pipes in it; it is now one machine you can walk into.
 *
 *  - The drum: one round hall 96 blocks across and over 50 high under a dome ribbed in brass. Four gates (a tunnel to each side of the compass) open into its wall.
 *  - The clock tower: a brass tower fills the middle, with a lit clock face on each side high above the floor (twelve glowing hour marks, so it shows from the gates).
 *  - The moat: a pit round the tower's plinth, and over it a ring of ten meshed gears, each as wide as a house, that turn all day. You ride them across (clockwork/runtime.js builds them as
 *    real turning assemblies from `gearRing`), or you fall, and a ramp climbs out of the pit. Steam vents on the floor throw you up (the Steam Vent block).
 *  - The vault: inside the tower, behind a barred gate you can see through, three chests. The lock is three dials on the plinth linked like a gear train: turn one and its neighbours turn back
 *    (clockwork/lock.js). Light all three lamps and the gate opens, and the Warden wakes.
 *  - The pendulum: a rod as long as a tree swings over the east gate; the gears, the pendulum, the vents and the lock all run from the world clock (clockwork/runtime.js).
 *  - The guards: brass sentries stand dormant on the outer floor, wake as you come near, and wind down after a while (bestiary/underground/clockwork.js).
 *
 * Shape class H (per-column plan, then a compare per cell), like the Silk Warren. Everything a window draws is a pure function of the cell and the plan (decorate.js slab independence): the plan
 * holds each column's kind, floor, roof and offset from the heart, and the feature (a post, a dial, a chest...) that stands in it.
 */
import {ID} from "../../blocks.js";
import {hash3} from "../../noise.js";
import {eachSpan, warpFor, warpedOrigin} from "./field.js";
import {AIR, AREA, SIDE, PAD, FORCE_AIR, FORCE_ROCK, GROUPS, bigPlace, columnPos, spanRoom} from "./kit.js";
import {put, stackUp, NOOK_REACH} from "./nook_props.js";
import {SIZE, LEVEL, VAULT, KIND, cellShape, gearRing, ventsOf, dialsOf, doorCells, sentryPosts, wallPosts, chestsOf, wrapAngle} from "./clockwork_geom.js";

/** Rock the shaper keeps over the roof and under the floor so the province's caves do not open into the drum. */
const ROOF_SEAL = 3, FLOOR_SEAL = 3;
/** The features that stand in a column. */
export const FEAT = {none: 0, post: 1, vent: 2, dial: 3, chest: 5, door: 6, chain: 7, sentry: 8, axle: 9, reference: 10, vaultLamp: 11};
/** Cells of a chain lantern over the plinth and the outer floor: how many chains of the ring, at what radius (blocks from the heart), and how far down a chain hangs (cells) with its lantern. */
const CHAINS = {count: 12, radius: 39, drop: 6};
/** Gate lanterns: from the wall, every GATE_LAMP_STEP cells along the gate's axis, up to GATE_LAMP_END, hanging GATE_LAMP_DROP cells from the arch. */
const GATE_LAMP_FROM = 54, GATE_LAMP_STEP = 12, GATE_LAMP_END = 100, GATE_LAMP_DROP = 1;
/** Floor chances in the outer ring and in the rim's tunnels: a gearbox; a chain with a lantern; the lattice of brass pipes in the tunnels (blocks). */
const GEARBOX = 0.012, TUNNEL_CHAIN = 0.03, TUNNEL_LAMP_DROP = [2, 4], TUNNEL_PIPES = 11;
/** The clock faces: the height of the middle over the lens middle, the radius, the time shown (hands at these clock angles, radians clockwise from twelve), tick marks and their reach. */
const CLOCK = {rel: 14, radius: 7, minute: 5.18, hour: 6.2, minuteLength: 5.2, hourLength: 3.3, tickInner: 4.7, tickOuter: 6.1, tickWidth: 0.7, hands: 0.65};
/** The wall and roof ribs: how many (a rib every 360/RIBS degrees), their half width (blocks), the spacing of the iron bands on the wall (cells), and of the rings of the roof. */
const RIBS = 24, RIB_HALF = 0.85, BAND = 9, ROOF_RING = 12;
/** The floor's dial: hour spokes every 30 degrees from the moat's edge to the wall, half width of a spoke, and the width of the rim rings (blocks). */
const SPOKES = 12, SPOKE_HALF = 0.55, RING_WIDTH = 1.2;
/** The Places spot stands this far from the heart: [nearest, farthest] blocks (on the outer floor, in sight of the tower). */
const SPOT_RING = [SIZE.moat + 4, SIZE.wall - 3];
/** The hash salt of a tunnel cell's roll. */
const SALT = {tunnel: 5121};

const ID_NAME = "clockwork_ruins";

/**
 * Pure function of the seed and a blob. The heart of a ruin: the middle cell of its lens (where the tower stands) and the lens middle's height.
 *
 * @param {number} seed @param {{x: number, z: number, y: number, h: number}} blob - a field.js blob
 * @returns {{x: number, z: number, cx: number, cz: number, mid: number}} world position and cell
 */
export const heartOf = (() => {
  const memo = new Map();
  return (seed, blob) => {
    const key = `${seed}:${blob.h}`;
    if (!memo.has(key)) { const [x, z] = warpedOrigin(warpFor(seed), blob.x, blob.z); memo.set(key, {x, z, cx: Math.floor(x), cz: Math.floor(z), mid: Math.round(blob.y)}); }
    return memo.get(key);
  };
})();

/**
 * Pure function of the seed (memoized). The features of a ruin, by cell offset from the heart: Map of key -> {feat, i}. The key is `featKey(dx, dz)`.
 *
 * @param {number} seed
 * @returns {Map<number, {feat: number, i: number}>}
 */
export const featuresOf = (() => {
  const memo = new Map();
  return seed => {
    if (memo.has(seed)) return memo.get(seed);
    const out = new Map(), add = (dx, dz, feat, i = 0) => out.set(featKey(dx, dz), {feat, i});
    wallPosts().forEach((p, i) => add(p.dx, p.dz, FEAT.post, i));
    ventsOf(seed).forEach((v, i) => add(v.dx, v.dz, FEAT.vent, i));
    const {dials} = dialsOf(seed);
    dials.forEach((d, i) => add(d.dx, d.dz, FEAT.dial, i));
    chestsOf().forEach((c, i) => add(c.dx, c.dz, FEAT.chest, i));
    for (const c of doorCells()) add(c.dx, c.dz, FEAT.door);
    for (let i = 0; i < CHAINS.count; i++) { const a = (i + 0.5) * 2 * Math.PI / CHAINS.count; add(Math.round(CHAINS.radius * Math.cos(a)), Math.round(CHAINS.radius * Math.sin(a)), FEAT.chain, CHAINS.drop); }
    for (let d = GATE_LAMP_FROM; d <= GATE_LAMP_END; d += GATE_LAMP_STEP) for (const [dx, dz] of [[d, 0], [-d, 0], [0, d], [0, -d]]) add(dx, dz, FEAT.chain, GATE_LAMP_DROP);
    sentryPosts().forEach((p, i) => add(p.dx, p.dz, FEAT.sentry, i));
    for (const g of gearRing(seed)) add(Math.floor(g.x + 0.5), Math.floor(g.z + 0.5), FEAT.axle, g.i);
    for (let dx = -VAULT.passHalf; dx <= VAULT.passHalf; dx++) add(dx, VAULT.door + 1, FEAT.reference, dx);
    add(0, 0, FEAT.vaultLamp);
    memo.set(seed, out);
    return out;
  };
})();

/** Pure function. The key of a cell offset in a feature map. @example featKey(3, -4) === featKey(3, -4) // true @example featKey(3, -4) !== featKey(-4, 3) // true */
export const featKey = (dx, dz) => (dx + 1024) * 2048 + (dz + 1024);

/** The decoration plan of the biome ID_NAME, found by decorate hooks through `env.ctx.plans`. */
export const planOf = env => env.clock ??= env.ctx.plans.find(p => p?.owner === ID_NAME);

/**
 * Pure function. The angle between two directions (radians, in [0, PI]). @example angleBetween(0.1, 2 * Math.PI - 0.1).toFixed(2) // "0.20"
 */
export const angleBetween = (a, b) => { const d = wrapAngle(a - b); return d > Math.PI ? 2 * Math.PI - d : d; };

/**
 * Pure function. A clock-face cell: its block on a face of the tower, or 0 when the cell is not on a face. `u` is the cell's sideways offset on the face (blocks, right is positive) and `v` its
 * height over the face's middle.
 *
 * @param {number} u @param {number} v
 * @returns {number} block id, 0 when outside the face
 * @example clockFace(0, 0) === ID.emberlamp // true (the cap in the middle)
 * @example clockFace(7, 0) === ID.gold_plate // true (the rim)
 * @example clockFace(9, 0) === 0 // true (outside the face)
 */
export function clockFace(u, v) {
  const d = Math.hypot(u, v);
  if (d > CLOCK.radius + 0.5) return 0;
  if (d > CLOCK.radius - 0.7) return ID.gold_plate;
  if (d < CLOCK.hands) return ID.emberlamp;
  const phi = wrapAngle(Math.atan2(u, v)); // clockwise from twelve
  if (d >= CLOCK.tickInner && d <= CLOCK.tickOuter) {
    const hour = Math.round(phi / (Math.PI / 6)) * (Math.PI / 6);
    if (Math.abs(phi - hour) * d < CLOCK.tickWidth) return ID.emberlamp;
  }
  for (const [angle, length] of [[CLOCK.minute, CLOCK.minuteLength], [CLOCK.hour, CLOCK.hourLength]]) {
    const along = u * Math.sin(angle) + v * Math.cos(angle), across = Math.abs(u * Math.cos(angle) - v * Math.sin(angle));
    if (along > 0 && along <= length && across < CLOCK.hands) return ID.iron_plate;
  }
  return ID.chalk;
}

/**
 * Pure function. The block of an exposed cell of the drum, from where it is: `dh` blocks from the heart at `angle` (atan2 of dz, dx), `rel` over the lens middle, `dx`, `dz` its offset,
 * on a floor, a roof or a wall, a roll `r` in [0, 1). Returns 0 for the layer's own rock.
 *
 * @param {number} kind - KIND of the column @param {number} dh @param {number} angle @param {number} rel @param {{floor: boolean, ceiling: boolean, r: number}} c
 * @returns {number}
 * @example paintCell(KIND.ring, 40, Math.PI / 6, -23, {floor: true, ceiling: false, r: 0.5}) === ID.brass_plate // true (a spoke of the floor's dial)
 * @example paintCell(KIND.ring, 40, 0.2, -23, {floor: true, ceiling: false, r: 0.5}) === ID.iron_plate // true
 * @example paintCell(KIND.tower, 9.2, 0.8, -3, {floor: false, ceiling: false, r: 0.5}) === ID.brass_plate // true
 */
export function paintCell(kind, dh, angle, rel, c) {
  const rib = (count, half) => { const step = 2 * Math.PI / count, off = Math.abs(((angle % step) + step) % step); return Math.min(off, step - off) * dh < half; };
  if (kind === KIND.vault) return c.floor ? ID.gold_plate : c.ceiling ? ID.brass_plate : ID.deep_brick;
  if (kind === KIND.tower) {
    if (c.floor || c.ceiling) return ID.brass_plate;
    for (let k = 0; k < 4; k++) {
      const side = k * Math.PI / 2, delta = Math.atan2(Math.sin(angle - side), Math.cos(angle - side));
      if (Math.abs(delta) < Math.PI / 3) { const face = clockFace(dh * Math.sin(delta), rel - CLOCK.rel); if (face) return face; }
    }
    return rel % 6 === 0 ? ID.iron_plate : ID.brass_plate;
  }
  if (c.ceiling) return rib(RIBS, RIB_HALF) ? ID.brass_plate : Math.abs(dh % ROOF_RING) < 0.6 ? ID.iron_plate : ID.deep_brick;
  if (kind === KIND.gate) return c.floor ? ID.iron_plate : dh < SIZE.wall + 3 ? ID.brass_plate : ID.deep_brick;
  if (c.floor) {
    if (kind === KIND.plinth) return Math.floor(dh) % 2 ? ID.brass_plate : ID.iron_plate;
    if (kind === KIND.moat) return c.r < 0.1 ? ID.brass_plate : ID.iron_plate;
    if (kind === KIND.ramp) return ID.brass_plate;
    if (kind === KIND.ring) {
      if (dh < SIZE.moat + RING_WIDTH || (dh > SIZE.wall - 2 * RING_WIDTH && dh < SIZE.wall - RING_WIDTH)) return ID.brass_plate;
      return rib(SPOKES, SPOKE_HALF) ? ID.brass_plate : ID.iron_plate;
    }
  }
  if (kind === KIND.moat || kind === KIND.ramp || kind === KIND.plinth) return rel % BAND === 0 ? ID.iron_plate : ID.deep_brick; // the moat's wall and the plinth's edge
  return rib(RIBS, RIB_HALF) ? ID.brass_plate : rel % BAND === 0 ? ID.iron_plate : ID.deep_brick; // the drum's wall
}

export const CLOCKWORK_RUINS = {
  id: ID_NAME, name: "Clockwork Ruins", layer: "glowcap", danger: 3,
  place: {...bigPlace(GROUPS.mo_nook2.id, [100, 150], 58, [-300, -650], [-220, -760]), first: true}, // wins over every other region (field.js): the drum is a set piece that needs its whole shape
  cave: 0.34, tunnel: 0.08,
  dry: true, // no standing water in the drum
  ambient: 1.6, // brass and iron take little light: a little more of the least light lets the drum read from the gates
  /**
   * Query (reads the seeded noise and the lens table). The per-column plan: for every column of the biome, what it is (KIND), its floor and roof over the lens middle, its offset from the heart,
   * and the feature that stands in it.
   *
   * @param {object} ctx - column context @param {{seed: number}} D @param {number} code - this biome's code
   */
  plan(ctx, D, code) {
    const col = ctx.bio, hearts = [], p = {owner: ID_NAME, hearts, mid: new Int16Array(AREA), kind: new Uint8Array(AREA), floor: new Int8Array(AREA), roof: new Int8Array(AREA),
      dx: new Int16Array(AREA), dz: new Int16Array(AREA), feat: new Uint8Array(AREA), fi: new Uint8Array(AREA), heart: new Uint8Array(AREA)};
    const feats = featuresOf(D.seed);
    eachSpan(col, code, (k, i) => {
      if (p.mid[k]) return;
      const [x, z] = columnPos(ctx, k), h = heartOf(D.seed, col.blob[i]);
      let hi = hearts.findIndex(o => o.cx === h.cx && o.cz === h.cz);
      if (hi < 0) hi = hearts.push(h) - 1;
      const dx = x - h.cx, dz = z - h.cz, shape = cellShape(dx, dz), room = spanRoom(col, i), f = feats.get(featKey(dx, dz));
      p.mid[k] = col.mid[i]; p.kind[k] = shape.kind; p.dx[k] = dx; p.dz[k] = dz; p.heart[k] = hi;
      p.floor[k] = Math.max(shape.floor, -room.down + FLOOR_SEAL + 1);
      p.roof[k] = Math.min(shape.roof, room.up - ROOF_SEAL - 1);
      if (f) { p.feat[k] = f.feat; p.fi[k] = f.i; }
    });
    return p;
  },
  /** Pure function. A new cave value: the tower is rock, the drum and its gates are air from the floor to the roof with rock sealed under and over them. Where the plan is empty, the province's value. */
  shaper(v, x, y, z, w, col, i, D, plan, k) {
    const kind = plan.kind[k];
    if (!kind || col.mid[i] !== plan.mid[k]) return v;
    if (kind === KIND.tower) return FORCE_ROCK;
    const rel = y - col.mid[i], f = plan.floor[k], r = plan.roof[k];
    if (rel >= f && rel <= r) return FORCE_AIR;
    if ((rel < f && rel >= f - FLOOR_SEAL) || (rel > r && rel <= r + ROOF_SEAL)) return Math.min(v, FORCE_ROCK);
    return v;
  },
  /** Pure function. Wall block of an exposed cell: the drum's own paint (paintCell) inside it, and brass and iron over deep brick in the tunnels of the rim. @example CLOCKWORK_RUINS.wall({floor: true, r: 0.2}) === ID.iron_plate // true */
  wall(c, code, wx, wz, seed, plan, k) {
    const kind = plan?.kind[k];
    if (!kind) return c.floor ? (c.r < 0.45 ? ID.iron_plate : c.r < 0.7 ? ID.brass_plate : ID.deep_brick) : c.r < 0.55 ? ID.deep_brick : c.r < 0.7 ? ID.iron_plate : 0;
    const dx = plan.dx[k], dz = plan.dz[k];
    return paintCell(kind, Math.hypot(dx, dz), Math.atan2(dz, dx), c.y - plan.mid[k], c);
  },
  /** Command. The drum's dressing: brass posts, vents, the lock, chests, the vault gate, chain lanterns, sentries and the axles under the gears; in the tunnels of the rim, pipes, gearboxes and chains. */
  decorate(env, cell) {
    const {x, y, z, c} = cell;
    if (c !== AIR) return;
    const plan = planOf(env), k = (z + PAD) * SIDE + x + PAD, mid = plan.mid[k];
    if (!mid) return;
    const rel = y - mid, kind = plan.kind[k];
    if (!kind) { tunnel(env, cell); return; }
    if (rel < plan.floor[k] - 1 || rel > plan.roof[k] + 1) return; // a cave of the province over or under the drum is not part of it
    const feat = plan.feat[k];
    if (feat) feature(env, cell, plan, k, rel, feat);
    else if (kind === KIND.ring && cell.floor && cell.r > 1 - GEARBOX) put(env, x, y, z, ID.beam_gearbox);
  },
  /** Query. The Places spot stands on the outer floor, SPOT_RING blocks from the heart, in sight of the tower. */
  spot: (w, x, y, z, {blob, seed}) => { const h = heartOf(seed, blob), d = Math.hypot(x - h.cx, z - h.cz); return d >= SPOT_RING[0] && d <= SPOT_RING[1] && y === h.mid + LEVEL.floor; },
  /** Query. A cave folk camp (folk/site.js) may stand in the tunnels of the rim but never in the drum or its gates: the machine is the whole set piece. */
  campCell: (env, {x, y, z}) => !planOf(env).kind[(z + PAD) * SIDE + x + PAD],
  /** Query. The Places spot looks at the tower. */
  lookAt: ({blob, seed}) => { const h = heartOf(seed, blob); return {x: h.cx + 0.5, z: h.cz + 0.5}; },
  fog: [0.028, 0.022, 0.012], // warm brass haze
  bed: "clockwork_tick",
  flicker: {amp: 0.06, hz: 2.7}, // failing lamps
  spawns: [["brass_sentry", 1], ["mite", 3], ["cave_crawler", 2]],
  blurb: "A giant clock: a round hall under a brass dome, a clock tower in the middle with a lit face on every side, and a ring of huge turning gears over a pit to ride across to the vault door. Steam vents throw you up, a pendulum swings over the east gate, and brass sentries wake when you come near.",
  inspect: [
    "A brass pipe, warm to the touch. Nothing runs through it. It is warm anyway.",
    "A gear as wide as a house. It turns about once in twenty seconds, and has for a very long time.",
    "The clock says ten to twelve. It has said that for a hundred years, and the hands still move.",
    "The lock is a row of three dials, linked like a gear train. Turn one, and its neighbours turn back.",
  ],
};

/**
 * Command. What a cell of a feature column puts in: see FEAT. Posts and the vault gate fill their whole column; the rest sit at the floor, at the roof or at one height.
 *
 * @param {object} env @param {object} cell @param {object} plan @param {number} k - the column @param {number} rel - cell height over the lens middle @param {number} feat
 */
function feature(env, {x, y, z, wx, wz, floor, ceil}, plan, k, rel, feat) {
  const i = plan.fi[k], onFloor = rel === plan.floor[k];
  switch (feat) {
    case FEAT.post: put(env, x, y, z, ID.brass_pipe); break;
    case FEAT.vent: if (onFloor) put(env, x, y, z, ID.steam_vent); break;
    case FEAT.dial: { // the dial on the floor, a short post of pipe over it, and over that a lamp that burns while the dial shows one pip
      const first = dialsOf(env.seed).start[i] === 0;
      if (onFloor) put(env, x, y, z, ID[`steam_dial_${dialsOf(env.seed).start[i]}`]);
      else if (rel === LEVEL.floor + 1) put(env, x, y, z, ID.brass_pipe);
      else if (rel === LEVEL.floor + 2) put(env, x, y, z, first ? ID.steam_lamp_on : ID.steam_lamp_off);
      break;
    }
    case FEAT.chest: if (onFloor) put(env, x, y, z, ID.brass_chest); break;
    case FEAT.door: if (rel >= LEVEL.floor && rel < LEVEL.floor + VAULT.doorHeight) put(env, x, y, z, ID.iron_gate); break;
    case FEAT.chain: if (ceil) hang(env, x, y, z, i); break;
    case FEAT.sentry: if (onFloor) env.spawns.push({kind: "brass_sentry", x: wx + 0.5, y, z: wz + 0.5}); break;
    case FEAT.axle: if (rel < LEVEL.floor - 2) put(env, x, y, z, ID.brass_pipe); break;
    case FEAT.reference: if (rel === LEVEL.floor + VAULT.doorHeight) put(env, x, y, z, ID.steam_dial_0); break;
    case FEAT.vaultLamp: if (ceil) put(env, x, y, z, ID.steam_lamp_on); break;
    default: break;
  }
}

/** Command. A chain of `drop` cells hung from a roof cell with a red lantern on its end (only while the air is free for all of it). */
function hang(env, x, y, z, drop) {
  for (let k = 0; k <= drop; k++) if (env.code(x, y - k, z) !== AIR) return;
  for (let k = 0; k < drop; k++) put(env, x, y - k, z, ID.chain);
  put(env, x, y - drop, z, ID.lantern_paper_red);
}

/** Command. The tunnels of the rim (cells of the biome outside the drum and its gates): brass pipes from floor to roof on a lattice, gearboxes on the floor, chains with lanterns under the roof. */
function tunnel(env, {x, y, z, wx, wz, floor, ceil, r}) {
  if (floor && wx % TUNNEL_PIPES === 0 && wz % TUNNEL_PIPES === 0) stackUp(env, x, y, z, ID.brass_pipe, NOOK_REACH, true);
  else if (floor && r > 1 - GEARBOX) put(env, x, y, z, ID.beam_gearbox);
  else if (ceil && r < TUNNEL_CHAIN) hang(env, x, y, z, TUNNEL_LAMP_DROP[0] + hash3(env.seed + SALT.tunnel, wx, y, wz) % (TUNNEL_LAMP_DROP[1] - TUNNEL_LAMP_DROP[0] + 1));
}
