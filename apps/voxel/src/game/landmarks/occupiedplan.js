/**
 * What stands in the occupied quarter: paved streets and two quiet plazas, brutalist blocks (slabs, courtyard rings, stepped stacks, a few
 * gutted), the Spindle (a tall spire with a ring of lights), canals with boats and flat bridges, two checkpoints, screens with slogans,
 * and the ghost mining town of Dunmarrow on a rock hill: boarded shacks, a headframe, a mine mouth with chalk warnings. The slogans and
 * names are invented. Palette: concrete greys and black, with the rare amber window as the one warm light.
 */
import {ID} from "../blocks.js";
import {GEN_MIN_H as H, SEA} from "../constants.js"; // designed for the 2.1 world height (128)
import {hash3, rng, rand01} from "../noise.js";
import {makeFrame, levelTerrain, discTarget, ladderId} from "../structures/kit.js";
import {yawToward, fillLocal, setLocal, worldFacing, worldStep, drawSignPost, drawGroves} from "./common.js";
import {toWorld, toLocal} from "./sites.js";
import {drawCabin, rotForBack} from "./lmbuild.js";
import {CITY_Y, CELL, STREET, BLOCK, CELL_REACH, CANAL_U, CANAL_W, CANAL_WIDTH, MINE_AT, inCanal} from "./occupied.js";
import {PLANNERS, VIEWS} from "./plan.js";

/** Cells within this distance (corner to site centre) get a block: the rest of the grid lies in the fade to the land. */
const BLOCK_REACH = 180;
/** Storey height and the range of storeys of a block. */
const STOREY = 4, MIN_STOREYS = 5, MAX_STOREYS = 9;
/** A window every this many cells along a wall, and the share that are lit. */
const WINDOW_PITCH = 3, LIT_SHARE = 0.06;
/** Share of block types: slab, courtyard, stepped, gutted slab (cumulative). */
const TYPE_CUT = [0.3, 0.6, 0.85];
/** The plaza cells (besides the spire's) and the spire's measures: plinth half, shaft half, flare half. */
const PLAZAS = [[2, 1], [-2, -2], [1, -2]];
const SPIRE = {plinth: 13, plinthH: 4, shaft: 5, flare: 9, flareH: 10, antennaH: 14};
/** The slogans on the screens, in order: each screen shows a few in turn. */
const SLOGANS = [["CALM IS A SHARED DUTY", "THE SPINDLE WATCHES SO YOU MAY REST", "BREATHE IN. BREATHE OUT. BE COUNTED."],
  ["REPORT A NEIGHBOUR", "HELP A NEIGHBOUR", "THERE IS NO DIFFERENCE"], ["YOUR WINDOW IS ASSIGNED", "KEEP IT CLEAN", "KEEP IT LIT. KEEP IT OFF AT NINE."],
  ["NOBODY IS MISSING", "NOBODY WAS HERE", "THANK YOU FOR YOUR PATIENCE"], ["CURFEW KEEPS US SAFE", "SAFE FROM WHAT", "ASK NO FURTHER"]];
/** Checkpoints: local (u, w) of each gate. */
const GATES = [[172, 22], [-172, -22]];
/** Boats: canal, route extent, start offsets along the route, rate. */
const BOAT_REACH = 140, BOAT_RATE = 1.6;
/** The mining town: the street line and the number of shacks; the mine mouth. */
const SHACKS = 8, TOWN_STREET_U = MINE_AT[0] - 58, TOWN_PITCH = 12, MINE_DEPTH = 22;

/** Pure function. Which kind of block a cell holds, by roll. @example blockType(0.1) // "slab" */
export const blockType = roll => roll < TYPE_CUT[0] ? "slab" : roll < TYPE_CUT[1] ? "ring" : roll < TYPE_CUT[2] ? "stack" : "gutted";
/** Pure function. Whether a grid cell gets a block (inside the flat city, not the spire or a plaza). @example hasBlock(1, 1) // true */
export const hasBlock = (i, j) => !(i === 0 && j === 0) && !PLAZAS.some(([a, b]) => a === i && b === j) && Math.hypot(Math.abs(i) * CELL + CELL / 2, Math.abs(j) * CELL + CELL / 2) <= BLOCK_REACH;
/** Pure function. Whether a local point is on a street (not a block). @example onStreet(22, 0) // true */
export const onStreet = (u, w) => { const a = ((u + CELL / 2) % CELL + CELL) % CELL, c = ((w + CELL / 2) % CELL + CELL) % CELL; return a >= BLOCK || c >= BLOCK; };

