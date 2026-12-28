/**
 * The second set of nooks (owner msg 293 follow-up: "the underground keeps growing"): five more small, rare places, each with its own look, light and sound. They sit in their own
 * placement group (kit.js mo_nook2, after mo_nook), so they lose wherever any older region or nook claims the ground and no earlier nook moves. All use blocks that already exist.
 *
 *  - Flooded Cathedral (Flooded Deep): a drowned cathedral standing in a lake cavern, in its own file (cathedral.js).
 *  - Crystal Geode Hall (Crystal Depths): the inside of a giant geode, see geode_hall.js (a hollow crystal sphere with enormous crystal spears, a crystal tree that splits light into colour beams, and a vault that opens to its song).
 *  - Root Caverns (Flooded Deep, shallow): the underside of a world tree, see root_caverns.js (root tunnels, a hall of colossal climbable roots, sap pools, a hollow Heart with a warden).
 *  - Clockwork Ruins (Glowcap Deep): a giant clock with its own module (clockwork_ruins.js): a drum with a tower in the middle, a ring of turning gears, a vault with a gear lock.
 *  - Sunken Library (Flooded Deep): now its own file, sunken_library.js (a rotunda with five floors, four naves, swinging staircases, a librarian).
 *
 * Like nooks.js, every decoration is a pure function of the cell's hash or of its world position (decorate.js slab independence): a column or a hanging strand reaches no
 * farther than NOOK_REACH cells and stays inside its column.
 */
import {SUNKEN_LIBRARY} from "./sunken_library.js";
import {CRYSTAL_GEODE_HALL} from "./geode_hall.js";
import {FLOODED_CATHEDRAL} from "./cathedral.js";
import {CLOCKWORK_RUINS} from "./clockwork_ruins.js"; // the Clockwork Ruins have their own module (a giant clock: gears, a tower, a vault)
import {ROOT_CAVERNS} from "./root_caverns.js";

export {CRYSTAL_GEODE_HALL, FLOODED_CATHEDRAL};

export const NOOKS2 = [FLOODED_CATHEDRAL, CRYSTAL_GEODE_HALL, ROOT_CAVERNS, CLOCKWORK_RUINS, SUNKEN_LIBRARY];
