// econ13 (theory19's HH2 R1, R2 and R3, main's order, not approved by the owner; far only): three switches of the feed rule (help.js feedHungry), all default 0.
//   R1 giftPerPerson: a household with a hungry member that lacks ANY meal is a recipient (off: it must lack half a month of its meals, so a merged household of 9 holding 1.2 of 2.2 meals got nothing).
//   R2 giftToLack: kin give up to the lack from everything above their own cover (off: every donor gives half of that surplus).
//   R3 giftFromLarder: a donor household gives from its whole larder (off: only the giver's own store moves, though the household's food is what he "may give").
// Run: node apps/voxel/tests/frontier_giftswitches.mjs   (fails on the code before the switches: no gift under R1, half a gift under R2, nothing under R3)
import {iterations} from "../src/game/frontier/index.js";
import {ID, G, GOOD, Q, mealsPerUnit} from "../src/game/frontier/v9/data.js";
import {feedHungry, isRecipient, donorShare} from "../src/game/frontier/v9/help.js";
import {heldMeals} from "../src/game/frontier/v9/goods.js";
import {poolsOf} from "../src/game/frontier/v9/sim.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const HUNGRY = 0.9, HELD_SHARE = 0.6, SURPLUS_MONTHS = 1.5, STOCK_MONTHS = 10; // HUNGRY: above feed.hungerMin; HELD_SHARE: the recipient holds 0.6 of a month (above the shortShare line 0.5); SURPLUS_MONTHS: the kin donor's surplus over his cover, in recipient months; STOCK_MONTHS: "plenty": months of the donor household's meals held as wheat
check(ID.v9.giftPerPerson === 1 && ID.v9.giftToLack === 0 && ID.v9.giftFromLarder === 1, "defaults: giftPerPerson and giftFromLarder on (main's ruling), giftToLack off");
check(isRecipient(1.0, 2.2, 0.5, false) === false && isRecipient(1.0, 2.2, 0.5, true) === true && isRecipient(0, 2.2, 0.5, true) === false, "isRecipient: per person asks for any lack, the old rule for half a month");
check(donorShare(true, true, 0.5) === 1 && donorShare(false, true, 0.5) === 0.5 && donorShare(true, false, 0.5) === 0.5, "donorShare: 1 only for kin with the switch on");

/** Command. A fresh far world, feed on, kiln and homeBake on (wheat bakes at home), everyone's stores empty; returns the recipient pool, its holder, the donor and his pool. The donor is the holder's parent (kin). The donor's household has a minor in it when the town has one. */
function setup(name) {
  ID.v9.giftFromLarder = 0; // explicit off: R1 and R2 are tested alone (R3 is on by default); the R3 checks set it themselves after setup()
  ID.v9.feed.on = 1; ID.v9.kiln = 1; ID.v9.homeBake = 1; ID.v9.giftWheat = 1; GOOD.grain.food = 0;
  const sim = iterations.v9.create(name), w = sim.world, t = w.towns[0], list = w.living.filter(p => p.town === t.id && p.alive && p.away < 0);
  for (const p of list) p.hold.fill(0);
  for (const c of Object.keys(t.claims)) t.claims[c] = [];
  const pools = poolsOf(w, list), grown = pools.all.filter(p => p.adults.length > 0), taker = grown[0];
  const giverPool = grown.find(p => p !== taker && p.members.length >= 2) ?? grown.find(p => p !== taker), giver = giverPool.adults[0];
  const holder = taker.adults.reduce((a, b) => (b.coin > a.coin ? b : a));
  giver.tr.kind = 1; holder.mother = giver.id;
  for (const m of taker.members) m.hunger = HUNGRY;
  return {w, t, list, pools, taker, giverPool, giver, holder};
}
/** Command. Runs the feed rule once; returns the meals given to the recipient household (other empty households in the town are fed too, they do not count). */
function feedTaker(S) { feedHungry(S.w, S.t, S.list, S.pools); return S.w.events.filter(e => e.kind === "gift" && e.actors[1] === S.holder.id).reduce((a, e) => a + e.data.meals, 0); }
const wheatFor = meals => Math.round(meals / mealsPerUnit(G.grain) * Q); // centi-units of wheat worth `meals` once baked (read after setup() has switched the kiln on)

