/**
 * More built wild places: a giant-tree village, a lava-tube mouth, a ruined watchtower line, a desert oasis town, a hermit hut and an abandoned mine. Each is
 * drawn in a frame (common.js framePlan, or yardPlan where the ground must be flat), so it turns with its seed.
 */
import {
  ID, BIOME, unit, turnsOf, localFrame, treeKit, bigTree, smallTree, stampTube, isSoft, clearSoft, groundOf, mix, rockPalette, rockAt,
} from "../structures/finds/wonders/shared.js";
import {ladderOnPost} from "../structures/kit.js";
import {fireEntities} from "./camp.js";
import {swept, framePlan, yardPlan, frameEllipsoid, stackOnGround, groundCritters as critters, critterAt, GROUND_CLEARANCE, biomeAt, woodOf, masonryOf} from "./common.js";

const {DUNES, MESA, SAVANNA, OASIS, WOODS, WEALD, GLADE, DELL, BLOOM, BOG, HOLLOW, FROST, TAIGA, NEEDLE, PEAKS, FLATS, CRATER} = BIOME;

/** Pure function. The opening n cells of a local range [-n, n]. @example span(2) // [-2, -1, 0, 1, 2] */
const span = n => Array.from({length: 2 * n + 1}, (_, i) => i - n);

/* ---------------- giant-tree village ---------------- */

const VILLAGE = {
  reach: 26, blobs: [[0, 2, 0, 7], [5, 0, 2, 5], [-4, -1, -3, 5], [2, -2, -5, 5], [-3, 0, 5, 4.5]],
  trees: [{u: 0, v: 0, height: 34, trunk: 3, tip: 1.5, decks: [[10, 8], [17, 6], [24, 4]]}, {u: -16, v: 5, height: 26, trunk: 2.4, tip: 1.2, decks: [[10, 5]]}, {u: 14, v: -6, height: 24, trunk: 2.4, tip: 1.2, decks: [[10, 5]]}],
  hut: {u: -5, v: 0, half: 1, wall: 3}, ladder: {v: 6, at: 0},
};

/** Query. Plans the giant-tree village: three huge trees with round plank decks at different heights, a hut on the lowest deck, rope-railed walks between the trees and a ladder up. */
function planTreeVillage(gen, spec) {
  const V = VILLAGE, kit = treeKit(biomeAt(gen, spec)), log = kit.log;
  return framePlan(spec, V.reach, turnsOf(spec), (f, L, b) => {
    const base = (u, v) => groundOf(gen, f.wx(u, v), f.wz(u, v));
    const deck = (t, y, r) => {
      for (const v of span(Math.ceil(r))) for (const u of span(Math.ceil(r))) {
        const d = Math.hypot(u, v);
        if (d > r || !f.inside(t.u + u, t.v + v)) continue;
        f.fill(t.u + u, y, t.v + v, t.u + u, y, t.v + v, ID.oak_planks, id => id === 0 || isSoft(id));
        if (d > r - 1 && (u + v) % 2 !== 0) f.fill(t.u + u, y + 1, t.v + v, t.u + u, y + 1, t.v + v, ID.fence, id => id === 0);
      }
    };
    for (const t of V.trees) {
      const x = f.wx(t.u, t.v), z = f.wz(t.u, t.v), g = base(t.u, t.v);
      clearSoft(b, x, z, g + 1, g + 3);
      bigTree(b, spec, x, g, z, kit, {height: t.height, trunk: t.trunk, tip: t.tip, blobs: V.blobs});
      for (const [h, r] of t.decks) deck(t, g + h, r);
    }
    const [main, ...satellites] = V.trees, mg = base(main.u, main.v), top = mg + main.decks[0][0];
    for (const s of satellites) { // a walk at deck height from the main deck to each satellite's deck
      const y = mg + main.decks[0][0], steps = Math.ceil(Math.hypot(s.u - main.u, s.v - main.v));
      for (let i = 0; i <= steps; i++) {
        const u = Math.round(mix(main.u, s.u, i / steps)), v = Math.round(mix(main.v, s.v, i / steps));
        f.fill(u, y, v, u, y, v, ID.oak_planks, id => id === 0 || isSoft(id));
        for (const [du, dv] of [[0, 1], [0, -1]]) f.fill(u + du, y, v + dv, u + du, y, v + dv, ID.oak_planks, id => id === 0 || isSoft(id));
        for (const dv of [-2, 2]) f.fill(u, y + 1, v + dv, u, y + 1, v + dv, ID.rope_rail, id => id === 0);
      }
    }
    const H = V.hut, hy = top + 1;
    for (const v of span(H.half)) for (const u of span(H.half)) {
      const edge = Math.abs(u) === H.half || Math.abs(v) === H.half, door = u === H.half && v === 0;
      f.fill(H.u + u, hy, H.v + v, H.u + u, hy + 1, H.v + v, edge && !door ? ID.pine_planks : 0);
      f.fill(H.u + u, hy + H.wall - 1, H.v + v, H.u + u, hy + H.wall - 1, H.v + v, ID.shingle_red);
    }
    f.set(H.u, hy, H.v, ID.vault_chest);
    f.set(H.u + H.half + 2, hy, H.v, ID.lantern);
    ladderOnPost(f, V.ladder.at, V.ladder.v, mg + 1, top, 2, log);
  }, critters(gen, spec, V.reach - 6, 3));
}

