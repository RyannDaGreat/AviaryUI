/**
 * Small settlements, roadside things and land features of the wild (surface291, owner msg 293 "diversity"): a sheep fold, a charcoal burners' clearing, a pilgrim's waystation,
 * a hunter's blind, a boulder garden, a giant's chair, a crossroads hamlet, a fox den and a peat cutters' camp. Each is drawn in a frame (common.js yardPlan on levelled
 * ground for built things, framePlan on the natural ground for land features), so it turns with its seed, and creatures of the biome live round it.
 */
import {ID, BIOME, unit, turnsOf, isSoft, clearSoft, stampEllipsoid, mix} from "../structures/finds/wonders/shared.js";
import {mushroomSpots} from "../structures/finds/wonders/growth.js";
import {ladderOnPost} from "../structures/kit.js";
import {ERA_SEATS} from "../world/era.js";
import {SEAT_LINES} from "../giantseats/lore.js";
import {yardPlan, framePlan, frameEllipsoid, groundCritters as critters, biomeAt, woodOf, masonryOf, swept} from "./common.js";

const {DUNES, MESA, SAVANNA, WOODS, WEALD, GLADE, DELL, BLOOM, BOG, HOLLOW, FROST, TAIGA, NEEDLE, PEAKS, FLATS, CRATER} = BIOME;

/** Pure function. The local cells of a range [-n, n]. @example span(2) // [-2, -1, 0, 1, 2] */
const span = n => Array.from({length: 2 * n + 1}, (_, i) => i - n);
/** The four quarter-turn steps (du, dv) of a local door side: east, west, south, north. */
const SIDES = {east: [1, 0], west: [-1, 0], south: [0, 1], north: [0, -1]};
/** Command-free filter: a block that a structure may replace (air and plants). */
const openOrSoft = id => id === 0 || isSoft(id);

/**
 * Command. A small square hut: a plank floor, walls with a door on one side and a window opposite, and a stepped roof.
 *
 * @param {object} f - frame (kit.js makeFrame) @param {number} L - ground level
 * @param {{u: number, v: number, half: number, wallHeight: number, wall: number, roof: number, door: keyof SIDES, floor?: number}} h - the hut: centre, half size, wall height,
 *   blocks of walls and roof, the side of the door
 */
export function smallHut(f, L, h) {
  const [du, dv] = SIDES[h.door], doorU = h.u + du * h.half, doorV = h.v + dv * h.half, windowU = h.u - du * h.half, windowV = h.v - dv * h.half;
  for (const v of span(h.half)) for (const u of span(h.half)) {
    const edge = Math.abs(u) === h.half || Math.abs(v) === h.half;
    f.fill(h.u + u, L, h.v + v, h.u + u, L, h.v + v, h.floor ?? ID.oak_planks);
    f.fill(h.u + u, L + 1, h.v + v, h.u + u, L + h.wallHeight, h.v + v, edge ? h.wall : 0);
  }
  f.fill(doorU, L + 1, doorV, doorU, L + 2, doorV, ID.air);
  f.set(windowU, L + 2, windowV, ID.glass);
  const rise = Math.ceil(h.half / 2);
  for (let k = 0; k <= rise; k++) { const r = h.half + 1 - k; f.fill(h.u - r, L + h.wallHeight + 1 + k, h.v - r, h.u + r, L + h.wallHeight + 1 + k, h.v + r, h.roof); }
}

/* ---------------- sheep fold ---------------- */

const FOLD = {reach: 13, yard: 10, pen: [-2, 0], penRadius: [5.2, 6.2], gate: 1, hut: {u: 8, v: 0, half: 1, wallHeight: 3, door: "west"}, trough: [-4, -3, 0, -1], hay: [[-5, 3], [-5, 4]], sheep: [[-1, 1], [-3, 2], [0, -2], [-2, -1]]};

