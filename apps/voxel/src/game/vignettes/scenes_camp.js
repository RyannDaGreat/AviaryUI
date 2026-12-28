/**
 * Scenes of small human things left in open country: a campfire with log seats, a ring of lantern-lit stones, a mailbox at the end of
 * nowhere, a wishing well, birdhouses on a post, a snowman with a scarf, an orchard with a ladder. Palette: weathered grey stone, oak,
 * one lantern amber; the snowman is white with one red scarf.
 */
import {ID} from "../blocks.js";
import {hillTop, groundSite, levelFacings, SNOW_BIOMES, GRASS_BIOMES} from "./probe.js";
import {scatter, ring, firePit, MEADOW, FLOWERS} from "./scenery.js";
import {hash3} from "../noise.js";
import {tellOf} from "./campfire_tales.js";

/** Pure function. A hash of a cell in [0, 1). @example unitOf(1, 2, 3) < 1 // true */
const unitOf = (seed, u, v) => hash3(seed, u + 1000, v + 1000, 8300) / 4294967296;

/** Share of the fire rings that have a storyteller on a stump (the owner likes small details rare: most fires are quiet). */
const TELLER_SHARE = 0.35;
/** Where the teller sits, in local cells and the height of a stump top above the pad (the stump is a log block on the pad's ground block). */
const TELLER_AT = [1, -2], STUMP_TOP = 2;

export const CAMPFIRE_LOGS = {
  key: "campfire_logs", name: "Campfire with log seats", weight: 5, reach: 6, view: [0, -7], pitch: 0.05,
  site: (sv, rnd) => groundSite(sv, rnd, {r: 4, spread: 2}),
  draw(s) {
    s.pad(4, 3);
    s.clear(-6, -6, 6, 6, 8);
    firePit(s, 0, 0);
    // four seats: two fallen logs along the sides, two stumps
    s.set(-2, 1, 0, ID.fallen_oak_z); s.set(-2, 1, 1, ID.fallen_oak_z); s.set(2, 1, 0, ID.fallen_oak_z); s.set(2, 1, -1, ID.fallen_oak_z);
    s.set(0, 1, 2, ID.oak_log); s.set(1, 1, -2, ID.oak_log);
    // one fire in three has a storyteller on a stump: the seats then carry the tale (acts.js SEAT_TICKS.story) and the teller answers a click with the next line
    const teller = unitOf(s.seed, 5, 5) < TELLER_SHARE, tale = tellOf(unitOf(s.seed, 6, 6));
    for (const [u, v, face] of [[-2, 0, 1], [2, 0, 3], [0, 2, 0], [1, -2, 2]]) {
      if (!teller) s.entity("", u, 1.4, v, {face, act: "sit", say: "The fire talks to itself. You do not have to answer."});
      else if (u !== TELLER_AT[0] || v !== TELLER_AT[1]) s.entity("", u, 1.4, v, {face, act: "sit", tick: "story", story: tale.lines, hint: "Right click to sit and listen", say: `The teller nods you in. "${tale.title}."`});
    }
    if (teller) s.entity("vg_person", TELLER_AT[0], STUMP_TOP, TELLER_AT[1], {face: 2, look: "storyteller", pose: "sit", act: "tell", story: tale.lines, hit: [0.5, 1.0, 0.5, 0.9], hint: "Right click to hear the next line"});
    s.set(3, 1, 2, ID.lantern);
    s.set(-3, 1, -2, ID.rubble);
    scatter(s, [-5, -5, 5, 5], MEADOW, 0.1, 14);
  },
};

/** How far in front of the stone circle the Places menu stands (blocks): that spot must be on the hilltop's level, or the visit starts in a lake round an island hill. */
const STONE_CIRCLE_VISITOR = 10;

