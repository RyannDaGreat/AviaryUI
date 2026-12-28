/**
 * The region biomes of the cave layers (owner msgs 91, 201, 249, 282i: "it's not just simply layers", "not everywhere in the whole world is gonna be
 * mushrooms when you go to a certain elevation level", "this is the fifth time"). Before these existed, each depth layer (deep/layers.js) carried its own look
 * over its whole depth: crystals everywhere in the Crystal Depths, giant fungus everywhere in the Glowcap Deep, magma rock and lava everywhere in the Basalt
 * Deep. Now the layer only sets the plain rock of the background caves, and that look is a region of its own, placed in x, z and depth like every biome
 * (field.js): wide depth windows that overlap (a region can sit well above or below the layer it is named for), sizes from a few hundred to two thousand
 * blocks, and plain stone caves between them.
 *
 * Shared shape of a record here: `signature` names the layer decoration that grows inside the region (decorate.js: forest, spores, flooded,
 * dripstone), `wall` paints the exposed cells, `cave` / `tunnel` / `pool` / `shaper` set the cave numbers. Nothing here has a per-column plan: every number
 * is read per cell from the numbers of the biome, so the cost is the span lookup that every biome pays.
 */
import {ID} from "../../blocks.js";
import {GROUPS, bigPlace} from "./kit.js";


/** The Spore Maze has files of its own (spore_maze.js, maze_geom.js): a hedge maze, no longer an open cave. */
export {SPORE_MAZE} from "./spore_maze.js";

export {DROWNED_GALLERIES} from "./drowned.js"; // the cave-diving system has files of its own (drowned_layout.js)

export {DRIPSTONE_GROVE} from "./dripstone_hall.js"; // the show cave has files of its own (drip_layout.js)

/** The Clay Beds have files of their own (clay_beds.js, clay_geom.js): a potters' valley with a kiln, no longer a recoloured cave. */
export {CLAY_BEDS} from "./clay_beds.js";

/** The Lodestone Mass has a file of its own (lode_mass.js). */
export {LODESTONE_MASS} from "./lode_mass.js";

/** The Sinter Terraces have files of their own (sinter_terraces.js). */
export {SINTER_SPRINGS} from "./sinter_terraces.js";
