/**
 * Mountain and road wild places: a monastery behind a wall, a cable-car line with its station, an alpine hut with a story fire, and a convoy of wagons left on a
 * cracked road. Each is drawn in a frame on a levelled yard (common.js yardPlan), so it turns with its seed.
 */
import {
  ID, BIOME, unit, turnsOf, localFrame, groundOf,
} from "../structures/finds/wonders/shared.js";
import {ladderOnPost} from "../structures/kit.js";
import {yardPlan, YARD_BLEND, critterAt, biomeAt, GROUND_CLEARANCE, woodOf} from "./common.js";
import {fireEntities} from "./camp.js";

const {MESA, SAVANNA, DUNES, TAIGA, NEEDLE, PEAKS, FROST, FLATS, WOODS, GLADE, WEALD, CRATER} = BIOME;

/** Pure function. A block of a weighted [id, weight] list by a roll in [0, 1). @example pick([[1, 1], [2, 3]], 0.9) // 2 */
const pick = (list, roll) => {
  let at = roll * list.reduce((s, [, w]) => s + w, 0);
  for (const [id, w] of list) { if (at < w) return id; at -= w; }
  return list[list.length - 1][0];
};

/** Command. The walls of a rectangle ring (outline only), from y0 to y1. */
const wallRing = (f, u0, v0, u1, v1, y0, y1, id) => {
  f.fill(u0, y0, v0, u1, y1, v0, id); f.fill(u0, y0, v1, u1, y1, v1, id);
  f.fill(u0, y0, v0, u0, y1, v1, id); f.fill(u1, y0, v0, u1, y1, v1, id);
};

/**
 * Command. A solid gable roof over a rectangle of walls: it starts one cell wider than the walls at height y and narrows one cell a layer on both sides until it closes.
 *
 * @param {object} f - frame @param {number} u0 @param {number} v0 @param {number} u1 @param {number} v1 - the walls' rectangle
 * @param {number} y - first layer @param {number} id @param {boolean} ridgeAlongU - true: the ridge runs along u (the roof narrows across v)
 */
function gable(f, u0, v0, u1, v1, y, id, ridgeAlongU) {
  const [a0, a1, c0, c1] = ridgeAlongU ? [v0, v1, u0, u1] : [u0, u1, v0, v1];
  for (let k = 0; a0 - 1 + k <= a1 + 1 - k; k++) {
    if (ridgeAlongU) f.fill(c0 - 1, y + k, a0 - 1 + k, c1 + 1, y + k, a1 + 1 - k, id);
    else f.fill(a0 - 1 + k, y + k, c0 - 1, a1 + 1 - k, y + k, c1 + 1, id);
  }
}

/**
 * Query. The spawn part of one creature at a local cell of a place with a levelled yard, standing on the yard level.
 *
 * @param {object} gen @param {{x: number, z: number, L: number, seed: number}} spec @param {number} rot @param {number} u @param {number} v
 */
function critterLocal(gen, spec, rot, u, v) {
  const [x, , z] = localFrame(spec, rot).pt(u, 0, v);
  return critterAt(spec, biomeAt(gen, spec), 0, x, z, () => spec.L + GROUND_CLEARANCE);
}

/* ---------------- monastery ---------------- */

const MONK = {
  reach: 21, yard: 18, hall: [12, 9], wall: 4, gate: 1, chapel: [-5, -9, 5, -3], chapelWall: 5, tower: [-9, -5, 2], towerHeight: 12, belfryPosts: 3, roofLayers: 4,
  dorm: [7, 2, 11, 7], dormWall: 3, well: [-5, 3], garden: [[-10, 5], [-9, 5], [-8, 5], [-10, 7], [-9, 7], [-8, 7]], floor: [[ID.gravel, 5], [ID.cobble, 2], [ID.mossy_brick, 1]], outside: [0, 13],
};

