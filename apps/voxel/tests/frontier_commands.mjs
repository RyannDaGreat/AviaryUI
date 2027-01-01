// Every command the Frontier demo can send with sim.command(...), sent to every sim the demo offers (age.js SIM_CHOICES) on a small world.
// Each must be accepted, or throw the documented error for invalid input (never a TypeError or a silent no-op); the sims that do not list a command in
// `capabilities` must refuse it loudly. Then the snapshot still hashes and the sim steps on. Run: node tests/frontier_commands.mjs
import fs from "node:fs";
import {iterations} from "../src/game/frontier/index.js";
import {SIM_CHOICES} from "../src/game/frontier/world/age.js";
import {capabilityReason} from "../src/game/frontier/world/godtools.js";
import {ID, G, Q} from "../src/game/frontier/v9/data.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

const SEED = "frontier-commands", TOWNS = 3, WARMUP_YEARS = 8, EXTRA_YEARS = 3, QUARTER = 0.25, MEND_DAYS = 480, MISSING_ID = 999999, WORLD_DIR = new URL("../src/game/frontier/world/", import.meta.url);
/** Every command kind the demo sends (found in world/*.js, see the source scan below): what each sim must do with it is tested in `sendAll`. */
const SWITCHED_COMMANDS = ["pack_up", "shop_open", "stall_deal", "shop_close", "stall_put", "stall_take", "take_back"]; // v9 only, behind the switches packs (pack_up) and stallSync + packs (the other three): refused as unknown while the switches are off, round trip with them on (the switched block below)
const SIM_COMMANDS = ["walked", "stall_open", "stall_close", "tab_owes", "tab_ask", ...SWITCHED_COMMANDS]; // tab_owes and tab_ask: v9 queries behind the tabs switch / the tab_ask capability, tested in frontier_tabsell.mjs and frontier_errand.mjs E6; // stall_open and stall_close: v9 only, behind the stallSync switch, tested in frontier_stallsync.mjs; commands the sim takes that the demo may or may not send yet (paths: the world layer sends "walked" once a month): covered below, and the source scan lets the demo send them
const PACK_QUERIES = ["crate_stock", "estate_of", "wants_of"]; // v9 queries behind the switch packs (crate_stock, estate_of: the pack desk's household crates and estates, kernel13) and wantsHeld (wants_of, shopsync.js): checked in the switched block below
SIM_COMMANDS.push(...PACK_QUERIES);
SIM_COMMANDS.push("tab_settle"); // v9 behind the tabs switch: a whole-copper settlement between households; its round trip is tested in frontier_tabs (TB1, TB4) and frontier_tabbuy (B3)
const DEMO_COMMANDS = ["player_trade", "player_pay", "player_fill_bounty", "player_clear_camp", "hazard", "damage_road", "damage_building", "sicken"];
const HAZARD_KINDS = ["tornado", "storm"];

/** Query. The error text of a command that throws, or null when it is accepted. */
const refusal = (sim, cmd) => { try { sim.command(cmd); return null; } catch (e) { return String(e.message); } };