/** Command. Windows along one side of a box: dark glass, a few lit, a few missing when `ruin`. `along` runs along u when true. */
function windows(b, site, r, u0, w0, u1, w1, base, top, ruin) {
  const pane = () => r() < LIT_SHARE && !ruin ? ID.window_lit : ID.glass;
  for (let y = base + STOREY; y + 3 < top; y += STOREY) {
    for (let u = u0 + 2; u <= u1 - 2; u += WINDOW_PITCH) for (const w of [w0, w1]) for (const dy of [2, 3]) if (!(ruin && r() < 0.35)) setLocal(b, site, u, y + dy, w, pane());
    for (let w = w0 + 2; w <= w1 - 2; w += WINDOW_PITCH) for (const u of [u0, u1]) for (const dy of [2, 3]) if (!(ruin && r() < 0.35)) setLocal(b, site, u, y + dy, w, pane());
  }
}

/** Command. A hollow concrete box with floors every storey (a hole in one corner with a ladder), windows, a flat roof and a parapet. */
function drawBox(b, site, r, u0, w0, u1, w1, base, top, o) {
  fillLocal(b, site, u0, w0, u1, w1, base + 1, top, o.wall);
  fillLocal(b, site, u0 + 1, w0 + 1, u1 - 1, w1 - 1, base + 1, top - 1, 0);
  for (let y = base; y < top; y += STOREY) fillLocal(b, site, u0 + 1, w0 + 1, u1 - 1, w1 - 1, y, y, ID.polished);
  for (let y = base + STOREY; y < top; y += STOREY) fillLocal(b, site, u1 - 2, w1 - 2, u1 - 2, w1 - 2, y, y, 0);
  fillLocal(b, site, u1 - 2, w1 - 2, u1 - 2, w1 - 2, base + 1, top - 1, ladderId(worldFacing(site, -1, 0)));
  fillLocal(b, site, u0, w0, u1, w0, base + STOREY, base + STOREY, ID.plaster_black); fillLocal(b, site, u0, w1, u1, w1, base + STOREY, base + STOREY, ID.plaster_black);
  fillLocal(b, site, u0, w0, u1, w1, top + 1, top + 1, ID.stone_wall, id => id === 0);
  fillLocal(b, site, u0 + 1, w0 + 1, u1 - 1, w1 - 1, top + 1, top + 1, 0);
  const mid = (w0 + w1) >> 1;
  fillLocal(b, site, u0, mid - 1, u0, mid + 1, base + 1, base + 3, 0);
  windows(b, site, r, u0, w0, u1, w1, base, top, o.ruin);
}

/** Command. One grid block: a slab, a courtyard ring, a stepped stack or a gutted slab. */
function drawBlock(b, site, i, j) {
  const r = rng(hash3(site.id, i, j, 9101)), type = blockType(r()), half = (BLOCK >> 1) - 1, cu = i * CELL, cw = j * CELL, base = CITY_Y;
  const storeys = MIN_STOREYS + Math.floor(r() * (MAX_STOREYS - MIN_STOREYS + 1)), top = Math.min(H - 6, base + storeys * STOREY);
  const wall = r() < 0.55 ? ID.plaster_gray : ID.polished, o = {wall, ruin: type === "gutted"};
  if (type === "stack") {
    for (let t = 0; t < 3; t++) { const inset = t * 4, tt = Math.min(H - 6, base + (storeys - t * 2 + 2) * STOREY * (t === 0 ? 0.7 : 0.55) | 0); if (tt > base + STOREY) drawBox(b, site, r, cu - half + inset, cw - half + inset, cu + half - inset, cw + half - inset, base, Math.min(tt, top), o); }
    return;
  }
  drawBox(b, site, r, cu - half, cw - half, cu + half, cw + half, base, top, o);
  if (type === "ring") { const c = 9; fillLocal(b, site, cu - c, cw - c, cu + c, cw + c, base + 1, top + 1, 0); fillLocal(b, site, cu - c, cw - c, cu + c, cw + c, base, base, ID.gravel); }
  if (type === "gutted") for (let n = 0; n < 5; n++) { const gu = cu - half + Math.floor(r() * 2 * half), gw = cw - half + Math.floor(r() * 2 * half), s = 2 + Math.floor(r() * 3); fillLocal(b, site, gu, gw, gu + s, gw + s, top - 3, top + 2, 0); }
  else if (r() < 0.3) { const au = cu + Math.floor(r() * 8) - 4, aw = cw + Math.floor(r() * 8) - 4; fillLocal(b, site, au, aw, au, aw, top + 2, top + 8, ID.iron_plate); setLocal(b, site, au, top + 9, aw, ID.lantern); }
}

