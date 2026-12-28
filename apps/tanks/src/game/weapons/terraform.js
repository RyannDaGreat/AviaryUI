/**
 * Terraform: weapons that build, bury, bore, collapse or move ground more than they hurt tanks. Two of them make ground types the
 * rest of the game reacts to: rubber (shells bounce off it) and ice (a shell stuck round a tank).
 */
import {weapon, launch, onImpact, groundAt, dome} from "./kit.js";
import {DIRT, SAND, BRICK, ICE, RUBBER} from "../terrain.js";

// Trampoline
const TRAMPOLINE_RADIUS = 36;      // px: a half-dome of rubber this wide sits on the ground where it lands
const TRAMPOLINE_SINK = 8;         // px the dome's centre is below the impact point, so it grows out of the ground

// Rampart
const WALL_HALF_WIDTH = 11;        // px: the wall is 22 px thick
const WALL_HEIGHT = 90;            // px above the ground
const WALL_FOOT = 24;              // px the wall reaches below the ground, so it is rooted on a slope
const WALL_SLABS = 6;              // it rises in this many slabs ...
const WALL_SLAB_DELAY = 0.06;      // ... this many seconds apart

// Dune Maker
const DUNE_WIDTH = 44;             // px: the dune falls over this many pixel columns
const DUNE_LAYERS = 3;             // grains thick per batch
const DUNE_BATCHES = 18;
const DUNE_BATCH_DELAY = 0.06;     // seconds between batches
const DUNE_HEIGHT = 16;            // px above the impact where the grains start
const DUNE_GRAIN_GAP = 6;          // px between the grains of one column in a batch

// Sinkhole
const PIT_RADIUS = 22;
const PIT_DEPTH = 120;             // px
const PIT_RIM_RADIUS = 32;         // the mouth of the pit is wider than its shaft
const PIT_RIM_DEPTH = 18;

// Igloo Bomb
const IGLOO_REACH = 80;            // every tank this close to the impact gets a shell
const IGLOO_OUTER = 31;            // px: outer radius of the ice
const IGLOO_INNER = 22;            // px: the air inside (the barrel is 19 px long)

// Fault Line
const FAULT_HALF_WIDTH = 120;      // px each side of the impact
const FAULT_SHELF = 26;            // px of ground left above the slot
const FAULT_DROP = 70;             // px: thickness of the slot, so the shelf falls this far
const FAULT_COLUMNS_PER_STEP = 12; // the crack runs sideways this many columns at a time ...
const FAULT_STEP_DELAY = 0.025;    // ... this many seconds apart
const FAULT_CUT = 3;               // half width of the vertical cuts that free the shelf at both ends (px)

// Scoop
const SCOOP_RADIUS = 50;
const SCOOP_HEAP_OFFSET = 90;      // px: the dirt is thrown out to both sides, this far from the bowl
const SCOOP_HEAP_RADIUS = 30;

/**
 * Command. Drops grains in batches, one batch every `delay` seconds (a chain of `g.later` calls). A batch is `layers` grains in each
 * of `width` pixel columns centred on x, so no two grains share a pixel (the engine drops a grain that lands in a filled pixel).
 */
function pour(g, o) {
  for (let col = 0; col < o.width; col++) {
    for (let layer = 0; layer < o.layers; layer++) g.addGrains(o.x - o.width / 2 + col + 0.5, o.y - layer * DUNE_GRAIN_GAP, 1, {spread: 0, spreadY: 0, vx: 0, vy: o.vy ?? 0, mat: o.mat});
  }
  if (o.batches > 1) g.later(o.delay, (game) => pour(game, {...o, batches: o.batches - 1}));
}

