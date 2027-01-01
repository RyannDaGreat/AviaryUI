/**
 * Switch kilnFire (need11, L2a; main's ruling 12-31, NOT approved by the owner): the game's kiln burns wood. This glues actor/kilnheat.js (the heat state machine) to the world: the Kilns of one game, the block swap
 * kiln <-> kiln_lit (oven <-> oven_lit) as the fire starts and ends, and the batches of loaves a person has in a kiln. With the switch off (`kilnFire.enabled` false) nothing here is called and bread crafts as before.
 * Every log burnt and every loaf is booked by the actor's own verbs (actor.js feedKilnJob, loadKilnJob, takeLoavesJob), which put each change through the pack desk (`withPlace`).
 *
 * Glossary: batch = the loaves one person has put in one kiln (`Kilns.batches`: his wheat stays in his pack until he takes the loaves out; then it becomes bread, or burnt_loaf if the batch burnt).
 */
import {Kilns, GAME_HOUR_S} from "./kilnheat.js";
import {ID} from "../blocks.js";
import {recipes} from "../items.js";

/** The switch, set from ID.v9.kilnFire by the near town (match/neartown.js setNearSwitches). A table of the game, like skillLaw. */
export const kilnFire = {enabled: false};

/**
 * The kiln numbers themselves are in kilnheat.js KILN_SPECS and GAME_HOUR_S (ALL INVENTED, NOT APPROVED BY THE OWNER, main's ruling 12-31: 1 game hour = 30 s; home kiln heats up 1 h, 2 logs to light, a log burns 1.5 h,
 * heat retained 2 h after the last log, capacity 8 loaves, bake 0.75 h, stoke every 0.25 h with 0.25 h grace). Added here, also INVENTED and NOT APPROVED BY THE OWNER: the seconds a verb takes
 * (light the kiln, load, shut or stoke), and the seconds a person waits between looks at the fire.
 */
/* doughSeconds (need13, invented, NOT approved by the owner): the seconds of hands-on work to shape ONE loaf and set it on the tray (loadKilnJob takes loaves * doughSeconds). It is half of the old instant craft's 4 s (actor.js CRAFT_SECONDS):
 * that craft stood for the whole making of a loaf (kneading, shaping, baking); the shaping stays with the person, the baking moved to the oven's heat (heatUpH, bakeH), which costs him no hands. */
export const KILN_FIRE = {lightSeconds: 2, doughSeconds: 2, tendSeconds: 1, pollSeconds: 1};

/**
 * Pure function. The game seconds one firing of a COLD kiln or oven takes from the first log to the loaves in the pack, as the verbs run it (feedKilnJob, the wait for heat, loadKilnJob, shutKilnJob, the bake, takeLoavesJob):
 * light + heat-up + (shape each loaf: doughSeconds apiece) + shut + bake + take. The shut and the take are one act whatever the batch; every loaf costs its own doughSeconds on the tray.
 * @param {{heatUpH: number, bakeH: number}} spec - a KILN_SPECS row @param {number} loaves - the batch
 * @returns {number}
 * @example firingSeconds(KILN_SPECS.kiln, 8) // 72.5 (2 + 30 + 16 + 1 + 22.5 + 1: a home kiln; 9.06 s a loaf)
 * @example firingSeconds(KILN_SPECS.oven, 100) // 286.5 (the oven, 100 loaves: 2.865 s a loaf; a craft by hand is 4 s a loaf: actor.js CRAFT_SECONDS)
 */
export const firingSeconds = (spec, loaves) => KILN_FIRE.lightSeconds + spec.heatUpH * GAME_HOUR_S + loaves * KILN_FIRE.doughSeconds + KILN_FIRE.tendSeconds + spec.bakeH * GAME_HOUR_S + KILN_FIRE.tendSeconds;

/**
 * Pure function. The most loaves that can be set on the tray in one firing: loading must happen while the kiln is HOT, and the batch must be shut and baked before the heat is gone. Hot seconds after heat-up =
 * what the logs of the first lighting give (logsToLight * burnPerLogH, minus heat-up) plus the retained heat (retainH); the loading may use what is left after the bake, the shut and one tend.
 * @param {{heatUpH: number, bakeH: number, logsToLight: number, burnPerLogH: number, retainH: number, capacity: number}} spec - a KILN_SPECS row
 * @returns {{hotSeconds: number, byHeat: number, loaves: number}} byHeat = the cap the hot window alone sets; loaves = min(byHeat, capacity)
 * @example loadCap(KILN_SPECS.oven) // {hotSeconds: 240, byHeat: 107, loaves: 100}
 * @example loadCap(KILN_SPECS.kiln) // {hotSeconds: 120, byHeat: 47, loaves: 8}
 */
