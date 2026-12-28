/**
 * Wizard places: four wizards, each with a home that belongs to a region and works with light in its own way (see PALETTE DISCIPLINE in
 * agents/.scratchpad/voxel2/changes2.md: every region keeps its own small palette).
 *
 *   Ossian   a crooked stone tower in the woods        mossy stone, oak, warm amber windows; works with a prism
 *   Ysolde   a glass observatory on a high hilltop     slate, blue glass, a ring of brass; studies the evening
 *   Pip      a mushroom-cap hut in a damp wood         red cap, cream stem, green moss; makes small lights
 *   Sabra    a kiln hut with stained glass in the dry  cream clay, orange, coloured glass; melts sand into windows
 *
 * Their types have the same shape as vignette scene types (vignettes/plan.js), so the same planner places them on a grid of their own.
 * The words are in talk_wizards.js, their spells in spells.js.
 */
import {ID} from "../blocks.js";
import {BIOME} from "../biomes.js";
import {hillTop, groundSite} from "../vignettes/probe.js";
import {scatter, ring, MEADOW} from "../vignettes/scenery.js";
import {SEA} from "../constants.js";
import {planCell, makePlan} from "../vignettes/plan.js";

/** Cells of the wizard grid: one wizard about every 350 blocks, a little rarer than a vignette. */
export const WIZARD_GRID = {cell: 384, chance: 0.7, types: 4, salt: 7810};
/** A wizard's observatory stands at least this far above the sea. */
const OBSERVATORY_MIN_HEIGHT = SEA + 18;

/** Command. A wizard standing outside their door, facing the visitor. */
/** Outer radius of Pip's cap dome. At 4.6 the top layer was one block that touched nothing; 4.8 makes it a 3 x 3 patch joined to the ring below. */
const MUSHROOM_CAP_RADIUS = 4.8;

const wizardAt =(s, u, v, key, say) => s.entity("vg_person", u, 1, v, {face: 0, look: `wizard_${key}`, pose: "stand", who: key, act: "talk", hit: [0.5, 1.0, 0.5, 0.9], say});

export const OSSIAN = {
  key: "wizard_ossian", name: "Ossian's crooked tower", weight: 1, reach: 11, view: [3, -20], pitch: 0.12,
  site: (sv, rnd) => groundSite(sv, rnd, {r: 5, spread: 3, biomes: [BIOME.WOODS, BIOME.TAIGA, BIOME.NEEDLE, BIOME.WEALD, BIOME.GLADE]}),
  draw(s) {
    s.pad(7, 4);
    s.clear(-9, -9, 9, 9, 22);
    // three sections of a square tower, each leaning one block further to the right than the last
    const walls = [ID.mossy_brick, ID.stone_brick, ID.mossy_brick, ID.stone_brick];
    const sections = [{y0: 1, h: 4, half: 2, shift: 0}, {y0: 5, h: 4, half: 2, shift: 1}, {y0: 9, h: 4, half: 1, shift: 2}];
    sections.forEach(({y0, h, half, shift}, k) => {
      // the floor of this section is also the ceiling of the one below: cover all of it, or the part that sticks out becomes a hole to the sky
      const below = sections[k - 1];
      if (below) s.fill(below.shift - below.half + 1, y0 - 1, -below.half + 1, below.shift + below.half - 1, y0 - 1, below.half - 1, ID.oak_planks);
      s.fill(shift - half, y0, -half, shift + half, y0 + h - 1, half, walls[k]);
      s.fill(shift - half + 1, y0, -half + 1, shift + half - 1, y0 + h - 1, half - 1, 0);
      s.fill(shift - half, y0 - 1, -half, shift + half, y0 - 1, half, ID.oak_planks); // a floor under each section
      for (const [du, dv] of [[0, -half], [0, half], [-half, 0], [half, 0]]) s.set(shift + du, y0 + 2, dv, ID.glass_amber);
    });
    s.fill(0, 1, -2, 0, 2, -2, 0); s.set(0, 1, -2, s.door(0)); s.set(0, 2, -2, s.door(0));
    // a pointed roof, layer by layer
    for (let i = 0; i < 4; i++) { const half = 2 - i; if (half >= 0) s.fill(2 - half, 13 + i, -half, 2 + half, 13 + i, half, ID.shingle_green); }
    s.set(2, 16, 0, ID.lantern);
    s.set(2, 1, 0, ID.bookshelf); s.set(1, 1, 1, ID.crate); s.set(-1, 1, 1, ID.lantern);
    s.set(2, 5, 0, ID.glass); s.set(2, 6, 0, ID.glass); // the prism, hanging in the middle floor
    for (let v = -3; v >= -9; v--) s.set(0, 0, v, ID.gravel);
    ring(s, 0, 0, 6, (u, v, i) => { if (i % 2 === 0) s.set(u, 1, v, [ID.toadcap, ID.mushroom_brown, ID.flower_foxglove][i % 3]); });
    scatter(s, [-8, -8, 8, 8], MEADOW, 0.1, 60);
    wizardAt(s, 2, -4, "ossian", "A man in a green robe turns a glass in his hands, and the light on the wall turns with it.");
  },
};