// R1: the recipient holds 0.6 of a month of meals (the s7 shape: 1.1-1.4 of 2.2), a kin donor with plenty of wheat
const r1Setup = name => { const s = setup(name); s.holder.hold[G.grain] = wheatFor(HELD_SHARE * s.taker.meals); s.giver.hold[G.grain] = wheatFor(STOCK_MONTHS * s.giverPool.meals); return s; };
let S = r1Setup("t-giftswitches-r1");
check(Math.abs(heldMeals(S.taker.members, S.taker.packs) / S.taker.meals - HELD_SHARE) < 0.05,"setup: the recipient holds about " + HELD_SHARE + " of a month of its meals");
ID.v9.giftPerPerson = 0;
let given = feedTaker(S);
check(given === 0, "giftPerPerson off: a household holding more than half a month gets no gift (" + given.toFixed(2) + " meals)");
S = r1Setup("t-giftswitches-r1"); ID.v9.giftPerPerson = 1; // the same world name: the same world
given = feedTaker(S);
check(given > 0, "giftPerPerson on: the same household is fed by the kin donor, as a gift event (" + given.toFixed(2) + " meals)");
ID.v9.giftPerPerson = 0;

// R2: an empty recipient household (lack = its month of meals), a kin donor whose surplus over his cover is 1.5 recipient months
const r2Setup = name => { const s = setup(name); s.giver.hold[G.grain] = wheatFor(s.giverPool.meals * ID.v9.feed.keepMonths + SURPLUS_MONTHS * s.taker.meals); return s; };
S = r2Setup("t-giftswitches-r2"); const lack = S.taker.meals; ID.v9.giftToLack = 0;
const halfGiven = feedTaker(S);
check(Math.abs(halfGiven - ID.v9.feed.share * SURPLUS_MONTHS * lack) < 0.05 * lack, "giftToLack off: the kin donor gives half his surplus (" + halfGiven.toFixed(2) + " meals of a lack of " + lack.toFixed(2) + ")");
S = r2Setup("t-giftswitches-r2"); ID.v9.giftToLack = 1;
const fullGiven = feedTaker(S);
check(Math.abs(fullGiven - lack) < 0.05 * lack, "giftToLack on: the kin donor gives up to the lack (" + fullGiven.toFixed(2) + " of " + lack.toFixed(2) + ")");
S = r2Setup("t-giftswitches-r2"); S.holder.mother = -1; ID.v9.giftToLack = 1; // not kin any more: the half stays
const strangerGiven = feedTaker(S);check(strangerGiven < fullGiven - 0.05 * lack, "giftToLack on, donor not kin: still the old half (" + strangerGiven.toFixed(2) + " meals)");
ID.v9.giftToLack = 0;

// R3: the donor household's food is held by a member who is not a donor himself (a minor), not by the giver (the 733-872 gifts that moved nothing)
const r3Setup = name => { const s = setup(name), other = s.giverPool.members.find(m => m !== s.giver); if (other) { other.hold[G.grain] = wheatFor(STOCK_MONTHS * s.giverPool.meals); other.tr.kind = 0; } return {...s, other}; }; // the holder of the food is a minor or an adult who would not give (kindEnough says no): not a donor himself
S = r3Setup("t-giftswitches-r3"); check(!!S.other, "setup: the donor household has a second member who holds the food"); ID.v9.giftFromLarder = 0;
given = feedTaker(S);
check(given === 0, "giftFromLarder off: the giver holds nothing, so the household's food (a minor's) moves nothing (" + given.toFixed(2) + ")");
S = r3Setup("t-giftswitches-r3"); ID.v9.giftFromLarder = 1;
given = feedTaker(S);
check(given > 0 && S.other.hold[G.grain] < wheatFor(STOCK_MONTHS * S.giverPool.meals), "giftFromLarder on: the minor's food is given (" + given.toFixed(2) + " meals)");
ID.v9.giftFromLarder = 0;
if (failed) { console.log(failed, "FAILED"); process.exit(1); }
console.log("all ok");
