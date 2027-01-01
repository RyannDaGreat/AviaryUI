// kernel12: the far-arm switch string of a near-town run is never silently empty (neartown.js switchStringOf, applyFarSwitches).
import assert from "node:assert/strict";
import {switchStringOf} from "../src/game/frontier/match/neartown.js";

const none = () => null;
assert.equal(switchStringOf("noSpoil=1,farmField=1", none), "noSpoil=1,farmField=1");
assert.equal(switchStringOf("far.txt", () => "noSpoil=1\n"), "noSpoil=1");
assert.throws(() => switchStringOf("missing.txt", none), /switch file not found: missing\.txt/);
assert.throws(() => switchStringOf("", none), /switch file not found: /); // `$(cat missing)` gives "": never "no switches"
assert.throws(() => switchStringOf("empty.txt", () => "\n"), /switch file holds no switch string: empty\.txt/);
console.log("ok switchstring: 5 checks");