/** Command. Sends the demo's commands to one sim and checks each answer. */
function sendAll(id, sim) {
  const snap = sim.snapshot(), caps = sim.capabilities ?? [], town = snap.towns.find(t => t.alive !== false);
  const stocked = Object.entries(town.stock).sort((a, b) => b[1] - a[1])[0][0];
  const name = what => id + ": " + what;

  const bought = sim.command({kind: "player_trade", town: town.id, good: stocked, qty: 1, mode: "buy"});
  check(typeof bought === "object" && "units" in bought, name("player_trade buy is accepted and says what moved"));
  check(typeof sim.command({kind: "player_trade", town: town.id, good: stocked, qty: 1, mode: "sell"}) === "object", name("player_trade sell is accepted"));
  check(/unknown good/.test(refusal(sim, {kind: "player_trade", town: town.id, good: "nonsense", qty: 1, mode: "buy"})), name("player_trade of an unknown good throws"));
  check(typeof sim.command({kind: "player_pay", town: town.id, coin: 1, why: "test"}) === "number", name("player_pay is accepted and says what was paid"));

  const bounty = snap.towns.flatMap(t => t.bounties.map(b => ({town: t.id, id: b.id})))[0];
  if (bounty) sim.command({kind: "player_fill_bounty", town: bounty.town, id: bounty.id});
  check(bounty ? refusal(sim, {kind: "player_fill_bounty", ...bounty}) !== null : true, name("player_fill_bounty: accepted once (" + (bounty ? "an open bounty" : "no open bounty to fill") + "), refused when filled"));
  check(/no open bounty/.test(refusal(sim, {kind: "player_fill_bounty", town: town.id, id: MISSING_ID})), name("player_fill_bounty with a missing bounty throws"));

  check(refusal(sim, {kind: "player_clear_camp", edge: 0}) === null, name("player_clear_camp is accepted (ok false when the road has no camp)"));
  check(/no edge/.test(refusal(sim, {kind: "player_clear_camp", edge: MISSING_ID})), name("player_clear_camp on a missing road throws"));

  const hazards = snap.towns.flatMap(t => HAZARD_KINDS.map(hazard => refusal(sim, {kind: "hazard", hazard, town: t.id})));
  check(hazards.some(r => r === null) && hazards.every(r => r === null || /cannot happen in/.test(r)), name("hazard: each town takes the hazard of its biome and refuses the other with the documented error"));

  const edge = snap.edges[0];
  check(typeof sim.command({kind: "damage_road", edge: edge.id, segments: [0]}) === "object", name("damage_road is accepted"));
  check(/no road/.test(refusal(sim, {kind: "damage_road", edge: MISSING_ID, segments: [0]})), name("damage_road on a missing road throws"));
  check(/no segment/.test(refusal(sim, {kind: "damage_road", edge: edge.id, segments: [MISSING_ID]})), name("damage_road on a missing stretch throws"));

  if (caps.includes("damage_building")) damageBuilding(id, sim);
  else {
    check(/unknown command/.test(refusal(sim, {kind: "damage_building", town: town.id, id: 1, lost: QUARTER})), name("damage_building: not listed in capabilities, refused as an unknown command"));
    check(snap.towns.every(t => !t.buildings?.list), name("damage_building: this sim lists no standing buildings, so the demo's mender never sends it"));
  }

  if (caps.includes("walked")) { // paths (v8 paths.js): the month's crossings of a town's cells; with the paths switch off it is accepted and ignored (false)
    check(sim.command({kind: "walked", town: town.id, crossings: [[1, 1, 5], [1, 2, 3, sim.people(town.id)[0].id, "workplace"]]}) === false, name("walked is accepted and ignored with the paths switch off (false)"));
    check(/does not exist/.test(refusal(sim, {kind: "walked", town: MISSING_ID, crossings: []})), name("walked in a missing town throws"));
    check(/count of 0 or more/.test(refusal(sim, {kind: "walked", town: town.id, crossings: [[1, 1, -1]]})), name("walked with a negative count throws"));
    check(/list of \[x, z, count\]/.test(refusal(sim, {kind: "walked", town: town.id})), name("walked with no crossings list throws"));
  } else check(/unknown command/.test(refusal(sim, {kind: "walked", town: town.id, crossings: []})), name("walked: not listed in capabilities, refused as an unknown command"));

  for (const kind of SWITCHED_COMMANDS) check(caps.includes(kind) || /unknown command|switch \w+ is off|no purse is open/.test(refusal(sim, {kind, town: town.id, person: sim.people(town.id)[0].id})), name(kind + ": not listed in capabilities (its switch is off), refused loudly (unknown command; v9: the switch named as off, or for shop_close with stallSync on and packs off, no purse is open)"));

  if (caps.includes("sicken")) {
    const person = sim.people(town.id)[0];
    check(refusal(sim, {kind: "sicken", person: person.id}) === null, name("sicken is accepted"));
  } else {
    check(capabilityReason(caps, "sicken", "illness") !== null, name("sicken: not listed in capabilities, so the Sneeze tool is off with a reason"));
    check(/unknown command/.test(refusal(sim, {kind: "sicken", person: 0})), name("sicken is refused loudly when sent anyway"));
  }
}

