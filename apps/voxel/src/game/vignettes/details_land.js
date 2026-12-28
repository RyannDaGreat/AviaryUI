/**
 * Small details of the surface, the vignettes: a memorial bench, a fishing spot, a pot of tea in the woods, a chair for stars, a lamp keeper's log,
 * a bell buoy, a stall that trusts you. Each is one quiet story with one thing to do (see acts.js for what a click does). Rare on purpose: how
 * rare and how far apart is data in rules.js. Local coordinates: see scene.js. Facings: 0 n, 1 e, 2 s, 3 w.
 * Palette: weathered wood, one brass thing, one warm red. A type's `time` is its best hour for the Places menu (0 sunrise, 0.25 noon, 0.5 sunset, 0.75 midnight).
 */
import {ID} from "../blocks.js";
import {SEA} from "../constants.js";
import {BIOME} from "../biomes.js";
import {STEP} from "../structures/kit.js";
import {nearestRoadPoint} from "../structures/roads.js";
import {hash3} from "../noise.js";
import {hillTop, openView, groundSite, flatPad, ringPoints, levelFacings} from "./probe.js";
import {anyShore} from "./scenes_shore.js";
import {scatter, lampPost, bench, MEADOW} from "./scenery.js";

/** Biomes of trees, where a clearing is a clearing. */
export const WOODLAND = [BIOME.WOODS, BIOME.NEEDLE, BIOME.TAIGA, BIOME.WEALD, BIOME.GLADE];
/** Hill-top test: radius of the comparison ring, how much higher the top must be than it, and how far below the top the ground must fall away in the view (blocks, at distances). */
const HILL_RING = 8, HILL_RISE = 2, VIEW_DROP = 1, VIEW_DISTANCES = [6, 10, 14];
/** The memorial bench's visitor spot is view [3, 7]: 8 blocks from the middle (rounded up from 7.6). */
const BENCH_VISITOR = 8;
/** A buoy floats where the sea is at least this deep all round a ring of this radius. */
const BUOY_DEEP = 6, BUOY_RING = 3;
/** A stall stands this far from the middle of a road (blocks, at least and at most); reach 6 plus the quiet kept round roads (plan.js ROAD_KEEP) is why not less. */
const STALL_GAP = [10, 16];
/** Only about one anchor in fourteen has a road within reach, and the weighted draw of types does not know that. A weight this far above the others (about 3) makes the stall the first type
 * tried wherever it is allowed (where no road is near its site search fails at once and the next type is drawn); a short spacing keeps the type from being thinned away at the few anchors that have a road (a long one would leave none: the thinning does not know where roads are). */
const STALL_WEIGHT = 400, STALL_SPACING = 130;
/** How far around the search window to look for roads. */
const ROAD_WINDOW = 16;
/** Local size of the clear sky over a stargazer's chair: the tallest tree parts in the woods stand about 36 above their ground (measured round one chair), so the gap is cleared to 40. */
const SKY_HOLE = 4, SKY_HEIGHT = 40;

/**
 * Query. A hill top with an open view: the ground falls away ahead at several distances. The scene faces that way, so the front (-v) looks out.
 * The visitor of the Places menu stands behind the scene (+v) `behind` blocks away: that spot must be on the hill's level (levelFacings), or the
 * visit starts in a pit or under a cliff.
 *
 * @param {object} sv - Survey @param {() => number} rnd @param {number} behind - distance of the visitor spot behind the middle (blocks)
 * @returns {{x: number, z: number, L: number, rot: number}|null}
 */
export function viewHill(sv, rnd, behind) {
  return sv.find(rnd, (x, z) => {
    if (!sv.dry(x, z)) return null;
    const top = hillTop(sv, x, z, HILL_RING, HILL_RISE);
    if (!top) return null;
    const level = levelFacings(sv, x, z, top.L, behind), open = [0, 1, 2, 3].filter(f => openView(sv, x, z, top.L, f, VIEW_DISTANCES, VIEW_DROP) && level.includes((f + 2) % 4));
    return open.length ? {x, z, L: top.L, rot: open[Math.floor(rnd() * open.length)]} : null;
  });
}

/**
 * Query. A site on the open sea: deep water all round a small ring. L is the sea level, so y = 1 is the first block above the water.
 *
 * @returns {{x: number, z: number, L: number, rot: number}|null}
 */
export const seaSite = (sv, rnd) => sv.find(rnd, (x, z) => ringPoints(x, z, BUOY_RING).every(([px, pz]) => sv.gen.profile(px, pz).biome === BIOME.BAY && sv.y(px, pz) <= SEA - BUOY_DEEP)
  ? {x, z, L: SEA, rot: Math.floor(rnd() * 4)} : null);

