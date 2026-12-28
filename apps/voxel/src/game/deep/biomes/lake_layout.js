/**
 * The layout of the Lava Lakes (deep/biomes/lava_lakes.js, owner msg 301: a vast still lava sea with basalt islands and a ferry). One dome of rock, 380 blocks across, holds a flat sea of lava
 * with islets in it, a round island in the middle with the Lava Lighthouse on it, and a chain of seven docks that spirals in from a landing on the shore to the island. Obsidian rafts shuttle
 * between the docks (ferry.js), each on its own leg; a leg ends at a pad, and the next raft leaves from the same pad, so the whole way in is a ride on one raft after another. Three lava tubes
 * lead into the dome through the rock.
 *
 * Everything here is a pure function of a lens (the biome's blob: where it is, how big, its hash) and a world cell, so any slab of the world draws the same lake and the ferry knows where its docks are.
 * Heights are RELATIVE to the lens middle (`mid`); the lava of the sea stands at D.lavaTop (cells at or under it are lava).
 *
 * Map, seen from above (not to scale):
 *
 *          gate        .  .  islet                 L = the Lava Lighthouse on the round island (C)
 *     shore ......     o   . .                     o = dock pad (obsidian), 0 = the landing on the shore, 6 = the dock at the island
 *      ~~~ 1 ~~~  ~~ 2 ~~~~                        ~ = lava, the ferry lanes run straight from pad to pad, clear of islets
 *     ~~ 0 landing    ~~ 3 ~~~~
 *      ~~~~~~~ 6 ~~ C(L) ~ 4 ~ ...
 */
import {clamp, hash3, lerp, rand01, smoothstep} from "../../noise.js";
import {ID} from "../../blocks.js";

/** What a column of the lake is. */
export const KIND = {none: 0, shore: 1, lake: 2, isle: 3, dock: 4, centre: 5, gate: 6};

/** The pool top of a column with no lava at all: nothing is that low. */
export const NO_LAVA = -999;

/** Numbers of the layout, in blocks unless said. Heights are relative to the lens middle. */
export const D = {
  domeMax: 190, domeShare: 0.8, // dome radius: a share of the lens radius, never more than this (the lens is 250 to 640 across: the rest is the province's own caves)
  roofHeight: 44, roofSharp: 6, roofWobble: 3, roofWobbleScale: 50, // the roof: height * sqrt(1 - u^sharp), u = distance / dome radius: flat on top, steep at the wall
  lavaTop: -4, lakeShare: 0.86, bedDepth: [6, 14], bedBlend: 5, // the sea: radius as a share of the dome's, bed depth under the surface (shore to middle), blend into the shore
  shoreTop: 14, shoreCurve: 1.4, shoreWobbles: [[18, 2.2], [6, 0.8]], // the shore rises from the lava to shoreTop over the last of the dome; [scale, amplitude] of its two roughness noises
  isleScale: 16, isleFrom: 0.6, isleTo: 0.82, isleHeight: 6, isleKeepOut: 3, isleKeepIn: 8, // islets: noise scale, noise range that grows them, height over the lava, clearance from the shore and from the island
  lane: 5, // half width of a ferry lane, kept free of islets
  dockFloor: -2, dockR: 4, docks: 7, turn: 0.38, // docks: first air cell over a pad, pad radius, count, the angle (radians) between two docks on the spiral
  centreR: 22, // the round island
  towerR: [3.5, 5.5], towerHeight: 26, lampHeight: 5, // the lighthouse: inner and outer radius of its wall, floor of the lamp room over the island, height of the lamp room
  gates: 3, gateHalf: 3.2, gateHeight: 5, gateFrom: 0.9, gateTo: 0.97, // lava tubes in: count, half width, air height, and where they run (share of dome radius, share of lens radius)
};

const TAU = 2 * Math.PI;
/** Hash salts of a lake's spiral start and its gates. */
const SALT = {start: 31, gate: 32, jitter: 33};