/* ---------------- lava-tube mouth ---------------- */

const LAVA = {reach: 18, mound: [10, 7, 9], tubeFrom: [0, -10], tubeTo: [0, 5], tubeY: 3, tubeR: [2.6, 2.3], pit: [[-1, 1], [0, 1], [1, 1], [-1, 2], [0, 2], [1, 2], [0, 3]], lamps: [[-1, 0], [1, 0], [0, 4]], crust: [[ID.slagrock, 6], [ID.basalt, 4], [ID.magmarock, 1]], skirt: [6, 8, 14], skirtShare: 0.3};

/** Query. Plans the lava-tube mouth: a mound of black rock with a round tunnel running into it, ember lamps along the wall and a pit of lava at the back. */
function planLavaTube(gen, spec) {
  const T = LAVA, pick = (x, y, z) => { const r = unit(spec, 180, x, y, z); return r < 0.15 ? ID.magmarock : r < 0.55 ? ID.basalt : ID.slagrock; };
  return framePlan(spec, T.reach, turnsOf(spec), (f, L, b) => {
    frameEllipsoid(f, b, 0, L, 0, T.mound[0], T.mound[1], T.mound[2], pick, id => id === 0 || isSoft(id) || id === ID.grass || id === ID.dirt);
    const a = [f.wx(T.tubeFrom[0], T.tubeFrom[1]), L + T.tubeY, f.wz(T.tubeFrom[0], T.tubeFrom[1])], c = [f.wx(T.tubeTo[0], T.tubeTo[1]), L + T.tubeY, f.wz(T.tubeTo[0], T.tubeTo[1])];
    stampTube(b, a, c, T.tubeR[0], T.tubeR[1], ID.air, id => id !== ID.bedrock);
    for (const [u, v] of T.pit) f.set(u, L, v, ID.lava_8);
    for (const [u, v] of T.lamps) f.set(u, L + 1, v, ID.emberlamp);
    for (let v = -T.skirt[2]; v <= -T.skirt[1]; v++) for (const u of span(T.skirt[0])) { // ash in front of the mouth
      const x = f.wx(u, v), z = f.wz(u, v);
      if (b.inside(x, z) && unit(spec, 181, x, 0, z) < T.skirtShare) b.set(x, b.groundAt(x, z), z, ID.ashsoil);
    }
  }, critters(gen, spec, T.reach, 1));
}

/* ---------------- ruined watchtower line ---------------- */

const WATCH = {reach: 32, towers: [[-22, 9, 2], [0, 6, 2], [22, 3, 2]], wallHeight: [0, 2], wallGap: 0.25, doorHeight: 2, chestAt: [0, 0], ragged: 0.4, spawn: [0, 7]};