/**
 * Pure function. The facing (0 n, 1 e, 2 s, 3 w) that points most nearly along a vector.
 *
 * @example facingToward(0, -5) // 0
 * @example facingToward(4, 1) // 1
 */
export const facingToward = (dx, dz) => [0, 1, 2, 3].reduce((best, f) => STEP[f][0] * dx + STEP[f][1] * dz > STEP[best][0] * dx + STEP[best][1] * dz ? f : best, 0);

/**
 * Query. A flat pad beside a road, STALL_GAP blocks from its middle, turned to face the road.
 *
 * @param {object} sv @param {() => number} rnd @param {{near: Function}} ctx - from plan.js
 * @returns {{x: number, z: number, L: number, rot: number}|null}
 */
export function roadside(sv, rnd, ctx) {
  const [x0, z0, x1, z1] = sv.bounds, roads = ctx.near("road", [x0 - ROAD_WINDOW, z0 - ROAD_WINDOW, x1 + ROAD_WINDOW, z1 + ROAD_WINDOW]);
  return sv.find(rnd, (x, z) => {
    const road = nearestRoadPoint(roads, x, z);
    if (!road || road.dist < STALL_GAP[0] || road.dist > STALL_GAP[1]) return null;
    const pad = flatPad(sv, x, z, 3, 2);
    return pad ? {x, z, L: pad.L, rot: facingToward(road.x - x, road.z - z)} : null;
  });
}

/**
 * Pure function. The id of a furniture block turned to a local facing (see furniture/sit.js: key "name@facing").
 *
 * @param {object} s - scene @param {string} base - furniture key @param {number} facing - local facing
 * @returns {number}
 * @example furn(scene, "chair_rocking", 0) // ID.chair_rocking in an unturned scene, ID["chair_rocking@2"] in a scene turned to the south
 */
export function furn(s, base, facing) {
  const f = s.face(facing);
  return ID[f ? `${base}@${f}` : base];
}

/** Plaque texts of the memorial bench. One is chosen by the place. */
const PLAQUES = [
  "For Wilhelmina, who sat here every evening and told the valley what she thought of it. It never answered. She said that was the best part.",
  "In memory of Arno, who carried this bench up the hill in three trips and complained the whole way. Sit down. He would want you to complain too.",
  "For Ines and Tomasz. Fifty years, one bench, one flask of coffee. There is room for two. There always was.",
  "Gone to look at a better view. Back whenever. - Otto",
  "Sit as long as you like. The view does not charge, and neither did Rosa.",
];

export const MEMORIAL_BENCH = {
  key: "memorial_bench", name: "Memorial bench on a hill", weight: 3, reach: 5, view: [3, 7], pitch: -0.02,
  time: 0.47,
  blurb: "A bench on a hill with a plaque on a post and one cup left out. Somebody picked the spot for the view.",
  site: (sv, rnd) => viewHill(sv, rnd, BENCH_VISITOR),
  draw(s) {
    const text = PLAQUES[hash3(s.seed, 5, 5, 8400) % PLAQUES.length];
    s.pad(3, 3);
    s.clear(-5, -5, 5, 5, 8);
    bench(s, -1, 1, 0);
    s.set(2, 1, 0, ID.stone_brick); s.set(2, 2, 0, ID.goods_mugs); // the plaque post, with a cup somebody left for the bench's owner
    s.fill(-2, 0, -2, 2, 0, 1, ID.gravel, id => id !== 0);
    s.set(-2, 1, -1, ID.flower_marigold); s.set(-3, 1, -1, ID.flower_poppy);
    s.entity("", 0, 1.5, 0, {act: "sit", hit: [1.7, 0.6, 0.7, 0.5], say: "Warm wood, and the whole valley in front of you."});
    s.entity("", 2, 1.4, 0, {act: "read", hit: [0.6, 0.7, 0.6, 0.4], note: {key: `bench_plaque_${text.length}`, title: "On the post", text}});
    scatter(s, [-5, -5, 5, 5], MEADOW, 0.08, 31);
  },
};

