// The trade window says plainly what is missing and what the price is (owner msg 295).
// Run: node tests/tradetext.mjs     Exit code 1 when a check fails.
import {shortSentence, shortText} from "../src/game/tradetext.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

check("no coins against a price of twelve", shortText("gnome_coin", 12, 0) === "Costs 12 Brass Coin. You have 0, so you need 12 more.", shortText("gnome_coin", 12, 0));
check("some coins", shortSentence("Brass Coin", 12, 9).endsWith("you need 3 more."));
console.log(failed ? `${failed} checks failed` : "all trade text checks passed");
process.exit(failed ? 1 : 0);