/** Command. damage_building on a sim that lists it: partial damage, adding up, mending, full loss, and every invalid input. */
function damageBuilding(id, sim) {
  const name = what => id + ": damage_building " + what;
  const find = () => sim.snapshot().towns.find(t => t.buildings.list.filter(b => b.kind === "house").length >= 2);
  const town = find(), [house, other] = town.buildings.list.filter(b => b.kind === "house");
  const now = () => sim.snapshot().towns[town.id].buildings, mine = () => now().list.find(b => b.id === house.id), mends = () => now().progress.filter(p => p.mend === house.id);
  const standing = now().houses;
  check(sim.command({kind: "damage_building", town: town.id, id: house.id, lost: QUARTER}) === true && now().houses === standing && mine().damage === QUARTER, name("a quarter lost: accepted, the house stands with damage 0.25"));
  check(mends().length === 1, name("queues one mend project for that house"));
  sim.command({kind: "damage_building", town: town.id, id: house.id, lost: QUARTER});
  check(mine().damage === 0.5 && mends().length === 1, name("damage adds up and replaces the mend project"));
  const copy = iterations[id].load(sim.save());
  check(copy.hash() === sim.hash(), name("a damaged world saves and loads to the same hash"));
  check(mends().every(p => p.stalled === null || typeof p.stalled === "string"), name("every project reports stalled as a string or null"));
  let days = 0; while (mends().length && days < MEND_DAYS) { sim.step(1); days++; }
  check(!mends().length && mine().damage === 0, name("builders mend it: project gone, damage back to 0 (" + days + " days)"));
  const before = now().houses; // the town may have built houses while the mend was done
  sim.command({kind: "damage_building", town: town.id, id: house.id, lost: 1});
  check(!mine() && now().houses === before - 1 && now().ruinedHouses > 0, name("a full loss ruins it: it leaves the standing list"));
  for (const bad of [{id: MISSING_ID, lost: QUARTER}, {id: house.id, lost: QUARTER}, {id: other.id, lost: 0}, {id: other.id, lost: -1}, {id: other.id, lost: NaN}]) {
    check(refusal(sim, {kind: "damage_building", town: town.id, ...bad}) !== null, name("with " + JSON.stringify(bad) + " throws"));
  }
  check(refusal(sim, {kind: "damage_building", town: MISSING_ID, id: other.id, lost: QUARTER}) !== null, name("in a missing town throws"));
  const venue = town.buildings.list.find(b => !["house", "workplace", "ring", town.buildings.venue].includes(b.kind));
  if (venue) check(/cannot damage/.test(refusal(sim, {kind: "damage_building", town: town.id, id: venue.id, lost: QUARTER})), name("of a " + venue.kind + " throws"));
  wallDamage(id, sim);
}

