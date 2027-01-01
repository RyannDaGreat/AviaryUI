// econ11 (main's ruling 12-31, not approved by the owner): giftWheat is ON by default. The feed rule (help.js feedHungry, kin first, then ties) counted a donor's wheat as his meals ("may give") but moveFood moved none of it: a kin donor holding only wheat gave 0.0 meals
// (the traced later-famine children of old s7 town 4 and 12 of 16 dead households with a donor; deaths years 6-20 on the cover opening fell from 27 to 1 with the switch on).
// Here: a far world with feed, kiln and homeBake on and the switch left at its DEFAULT. A donor who holds only wheat feeds a hungry kin household, the gift is an event with a named giver and wheat meals, and the donor keeps his own cover.
// Run: node apps/voxel/tests/frontier_giftwheat.mjs   (fails with giftWheat default 0)
import {iterations} from "../src/game/frontier/index.js";
import {ID, G, GOOD, Q} from "../src/game/frontier/v9/data.js";
import {feedHungry, edibleMeals} from "../src/game/frontier/v9/help.js";
import {heldMeals} from "../src/game/frontier/v9/goods.js";
import {poolsOf} from "../src/game/frontier/v9/sim.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const DONOR_WHEAT = 300, HUNGRY = 0.9; // units of wheat the donor holds (far more than his cover); hunger level of the recipients (feed rule needs at least feed.hungerMin)
check(ID.v9.giftWheat === 1, "giftWheat is on by default");
ID.v9.feed.on = 1; ID.v9.kiln = 1; ID.v9.homeBake = 1; GOOD.grain.food = 0; // the kiln: wheat is no food, three wheat bake a loaf; homeBake: a household bakes the wheat it holds
const sim = iterations.v9.create("t-giftwheat"), w = sim.world, t = w.towns[0], list = w.living.filter(p => p.town === t.id && p.alive && p.away < 0);
for (const p of list) p.hold.fill(0);
for (const c of Object.keys(t.claims)) t.claims[c] = [];
const pools = poolsOf(w, list), grown = pools.all.filter(p => p.adults.length > 0), taker = grown[0], giverPool = grown.find(p => p !== taker), giver = giverPool.adults[0];
const holder = taker.adults.reduce((a, b) => (b.coin > a.coin ? b : a));
giver.hold[G.grain] = DONOR_WHEAT * Q; giver.tr.kind = 1; holder.mother = giver.id; // a kin donor of the recipient household (isKin: parent of the holder)
for (const m of taker.members) m.hunger = HUNGRY;
const coverBefore = ID.v9.feed.keepMonths * giverPool.meals;
check(edibleMeals(taker.members) === 0 && heldMeals(taker.members, taker.packs) === 0, "the hungry household holds no food");
const given = feedHungry(w, t, list, pools), gift = w.events.filter(e => e.kind === "gift").find(e => e.actors[0] === giver.id && e.actors[1] === holder.id);
check(given > 0, "a donor who holds only wheat feeds the hungry household (" + given.toFixed(2) + " meals)");
check(!!gift && gift.data.wheatMeals > 0 && gift.data.kin === true, "the gift is an event with a named giver (" + giver.id + "), the receiver and its wheat meals" + (gift ? " (" + gift.data.wheatMeals + ")" : ""));
check(heldMeals(giverPool.members, giverPool.packs) >= coverBefore, "the donor keeps his household's own cover (" + heldMeals(giverPool.members, giverPool.packs).toFixed(1) + " meals against " + coverBefore.toFixed(1) + ")");
check(heldMeals(taker.members, taker.packs) > 0, "the hungry household now holds meals it can bake");
// no silent path: giftWheat on and homeBake off (wheat is no meal): feedHungry says so, once per world (fails on the code before econ12: no event)
ID.v9.homeBake = 0;
const sim2 = iterations.v9.create("t-giftwheat-idle"), w2 = sim2.world, t2 = w2.towns[0], list2 = w2.living.filter(p => p.town === t2.id && p.alive && p.away < 0);
feedHungry(w2, t2, list2, poolsOf(w2, list2)); feedHungry(w2, t2, list2, poolsOf(w2, list2));
check(w2.events.filter(e => e.kind === "gift_wheat_idle").length === 1, "giftWheat on, homeBake off: one gift_wheat_idle event per world, not silent");
if (failed) { console.log(failed, "FAILED"); process.exit(1); }
console.log("all ok");
