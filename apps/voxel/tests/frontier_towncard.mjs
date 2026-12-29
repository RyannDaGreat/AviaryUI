// Town cards (src/game/frontier/world/towncard.js, digest.js): the pure helpers do what their docs say, and every town of the real v3 and v7 sims
// at the demo's year gets a sentence made only of facts the sim logged (no "undefined", towns it names are real towns, trade is counted from caravans).
// Run: node tests/frontier_towncard.mjs
import {iterations} from "../src/game/frontier/index.js";
import {DEMO} from "../src/game/frontier/world/age.js";
import {caravanOf, tradeFlows, bigEvents, starvedCount, digestOf} from "../src/game/frontier/world/digest.js";
import {townCard, townSentence, netTrade, tradeRows, projectWords, listWords, article, jobList, surplusAndShort} from "../src/game/frontier/world/towncard.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const towns = [{id: 0, name: "Coldfield"}, {id: 1, name: "Reedmere"}];
const trip = {kind: "caravan_arrived", day: 5, town: 1, text: "Ann Fry brought 12 fish from Coldfield to Reedmere and sold it for 40 coin (paid 30)", data: {good: "fish", qty: 12}};
check(same(caravanOf(trip, towns), {good: "fish", qty: 12, from: 0, to: 1}), "caravanOf reads the origin from the text and the destination from the event's town");
check(caravanOf({...trip, text: "x brought 1 fish from Nowhere to Reedmere"}, towns) === null, "caravanOf: an unknown origin is null, not a guess");
check(same(tradeFlows([trip], {day: 6, daysPerYear: 12, towns}).out[0].fish, {units: 12, to: {1: 12}}), "tradeFlows counts units out and where to");
check(Object.keys(tradeFlows([trip], {day: 6000, daysPerYear: 12, towns}).out).length === 0, "tradeFlows ignores trips older than the window");
check(bigEvents([{kind: "hazard", day: 5, town: 0, actors: [], text: "Fire", data: {hazard: "fire"}}], 0, {day: 6, daysPerYear: 12})[0].label === "a fire", "bigEvents labels a fire");
check(starvedCount([{kind: "died", day: 3, town: 0, data: {cause: "starved"}}], 0, {day: 4, daysPerYear: 12}) === 1, "starvedCount");
check(same(netTrade([{good: "grain", units: 10, towns: ["B"]}], [{good: "grain", units: 4, towns: ["C"]}, {good: "ore", units: 3, towns: ["C"]}]), {sells: [{good: "grain", units: 6, towns: ["B"]}], buys: [{good: "ore", units: 3, towns: ["C"]}]}), "netTrade nets a good carried both ways");
check(same(tradeRows({fish: {units: 9, to: {1: 6, 0: 3}}}, "to", towns), [{good: "fish", units: 9, towns: ["Reedmere", "Coldfield"]}]), "tradeRows names towns, biggest share first");
check(same(projectWords(["house", "fisher", "fisher", "mill", "granary"]), ["a house", "2 fisher's workshops", "a mill", "a granary"]), "projectWords counts and names");
check(listWords(["A", "B", "C"]) === "A, B and C" && listWords([]) === "" && article("outpost") === "an", "listWords, article");
check(same(jobList({farmer: 3, smith: 9}), [{job: "smith", n: 9}, {job: "farmer", n: 3}]), "jobList biggest first");
check(townSentence({stage: "town", pop: 84, kind: "fishing", sells: [{good: "fish", towns: ["Coldfield"]}], buys: [{good: "grain", towns: ["Reedmere"]}], plenty: [], short: []}) === "A fishing town of 84 that sells fish to Coldfield and buys grain from Reedmere.", "townSentence: the owner's example");
check(townSentence({stage: "camp", pop: 9, kind: null, sells: [], buys: [], plenty: [], short: ["grain"]}) === "A camp of 9 that is short of grain.", "townSentence: no trade, short of grain");
check(same(surplusAndShort({pop: 5, stock: {fish: 50, grain: 0}, price: {fish: 1, grain: 9}}, [{pop: 5, price: {fish: 3, grain: 3}}, {pop: 5, price: {fish: 1, grain: 9}}]), {plenty: ["fish"], short: ["grain"]}), "surplusAndShort");

for (const id of ["v3", "v7"]) {
  const sim = iterations[id].create(DEMO.seed);
  sim.step(DEMO.years * 12);
  const snap = sim.snapshot(), events = sim.events(0).map((e, index) => ({...e, index})), digest = digestOf(events, snap), names = new Set(snap.towns.map(t => t.name));
  for (const t of snap.towns.filter(x => x.alive !== false && x.pop > 0)) {
    const c = townCard(t, snap, digest);
    const named = [...c.sells, ...c.buys].flatMap(r => r.towns);
    check(!/undefined|NaN|\[object/.test(c.sentence) && c.sentence.includes(String(t.pop)) && named.every(n => names.has(n)) && !named.includes(t.name), `${id} ${t.name}: ${c.sentence}`);
  }
  check(snap.towns.some(t => townCard(t, snap, digest).sells.length > 0), `${id}: some town sells by caravan (the digest found trips)`);
}
console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
