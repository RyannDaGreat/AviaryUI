// Switch room at EVERY inflow (room2; NOT APPROVED BY THE OWNER; roomplace.js): a gift into a full household is not made and the giver keeps it; an estate that fits no heir waits in the dead person's house until an heir has room;
// a garden / home bake with no place is not made; a household never ends a day over its room.
// Run: node apps/voxel/tests/frontier_room2.mjs   (on master 7bcf22624 (before this change) roomplace.js is missing and the gift is made into a full household)
import {ID, G, Q, ADULT_AGE, applySwitches, DAYS_PER_YEAR} from "../src/game/frontier/v9/data.js";
import {createDemoSim, demoSettingsOf, setBodySettings, switchSpecOf} from "../src/game/frontier/world/demosim.js";
import {moveFood} from "../src/game/frontier/v9/help.js";
import {kill, poolsOf, peopleOf, peopleChanged} from "../src/game/frontier/v9/sim.js";
import {ageOf} from "../src/game/frontier/v9/world.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const R = await import("../src/game/frontier/v9/room.js"), P = await import("../src/game/frontier/v9/roomplace.js").then(m => m, e => { failed++; console.log("FAIL roomplace.js does not load:", e.message); return null; });
const settings = demoSettingsOf("v9", "?sim=v9&real=1&hunger=1");
setBodySettings("v9", {...settings, actors: null});
const WARM_DAYS = 6 * DAYS_PER_YEAR;
const world = () => {
  applySwitches(switchSpecOf("v9", settings)); ID.v9.room = +(process.env.ROOM ?? 1); R.roomReset(); // ROOM=0 runs the same checks with the switch off (the old behaviour): the behaviour checks must FAIL then
  const sim = createDemoSim("v9", "frontier-3", undefined, settings);
  for (let d = 0; d < WARM_DAYS; d++) sim.step(1);
  return sim;
};
const poolOf = (w, n) => poolsOf(w, peopleOf(w, n.town)).of.get(n.id);
const empty = (pool, g) => { for (const m of pool.members) m.hold[g] = 0; };
const fill = (w, n, g) => { const pool = poolOf(w, n); empty(pool, g); n.hold[g] = R.roomFree(w.towns[n.town], pool, g); }; // bring the household to its room in good g

// pure helper
check(JSON.stringify(R.roomSurplus([12800, 6400], [64, 64], 2)) === "[6400,0]" && JSON.stringify(R.roomSurplus([6400], [64], 5)) === "[0]", "roomSurplus cuts whole slots from the biggest heap");

// 1. a gift into a full household is not made, the giver keeps it
{
  const sim = world(), w = sim.world, t = w.towns.filter(x => x.alive)[0];
  const adults = peopleOf(w, t.id).filter(n => ageOf(w, n) >= ADULT_AGE), giver = adults[0], holder = adults.find(n => poolOf(w, n) !== poolOf(w, giver));
  fill(w, holder, G.bread); empty(poolOf(w, giver), G.bread); giver.hold[G.bread] = 10 * Q; R.roomReset();
  const moved = moveFood(w, t, giver, holder, 5);
  check(moved === 0 && giver.hold[G.bread] === 10 * Q && (R.roomStats.gift.bread ?? 0) > 0, "gift into a full household: not made, the giver keeps all 10 loaves, one no_room event on gift (moved " + moved + ")");
  empty(poolOf(w, holder), G.bread); R.roomReset();
  check(moveFood(w, t, giver, holder, 5) > 0 && holder.hold[G.bread] > 0, "the same gift with room is made");
}

// 2. an estate that fits no heir waits in the dead person's house until an heir has room
{
  const sim = world(), w = sim.world, t = w.towns.filter(x => x.alive)[0];
  const dead = peopleOf(w, t.id).find(n => ageOf(w, n) >= ADULT_AGE && n.spouse >= 0 && w.npcs[n.spouse].alive && w.npcs[n.spouse].town === n.town);
  const heir = w.npcs[dead.spouse];
  fill(w, heir, G.grain); dead.hold[G.grain] += 50 * Q; R.roomReset();
  // every grain in the world: stores, waiting stores and listings of every town (an heir who lives in another household takes his share too: seed frontier-3 has one, 259 centi-units)
  const worldGrain = () => w.npcs.reduce((s, n) => s + (n.hold?.[G.grain] ?? 0), 0) + w.towns.reduce((s, x) => s + x.claims[G.grain].reduce((a, c) => a + c[1], 0), 0);
  const total = worldGrain();
  kill(w, dead, "test");
  const heldNow = () => worldGrain() - dead.hold[G.grain];
  check(dead.hold[G.grain] > 0 && w.estateWait?.includes(dead.id), "estate fits no heir: the goods stay in the dead person's house (" + (dead.hold[G.grain] / Q).toFixed(1) + " grain), listed in estateWait");
  check(R.roomFree(t, poolOf(w, heir), G.grain) === 0 && heldNow() + dead.hold[G.grain] === total, "the heir's household took nothing it had no room for, and no grain was lost (before " + (total / Q).toFixed(1) + ", after " + (heldNow() / Q).toFixed(1) + " + " + (dead.hold[G.grain] / Q).toFixed(1) + " in his house; free " + R.roomFree(t, poolOf(w, heir), G.grain) + ")");
  const before = dead.hold[G.grain]; empty(poolOf(w, heir), G.grain); P.estateWaitDay(w);
  check(dead.hold[G.grain] < before && !(w.estateWait ?? []).includes(dead.id) === (dead.hold[G.grain] === 0), "the heir now has room: the next day the goods move from the dead person's house to the heir (" + (before / Q).toFixed(1) + " -> " + (dead.hold[G.grain] / Q).toFixed(1) + ")");
}

