// Measures what a Frontier sim changes between demo years +0, +5, +20, +50 (the demo opens after a 100 year pre-sim): people by age group,
// lots (houses, ruins, workshops, fields), wall, events. The "does anything happen" baseline for the demo's picture (world/live.js draws the lots).
// Usage: node tests/frontier/change.mjs <sim id> [seed]   (prints one JSON line per checkpoint)
import {iterations} from "../../src/game/frontier/index.js";
import {worldPlan} from "../../src/game/frontier/world/layout.js";

const [SIM, SEED = "frontier-6"] = process.argv.slice(2);
if (!iterations[SIM]) throw new Error(`usage: node tests/frontier/change.mjs <${Object.keys(iterations).join("|")}> [seed]`);
const PRESIM_YEARS = 100, CHECKPOINTS = [0, 5, 20, 50];
/** Age groups the owner can tell apart on the street (the demo draws only child <14, adult, elder >= 60 today). */
const GROUPS = [["baby", 0, 3], ["child", 3, 14], ["youth", 14, 18], ["adult", 18, 60], ["old", 60, 999]];
const groupOf = age => GROUPS.find(([, a, b]) => age >= a && age < b)[0];
const DRAWN = age => (age < 14 ? "child" : age >= 60 ? "elder" : "adult"); // life.js show()

const sim = iterations[SIM].create(SEED), dpy = sim.snapshot().daysPerYear;
for (let y = 0; y < PRESIM_YEARS; y++) sim.step(dpy);
const kindCounts = lots => { const o = {}; for (const l of lots) { const k = l.kind.split(":")[0] + (l.kind.startsWith("workplace:farmer") ? ":farmer" : ""); o[k] = (o[k] ?? 0) + 1; } return o; };
const frame = () => {
  const snap = sim.snapshot(), plan = worldPlan(snap), out = {year: Math.floor(snap.day / dpy), towns: {}};
  for (const t of snap.towns.filter(t => t.alive !== false && t.pop > 0)) {
    const people = sim.people(t.id), groups = {}, drawn = {};
    for (const p of people) { groups[groupOf(p.age)] = (groups[groupOf(p.age)] ?? 0) + 1; drawn[DRAWN(p.age)] = (drawn[DRAWN(p.age)] ?? 0) + 1; }
    const lots = plan.towns.find(x => x.id === t.id)?.lots ?? [];
    out.towns[t.name] = {pop: t.pop, groups, drawn, stage: t.stage, lots: kindCounts(lots), lotCount: lots.length, fields: lots.filter(l => l.kind === "workplace:farmer").length,
      ids: people.map(p => p.id), lotSig: lots.map(l => l.kind).join("|"), wall: t.buildings?.rings ?? null, underway: t.buildings?.underway?.length ?? 0};
  }
  out.towns_total = Object.keys(out.towns).length; out.people = snap.people;
  return out;
};
let prev = null, prevEvents = sim.eventCount(), done = 0;
for (const cp of CHECKPOINTS) {
  if (cp > done) for (let y = done; y < cp; y++) sim.step(dpy);
  done = cp;
  const f = frame(), evs = sim.events(prevEvents), kinds = {};
  for (const e of evs) kinds[e.kind] = (kinds[e.kind] ?? 0) + 1;
  prevEvents = sim.eventCount();
  const summary = {sim: SIM, demoYear: cp, simYear: f.year, towns: f.towns_total, people: f.people.alive, births: f.people.births, deaths: f.people.deaths, eventsSincePrevious: kinds, perTown: {}};
  for (const [name, t] of Object.entries(f.towns)) {
    const was = prev?.towns[name];
    const changedLots = was ? t.lotSig.split("|").filter((k, i) => k !== was.lotSig.split("|")[i]).length : 0;
    const sameFaces = was ? t.ids.filter(i => was.ids.includes(i)).length : t.ids.length;
    summary.perTown[name] = {pop: t.pop, groups: t.groups, drawnClasses: t.drawn, stage: t.stage, lots: t.lots, fields: t.fields, wall: t.wall, underway: t.underway,
      lotsChangedKindSincePrev: changedLots, residentsAlsoThereAtPrev: was ? sameFaces : null};
  }
  console.log(JSON.stringify(summary));
  prev = f;
}