/** Command. Raises slab `i` of a wall (a band of brick, `WALL_HEIGHT / WALL_SLABS` px tall) and, after a pause, the next one. */
function raiseSlab(g, x, base, i) {
  const slab = (WALL_HEIGHT + WALL_FOOT) / WALL_SLABS, y1 = base + WALL_FOOT - i * slab;
  g.terrain.addRect(x - WALL_HALF_WIDTH, y1 - slab, x + WALL_HALF_WIDTH, y1, BRICK);
  g.emit({t: "sfx", name: "stoneup", x, y: y1});
  g.emit({t: "fx", name: "dust", x, y: y1 - slab});
  if (i + 1 < WALL_SLABS) g.later(WALL_SLAB_DELAY, (game) => raiseSlab(game, x, base, i + 1));
}

/**
 * Command. The crack of a Fault Line: carves the slot under the surface, `FAULT_COLUMNS_PER_STEP` columns each way per step; when it
 * has run its whole length it cuts the two ends, which sets the shelf free to fall.
 */
function runFault(g, x, step) {
  const t = g.terrain, reach = step * FAULT_COLUMNS_PER_STEP;
  for (const side of [-1, 1]) {
    for (let k = 0; k < FAULT_COLUMNS_PER_STEP; k++) {
      const col = Math.floor(x + side * (reach + k));
      if (Math.abs(col - x) > FAULT_HALF_WIDTH) continue;
      const top = t.surfaceY(col, 0) + FAULT_SHELF;
      t.carveRect(col, top, col, top + FAULT_DROP);
    }
  }
  g.emit({t: "fx", name: "dust", x: x - reach, y: t.surfaceY(x - reach, 0)}); g.emit({t: "fx", name: "dust", x: x + reach, y: t.surfaceY(x + reach, 0)});
  if (reach + FAULT_COLUMNS_PER_STEP <= FAULT_HALF_WIDTH) { g.later(FAULT_STEP_DELAY, (game) => runFault(game, x, step + 1)); return; }
  for (const side of [-1, 1]) {
    const col = x + side * FAULT_HALF_WIDTH, top = t.surfaceY(col, 0);
    t.carveRect(col - FAULT_CUT, top - 4, col + FAULT_CUT, top + FAULT_SHELF + 2);
  }
  g.emit({t: "sfx", name: "rumble", x, y: t.surfaceY(x, 0)});
}

