// The Front's soldier kit (src/game/front/kit.js): a survival player who warps to a mission gets a gun and rounds once, never twice; creative players get nothing.
// Run: node tests/front_kit.mjs     Exit code 1 on a failure.
import {giveKit, missing, KIT} from "../src/game/front/kit.js";
import {Inventory} from "../src/game/inventory.js";
import {ITEM} from "../src/game/items.js";

let failed = 0;
const eq = (a, b, label) => { if (JSON.stringify(a) !== JSON.stringify(b)) { failed++; console.log("FAIL", label, JSON.stringify(a), "!=", JSON.stringify(b)); } else console.log("ok  ", label); };

eq(missing([["gun", 1], ["rounds", 100]], key => ({gun: 1, rounds: 40})[key]), [["rounds", 60]], "missing: only what is short");

const game = mode => ({player: {mode}, inventory: new Inventory()});
const survivor = game("survival");
eq(giveKit(survivor), "a soldier's kit is in your pack", "survival: kit given and said");
eq([survivor.inventory.count("buzz_smg"), survivor.inventory.count("rnd_light")], [1, 120], "survival: a gun and rounds");
eq(giveKit(survivor), "", "survival: a second warp gives nothing again");
survivor.inventory.remove("rnd_light", 100);
giveKit(survivor);
eq(survivor.inventory.count("rnd_light"), 120, "survival: spent rounds are topped up");
const maker = game("creative");
eq([giveKit(maker), maker.inventory.count("buzz_smg")], ["", 0], "creative: nothing");
eq(KIT.every(([key]) => ITEM[key] !== undefined), true, "every kit item exists");

console.log(failed ? `${failed} failed` : "front kit: ok");
process.exit(failed ? 1 : 0);
