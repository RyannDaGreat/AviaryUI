// A household mends a hole with a block from its house crate in a PACKS-ON near town (kernel10; main's fault report: "a pack gain needs a place the sim knows", mind8, person 350 +1 wood).
// The crate holds one block of the wall's kind; the sim's store of the household head holds the same good (the crate is the sim's store, one place); the player digs the block; a member walks to the crate, takes the block (pack_up from the household's store), sets it.
// MC1 the hole closes with the block back and nothing throws; MC2 the sim was told one pack_up of that good by the mender (from "store" or "other", never "ground"); MC3 money is constant.
// With NO_PLACE=1 the registration is switched off to show the fault (the run must then throw).
// Run: node tests/frontier_mend_crate.mjs [--days 2]   (a few minutes: makes a year-100 sim)
import assert from "node:assert/strict";
import {makeNearTown, runNearDays} from "../src/game/frontier/match/neartown.js";
import {attachBuilders} from "../src/game/frontier/match/builders.js";
import {goodOfItem} from "../src/game/frontier/world/mendrun.js";
import {G, Q} from "../src/game/frontier/v9/data.js";
import {moneyOf} from "../src/game/frontier/v9/index.js";
import {startLedger, endOfDay, ledgerOf} from "../src/game/frontier/v9/ledger.js";
import {itemKeyOfBlock} from "../src/game/frontier/world/crewstock.js";
import {housePlaces} from "../src/game/frontier/world/places.js";
import {ITEM} from "../src/game/items.js";
import {blocks} from "../src/game/blocks.js";

const argOf = (name, fallback) => { const i = process.argv.indexOf("--" + name); return i < 0 ? fallback : Number(process.argv[i + 1]); };
const SEED = "frontier-6", TOWN = 2, TICK_S = 0.1, DAYS = argOf("days", 2), MORNING = 0.3, NO_PLACE = process.env.NO_PLACE === "1", PLAYER = process.env.PLAYER === "1";

const head = await makeNearTown({seed: SEED, townId: TOWN}), {rt, sim} = head, w = sim.world, DS = rt.g.ages.daySeconds, world = rt.g.world;
attachBuilders(head);
rt.avatars.emergent.duties.delete("stall"); await Promise.all(rt.stalls.closeAll());
if (NO_PLACE) rt.actors.mends.placeCrates = () => {};
const play = seconds => runNearDays(head, seconds / DS, {tick: TICK_S, onTick: async () => { rt.actors.update(TICK_S); await rt.mender.notice(); }});
const crateCell = e => { const t = housePlaces(e.places.homeLot).tool; return {x: Math.floor(t.x), y: Math.floor(t.y), z: Math.floor(t.z)}; };
while (rt.clock % 1 < MORNING) await play(5);
const houses = [...rt.mender.structs.values()].filter(s => s.kind === "lot" && s.pair.name === "house" && s.planTown.id === TOWN && rt.mender.householdOf(s).length);
const wallOf = s => { const m = rt.mender.modelOf(s), ground = Math.min(...m.map(b => b[1])); return m.find(b => b[1] === ground + 1 && goodOfItem(itemKeyOfBlock(b[3]) ?? "") && !blocks[b[3]].container && !/door/i.test(blocks[b[3]].name)); };
const s = houses.find(h => wallOf(h)), entries = rt.mender.householdOf(s).map(p => rt.avatars.entries.get(p.id)).filter(Boolean), someone = entries.find(e => e.mob && e.person.age >= 18) ?? entries[0];
const hole = wallOf(s), KEY = itemKeyOfBlock(hole[3]), GOOD = goodOfItem(KEY), headId = someone.person.home?.head ?? someone.person.id;
assert.ok(s && someone, "a house with a household");
console.log(`house ${s.pair.lot.x0},${s.pair.lot.z0}: household ${entries.map(e => e.person.name).join(", ")}; head ${headId}; block ${KEY} (good ${GOOD})`);
rt.shop?.errand && (rt.shop.errand = () => {}); // the member must not go shopping: the crate has the block
const crate = crateCell(someone), at = `${crate.x},${crate.y},${crate.z}`, slots = rt.g.containers.get(at) ?? Array(27).fill(null);
const PUT = 3; // PLAYER=1: the PLAYER puts 3 blocks in the crate (booked as a gift from outside into the head's store); else the crate holds 1 and the head's store was set to match by hand
if (PLAYER) {
  startLedger(w, {strict: true, keepEvents: true}); // the audit: the player's put must be a named move, or the ledger objects
  slots[0] = {id: ITEM[KEY], n: PUT}; rt.g.containers.set(at, slots);
  rt.packs.playerCrate(crate, headId, ITEM[KEY], PUT, true); await rt.packs.settle();
  assert.equal(w.npcs[headId].hold[G[GOOD]] >= PUT * Q, true, "the head's store holds the 3 the player left");
} else { slots[0] = {id: ITEM[KEY], n: 1}; rt.g.containers.set(at, slots); for (const e of entries) if (e.person.age >= 18) w.npcs[e.person.id].hold[G[GOOD]] += Q; } // the crate is the sim's store, one place; each person's own store is his share of it (v9/packs.js crateStock), and the member who mends draws from his own: every adult's store holds the unit
if (!PLAYER) { rt.packs.houseCrates.delete(at); rt.packs.sharedCrates.delete(at); assert.ok(!rt.packs.knowsCrate(crate), "MC0 the desk has not been told of this crate: the mend errand must tell it (placeCrates) before the take"); } // kernel27: a crate the desk never registered (e3891bb7b swallowed the placeCrates call in a comment and no test saw it)
const money0 = moneyOf(w), cmd0 = head.commandLog.length, cell = hole.slice(0, 3), was = world.getBlock(...cell);
world.setBlock(...cell, 0); rt.mender.onBlock(cell[0], cell[1], cell[2], was, 0, true);
let closedAt = null;
for (let t = 0; t < DAYS * DS && closedAt === null; t++) { await play(1); if (!s.holes.size) closedAt = rt.clock; }
const ups = head.commandLog.slice(cmd0).filter(r => r.cmd.kind === "pack_up" && r.cmd.good === GOOD);
console.log(`closed ${closedAt !== null}; pack_up of ${GOOD}: ${JSON.stringify(ups.map(r => [r.cmd.person, r.cmd.from, r.cmd.owner, r.cmd.qty]))}`);
assert.ok(closedAt !== null && world.getBlock(...cell) === hole[3], "MC1 the hole closed with the block back");
assert.ok(ups.length >= 1 && ups.every(r => r.cmd.from !== "ground"), "MC2 the sim was told a pack_up from the household's store");
assert.equal(moneyOf(w), money0, "MC3 money is constant");
if (PLAYER) { endOfDay(w); assert.equal(ledgerOf(w).violations.count, 0, "MC4 the ledger audit is clean: the player put is a named move"); assert.ok(ledgerOf(w).byKind.get("player_put")?.n >= 1, "MC4b the put is the ledger event player_put"); }
console.log("frontier_mend_crate: all checks pass");
process.exit(0);
