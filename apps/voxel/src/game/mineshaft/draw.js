/**
 * Drawing of the Mine Shaft's well and its headframe into chunk columns (layout.js has the geometry; level.js draws the levels, camp.js the camp). Every function is a
 * function of the plan's `kit` ({cx, cz, S, seed, route, lens}) and the one column it draws into, so a column draws its part of the site alone (decorate.js slab
 * independence); nothing reads another column. Palette: dark oak timber, grey rock, iron rail, amber lantern light (the Brightpick Mine's).
 */
import {ID, blocks} from "../blocks.js";
import {SHAFT, LEVELS, FRAME, SHEAVE, floorOf} from "./layout.js";

/** The block table that throws on a key nobody registered (a typo would write `undefined` into a column). */
export const B = new Proxy(ID, {get: (ids, key) => { if (ids[key] === undefined) throw new Error(`mineshaft: no block "${String(key)}"`); return ids[key]; }});
/** A pillar of log in the lining every LINING_PILLAR cells along it (the rest is planks). */
const LINING_PILLAR = 4;
/** Air carved above the collar so trees and old hill tops over the well are gone, and the ring of the headframe's leg feet. */
const CLEAR_UP = 40;
/** Ore on the dock bins by level (the main ore of the level, see level.js ORES). */
const DOCK_ORE = ["coal_ore", "iron_ore", "copper_ore"];

/** Pure function. Whether a block id stops a walker (solid and not a liquid). */
export const solid = id => id > 0 && !!blocks[id].solid && !blocks[id].liquid;

/**
 * Pure function. Writers bound to the site's middle: offsets from (cx, cz), y absolute. `each` visits the cells of the column inside an offset rectangle.
 * @example writer({x0: 0, z0: 0, x1: 15, z1: 15, set() {}}, 8, 8).cx // 8
 */
export function writer(b, cx, cz) {
  return {
    b, cx, cz,
    set: (dx, y, dz, id) => b.set(cx + dx, y, cz + dz, id),
    get: (dx, y, dz) => b.get(cx + dx, y, cz + dz),
    fill: (dx0, y0, dz0, dx1, y1, dz1, id, only) => b.fill(cx + dx0, y0, cz + dz0, cx + dx1, y1, cz + dz1, id, only),
    spawn: (kind, dx, y, dz, extra) => b.spawn(kind, cx + dx + 0.5, y, cz + dz + 0.5, extra),
    each: (r, fn) => { for (let z = Math.max(b.z0, cz + r[1]); z <= Math.min(b.z1, cz + r[3]); z++) for (let x = Math.max(b.x0, cx + r[0]); x <= Math.min(b.x1, cx + r[2]); x++) fn(x - cx, z - cz); },
  };
}

/** Command. The well: lining, carved interior, sump with water, collar deck round it and the gate to the top station (the lining openings of the levels are cut by level.js). */
export function drawWell(b, kit) {
  const {cx, cz, S} = kit, w = writer(b, cx, cz), H = SHAFT.half, R = SHAFT.lining, D = SHAFT.deck, bottom = floorOf(S, LEVELS.count) - LEVELS.sump;
  w.each([-D, -D, D, D], (dx, dz) => {
    const ring = Math.max(Math.abs(dx), Math.abs(dz));
    if (ring <= H) { // the open well
      w.fill(dx, bottom + 1, dz, dx, S + CLEAR_UP, dz, 0);
      w.set(dx, bottom, dz, B.stone);
      w.fill(dx, bottom + 1, dz, dx, bottom + 2, dz, B.water_8);
    } else if (ring === R) { // the lining: planks with a log pillar now and then, and a fence over the deck
      const pillar = (((dx + dz) % LINING_PILLAR) + LINING_PILLAR) % LINING_PILLAR === 0;
      w.fill(dx, bottom, dz, dx, S + 1, dz, pillar ? B.oak_log : B.oak_planks);
      w.set(dx, S + 2, dz, B.fence);
    } else { // the collar deck
      w.set(dx, S, dz, B.oak_planks);
      w.fill(dx, S + 1, dz, dx, S + CLEAR_UP, dz, 0, id => id !== 0);
    }
  });
  w.each([R, 1, R, 2], (dx, dz) => w.fill(dx, S + 1, dz, dx, S + 3, dz, 0)); // the gate: the player walks from the deck onto the plank under the waiting cart
}

