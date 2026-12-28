// The trash slot (owner msg 295: "a trash slot in case I want to delete things too"): delete a stack, keep the last one, give it back (src/game/trash.js).
//   1. discard keeps a copy of the last stack, and the next delete replaces it;
//   2. trashFrom empties a pack slot or an armour slot and reports an empty slot as false;
//   3. restoreInto fills the pack, keeps what does not fit in the trash, and returns nothing when the trash is empty;
//   4. a tool comes back with its wear.
// Run: node tests/trash.mjs     Exit code 1 on a failure.
import {items, ITEM} from "../src/game/items.js";
import {Inventory, TOTAL_SLOTS, ARMOR_SLOTS} from "../src/game/inventory.js";
import {Trash, trashFrom} from "../src/game/trash.js";

let failed = 0;
const check = (ok, label, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label, info); };

/* 1. discard */
const t = new Trash();
check(t.last === null, "a new trash is empty");
const stack = {id: ITEM.stone, n: 12};
t.discard(stack);
stack.n = 1;
check(t.last.n === 12 && t.last.id === ITEM.stone, "discard keeps a copy (the original is not shared)", JSON.stringify(t.last));
t.discard({id: ITEM.coal, n: 3});
check(t.last.id === ITEM.coal && t.last.n === 3, "the next delete replaces the last one");

/* 2. trashFrom on the pack and on armour */
const inv = new Inventory();
inv.slots[5] = {id: ITEM.stone, n: 40};
const t2 = new Trash();
check(trashFrom(t2, inv.slots, 5) === true && inv.slots[5] === null && t2.last.n === 40, "trashFrom empties a pack slot into the trash");
check(trashFrom(t2, inv.slots, 6) === false && t2.last.n === 40, "an empty slot deletes nothing and keeps the last stack");
const armorSlot = ARMOR_SLOTS[0];
const piece = items.find(d => d && d.kind === "armor" && d.slot === armorSlot);
const armorId = ITEM[piece.key];
inv.armor[armorSlot] = {id: armorId, n: 1};
check(trashFrom(t2, inv.armor, armorSlot) === true && inv.armor[armorSlot] === null && t2.last.id === armorId, `trashFrom empties an armour slot (${piece.key})`);

/* 3. restoreInto */
const t3 = new Trash(), inv3 = new Inventory();
check(t3.restoreInto(inv3) === 0, "restoring from an empty trash gives nothing");
t3.discard({id: ITEM.stone, n: 12});
check(t3.restoreInto(inv3) === 12 && inv3.count("stone") === 12 && t3.last === null, "restore puts the whole stack back and empties the trash");
const full = new Inventory();
for (let i = 0; i < TOTAL_SLOTS; i++) full.slots[i] = {id: ITEM.coal, n: 1};
full.slots[0] = {id: ITEM.stone, n: 60};
t3.discard({id: ITEM.stone, n: 10});
const back = t3.restoreInto(full);
check(back === 4 && full.slots[0].n === 64 && t3.last.n === 6, "a pack with room for 4 takes 4 and the trash keeps the other 6", `back=${back} left=${t3.last?.n}`);
check(t3.restoreInto(full) === 0 && t3.last.n === 6, "a full pack takes nothing and the trash is unchanged");

/* 4. a tool keeps its wear */
const pickKey = Object.keys(ITEM).find(k => /pickaxe/.test(k));
const t4 = new Trash(), inv4 = new Inventory();
t4.discard({id: ITEM[pickKey], n: 1, dur: 7});
t4.restoreInto(inv4);
check(inv4.slots.some(s => s && s.id === ITEM[pickKey] && s.dur === 7), `${pickKey} comes back with its wear (dur 7)`);

console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