export const STONE_CIRCLE = {
  key: "stone_circle", name: "Lantern-lit stone circle", weight: 3, reach: 8, view: [0, -STONE_CIRCLE_VISITOR], pitch: 0.05,
  site: (sv, rnd) => sv.find(rnd, (x, z) => {
    const top = hillTop(sv, x, z, 9, 0, 2);
    if (!top) return null;
    const turn = Math.floor(rnd() * 4), level = levelFacings(sv, x, z, top.L, STONE_CIRCLE_VISITOR); // the visitor stands along facing `rot` (view (0, -v))
    return level.length ? {x, z, L: top.L, rot: level.includes(turn) ? turn : level[0]} : null;
  }),
  draw(s) {
    s.pad(6, 3);
    s.clear(-8, -8, 8, 8, 10);
    // standing stones of different heights, a lantern on every third
    ring(s, 0, 0, 5, (u, v, i) => {
      if (i % 2) return;
      const h = 2 + Math.floor(unitOf(s.seed, u, v) * 3);
      s.fill(u, 1, v, u, h, v, unitOf(s.seed, v, u) < 0.4 ? ID.mossstone : ID.stone);
      if (i % 6 === 0) s.set(u, h + 1, v, ID.lantern);
    });
    s.fill(-1, 0, -1, 1, 0, 1, ID.polished); // a flat stone in the middle
    s.set(0, 1, 0, ID.polished_slab);
    s.entity("", 0, 1.4, 0, {act: "inspect", hit: [1.2, 0.6, 1.2, 0.4], say: "The flat stone is warm, even in shade. Somebody keeps the lanterns lit. You never see them."});
    scatter(s, [-6, -6, 6, 6], FLOWERS, 0.07, 15);
  },
};

export const MAILBOX = {
  key: "mailbox", name: "Mailbox in the middle of nowhere", weight: 4, reach: 4, view: [1, -5], pitch: 0,
  site: (sv, rnd) => groundSite(sv, rnd, {r: 2, spread: 1}),
  draw(s) {
    s.pad(3, 3);
    s.clear(-4, -4, 4, 4, 6);
    s.fill(0, 1, 0, 0, 2, 0, ID.fence);
    s.set(0, 3, 0, ID.oak_planks); s.set(0, 4, 0, ID.oak_planks_slab);
    s.set(1, 3, 0, ID.fluff_red); // the flag, up
    s.fill(0, 0, -1, 0, 0, -3, ID.gravel); // a little path from nowhere to nowhere
    s.entity("vg_note", 0, 3.1, -1, {act: "read", hit: [0.7, 0.8, 0.7, 0.2], note: {key: "mailbox_letter", title: "A letter, addressed to nobody",
      text: "To whoever walks out this far,\nI put this box up so that something would come in the mail. Nothing ever did.\nSo if you are reading this, something finally has.\nThank you for coming. Take a seat in the grass, if you like.\n- M."}});
    scatter(s, [-3, -3, 3, 3], MEADOW, 0.12, 16);
  },
};

export const WISHING_WELL = {
  key: "wishing_well", name: "Wishing well", weight: 3, reach: 5, view: [0, -7], pitch: 0.1,
  site: (sv, rnd) => groundSite(sv, rnd, {r: 3, spread: 1}),
  draw(s) {
    s.pad(4, 3);
    s.clear(-5, -5, 5, 5, 8);
    for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) {
      if (!u && !v) { s.set(0, 0, 0, ID.water_8); s.set(0, -1, 0, ID.water_8); continue; }
      s.fill(u, 0, v, u, 1, v, unitOf(s.seed, u, v) < 0.3 ? ID.mossy_brick : ID.stone_brick);
    }
    for (const u of [-1, 1]) s.fill(u, 2, 0, u, 4, 0, ID.oak_log);
    s.fill(-2, 5, -1, 2, 5, 1, ID.oak_planks_slab); s.fill(-1, 6, 0, 1, 6, 0, ID.oak_planks_slab);
    s.set(0, 4, 0, ID.rope); s.set(0, 3, 0, ID.barrel);
    s.entity("", 0, 1.4, 0, {act: "toss", hit: [1.4, 0.8, 1.4, 0.7], wishes: [
      "The coin goes down a long way. You wish for a quiet evening, and the water seems to think that is fair.",
      "It lands with a small sound, like a held breath let go. You wish for someone to be well.",
      "You count the seconds before it lands. You lose count, which is also an answer.",
      "A ripple comes back up the stones. You wish to be a good neighbour, and it settles.",
    ]});
    scatter(s, [-4, -4, 4, 4], [ID.flower_daisy, ID.flower_violet, ID.grass_short], 0.14, 17);
  },
};