export const FISHING_SPOT = {
  key: "fishing_spot", name: "A fishing spot with a tally", weight: 3, reach: 6, view: [3, 6], pitch: -0.1,
  blurb: "A flat rock by the water, a rod, a bucket and a note about the day's catch.",
  site: (sv, rnd) => anyShore(sv, rnd, 2, 2),
  draw(s) {
    s.pad(3, 3, (u, v) => v >= -1);
    s.clear(-5, -2, 5, 5, 8);
    s.set(0, 1, 0, ID.mossstone); s.set(-1, 1, 0, ID.rubble); // a flat rock to sit on
    s.set(1, 1, 0, ID.barrel); s.set(2, 1, 1, ID.goods_mugs); // the bucket and a thermos that has been empty a while
    s.entity("vg_rod", -1, 1, -1, {face: 0});
    s.entity("", 0, 1.5, 0, {act: "sit", eye: 0.7, hit: [0.9, 0.6, 0.9, 0.4], say: "The line is out. The bucket says zero, and you are fine with that."});
    s.entity("vg_note", 1, 2, 1, {act: "read", hit: [0.6, 0.5, 0.6, 0.3], note: {key: "fishing_tally", title: "Under a stone, on the bucket",
      text: "Caught today: 0\nCaught this week: 1 (a boot)\nBest afternoon this month: this one.\n\nThe worm is called Dennis. Please do not tell him."}});
    scatter(s, [-4, 1, 4, 5], MEADOW, 0.1, 32);
  },
};

export const HERMIT_TEA = {
  key: "hermit_tea", name: "A pot of tea in the woods", weight: 3, reach: 5, view: [0, -6], pitch: 0.02,
  blurb: "A small table in a clearing with two stumps and a cup already poured. It is still warm.",
  site: (sv, rnd) => groundSite(sv, rnd, {r: 3, spread: 2, biomes: WOODLAND}),
  draw(s) {
    s.pad(3, 3);
    s.clear(-4, -4, 4, 4, 8);
    s.set(0, 1, 0, ID.table_round_oak);
    s.set(0, 2, 0, ID.candle_holder);
    s.set(-1, 1, 0, ID.goods_mugs); s.set(1, 1, 0, ID.goods_mugs); // not on the table: on the ground, by each seat
    s.set(-2, 1, 0, ID.oak_log); s.set(2, 1, 0, ID.oak_log); // two stumps
    s.set(0, 1, 2, ID.lantern);
    s.fill(-3, 0, -2, 3, 0, 2, ID.turf_lush, id => id !== 0);
    s.entity("", -2, 1.5, 0, {act: "sit", eye: 0.8, hit: [0.7, 0.55, 0.7, 0.5], hook: "tea", heal: 3, say: "The cup is warm and somebody has already put the milk in. They did not say a word. You were expected.", hint: "Right click to sit and have the tea"});
    s.entity("", 2, 1.5, 0, {act: "inspect", hit: [0.7, 0.55, 0.7, 0.5], say: "The other stump is worn smooth. Somebody sits here as well, and listens more than talks."});
    scatter(s, [-4, -4, 4, 4], MEADOW, 0.08, 33);
  },
};

export const STARGAZER_CHAIR = {
  key: "stargazer_chair", name: "A chair for watching the stars", weight: 3, reach: 6, view: [0, -4], pitch: 0.1,
  time: 0.72,
  blurb: "A rocking chair in a gap cut in the trees, facing the sky. At night, sit still for a while.",
  site: (sv, rnd) => groundSite(sv, rnd, {r: 3, spread: 2, biomes: WOODLAND}),
  draw(s) {
    s.pad(3, 3);
    s.clear(-SKY_HOLE, -SKY_HOLE - 2, SKY_HOLE, SKY_HOLE, SKY_HEIGHT); // wider toward the visitor's side, so the view spot stands in the gap too
    s.set(0, 1, 0, furn(s, "chair_rocking", 0));
    s.set(2, 1, 1, ID.oak_log); s.set(2, 2, 1, ID.goods_mugs);
    s.set(-2, 1, 1, ID.fluff_red);
    s.fill(-2, 0, -2, 2, 0, 2, ID.turf_lush, id => id !== 0);
    s.entity("", 0, 1.1, 0, {act: "sit", eye: 0.9, hit: [0.75, 0.75, 0.75, 0.55], tick: "stargaze", say: "The chair rocks once, by itself, and settles. Look up.",
      star: "Something bright slips across the gap and is gone. The chair stops rocking, as if it had been waiting for that."});
    scatter(s, [-3, -3, 3, 3], MEADOW, 0.1, 34);
  },
};

/** The pages of the keeper's log: the days of one lamp, the last one for whoever is reading. */
const KEEPER_PAGES = [
  "Lamp lit at dusk. Out at dawn. Nothing wrecked, nothing rescued. A good day.",
  "A gull has taken the railing. I call it the Inspector. It finds the lamp acceptable.",
  "Fog all day. I rang the small bell every quarter hour. Out there a boat rang back, twice. We kept it up until supper. I never saw it.",
  "Oiled the hinges. Counted the steps: ninety, same as yesterday. I count them because somebody should.",
  "A child waved from a passing boat and I waved back with the whole arm. It is the best thing that happened this month, and I am counting the new kettle.",
  "Storm. The lamp held. I sat up with it and told it so, aloud, which it did not need.",
  "I think nobody reads this. I think the log is for the keeper, so the days have somewhere to sit.",
  "To whoever is reading: the lamp is lit, the kettle is on the shelf behind you, and nobody out there needs finding tonight. Stay as long as you like.",
];

