/**
 * The scenes of the funfair features that are not the five first rides: one table from feature kind to its scene `{draw(F, look, ctx), rides?(R)}` (kit.js says what each does).
 * `draw` writes the standing blocks of the feature in its frame; `rides(R)` returns {assemblies, steppers}: the moving parts as assembly specs (kind, name, cells, pivot,
 * controller, seats: "belt" | "free" | null, at) and objects with `step(dt)` that the runtime steps each frame (the go-kart fields).
 */
import {WATER_SCENES} from "./water.js";
import {GARDEN_SCENES} from "./garden.js";
import {MEDIEVAL_SCENES} from "./medieval.js";
import {FARM_SCENES} from "./farm.js";
import {SPACE_SCENES} from "./space.js";
import {HAUNTED_SCENES} from "./haunted.js";
import {CARNIVAL_SCENES} from "./carnival.js";

export const SCENES = {...WATER_SCENES, ...GARDEN_SCENES, ...MEDIEVAL_SCENES, ...FARM_SCENES, ...SPACE_SCENES, ...HAUNTED_SCENES, ...CARNIVAL_SCENES};