/** Query. Plans the sheep fold: a round dry-stone pen with a gap for a gate, a water trough and hay inside, sheep in it, and the shepherd's small hut beside it. */
function planSheepFold(gen, spec) {
  const F = FOLD, post = woodOf(biomeAt(gen, spec));
  return yardPlan(spec, F.yard, turnsOf(spec), (f, L) => {
    for (const v of span(F.yard)) for (const u of span(F.yard)) {
      const d = Math.hypot(u - F.pen[0], v - F.pen[1]), gate = Math.abs(u - F.pen[0]) <= F.gate && v > 0;
      if (d >= F.penRadius[0] && d < F.penRadius[1] && !gate) {
        f.fill(u, L + 1, v, u, L + 1 + (unit(spec, 301, u, 0, v) < 0.35 ? 1 : 0), v, ID.cobble);
        if (unit(spec, 302, u, 0, v) < 0.3) f.set(u, L + 3, v, ID.fence);
      }
    }
    const [tu0, tv0, tu1, tv1] = F.trough;
    for (let v = tv0 - 1; v <= tv1 + 1; v++) for (let u = tu0 - 1; u <= tu1 + 1; u++) {
      const rim = u < tu0 || u > tu1 || v < tv0 || v > tv1;
      f.fill(u, L, v, u, rim ? L + 1 : L, v, rim ? ID.stone_brick : ID.water_8);
    }
    for (const [u, v] of F.hay) f.set(u, L + 1, v, ID.hay_bale);
    smallHut(f, L, {...F.hut, wall: post, roof: ID.thatch});
    f.set(F.hut.u - F.hut.half - 2, L + 1, F.hut.v + 1, ID.fence); f.set(F.hut.u - F.hut.half - 2, L + 2, F.hut.v + 1, ID.lantern);
    for (const [u, v] of F.sheep) f.spawn("sheep", u, L + 1, v);
  }, critters(gen, spec, F.reach, 1));
}

/* ---------------- charcoal burners' clearing ---------------- */

const CHARCOAL = {reach: 14, yard: 11, ground: [[-9, 9], [-9, 9]], radius: 9, kilns: [[-4, -3], [4, -3]], kilnRadii: [3, 2.6], logs: [[7, 4], [8, 4], [7, 5], [8, 6], [6, 6], [9, 5]], logHeight: [2, 3], fire: [0, 2], seats: [[-2, 2], [2, 2]], hut: {u: 0, v: 8, half: 1, wallHeight: 3, door: "north"}};

/** Query. Plans the charcoal burners' clearing: a patch of bare ash and dirt in the woods, two earth-covered kilns with smoke holes, stacks of logs, a fire with seats and a small hut. */
function planCharcoalClearing(gen, spec) {
  const C = CHARCOAL, post = woodOf(biomeAt(gen, spec));
  return yardPlan(spec, C.yard, turnsOf(spec), (f, L, b) => {
    for (const v of span(C.radius)) for (const u of span(C.radius)) {
      if (Math.hypot(u, v) <= C.radius - unit(spec, 310, u, 0, v) * 2) f.set(u, L, v, unit(spec, 311, u, 0, v) < 0.5 ? ID.ashsoil : ID.dirt);
    }
    for (const [ku, kv] of C.kilns) {
      frameEllipsoid(f, b, ku, L, kv, C.kilnRadii[0], C.kilnRadii[1], C.kilnRadii[0], (x, y) => y > L + 1 ? ID.dirt : ID.cobble, openOrSoft);
      f.set(ku, L + Math.ceil(C.kilnRadii[1]) + 1, kv, ID.smokestack);
      f.fill(ku, L + 1, kv + Math.floor(C.kilnRadii[0]) - 1, ku, L + 1, kv + Math.floor(C.kilnRadii[0]), ID.air); // the mouth
    }
    C.logs.forEach(([u, v], i) => f.fill(u, L + 1, v, u, L + 1 + (i % 2 ? C.logHeight[0] : C.logHeight[1]) - 1, v, post));
    f.set(C.fire[0], L, C.fire[1], ID.gravel); f.set(C.fire[0], L + 1, C.fire[1], ID.campfire);
    for (const [u, v] of C.seats) f.set(u, L + 1, v, ID.stool_oak);
    smallHut(f, L, {...C.hut, wall: post, roof: ID.thatch});
  }, critters(gen, spec, C.reach, 2));
}