/** Command. damage_building on a town wall (a "ring" building): damage adds up, the mend project asks for stone, the zombie-night protection falls with it, the witness is named, the wall is never ruined. */
function wallDamage(id, sim) {
  const name = what => id + ": damage_building on the town wall " + what;
  const town = sim.snapshot().towns.find(t => t.alive !== false && t.buildings.list.some(b => b.kind === "ring"));
  if (!town) { check(true, name("skipped: no town of this small world has a wall ring yet")); return; }
  const ring = town.buildings.list.find(b => b.kind === "ring"), witness = sim.people(town.id)[0];
  const now = () => sim.snapshot().towns[town.id].buildings, mine = () => now().list.find(b => b.id === ring.id), mends = () => now().progress.filter(p => p.mend === ring.id);
  const protection = now().ringProtection, rings = now().rings;
  check(protection === rings, name("an unbroken wall protects as its " + rings + " ring(s) (snapshot ringProtection " + protection + ")"));
  const events = sim.eventCount();
  check(sim.command({kind: "damage_building", town: town.id, id: ring.id, lost: QUARTER, by: witness.id}) === true && mine().damage === QUARTER, name("a quarter lost: accepted, the wall stands with damage 0.25"));
  check(mends().length === 1 && mends()[0].kind === "repair" && (mends()[0].stalled === null || typeof mends()[0].stalled === "string"), name("queues one mend project of stone (stalled: " + mends()[0]?.stalled + ")"));
  check(now().ringProtection === +(rings - QUARTER).toFixed(3), name("the zombie-night protection falls by the share lost (" + now().ringProtection + ")"));
  const saw = sim.events(events).find(e => e.kind === "hazard" && e.data.wall);
  check(saw?.actors.join() === String(witness.id) && /saw that the wall of .* lost 25 percent/.test(saw.text), name("the event names who saw it: \"" + saw?.text + "\""));
  sim.command({kind: "damage_building", town: town.id, id: ring.id, lost: 1});
  check(mine()?.damage === 1 && now().ringProtection === rings - 1 && now().rings === rings && mends().length === 1, name("a share of 1 is a wall breached everywhere: still standing, still counted, one mend project"));
  check(refusal(sim, {kind: "damage_building", town: town.id, id: ring.id, lost: QUARTER, by: MISSING_ID}) !== null, name("by a witness who is not a person throws"));
  check(iterations[id].load(sim.save()).hash() === sim.hash(), name("a damaged wall saves and loads to the same hash"));
}