/** Query. Plans the monastery: a stone wall round a courtyard with a gate, a chapel with a shingle roof, a bell tower with a ladder, a dormitory, a well and a vegetable garden. */
function planMonastery(gen, spec) {
  const M = MONK, rot = turnsOf(spec), [hu, hv] = M.hall;
  const made = yardPlan(spec, M.yard, rot, (f, L) => {
    for (let v = -hv; v <= hv; v++) for (let u = -hu; u <= hu; u++) f.set(u, L, v, pick(M.floor, unit(spec, 400, u, 0, v)));
    f.fill(-1, L, -2, 1, L, hv, ID.stone_brick); // the path from the gate to the chapel door
    wallRing(f, -hu, -hv, hu, hv, L + 1, L + M.wall, ID.stone_brick);
    f.fill(-M.gate, L + 1, hv, M.gate, L + M.wall - 1, hv, ID.air); // the gate: an arch of the wall's own height less one
    for (const u of [-M.gate - 1, M.gate + 1]) f.set(u, L + M.wall + 1, hv, ID.lantern);
    const [cu0, cv0, cu1, cv1] = M.chapel;
    wallRing(f, cu0, cv0, cu1, cv1, L + 1, L + M.chapelWall, ID.chalk_brick);
    f.fill(0, L + 1, cv1, 0, L + 3, cv1, ID.air);
    for (const v of [-6, -5]) for (const u of [cu0, cu1]) f.set(u, L + 3, v, ID.glass);
    gable(f, cu0, cv0, cu1, cv1, L + M.chapelWall + 1, ID.shingle_red, true);
    f.fill(0, L + 1, cv0 + 1, 0, L + 1, cv0 + 1, ID.stone_brick); // the altar
    f.set(-1, L + 1, cv0 + 1, ID.lantern); f.set(1, L + 1, cv0 + 1, ID.lantern);
    for (const u of [cu0 + 1, cu1 - 1]) f.fill(u, L + 1, cv0 + 1, u, L + 2, cv0 + 1, ID.bookshelf);
    f.set(3, L + 1, cv0 + 1, ID.vault_chest);
    const [tu, tv, th] = M.tower, top = L + M.towerHeight;
    wallRing(f, tu - th, tv - th, tu + th, tv + th, L + 1, top, ID.stone_brick);
    f.fill(tu, L + 1, tv + th, tu, L + 2, tv + th, ID.air); // the tower door, onto the courtyard
    f.fill(tu - th, top, tv - th, tu + th, top, tv + th, ID.oak_planks);
    ladderOnPost(f, tu, tv, L + 1, top, 2, ID.pine_log);
    for (const [du, dv] of [[-th, -th], [th, -th], [-th, th], [th, th]]) f.fill(tu + du, top + 1, tv + dv, tu + du, top + M.belfryPosts, tv + dv, ID.stone_brick);
    for (let i = -th + 1; i < th; i++) for (const [du, dv] of [[i, -th], [i, th], [-th, i], [th, i]]) f.set(tu + du, top + 1, tv + dv, ID.fence);
    f.set(tu + 1, top + 1, tv - 1, ID.bell);
    for (let k = 0; k < M.roofLayers; k++) f.fill(tu - th - 1 + k, top + M.belfryPosts + 1 + k, tv - th - 1 + k, tu + th + 1 - k, top + M.belfryPosts + 1 + k, tv + th + 1 - k, ID.shingle_red);
    const [du0, dv0, du1, dv1] = M.dorm, doorV = (dv0 + dv1) >> 1;
    wallRing(f, du0, dv0, du1, dv1, L + 1, L + M.dormWall, ID.pine_planks);
    f.fill(du0, L + 1, doorV, du0, L + 2, doorV, ID.air);
    gable(f, du0, dv0, du1, dv1, L + M.dormWall + 1, ID.shingle_red, false);
    f.set(du1 - 1, L + 1, dv0 + 1, ID.hay_bale); f.set(du1 - 1, L + 1, dv1 - 1, ID.hay_bale); f.set(du1 - 1, L + 1, doorV, ID.barrel);
    const [wu, wv] = M.well;
    for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) f.fill(wu + u, L, wv + v, wu + u, L + 1, wv + v, u || v ? ID.stone_brick : ID.air);
    f.set(wu, L - 1, wv, ID.stone); f.set(wu, L, wv, ID.water_8);
    for (const [u, v] of M.garden) { f.set(u, L, v, ID.grass); f.set(u, L + 1, v, unit(spec, 401, u, 0, v) < 0.5 ? ID.bush : ID.flower_marigold); }
  }, [critterLocal(gen, spec, rot, M.outside[0], M.outside[1])]);
  return made;
}

