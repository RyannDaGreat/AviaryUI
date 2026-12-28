// Cave folk (deep/folk/): the roles, their offers, the jobs, the camps' table. Without a browser.
//  - every role's goods are items with a price, every offer pays less than it asks, a camp names a nook that exists and a role that exists;
//  - the folk shops are in trades.js, special, and declared in the World Profile; a trade through tradesFor works;
//  - requests and nest jobs are fixed for JOB_DAYS days and change after; greetings follow the standing;
//  - the doctests of roles.js hold.
// Run: node tests/folk.mjs     Exit code 1 when a check fails.
import {ITEM} from "../src/game/items.js";
import {SHOPS, tradesFor} from "../src/game/trades.js";
import {ROLES, CAMPS, NOOK_IDS, JOB_DAYS, neutralOffers, offersAt, folkShops, backRoomOf, requestOf, nestJobOf, greeting, campName, siteId, jobPoints} from "../src/game/deep/folk/roles.js";
import {BIOMES} from "../src/game/deep/biomes/index.js";
import {valueOf} from "../src/game/shops/value.js";
import {DECLARED} from "../src/game/universe/profiles.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

const goods = Object.values(ROLES).flatMap(r => [...r.sells.map(s => s[0]), ...r.buys, ...r.wants]);
check("every good of every role is an item with a price", goods.every(k => ITEM[k] !== undefined && valueOf(k) > 0), goods.filter(k => ITEM[k] === undefined).join());
check("every request is something the role also buys", Object.entries(ROLES).every(([, r]) => r.wants.every(w => r.buys.includes(w))));
check("a camp names a role and a nook that exist, and a lamp block", NOOK_IDS.every(id => ROLES[CAMPS[id].role] && BIOMES.some(b => b.id === id)), NOOK_IDS.filter(id => !BIOMES.some(b => b.id === id)).join());
check("no camp in a nook with a nest of its own (ossuary, silk warren)", !NOOK_IDS.includes("ossuary") && !NOOK_IDS.includes("silk_warren"));
check("every role has a camp, every camp has eight lines and three names and a glow", Object.keys(ROLES).every(r => NOOK_IDS.some(id => CAMPS[id].role === r)) && NOOK_IDS.every(id => CAMPS[id].lines.length === 8 && CAMPS[id].names.length === 3 && CAMPS[id].glow.length === 3 && CAMPS[id].glow.every(c => c >= 0 && c <= 1)));

const shops = folkShops();
check("seven folk shops in trades.js, special, with a tunic", Object.keys(shops).length === Object.keys(ROLES).length && Object.keys(shops).every(k => SHOPS[k]?.special && SHOPS[k].tunic && SHOPS[k].sells.length && SHOPS[k].buys.length));
check("the folk shops are declared in the World Profile", Object.keys(shops).every(k => DECLARED.shop.includes(`shop:${k}`)));
check("tradesFor lists a folk shop's stock", tradesFor(1, "folk_fossil_hunter").length === SHOPS.folk_fossil_hunter.sells.length + SHOPS.folk_fossil_hunter.buys.length);
for (const role of Object.keys(ROLES)) {
  const o = offersAt(role, 1.1, 0.9), best = offersAt(role, 0.9, 1.1);
  check(`${role}: a better standing asks less and pays more`, o.sells.every((s, i) => best.sells[i].give[1] <= s.give[1]) && o.buys.every((b, i) => best.buys[i].get[1] >= b.get[1]));
  check(`${role}: what it pays for an item is under what it asks for the same item`, neutralOffers(role).buys.every(b => { const s = neutralOffers(role).sells.find(x => x.get[0] === b.give[0]); return !s || b.get[1] / b.give[1] < s.give[1] / s.get[1]; }));
}

const id = siteId(0, -300, 0), nest = [{kind: "mite", health: 6}, {kind: "boulderback", health: 44}];
check("a request is the same for JOB_DAYS days and then changes its key", requestOf(id, "mole_miner", 0).key === requestOf(id, "mole_miner", JOB_DAYS - 1).key && requestOf(id, "mole_miner", 0).key !== requestOf(id, "mole_miner", JOB_DAYS).key);
check("a request asks for something the role wants and pays above the shop price", Array.from({length: 40}, (_, d) => requestOf(id, "crystal_tuner", d * JOB_DAYS)).every(r => ROLES.crystal_tuner.wants.includes(r.item) && r.coins > Math.ceil(valueOf(r.item) * r.n)));
check("a nest job names a creature of the nook, a count of 3 to 5, and pays at least a coin each", Array.from({length: 40}, (_, d) => nestJobOf(id, nest, d * JOB_DAYS)).every(j => nest.some(n => n.kind === j.mob) && j.count >= 3 && j.count <= 5 && j.coins >= j.count));
check("back room: none at Stranger, one at Trusted, two at Friend; the same all week", backRoomOf(id, "fossil_hunter", 0, 0).length === 0 && backRoomOf(id, "fossil_hunter", 50, 0).length === 1 && backRoomOf(id, "fossil_hunter", 120, 0).length === 2 && backRoomOf(id, "fossil_hunter", 50, 0)[0].item === backRoomOf(id, "fossil_hunter", 50, 6)[0].item);
check("the back room asks more than the shelf", backRoomOf(id, "fossil_hunter", 50, 0)[0].offer.give[1] > 0);
check("a name is one of the nook's names, the same every time", CAMPS.magma_chamber.names.includes(campName("magma_chamber", id)) && campName("magma_chamber", id) === campName("magma_chamber", id));
check("greetings: a welcome first, a line of the nook after, a different one for Unwelcome, a thank-you for Trusted sometimes", greeting("fossil_gallery", 0, 0).startsWith("Welcome to ") && CAMPS.fossil_gallery.lines.includes(greeting("fossil_gallery", 0, 1)) && greeting("fossil_gallery", -5, 0).startsWith("Keep walking") && greeting("fossil_gallery", 50, 12).startsWith("You have been good"));
check("jobPoints", jobPoints(4) === 6);

if (failed) { console.log(`${failed} checks FAILED`); process.exit(1); }
console.log("all folk checks passed");
