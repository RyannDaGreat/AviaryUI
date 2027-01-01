/**
 * What the music needs to know about the new places (places.js): the level of fighting on the Front, enemy aircraft, the carrier, and the
 * structure the player stands in. Pure helpers (node-testable) plus the structure look, which asks the world's structure plans.
 */
import {ANCHORAGES, SHIP} from "../fleet/place.js";
import {townOf} from "../frontier/world/townof.js";
import {SEA} from "../constants.js";

/**
 * The Front: soldiers (kind `fr_*`) within ALERT_RANGE blocks make the music alert; one of them fighting (`bst.alertT > 0`: it has seen the
 * player or been hit, soldiers.js / machines.js keep that for 14 s) within COMBAT_RANGE makes it combat. A soldier's sight is 40 to 90 blocks
 * (loadouts.js), so the alert range is the longest sight; the combat range is the longest burst gun's reach, 70 blocks.
 */
export const FRONT = {alertRange: 90, combatRange: 70};
/** Blocks from the player within which an enemy aircraft counts as a fight (the dogfight missions spawn raiders 300 to 500 blocks out and they close in at once). */
export const AIR_RANGE = 450;
/** The carrier's reach in blocks round its middle along the ship and across it: the hull, its berth and the water where the seaplanes sit (BERTH 140 x 56, fleet/place.js). */
export const CARRIER_REACH = {along: 140, across: 56};
/** Blocks from the player within which a fallen citizen or a dinosaur counts as "in" its place (the valley floor is about 60 across, a village about 100), and the radius of the wild place look. */
export const FALLEN_RANGE = 40, DINO_RANGE = 45, WILD_LOOK_RADIUS = 6;
/** Seconds between two looks at the wild plans (a look plans a grid cell once; plans are cached after that). */
export const WILD_LOOK_PERIOD = 1.2;

/**
 * Pure function. How the Front looks from the player: whether soldiers are near, and whether one is fighting.
 *
 * @param {Array<{kind: string, body: {x: number, z: number}, bst?: {alertT?: number}}>} mobs - the creature list
 * @param {number} x @param {number} z - the player
 * @returns {{near: boolean, fighting: boolean}}
 * @example frontStance([{kind: "fr_trooper", body: {x: 30, z: 0}, bst: {alertT: 5}}], 0, 0) // {near: true, fighting: true}
 * @example frontStance([{kind: "fr_trooper", body: {x: 80, z: 0}}], 0, 0) // {near: true, fighting: false}
 * @example frontStance([{kind: "gnome", body: {x: 3, z: 0}}], 0, 0) // {near: false, fighting: false}
 */
export function frontStance(mobs, x, z) {
  let near = false, fighting = false;
  for (const m of mobs) {
    if (!m.kind.startsWith("fr_")) continue;
    const d = Math.hypot(m.body.x - x, m.body.z - z);
    if (d < FRONT.alertRange) near = true;
    if (d < FRONT.combatRange && m.bst?.alertT > 0) fighting = true;
  }
  return {near, fighting};
}

/**
 * Pure function. The level of the Front's music: 0 calm, 1 enemies near, 2 fighting.
 * @example frontLevel({near: false, fighting: false}) // 0
 * @example frontLevel({near: true, fighting: false}) // 1
 * @example frontLevel({near: true, fighting: true}) // 2
 */
export const frontLevel = ({near, fighting}) => fighting ? 2 : near ? 1 : 0;

/**
 * Pure function. Whether a point is on or beside a carrier (inside its hull's box, the berth water round it and the height of the ship and its mast).
 *
 * @param {number} x @param {number} y @param {number} z - the player
 * @param {Array<{x: number, z: number}>} [anchorages] - carrier middles (fleet/place.js)
 * @example atCarrier(1640, 42, 1320) // true (the middle of the first carrier, on its deck)
 * @example atCarrier(1640, 42, 1500) // false
 * @example atCarrier(1640, 5, 1320) // false (far under the water)
 */
export function atCarrier(x, y, z, anchorages = ANCHORAGES) {
  if (y < SEA + SHIP.keelH - 4 || y > SEA + SHIP.hMax + 24) return false;
  return anchorages.some(a => ((x - a.x) / CARRIER_REACH.along) ** 2 + ((z - a.z) / CARRIER_REACH.across) ** 2 <= 1);
}

/**
 * Pure function. Whether an enemy aircraft is within range of the player (aircraft list of fleet/runtime.js `planes()`).
 *
 * @param {Array<{pos: number[], controller: {team: string}}>} planes
 * @param {{x: number, y: number, z: number}} body - the player
 * @example airEnemyNear([{pos: [100, 80, 0], controller: {team: "enemy"}}], {x: 0, y: 60, z: 0}) // true
 * @example airEnemyNear([{pos: [100, 80, 0], controller: {team: "ally"}}], {x: 0, y: 60, z: 0}) // false
 */
export const airEnemyNear = (planes, body) => planes.some(p => p.controller.team === "enemy" && Math.hypot(p.pos[0] - body.x, p.pos[1] - body.y, p.pos[2] - body.z) < AIR_RANGE);