/**
 * Pure function. The lens of a lake: the blob's world middle, its sizes, the spiral of docks and the three gate angles.
 *
 * @param {{x: number, z: number, r: number, y: number, h: number}} blob - the lens (x and z already moved back from the warp)
 * @returns {{x: number, z: number, R: number, Rd: number, lakeR: number, mid: number, h: number, gates: number[], docks: {x: number, z: number, r: number, ang: number, pad: number}[], legs: {a: number[], b: number[], dir: number[], len: number}[]}}
 * @example makeLake({x: 0, z: 0, r: 300, y: -700, h: 7}).Rd // 190 (capped)
 * @example makeLake({x: 0, z: 0, r: 200, y: -700, h: 7}).Rd // 160
 * @example makeLake({x: 0, z: 0, r: 300, y: -700, h: 7}).docks.length // 7
 * @example makeLake({x: 0, z: 0, r: 300, y: -700, h: 7}).legs.length // 6
 */
export function makeLake({x, z, r, y, h}) {
  const roll = (salt, k) => rand01(hash3(h, salt, k, 7)), Rd = Math.min(D.domeMax, r * D.domeShare), lakeR = Rd * D.lakeShare, a0 = roll(SALT.start, 0) * TAU, g0 = roll(SALT.gate, 0) * TAU;
  const docks = Array.from({length: D.docks}, (_, k) => {
    const last = k === D.docks - 1, rr = lerp(lakeR - D.dockR, D.centreR - 1, k / (D.docks - 1)), ang = a0 + k * D.turn;
    return {x: x + Math.cos(ang) * rr, z: z + Math.sin(ang) * rr, r: rr, ang, pad: last ? 0 : D.dockR};
  });
  const reach = D.dockR + RAFT_HALF, legs = docks.slice(1).map((to, k) => {
    const from = docks[k], len = Math.hypot(to.x - from.x, to.z - from.z), dir = [(to.x - from.x) / len, (to.z - from.z) / len], back = to.pad ? reach : RAFT_HALF + 1;
    return {a: [from.x + dir[0] * reach, from.z + dir[1] * reach], b: [to.x - dir[0] * back, to.z - dir[1] * back], dir, len};
  });
  return {x, z, R: r, Rd, lakeR, mid: Math.round(y), h, gates: Array.from({length: D.gates}, (_, j) => g0 + (j * TAU) / D.gates + (roll(SALT.jitter, j) - 0.5) * 0.4), docks, legs};
}

/** Half the width of a raft (blocks): the raft is RAFT_SIZE cells across and stops this far from the edge of the pad it serves. */
export const RAFT_SIZE = 5, RAFT_HALF = RAFT_SIZE / 2;

/** Pure function. The distance from a point to a segment a-b (both [x, z]). @example segmentDistance([0, 0], [10, 0], 5, 3) // 3 @example segmentDistance([0, 0], [10, 0], -4, 3) // 5 */
export function segmentDistance(a, b, px, pz) {
  const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz), 0, 1);
  return Math.hypot(px - (a[0] + t * dx), pz - (a[1] + t * dz));
}

/** Pure function. The distance of a point (polar r, th) to the ray from the origin at angle `ang`, or Infinity behind the origin. @example rayDistance(10, 0.1, 0.1) // 0 */
const rayDistance = (r, th, ang) => Math.cos(th - ang) > 0 ? Math.abs(Math.sin(th - ang)) * r : Infinity;

/** Pure function. The sea bed under the surface at a distance from the middle (relative height): deepest in the middle. */
const bedAt = (lens, r) => D.lavaTop - lerp(D.bedDepth[0], D.bedDepth[1], smoothstep(lens.lakeR, lens.lakeR * 0.3, r));

