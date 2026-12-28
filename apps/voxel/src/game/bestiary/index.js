/**
 * Every kind of the bestiary (agents/plans/bestiary.md), as entries for the enemy plug-in table (enemies/index.js spreads `BESTIARY`).
 * One file per batch: savanna, zoo and cold animals; sea life; sea folk of single seas; Buddies; dragons; bandits and pirates; farm animals; wild animals; birds; the carrier's marines (fleet/marines.js).
 */
import {SAVANNA_KINDS} from "./savanna.js";
import {SEA_KINDS} from "./sea.js";
import {SEAFOLK_KINDS} from "./seafolk.js";
import {ELEMENT_KINDS} from "./elements.js";
import {DRAGON_KINDS} from "./dragons.js";
import {OUTLAW_KINDS} from "./outlaws.js";
import {RACE_KINDS} from "./races.js";
import {FARM_KINDS} from "./farm.js";
import {WILD_KINDS} from "./wild.js";
import {BIRD_KINDS} from "./birds.js";
import {UNDERGROUND_KINDS} from "./underground/index.js";
import {GIANT_KINDS} from "../giants/creatures.js";
import {MARINE_KINDS} from "../fleet/marines.js";
import {CAT_KINDS} from "../cats/wild.js";

import {DINO_KINDS} from "../dinosaurs/creatures.js";

export const BESTIARY = {...SAVANNA_KINDS, ...SEA_KINDS, ...SEAFOLK_KINDS, ...ELEMENT_KINDS, ...DRAGON_KINDS, ...OUTLAW_KINDS, ...RACE_KINDS, ...FARM_KINDS, ...WILD_KINDS, ...BIRD_KINDS, ...UNDERGROUND_KINDS, ...GIANT_KINDS, ...MARINE_KINDS, ...CAT_KINDS, ...DINO_KINDS};