/**
 * Command. The bridges across the well from each level's lining opening to its ore dock beside the skip, the dock bin with a heap of the level's ore, and the four guide
 * posts of the skip's cage. Drawn before the spiral: where the spiral's own station rail stands on the bridge row, the spiral writes over it.
 */
export function drawDocks(b, kit) {
  const {cx, cz, S} = kit, w = writer(b, cx, cz), R = SHAFT.lining, bottom = floorOf(S, LEVELS.count) - LEVELS.sump;
  for (let i = 1; i <= LEVELS.count; i++) {
    const F = floorOf(S, i);
    w.each([2, -1, R, 1], (dx, dz) => {
      if (dx === 2) { w.fill(dx, F, dz, dx, F + 1, dz, B.oak_planks); w.set(dx, F + 2, dz, B[DOCK_ORE[i - 1]]); } // the dock bin
      else if (dz === 0) { w.fill(dx, F + 1, dz, dx, F + LEVELS.tunnel, dz, 0); w.set(dx, F, dz, B.oak_planks); } // the bridge
      else if (dx === 3) w.set(dx, F + 1, dz, B.fence);
    });
  }
  for (const [dx, dz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) w.fill(dx, bottom + 1, dz, dx, S + FRAME.height + SHEAVE.posts, dz, B.oak_log);
}

/** Command. The cart spiral: a ledge under every rail cell, rails, headroom, log posts under the corners, a cart waiting at the top. */
export function drawSpiral(b, kit) {
  const {cx, cz, route} = kit, w = writer(b, cx, cz), {path, heights, keys} = route, bottom = floorOf(kit.S, LEVELS.count) - LEVELS.sump;
  path.forEach(([dx, dz], i) => {
    if (!b.inside(cx + dx, cz + dz)) return;
    const y = heights[i], before = path[Math.max(0, i - 1)], after = path[Math.min(path.length - 1, i + 1)], corner = before[0] !== after[0] && before[1] !== after[1];
    w.fill(dx, y + 1, dz, dx, y + 3, dz, 0);
    w.set(dx, y - 1, dz, B.oak_planks);
    if (corner) w.fill(dx, Math.max(bottom + 3, y - 9), dz, dx, y - 2, dz, B.oak_log);
    w.set(dx, y, dz, B[i === 1 ? "mine_cart" : keys[i]]);
  });
}

/** Pure function. The leg position of the headframe at height h above the deck: from the deck corner at the foot to the apex half size at the top. @example legAt(1) // 9 @example legAt(24) // 3 */
export const legAt = h => FRAME.corner - Math.round((h - 1) / (FRAME.height - 1) * (FRAME.corner - FRAME.apex));

/** Command. The headframe: four leaning legs of logs, beam rings every eight blocks, an apex platform with a rail round it and two bearing posts for the sheave (the wheel is drawn by the colony runtime). */
export function drawHeadframe(b, kit) {
  const w = writer(b, kit.cx, kit.cz), S = kit.S, top = S + FRAME.height, a = FRAME.apex;
  for (let h = 1; h <= FRAME.height; h++) {
    const p = legAt(h), q = h < FRAME.height ? legAt(h + 1) : p;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      w.set(sx * p, S + h, sz * p, B.oak_log);
      if (q !== p) { w.set(sx * q, S + h, sz * p, B.oak_log); w.set(sx * p, S + h, sz * q, B.oak_log); } // a leg that leans in a step is joined, not diagonal
    }
    if (h % 8 === 0 && h < FRAME.height) for (let t = -p; t <= p; t++) for (const e of [-p, p]) { w.set(t, S + h, e, B.oak_planks); w.set(e, S + h, t, B.oak_planks); }
  }
  w.fill(-a, top, -a, a, top, a, B.oak_planks);
  for (let t = -a; t <= a; t++) for (const e of [-a, a]) { w.set(t, top + 1, e, B.fence); w.set(e, top + 1, t, B.fence); }
  w.fill(2, top + SHEAVE.posts, -2, 2, top + SHEAVE.posts, 2, B.oak_planks); // the cross beam over the wheel, on the two east guide posts that hold its axle
}
