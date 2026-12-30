// Frontier meals: the eating place of every home (table, seats, hearth, larder) is laid out on open floor.
import {PLANS} from "../src/game/frontier/world/plan.js";
import {SIM_CHOICES} from "../src/game/frontier/world/age.js";
import {lotDesign} from "../src/game/frontier/world/homepaint.js";
import {hallLayout, facingTo} from "../src/game/frontier/world/meals/hall.js";
import {routeOver} from "../src/game/frontier/world/meals/grid.js";
import {mealKind, MEAL_KINDS} from "../src/game/frontier/world/meals/choice.js";
import {portionAt, biteBetween} from "../src/game/frontier/world/meals/mealpose.js";
import {homeSite} from "../src/game/frontier/world/meals/homesite.js";
import {mealRound, queueOf, arrivalOrder, bitesOf, MEAL_S} from "../src/game/frontier/world/meals/script.js";
import {roundTimeline, roundAt} from "../src/game/frontier/world/rounds.js";
import {LEGS} from "../src/game/frontier/world/schedule.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log((ok ? "ok   " : "FAIL ") + name + (detail ? " (" + detail + ")" : "")); if (!ok) failed++; };

const cellOf = (i) => i.u + "," + i.v;
let houses = 0, thrown = 0, seatsShort = 0, seatsOnFurniture = 0, seatless = 0, hearthless = 0, unreachable = 0, tableless = 0;
for (const id of SIM_CHOICES) for (const town of PLANS[id].towns) for (const lot of town.lots.filter(l => l.kind === "house")) {
  houses++;
  let d;
  try { d = lotDesign(lot); } catch (e) { thrown++; console.log("thrown", id, town.name, e.message); continue; }
  const n = lot.home?.people.length ?? 0;
  const hall = d.hall;
  if (d.seats < n) seatsShort++;
  if (n > 0 && d.seats === 0) seatless++;
  if (!hall.hearth) hearthless++;
  const solid = new Set(d.items.filter(i => i.t === "furn" && i.v <= d.hallRows && !hall.seats.some(s => s.u === i.u && s.v === i.v)).map(cellOf));
  const seatCells = hall.seats.map(s => s.u + "," + s.v);
  if (seatCells.some(c => solid.has(c))) seatsOnFurniture++;
  if (hall.seats.length && !hall.tableKey) tableless++;
  const open = (c) => !solid.has(c.join(","));
  const iw = d.W - 2, lane = [d.doorU, 1], inRoom = (u, v) => u >= 1 && u <= iw && v >= 1 && v <= d.hallRows;
  for (const s of hall.seats) if (!routeOver((u, v) => inRoom(u, v) && (open([u, v]) || seatCells.includes(u + "," + v)), lane, [s.u, s.v])) unreachable++;
}
check("every house lot lays out a hall without throwing", thrown === 0, houses + " houses");
check("no seat stands on other furniture", seatsOnFurniture === 0);
check("every seat can be walked to from the door", unreachable === 0);
check("a table always comes with its seats", tableless === 0);
check("every hall has a hearth", hearthless === 0);
console.log("note: " + seatsShort + " of " + houses + " houses seat fewer than their household; " + seatless + " seat nobody (overflow eats from the hand)");

const spec = {iw: 7, rows: 3, doorU: 3, doorways: [], people: 4, tier: 1};
const a = hallLayout(spec), b = hallLayout({...spec});
check("the same spec gives the same hall", a === b || JSON.stringify(a) === JSON.stringify(b));
check("a family of four in a 7 wide, 3 deep hall gets four seats", a.seats.length === 4, a.seats.length + " seats");
check("facingTo turns toward the neighbour", facingTo([2, 2], [3, 2]) === 1 && facingTo([2, 2], [2, 1]) === 0, "");


