// The astronaut crews of the visiting ships without a browser: plans (routes, goods, reasons, crews), ranks and pay, the card lines, the ledger in the
// world's memory, and the doctest examples of the pure functions.
// Run: node tests/crew.mjs     Exit code 1 when a check fails.
import {PLACES, PLACE_IDS, REASONS, ROLES, CREW_SIZE, visitPlan, rosterOf, haulLine, nextLine, listWords, pickOther} from "../src/game/space/crew/plan.js";
import {TIERS, QUIPS, tierOf, nextTier, payFor, cardOf, quip, Ledger, PAY} from "../src/game/space/crew/wealth.js";
import {Memory} from "../src/game/alive/memory.js";
import {ITEM} from "../src/game/items.js";
import {outSteps, folkSteps, arrivalSteps, boardSteps, SPOTS, PACE} from "../src/game/space/crew/errands.js";
import {localToWorld, worldToLocal, whereAt, nominal, locate} from "../src/game/space/crew/visit.js";
import {poseOf} from "../src/game/space/crew/walk.js";
import {hutCells, doorToward, hutFloor, buildHut, HUT_SLOTS} from "../src/game/space/crew/hut.js";
import {ID} from "../src/game/blocks.js";

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };

/* ---------- the places ---------- */
check("every place has goods, reasons, a sample and a want", PLACE_IDS.every(id => { const p = PLACES[id]; return p.goods.length && p.reasons.length && p.sample && p.wants && p.word; }));
check("every reason is one of the four", PLACE_IDS.every(id => PLACES[id].reasons.every(r => REASONS.includes(r))));
check("every reason has a role list", REASONS.every(r => ROLES[r]?.length >= CREW_SIZE[1]));
const missing = PLACE_IDS.flatMap(id => PLACES[id].goods).filter(g => g.item && ITEM[g.item] === undefined).map(g => g.item);
check("every good with an item names an item the game has", missing.length === 0, missing.join(" "));
check("a good without an item has no price", PLACE_IDS.every(id => PLACES[id].goods.every(g => g.item ? g.price > 0 && g.lot > 0 : g.price === 0)));

/* ---------- plans ---------- */
const seen = {from: new Set(), to: new Set(), reason: new Set(), crew: new Set()};
let passengers = 0, N = 400;
for (let n = 0; n < N; n++) {
  const p = visitPlan("home", "-112,-11", n), q = visitPlan("home", "-112,-11", n);
  if (JSON.stringify(p) !== JSON.stringify(q)) check("a plan is the same every time", false, String(n));
  if (p.from.id === p.to.id) check("a ship goes on to another place", false, String(n));
  if (!p.from.reasons.includes(p.reason)) check("the reason belongs to the place", false, `${n} ${p.from.id} ${p.reason}`);
  if (p.crew.length < CREW_SIZE[0] || p.crew.length > CREW_SIZE[1] || new Set(p.crew).size !== p.crew.length) check("a crew has 2 or 3 different gnomes", false, String(n));
  if (p.roles.length !== p.crew.length) check("a role for each astronaut", false, String(n));
  if (p.reason !== "research" && p.goods.length < 1) check("a hauling trip carries goods", false, String(n));
  seen.from.add(p.from.id); seen.to.add(p.to.id); seen.reason.add(p.reason); p.crew.forEach(c => seen.crew.add(c));
  if (p.passenger) passengers++;
}
check("all six places appear as origin and as next stop", seen.from.size === 6 && seen.to.size === 6, `${seen.from.size} ${seen.to.size}`);
check("all four reasons appear", seen.reason.size === 4, [...seen.reason].join(","));
check("the crews are drawn from the roster of four", seen.crew.size === 4 && rosterOf("home", "-112,-11").every(n => seen.crew.has(n)), [...seen.crew].join(","));
check("about two landings in five take a passenger", passengers > N * 0.3 && passengers < N * 0.5, `${passengers}/${N}`);
check("another pad has another roster", rosterOf("home", "-112,-11").join() !== rosterOf("home", "300,40").join());
check("another world has other plans", JSON.stringify(visitPlan("a", "0,0", 3)) !== JSON.stringify(visitPlan("b", "0,0", 3)) || JSON.stringify(visitPlan("a", "0,0", 4)) !== JSON.stringify(visitPlan("b", "0,0", 4)));