/* ---------------- pilgrim's waystation ---------------- */

const WAYSTATION = {reach: 8, yard: 5, half: 2, postHeight: 3, bell: [0, 3, 0], stools: [[-1, 1], [1, 1]], water: [-2, -1], lantern: [3, 2]};

/** Query. Plans the pilgrim's waystation: an open shelter on four posts with a gravel floor, a thatch roof, a bell under it, two stools, a barrel of water and a lantern on a post outside. */
function planWaystation(gen, spec) {
  const W = WAYSTATION, post = woodOf(biomeAt(gen, spec));
  return yardPlan(spec, W.yard, turnsOf(spec), (f, L) => {
    for (const v of span(W.half)) for (const u of span(W.half)) f.set(u, L, v, ID.gravel);
    for (const su of [-W.half, W.half]) for (const sv of [-W.half, W.half]) f.fill(su, L + 1, sv, su, L + W.postHeight, sv, post);
    for (const k of [W.half + 1, W.half]) {
      const y = L + W.postHeight + 1 + (k === W.half ? 1 : 0);
      f.fill(-k, y, -k, k, y, k, ID.thatch);
    }
    f.set(W.bell[0], L + W.postHeight, W.bell[2], ID.bell);
    for (const [u, v] of W.stools) f.set(u, L + 1, v, ID.stool_oak);
    f.set(W.water[0], L + 1, W.water[1], ID.barrel);
    f.set(W.lantern[0], L + 1, W.lantern[1], ID.fence); f.set(W.lantern[0], L + 2, W.lantern[1], ID.lantern);
  }, critters(gen, spec, W.reach, 1));
}

/* ---------------- hunter's blind ---------------- */

const BLIND = {reach: 8, yard: 5, half: 2, deck: 5, wallHeight: 2, roofGap: 3, ladder: 3, crate: [-1, -1], lantern: [1, -1]};

/** Query. Plans the hunter's blind: a plank platform on four log legs, low walls on three sides, a thatch roof, a ladder up the open side, a crate and a lantern on the deck. */
function planHuntersBlind(gen, spec) {
  const B = BLIND, post = woodOf(biomeAt(gen, spec)), deckY = (L) => L + B.deck, top = B.deck + B.wallHeight + B.roofGap - 1;
  return yardPlan(spec, B.yard, turnsOf(spec), (f, L) => {
    for (const su of [-B.half, B.half]) for (const sv of [-B.half, B.half]) f.fill(su, L + 1, sv, su, L + top, sv, post);
    f.fill(-B.half, deckY(L), -B.half, B.half, deckY(L), B.half, ID.oak_planks);
    for (const [u0, v0, u1, v1] of [[-B.half, -B.half, B.half, -B.half], [-B.half, -B.half, -B.half, B.half], [B.half, -B.half, B.half, B.half]]) f.fill(u0, deckY(L) + 1, v0, u1, deckY(L) + B.wallHeight, v1, ID.pine_planks);
    f.fill(-B.half - 1, L + top + 1, -B.half - 1, B.half + 1, L + top + 1, B.half + 1, ID.thatch);
    ladderOnPost(f, 0, B.ladder, L + 1, deckY(L), 2, post);
    f.set(B.crate[0], deckY(L) + 1, B.crate[1], ID.crate);
    f.set(B.lantern[0], deckY(L) + 1, B.lantern[1], ID.lantern);
  }, critters(gen, spec, B.reach, 2));
}

