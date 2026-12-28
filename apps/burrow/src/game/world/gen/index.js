/**
 * World generator entry point. Pure JS: no DOM, no Worker, no Math.random, no Date. The same seed and size give identical arrays in Node and in browsers.
 * Thirteen stages run in the order of DESIGN.md; each draws randomness from its own sub-seed (`hashString(stage) ^ seed`).
 */
import {hashString} from "../../rng.js";
import {makeContext, sizeFrom} from "./context.js";
import {runTerrain} from "./terrain.js";
import {runFill} from "./fill.js";
import {runCaves} from "./caves.js";
import {runLakes} from "./lakes.js";
import {runOres} from "./ores.js";
import {runUndergroundBiomes} from "./biomes_underground.js";
import {runCinderdeep} from "./cinderdeep.js";
import {runSky} from "./sky.js";
import {runStructures} from "./structures.js";
import {runLiquids} from "./liquids.js";
import {runFlora} from "./flora.js";
import {runChests} from "./chests.js";
import {runPolish} from "./polish.js";

export const STAGES = [
  ["Shaping terrain", runTerrain],
  ["Filling layers", runFill],
  ["Carving caves", runCaves],
  ["Filling lakes and pools", runLakes],
  ["Growing ore veins", runOres],
  ["Building underground biomes", runUndergroundBiomes],
  ["Carving Cinderdeep", runCinderdeep],
  ["Floating sky islands", runSky],
  ["Building structures", runStructures],
  ["Settling liquids", runLiquids],
  ["Growing trees and plants", runFlora],
  ["Stocking chests", runChests],
  ["Choosing spawn and polishing", runPolish],
];

const NAME_START = ["Pebble", "Moss", "Frost", "Amber", "Dusk", "Cinder", "Tide", "Glim", "Thistle", "Flint", "Ember", "Brine", "Larch", "Wren"];
const NAME_END = ["burrow", "hollow", "holt", "dell", "reach", "fell", "den", "warren"];

/** Near-pure function (advances rng). Procedural world name. @example worldName(rng(1)) // "Frostholt" */
const worldName = rnd => { const s = rnd.pick(NAME_START) + rnd.pick(NAME_END); return s; };

/**
 * Command (allocates and fills a World). Generate a world.
 *
 * @param {{seed: number|string, size?: string, width?: number, height?: number, onProgress?: (stageIndex: number, stageCount: number, label: string, fraction: number) => void}} options
 * @returns {import("../world.js").World}
 */
export function generateWorld({seed = 0, size = "standard", width, height, onProgress} = {}) {
  const {w, h} = sizeFrom(size, width, height);
  const seedInt = typeof seed === "string" ? hashString(seed) : seed >>> 0;
  const ctx = makeContext({seed: seedInt, width: w, height: h, stageCount: STAGES.length, onProgress});
  ctx.meta.name = worldName(ctx.rngFor("name"));
  ctx.meta.seed = seedInt;
  ctx.meta.layers = ctx.layers;
  Object.assign(ctx.meta, {zones: [], structures: [], bossSites: {}, skyIslands: []});
  STAGES.forEach(([label, run], i) => {
    ctx.stageIndex = i;
    ctx.stageLabel = label;
    ctx.progress(0);
    run(ctx);
    ctx.progress(1);
  });
  ctx.world.finishGeneration();
  return ctx.world;
}
