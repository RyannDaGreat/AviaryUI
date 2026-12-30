// Every command the Frontier demo can send with sim.command(...), sent to every sim the demo offers (age.js SIM_CHOICES) on a small world.
// Each must be accepted, or throw the documented error for invalid input (never a TypeError or a silent no-op); the sims that do not list a command in
// `capabilities` must refuse it loudly. Then the snapshot still hashes and the sim steps on. Run: node tests/frontier_commands.mjs
import fs from "node:fs";
import {iterations} from "../src/game/frontier/index.js";
import {SIM_CHOICES} from "../src/game/frontier/world/age.js";
import {capabilityReason} from "../src/game/frontier/world/godtools.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

const SEED = "frontier-commands", TOWNS = 3, WARMUP_YEARS = 8, EXTRA_YEARS = 3, QUARTER = 0.25, MEND_DAYS = 480, MISSING_ID = 999999, WORLD_DIR = new URL("../src/game/frontier/world/", import.meta.url);
/** Every command kind the demo sends (found in world/*.js, see the source scan below): what each sim must do with it is tested in `sendAll`. */
const SIM_COMMANDS = ["walked"]; // commands the sim takes that the demo may or may not send yet (paths: the world layer sends "walked" once a month): covered below, and the source scan lets the demo send them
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

console.log(failed ? failed + " FAILED" : "all frontier command checks pass");
process.exit(failed ? 1 : 0);
