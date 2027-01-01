// Frontier v9 packs (packs.js, kernel4; spec 7.21 NF3). K1 pick up 3 logs, a day passes, die of old age (no heir: estate chest; with an heir: the heir's store): totals per good and coin equal at every step,
// K2 pick up, switch far, switch near, die near (NF3: 6 logs), K3 put down in the house crate, K4 bad calls throw, K5 the world with the switch on and no pack is the world with it off (hash).
// The sim has no near/far switch: the pack is a world field keyed by the person, so a switch is modelled as a structured copy of the pack and a day of the far sim with nobody reporting.
// Run: node tests/frontier_packs.mjs
import {iterations} from "../src/game/frontier/index.js";
import {ID, G, Q} from "../src/game/frontier/v9/data.js";
import {kill} from "../src/game/frontier/v9/sim.js";
import {packUp, packDown, packHeld} from "../src/game/frontier/v9/packs.js";
import {startLedger, snapshotOf, ledgerOf, endOfDay, COIN} from "../src/game/frontier/v9/ledger.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const throws = f => { try { f(); } catch (e) { return e.message; } return ""; };
const v9 = iterations.v9, WOOD = G.wood, GROUND_UNITS = 8, LOGS = 3, NF3_LOGS = 6, DAY_STEPS = 1, MONTH_STEPS = 30;

/** Query. Totals per quantity over every holder of the world (goods by name, coin): the sum of the ledger's snapshot, so ground, listings, packs, chests, stores and OUTSIDE are all in. */
const totalsOf = w => { const out = {}; for (const [qty, m] of snapshotOf(w).cust) if (qty !== "person") out[qty] = [...m.values()].reduce((s, v) => s + v, 0); return out; };
const same = (a, b) => Object.keys({...a, ...b}).every(k => Math.abs((a[k] ?? 0) - (b[k] ?? 0)) < 1e-6);

/** Command. A fresh world with the switches on, a person with a job in town 0, GROUND_UNITS logs lying on the ground there, the ledger started (strict). heirs: whether the person has a kin heir. Returns {sim, w, t, n, heir}. */
function scene(seed, heirs) {
  ID.v9.ledger.on = 0; ID.v9.packs = 1; ID.v9.estateChest = 1;
  const sim = v9.create(seed), w = sim.world, t = w.towns[0];
  const [n, heir] = w.living.filter(p => p.town === t.id && p.alive && p.job >= 0);
  n.spouse = -1; n.kids = heirs ? [heir.id] : []; n.mother = n.father = -1; n.home = 0; n.iou = [];
  heir.mother = heirs ? n.id : -1; heir.father = -1;
  t.stock[WOOD] += GROUND_UNITS * Q;
  startLedger(w, {strict: true, keepEvents: true});
  return {sim, w, t, n, heir};
}
const up = (sim, n, qty, from) => sim.command({kind: "pack_up", person: n.id, good: "wood", qty, from});
const down = (sim, n, qty, to) => sim.command({kind: "pack_down", person: n.id, good: "wood", qty, to});
const heldAt = (w, ev) => ledgerOf(w).events.filter(e => e.kind === ev);

// ---- K1: pick up 3 logs, walk (a day), die of old age: no heir
{
  const {sim, w, t, n} = scene("t-pack1", false), t0 = totalsOf(w), ground0 = t.stock[WOOD], own0 = n.hold[WOOD];
  const r = up(sim, n, LOGS, "ground");
  const t1 = totalsOf(w);
  check(r.units === LOGS && t.stock[WOOD] === ground0 - LOGS * Q && packHeld(w, n.id, WOOD) === LOGS * Q && same(t0, t1), "pick up " + LOGS + " logs: the ground fell by " + LOGS + ", the pack holds " + LOGS + ", totals per good and coin equal");
  check(heldAt(w, "pack_up").length === 1 && endOfDay(w).length === 0, "the move is one named event (pack_up) and the audit is clean");
  sim.step(DAY_STEPS);
  check(packHeld(w, n.id, WOOD) === LOGS * Q && ledgerOf(w).mismatches.count === 0 && ledgerOf(w).violations.count === 0, "a day of the sim with the pack carried: the pack is untouched, no mismatch, no violation");
  const t2 = totalsOf(w), pack2 = packHeld(w, n.id, WOOD), store2 = n.hold[WOOD];
  kill(w, n, "old age");
  const t3 = totalsOf(w), chest = w.pools.find(p => p.chest?.of === n.id);
  const claimed = Object.values(chest?.gclaims?.[WOOD] ?? {}).reduce((s, q) => s + q, 0);
  check(same(t2, t3) && !w.packs[n.id] && Math.abs(claimed - (pack2 + store2)) < 1e-6, "death with no heir: totals per good and coin equal across the death; the pack is gone and the estate chest claims " + claimed / Q + " wood (the " + pack2 / Q + " carried plus the store)");
  check(heldAt(w, "pack_dropped").length === 1 && endOfDay(w).length === 0 && ledgerOf(w).violations.count === 0, "one named event (pack_dropped), the audit is clean");
}