/* ---------------- cable-car station ---------------- */

const CABLE = {
  reach: 34, yard: 8, station: [-4, -3, 4, 3], wall: 3, gantries: [-5, -17, -31], posts: 2, minHeight: 12, clearance: 5, sample: 4, beam: 1,
  gondola: {v: -11, hang: 3, half: 1, wall: 2},
};

/** Query. Plans the cable-car line: a timber station on the yard, three gantries in a row on the natural ground, a rope between them and a gondola hanging from it. */
function planCableCar(gen, spec) {
  const C = CABLE, rot = turnsOf(spec), post = woodOf(biomeAt(gen, spec)), fr = localFrame(spec, rot), yardEdge = C.yard + YARD_BLEND;
  return yardPlan(spec, C.yard, rot, (f, L, b) => {
    const [su0, sv0, su1, sv1] = C.station;
    f.fill(su0, L, sv0, su1, L, sv1, ID.stone_brick);
    wallRing(f, su0, sv0, su1, sv1, L + 1, L + C.wall, ID.pine_planks);
    f.fill(-2, L + 1, sv0, 2, L + C.wall, sv0, ID.air); // the open front, toward the line
    for (const u of [-2, 2]) f.fill(u, L + 1, sv0, u, L + C.wall, sv0, post);
    f.fill(-2, L + C.wall, sv0, 2, L + C.wall, sv0, post);
    gable(f, su0, sv0, su1, sv1, L + C.wall + 1, ID.shingle_red, true);
    f.set(0, L + 1, 1, ID.anvil); f.set(-3, L + 1, 2, ID.barrel); f.set(3, L + 1, 2, ID.crate); f.set(2, L + 1, 2, ID.lantern);
    const lineV = [...C.gantries], ground = v => Math.max(...[-C.posts, C.posts].map(u => groundOf(gen, fr.wx(u, v), fr.wz(u, v))));
    const rope = Math.max(L + C.minHeight, ...Array.from({length: Math.ceil((C.gantries[0] - C.gantries[C.gantries.length - 1]) / C.sample) + 1}, (_, i) => ground(C.gantries[0] - i * C.sample) + C.clearance));
    for (const v of lineV) {
      for (const u of [-C.posts, C.posts]) {
        const x = fr.wx(u, v), z = fr.wz(u, v), g = Math.abs(v) <= yardEdge && Math.abs(u) <= yardEdge ? L : groundOf(gen, x, z); // inside the yard the ground is the yard level
        if (b.inside(x, z)) b.fill(x, g + 1, z, x, rope + C.beam, z, post);
      }
      f.fill(-C.posts, rope + C.beam, v, C.posts, rope + C.beam, v, ID.oak_planks);
      f.set(0, rope + C.beam + 1, v, ID.lantern);
    }
    f.fill(0, rope, lineV[0], 0, rope, lineV[lineV.length - 1], ID.rope_rail, id => id === ID.air);
    const G = C.gondola, floor = rope - G.hang - G.wall - 2;
    f.fill(-G.half, floor, G.v - G.half, G.half, floor, G.v + G.half, ID.oak_planks);
    wallRing(f, -G.half, G.v - G.half, G.half, G.v + G.half, floor + 1, floor + G.wall, ID.pine_planks);
    f.fill(-G.half, floor + G.wall + 1, G.v - G.half, G.half, floor + G.wall + 1, G.v + G.half, ID.glass);
    f.fill(G.half, floor + 1, G.v, G.half, floor + 2, G.v, ID.air); // the door, to the right of the way up the line
    f.fill(0, floor + G.wall + 2, G.v, 0, rope - 1, G.v, ID.chain);
    f.set(0, floor + 1, G.v, ID.lantern);
  }, [critterLocal(gen, spec, rot, 6, 6)], C.reach);
}

/* ---------------- alpine hut ---------------- */

const ALPINE = {reach: 12, yard: 9, half: [4, 3], stone: 2, timber: 2, roofRise: 4, fire: [7, 3], seats: [[7, 1], [9, 3], [7, 5]], tellerShare: 1, woodpile: [[-7, 1], [-7, 2], [-7, 3]]};

