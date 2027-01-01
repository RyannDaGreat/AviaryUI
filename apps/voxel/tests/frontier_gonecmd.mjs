// A market command for a person who is gone (market18; not approved by the owner). On the page a command waits in the worker's queue behind a day step, so the person it names
// can have died or left in that step. The page showed "shopsync: the person is not alive in the town" (shop_open, shop_close, stall_open) and "tab_ask: the debtor is the player or another
// living villager". Rule: the sim drops the command, logs one "command_dropped" event, counts it (w.droppedCommands) and throws PersonGone; the worker sends the ids, the client rejects with
// PersonGone, and the near desks (StallDesk, ShopDesk) end that one step and say so in goneWords instead of throwing. Any other error still goes up.
// Run: node tests/frontier_gonecmd.mjs
import assert from "node:assert/strict";
import {iterations} from "../src/game/frontier/index.js";
import {ID} from "../src/game/frontier/v9/data.js";
import {kill} from "../src/game/frontier/v9/sim.js";
import {PersonGone} from "../src/game/frontier/persongone.js";
import {StallDesk} from "../src/game/frontier/world/stallsale.js";
import {ShopDesk} from "../src/game/frontier/world/stallbuy.js";

const PLAYER = -1, GONE_KINDS = ["stall_open", "shop_open"];
let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok", name); };
const thrown = fn => { try { fn(); } catch (error) { return error; } return null; };

ID.v9.stallSync = 1; ID.v9.packs = 1; ID.v9.tabs = 1;
const sim = iterations.v9.create("frontier-6"), w = sim.world;
const [alive, dead, left] = w.living.filter(n => n.alive && n.town === 0).slice(0, 3);
kill(w, dead, "old age"); // the day step's death, after the command was posted
left.town = 1; // a person who moved to another town in the step

await test("the sim drops a market command for a dead person: PersonGone, one logged event, one count", () => {
  for (const [i, kind] of GONE_KINDS.entries()) {
    const events = w.events.length, error = thrown(() => sim.command({kind, town: 0, person: dead.id, good: "bread", units: 1, coin: 0}));
    assert.ok(error instanceof PersonGone, `${kind}: PersonGone, got ${error?.message}`);
    assert.deepEqual(error.gone, [dead.id]);
    assert.equal(w.droppedCommands, i + 1, "counted");
    assert.equal(w.events.length, events + 1, "one line in the town log");
    assert.equal(w.events.at(-1).kind, "command_dropped");
    assert.deepEqual(w.events.at(-1).data.gone, [dead.id]);
  }
});

await test("the closes of a dead person are not dropped: the sim answers closedByDeath itself (frontier_stall_sim)", () => {
  const before = w.droppedCommands;
  for (const kind of ["stall_close", "shop_close"]) assert.ok(!(thrown(() => sim.command({kind, town: 0, person: dead.id, good: "bread", units: 0, coin: 0})) instanceof PersonGone), kind);
  assert.equal(w.droppedCommands, before);
});

await test("a person who moved to another town is gone from this town's commands", () => {
  const error = thrown(() => sim.command({kind: "shop_open", town: 0, person: left.id, household: true}));
  assert.ok(error instanceof PersonGone && error.gone[0] === left.id);
});

await test("tab_ask names two people: either one gone drops it, naming who; the player is never gone", () => {
  const ask = (debtor, creditor) => thrown(() => sim.command({kind: "tab_ask", town: 0, debtor, creditor, centi: 100, floorCenti: 0}));
  assert.deepEqual(ask(dead.id, alive.id).gone, [dead.id]);
  assert.deepEqual(ask(alive.id, dead.id).gone, [dead.id]);
  assert.deepEqual(ask(dead.id, left.id).gone, [dead.id, left.id]);
  assert.ok(!(ask(PLAYER, alive.id) instanceof PersonGone), "the player as debtor is not gone");
});

await test("a command for a living person is not dropped", () => {
  const before = w.droppedCommands;
  assert.ok(!(thrown(() => sim.command({kind: "shop_open", town: 0, person: alive.id, household: true})) instanceof PersonGone));
  assert.equal(w.droppedCommands, before);
});

await test("a command for a town that does not exist keeps its own error (not dropped)", () => {
  const error = thrown(() => sim.command({kind: "shop_open", town: 999, person: alive.id}));
  assert.ok(error && !(error instanceof PersonGone));
});

await test("the client rejects with PersonGone when the worker sends gone ids, and with a plain Error otherwise", async () => {
  globalThis.Worker = class { postMessage() {} };
  const {SimClient} = await import("../src/game/frontier/world/simclient.js");
  const client = new SimClient({onProgress() {}, onState() {}, onError: text => assert.fail("page error: " + text)});
  const asked = client.command({kind: "shop_open"}), plain = client.command({kind: "shop_open"});
  client.receive({kind: "error", id: 1, text: "dropped", gone: [7]});
  client.receive({kind: "error", id: 2, text: "other"});
  await assert.rejects(asked, e => e instanceof PersonGone && e.gone[0] === 7);
  await assert.rejects(plain, e => !(e instanceof PersonGone) && e.message === "other");
});

await test("the desks end a step of a gone person without throwing, say it, and still throw other errors", async () => {
  for (const desk of [new StallDesk({}), new ShopDesk({})]) {
    await desk.run(5, async () => { throw new PersonGone([5], "shop_close dropped: person 5"); });
    assert.ok(desk.failed.has(5), "the gone person is not tried again");
    assert.deepEqual(desk.goneWords, ["shop_close dropped: person 5"]);
    await desk.run(6, async () => { throw new PersonGone([5], "tab_ask dropped: person 5"); });
    assert.ok(!desk.failed.has(6), "the other person is still tried");
    await assert.rejects(desk.run(7, async () => { throw new Error("a real bug"); }), /a real bug/);
    assert.ok(desk.failed.has(7));
    assert.equal(desk.busy.size, 0);
  }
});
console.log(`${passed} passed`);
