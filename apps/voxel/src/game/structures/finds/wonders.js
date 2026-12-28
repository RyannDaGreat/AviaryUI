/** Wonders: tall tells and oddities worth walking to. A type's shape is described at the top of ./kinds.js. The types live in ./wonders/*.js. */
import {BONE_WONDERS} from "./wonders/bones.js";
import {ROCK_WONDERS} from "./wonders/rock.js";
import {SKY_WONDERS} from "./wonders/sky.js";
import {GROWTH_WONDERS} from "./wonders/growth.js";
import {TREE_WONDERS} from "./wonders/trees.js";
import {TOWER_WONDERS} from "./wonders/towers.js";
import {MONUMENT_WONDERS} from "./wonders/monuments.js";
import {WATER_WONDERS} from "./wonders/water.js";

export const WONDERS = [...BONE_WONDERS, ...ROCK_WONDERS, ...SKY_WONDERS, ...GROWTH_WONDERS, ...TREE_WONDERS, ...TOWER_WONDERS, ...MONUMENT_WONDERS, ...WATER_WONDERS];