/** Pure function. The ground (sea bed joined to the shore) before the set pieces. `n` is a noise with `n2`. */
function groundAt(lens, n, x, z, r) {
  const s = clamp((r - lens.lakeR) / (lens.Rd * 0.97 - lens.lakeR), 0, 1);
  const rough = D.shoreWobbles.reduce((sum, [scale, amp], i) => sum + amp * n.n2(x / scale + 3 * i, z / scale + 5 * i), 0);
  const shore = D.lavaTop + 1 + (D.shoreTop - D.lavaTop - 1) * s ** D.shoreCurve + rough * s;
  return lerp(bedAt(lens, r), shore, smoothstep(lens.lakeR - D.bedBlend, lens.lakeR + 2, r));
}

/**
 * Pure function. A lava tube column beyond the dome: a flat floor at the shore's top, a few blocks of air, in a sector along a gate angle. Null where there is none.
 *
 * @example gateAt(makeLake({x: 0, z: 0, r: 300, y: -700, h: 7}), 200, makeLake({x: 0, z: 0, r: 300, y: -700, h: 7}).gates[0]).kind // 6
 */
export function gateAt(lens, r, th) {
  if (r < lens.Rd * D.gateFrom || r > lens.R * D.gateTo || !lens.gates.some(g => rayDistance(r, th, g) < D.gateHalf)) return null;
  return {kind: KIND.gate, floor: D.shoreTop, roof: D.shoreTop + D.gateHeight, top: NO_LAVA, bed: D.shoreTop - 3};
}

/**
 * Pure function. The column of the lake at a world cell: kind, floor and roof (first and last air cell, relative to the lens middle), the lava surface (`top`: cells at or under it are lava; NO_LAVA for none)
 * and the natural sea bed `bed`. Null outside the dome unless a lava tube runs there.
 *
 * @param {object} lens - makeLake(...) @param {{n2: function}} n - a noise @param {number} x @param {number} z - world cell
 * @returns {{kind: number, floor: number, roof: number, top: number, bed: number}|null}
 * @example layoutAt(makeLake({x: 0, z: 0, r: 300, y: -700, h: 7}), {n2: () => 0}, 0, 0).kind // 5 (the round island)
 * @example layoutAt(makeLake({x: 0, z: 0, r: 300, y: -700, h: 7}), {n2: () => 0}, 100, 0).kind // 2 (the sea) unless a dock or a lane runs there
 * @example layoutAt(makeLake({x: 0, z: 0, r: 300, y: -700, h: 7}), {n2: () => 0}, 280, 0) // null (outside the dome, no tube here)
 */
export function layoutAt(lens, n, x, z) {
  const dx = x - lens.x, dz = z - lens.z, r = Math.hypot(dx, dz), th = Math.atan2(dz, dx), u = r / lens.Rd;
  if (u >= 1) return gateAt(lens, r, th);
  const roof = Math.round(D.roofHeight * Math.sqrt(1 - u ** D.roofSharp) + D.roofWobble * n.n2(x / D.roofWobbleScale, z / D.roofWobbleScale));
  const bed = Math.round(bedAt(lens, r)), c = {kind: r < lens.lakeR ? KIND.lake : KIND.shore, floor: Math.round(groundAt(lens, n, x, z, r)), roof, top: D.lavaTop, bed};
  if (r < lens.lakeR - D.isleKeepOut && r > D.centreR + D.isleKeepIn) { // islets in the sea, never on a dock, a ferry lane or the pad's ring
    const q = smoothstep(D.isleFrom, D.isleTo, 0.5 + 0.5 * n.n2(x / D.isleScale + 11, z / D.isleScale));
    const top = Math.round(D.lavaTop + D.isleHeight * q - 1);
    if (q > 0 && top > c.floor && !lens.legs.some(l => segmentDistance(l.a, l.b, x, z) < D.lane) && !lens.docks.some(d => Math.hypot(x - d.x, z - d.z) < d.pad + D.isleKeepOut)) { c.floor = top; c.kind = KIND.isle; }
  }
  if (r < D.centreR) { c.floor = D.dockFloor; c.kind = KIND.centre; }
  for (const d of lens.docks) if (d.pad && Math.hypot(x - d.x, z - d.z) < d.pad) { c.floor = D.dockFloor; c.kind = KIND.dock; c.top = D.lavaTop; }
  return c;
}