export default [
  weapon({
    id: "trampoline", name: "Trampoline", group: "Terraform", icon: "mdi:chevron-double-up", rating: 3, sfx: "pop",
    desc: "Builds a mound of pink rubber. Shells bounce off it instead of blowing.", ai: {kind: "none", r: 30, dmg: 0},
    fire: (g, tank, aim) => launch(g, tank, aim, {
      look: "ball", color: "#ff5ab0", halo: "#ff8ad0", r: 5, trail: "goo",
      ...onImpact((game, p, h) => {
        game.terrain.addCircle(h.x, h.y + TRAMPOLINE_SINK, TRAMPOLINE_RADIUS, RUBBER);
        game.emit({t: "boom", x: h.x, y: h.y, r: 26, kind: "rubber", soft: true});
        game.emit({t: "sfx", name: "squeak", x: h.x, y: h.y});
      }),
    }),
  }),
  weapon({
    id: "rampart", name: "Rampart", group: "Terraform", icon: "mdi:wall", rating: 3, sfx: "thunk",
    desc: "A tall brick wall rises where it lands. It blocks the line of fire.", ai: {kind: "none", r: 30, dmg: 0},
    fire: (g, tank, aim) => launch(g, tank, aim, {
      look: "ball", color: "#b0553f", r: 5, trail: "dust",
      ...onImpact((game, p, h) => { raiseSlab(game, h.x, groundAt(game, h.x), 0); }),
    }),
  }),
  weapon({
    id: "dunemaker", name: "Dune Maker", group: "Terraform", icon: "mdi:image-filter-hdr", rating: 3, sfx: "whoosh",
    desc: "Pours a long heap of sand that buries any tank under it.", ai: {r: 46, dmg: 44},
    fire: (g, tank, aim) => launch(g, tank, aim, {
      look: "ball", color: "#e8c88a", halo: "#ffe0a0", r: 5, trail: "dust",
      ...onImpact((game, p, h) => {
        pour(game, {x: h.x, y: h.y - DUNE_HEIGHT, width: DUNE_WIDTH, layers: DUNE_LAYERS, batches: DUNE_BATCHES, delay: DUNE_BATCH_DELAY, mat: SAND});
        game.emit({t: "sfx", name: "dig", x: h.x, y: h.y});
      }),
    }),
  }),
  weapon({
    id: "sinkhole", name: "Sinkhole", group: "Terraform", icon: "mdi:arrow-collapse-down", rating: 3, sfx: "cannon",
    desc: "Bores a deep pit with a wide mouth. A tank at the edge falls in.", ai: {r: 40, dmg: 32},
    fire: (g, tank, aim) => launch(g, tank, aim, {
      look: "drill", color: "#c9ccd6", r: 4, trail: "dust",
      ...onImpact((game, p, h) => {
        game.terrain.carveCapsule(h.x, h.y, h.x, h.y + PIT_DEPTH, PIT_RADIUS);
        game.terrain.carveCircle(h.x, h.y + PIT_RIM_DEPTH / 2, PIT_RIM_RADIUS, true);
        game.emit({t: "fx", name: "suck", x: h.x, y: h.y});
        game.emit({t: "sfx", name: "whomp", x: h.x, y: h.y});
        game.emit({t: "boom", x: h.x, y: h.y + PIT_DEPTH / 2, r: 26, kind: "dirt", soft: true});
      }),
    }),
  }),
  weapon({
    id: "igloobomb", name: "Igloo Bomb", group: "Terraform", icon: "mdi:snowflake", rating: 3, sfx: "pop",
    desc: "Wraps every tank near the impact in a shell of ice. Shoot your way out.", ai: {r: 50, dmg: 26},
    fire: (g, tank, aim) => launch(g, tank, aim, {
      look: "ball", color: "#e8f6ff", halo: "#8fd8ff", r: 5, trail: "frost",
      ...onImpact((game, p, h) => {
        for (const t of game.tanksNear(h.x, h.y, IGLOO_REACH)) {
          dome(game.terrain, t.x, t.cy, IGLOO_OUTER, IGLOO_INNER, ICE);
          game.emit({t: "fx", name: "shards", x: t.x, y: t.cy});
        }
        game.emit({t: "boom", x: h.x, y: h.y, r: 20, kind: "ice", soft: true});
      }),
    }),
  }),
  weapon({
    id: "faultline", name: "Fault Line", group: "Terraform", icon: "mdi:slash-forward", rating: 4, sfx: "whoosh",
    desc: "A crack runs under the surface, then the whole slab above it drops.", ai: {r: 100, dmg: 34},
    fire: (g, tank, aim) => launch(g, tank, aim, {
      look: "drill", color: "#ffb84a", halo: "#ff8a3a", r: 4, trail: "ember",
      ...onImpact((game, p, h) => { game.later(0, (game2) => runFault(game2, h.x, 0)); game.emit({t: "rumble", amount: 5, time: 0.7}); }),
    }),
  }),
  weapon({
    id: "scoop", name: "Scoop", group: "Terraform", icon: "mdi:shovel", rating: 3, sfx: "whoosh",
    desc: "Digs a wide bowl and throws the earth out as heaps on both sides.", ai: {r: 50, dmg: 38},
    fire: (g, tank, aim) => launch(g, tank, aim, {
      look: "ball", color: "#a07850", r: 6, trail: "dust",
      ...onImpact((game, p, h) => {
        game.terrain.carveCircle(h.x, h.y, SCOOP_RADIUS, true);
        for (const side of [-1, 1]) {
          const x = h.x + side * SCOOP_HEAP_OFFSET, y = groundAt(game, x);
          game.terrain.addCircle(x, y, SCOOP_HEAP_RADIUS, DIRT);
          game.emit({t: "fx", name: "dirtspray", x, y});
        }
        game.emit({t: "boom", x: h.x, y: h.y, r: SCOOP_RADIUS * 0.6, kind: "dirt", soft: true, shake: 8});
        game.emit({t: "sfx", name: "whomp", x: h.x, y: h.y});
      }),
    }),
  }),
];
