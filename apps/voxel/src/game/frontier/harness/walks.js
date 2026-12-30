// Frontier harness: a SYNTHETIC world layer for the paths switch (v8 paths.js). The real world layer (the 3D town) tells the sim where people walked; the sim has no lots or cells of its own, so for measurement this module makes
// the crossings up from the sim's own people (who lives in which house, what job they work) on a documented simple grid. It is a stand-in: the real routes, lots and streets are NOT known here (see the report).
// Layout of one town, blocks (x east, z south) around the town's centre (0, 0): the venue (tavern or hall) is the centre; houses stand in a grid of HOME_COLS columns, HOME_SPACING blocks apart, starting HOME_GAP south of the
// centre; each job has one workplace on the work row WORK_Z (north), WORK_SPACING blocks apart. A person walks from home to their workplace and to the venue along the grid lines (east-west first, then north-south).
// Every cell they enter is a crossing: WORK_TRIPS_PER_MONTH crossings of each cell of the workplace route a month (there and back, work days), VENUE_TRIPS_PER_MONTH of the venue route. Only adults with a job and a house walk.
// WALKING TIMES (the walkCredit sub-switch): the layer also says how long each person walked that month, the `persons` of the "walked" command ({person id: {blocks, seconds}}). The stand-in day of a working person: home to work, work to the meal
// at the venue, back to work, home (the same cells there and back): each cell of the home-work route and of the work-meal route is entered WORK_TRIPS_PER_MONTH and MEAL_TRIPS_PER_MONTH times a month (2 a work day x the work days of a month, from
// ID.paths). A block takes 1 / ID.paths.blocksPerHour hours over grass (the stand-in WALK_BLOCKS_PER_HOUR) and PATH_SPEED / GRASS_SPEED times less over a made path of the town's walk book. In "day" mode the crossing rows follow the same day (the meal leg is
// the work-to-venue route, 40 a month, instead of home-to-venue 8 a month), so a path bought on the crossings is a path that saves the time of the day. All numbers invented, NOT approved by owner.

import {ageOf} from "../v8/world.js";
import {JOBS, ID, PATH_SPEED, GRASS_SPEED} from "../v8/data.js";

const HOME_COLS = 6, HOME_SPACING = 4, HOME_GAP = 8, WORK_Z = -24, WORK_SPACING = 6, WORK_TRIPS_PER_MONTH = 40, VENUE_TRIPS_PER_MONTH = 8, MEAL_TRIPS_PER_MONTH = 40, ADULT_AGE = 18, SECONDS_PER_HOUR = 3600;

/**
 * Pure function. The cell of house k: [x, z] in blocks.
 * @example homeCell(0) // [-12, 8] (first house, first column of the first row)
 * @example homeCell(7) // [-8, 12] (second column of the second row)
 */
export const homeCell = k => [(k % HOME_COLS) * HOME_SPACING - (HOME_COLS * HOME_SPACING) / 2, HOME_GAP + Math.floor(k / HOME_COLS) * HOME_SPACING];

/**
 * Pure function. The cell of the workplace of job number j among `jobs` jobs: [x, z] on the work row, centred on x = 0.
 * @example workCell(0, 4) // [-12, -24]
 */
export const workCell = (j, jobs) => [j * WORK_SPACING - (jobs * WORK_SPACING) / 2, WORK_Z];

/**
 * Pure function. The cells entered walking from `from` to `to` along the grid lines, east-west first, then north-south (the start is not counted).
 * @example routeCells([0, 0], [2, 1]) // [[1, 0], [2, 0], [2, 1]]
 */
export function routeCells([x0, z0], [x1, z1]) {
  const cells = [], sx = Math.sign(x1 - x0), sz = Math.sign(z1 - z0);
  for (let x = x0; x !== x1;) { x += sx; cells.push([x, z0]); }
  for (let z = z0; z !== z1;) { z += sz; cells.push([x1, z]); }
  return cells;
}


/**
 * Query (reads the sim's walk book). The cells of a town that have a made path, as Map(x -> Set(z)), or null when it has none (the usual case: the walk below then skips the look-up).
 * @example pathCellsOf({walk: {cells: {"1,1": {x: 1, z: 1, since: 3}, "2,1": {x: 2, z: 1}}}}) // Map {1 => Set {1}}
 */
export function pathCellsOf(t) {
  const made = t.walk ? t.walk.bought.cells : 0, cached = PATH_CELLS.get(t);
  if (cached && cached.made === made) return cached.paths; // the book's own count of cells made: the same count, the same paths
  const out = new Map();
  for (const cell of t.walk ? Object.values(t.walk.cells) : []) if (cell.since !== undefined) (out.get(cell.x) || out.set(cell.x, new Set()).get(cell.x)).add(cell.z);
  const paths = out.size ? out : null;
  PATH_CELLS.set(t, {made, paths});
  return paths;
}