export const YSOLDE = {
  key: "wizard_ysolde", name: "Ysolde's observatory", weight: 1, reach: 11, view: [0, -14], pitch: 0.25,
  site: (sv, rnd) => sv.find(rnd, (x, z) => {
    if (sv.y(x, z) < OBSERVATORY_MIN_HEIGHT) return null;
    const top = hillTop(sv, x, z, 12, 1, 3);
    return top ? {x, z, L: top.L, rot: Math.floor(rnd() * 4)} : null;
  }),
  draw(s) {
    s.pad(8, 4);
    s.clear(-9, -9, 9, 9, 18);
    const R = 4;
    s.fill(-6, 0, -6, 6, 0, 6, ID.polished); // a terrace
    for (let v = -R; v <= R; v++) for (let u = -R; u <= R; u++) {
      const d = Math.hypot(u, v);
      if (d > R + 0.4) continue;
      s.set(u, 0, v, d > 2.2 ? ID.brass_plate : ID.slate_tile); // brass ring on the floor
      if (d > R - 0.8) s.fill(u, 1, v, u, 3, v, ID.slate_tile);
    }
    // the dome: shells of glass above the wall, with a blue shell
    for (let y = 4; y <= 8; y++) for (let v = -R; v <= R; v++) for (let u = -R; u <= R; u++) {
      const d = Math.hypot(u, v, (y - 3) * 0.95);
      if (d <= R + 0.5 && d > R - 0.9) s.set(u, y, v, d < R - 0.3 ? ID.glass_blue : ID.glass);
    }
    s.fill(0, 1, -R, 0, 2, -R, 0); s.set(0, 1, -R, s.door(0)); s.set(0, 2, -R, s.door(0));
    s.entity("vg_telescope", 0, 1, 0, {face: 0});
    for (const u of [-5, 5]) { s.fill(u, 1, -5, u, 3, -5, ID.fence); s.set(u, 4, -5, ID.lantern); }
    wizardAt(s, 2, -6, "ysolde", "A woman in a dark blue robe looks at the sky, and does not look away when you come.");
  },
};

export const PIP = {
  key: "wizard_pip", name: "Pip's mushroom hut", weight: 1, reach: 9, view: [0, -11], pitch: 0.2,
  site: (sv, rnd) => groundSite(sv, rnd, {r: 4, spread: 2, biomes: [BIOME.DELL, BIOME.GLADE, BIOME.BOG, BIOME.WOODS, BIOME.BLOOM, BIOME.WEALD]}),
  draw(s) {
    s.pad(6, 3);
    s.clear(-8, -8, 8, 8, 12);
    s.fill(-1, 1, -1, 1, 4, 1, ID.cap_stem);
    s.fill(0, 1, -1, 0, 2, -1, 0); s.set(0, 1, -1, s.door(0)); s.set(0, 2, -1, s.door(0)); // door in the stem
    s.set(-1, 3, 0, ID.glass_amber); s.set(1, 3, 0, ID.glass_amber);
    // the cap: a dome of red, spotted with cream
    for (let y = 5; y <= 8; y++) for (let v = -5; v <= 5; v++) for (let u = -5; u <= 5; u++) {
      const d = Math.hypot(u, v, (y - 5) * 1.5);
      if (d > MUSHROOM_CAP_RADIUS || (d < 3.4 && y > 5)) continue;
      s.set(u, y, v, (u * 3 + v * 5 + y) % 7 === 0 ? ID.plaster_white : ID.cap_red);
    }
    s.fill(0, 4, 0, 0, 4, 0, ID.cap_stem);
    s.fill(0, 1, 0, 0, 3, 0, 0); s.set(0, 1, 0, ID.lantern); // a one-cell room behind the door
    for (const [u, v] of [[-4, -4], [4, -3], [-5, 2], [5, 3], [3, -5]]) { s.set(u, 1, v, ID.cap_stem); s.set(u, 2, v, ID.cap_red); }
    scatter(s, [-7, -7, 7, 7], [ID.fern_big, ID.toadcap, ID.mushroom_brown, ID.moss_patch, ID.flower_bluebell], 0.2, 61);
    wizardAt(s, 1, -3, "pip", "A very small wizard in a very large red hat waves at you with both arms.");
  },
};