// where a meal is eaten: the pure choice, in the order the reasons are stated
{
  const base = {dish: "plate_bread", hasHouse: true, hasSeat: true};
  check("meal place: a house with a seat and time -> at the table", mealKind(base).kind === "table");
  check("meal place: no food in store -> hungry, whatever the house", mealKind({...base, dish: null}).kind === "hungry");
  check("meal place: no house -> no table (bare)", mealKind({...base, hasHouse: false}).kind === "bare");
  check("meal place: no seat left at the table -> a bite from the hand", mealKind({...base, hasSeat: false}).kind === "hand");
  check("meal place: work keeps them out through the break and they have a pack -> a picnic", mealKind({...base, packed: true}).kind === "picnic");
  check("meal place: no pack and no time argument: nobody is sent to the hand for being late", mealKind(base).kind === "table");
  check("meal place: every kind states a reason", Object.values(MEAL_KINDS).every(k => k.why.length > 10 && k.doing.length > 5));
}
// the dish is eaten down bite by bite, and the bite sound falls on the mouth contact
check("dish: full, half after two bites, empty at the end", portionAt(0, 4) === 1 && portionAt(MEAL_S.bite * 2 + 0.5, 4) === 0.5 && portionAt(MEAL_S.bite * 4, 4) === 0);
check("dish: one bite sound per bite", Array.from({length: 4 * 24}, (_, i) => biteBetween(i * 0.1, i * 0.1 + 0.1, 4)).filter(Boolean).length === 4);

check("larder: one at a time, in the order they get there", JSON.stringify(queueOf([0, 0, 20], 9)) === JSON.stringify({slot: [9, 11.4, 20], place: [0, 1, 2]}) && JSON.stringify(queueOf([30, 5], 9).place) === "[1,0]");

// every house, every seat: the meal fits the leg, and nobody walks through furniture
{
  const SAMPLE = 0.1, LEG_SECONDS = Math.min(...LEGS.filter(l => ["breakfast", "lunch", "supper"].includes(l.name)).map(l => (l.to - l.from) * 720));
  let rounds = 0, inside = 0, longest = 0;
  for (const id of SIM_CHOICES) for (const town of PLANS[id].towns) for (const lot of town.lots.filter(l => l.kind === "house")) {
    const site = homeSite(lot), n = site.seats.length, d = site.design, blocked = site.hall.blocked, seatCells = new Set(site.seats.map(s => s.cell.join(",")));
    for (let k = 0; k < n; k++) for (const fromBed of [false, true]) {
      const seatIx = arrivalOrder(site)[k], from = fromBed ? site.lane : [site.out[0] + (site.out[0] - site.door[0]) * 3, site.out[1] + (site.out[1] - site.door[1]) * 3], pathOf = (a, b) => [b];
      const round = mealRound({site, seatIx, order: k, cooks: k === 0, cooked: true, bites: bitesOf(k + 1), people: n, arrivals: Array(n).fill(0), from, fromBed, end: site.out, pathOf}), tl = roundTimeline(round, from, pathOf);
      const total = tl.segs.reduce((t, s) => t + s.seconds, 0);
      rounds++; longest = Math.max(longest, total);
      for (let t = 0; t <= total; t += SAMPLE) {
        const r = roundAt(tl, t), c = site.cellAt([r.x, r.z]), phase = r.step?.meal?.phase, seated = ["sit_down", "set_down", "eat", "linger", "pick_up", "stand_up"].includes(phase);
        const hall = c[0] >= 1 && c[0] <= d.W - 2 && c[1] >= 1 && c[1] <= d.hallRows;
        if (hall && blocked.has(c.join(",")) && !(seatCells.has(c.join(",")) && (seated || r.moving))) inside++;
      }
    }
  }
  check("meal rounds: nobody stands in furniture", inside === 0, `${rounds} rounds`);
  console.log(`note: the longest meal round from the larder is ${longest.toFixed(1)} s against a meal leg of ${LEG_SECONDS.toFixed(1)} s; no meal is cut to fit its leg (life.js lagOf holds the next leg back)`);
}

if (failed) { console.log(failed + " meal checks failed"); process.exit(1); }
console.log("all frontier meals checks pass");
