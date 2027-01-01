// The Underworld designs kept between sessions (world/designstore.js) and the order they are designed in (world/designahead.js timeToRect, cellsInReach with a velocity; world.js velocityOf), without a browser or a worker:
//  - an entry is written and read back, a damaged entry, another designer version, a missing storage and a storage that throws are all said in the console and give {} (the courses are designed as without storage),
//  - a PlanScout restored from saved designs holds back no column of a zone it has the recipe of, and sends them with its jobs,
//  - the cell the player is heading for is designed before a nearer one it is not heading for,
//  - the viewer's velocity is measured over a window.
// Run: node tests/underworld_store.mjs     Exit code 1 when a check fails.
import {storeKey, encodeDesigns, decodeDesigns, loadDesigns, saveDesigns} from "../src/game/world/designstore.js";
import {timeToRect, cellsInReach, reachOf, zoneCellsTouching} from "../src/game/world/designahead.js";
import {PlanScout} from "../src/game/planner.js";
import {World} from "../src/game/world.js";
import {DESIGN_VERSION, UNDERWORLD, underworldZoneAt, neverDesignHere, setUnderworldDesigns, callerOf, rootOf, takeDesignedHere} from "../src/game/coasters/plan.js";
import {planAt} from "../src/game/structures.js";
import {createTerrain} from "../src/game/terrain.js";
import {ERA_UNDERWORLD} from "../src/game/world/era.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };
const json = JSON.stringify, SEED = 1, ERA = ERA_UNDERWORLD;

/** Runs fn with console.warn and console.info collected; returns [result, messages]. */
const said = fn => { const lines = [], warn = console.warn, info = console.info; console.warn = (...a) => lines.push(a.join(" ")); console.info = (...a) => lines.push(a.join(" ")); try { return [fn(), lines]; } finally { console.warn = warn; console.info = info; } };
const memory = () => { const m = new Map(); return {getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), m}; };

check("storeKey: one entry per seed and era", storeKey(7, 28) === "penguin.underworld.designs.28.7" && storeKey(7, 28) !== storeKey(7, 29));
const table = {"0,0": {x: 1876, z: 781, k: 3, design: 5}, "-1,-1": null};
check("encode, decode: the table comes back as it went", json(decodeDesigns(encodeDesigns(table))) === json(table));
check("decode: another designer version is no table (null), a damaged text throws", decodeDesigns(json({version: DESIGN_VERSION + 1, designs: table})) === null && (() => { try { decodeDesigns("{"); return false; } catch (e) { return e instanceof SyntaxError; } })());

const store = memory();
check("load: nothing saved gives {}, silently (the first session of a world)", (([d, lines]) => json(d) === "{}" && lines.length === 0)(said(() => loadDesigns(store, SEED, ERA))));
saveDesigns(store, SEED, ERA, new Map(Object.entries(table)));
check("save then load: the same table", json(loadDesigns(store, SEED, ERA)) === json(table) && json(loadDesigns(store, SEED + 1, ERA)) === "{}");
store.m.set(storeKey(SEED, ERA), "{broken");
check("load: a damaged entry gives {} and says so", (([d, lines]) => json(d) === "{}" && lines.some(l => l.includes("damaged")))(said(() => loadDesigns(store, SEED, ERA))));
store.m.set(storeKey(SEED, ERA), json({version: DESIGN_VERSION + 1, designs: table}));
check("load: another designer version gives {} and says so (no stale recipe is replayed)", (([d, lines]) => json(d) === "{}" && lines.some(l => l.includes("another designer version")))(said(() => loadDesigns(store, SEED, ERA))));
check("load: no storage gives {} and says so", (([d, lines]) => json(d) === "{}" && lines.some(l => l.includes("no storage")))(said(() => loadDesigns(null, SEED, ERA))));
const throwing = {getItem() { throw new Error("blocked"); }, setItem() { throw new Error("full"); }};
check("load and save: a storage that throws is said and the session goes on", (([r, lines]) => json(r) === "{}" && lines.length === 2 && lines.every(l => l.includes("blocked") || l.includes("full")))(said(() => { const d = loadDesigns(throwing, SEED, ERA); saveDesigns(throwing, SEED, ERA, new Map()); return d; })));