/** Query. Plans the ruined watchtower line: three square towers a long walk apart, tall, middle and stump, joined by a low broken wall; a chest in the tall one. */
function planWatchLine(gen, spec) {
  const W = WATCH, [wall, worn] = masonryOf(biomeAt(gen, spec)), frame = localFrame(spec, turnsOf(spec)), spawnCell = [frame.wx(...W.spawn), frame.wz(...W.spawn)];
  return framePlan(spec, W.reach, turnsOf(spec), (f, L, b) => {
    W.towers.forEach(([cu, height, half], ti) => {
      for (const v of span(half)) for (const u of span(half)) {
        if (Math.abs(u) !== half && Math.abs(v) !== half) continue;
        const door = v === half && u === 0, h = height - Math.floor(unit(spec, 190, f.wx(cu + u, v), ti, f.wz(cu + u, v)) * W.ragged * height);
        stackOnGround(f, b, cu + u, v, door ? 0 : h, unit(spec, 191, cu + u, ti, v) < 0.4 ? worn : wall);
      }
      if (ti === 0) stackOnGround(f, b, cu, 0, 1, ID.vault_chest);
    });
    for (let i = 0; i < W.towers.length - 1; i++) {
      const [a, , ah] = W.towers[i], [c, , ch] = W.towers[i + 1];
      for (let u = a + ah + 1; u < c - ch; u++) {
        if (unit(spec, 192, u, i, 0) < W.wallGap) continue;
        stackOnGround(f, b, u, 0, W.wallHeight[0] + 1 + Math.floor(unit(spec, 193, u, i, 0) * (W.wallHeight[1] + 1)), unit(spec, 194, u, i, 0) < 0.5 ? worn : wall);
      }
    }
  }, [critterAt(spec, biomeAt(gen, spec), 0, ...spawnCell, (x, z) => groundOf(gen, x, z) + GROUND_CLEARANCE)]);
}

/* ---------------- desert oasis town ---------------- */

const OASISTOWN = {reach: 24, yard: 17, pool: 3.5, rim: 4.6, houses: [[-11, -9], [10, -10], [-11, 9], [11, 8]], half: 2, wallHeight: 3, palms: [[-5, -4], [5, -4], [-5, 5], [6, 5], [0, -7]], palmHeight: [6, 8], awning: [[-2, 8], [2, 8]], awnings: ["fluff_orange", "fluff_red", "fluff_teal", "fluff_yellow"]};

/** Query. Plans the desert oasis town: a round pool in a sandstone rim, palms round it, four flat-roofed sandstone houses with doors facing the pool and a small market stall. */
function planOasisTown(gen, spec) {
  const O = OASISTOWN, kit = treeKit(biomeAt(gen, spec)), awning = ID[O.awnings[spec.seed % O.awnings.length]];
  return yardPlan(spec, O.yard, turnsOf(spec), (f, L, b) => {
    for (const v of span(Math.ceil(O.rim))) for (const u of span(Math.ceil(O.rim))) {
      const d = Math.hypot(u, v);
      if (d <= O.pool) { f.fill(u, L - 2, v, u, L - 2, v, ID.sand); f.fill(u, L - 1, v, u, L, v, ID.water_8); }
      else if (d <= O.rim) f.set(u, L, v, ID.sandstone_brick);
    }
    for (const [hu, hv] of O.houses) { // the door is on the side that faces the pool
      const doorOnU = Math.abs(hu) >= Math.abs(hv), doorU = -Math.sign(hu) * O.half, doorV = -Math.sign(hv) * O.half;
      for (const v of span(O.half)) for (const u of span(O.half)) {
        const edge = Math.abs(u) === O.half || Math.abs(v) === O.half, isDoor = doorOnU ? u === doorU && v === 0 : v === doorV && u === 0;
        f.fill(hu + u, L, hv + v, hu + u, L, hv + v, ID.sandstone);
        f.fill(hu + u, L + 1, hv + v, hu + u, L + O.wallHeight, hv + v, edge && !isDoor ? ID.sandstone_brick : 0);
        f.fill(hu + u, L + O.wallHeight + 1, hv + v, hu + u, L + O.wallHeight + 1, hv + v, ID.sandstone);
        if (edge) f.set(hu + u, L + O.wallHeight + 2, hv + v, ID.sandstone_brick);
      }
      f.set(hu, L + 2, hv + Math.sign(hv) * O.half, ID.glass);
      f.set(hu, L + 1, hv, ID.hay_bale); f.set(hu + 1, L + 1, hv - 1, ID.crate);
    }
    for (const [u, v] of O.palms) smallTree(b, spec, f.wx(u, v), L, f.wz(u, v), kit, Math.round(mix(O.palmHeight[0], O.palmHeight[1], unit(spec, 200, u, 0, v))), 2.4);
    for (const [u, v] of O.awning) f.fill(u, L + 1, v, u, L + 3, v, ID.fence);
    f.fill(O.awning[0][0], L + 3, O.awning[0][1], O.awning[1][0], L + 3, O.awning[1][1], awning);
    f.set(0, L + 1, O.awning[0][1], ID.crate); f.set(1, L + 1, O.awning[0][1], ID.barrel);
  }, critters(gen, spec, O.yard, 3));
}

