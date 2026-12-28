/**
 * Demo scenes. Each scene: {id, name, description, icon, params (over defaults), brush?, loops? (restarts by wiping the
 * tank: the first user stroke stops it), setup(ctx), update?(ctx, dt, t)}.
 * ctx is Studio.sceneContext(): splat, pigment, linear, paintDye, paintWalls, addEmitter, random, aspect, width, height.
 */
import galaxy from "./galaxy.js";
import ink from "./ink.js";
import lava from "./lava.js";
import campfire from "./campfire.js";
import logo from "./logo.js";
import mixing from "./mixing.js";
import marbling from "./marbling.js";
import karman from "./karman.js";

export const SCENES = [galaxy, ink, lava, campfire, logo, mixing, marbling, karman];
