// How much traffic a Frontier sim really makes: trips between towns per year, how long they take, how many people are on a road at any moment.
// Not a pass/fail test: it prints one JSON line. Run: node tests/frontier_traffic.mjs [sim=v7] [seed=frontier-6] [years=10] [presimYears=100]
// Found in 2026-12-29: the sim makes 21 to 54 trips a year (4 to 5 days each) and has 1 to 2 caravans per road at any moment; the demo drew about 1/30 of them (see roads1 report).
import {iterations} from "../src/game/frontier/index.js";

const [, , simId = "v7", seed = "frontier-6", years = "10", presim = "100"] = process.argv;
const DAYS_PER_YEAR = 12, FESTIVAL_FAMILY_AWAY = -2; // sim: `away === -2` is a family travelling to a festival
const sim = iterations[simId].create(seed), w = sim.world;
for (let y = 0; y < +presim; y++) sim.step(DAYS_PER_YEAR);

/** Pure function. Mean of a list, 2 decimals (0 for an empty list). @example mean([1, 2]) // 1.5 */
const mean = a => (a.length ? +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(2) : 0);

const firstEvent = sim.eventCount(), seen = new Map();
let onRoadSum = 0, onRoadMax = 0, familyDays = 0, escorted = 0, loaded = 0;
const totalDays = +years * DAYS_PER_YEAR;
for (let d = 0; d < totalDays; d++) {
  sim.step(1);
  for (const c of w.caravans) if (!seen.has(c.id)) { seen.set(c.id, c); if (c.q > 0) loaded++; if ((c.escort ?? -1) >= 0) escorted++; }
  const families = w.living.filter(n => n.alive && n.away === FESTIVAL_FAMILY_AWAY).length, onRoad = w.caravans.length + families;
  onRoadSum += onRoad; onRoadMax = Math.max(onRoadMax, onRoad); familyDays += families;
}
const kinds = {};
for (const e of sim.events(firstEvent)) kinds[e.kind] = (kinds[e.kind] || 0) + 1;
const trips = [...seen.values()], snap = sim.snapshot();
console.log(JSON.stringify({sim: simId, seed, towns: snap.towns.filter(t => t.alive !== false).length, roads: snap.edges.length, tripsPerYear: +(trips.length / +years).toFixed(1), loadedPerYear: +(loaded / +years).toFixed(1),
  escortedPerYear: +(escorted / +years).toFixed(2), tripDaysMean: mean(trips.filter(c => c.left !== undefined).map(c => c.arrive - c.left)), onRoadMean: +(onRoadSum / totalDays).toFixed(2), onRoadMax,
  familyDaysPerYear: +(familyDays / +years).toFixed(1), movedPerYear: +((kinds.moved || 0) / +years).toFixed(1), raidsPerYear: +((kinds.raid || 0) / +years).toFixed(2)}));