/* ---------------- boulder garden ---------------- */

const BOULDERS = {reach: 16, count: 6, orbit: 11, gap: 5, radius: [1.8, 3.2], height: [1.4, 2.4], sink: 0.5, rock: [ID.mossstone, ID.stone, ID.mossstone, ID.cobble], plants: 40, plantRadius: 13, flowers: ["fern", "flower_daisy", "flower_bluebell", "fern", "flower_lavender", "moss_patch"]};

/** Query. Plans the boulder garden: six big mossy boulders half sunk in the ground with ferns and wild flowers between them. */
function planBoulderGarden(gen, spec) {
  const B = BOULDERS, rect = [spec.x - B.reach, spec.z - B.reach, spec.x + B.reach, spec.z + B.reach];
  const spots = mushroomSpots(i => unit(spec, 320, i), B.count, B.orbit, B.gap).map(([ox, oz], i) => [spec.x + ox, spec.z + oz, mix(B.radius[0], B.radius[1], unit(spec, 321, i)), mix(B.height[0], B.height[1], unit(spec, 322, i))]);
  return {rect, parts: [{rect, draw: b => {
    for (let i = 0; i < B.plants; i++) {
      const a = unit(spec, 323, i) * Math.PI * 2, r = Math.sqrt(unit(spec, 324, i)) * B.plantRadius, x = Math.round(spec.x + Math.cos(a) * r), z = Math.round(spec.z + Math.sin(a) * r);
      if (!b.inside(x, z)) continue;
      const g = b.groundAt(x, z), key = B.flowers[Math.floor(unit(spec, 325, i) * B.flowers.length)];
      if (b.get(x, g + 1, z) === 0) b.set(x, g + 1, z, ID[key]);
    }
    spots.forEach(([x, z, r, h], i) => {
      const g = b.groundAt(x, z);
      clearSoft(b, x, z, g + 1, g + 4);
      stampEllipsoid(b, x, g + B.sink, z, r, h, r * mix(0.7, 1, unit(spec, 326, i)), (px, py, pz) => B.rock[Math.floor(unit(spec, 327, px, py, pz) * B.rock.length)], id => id === 0 || isSoft(id) || id === ID.grass || id === ID.dirt);
    });
  }}, ...critters(gen, spec, B.reach - 2, 2)]};
}

/* ---------------- giant's chair ---------------- */

const CHAIR = {reach: 12, yard: 9, plinth: [-4, -3, 4, 4], seat: [-2, -2, 2, 1], step: [-2, 2, 2, 2], back: [-2, -2, 2, -2], backHeight: [4, 9], crest: [-1, 1, 10], arms: [-3, 3, -2, 1], armHeight: [2, 5], urn: [0, 3],
  /** On the seat (ERA_SEATS, giantseats/): local (u, v) of the cushion you sit on, the note (read it with the use button) and the chest of things down the side. The seat top is L + seatTop. */
  seatTop: 3, cushion: [0, -1], note: [1, -1], nook: [-1, -1]};

/** Command. The things on a rest seat: a cushion to sit on (a bean bag: the giants' cushion, a block to us), a note and a chest down the side. See giantseats/lore.js. @param {object} f - frame @param {number} L */
function drawSeatThings(f, L) {
  const C = CHAIR, y = L + C.seatTop + 1;
  f.set(C.cushion[0], y, C.cushion[1], ID.beanbag_red); f.set(C.note[0], y, C.note[1], ID.story_note); f.set(C.nook[0], y, C.nook[1], ID.vault_chest);
}