/**
 * Pure function. The place the creatures near the player tell of: a citizen of a fallen village (a zombie that `was` a gnome of one,
 * plague/fallen.js) or a dinosaur of the valley (dinosaurs/creatures.js; an egg is not one).
 *
 * @param {Array<{kind: string, body: {x: number, z: number}, was?: {fallen?: boolean}}>} mobs
 * @param {Set<string>} dinoKinds - the creature kinds of the valley
 * @param {number} x @param {number} z - the player
 * @returns {"fallen"|"dinoland"|null}
 * @example mobSite([{kind: "zombie", body: {x: 5, z: 0}, was: {fallen: true}}], new Set(["raptor"]), 0, 0) // "fallen"
 * @example mobSite([{kind: "raptor", body: {x: 5, z: 0}}], new Set(["raptor"]), 0, 0) // "dinoland"
 * @example mobSite([{kind: "zombie", body: {x: 5, z: 0}}], new Set(["raptor"]), 0, 0) // null (a night zombie)
 */
export function mobSite(mobs, dinoKinds, x, z) {
  let dino = false;
  for (const m of mobs) {
    const d = Math.hypot(m.body.x - x, m.body.z - z);
    if (m.was?.fallen && d < FALLEN_RANGE) return "fallen";
    if (dinoKinds.has(m.kind) && d < DINO_RANGE) dino = true;
  }
  return dino ? "dinoland" : null;
}

/** Pure function. The square the music looks at for a wild place around the player. @example wildLook(10, 20) // [4, 14, 16, 26] */
const wildLook = (x, z) => [x - WILD_LOOK_RADIUS, z - WILD_LOOK_RADIUS, x + WILD_LOOK_RADIUS, z + WILD_LOOK_RADIUS];

/**
 * Command (asks the planner worker for cells it does not know). Whether the player stands in a wild place (wild/index.js: the plan's own rectangle touches the player's
 * spot). The plans come from the world's PlanScout (planner.js), so the page does not plan a wild cell itself.
 *
 * @param {import("../planner.js").PlanScout} scout - the world's (`world.scout`)
 * @param {number} x @param {number} z - the player
 * @returns {boolean|null} null while the worker has not answered yet
 */
export const inWildPlaceFrom = (scout, x, z) => { const found = scout.overlapping("wild", wildLook(x, z)); return found && found.length > 0; };

/** Sim days a festival or a raid in the town colours the Frontier's music (a Frontier day is one game day, 12 minutes). Invented, not approved by owner. */
export const FRONTIER_NEWS_DAYS = 2;
/** The season whose music leans to the snow songs' mood (frontier/world/calendar.js SEASONS). */
const WINTER = "Winter";

/**
 * Pure function. What the music hears of the Frontier (owner, 2.3.30: the Frontier played one song over and over): inside a living town the town's music,
 * inside one the sim lost the fallen village's, on the roads the place's own (rules.js reads `inTown` and `ruined`); winter, a festival or a raid in this town
 * in the last FRONTIER_NEWS_DAYS days add the moods "snow", "festive" and "tense" (pick.js leans to songs tagged with them).
 *
 * @param {{inside: boolean, alive: boolean, season: string, events: {day: number, kind: string, town: number}[], day: number, townId: number}} f
 * @returns {{inTown: boolean, ruined: boolean, moods: string[]}}
 * @example frontierMoment({inside: true, alive: true, season: "Winter", events: [{day: 40, kind: "festival", town: 2}], day: 41, townId: 2}) // {inTown: true, ruined: false, moods: ["snow", "festive"]}
 * @example frontierMoment({inside: false, alive: true, season: "Summer", events: [], day: 3, townId: 0}) // {inTown: false, ruined: false, moods: []}
 * @example frontierMoment({inside: true, alive: false, season: "Spring", events: [], day: 3, townId: 1}).ruined // true
 */
export function frontierMoment({inside, alive, season, events, day, townId}) {
  const moods = season === WINTER ? ["snow"] : [];
  const news = new Set();
  for (let i = events.length - 1; i >= 0 && day - events[i].day <= FRONTIER_NEWS_DAYS; i--) if (events[i].town === townId && events[i].day <= day) news.add(events[i].kind); // events come oldest first
  if (inside && news.has("festival")) moods.push("festive");
  if (inside && news.has("raid")) moods.push("tense");
  return {inTown: inside && alive, ruined: inside && !alive, moods};
}

/**
 * Query. The Frontier facts of the running Age (frontier/world/runtime.js: townHere, state.snap, events), or null in any other world or before the sim's first state.
 *
 * @param {object|null} run - game.ages.run
 * @param {(day: number, daysPerYear: number) => {season: string}} calendarOf - frontier/world/calendar.js calendar
 * @returns {{inTown: boolean, ruined: boolean, moods: string[]}|null}
 */
export function frontierFacts(run, calendarOf) {
  if (!run?.townHere || !run.state) return null;
  const {town, inside} = run.townHere(), snap = run.state.snap, t = townOf(snap, town.id);
  return frontierMoment({inside, alive: t.alive !== false && t.pop > 0, season: calendarOf(snap.day, snap.daysPerYear).season, events: run.events, day: snap.day, townId: town.id});
}