/** Command. The ground of the city in this column: streets, sidewalks, plazas, lamps; clears the old surface above. */
function drawGround(b, site) {
  for (let z = b.z0; z <= b.z1; z++) for (let x = b.x0; x <= b.x1; x++) {
    const [u, w] = toLocal(site, x, z);
    if (Math.abs(u) > CELL * (CELL_REACH + 0.5) || Math.abs(w) > CELL * (CELL_REACH + 0.5) || inCanal(u, w) || Math.hypot(u, w) > 188) continue;
    const ci = Math.round(u / CELL), cj = Math.round(w / CELL);
    const plaza = (ci === 0 && cj === 0) || PLAZAS.some(([a, c]) => a === ci && c === cj);
    let id = onStreet(u, w) ? ID.basalt : plaza ? ((Math.floor(u / 4) + Math.floor(w / 4)) % 2 ? ID.polished : ID.plaster_gray) : ID.gravel;
    if (!onStreet(u, w) && !plaza) id = ID.polished;
    b.fill(x, CITY_Y + 1, z, x, CITY_Y + 6, z, 0, v => v !== 0);
    b.set(x, CITY_Y, z, id);
    const ua = ((u + CELL / 2) % CELL + CELL) % CELL, wa = ((w + CELL / 2) % CELL + CELL) % CELL;
    if (Math.abs(ua - BLOCK - STREET / 2) === 3 && Math.abs(wa - BLOCK - STREET / 2) === 3) { b.fill(x, CITY_Y + 1, z, x, CITY_Y + 4, z, ID.fence); b.set(x, CITY_Y + 5, z, ID.moonlamp); }
  }
}

/** Command. A pylon with a screen on it that shows the slogans in turn; the screen faces local direction (du, dw). */
function drawScreen(b, site, u, w, n, face) {
  fillLocal(b, site, u, w, u, w, CITY_Y + 1, CITY_Y + 9, ID.plaster_black);
  const [x, z] = toWorld(site, u + face[0], w + face[1]), rot = worldFacing(site, face[0], face[1]);
  if (b.inside(x, z)) b.prop("textplane", x + 0.5, CITY_Y + 8, z + 0.5, {texts: SLOGANS[n % SLOGANS.length], rot, w: 7, h: 3.5, style: "screen"});
}

/** Command. The Spindle and its plaza: a plinth, a hollow shaft with a ladder, a flare with a ring of amber lights, and an antenna. */
function drawSpire(b, site) {
  const S = SPIRE, top = H - 3, shaftTop = top - S.antennaH - S.flareH - 2, base = CITY_Y;
  fillLocal(b, site, -S.plinth, -S.plinth, S.plinth, S.plinth, base + 1, base + S.plinthH, ID.polished);
  fillLocal(b, site, -S.plinth + 1, -S.plinth + 1, S.plinth - 1, S.plinth - 1, base + S.plinthH, base + S.plinthH, ID.plaster_gray);
  const y0 = base + S.plinthH + 1;
  fillLocal(b, site, -S.shaft, -S.shaft, S.shaft, S.shaft, y0, shaftTop, ID.plaster_gray);
  fillLocal(b, site, -S.shaft + 1, -S.shaft + 1, S.shaft - 1, S.shaft - 1, y0, shaftTop, 0);
  fillLocal(b, site, S.shaft - 1, 0, S.shaft - 1, 0, y0, shaftTop + S.flareH - 1, ladderId(worldFacing(site, -1, 0)));
  fillLocal(b, site, -S.shaft, -1, -S.shaft, 1, y0, y0 + 2, 0);
  for (let y = y0 + 6; y < shaftTop; y += 10) for (const [u, w] of [[S.shaft, 0], [-S.shaft, 0], [0, S.shaft], [0, -S.shaft]]) fillLocal(b, site, u, w, u, w, y, y + 1, ID.glass);
  for (let k = 0; k < S.flareH; k++) {
    const half = S.shaft + Math.round((S.flare - S.shaft) * Math.sin(Math.PI * k / (S.flareH - 1) * 0.5 + 0.0) ** 0.6), y = shaftTop + 1 + k;
    fillLocal(b, site, -half, -half, half, half, y, y, ID.plaster_black);
    fillLocal(b, site, -half + 1, -half + 1, half - 1, half - 1, y, y, 0);
    if (k === Math.floor(S.flareH / 2)) for (let t = -half; t <= half; t++) for (const [u, w] of [[t, -half], [t, half], [-half, t], [half, t]]) setLocal(b, site, u, y, w, ID.window_lit);
  }
  fillLocal(b, site, -S.flare, -S.flare, S.flare, S.flare, shaftTop + S.flareH + 1, shaftTop + S.flareH + 1, ID.plaster_black);
  fillLocal(b, site, 0, 0, 0, 0, shaftTop + S.flareH + 2, top, ID.iron_plate); setLocal(b, site, 0, top + 1 > H - 1 ? H - 1 : top, 0, ID.lantern);
}

