/**
 * Planner worker: does the planning of structures off the page's thread (a plan of a natural structure takes up to seconds, and the page used to stall while it
 * worked out the theme park beside the player). One worker holds the terrain of the seeds it is asked about, so its plans are cached between questions.
 * Messages in (the page starts one worker per purpose, see planner.js):
 *   {type: "yard", seed}                  -> {site, complex, outfitter}  (space/yard.js yardPlan: the launch yard of a home world, 6 to 11 s cold)
 *   {type: "cards", seed, era, kind, cells}    -> {kind, results: [[ix, iz, card|null], ...]}  (structures/cards.js cardsOf: the plain data of the plans of cells)
 *   {type: "calm", seed, era, extras, cx, cz}  -> {type: "calm", cx, cz, info}  (enemies/calm.js calmColumn: what makes a spot of the column calm, for the spawn of hostile creatures)
 */
import {createTerrain} from "./terrain.js";
import {ERA_OLD} from "./world/era.js";
import {yardPlan} from "./space/yard.js";
import {cardsOf} from "./structures/cards.js";
import {calmColumn} from "./enemies/calm.js";

const terrains = new Map();

/** Query (cached). The terrain of a seed, made the way the page and the world workers make it. */
function terrainFor(seed, era = ERA_OLD) {
  const key = `${era}|${seed}`;
  if (!terrains.has(key)) terrains.set(key, createTerrain(seed, era));
  return terrains.get(key);
}

self.onmessage = ({data}) => {
  const gen = terrainFor(data.seed, data.era);
  if (data.type === "yard") self.postMessage(yardPlan(gen));
  else if (data.type === "cards") self.postMessage({kind: data.kind, results: cardsOf(gen, data.kind, data.cells)});
  else if (data.type === "calm") self.postMessage({type: "calm", cx: data.cx, cz: data.cz, info: calmColumn(gen, data.extras, data.cx, data.cz)});
  else throw new Error(`planner worker: unknown message type "${data.type}"`);
};