/* ---------- lines ---------- */
check("the lines read in plain words", haulLine({from: PLACES.moon, reason: "trade", goods: [PLACES.moon.goods[0]]}) === "Hauling moon cheese from the Moon to the market");
check("the lines of every reason", REASONS.every(r => haulLine({from: PLACES.frost, reason: r, goods: PLACES.frost.goods}).length > 20));
check("the next stop line", nextLine({to: PLACES.garden}) === "Next stop: the Garden Cube, with iron tools and rope");
check("listWords", listWords([]) === "" && listWords(["a"]) === "a" && listWords(["a", "b"]) === "a and b" && listWords(["a", "b", "c"]) === "a, b and c");
check("pickOther never takes a taken one", [0, 1, 2, 3, 4, 5].every(h => pickOther(["a", "b", "c"], h, ["b"]) !== "b"));
const words = ["delve", "tapestry", "testament", "seamless", "elevate", "leverage", "robust", "unleash", "realm", "vibrant", "showcase", "curated", "breathtaking", "immersive"];
const everyLine = [...PLACE_IDS.flatMap(id => [PLACES[id].word, PLACES[id].sample, PLACES[id].wants, ...PLACES[id].goods.map(g => g.name)]), ...QUIPS];
check("no AI-sounding words in the lines", everyLine.every(l => !words.some(w => l.toLowerCase().includes(w))));

/* ---------- ranks and pay ---------- */
check("ranks: cadet, pilot, captain, tycoon at 0, 2, 4, 8 trips", [0, 1, 2, 3, 4, 7, 8, 99].map(t => tierOf(t).title).join() === "cadet,cadet,pilot,pilot,captain,captain,tycoon,tycoon");
check("the next rank counts down and ends at the top", nextTier(0).trips === 2 && nextTier(7).trips === 1 && nextTier(8) === null);
check("only captains and tycoons have a pet and a hut", TIERS.every(t => !!t.pet === (t.trips >= 4) && !!t.hut === (t.trips >= 4)));
check("pay stays in the reason's range at rank 0", REASONS.every(r => payFor(r, {trips: 0, savings: 0}, 0) === PAY[r][0] && payFor(r, {trips: 0, savings: 0}, 0.999) === PAY[r][1]));
check("pay rises with rank", payFor("trade", {trips: 4, savings: 0}, 0.5) > payFor("trade", {trips: 0, savings: 0}, 0.5));
check("a tycoon earns interest", payFor("trade", {trips: 8, savings: 100}, 0) - payFor("trade", {trips: 8, savings: 0}, 0) === 10);
check("pay is at least one coin", payFor("research", {trips: 0, savings: 0}, 0) >= 1);

/* ---------- cards ---------- */
const card = cardOf({name: "Pip", role: "hauler", rec: {trips: 1, savings: 12}, doing: "unloading crates at the stall", haul: haulLine(visitPlan("home", "0,0", 0)), next: nextLine(visitPlan("home", "0,0", 0))});
check("the card names the gnome and rank, and says Savings in coins", card.title === "Pip, cadet" && card.lines.includes("Savings: 12 coins"), JSON.stringify(card));
check("one coin is singular", cardOf({name: "Pip", role: "hauler", rec: {trips: 0, savings: 1}, doing: "x", haul: "y", next: "z"}).lines.includes("Savings: 1 coin"));
check("a tycoon's card has a quip instead of a next rank", QUIPS.includes(cardOf({name: "Pip", role: "hauler", rec: {trips: 9, savings: 80}, doing: "x", haul: "y", next: "z"}).lines[4]) && QUIPS.includes(quip("Odo", 12)));

/* ---------- the ledger ---------- */
const memory = new Memory(null), ledger = new Ledger(memory, () => 3.5);
check("a new gnome has nothing", JSON.stringify(ledger.get("pad|Pip")) === JSON.stringify({trips: 0, savings: 0, hut: null}));
let r = ledger.pay("pad|Pip", "trade", 0);
check("a trip pays and is counted", r.paid === 4 && r.rec.trips === 1 && r.rec.savings === 4 && !r.rankUp, JSON.stringify(r));
r = ledger.pay("pad|Pip", "trade", 0);
check("the second trip raises the rank", r.rankUp && ledger.get("pad|Pip").trips === 2);
const again = new Memory(JSON.parse(JSON.stringify(memory.toJSON())));
check("the ledger survives the save", new Ledger(again, () => 4).get("pad|Pip").savings === ledger.get("pad|Pip").savings);
ledger.setHut("pad|Pip", [1, 2, 3]);
check("a hut is remembered and the trips stay", JSON.stringify(ledger.get("pad|Pip").hut) === "[1,2,3]" && ledger.get("pad|Pip").trips === 2);
check("another gnome is separate", ledger.get("pad|Nell").trips === 0);