/** Command. A flat bridge over a canal: a slab with rails. `across` is true when the bridge runs along u. */
function drawBridge(b, site, u, w, across) {
  const [a, c] = across ? [[u - CANAL_WIDTH / 2 - 1, w - STREET / 2], [u + CANAL_WIDTH / 2 + 1, w + STREET / 2]] : [[u - STREET / 2, w - CANAL_WIDTH / 2 - 1], [u + STREET / 2, w + CANAL_WIDTH / 2 + 1]];
  fillLocal(b, site, a[0], a[1], c[0], c[1], CITY_Y, CITY_Y, ID.basalt);
  fillLocal(b, site, a[0], a[1], c[0], a[1], CITY_Y + 1, CITY_Y + 1, ID.stone_wall); fillLocal(b, site, a[0], c[1], c[0], c[1], CITY_Y + 1, CITY_Y + 1, ID.stone_wall);
}

/** Command. A checkpoint on a street: two gate towers, a barrier arm, a warning sign and a screen. */
function drawGate(b, site, u, w) {
  const inward = u > 0 ? -1 : 1;
  for (const dw of [-STREET / 2 - 2, STREET / 2 + 2]) { fillLocal(b, site, u - 2, w + dw - 2, u + 2, w + dw + 2, CITY_Y + 1, CITY_Y + 9, ID.plaster_gray); fillLocal(b, site, u - 1, w + dw - 1, u + 1, w + dw + 1, CITY_Y + 1, CITY_Y + 8, 0); fillLocal(b, site, u + inward * 2, w + dw, u + inward * 2, w + dw, CITY_Y + 3, CITY_Y + 4, ID.glass); }
  fillLocal(b, site, u, w - STREET / 2 - 2, u, w - STREET / 2 + 3, CITY_Y + 3, CITY_Y + 3, ID.plaster_black);
  fillLocal(b, site, u, w - STREET / 2 + 3, u, w + STREET / 2 - 3, CITY_Y + 3, CITY_Y + 3, ID.fence);
  const [sx, sz] = toWorld(site, u + inward * 4, w);
  drawSignPost(b, sx, CITY_Y + 1, sz, worldFacing(site, inward, 0), "CHECKPOINT\nPAPERS READY\nWAIT TO BE CALLED", "warning", 5, 2);
}

/** Command. A boat on a canal. */
function drawBoat(b, site, canal, offset) {
  const along = canal === "u" ? w => toWorld(site, CANAL_U, w) : u => toWorld(site, u, CANAL_W);
  const a = along(-BOAT_REACH), c = along(BOAT_REACH), s = along(offset);
  if (b.inside(Math.floor(s[0]), Math.floor(s[1]))) b.prop("boat", s[0] + 0.5, SEA + 1, s[1] + 0.5, {route: [a, c], rate: BOAT_RATE, cloth: "#4a4f58"});
}

/** Command. A shack of the mining town: weathered timber, boarded, with a gap in the roof. */
function drawShack(b, site, spec) {
  const [x, z] = toWorld(site, spec.u, spec.w), L = spec.L, rot = rotForBack(...worldStep(site, spec.face, 0));
  levelTerrain(b, discTarget(x, z, L, 7, 4), 10);
  const f = makeFrame(b, x, z, rot);
  drawCabin(f, L, {hw: 3, d: spec.d, wall: "bog_planks", roof: "thatch", beam: "pine_log", wallH: 3, floor: "bog_planks", interior: false});
  for (const u of [-2, 2]) f.set(u, L + 2, 0, ID.oak_planks);
  f.fill(1, L + 4, 2, 3, L + 6, 4, 0);
}