// ---- K1b: the same with an heir: the heir's store gets the logs
{
  const {sim, w, n, heir} = scene("t-pack1b", true), heir0 = heir.hold[WOOD];
  up(sim, n, LOGS, "ground");
  const t1 = totalsOf(w), own = n.hold[WOOD];
  kill(w, n, "old age");
  check(same(t1, totalsOf(w)) && heir.hold[WOOD] === heir0 + LOGS * Q + own, "death with an heir: the heir's store rose by the " + LOGS + " logs carried (and the store), totals equal");
  check(endOfDay(w).length === 0, "the audit is clean");
}

// ---- K2: NF3: pick up 6 logs, far, near, die near
{
  const {sim, w, n} = scene("t-pack2", false), rows = [];
  const row = label => { rows.push(label + " " + JSON.stringify({wood: totalsOf(w)["g:wood"] / Q, pack: packHeld(w, n.id, WOOD) / Q, coin: totalsOf(w)[COIN]})); };
  const t0 = totalsOf(w); row("start");
  up(sim, n, NF3_LOGS, "ground"); row("picked up");
  w.packs = JSON.parse(JSON.stringify(w.packs)); sim.step(DAY_STEPS); row("far (a day, nobody reports)");
  const pack = packHeld(w, n.id, WOOD); w.packs = JSON.parse(JSON.stringify(w.packs)); row("near again");
  check(pack === NF3_LOGS * Q, "the pack came through the far day whole: " + pack / Q + " logs");
  const before = totalsOf(w); kill(w, n, "old age"); row("died near");
  check(same(before, totalsOf(w)) && totalsOf(w)["g:wood"] > 0, "NF3: totals per good and coin equal across the death");
  const chest = w.pools.find(p => p.chest?.of === n.id), dropped = heldAt(w, "pack_dropped")[0];
  check(dropped?.amount === NF3_LOGS * Q && Object.values(chest.gclaims[WOOD]).reduce((s, q) => s + q, 0) >= NF3_LOGS * Q, "the " + NF3_LOGS + " logs are the estate's (pack_dropped " + dropped?.amount / Q + "), they exist once");
  check(ledgerOf(w).mismatches.count === 0 && ledgerOf(w).violations.count === 0, "no mismatch, no violation over the whole run");
  console.log("log rows per step (wood in all holders, wood in the pack, coin in all holders):\n  " + rows.join("\n  "));
  void t0;
}

// ---- K3: put down in the house crate
{
  const {sim, w, t, n} = scene("t-pack3", false), own0 = n.hold[WOOD], t0 = totalsOf(w);
  up(sim, n, LOGS, "ground");
  const r = down(sim, n, LOGS, "store");
  check(r.units === 0 && n.hold[WOOD] === own0 + LOGS * Q && !w.packs[n.id] && same(t0, totalsOf(w)), "put down " + LOGS + " logs in the house crate: the store rose by " + LOGS + ", the pack is empty, totals equal");
  up(sim, n, 1, "store"); down(sim, n, 1, "ground");
  check(n.hold[WOOD] === own0 + (LOGS - 1) * Q + 0 && endOfDay(w).length === 0 && same(t0, totalsOf(w)), "store -> pack -> ground works too; the audit is clean");
  void t;
}

// ---- K4: bad calls throw
{
  const {sim, w, t, n} = scene("t-pack4", false), bad = f => throws(f);
  check(/less than that lies/.test(bad(() => up(sim, n, GROUND_UNITS + 1, "ground"))), "more than lies on the ground throws");
  check(/qty is a whole/.test(bad(() => up(sim, n, 1.5, "ground"))), "a fraction of a unit throws");
  check(/pack holds less/.test(bad(() => down(sim, n, 1, "store"))), "putting down what is not in the pack throws");
  check(/place is one of/.test(bad(() => up(sim, n, 1, "tree"))), "an unknown place throws");
  const kin = w.npcs.find(p => !p.alive); if (kin) check(/not alive/.test(bad(() => up(sim, kin, 1, "ground"))), "a dead person cannot pick up");
  ID.v9.packs = 0;
  check(/packs is off/.test(bad(() => up(sim, n, 1, "ground"))), "the switch off: pack_up throws");
  check(!v9.create("t-pack-caps").capabilities.includes("pack_up"), "the switch off: capabilities do not list pack_up");
  ID.v9.packs = 1;
  check(v9.create("t-pack-caps").capabilities.includes("pack_up"), "the switch on: capabilities list pack_up");
  void t;
}

// ---- K5: with the switch on and no pack used, a month is the same world as with it off
{
  const hashOf = on => { ID.v9.ledger.on = 0; ID.v9.packs = on; const sim = v9.create("t-pack5"); sim.step(MONTH_STEPS); return sim.hash(); };
  check(hashOf(1) === hashOf(0), "switch on, no command: the world's hash after a month equals the switch off");
}
ID.v9.packs = 0; ID.v9.estateChest = 0;
console.log(failed ? failed + " FAILED" : "all pack checks passed");
process.exit(failed ? 1 : 0);
