// usefix295: right click on an Anvil and a Beehive does its job. No browser; the game is a stub with the parts the two handlers read.
// Run: node tests/usefix295.mjs     (exit code 1 on a failure)
import {blocks, ID} from "../src/game/blocks.js";
import {items, ITEM} from "../src/game/items.js";
import {Sundries} from "../src/game/sundries/runtime.js";
import {useHive, honeyWait, waitText, HONEY_EVERY, clearHoney} from "../src/game/work/honey.js";
import {Inventory} from "../src/game/inventory.js";

let failures = 0;
const check = (ok, what, info = "") => { if (!ok) failures++; console.log(`${ok ? "ok  " : "FAIL"} ${what}${info ? `  ${info}` : ""}`); };

const stub = () => {
  const said = [], dropped = [], g = {playTime: 0, said, dropped, inventory: new Inventory(), chat: {post: m => said.push(m)}, say: m => said.push(m),
    drops: {spawn: s => dropped.push(s)}, player: {eye: [0, 0, 0], mode: "survival"}, sound() {}};
  g.inventory.selected = 0;
  return g;
};
const hold = (g, key, n = 1, dur) => { g.inventory.slots[0] = {id: ITEM[key], n, ...(dur !== undefined ? {dur} : {})}; return items[ITEM[key]]; };

// ---------- flags survive the shape conversion: every facing of both blocks is still usable ----------
check(["anvil", "anvil_z"].every(k => blocks[ID[k]].anvil), "both anvil axes carry the anvil flag");
check(["beehive", "beehive_e", "beehive_s", "beehive_w"].every(k => blocks[ID[k]].hive), "all four beehive facings carry the hive flag");
check(typeof ITEM.honey === "number" && items[ITEM.honey].name === "Honey Jar", "the Honey Jar item exists");

// ---------- anvil ----------
{
  const g = stub(), s = Object.create(Sundries.prototype); s.g = g;
  const t = {x: 0, y: 0, z: 0, id: ID.anvil};
  check(s.use(t, null, false) === true && g.said.length === 1 && /mend/.test(g.said[0]), "empty hand on the anvil says what it does", g.said[0]);
  const pick = hold(g, "iron_pickaxe", 1, 100);
  g.inventory.add(ITEM.iron_ingot, 2);
  check(s.use(t, pick, false) === true && g.inventory.held.dur === pick.dur && g.inventory.count("iron_ingot") === 1, "a worn iron pickaxe is mended with one ingot", `dur ${g.inventory.held.dur}`);
  g.said.length = 0;
  check(s.use(t, pick, false) === true && /needs no mending/.test(g.said[0]), "a full tool says it needs no mending");
  g.said.length = 0; const fresh = hold(g, "iron_pickaxe");
  check(s.use(t, fresh, false) === true && /needs no mending/.test(g.said[0]), "a fresh tool (no wear recorded) says it needs no mending", g.said[0]);
  g.said.length = 0; const food = items.find(i => i?.kind === "food"), block = items.find(i => i?.kind === "block");
  check(s.use(t, food, false) === false && s.use(t, block, false) === false, "food or a block in hand is left to eat or place");
}

// ---------- beehive ----------
check(honeyWait(undefined, 5) === 0 && honeyWait(100, 400) === HONEY_EVERY - 300 && honeyWait(100, 100 + HONEY_EVERY) === 0, "honeyWait");
check(/a day/.test(waitText(HONEY_EVERY)) && /few minutes/.test(waitText(10)), "waitText");
{
  clearHoney();
  const g = stub(), t = {x: 5, y: 60, z: 5, id: ID.beehive_e};
  check(useHive(g, {...t, id: ID.stone}, null) === false, "a plain block is not a hive");
  check(useHive(g, t, items.find(i => i?.kind === "block")) === false && useHive(g, t, items.find(i => i?.kind === "food")) === false, "a block or food in hand is left alone");
  check(useHive(g, t, null) === true && g.inventory.count("honey") === 1, "empty hand on a full hive gives a Honey Jar");
  g.said.length = 0;
  check(useHive(g, t, null) === true && g.inventory.count("honey") === 1 && /empty/.test(g.said[0]), "the same hive right after is empty", g.said[0]);
  g.playTime = HONEY_EVERY - 1; g.said.length = 0;
  check(useHive(g, t, null) === true && g.inventory.count("honey") === 1 && /few minutes/.test(g.said[0]), "just under a day: not full yet", g.said[0]);
  g.playTime = HONEY_EVERY;
  check(useHive(g, t, null) === true && g.inventory.count("honey") === 2, "a day later it gives another jar");
  check(useHive(g, {...t, x: 6}, null) === true && g.inventory.count("honey") === 3, "another hive is full on its own");
  const full = stub(); full.inventory.slots.fill({id: ITEM.stone ?? 1, n: 1});
  check(useHive(full, {x: 1, y: 1, z: 1, id: ID.beehive}, null) === true && full.dropped.length === 1, "a full pack drops the jar at the player");
}
console.log(failures ? `${failures} FAILED` : "all passed");
process.exit(failures ? 1 : 0);
