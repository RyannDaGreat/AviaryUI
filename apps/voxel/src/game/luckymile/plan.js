/**
 * Lucky Mile: planning. `planLuckyMile` turns a site (the middle of the Strip and the ground level) into drawing parts, small rectangles that draw themselves into
 * whichever column touches them (structures.js). Parts run in order for every column: levelled ground, the Strip, the lots' outdoor parts, the shells of every room
 * (before any furnishing, since a shell clears the inside of its room), doorways, the front, the furnished rooms, the tower, the bridges and arches, the road link.
 */
import {makeFrame, levelTerrain, localRect, growRect} from "../structures/kit.js";
import {poiPart} from "../structures/finds/common.js";
import {TOWER_TOP, STRIP_HALF, WALK_OUTER, PLATEAU, BLEND, CLEAR_ABOVE, LOTS, LOT_HALF, LOT_DEPTH, lotFrame, worldRect} from "./layout.js";
import {drawStrip, drawPylons, drawBridge, drawArch, BRIDGE_U, trafficLines} from "./strip.js";
import {ROOMS, HW, DEPTH, drawShell, drawFacade, drawLobby, drawMezzanine, drawArch as drawLobbyArch} from "./tick.js";
import {drawHall, drawDoorways, drawSports, drawTheatre, drawBuffet, drawKitchen, drawHotelLobby, drawBackOfHouse} from "./rooms.js";
import {drawTowerFloor, drawRoof, drawClockTower, FOOT, floorY} from "./tower.js";
import {TOWER} from "./tick.js";
import {drawPaths, drawPoolDeck, drawCarPark} from "./deck.js";
import {planSpur} from "./spur.js";

/** Slice width along u of the Strip parts: a column only runs the slices it touches. */
const SLICE = 40;
/** In-world name of the district: what it is, Las Vegas (owner msg 300, the game says what a thing is). */
export const DISTRICT_NAME = "Las Vegas";
/** Stand this far (blocks) from the things the Places views look at. */
const VIEW_BACK = 14, VIEW_HEIGHT_PITCH = 0.04, STRIP_VIEW_IN = 30;

/** Pure function. The `levelTerrain` target of the plateau rectangle: L inside, a smooth blend back to the land over BLEND blocks, untouched beyond. @example plateauTarget([0, 0, 10, 10], 50)(5, 5, 60) // 50 */
export function plateauTarget([x0, z0, x1, z1], L) {
  return (x, z, g) => {
    const d = Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));
    if (d === 0) return L;
    if (d >= BLEND) return null;
    const t = d / BLEND, s = t * t * (3 - 2 * t);
    return Math.round(L + (g - L) * s);
  };
}

/** Pure function. A standing view for the Places menu: x, y, z, the yaw that looks toward world facing `look` (0 n, 1 e, 2 s, 3 w; yaw 0 faces -z) and a small pitch. */
const view = (x, y, z, look) => ({x: x + 0.5, y, z: z + 0.5, yaw: [0, -Math.PI / 2, Math.PI, Math.PI / 2][look], pitch: VIEW_HEIGHT_PITCH, exact: true});

/**
 * Query. Plans a Lucky Mile district.
 *
 * @param {object} gen - terrain generator (seed, era, surfaceY)
 * @param {{x: number, z: number, L: number, link?: {x: number, z: number}|null}} spec - middle of the Strip, ground level, and the nearest road point to join (or null)
 * @returns {{rect: number[], parts: object[], centre: number[], radius: number, level: number, kind: string, name: string, lines: object[], views: object, spur: object|null}}
 */