/** Cache of pathCellsOf by town, valid while the town's count of cells made (t.walk.bought.cells) is the same. */
const PATH_CELLS = new WeakMap();

/**
 * Pure function. Blocks and seconds a person walks in a month over `legs` ([[route cells, trips a month], ...]): every trip enters every cell of its route once; a block takes SECONDS_PER_HOUR / ID.paths.blocksPerHour seconds over grass
 * (GRASS_SPEED 1) and 1 / PATH_SPEED of that over a cell in `paths` (Map x -> Set z, or null for none).
 * @example walkTime([[[[1, 0], [2, 0]], 10]], null) // {blocks: 20, seconds: 18} (2 cells x 10 trips = 20 blocks; 0.9 seconds a block at 4000 blocks an hour)
 * @example walkTime([[[[1, 0], [2, 0]], 10]], new Map([[2, new Set([0])]])) // {blocks: 20, seconds: 13.5} (the cell [2, 0] is a path: half the time)
 */
export function walkTime(legs, paths) {
  const secondsPerBlock = SECONDS_PER_HOUR / ID.paths.blocksPerHour;
  let blocks = 0, seconds = 0;
  for (const [route, trips] of legs) {
    let slow = 0, fast = 0;
    if (paths) for (const [x, z] of route) { if (paths.get(x)?.has(z)) fast++; else slow++; } else slow = route.length; // no path in town: no look-up per cell
    blocks += trips * route.length;
    seconds += trips * secondsPerBlock * (slow / GRASS_SPEED + fast / PATH_SPEED);
  }
  return {blocks, seconds};
}

/** Cache of the routes of a house and a job (a person's routes do not change from month to month; the grid has no state). */
const ROUTES = new Map();

/**
 * Query (fills a cache). The three routes of the person who lives in house `house` and works job number `job` of `jobs`: toWork (home to workplace), toMeal (workplace to the venue at the centre) and toVenue (home to the venue), as routeCells lists.
 * @example routesOf(0, 0, 4).toMeal[0] // [-11, -24] (first cell from the workplace at [-12, -24] toward the centre)
 */
export function routesOf(house, job, jobs) {
  const key = house + "," + job + "," + jobs;
  let routes = ROUTES.get(key);
  if (!routes) {
    const home = homeCell(house), work = workCell(job, jobs);
    ROUTES.set(key, routes = {toWork: routeCells(home, work), toMeal: routeCells(work, [0, 0]), toVenue: routeCells(home, [0, 0])});
  }
  return routes;
}

/**
 * Query (reads the sim). One month's synthetic walk for every living town: [{town, crossings: [[x, z, count, person, leg], ...], persons: {person id: {blocks, seconds}}}], what the real world layer would send with command "walked".
 * crossings: the cells entered. Default layout: home to workplace (WORK_TRIPS_PER_MONTH) and home to venue (VENUE_TRIPS_PER_MONTH). With `day`: home to workplace and the meal leg, work to venue (MEAL_TRIPS_PER_MONTH).
 * persons: the walking time of the stand-in day (home to work and work to meal, there and back), at the speed of the town's made paths (see the header).
 * @param {object} sim a v8 sim (its world: towns, living people; read directly, the people() view is far dearer) @param {string[]} jobs the job names of the snapshot (snapshot.jobKinds keys; each job has its workplace by its place in this list)
 * @param {{day?: boolean}} [layout] day: the crossing rows follow the stand-in day (default: the layout the paths measurements used)
 */
export function synthWalks(sim, jobs, {day = false} = {}) {
  const out = [];
  for (const t of sim.world.towns) {
    if (!t.alive) continue;
    const crossings = [], persons = {}, paths = pathCellsOf(t);
    for (const n of sim.world.living) {
      if (!n.alive || n.town !== t.id) continue;
      const p = {id: n.id, job: JOBS[n.job], house: n.home};
      if (ageOf(sim.world, n) < ADULT_AGE || p.job === "idle" || n.away >= 0 || n.away === -2 || p.house < 0) continue; // away: on the road or abroad
      if (!jobs.includes(p.job)) throw new Error("synthWalks: job " + p.job + " is not in the snapshot job kinds");
      const {toWork, toMeal, toVenue} = routesOf(p.house, jobs.indexOf(p.job), jobs.length);
      const legs = day ? [["workplace", toWork, WORK_TRIPS_PER_MONTH], ["meal", toMeal, MEAL_TRIPS_PER_MONTH]] : [["workplace", toWork, WORK_TRIPS_PER_MONTH], ["venue", toVenue, VENUE_TRIPS_PER_MONTH]];
      for (const [leg, route, count] of legs) for (const [x, z] of route) crossings.push([x, z, count, p.id, leg]);
      persons[p.id] = walkTime([[toWork, WORK_TRIPS_PER_MONTH], [toMeal, MEAL_TRIPS_PER_MONTH]], paths);
    }
    out.push({town: t.id, crossings, persons});
  }
  return out;
}
