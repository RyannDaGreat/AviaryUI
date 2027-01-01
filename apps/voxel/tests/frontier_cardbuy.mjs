// Playtest8 item 5 (market11; not approved by the owner): the card of a LEFT-clicked villager offers Buy, as the right-click menu does (FrontierPerson.svelte). The UI is Svelte (not run in node): this test compiles the three components
// and checks that the dock card asks the stall desk what the villager sells, shows the Buy button for it, and that App.svelte hands the dock the function that opens the Buy window.
// Run: node tests/frontier_cardbuy.mjs
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {compile} from "svelte/compiler";

const read = path => readFileSync(new URL(`../src/ui/${path}`, import.meta.url), "utf8");
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };

for (const file of ["FrontierDock.svelte", "FrontierStall.svelte", "FrontierPerson.svelte"]) {
  test(`${file} compiles`, () => { const result = compile(read(file), {filename: file, generate: "client"}); assert.ok(result.js.code.length > 0); });
}
test("the left-click card has a Buy button for what the villager sells", () => {
  const dock = read("FrontierDock.svelte");
  assert.match(dock, /let \{game, onopen, onbuy\} = \$props\(\)/, "the dock takes onbuy");
  assert.match(dock, /stalls\.offer\(card\.id\)/, "the card asks the stall desk what they sell");
  assert.match(dock, /onclick=\{\(\) => onbuy\(card\.id\)\}[^]*Buy \{forSale\.good\}/, "the button opens the Buy window for the picked villager");
});
test("App.svelte opens the Buy window from the dock", () => {
  assert.match(read("App.svelte"), /<FrontierDock [^\n]*onbuy=\{id => openDialog\("frontierstall", \{id\}\)\}/);
});
console.log(`${passed} passed`);