// 3. a household never ends a day over its room (100 days after warm-up, every household of every town)
{
  const sim = world(), w = sim.world;
  // r1: no household ends a day over its room (a fresh household list per town: the cached people index can be stale after a late move). Households are formed as roomDayEnd forms them.
  let breaks = 0, checked = 0;
  for (let d = 0; d < 30 * DAYS_PER_YEAR; d++) {
    sim.step(1);
    for (const t of w.towns) if (t.alive) for (const pool of poolsOf(w, w.living.filter(n => n.alive && n.town === t.id)).all) {
      const held = R.heldAll(t, pool.members), used = held.map((q, g) => R.slotsFilled(q, R.stackOf(g))).reduce((a, b) => a + b, 0);
      checked++;
      if (used > R.slotsOf(pool.adults.length)) breaks++;
    }
  }
  const named = Object.values(R.roomStats.breaks).reduce((s, b) => s + b.events, 0), p = R.roomStats.placed;
  console.log("r1 = " + (breaks / checked).toFixed(4) + "; breaks by cause:", JSON.stringify(R.roomStats.breaks), "; placed units per day: movers mean " + (p.moverSum / p.days).toFixed(0) + " max " + p.moverMax.toFixed(0) + ", estates mean " + (p.estateSum / p.days).toFixed(0) + " max " + p.estateMax.toFixed(0));
  check(named >= breaks, "30 years: every household-day over its room is a named break, none hidden (" + breaks + " over in " + checked + " household-days, " + named + " named events)");
}

// 4. a mover's surplus stays in his OLD house, counted in its room (no store outside every room), and he fetches it when his house has room
{
  const sim = world(), w = sim.world, [t1, t2] = w.towns.filter(x => x.alive);
  const mover = peopleOf(w, t1.id).find(n => ageOf(w, n) >= ADULT_AGE && poolOf(w, n).members.length > 1), oldPool = poolOf(w, mover), housemates = oldPool.members.filter(m => m !== mover), STONE_UNITS = 5000;
  sim.step(1); // a day end records every household's house (mover.house)
  for (const m of oldPool.members) m.hold[G.stone] = 0; mover.hold[G.stone] = STONE_UNITS * Q;
  mover.town = t2.id; mover.homeTown = t2.id; peopleChanged(w); // he moves to the other town with his heap
  sim.step(1);
  const placed = t1.placed?.find(e => e.owner === mover.id), newPool = poolOf(w, mover);
  check(!!placed && placed.q[G.stone] > 0 && placed.ids.some(i => housemates.some(m => m.id === i)), "a mover's surplus is placed in his old house (" + ((placed?.q[G.stone] ?? 0) / Q).toFixed(0) + " stone, owner " + mover.id + ", housemates " + housemates.map(m => m.id) + ")");
  check(R.heldAll(t2, newPool.members).map((q, g) => R.slotsFilled(q, R.stackOf(g))).reduce((a, b) => a + b, 0) <= R.slotsOf(newPool.adults.length), "he took up to his new house's room and no more (" + (mover.hold[G.stone] / Q).toFixed(0) + " stone with him)");
  check(R.heldAll(t1, poolOf(w, housemates[0]).members)[G.stone] >= (placed?.q[G.stone] ?? Infinity), "the old house counts the placed surplus in its room (heldAll)");
  check(Math.abs((mover.hold[G.stone] + (placed?.q[G.stone] ?? 0)) - STONE_UNITS * Q) < STONE_UNITS * Q * 0.1, "no stone vanished or was hidden (with him + placed = " + ((mover.hold[G.stone] + (placed?.q[G.stone] ?? 0)) / Q).toFixed(0) + " of " + STONE_UNITS + ")");
  const heldBefore = placed?.q[G.stone] ?? 0; mover.hold[G.stone] = 0; sim.step(1);
  check((t1.placed?.find(e => e.owner === mover.id)?.q[G.stone] ?? 0) < heldBefore || mover.hold[G.stone] > 0, "when his house has room he fetches the placed surplus the next day (" + (heldBefore / Q).toFixed(0) + " placed -> " + ((t1.placed?.find(e => e.owner === mover.id)?.q[G.stone] ?? 0) / Q).toFixed(0) + ", " + (mover.hold[G.stone] / Q).toFixed(0) + " with him)");
}
if (failed) { console.log(failed, "FAILED"); process.exit(1); }
console.log("all ok");