/** Command. The headframe: a timber tower with a wheel, over the mine shaft beside the mouth. */
function drawHeadframe(b, site, u, w, L) {
  for (const [du, dw] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) fillLocal(b, site, u + du, w + dw, u + du, w + dw, L + 1, L + 18, ID.pine_log);
  for (let y = L + 5; y <= L + 17; y += 6) { fillLocal(b, site, u - 3, w - 3, u + 3, w - 3, y, y, ID.pine_log); fillLocal(b, site, u - 3, w + 3, u + 3, w + 3, y, y, ID.pine_log); fillLocal(b, site, u - 3, w - 3, u - 3, w + 3, y, y, ID.pine_log); fillLocal(b, site, u + 3, w - 3, u + 3, w + 3, y, y, ID.pine_log); }
  for (let k = -2; k <= 2; k++) { setLocal(b, site, u + k, L + 20, w, ID.fence); setLocal(b, site, u, L + 20 + k, w, ID.fence); }
  fillLocal(b, site, u, w, u, w, L + 1, L + 19, ID.iron_plate);
}

/** Command. The mine mouth: a timbered tunnel into the hill with a grating, chalk warnings and a lamp that still burns. */
function drawMineMouth(b, site, u, w, L) {
  fillLocal(b, site, u, w - 3, u + MINE_DEPTH, w + 3, L, L + 5, ID.stone, id => id === 0);
  fillLocal(b, site, u, w - 2, u + MINE_DEPTH, w + 2, L + 1, L + 4, 0);
  fillLocal(b, site, u, w - 2, u + MINE_DEPTH, w + 2, L, L, ID.gravel);
  for (let k = 0; k < MINE_DEPTH; k += 4) { fillLocal(b, site, u + k, w - 3, u + k, w - 3, L + 1, L + 4, ID.pine_log); fillLocal(b, site, u + k, w + 3, u + k, w + 3, L + 1, L + 4, ID.pine_log); fillLocal(b, site, u + k, w - 3, u + k, w + 3, L + 5, L + 5, ID.pine_log); }
  fillLocal(b, site, u + 1, w - 1, u + 1, w + 1, L + 1, L + 3, ID.iron_grating);
  for (let k = 0; k < MINE_DEPTH; k += 2) fillLocal(b, site, u + k, w, u + k, w, L, L, ID.iron_plate);
  setLocal(b, site, u + 6, L + 4, w - 2, ID.lantern);
  const [sx, sz] = toWorld(site, u - 3, w + 5);
  drawSignPost(b, sx, L + 1, sz, worldFacing(site, -1, 0), "DUNMARROW MINE\nDO NOT GO DOWN\nTHE LAMPS STILL BURN", "chalk", 6.2, 2.5);
}

/** Query. The surface height under a local point of the plan. */
const groundAt = (gen, site, u, w) => gen.surfaceY(...toWorld(site, u, w));