/* ---------- the lighthouse ---------- */

/**
 * Pure function. The Lava Lighthouse as world cells [x, y, z, block id], y relative to the lens middle: a round tower of basalt brick on the island with a door facing the island's dock, a spiral stair inside
 * (STAIR_STEPS steps to the turn, each a block higher than the last), a lamp room at the top with a ring floor round the stairwell, glowing pillars between open windows, a roof, a lantern at the tip, and a
 * hoard chest on the lamp room floor opposite the head of the stair.
 *
 * @param {object} lens - makeLake(...)
 * @returns {number[][]}
 * @example towerCells(makeLake({x: 0, z: 0, r: 300, y: -700, h: 7})).some(c => c[3] === ID.hoard_chest) // true
 * @example Math.max(...towerCells(makeLake({x: 0, z: 0, r: 300, y: -700, h: 7})).map(c => c[1])) // 31 (the lantern)
 */
export function towerCells(lens) {
  const out = [], [inner, outer] = D.towerR, floorY = D.dockFloor, lampY = floorY + D.towerHeight, door = lens.docks[lens.docks.length - 1].ang + Math.PI; // the door faces the dock at the island
  const cx = Math.round(lens.x), cz = Math.round(lens.z), diff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b)), stepTurn = TAU / STAIR_STEPS, top = D.towerHeight - 2;
  for (let dz = -6; dz <= 6; dz++) for (let dx = -6; dx <= 6; dx++) {
    const r = Math.hypot(dx, dz), th = Math.atan2(dz, dx), wx = cx + dx, wz = cz + dz;
    if (r <= outer && r > inner) {
      const atDoor = Math.abs(diff(th, door)) < DOOR_HALF;
      for (let y = floorY; y < lampY; y++) if (!(atDoor && y < floorY + DOOR_HEIGHT)) out.push([wx, y, wz, ID.basalt_brick]); // the wall, with the door; its top cell is the lamp room's floor ring
      if (r > outer - 1) for (let y = lampY; y < lampY + D.lampHeight; y++) if (Math.floor((th + Math.PI) / (Math.PI / 4)) % 2) out.push([wx, y, wz, ID.magmarock]); // glowing pillars between the open windows
    }
    if (r <= outer + 0.7) out.push([wx, lampY + D.lampHeight, wz, ID.basalt_brick]); // the roof
    if (r <= inner && r >= STAIR_FROM) { // the stair: sector k of each turn holds the step at height k, k + STAIR_STEPS, ...
      const k = Math.floor((((th - door) % TAU) + TAU) % TAU / stepTurn);
      for (let n = k; n <= top; n += STAIR_STEPS) out.push([wx, floorY + n, wz, ID.basalt_brick]);
    }
  }
  const head = door + ((top % STAIR_STEPS) + 0.5) * stepTurn + Math.PI, chest = [cx + Math.round(Math.cos(head) * (outer - 1.5)), cz + Math.round(Math.sin(head) * (outer - 1.5))];
  out.push([chest[0], lampY, chest[1], ID.hoard_chest], [cx, lampY + D.lampHeight + 1, cz, ID.basalt_brick], [cx, lampY + D.lampHeight + 2, cz, ID.lantern]);
  return out;
}

/** The lighthouse's stair: steps to one turn, the least radius a step reaches (blocks, so the middle of the stairwell is open), and the door's half width (radians) and height (blocks). */
const STAIR_STEPS = 14, STAIR_FROM = 1.2, DOOR_HALF = 0.3, DOOR_HEIGHT = 3;
