// The farm rigs hold drops in the PAGE's drop list (effects.js Drops), not a bare DropList: the page's class once lost the tag of a drop
// (add(stack, p, v) without the 4th argument), so a farmer who takes only his own field's drops (ownOnly) found none: 'has nothing to pick up' on the real page while the rigs passed.
import * as THREE from "three";
import {Drops} from "../src/game/effects.js";
import {ITEM} from "../src/game/items.js";
import {makeHeadTown, makeSim} from "../src/game/frontier/match/headtown.js";
import {addFieldWork} from "../src/game/frontier/match/fieldhead.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const FEET = [0.5, 0, 0.5], AGED = 10, TAG = "field:1,2";

{ // the page's own class keeps the tag of a drop (spawn passes it on to add)
  const world = {terrain: {}, getBlock: (x, y) => (y < 0 ? 1 : 0), minY: -64}, drops = new Drops(new THREE.Scene(), world, new Uint8Array(4), {origin: [0, 0, 0], originListeners: []});
  drops.spawn({id: ITEM.dirt, n: 1}, [0.5, 0.2, 0.5], [0, 0, 0], TAG);
  drops.age(AGED);
  check(drops.list[0].tag === TAG, `a drop spawned with the tag "${TAG}" lies with it (page Drops), has ${drops.list[0].tag}`);
  check(drops.pickableAt(FEET, TAG).length === 1, "a picker who takes only that tag finds the drop");
  check(drops.pickableAt(FEET, "field:9,9").length === 0, "a picker of another tag finds none");
}
{ // the near rig's farm town holds its drops in that class
  const {sim} = makeSim("v9"), head = addFieldWork(makeHeadTown({simId: "v9", townId: 0, sim, work: true}));
  check(head.rt.g.drops instanceof Drops, "the farm rig's rt.g.drops is the page's Drops class");
}
console.log(failed ? `${failed} FAILED` : "all farm page drops checks pass");
process.exit(failed ? 1 : 0);