/** Query. The plan of the occupied quarter: {parts}. */
export function planOccupied(gen, site) {
  const parts = [], full = [site.x - site.radius, site.z - site.radius, site.x + site.radius, site.z + site.radius];
  const rectOf = (u0, w0, u1, w1) => { const a = toWorld(site, u0, w0), c = toWorld(site, u1, w1); return [Math.min(a[0], c[0]), Math.min(a[1], c[1]), Math.max(a[0], c[0]), Math.max(a[1], c[1])]; };
  const city = CELL * (CELL_REACH + 0.5);
  parts.push({rect: rectOf(-city, -city, city, city), draw: b => drawGround(b, site)});
  for (let i = -CELL_REACH; i <= CELL_REACH; i++) for (let j = -CELL_REACH; j <= CELL_REACH; j++) if (hasBlock(i, j)) parts.push({rect: rectOf(i * CELL - BLOCK / 2 - 2, j * CELL - BLOCK / 2 - 2, i * CELL + BLOCK / 2 + 2, j * CELL + BLOCK / 2 + 2), draw: b => drawBlock(b, site, i, j)});
  parts.push({rect: rectOf(-SPIRE.plinth - 2, -SPIRE.plinth - 2, SPIRE.plinth + 2, SPIRE.plinth + 2), draw: b => drawSpire(b, site)});
  // screens at the plazas
  const screens = [[0, 0, 17, 17], [0, 0, -17, 17], [0, 0, 17, -17], [0, 0, -17, -17]].map(([ci, cj, du, dw], n) => ({u: ci * CELL + du, w: cj * CELL + dw, n, face: [Math.sign(-du), 0]}));
  for (const [ci, cj] of PLAZAS) for (const [du, dw] of [[-18, 0], [18, 0]]) screens.push({u: ci * CELL + du, w: cj * CELL + dw, n: ci + cj + du, face: [Math.sign(-du), 0]});
  for (const s of screens) parts.push({rect: rectOf(s.u - 2, s.w - 2, s.u + 2, s.w + 2), draw: b => drawScreen(b, site, s.u, s.w, s.n, s.face)});
  // bridges, gates, boats
  for (const wc of [-110, -66, -22, 22, 66, 110]) parts.push({rect: rectOf(CANAL_U - 6, wc - 6, CANAL_U + 6, wc + 6), draw: b => drawBridge(b, site, CANAL_U, wc, true)});
  for (const uc of [-22, 22, 66, 110]) parts.push({rect: rectOf(uc - 6, CANAL_W - 6, uc + 6, CANAL_W + 6), draw: b => drawBridge(b, site, uc, CANAL_W, false)});
  for (const [u, w] of GATES) parts.push({rect: rectOf(u - 8, w - 14, u + 8, w + 14), draw: b => drawGate(b, site, u, w)});
  for (const off of [-100, 40]) { const [x, z] = toWorld(site, CANAL_U, off); parts.push({rect: [x, z, x, z], draw: b => drawBoat(b, site, "u", off)}); }
  for (const off of [-90, 60]) { const [x, z] = toWorld(site, off, CANAL_W); parts.push({rect: [x, z, x, z], draw: b => drawBoat(b, site, "w", off)}); }
  // the ghost mining town
  const [mu, mw] = MINE_AT;
  for (let n = 0; n < SHACKS; n++) {
    const u = TOWN_STREET_U + (n % 2 ? 9 : -9), w = mw - (SHACKS / 2) * TOWN_PITCH / 2 + Math.floor(n / 2) * TOWN_PITCH + (n % 2 ? 3 : 0);
    const spec = {u, w, L: groundAt(gen, site, u, w), d: 6 + (n % 3), face: n % 2 ? 1 : -1};
    parts.push({rect: rectOf(u - 10, w - 10, u + 10, w + 10), draw: b => drawShack(b, site, spec)});
  }
  const mouthU = mu - 30, mouthL = groundAt(gen, site, mouthU, mw);
  parts.push({rect: rectOf(mouthU - 6, mw - 10, mouthU + MINE_DEPTH + 2, mw + 10), draw: b => drawMineMouth(b, site, mouthU, mw, mouthL)});
  const hfU = mouthU - 8, hfW = mw + 16, hfL = groundAt(gen, site, hfU, hfW);
  parts.push({rect: rectOf(hfU - 8, hfW - 8, hfU + 8, hfW + 8), draw: b => { levelTerrain(b, discTarget(...toWorld(site, hfU, hfW), hfL, 5, 4), 24); drawHeadframe(b, site, hfU, hfW, hfL); }});
  parts.push({rect: full, draw: b => drawGroves(b, gen, {salt: 9171, attempts: 4, chance: 0.5, minHeight: 4, maxHeight: 8, accept: p => p.lm.kind === "occupied" && p.lm.mine > 0.2 && Math.hypot(p.lm.u - mu, p.lm.w - MINE_AT[1]) < 70})});
  const [px, pz] = toWorld(site, 0, SPIRE.plinth + 4);
  parts.push({rect: [px, pz, px, pz], draw: b => b.prop("poi", px + 0.5, CITY_Y + 1, pz + 0.5, {type: "wonder", name: site.name})});
  return {parts};
}

PLANNERS.occupied = planOccupied;
/** A street south of the plaza, looking up at the Spindle. */
VIEWS.occupied = (gen, site) => {
  const [x, z] = toWorld(site, -40, STREET * 2.75), [x0, z0] = toWorld(site, 0, 0);
  return {x: x + 0.5, y: CITY_Y + 1, z: z + 0.5, yaw: yawToward(x0 - x, z0 - z), pitch: 0.45, exact: true};
};