export const SABRA = {
  key: "wizard_sabra", name: "Sabra's glass kiln", weight: 1, reach: 11, view: [0, -13], pitch: 0.15,
  site: (sv, rnd) => groundSite(sv, rnd, {r: 5, spread: 2, biomes: [BIOME.DUNES, BIOME.MESA, BIOME.SAVANNA, BIOME.OASIS]}),
  draw(s) {
    s.pad(8, 4);
    s.clear(-10, -8, 10, 8, 10);
    s.fill(-4, 1, 0, 4, 3, 4, ID.mesa_cream); s.fill(-3, 1, 1, 3, 3, 3, 0); // a hut, with a flat roof
    s.fill(-5, 4, -1, 5, 4, 5, ID.mesa_orange);
    // stained glass in a row across the front wall: the colours of her windows
    const panes = [ID.glass_red, ID.glass_amber, ID.glass_green, ID.glass_blue];
    [-3, -2, 2, 3].forEach((u, i) => { s.set(u, 2, 0, panes[i]); s.set(u, 3, 0, panes[i]); });
    s.fill(0, 1, 0, 0, 2, 0, 0); s.set(0, 1, 0, s.door(0)); s.set(0, 2, 0, s.door(0));
    s.fill(5, 1, 0, 6, 2, 1, ID.kiln); // the kiln out the side
    s.set(5, 1, 3, ID.crate); s.set(-3, 1, 2, ID.barrel);
    for (const u of [-6, 6]) { s.fill(u, 1, -3, u, 3, -3, ID.fence); }
    s.fill(-6, 4, -3, 6, 4, -3, ID.rope_rail);
    s.set(-4, 3, -3, ID.glass_blue); s.set(0, 3, -3, ID.glass_amber); s.set(4, 3, -3, ID.glass_red); // pieces hung out to catch the sun
    scatter(s, [-9, -7, 9, 7], [ID.cactus_flower, ID.agave, ID.dry_brush, ID.grass_dry], 0.08, 62, new Set([ID.sand, ID.redsand, ID.gravel, ID.dirt, ID.turf_dry]));
    wizardAt(s, -1, -4, "sabra", "A woman in an orange robe holds a sheet of green glass up to the sun, and the light turns green on her face.");
  },
};

export const WIZARD_SCENES = [OSSIAN, YSOLDE, PIP, SABRA];

/** Natural kind of the wizard places, added to the list in ../structures/kinds.js. */
export const WIZARD_KIND = {name: "wizard", cell: WIZARD_GRID.cell, plan: (gen, ix, iz, near) => planCell(gen, ix, iz, near, WIZARD_SCENES, WIZARD_GRID, "wizard")};

/**
 * Query. The plan of a forced request {kind: "wizard", type, x, z, rot?}: no site checks.
 *
 * @throws {Error} for an unknown type
 */
export function forcedWizard(gen, req) {
  const type = WIZARD_SCENES.find(t => t.key === req.type);
  if (!type) throw new Error(`unknown wizard type "${req.type}"`);
  return makePlan(gen, type, {x: req.x, z: req.z, L: gen.surfaceY(req.x, req.z), rot: req.rot ?? 0}, "wizard");
}