/** Query. Plans the giant's chair: a throne of masonry about three times a person's size on a low plinth, with steps up to the seat, high arms and a tall back with a crest. */
function planGiantsChair(gen, spec) {
  const C = CHAIR, [wall, worn] = masonryOf(biomeAt(gen, spec));
  return yardPlan(spec, C.yard, turnsOf(spec), (f, L) => {
    const block = (u, v) => unit(spec, 330, u, 0, v) < 0.25 ? worn : wall;
    const fillMixed = (u0, y0, v0, u1, y1, v1) => { for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) f.fill(u, y0, v, u, y1, v, block(u, v)); };
    fillMixed(C.plinth[0], L, C.plinth[1], C.plinth[2], L + 1, C.plinth[3]);
    fillMixed(C.seat[0], L + 2, C.seat[1], C.seat[2], L + 3, C.seat[3]);
    fillMixed(C.step[0], L + 2, C.step[1], C.step[2], L + 2, C.step[3]);
    fillMixed(C.back[0], L + C.backHeight[0], C.back[1], C.back[2], L + C.backHeight[1], C.back[3]);
    fillMixed(C.crest[0], L + C.crest[2], C.back[1], C.crest[1], L + C.crest[2], C.back[3]);
    for (const u of [C.arms[0], C.arms[1]]) fillMixed(u, L + C.armHeight[0], C.arms[2], u, L + C.armHeight[1], C.arms[3]);
    f.set(C.urn[0], L + 2, C.urn[1], ID.barrel);
    if (f.era >= ERA_SEATS) drawSeatThings(f, L);
  }, critters(gen, spec, C.reach, 1));
}

/* ---------------- crossroads hamlet ---------------- */

const HAMLET = {reach: 18, yard: 14, road: 1, roadLength: 13, well: 1, huts: [[-8, -8, "east"], [8, -8, "south"], [-8, 8, "north"], [8, 8, "west"]], hutHalf: 2, lamps: [[3, 3], [-3, -3]], stalls: [[-3, 3], [3, -3]]};

/** Query. Plans the crossroads hamlet: gravel roads crossing at a stone well with a lantern post at the corners, four small houses with their doors toward the well, and a barrel and a crate by two of them. */
function planCrossroadsHamlet(gen, spec) {
  const H = HAMLET, post = woodOf(biomeAt(gen, spec));
  return yardPlan(spec, H.yard, turnsOf(spec), (f, L) => {
    f.fill(-H.roadLength, L, -H.road, H.roadLength, L, H.road, ID.gravel); f.fill(-H.road, L, -H.roadLength, H.road, L, H.roadLength, ID.gravel);
    for (const v of span(H.well)) for (const u of span(H.well)) {
      const rim = Math.abs(u) === H.well || Math.abs(v) === H.well;
      if (rim) f.fill(u, L, v, u, L + 1, v, ID.stone_brick); else f.fill(u, L - 1, v, u, L, v, ID.water_8);
    }
    for (const [u, v, door] of H.huts) smallHut(f, L, {u, v, half: H.hutHalf, wallHeight: 3, wall: (u + v) % 16 === 0 ? post : ID.oak_planks, roof: unit(spec, 340, u, 0, v) < 0.5 ? ID.thatch : ID.shingle_red, door});
    for (const [u, v] of H.lamps) { f.set(u, L + 1, v, ID.lamp_post); }
    f.set(H.stalls[0][0], L + 1, H.stalls[0][1], ID.barrel); f.set(H.stalls[1][0], L + 1, H.stalls[1][1], ID.crate);
  }, critters(gen, spec, H.reach - 2, 2));
}

/* ---------------- fox den ---------------- */

const DEN = {reach: 10, radii: [6, 3.5, 5], tunnel: {u0: 0, u1: 1, v0: 0, v1: 4, height: 2}, bones: [[0, 1], [1, 3]], foxes: [[0, 6], [2, 7]], ferns: 14, fernRadius: 8};