export function loadCap(spec) {
  const hotSeconds = (spec.logsToLight * spec.burnPerLogH - spec.heatUpH + spec.retainH) * GAME_HOUR_S;
  const byHeat = Math.floor((hotSeconds - spec.bakeH * GAME_HOUR_S - 2 * KILN_FIRE.tendSeconds) / KILN_FIRE.doughSeconds);
  return {hotSeconds, byHeat, loaves: Math.min(byHeat, spec.capacity)};
}

/** Blocks round a body in which it counts a kiln as within reach: the stations radius (blockwork.js STATION_REACH, 4). */
export const STATION_RADIUS = 4;

/** Query. The kiln kind ("kiln", "oven") of a block id, or null. Reads the block ids (registered lazily). @param {number} id @example kindOfBlock(ID.kiln_lit) // "kiln" */
export const kindOfBlock = id => (id === ID.kiln || id === ID.kiln_lit ? "kiln" : id === ID.oven || id === ID.oven_lit ? "oven" : null);

/** Pure function. The block id a kiln kind shows in a phase. @example blockFor("kiln", "hot") === ID.kiln_lit @example blockFor("oven", "cold") === ID.oven */
export function blockFor(kind, phase) {
  const id = phase === "cold" ? ID[kind] : ID[`${kind}_lit`];
  if (id === undefined) throw new Error(`kilnfire: no block id for the ${phase} ${kind} (kilns/blockdefs.js registerKilnBlocks has not run)`);
  return id;
}

/** Query. The first bread recipe made of wheat (items.js). @returns {{out: string, n: number, in: Array<[string, number]>, station: string}} */
export const breadRecipeOf = () => recipes.find(r => r.out === "bread" && r.in.some(([key]) => key === "wheat"));

/** Query. The wheat one loaf takes (3, read from the recipe). @returns {number} */
export const wheatPerLoaf = () => breadRecipeOf().in.find(([key]) => key === "wheat")[1];

const kilns = new WeakMap();

/**
 * Query (creates on first use). The Kilns of a game, with its `batches` map: key "x,y,z" -> {n: loaves, who: the person's actor}.
 * @param {object} g - the Game @returns {Kilns}
 */
export function kilnsOf(g) {
  if (!kilns.has(g)) { const ks = new Kilns((x, y, z) => kindOfBlock(g.world.getBlock(x, y, z))); ks.batches = new Map(); kilns.set(g, ks); }
  return kilns.get(g);
}

/**
 * Command. One frame of every kiln of the game: the heat moves on by dt game seconds, then each block shows its phase (kiln_lit while heating or hot, the cold block when the fire is out).
 * A cell whose block is no kiln any more is dropped from the books of heat. Mutates the Kilns, the world's blocks.
 * @param {object} g - the Game @param {number} dt - game seconds
 */
export function tickKilnFire(g, dt) {
  const ks = kilnsOf(g);
  for (const key of [...ks.states.keys()]) { const [x, y, z] = key.split(",").map(Number); if (!ks.kindAt(x, y, z)) { ks.states.delete(key); ks.batches.delete(key); } }
  ks.tick(dt);
  for (const [key, s] of ks.states) {
    const [x, y, z] = key.split(",").map(Number), want = blockFor(ks.kindAt(x, y, z), s.phase);
    if (g.world.getBlock(x, y, z) !== want) g.world.setBlock(x, y, z, want);
  }
}

/**
 * Query. The cell of a HOT kiln within `radius` blocks of a body, or null (the bread craft needs this while the switch is on).
 * @param {Kilns} ks @param {(x: number, y: number, z: number) => number} getBlock @param {number[]} feet - [x, y, z] @param {number} radius - blocks
 * @returns {{x: number, y: number, z: number}|null}
 */
export function hotKilnNear(ks, getBlock, feet, radius) {
  const [fx, fy, fz] = feet.map(Math.floor);
  for (let x = fx - radius; x <= fx + radius; x++) for (let y = fy - radius; y <= fy + radius; y++) for (let z = fz - radius; z <= fz + radius; z++) {
    if (kindOfBlock(getBlock(x, y, z)) && ks.stateAt({x, y, z}).phase === "hot") return {x, y, z};
  }
  return null;
}