// a scout restored from a former session
const workers = [], scout = new PlanScout(SEED, () => { const w = {posts: [], postMessage(m) { w.posts.push(m); }, terminate() {}}; workers.push(w); return w; }, ERA);
const cells = cellsInReach({seed: SEED, era: ERA}, [0, 0], 2 * UNDERWORLD.cell), first = cells[0], zone = underworldZoneAt({seed: SEED, era: ERA}, first.ix, first.iz), inside = [zone.rect[0] + 40, zone.rect[1] + 40, zone.rect[0] + 55, zone.rect[1] + 55];
scout.restore({[`${first.ix},${first.iz}`]: {x: 1, z: 2, k: 0, design: 0}});
check("restore: a column in a restored zone is not held back, no worker is started, the table is sent with the jobs", scout.designed(inside) && workers.length === 0 && json(Object.keys(scout.designTable())) === json([`${first.ix},${first.iz}`]));

// velocity and order
check("timeToRect: the seconds to the near edge, Infinity beside it or moving away, 0 inside", timeToRect([0, 0], [10, 0], [100, -5, 200, 5]) === 10 && timeToRect([0, 0], [0, 10], [100, -5, 200, 5]) === Infinity && timeToRect([0, 0], [-10, 0], [100, -5, 200, 5]) === Infinity && timeToRect([150, 0], [0, 0], [100, -5, 200, 5]) === 0);
const gen = {seed: SEED, era: ERA}, by = cellsInReach(gen, [0, 0], 2 * UNDERWORLD.cell), speed = 22, reach = 2 * UNDERWORLD.cell;
/** The velocity of a player at the origin going at `speed` toward the middle of a cell's zone. */
const toward = cell => { const z = underworldZoneAt(gen, cell.ix, cell.iz), mid = [(z.rect[0] + z.rect[2]) / 2, (z.rect[1] + z.rect[3]) / 2]; return mid.map(c => c / Math.hypot(...mid) * speed); };
const far = by.slice(1).find(cell => { const first = cellsInReach(gen, [0, 0], reach, toward(cell), 0)[0]; return first.ix === cell.ix && first.iz === cell.iz; }), heading = far && toward(far);
check("order: the cell the player is heading for is first although a nearer zone is not on its way; at rest the nearest is first", !!far && cellsInReach(gen, [0, 0], reach, [0, 0], 0)[0].ix === by[0].ix && cellsInReach(gen, [0, 0], reach, [0, 0], 0)[0].iz === by[0].iz, `nearest ${by[0].ix},${by[0].iz} (${Math.round(by[0].distance)}), heading for ${far?.ix},${far?.iz} (${Math.round(far?.distance)})`);
const asked = new PlanScout(SEED, () => { const w = {posts: [], postMessage(m) { w.posts.push(m); }, terminate() {}}; workers.push(w); return w; }, ERA);
asked.longest = 60; asked.designAhead([0, 0], speed, 128, heading);
check("designAhead: the first design asked is the one the player is heading for", workers.at(-1).posts[0].ix === far.ix && workers.at(-1).posts[0].iz === far.iz);

// the world's velocity measure (the method alone: a World needs workers)
const v = {velocity: null, velocityFrom: null}, velocityOf = World.prototype.velocityOf.bind(v);
check("velocityOf: null (nothing designed ahead yet) until the window has passed, then displacement over time, kept until the next window", velocityOf(0, 0, 0) === null && velocityOf(10, 0, 1000) === null && json(velocityOf(44, -22, 2000)) === "[22,-11]" && json(velocityOf(99, 99, 2500)) === "[22,-11]");

