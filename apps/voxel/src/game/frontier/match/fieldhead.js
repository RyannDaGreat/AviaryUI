/**
 * A head town (headtown.js) with the actor layer: a real crop simulation on its block world, drops, crates, the ActorWork and the FieldWork, so the farmers of a real town (its plan, its lots, its
 * people, its bodies walking on the generated ground) work the field with the player's verbs in node, with no browser. The season, the frost and the crops' growth follow the town's clock as the
 * game's seasonclock.js does (retimeCrops). This is what measures a real town's farms (agents/.scratchpad/farm1/measure_town.mjs).
 * Glossary: field head = a head town whose farmers are worked by actors; step = one tick (`tickField`) of game seconds at speed 1.
 */
import {makeHeadTown} from "./headtown.js";
import {settle} from "./builders.js";
import {runDays, TICK} from "./embody.js";
import {Sim} from "../../sim.js";
import * as THREE from "three";
import {Drops} from "../../effects.js"; // the page's drop list (a bare DropList once hid a lost tag: the rig passed where the page failed)
import {Felling} from "../../nature/fellrun.js";
import {dropsOfBlock} from "../../blockwork.js";
import {newStack} from "../../inventory.js";
import {ITEM} from "../../items.js";
import {blocks} from "../../blocks.js";
import {ActorWork} from "../world/actorwork.js";
import {FieldWork} from "../world/fieldwork.js";
import {retimeCrops} from "../../farm/fields.js";
import {cropSpeed} from "../../seasons.js";
import {worldIdOf} from "../../universe/profiles.js";
import {TILE_SIZE} from "../../textures.js";
/** Texture layers the stand-in tile data holds (the same size as headtown.js: item meshes read it). */
const TILE_LAYERS_STAND_IN = 4096;

/** The first lowest block of the stand-in world (the sim and the actors read `minY`). */
const WORLD_MIN_Y = -64;
/** The base season key of the Frontier's ground for the crop speed (seasons.js: a region that follows the clock). */
const FOLLOWS_CLOCK = "summer";

/**
 * Command. Adds the actor layer and the field work to a head town: mutates `head.rt` (actors, fieldwork, seasonPhase, speed) and its game stand-in (sim, drops, containers, say).
 *
 * @param {object} head - makeHeadTown result (made with work: true)
 * @param {{actors?: boolean}} [o] - actors: the switch (rt.actors.enabled), on by default
 * @returns {object} head
 */
export function addFieldWork(head, {actors = true} = {}) {
  const {rt, world} = head, g = rt.g, says = [];
  world.minY = WORLD_MIN_Y;
  if (worldIdOf(world) !== "frontier") throw new Error(`fieldhead: the head town's world is "${worldIdOf(world)}", not the Frontier`);
  const renderer = {scene: new THREE.Scene(), origin: [0, 0, 0], originListeners: [], crackTextures: [], tileData: new Uint8Array(TILE_LAYERS_STAND_IN * TILE_SIZE * TILE_SIZE * 4)};
  Object.assign(g, {drops: new Drops(renderer.scene, world, renderer.tileData, renderer), containers: new Map(), say: t => says.push(t), crateSlots: () => undefined, silk: {onBreak() {}}, cracks: {onBreak() {}}, seasons: {phase: 0}, settings: {}, fx: {}});
  g.sim = new Sim(world, {onBreak() {}, sound() {}, quench() {}, landed() {}});
  Object.assign(g, {renderer, sound() {}, particles: {burst() {}, chips() {}, add() {}}, // what the felling system reads of the game (fellrun.js), without a picture
    dropBlock(x, y, z, id, harvest = true) { for (const d of dropsOfBlock(blocks[id], harvest, Math.random)) g.drops.spawn(newStack(ITEM[d.key], d.n), [x + 0.5, y + d.dy, z + 0.5], [0, 0, 0]); }});
  g.player.mode ??= "survival";
  g.felling = Object.assign(new Felling(g), {meshesOf: () => [], draw() {}, group: {add() {}, remove() {}}}); // the woodcutter's fell planner asks it which cells stop a falling tree (realm.felling), and a cut tree tips and lands in it
  g.ages = {daySeconds: g.ages.daySeconds, run: {get speed() { return rt.speed; }, get clock() { return rt.clock; }, state: rt.state}};
  rt.seasonPhase = () => (rt.clock / rt.state.snap.daysPerYear) % 1;
  rt.actors = new ActorWork(rt);
  rt.actors.realm.fx = () => {}; // no look in node
  rt.actors.enabled = actors;
  rt.fieldwork = new FieldWork(rt);
  head.says = says;
  return head;
}

/**
 * Command. One tick of the field head: the sim's crops take the clock's season and grow a tick, drops age, and the farmers' errands step. Mutates the sim, the drops and the world.
 * @param {object} head @param {number} dt - game seconds (speed 1)
 */
export function tickField(head, dt) {
  const {rt} = head, g = rt.g, phase = rt.seasonPhase();
  g.seasons.phase = phase;
  retimeCrops(g, cropSpeed(FOLLOWS_CLOCK, phase), phase);
  g.sim.update(dt);
  g.drops.age(dt);
  for (const d of g.drops.list) settle(g.world, d.body, 0); // the page's Drops.update lets a drop fall and rest on the ground; the headless rig only aged them, so a log of a felled trunk hung at 42.5 or 43.5 for ever (builders.js settle, the same rest the site crews' drops take)
  g.felling.update(dt); // trees cut by woodcutters tip and land
  rt.fieldwork.update(dt);
}

/**
 * Command. Runs a field head for `days` game days (runDays with the field's tick each step). Returns the records of the people.
 * @param {object} head @param {number} days @param {object} [options] - runDays options (tick: game seconds of one step, embody.js TICK by default; onTick, onDay) @returns {Map<number, object>}
 */
export function runField(head, days, {onTick, onDay, ...rest} = {}) {
  const tick = rest.tick ?? TICK; // the field's step is the run's step: a long step overstates a body sliding along a wall
  return runDays(head, days, {...rest, tick, onDay, onTick: h => { tickField(h, tick); onTick?.(h); }});
}

/**
 * Command (slow: runs the sim to year 100). A head town of the Frontier's demo seed with the actor layer and the emergent days of its farmers on.
 * @param {{simId?: string, townId?: number, jobs?: string[]}} o @returns {object} head
 */
export function makeFieldHead({simId, townId, jobs = ["farmer"]}) {
  const head = addFieldWork(makeHeadTown({simId, townId, work: true}));
  head.av.emergent.enable(true, jobs);
  return head;
}