/* ---------------- hermit hut ---------------- */

const HERMIT = {reach: 12, yard: 8, half: 2, wallHeight: 3, roofRise: 2, woodpile: [[-5, 1], [-5, 2], [-5, 3]], garden: [[4, -4], [5, -4], [6, -4], [4, -5], [5, -5], [6, -5]], chimney: [-2, -2], fire: [5, 1], seats: [[7, 1], [5, 3], [5, -1]], tellerShare: 0.6};

/** Query. Plans the hermit hut: a small plank hut with a stepped thatch roof and a stone chimney, a chest inside, a woodpile, a garden of bushes and a lantern at the door. */
function planHermitHut(gen, spec) {
  const H = HERMIT, post = woodOf(biomeAt(gen, spec)), rot = turnsOf(spec);
  const made = yardPlan(spec, H.yard, rot, (f, L) => {
    for (const v of span(H.half)) for (const u of span(H.half)) {
      const edge = Math.abs(u) === H.half || Math.abs(v) === H.half, door = u === 0 && v === H.half;
      f.fill(u, L, v, u, L, v, ID.oak_planks);
      f.fill(u, L + 1, v, u, L + H.wallHeight, v, edge && !door ? (u === -H.half || u === H.half ? post : ID.oak_planks) : 0);
    }
    f.set(-H.half, L + 2, 0, ID.glass); f.set(H.half, L + 2, 0, ID.glass);
    for (let k = 0; k <= H.roofRise; k++) { const h = H.half + 1 - k; f.fill(-h, L + H.wallHeight + 1 + k, -h, h, L + H.wallHeight + 1 + k, h, ID.thatch); }
    f.fill(H.chimney[0], L + 1, H.chimney[1], H.chimney[0], L + H.wallHeight + 3, H.chimney[1], ID.cobble); f.set(H.chimney[0], L + H.wallHeight + 4, H.chimney[1], ID.smokestack);
    f.set(0, L + 1, -1, ID.vault_chest); f.set(-1, L + 1, 0, ID.hay_bale); f.set(1, L + 1, -1, ID.barrel);
    f.set(1, L + 1, H.half + 1, ID.fence); f.set(1, L + 2, H.half + 1, ID.lantern);
    H.woodpile.forEach(([u, v], i) => f.fill(u, L + 1, v, u, L + 1 + (i % 2), v, ID.oak_log));
    for (const [u, v] of H.garden) f.set(u, L + 1, v, ID.bush);
    f.set(H.fire[0], L, H.fire[1], ID.gravel); f.set(H.fire[0], L + 1, H.fire[1], ID.campfire);
    for (const [u, v] of H.seats) f.set(u, L + 1, v, post);
  }, critters(gen, spec, H.reach, 2));
  return {...made, entities: fireEntities(spec, rot, H.fire, H.seats, H.tellerShare)};
}

/* ---------------- abandoned mine ---------------- */

const MINE = {reach: 14, mound: [8, 6, 8], moundAt: 5, yard: 11, tunnel: {half: 2, height: 3, from: -4, to: 9}, rails: [-11, 8], cart: -5, props: [2, 5], portal: -1, chestAt: 9, ore: [[ID.coal_ore, 3], [ID.iron_ore, 1]], oreShare: 0.05, heap: [[5, -4], [6, -3], [4, -5], [7, -5], [5, -5]]};