export const BIRDHOUSES = {
  key: "birdhouses", name: "Birdhouses on a post", weight: 3, reach: 5, view: [0, -6], pitch: 0.2,
  site: (sv, rnd) => groundSite(sv, rnd, {r: 3, spread: 2}),
  draw(s) {
    s.pad(3, 3);
    s.clear(-4, -4, 4, 4, 9);
    s.fill(0, 1, 0, 0, 5, 0, ID.oak_log);
    // three boxes at different heights, each with a roof of slabs and a dark door
    for (const [y, du] of [[2, 1], [3, -1], [5, 1]]) {
      s.set(du, y, 0, ID.oak_planks); s.set(du, y + 1, 0, ID.oak_planks_slab);
      s.set(du, y, -1, ID.slate_tile_slab);
    }
    s.set(2, 1, -1, ID.pebbles);
    s.entity("", 0, 2, 0, {act: "inspect", hit: [1.4, 2.4, 1, 2.4], say: "Three little houses. One has a tenant, from the sound of it."});
    scatter(s, [-3, -3, 3, 3], MEADOW, 0.12, 18);
  },
};

export const SNOWMAN = {
  key: "snowman", name: "Snowman with a scarf", weight: 6, reach: 6, view: [0, -9], pitch: 0.12,
  site: (sv, rnd) => groundSite(sv, rnd, {r: 3, spread: 2, biomes: SNOW_BIOMES}),
  draw(s) {
    s.pad(5, 3);
    s.clear(-5, -5, 5, 5, 10);
    // base 5 x 5 without corners, torso 3 x 3, scarf, head 3 x 3 with a one block carrot, hat with a brim; arms of fence rail
    for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) if (!(Math.abs(u) === 2 && Math.abs(v) === 2)) s.set(u, 1, v, ID.snow);
    s.fill(-1, 2, -1, 1, 3, 1, ID.snow);
    s.fill(-1, 4, -1, 1, 4, 1, ID.fluff_red); s.set(1, 3, -2, ID.fluff_red); // the scarf and its loose end
    s.fill(-1, 5, -1, 1, 6, 1, ID.snow);
    s.set(-1, 6, -1, ID.slate); s.set(1, 6, -1, ID.slate); // eyes
    s.set(0, 5, -2, ID.fluff_orange); // a carrot
    s.fill(-2, 7, -2, 2, 7, 2, ID.slate_tile_slab); s.fill(-1, 8, -1, 1, 8, 1, ID.fluff_black); // hat with a brim
    s.set(-2, 3, 0, ID.fence); s.set(-3, 4, 0, ID.fence); s.set(2, 3, 0, ID.fence); s.set(3, 4, 0, ID.fence);
    s.entity("", 0, 2, 0, {act: "inspect", hit: [2, 4.5, 2, 4.5], say: "He has been here all winter. Someone gave him a good scarf and went home."});
    scatter(s, [-4, -4, 4, 4], [ID.snow_bush, ID.flower_frostbloom], 0.08, 19, new Set([ID.snow, ID.snowdirt, ID.grass, ID.dirt]));
  },
};

export const ORCHARD = {
  key: "orchard", name: "Small orchard with a ladder", weight: 3, reach: 9, view: [0, -10], pitch: 0.08,
  site: (sv, rnd) => groundSite(sv, rnd, {r: 6, spread: 3, biomes: GRASS_BIOMES}),
  draw(s) {
    s.pad(7, 3);
    s.clear(-9, -9, 9, 9, 10);
    // two rows of three small trees with apples; their cells are 5 apart
    let n = 0;
    for (const v of [-3, 3]) for (const u of [-5, 0, 5]) {
      s.tree({u, v, h: 3, trunk: 1, rx: 2.6, ry: 2.2, salt: 20 + n++, hole: 0.2});
      for (const [du, dv] of [[-2, 0], [2, 1], [0, -2], [1, 2]]) if (unitOf(s.seed, u + du, v + dv) < 0.8) s.soft(u + du, 4, v + dv, ID.fruit_apple);
    }
    for (let y = 1; y <= 4; y++) s.set(2, y, 4, s.ladder(0)); // a ladder on its own post
    s.fill(2, 1, 5, 2, 4, 5, ID.fence);
    s.set(-2, 1, -1, ID.barrel);
    scatter(s, [-7, -6, 7, 6], [ID.grass_short, ID.clover, ID.flower_daisy], 0.16, 21);
    s.entity("", -2, 1, -1, {act: "inspect", hit: [0.6, 0.6, 0.6, 0.5], say: "A barrel with a few apples left in it. The best ones are still up the tree."});
  },
};

export const CAMP_SCENES = [CAMPFIRE_LOGS, STONE_CIRCLE, MAILBOX, WISHING_WELL, BIRDHOUSES, SNOWMAN, ORCHARD];
