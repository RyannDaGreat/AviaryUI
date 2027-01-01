// The click card, labels and camera follow maths (src/game/frontier/world/peoplecard.js, follow.js): the pure helpers do what their docs say, and every schedule word a resident
// can have gets words, on every person of the real v7 sim (no "undefined", the town's name where a sentence names it).
// Run: node tests/frontier_people.mjs
import {iterations} from "../src/game/frontier/index.js";
import {DEMO} from "../src/game/frontier/world/age.js";
import {describeDoing, personCard, labelOf} from "../src/game/frontier/world/peoplecard.js";
import {orbitOffset, turnToward} from "../src/game/frontier/world/follow.js";
import {LEGS, whereIn, placesOf} from "../src/game/frontier/world/schedule.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const town = {name: "Swanstrand", stock: {fish: 40.2}, price: {fish: 1.5}};
check(same(describeDoing("works", {job: "fisher"}, town), {now: "is fishing", why: "makes fish for Swanstrand: 40 in store at 1.50 coin", going: null}), "describeDoing: a fisher at work says what the town has of their good");
check(same(describeDoing("is walking", {job: "baker"}, {name: "A", stock: {}, price: {}}, "is selling at the stall"), {now: "is walking", why: null, going: "the market stall"}), "describeDoing: a walker says where to");
check(same(describeDoing("is walking", {job: "miner"}, {name: "A", stock: {}, price: {}}, "is having a picnic with workmates"), {now: "is walking", why: null, going: "the picnic"}), "describeDoing: a walk to the workmates' picnic reads 'heading to the picnic' (browser run: it read 'heading to is having a picnic with workmates')");
check(describeDoing("is selling at the stall", {job: "fisher"}, town).now === "sells fish at the market stall", "describeDoing: a seller");
check(same(describeDoing("is selling at the stall", {job: "farmer", forSale: {good: "grain", units: 12}}, {name: "A", stock: {grain: 180679}, price: {grain: 0.093}}), {now: "sells grain at the market stall", why: "has 12 grain listed, 11 for a copper at the going price", going: null}), "describeDoing: a seller says what THEY have listed and the lot, never the town stock");
check(describeDoing("is selling at the stall", {job: "farmer"}, {name: "A", stock: {grain: 5}, price: {grain: 1}}).why === null, "describeDoing: a seller with nothing listed says no store line");
check(personCard({id: 1, name: "Ann Fry", job: "smith", age: 34}, {name: "Coldfield", stock: {tools: 5}, price: {tools: 4}}, "works", null).who === "Ann Fry, 34, a smith of Coldfield", "personCard: who");
check(personCard({id: 2, name: "Kid", job: "idle", age: 6}, {name: "C", stock: {}, price: {}}, "is playing", null).who === "Kid, 6, a child of C", "personCard: a child");
check(same(labelOf({job: "smith"}, "works"), {job: "smith", text: "at the forge"}), "labelOf: smith");
check(orbitOffset(0, 0, 4).map(v => Math.abs(v) < 1e-9 ? 0 : v).join() === "0,0,-4" && Math.abs(orbitOffset(0, Math.PI / 2, 4)[1] - 4) < 1e-9, "orbitOffset");
check(Math.abs(turnToward(0, Math.PI / 2, 0.5) - Math.PI / 4) < 1e-9 && Math.abs(turnToward(3, -3, 0.5) - 3.1415926535897913) < 1e-6, "turnToward takes the short way round");

const sim = iterations.v7.create(DEMO.seed);
sim.step(DEMO.years * 12);
const snap = sim.snapshot();
let cards = 0, bad = 0;
for (const t of snap.towns.filter(x => x.alive !== false && x.pop > 0)) {
  const people = sim.people(t.id);
  for (const person of people) {
    const places = placesOf({...t, lots: [], plan: null}, person, people);
    for (const leg of LEGS) {
      const doing = whereIn(places, leg.name, person.away).doing, c = personCard(person, t, doing, "works");
      cards++;
      if (/undefined|NaN|\[object/.test(JSON.stringify(c))) { bad++; if (bad < 4) console.log("bad card", JSON.stringify(c)); }
    }
  }
}
check(cards > 0 && bad === 0, `v7: ${cards} cards (every resident at every leg of the day), ${bad} with broken text`);
console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
