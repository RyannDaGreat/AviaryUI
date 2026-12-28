/** Every vignette scene type, gathered from the scene files. See plan.js for the shape of a type. */
import {EDGE_SCENES} from "./scenes_edge.js";
import {SHORE_SCENES} from "./scenes_shore.js";
import {MEADOW_SCENES} from "./scenes_meadow.js";
import {CAMP_SCENES} from "./scenes_camp.js";
import {LAND_SCENES} from "./details_land.js";

export const SCENES = [...EDGE_SCENES, ...SHORE_SCENES, ...MEADOW_SCENES, ...CAMP_SCENES, ...LAND_SCENES];