/** Query. The command kinds the demo's world layer sends, read from its source: every `command({kind: "x"` and the damage command that damage.js builds for the mender. */
function demoCommandsInSource() {
  const kinds = new Set();
  for (const f of fs.readdirSync(WORLD_DIR)) {
    const text = f.endsWith(".js") ? fs.readFileSync(new URL(f, WORLD_DIR), "utf8") : "";
    for (const m of text.matchAll(/command\(\{kind: "(\w+)"/g)) kinds.add(m[1]);
    if (f === "damage.js") for (const m of text.matchAll(/\{kind: "(damage_building)"/g)) kinds.add(m[1]);
  }
  return kinds;
}

{
  const found = demoCommandsInSource();
  check(DEMO_COMMANDS.every(k => found.has(k)), "source scan: the demo sends every command this test knows (" + DEMO_COMMANDS.filter(k => !found.has(k)).join(", ") + " missing)");
  check([...found].every(k => DEMO_COMMANDS.includes(k) || SIM_COMMANDS.includes(k)), "source scan: the demo sends no command this test does not cover (" + [...found].filter(k => !DEMO_COMMANDS.includes(k) && !SIM_COMMANDS.includes(k)).join(", ") + ")");
}

for (const id of SIM_CHOICES) {
  const sim = iterations[id].create(SEED, {towns: TOWNS}), perYear = sim.snapshot().daysPerYear;
  sim.step(WARMUP_YEARS * perYear);
  sendAll(id, sim);
  const hash = sim.hash(), day = sim.snapshot().day;
  check(Number.isInteger(hash) && hash === sim.hash(), id + ": the world hashes after the commands, and hashing changes nothing");
  check(JSON.stringify(sim.snapshot()).length > 0 && Number.isFinite(sim.snapshot().towns.reduce((s, t) => s + t.treasury, 0)), id + ": the snapshot is plain JSON with numbers after the commands");
  sim.step(EXTRA_YEARS * perYear);
  check(sim.hash() !== hash && sim.snapshot().day === day + EXTRA_YEARS * perYear, id + ": steps " + EXTRA_YEARS + " more years after the commands");
}

/** Command. The four switched commands on a v9 sim with the switches on: listed in capabilities, accepted once, and a bad call throws the documented error. Mutates the global switches ID.v9 and puts them back. */
function switchedCommands() {
  const was = {stallSync: ID.v9.stallSync, packs: ID.v9.packs}, STOCK_UNITS = 10, BOUGHT = 2, PRICE = 1, PACK_UNITS = 1, TAKEN_BACK = 2; // TAKEN_BACK: the stone taken back from the keeper's listing into his store; PACK_UNITS: the one stone the keeper takes into his pack with pack_up below
  Object.assign(ID.v9, {stallSync: 1, packs: 1});
  const sim = iterations.v9.create(SEED, {towns: TOWNS}), w = sim.world, t = w.towns[0], name = what => "v9 with the switches on: " + what;
  const [keeper, buyer] = w.living.filter(p => p.town === t.id && p.alive && p.job >= 0), stone = G.stone;
  t.claims[stone] = t.claims[stone].filter(c => c[0] !== keeper.id); t.claims[stone].push([keeper.id, STOCK_UNITS * Q, 1]); t.stock[stone] += STOCK_UNITS * Q; buyer.coin = PRICE; keeper.hold[stone] += Q;
  check(SWITCHED_COMMANDS.every(k => sim.capabilities.includes(k)), name("capabilities list " + SWITCHED_COMMANDS.join(", ")));
  const holdBefore = keeper.hold[stone] / Q;
  check(/listing of this good holds less/.test(refusal(sim, {kind: "take_back", person: keeper.id, good: "stone", qty: STOCK_UNITS + 1})), name("take_back of more than the listing holds throws"));
  check(sim.command({kind: "take_back", person: keeper.id, good: "stone", qty: TAKEN_BACK}).units === holdBefore + TAKEN_BACK && t.claims[stone].find(c => c[0] === keeper.id)[1] === (STOCK_UNITS - TAKEN_BACK) * Q, name("take_back moves " + TAKEN_BACK + " stone from the keeper's listing into his store"));
  const up = sim.command({kind: "pack_up", person: keeper.id, good: "stone", qty: 1, from: "store"});
  check(up.units === 1, name("pack_up takes a whole unit from the keeper store into the pack"));
  check(/no such stall|has no such stall/.test(refusal(sim, {kind: "stall_deal", town: t.id, keeper: keeper.id, buyer: buyer.id, good: "stone", units: BOUGHT, coin: PRICE})) , name("stall_deal with no stall open throws"));
  check(/no open stall/.test(refusal(sim, {kind: "stall_put", person: keeper.id, good: "stone", qty: 1})), name("stall_put with no stall open throws"));
  const opened = sim.command({kind: "stall_open", town: t.id, person: keeper.id, good: "stone"});
  check(/pack holds less/.test(refusal(sim, {kind: "stall_put", person: keeper.id, good: "stone", qty: PACK_UNITS + 1})), name("stall_put of more than the pack holds throws"));
  check(/another good|no open stall/.test(refusal(sim, {kind: "stall_put", person: keeper.id, good: "bread", qty: 1})), name("stall_put of a good other than the stall's throws"));
  const put = sim.command({kind: "stall_put", person: keeper.id, good: "stone", qty: PACK_UNITS}), crateUnits = opened.units + PACK_UNITS;
  check(/crate holds less/.test(refusal(sim, {kind: "stall_take", person: keeper.id, good: "stone", qty: crateUnits + 1})), name("stall_take of more than the crate holds throws"));
  const took = sim.command({kind: "stall_take", person: keeper.id, good: "stone", qty: PACK_UNITS});
  check(took.units === crateUnits - PACK_UNITS && sim.world.packs[keeper.id][stone] === PACK_UNITS * Q, name("stall_take moves " + PACK_UNITS + " stone from the stall crate back into the keeper's pack (the crate holds " + (crateUnits - PACK_UNITS) + ")"));
  sim.command({kind: "stall_put", person: keeper.id, good: "stone", qty: PACK_UNITS}); // back in the crate: the checks below are the same as without the take
  check(put.units === crateUnits && sim.world.packs[keeper.id]?.[stone] === undefined, name("stall_put moves " + PACK_UNITS + " stone from the keeper's pack into the stall crate (the crate holds " + crateUnits + ", the pack none)"));
  check(sim.command({kind: "shop_open", town: t.id, person: buyer.id}).coin === PRICE, name("shop_open puts the buyer's coin in a purse"));
  check(/already has a purse/.test(refusal(sim, {kind: "shop_open", town: t.id, person: buyer.id})), name("shop_open twice throws"));
  check(refusal(sim, {kind: "stall_deal", town: t.id, keeper: keeper.id, buyer: keeper.id, good: "stone", units: BOUGHT, coin: PRICE}) !== null, name("stall_deal with the keeper as the buyer throws"));
  const deal = sim.command({kind: "stall_deal", town: t.id, keeper: keeper.id, buyer: buyer.id, good: "stone", units: BOUGHT, coin: PRICE});
  check(deal.units === BOUGHT && deal.coin === PRICE, name("stall_deal moves " + BOUGHT + " stone and " + PRICE + " coin"));
  check(refusal(sim, {kind: "shop_close", town: t.id, person: buyer.id, coin: PRICE + 1}) !== null, name("shop_close with the wrong coin throws"));
  check(sim.command({kind: "shop_close", town: t.id, person: buyer.id, coin: 0}).coin === 0, name("shop_close hands back the coin left in the purse"));
  sim.command({kind: "stall_close", town: t.id, person: keeper.id, good: "stone", units: crateUnits - BOUGHT, coin: opened.coin + PRICE, from: {units: crateUnits - BOUGHT, coin: opened.coin + PRICE}});
  check(!(sim.world.stalls ?? []).some(s => s.person === keeper.id), name("stall_close takes the stone put by stall_put back with the rest and the stall is gone"));
  const stocked = sim.command({kind: "crate_stock", members: [keeper.id, buyer.id]});
  check(typeof stocked.shares === "object" && Array.isArray(stocked.gone) && Array.isArray(stocked.away), name("crate_stock answers shares, gone and away for the members of a house"));
  const buyerNpc = sim.world.npcs[buyer.id], townBefore = buyerNpc.town; buyerNpc.town = -1; // kernel16: a bandit on the road is alive and lives in no town; his food went with his store (Ashglade Edda 443 joined the bandits at the day-5 turn: the desk kept her crate share and threw "the books drifted")
  check(sim.command({kind: "crate_stock", members: [keeper.id, buyer.id], town: t.id}).away.includes(buyer.id), name("crate_stock names a bandit (alive, in no town) in away so the crate shares of his food are released"));
  check(sim.command({kind: "crate_stock", members: [], former: [buyer.id, keeper.id], town: t.id}).awayFormer.join() === String(buyer.id), name("crate_stock names a bandit who held a crate as awayFormer (kernel17: Ashglade 443 at 7.007, the desk kept her house crate and a housemate's put threw); the keeper, alive in the town, is not")); // fails on the old code: awayFormer needed livesIn !== null
  buyerNpc.town = townBefore;
  check(refusal(sim, {kind: "estate_of", person: MISSING_ID}) !== null, name("estate_of a person who does not exist throws"));
  check(!sim.capabilities.includes("wants_of") || typeof sim.command({kind: "wants_of", person: keeper.id}) === "object", name("wants_of (listed only with the switch wantsHeld) answers an object"));
  check(Number.isInteger(sim.hash()), name("the world still hashes"));
  Object.assign(ID.v9, was);
}
switchedCommands();

console.log(failed ? failed + " FAILED" : "all frontier command checks pass");
process.exit(failed ? 1 : 0);