/** Query. Plans the alpine hut: a stone base under a timber cabin with a steep shingle roof, a chimney, a stove, bunks and a chest, a woodpile and a fire with log seats where a keeper tells tales. */
function planAlpineHut(gen, spec) {
  const A = ALPINE, rot = turnsOf(spec), [hu, hv] = A.half, log = woodOf(biomeAt(gen, spec));
  const made = yardPlan(spec, A.yard, rot, (f, L) => {
    f.fill(-hu, L, -hv, hu, L, hv, ID.oak_planks);
    wallRing(f, -hu, -hv, hu, hv, L + 1, L + A.stone, ID.stone_brick);
    wallRing(f, -hu, -hv, hu, hv, L + A.stone + 1, L + A.stone + A.timber, log);
    f.fill(0, L + 1, hv, 0, L + 2, hv, ID.air); // the door, on the long side
    for (const u of [-2, 2]) f.set(u, L + 3, hv, ID.glass);
    f.set(-hu, L + 3, 0, ID.glass); f.set(hu, L + 3, 0, ID.glass);
    gable(f, -hu, -hv, hu, hv, L + A.stone + A.timber + 1, ID.shingle_red, true);
    f.set(-2, L + 1, -hv + 1, ID.campfire); // the stove, with the chimney outside the back wall
    f.fill(-2, L + 1, -hv - 1, -2, L + A.stone + A.timber + A.roofRise + 2, -hv - 1, ID.stone_brick); f.set(-2, L + A.stone + A.timber + A.roofRise + 3, -hv - 1, ID.smokestack);
    f.set(2, L + 1, -hv + 1, ID.hay_bale); f.set(3, L + 1, -hv + 1, ID.hay_bale); f.set(hu - 1, L + 1, 1, ID.barrel); f.set(hu - 1, L + 2, 1, ID.lantern); f.set(-hu + 1, L + 1, 1, ID.vault_chest);
    f.set(A.fire[0], L, A.fire[1], ID.gravel); f.set(A.fire[0], L + 1, A.fire[1], ID.campfire);
    for (const [u, v] of A.seats) f.set(u, L + 1, v, log);
    A.woodpile.forEach(([u, v], i) => f.fill(u, L + 1, v, u, L + 1 + (i % 2), v, ID.oak_log));
  }, [critterLocal(gen, spec, rot, -6, -6)]);
  return {...made, entities: fireEntities(spec, rot, A.fire, A.seats, A.tellerShare)};
}

/* ---------------- ruined-road convoy ---------------- */

const CONVOY = {
  reach: 21, yard: 18, half: 18, width: 1, wagons: [{u: -14, kind: "cover", v: 0}, {u: -5, kind: "broken", v: 0}, {u: 3, kind: "tipped", v: 1}, {u: 11, kind: "burnt", v: 0}], length: 4,
  road: [[ID.cobble, 6], [ID.gravel, 3], [ID.mossy_brick, 2], [ID.dirt, 1]], cargoCount: 10, cargo: [ID.crate, ID.barrel, ID.crate, ID.rubble], bones: [[-8, 3], [8, -3], [15, 3]], fire: [-1, 4],
};

/** Command. One wagon with its back-left corner at local (u0, v0): a plank bed with wheels, and by kind a covered, a broken, a tipped or a burnt wreck. */
function drawWagon(f, L, spec, kind, u0, v0) {
  const C = CONVOY, last = u0 + C.length - 1;
  const wheel = (u, side) => f.fill(u, L + 1, v0 + side * 2, u, L + 2, v0 + side * 2, ID.fence);
  if (kind === "tipped") { // on its side: the bed stands up along one flank and the wheels point at the sky
    f.fill(u0, L + 1, v0 + 1, last, L + 3, v0 + 1, ID.oak_planks);
    f.fill(u0, L + 1, v0 - 1, last, L + 1, v0 - 1, ID.oak_planks, id => id === 0);
    for (const u of [u0, last]) f.fill(u, L + 1, v0 + 2, u, L + 2, v0 + 2, ID.fence);
    f.set(u0 + 1, L + 1, v0 - 2, ID.crate); f.set(last, L + 1, v0 - 1, ID.barrel);
    return;
  }
  for (let u = u0; u <= last; u++) for (let dv = -1; dv <= 1; dv++) {
    const gone = kind === "burnt" ? unit(spec, 410, u, 0, dv) < 0.5 : kind === "broken" && u >= u0 + 2 && dv >= 0;
    if (!gone) f.set(u, L + 1, v0 + dv, kind === "burnt" ? ID.bog_planks : ID.oak_planks);
  }
  for (const side of [-1, 1]) for (const u of [u0, last]) if (kind !== "broken" || u === u0 || side < 0) wheel(u, side);
  if (kind === "cover") {
    for (const side of [-1, 1]) f.fill(u0, L + 2, v0 + side, last, L + 3, v0 + side, ID.pine_planks);
    f.fill(u0, L + 4, v0 - 1, last, L + 4, v0 + 1, ID.thatch);
    f.set(u0 + 1, L + 2, v0, ID.vault_chest); f.set(last - 1, L + 2, v0, ID.crate);
  }
  if (kind === "broken") { f.fill(u0, L + 2, v0 - 1, u0, L + 3, v0 - 1, ID.pine_planks); f.set(u0 + 1, L + 2, v0, ID.barrel); }
  if (kind === "burnt") { f.set(u0, L + 2, v0 - 1, ID.bog_planks); f.set(last, L + 2, v0 + 1, ID.bog_planks); }
}