export function planLuckyMile(gen, {x: cx, z: cz, L, link = null}) {
  const parts = [], add = (rect, draw, top) => parts.push(top ? {rect, draw, top} : {rect, draw}), top = L + TOWER_TOP + 1;
  const plateau = worldRect(cx, cz, PLATEAU), full = growRect(plateau, BLEND);
  add(full, b => levelTerrain(b, plateauTarget(plateau, L), CLEAR_ABOVE));
  const district = b => makeFrame(b, cx, cz, 0);
  for (let u0 = -STRIP_HALF; u0 <= STRIP_HALF; u0 += SLICE) {
    const u1 = Math.min(u0 + SLICE - 1, STRIP_HALF);
    add(worldRect(cx, cz, [u0, -WALK_OUTER, u1, WALK_OUTER]), b => { const f = district(b); drawStrip(f, L, u0, u1); drawPylons(f, L, u0, u1, LOTS.map(l => l.name)); });
  }
  const lots = LOTS.map(lot => ({lot, ...lotFrame(cx, cz, lot)}));
  const lotAt = (l, a0, b0, a1, b1) => localRect(l.ox, l.oz, l.rot, a0, b0, a1, b1), frameOf = l => b => makeFrame(b, l.ox, l.oz, l.rot);
  const tick = lots.find(l => l.lot.id === "tick");
  for (const l of lots) if (l !== tick) add(l.rect, b => drawCarPark(frameOf(l)(b), L, l.lot));
  add(lotAt(tick, -LOT_HALF, 0, LOT_HALF, LOT_DEPTH), b => drawPaths(frameOf(tick)(b), L));
  add(lotAt(tick, -LOT_HALF, DEPTH + 1, LOT_HALF, LOT_DEPTH + 1), b => drawPoolDeck(frameOf(tick)(b), L));
  const T = frameOf(tick), at = (a0, b0, a1, b1) => lotAt(tick, a0, b0, a1, b1), room = ([a0, b0, a1, b1]) => at(a0 - 1, b0 - 1, a1 + 1, b1 + 1);
  for (const r of Object.values(ROOMS)) add(room(r), b => drawShell(T(b), L, r.slice(0, 4)));
  add(at(-HW, 0, HW, DEPTH), b => drawDoorways(T(b), L));
  add(at(-HW, -3, HW, 1), b => drawFacade(T(b), L, tick.lot));
  add(at(-10, 22, 10, 22), b => drawLobbyArch(T(b), L));
  add(room(ROOMS.lobby), b => drawLobby(T(b), L));
  add(at(-15, 7, 15, 21), b => drawMezzanine(T(b), L));
  add(room(ROOMS.hall), b => drawHall(T(b), L));
  add(room(ROOMS.sports), b => drawSports(T(b), L));
  add(room(ROOMS.theatre), b => drawTheatre(T(b), L));
  add(room(ROOMS.buffet), b => drawBuffet(T(b), L));
  add(room(ROOMS.kitchen), b => drawKitchen(T(b), L));
  add(room(ROOMS.hotel), b => drawHotelLobby(T(b), L));
  add(at(-HW, 54, HW, DEPTH + 1), b => drawBackOfHouse(T(b), L));
  for (let floor = 1; floor <= TOWER.floors; floor++) add(at(...FOOT), b => drawTowerFloor(T(b), L, floor), top);
  add(at(...FOOT), b => drawRoof(T(b), L), top);
  add(at(-8, 3, 8, 17), b => drawClockTower(T(b), L), top);
  for (const u of BRIDGE_U) add(worldRect(cx, cz, [u - 3, -WALK_OUTER, u + 3, WALK_OUTER]), b => drawBridge(district(b), L, u));
  for (const side of [-1, 1]) add(worldRect(cx, cz, [side * STRIP_HALF - 3, -WALK_OUTER - 1, side * STRIP_HALF + 3, WALK_OUTER + 1]), b => drawArch(district(b), L, side));
  const spur = link ? planSpur(gen, {cx, cz, L, link}) : null;
  if (spur) parts.push(...spur.parts);
  parts.push(poiPart(cx, L + 1, cz, "city", DISTRICT_NAME));
  const T0 = lotFrame(cx, cz, tick.lot), pos = (a, b) => [T0.ox + a, T0.oz + b];
  const [fx, fz] = pos(0, -VIEW_BACK), [lx, lz] = pos(0, 6), [hx, hz] = pos(0, 30), [rx, rz] = pos(0, 58);
  const views = {
    strip: view(cx - (STRIP_HALF - STRIP_VIEW_IN), L + 1, cz + WALK_OUTER - 2, 1), resort: view(fx, L + 1, fz, 2), lobby: view(lx, L + 1, lz, 2), casino: view(hx, L + 1, hz, 2),
    rooms: view(rx, floorY(L, 5) + 1, rz, 2), roof: view(rx, floorY(L, TOWER.floors + 1) + 1, pos(0, 60)[1], 2), bridge: view(cx + BRIDGE_U[1], L + 7, cz, 1),
  };
  return {rect: full, parts, centre: [cx, cz], radius: Math.max(PLATEAU[2], PLATEAU[3]) + BLEND, level: L, kind: "luckymile", name: DISTRICT_NAME, lines: trafficLines(cx, cz, STRIP_HALF - 8), views, spur, tick: {...T0, L}};
}