/** Query. Plans the fox den: a grassy mound with a low tunnel mouth in its south side, bones in the mouth, ferns round it and foxes out in front. */
function planFoxDen(gen, spec) {
  const D = DEN;
  return framePlan(spec, D.reach, turnsOf(spec), (f, L, b) => {
    frameEllipsoid(f, b, 0, L, 0, D.radii[0], D.radii[1], D.radii[2], (x, y) => y >= L + 2 ? ID.grass : ID.dirt, openOrSoft);
    const T = D.tunnel;
    f.fill(T.u0, L + 1, T.v0, T.u1, L + T.height, T.v1, ID.air);
    f.fill(T.u0, L + 3, T.v0, T.u1, L + 3, T.v1, ID.dirt);
    for (const [u, v] of D.bones) f.set(u, L + 1, v, ID.bone_block);
    for (let i = 0; i < D.ferns; i++) {
      const a = unit(spec, 350, i) * Math.PI * 2, r = D.radii[0] + 1 + unit(spec, 351, i) * (D.fernRadius - D.radii[0]), u = Math.round(Math.cos(a) * r), v = Math.round(Math.sin(a) * r);
      if (f.inside(u, v) && f.get(u, L + 1, v) === 0) f.set(u, L + 1, v, ID.fern);
    }
    for (const [u, v] of D.foxes) f.spawn("fox", u, L + 2, v);
  }, critters(gen, spec, D.reach, 1));
}

/* ---------------- peat cutters' camp ---------------- */

const PEAT = {reach: 12, yard: 8, hut: {u: -3, v: -3, half: 1, wallHeight: 3, door: "south"}, stacks: [[3, -4], [5, -4], [3, -2], [5, -2], [4, 1], [6, 1]], stackHeight: 2, walk: [[-3, -1, -3, 3], [-3, 3, 7, 3]], fire: [-5, 2]};

/** Query. Plans the peat cutters' camp: a reed-thatch hut of bog logs, stacks of cut peat drying in rows, a plank walk across the wet ground and a fire. */
function planPeatCamp(gen, spec) {
  const P = PEAT, post = woodOf(biomeAt(gen, spec));
  return yardPlan(spec, P.yard, turnsOf(spec), (f, L) => {
    smallHut(f, L, {...P.hut, wall: post, roof: ID.thatch});
    for (const [u, v] of P.stacks) f.fill(u, L + 1, v, u + 1, L + P.stackHeight, v, ID.peat);
    for (const [u0, v0, u1, v1] of P.walk) f.fill(u0, L, v0, u1, L, v1, ID.oak_planks);
    f.set(P.fire[0], L, P.fire[1], ID.gravel); f.set(P.fire[0], L + 1, P.fire[1], ID.campfire);
  }, critters(gen, spec, P.reach, 2));
}