export const KEEPER_LOG = {
  key: "keeper_log", name: "The lamp keeper's log", weight: 3, reach: 6, view: [4, 7], pitch: -0.05,
  time: 0.5,
  blurb: "A lamp on a shore post and a log beside it. Come back another day and the next page is there.",
  site: (sv, rnd) => anyShore(sv, rnd, 3, 3),
  draw(s) {
    s.pad(4, 3, (u, v) => v >= -2);
    s.clear(-5, -3, 5, 6, 10);
    s.fill(0, 1, 0, 0, 4, 0, ID.stone_brick);
    s.set(0, 5, 0, ID.lantern_brass);
    s.fill(-1, 0, -1, 1, 0, 1, ID.stone_brick, id => id !== 0);
    s.fill(2, 1, 0, 2, 1, 0, ID.fence); s.set(2, 2, 0, ID.polished_slab); // the keeper's stand
    s.set(3, 1, 1, ID.barrel); s.set(-2, 1, 1, ID.goods_pans);
    s.entity("vg_note", 2, 2.5, 0, {act: "serial", hit: [0.7, 0.6, 0.7, 0.3], title: "The keeper's log", pages: KEEPER_PAGES});
    scatter(s, [-4, -2, 4, 5], MEADOW, 0.08, 35);
  },
};

export const BELL_BUOY = {
  key: "bell_buoy", name: "A bell buoy on the open sea", weight: 3, reach: 4, view: [0, 8], pitch: -0.08,
  blurb: "A buoy with a bell, far out. Ring it, and somewhere a long way off, another bell answers.",
  site: (sv, rnd) => seaSite(sv, rnd),
  draw(s) {
    s.foot(0, 0, ID.chain, 60, 0); // the chain goes down to the floor
    s.fill(0, 0, 0, 0, 1, 0, ID.fluff_red);
    s.set(0, 2, 0, ID.fluff_white);
    s.set(0, 3, 0, ID.fence);
    s.set(0, 4, 0, ID.bell);
    s.entity("", 0, 4.5, 0, {act: "ring", hit: [0.7, 0.9, 0.7, 0], say: "The bell is cold and wet. It does not mind being rung."});
  },
};

export const HONESTY_STALL = {
  key: "honesty_stall", name: "A stall that trusts you", weight: STALL_WEIGHT, spacing: STALL_SPACING, reach: 6, view: [0, -7], pitch: 0.05,
  blurb: "A roadside stall with pies and a tin. One coin each. Nobody is minding it except a goose.",
  site: (sv, rnd, ctx) => roadside(sv, rnd, ctx),
  draw(s) {
    s.pad(4, 3);
    s.clear(-5, -5, 5, 5, 8);
    for (const u of [-2, 2]) for (const v of [-1, 1]) s.fill(u, 1, v, u, 3, v, ID.fence);
    for (let v = -2; v <= 2; v++) for (let u = -3; u <= 3; u++) s.set(u, 4, v, (u + 3) % 2 ? ID.fluff_white : ID.fluff_red);
    s.fill(-2, 1, -1, 2, 1, -1, ID.oak_planks); // the counter
    s.set(-1, 1, 1, ID.crate); s.set(1, 1, 1, ID.barrel);
    s.set(2, 2, -1, ID.goods_mugs); // the tin for coins
    s.fill(-1, 0, -6, 1, 0, -2, ID.gravel); // the worn path to the road
    s.entity("vg_basket", 0, 2, -1, {face: 0, act: "trade", hit: [1.4, 0.7, 0.7, 0.3], title: "Painted on the board", give: ["pumpkin_pie", 1],
      say: "You drop the coin in the tin. It makes a good sound. The pie is still warm.", after: "You have paid today already. The goose stares at you until you step back.",
      sign: "PIES\nOne brass coin each.\nPut it in the tin. The honest ones always do.\n\nThe goose is watching."});
    scatter(s, [-5, -2, 5, 5], MEADOW, 0.08, 36);
  },
};

export const LAND_SCENES = [MEMORIAL_BENCH, FISHING_SPOT, HERMIT_TEA, STARGAZER_CHAIR, KEEPER_LOG, BELL_BUOY, HONESTY_STALL];