/** Query. Plans the abandoned mine: a timber portal into a rocky mound, a short tunnel propped with beams and a lantern, a rail line out to a cart, a spoil heap and a chest at the end. */
function planAbandonedMine(gen, spec) {
  const M = MINE, post = woodOf(biomeAt(gen, spec)), palette = rockPalette(biomeAt(gen, spec));
  return yardPlan(spec, M.yard, turnsOf(spec), (f, L, b) => {
    const rock = (x, y, z) => unit(spec, 210, x, y, z) < M.oreShare ? (unit(spec, 211, x, y, z) < 0.75 ? ID.coal_ore : ID.iron_ore) : rockAt(palette, spec, x, y, z);
    frameEllipsoid(f, b, 0, L, M.moundAt, M.mound[0], M.mound[1], M.mound[2], rock, id => id === 0 || isSoft(id) || id === ID.grass || id === ID.dirt);
    const T = M.tunnel;
    f.fill(-T.half, L + 1, T.from, T.half, L + T.height, T.to, ID.air);
    for (const v of M.props) { // props: a post each side and a beam across
      f.fill(-T.half, L + 1, v, -T.half, L + T.height, v, post); f.fill(T.half, L + 1, v, T.half, L + T.height, v, post);
      f.fill(-T.half, L + T.height, v, T.half, L + T.height, v, post);
    }
    f.fill(-T.half - 1, L + 1, M.portal, -T.half - 1, L + T.height + 1, M.portal, post); f.fill(T.half + 1, L + 1, M.portal, T.half + 1, L + T.height + 1, M.portal, post);
    f.fill(-T.half - 1, L + T.height + 1, M.portal, T.half + 1, L + T.height + 1, M.portal, post);
    f.set(1, L + 1, M.props[0] + 1, ID.crate); f.set(1, L + 2, M.props[0] + 1, ID.lantern);
    f.fill(0, L + 1, M.rails[0], 0, L + 1, M.rails[1], f.rot & 1 ? ID.mine_rail_x : ID.mine_rail_z); // the rail block runs along the world axis, so a frame turned a quarter needs the other one
    f.fill(0, L, M.rails[0] - 1, 0, L + 1, M.rails[0] - 1, post); // a buffer beam where the line leaves the yard: a cart that runs out stops there (as in the mines)
    f.set(0, L + 1, M.cart, ID.mine_cart);
    f.set(0, L + 1, M.chestAt, ID.vault_chest);
    for (const u of span(T.half)) for (const y of [L + 1, L + 2]) f.set(u, y, T.to + 1, unit(spec, 213, u, y, 0) < 0.6 ? ID.coal_ore : ID.iron_ore); // the working face: ore round the end of the rail
    for (const [u, v] of M.heap) f.fill(u, L + 1, v, u, L + 1 + (Math.abs(u + v) % 2), v, unit(spec, 212, u, 0, v) < 0.3 ? ID.coal_ore : ID.rubble);
  }, critters(gen, spec, M.reach, 1));
}

/** The built types, in the shape of the finds registries. */
export const MORE_BUILT_WILD = [
  {key: "tree_village", name: "Giant-Tree Village", weight: 1.5, reach: VILLAGE.reach, range: 10, biomes: [WOODS, WEALD, GLADE, DELL, BLOOM, TAIGA], plan: planTreeVillage,
    blurb: "Three huge trees with round plank decks at different heights, rope-railed walks between them and a hut on the lowest deck. A ladder goes up."},
  {key: "lava_tube", name: "Lava-Tube Mouth", weight: 1.5, reach: LAVA.reach, range: 7, biomes: [MESA, CRATER, PEAKS, DUNES, NEEDLE, SAVANNA], plan: planLavaTube,
    blurb: "A mound of black rock with a round tunnel running into it, ember lamps along the wall and a pit of lava at the back."},
  {key: "watch_line", name: "Ruined Watchtower Line", weight: 2, reach: WATCH.reach, range: 10, biomes: [FLATS, WOODS, WEALD, SAVANNA, DUNES, MESA, TAIGA, NEEDLE, GLADE, DELL, BLOOM, PEAKS, FROST], plan: planWatchLine,
    blurb: "Three square towers a long walk apart, one tall, one half down and one a stump, joined by a low broken wall. The tall one holds a chest."},
  {key: "oasis_town", name: "Desert Oasis Town", weight: 1.5, reach: OASISTOWN.reach, range: 6, biomes: [OASIS, DUNES, SAVANNA], plan: planOasisTown,
    blurb: "A round pool in a sandstone rim, palms round it, four flat-roofed sandstone houses and a market stall with an awning."},
  {key: "hermit_hut", name: "Hermit Hut", weight: 3, reach: HERMIT.reach, range: 7, biomes: [WOODS, WEALD, TAIGA, NEEDLE, GLADE, DELL, BOG, HOLLOW, FLATS, SAVANNA], plan: planHermitHut,
    blurb: "A small plank hut with a stepped thatch roof and a stone chimney, a chest inside, a woodpile, a garden of bushes and a lantern at the door."},
  {key: "abandoned_mine", name: "Abandoned Mine", weight: 2.5, reach: MINE.reach, range: 8, biomes: [PEAKS, NEEDLE, TAIGA, MESA, FROST, FLATS, WOODS, SAVANNA, CRATER], plan: swept(planAbandonedMine),
    blurb: "A timber portal into a rocky mound, a short tunnel propped with beams, a rail line out to a cart, a spoil heap and a chest at the end."},
];