/** The place types, in the shape of the finds registries. */
export const SETTLE_WILD = [
  {key: "sheep_fold", name: "Sheep Fold", weight: 3, reach: FOLD.reach, range: 6, biomes: [BLOOM, DELL, FLATS, WEALD, PEAKS, GLADE, TAIGA, SAVANNA, NEEDLE], plan: swept(planSheepFold),
    blurb: "A round dry-stone pen with a gap for a gate, sheep inside, a water trough and hay, and the shepherd's small hut beside it."},
  {key: "charcoal_clearing", name: "Charcoal Burners' Clearing", weight: 2.5, reach: CHARCOAL.reach, range: 6, biomes: [WOODS, TAIGA, NEEDLE, WEALD, GLADE], plan: planCharcoalClearing,
    blurb: "A bare patch of ash in the woods, two earth-covered kilns with smoke holes, stacks of logs, a fire with seats and a small hut."},
  {key: "waystation", name: "Pilgrim's Waystation", weight: 3, reach: WAYSTATION.reach, range: 5, biomes: [FLATS, WOODS, WEALD, SAVANNA, DUNES, MESA, TAIGA, DELL, BLOOM, GLADE, NEEDLE], plan: planWaystation,
    blurb: "An open shelter on four posts with a gravel floor and a thatch roof, a bell under it, two stools, a barrel of water and a lantern on a post."},
  {key: "hunters_blind", name: "Hunter's Blind", weight: 2.5, reach: BLIND.reach, range: 5, biomes: [WOODS, TAIGA, NEEDLE, WEALD, DELL, GLADE], plan: planHuntersBlind,
    blurb: "A plank platform on four log legs with low walls on three sides and a thatch roof. A ladder goes up the open side."},
  {key: "boulder_garden", name: "Boulder Garden", weight: 3, reach: BOULDERS.reach, range: 12, biomes: [FLATS, WOODS, WEALD, DELL, BLOOM, TAIGA, GLADE], plan: swept(planBoulderGarden),
    blurb: "Six big mossy boulders half sunk in the ground, with ferns and wild flowers between them."},
  {key: "giants_chair", name: "Giant's Chair", weight: 1.5, reach: CHAIR.reach, range: 6, biomes: [MESA, PEAKS, CRATER, NEEDLE, SAVANNA, DUNES], plan: planGiantsChair,
    blurb: "A rest seat for a giant: masonry the size of the armchairs in the giants' hall, steps up to the seat, high arms and a tall crested back. Sit on the cushion for the view."},
  {key: "crossroads_hamlet", name: "Crossroads Hamlet", weight: 2, reach: HAMLET.reach, range: 6, biomes: [FLATS, WOODS, WEALD, BLOOM, SAVANNA, TAIGA, DELL, GLADE], plan: planCrossroadsHamlet,
    blurb: "Gravel roads crossing at a stone well, four small houses with their doors toward it, lantern posts, and a barrel and a crate by two of them."},
  {key: "fox_den", name: "Fox Den", weight: 3, reach: DEN.reach, range: 8, biomes: [WOODS, TAIGA, NEEDLE, WEALD, DELL, GLADE, FROST, FLATS], plan: swept(planFoxDen),
    blurb: "A grassy mound with a low tunnel mouth, bones in the mouth, ferns round it and foxes out in front."},
  {key: "peat_camp", name: "Peat Cutters' Camp", weight: 3, reach: PEAT.reach, range: 6, biomes: [BOG, HOLLOW], plan: planPeatCamp,
    blurb: "A small hut of bog logs with a thatch roof, stacks of cut peat drying in rows, a plank walk and a fire."},
];

/** What each of these says when you right click it (merged into wild/text.js). Short, plain, a little dry. */
export const SETTLE_LINES = {
  sheep_fold: ["A sheep fold. The wall is dry stone, and nobody has ever needed a gate to keep the sheep in.", "The trough is full. The shepherd is not about, and the sheep are not worried."],
  charcoal_clearing: ["A charcoal burners' clearing. Two kilns smoulder under their dirt, and the ground is black as far as the fire went.", "The burners work through the night. They are not here now, but the kilns are warm."],
  waystation: ["A waystation. A roof, a bell, two stools and a barrel of water, for whoever comes by.", "Ring the bell once if you stop. It is what you do."],
  hunters_blind: ["A hunter's blind, up on four legs. The walls are low so you can lie behind them and say nothing.", "The deer have seen it for years. They walk past it anyway."],
  boulder_garden: ["A boulder garden. Somebody's glacier left these, and the moss has been working on them ever since.", "Ferns grow in the cracks. The rocks do not mind."],
  giants_chair: SEAT_LINES.rest,
  crossroads_hamlet: ["A hamlet at a crossroads. Four houses, one well, and a lamp at the corner for people who are late.", "Every door faces the well. The roads go on to places none of these houses have been."],
  fox_den: ["A fox den. The mound is grass on top and bones at the door, and the foxes are watching from the ferns.", "The tunnel is low and goes in further than the light does."],
  peat_camp: ["A peat cutters' camp. The squares dry in stacks, and the hut is as damp as everything else here.", "The plank walk is the only dry way across. The cutters left a fire for after the work."],
};