/* ---------- errands, the clock and poses ---------- */
const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 1e-9);
check("every role has steps that start at the steps and end aboard", ROLES.trade && Object.values(ROLES).flat().every(role => { const st = outSteps(role); return st[0].go && st.at(-1).board && st.at(-1).go === SPOTS.inside; }));
check("a hauler makes 14 steps, a crate each trip", outSteps("hauler").length === 14 && outSteps("hauler").filter(s => s.take).length === 2);
check("a way back aboard is lane, foot, sill, door", boardSteps().map(s => s.why).join() === "lane,foot,sill,inside");
check("a waver waves for good, a passenger boards", folkSteps(0, false)[1].act === "wave" && folkSteps(0, false)[1].dur === Infinity && folkSteps(0, true).at(-1).passenger === true);
check("a returning traveller ends as a villager", arrivalSteps().at(-1).free === true);
check("local to world and back is the identity", [0, 0.7, Math.PI].every(h => near(worldToLocal({x: 5, z: -3}, h, localToWorld({x: 5, z: -3}, h, [2, 7])), [2, 7])));
check("heading 0 keeps the axes", near(localToWorld({x: 10, z: 20}, 0, [1, 2]), [11, 22]));
check("whereAt is the door before any walk", whereAt([{act: "wave"}], 0) === SPOTS.inside && whereAt([{go: [1, 1]}, {act: "wave"}], 1)[0] === 1);
check("an act takes its time, a walk takes its distance", nominal({act: "wave", dur: 3}, [0, 0]) === 3 && Math.abs(nominal({go: [2.2 * PACE, 0]}, [0, 0]) - 1.5) < 1e-9);
check("locate finds the step by the clock and null when over", locate([{act: "a", dur: 2}, {act: "b", dur: 3}], 2.5).i === 1 && locate([{act: "a", dur: 2}], 5) === null);
check("a full errand is over after its summed time and not before", (() => { const st = outSteps("trader"); let t = 0; for (let i = 0; i < st.length; i++) t += nominal(st[i], whereAt(st, i)); return locate(st, t - 0.01) !== null && locate(st, t + 0.01) === null; })());
check("wave raises the arm, a walk has no pose, a crate keeps the arms forward", poseOf("wave", 0, false).armR === -2.6 && poseOf("walk", 0, false) === null && poseOf("idle", 0, true).armL !== undefined);

/* ---------- the hut ---------- */
const flat = level => { const cells = new Map(); return {cells, getBlock: (x, y, z) => cells.get(`${x},${y},${z}`) ?? (y <= level ? ID.stone : 0), setBlock(x, y, z, id) { cells.set(`${x},${y},${z}`, id); return 0; }}; };
const pad = {x: 100, y: 10, z: 100};
check("a hut is a 3x3x3 cube of planks with a door and a lantern", hutCells("n").length === 27 && hutCells("n").filter(c => c[3] === "oak_planks").length === 23 && hutCells("n").some(c => c[3] === "lantern"));
check("the door faces the pad", doorToward([0, 0], [10, 2]) === "e" && doorToward([0, 0], [1, -9]) === "n");
check("a hut fits on level ground and not on a slope", hutFloor(flat(10), 50, 50, 10) === 11 && (() => { const w = flat(10); w.cells.set("51,10,50", 0); return hutFloor(w, 50, 50, 10) === null; })());
check("a hut does not fit with something in the way", (() => { const w = flat(10); w.cells.set("50,12,50", ID.stone); return hutFloor(w, 50, 50, 10) === null; })());
const w1 = flat(10), at = buildHut(w1, pad, 0, 0);
check("a hut is built in the first slot: walls, roof, an open door, a lantern", !!at && w1.cells.size === 27 && w1.cells.get(`${at[0]},${at[1]},${at[2]}`) === ID.lantern && [...w1.cells.values()].filter(v => v === ID.oak_planks).length === 23, JSON.stringify(at));
check("the second hut takes another slot", (() => { const w = flat(10), a = buildHut(w, pad, 0, 0), b = buildHut(w, pad, 0, 0); return a && b && (a[0] !== b[0] || a[2] !== b[2]) && HUT_SLOTS.length >= 2; })());
check("no hut where the ground is not loaded", buildHut({getBlock: () => 0, setBlock: () => -1}, pad, 0, 0) === null);

console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
