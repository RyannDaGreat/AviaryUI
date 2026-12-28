/**
 * District worker: pre-generates districts off the main thread. Message in: {id, seed, dcx, dcz}. Message out: {id, dcx, dcz, district}
 * (district is null for a district without a constellation). The result is the same one `districtAt` gives on the main thread.
 */
import {createTerrain} from "../terrain.js";
import {districtAt, skyline} from "./districts-core.js";

/** @type {Map<string|number, {terrain: object, heightAt: Function}>} one terrain per world seed */
const worlds = new Map();

self.onmessage = event => {
  const {id, seed, dcx, dcz} = event.data;
  if (!worlds.has(seed)) { const terrain = createTerrain(seed); worlds.set(seed, {terrain, heightAt: skyline(terrain)}); }
  const {terrain, heightAt} = worlds.get(seed);
  self.postMessage({id, dcx, dcz, district: districtAt(terrain.seed, dcx, dcz, heightAt)});
};