// the page's generator never designs: a cell with a recipe replays, a cell without one is an error (not a search of seconds)
{
  const gen = createTerrain(SEED, ERA);
  const zoned = zoneCellsTouching(gen, [-UNDERWORLD.cell * 2, -UNDERWORLD.cell * 2, UNDERWORLD.cell * 2, UNDERWORLD.cell * 2]);
  const [a, b] = zoned.map(([ix, iz]) => [ix, iz]);
  const asked = [];
  neverDesignHere(gen, (ix, iz) => asked.push([ix, iz]));
  setUnderworldDesigns(gen, {[`${a[0]},${a[1]}`]: null});
  const t0 = performance.now();
  const sitesOfTheVillage = () => planAt(gen, "underworld", b[0], b[1]); // a named function: the caller the message must show
  let message = null; try { sitesOfTheVillage(); } catch (e) { message = e.message; }
  check("the page's generator: a cell the design worker has not handed over throws at once, naming the cell and the caller", message?.includes(`${b[0]},${b[1]}`) && message.includes("never designs") && message.includes("sitesOfTheVillage") && performance.now() - t0 < 1000, message?.slice(0, 220));
  check("the page's generator: the design worker is asked for the cell it lacked", json(asked) === json([[b[0], b[1]]]));
  check("the page's generator: a cell with a recipe (null here) replays", planAt(gen, "underworld", a[0], a[1]) === null);
  setUnderworldDesigns(gen, {[`${b[0]},${b[1]}`]: null}); // the design worker's answer comes
  check("the page's generator: after the answer the same question works (the failed asks left no memo behind)", planAt(gen, "underworld", b[0], b[1]) === null);
  { // the table reaches the big-structure sites and the column paths, which run on the generator inside the wrapper createTerrain returns (tardis withInteriors = Object.create)
    const gen2 = createTerrain(SEED, ERA);
    const [c, d] = zoned.map(([ix, iz]) => [ix, iz]), siteAt = ([ix, iz]) => gen2.vast.siteAt("underworldcoaster", ix * UNDERWORLD.cell + 10, iz * UNDERWORLD.cell + 10);
    neverDesignHere(gen2, () => {});
    setUnderworldDesigns(gen2, {[`${c[0]},${c[1]}`]: null});
    const t1 = performance.now(); let first = "returns"; try { siteAt(c); } catch (e) { first = e.message; }
    check("vast.siteAt of a cell with a recipe replays it (it did not see the table before, and designed the cell for 30 s)", first === "returns" && performance.now() - t1 < 2000, `${Math.round(performance.now() - t1)} ms ${first.slice(0, 60)}`);
    let second = "returns"; try { siteAt(d); } catch (e) { second = e.message; }
    check("vast.siteAt of a cell without a recipe throws, naming the cell", second.includes(`${d[0]},${d[1]}`) && second.includes("never designs"), second.slice(0, 80));
    { // a chunk worker's column (generateColumn runs on the generator inside the wrapper): in the zone of a cell with a recipe it uses the table; in a zone without one it asks the table (a generator that never designs throws, where before the fix it designed the cell for 30 s)
      const gen3 = createTerrain(SEED, ERA), zoneOf = ([ix, iz]) => underworldZoneAt(gen3, ix, iz).rect, columnIn = z => [Math.floor((z[0] + z[2]) / 32), Math.floor((z[1] + z[3]) / 32)];
      neverDesignHere(gen3, () => {});
      setUnderworldDesigns(gen3, {[`${c[0]},${c[1]}`]: null});
      gen3.generateColumn(...columnIn(zoneOf(c)), []);
      check("a column inside a zone whose recipe the table holds is generated, and no cell designed in place", takeDesignedHere() === null);
      let threw = ""; try { gen3.generateColumn(...columnIn(zoneOf(d)), []); } catch (e) { threw = e.message; }
      check("a column inside a zone without a recipe, on a generator that never designs, throws naming the cell (the column path sees the table)", threw.includes(`${d[0]},${d[1]}`), threw.slice(0, 80));
    }
    check("rootOf: the end of a prototype chain", rootOf(gen2) !== gen2 && Object.getPrototypeOf(rootOf(gen2)) === Object.prototype && rootOf({}) !== null);
  }
  check("callerOf: skips this file and planAt's frames", callerOf("Error\n    at planUnderworldCoaster (coasters/plan.js:1:1)\n    at planAt (structures.js:113:5)\n    at siteAt (vast/index.js:120:20)") === "siteAt (vast/index.js:120:20)");
}

console.log(failed ? `${failed} check(s) failed` : "all checks pass");
process.exit(failed ? 1 : 0);