/** Query. Plans the ruined-road convoy: a cracked cobble road with four wagons stopped on it (one covered with a chest, one broken, one tipped, one burnt), spilled cargo, old bones and a cold fire. */
function planConvoy(gen, spec) {
  const C = CONVOY, rot = turnsOf(spec);
  return yardPlan(spec, C.yard, rot, (f, L) => {
    for (let u = -C.half; u <= C.half; u++) for (let v = -C.width; v <= C.width; v++) f.set(u, L, v, unit(spec, 411, u, 0, v) < 0.08 ? ID.air : pick(C.road, unit(spec, 412, u, 0, v)));
    for (const w of C.wagons) drawWagon(f, L, spec, w.kind, w.u, w.v);
    for (let i = 0; i < C.cargoCount; i++) {
      const u = Math.round((unit(spec, 413, i) - 0.5) * 2 * C.half), v = (unit(spec, 414, i) < 0.5 ? -1 : 1) * (3 + Math.floor(unit(spec, 415, i) * 3));
      f.set(u, L + 1, v, pick(C.cargo.map(id => [id, 1]), unit(spec, 416, i)));
    }
    for (const [u, v] of C.bones) f.set(u, L + 1, v, ID.bone_block);
    const [fu, fv] = C.fire;
    f.set(fu, L, fv, ID.coal_ore); for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) f.set(fu + du, L + 1, fv + dv, ID.cobble);
  }, [critterLocal(gen, spec, rot, 0, 7)]);
}

/** The inland types, in the shape of the finds registries. */
export const INLAND_WILD = [
  {key: "monastery", name: "Mountain Monastery", weight: 1.2, reach: MONK.reach, range: 9, biomes: [PEAKS, FROST, NEEDLE, TAIGA, CRATER], plan: planMonastery,
    blurb: "A stone wall round a courtyard with a gate, a chapel with a shingle roof and a chest, a bell tower with a ladder, a dormitory, a well and a vegetable garden."},
  {key: "cable_car", name: "Cable-Car Station", weight: 1.2, reach: CABLE.reach, range: 8, biomes: [PEAKS, FROST, NEEDLE, TAIGA], plan: planCableCar,
    blurb: "A timber station with its front open to the line: three gantries in a row, a rope between them and a gondola hanging from it."},
  {key: "alpine_hut", name: "Alpine Hut", weight: 2.5, reach: ALPINE.reach, range: 7, biomes: [PEAKS, FROST, NEEDLE, TAIGA, WOODS, GLADE, WEALD], plan: planAlpineHut,
    blurb: "A stone base under a timber cabin with a steep shingle roof and a chimney, a woodpile, and a fire with log seats where the keeper tells tales."},
  {key: "ruined_convoy", name: "Ruined-Road Convoy", weight: 1.8, reach: CONVOY.reach, range: 6, biomes: [FLATS, SAVANNA, DUNES, MESA, WOODS, GLADE, TAIGA], plan: planConvoy,
    blurb: "A cracked cobble road with four wagons stopped on it: one covered and holding a chest, one broken, one tipped, one burnt. Spilled cargo, old bones and a cold fire."},
];
