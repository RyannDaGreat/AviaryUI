// Dunfell (market8): the near town of the demo seed's town 4 crashed on its first days: two shoppers walked up to the same door seller together, both opened the seller's listing (the second stall_open found no listing: "no listing")
// and both closed it (the second close found no open stall). D1 three game days of Dunfell run to the end with no desk failed, shoppers bought, and booked deals.
// Run: node tests/frontier_dunfell.mjs   (about three minutes)
import assert from "node:assert/strict";
import {makeNearTown, runNearDays} from "../src/game/frontier/match/neartown.js";

const TOWN = 4, DAYS = 3, TICK_SECONDS = 0.5;
let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok", name); };
const head = await makeNearTown({townId: TOWN}), {rt} = head;

await test("D1 three days of Dunfell: nobody crashes and shoppers buy", async () => {
  for (let d = 0; d < DAYS; d++) await runNearDays(head, 1, {tick: TICK_SECONDS});
  assert.equal(rt.stalls.failed.size + rt.shop.failed.size, 0, "no desk failed");
  const deals = head.commandLog.filter(r => r.cmd.kind === "stall_deal").length;
  console.log(`  ${deals} stall deals in ${DAYS} days`);
  assert.ok(deals > 0, "somebody bought");
});

console.log(`${passed} passed`);
