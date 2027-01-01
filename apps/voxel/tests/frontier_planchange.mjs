// A plan change throws away only what changed (life.js Avatars.entry): after planChanged() every resident whose own places are the same keeps his entry, his route cache and his body; a resident whose
// places differ is remade (his hunger bar stays). Fails on the old code: every entry was remade on every plan change (the plan-version flush: 13 times a resident in 271 s on the page).
// Run: node tests/frontier_planchange.mjs
import {makeHeadTown} from "../src/game/frontier/match/headtown.js";

const TOWN = 1; // Coldfield, 63 villagers
const PROBE = "probe", MOVED_SPOT = [0, 0];
let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

const head = makeHeadTown({simId: "v7", townId: TOWN, work: true}), av = head.av, kept = head.entries.slice();
check(kept.length > 0, `${kept.length} residents have entries`);
for (const e of kept) e.paths.set(PROBE, e);

av.planChanged();
const again = kept.map(e => av.entry(e.person, e.town));
const same = again.filter((e, i) => e === kept[i] && e.paths.get(PROBE) === kept[i]);
check(same.length === kept.length, `plan changed, places the same: ${same.length} of ${kept.length} entries and route caches kept`);
check(again.every(e => e.planVersion === av.version), "...and each is stamped with the new plan version (no second look at the next frame)");

const victim = again[0], bar = {hunger: 7, saturation: 1};
victim.bar = bar; victim.places = {...victim.places, home: MOVED_SPOT};
av.planChanged();
const remade = av.entry(victim.person, victim.town), others = again.slice(1).map(e => av.entry(e.person, e.town));
check(remade !== victim && remade.places.home !== MOVED_SPOT, "plan changed, one resident's places differ: his entry is remade");
check(remade.bar === bar, "...and his hunger bar stays");
check(others.every((e, i) => e === again[i + 1]), "...and nobody else is remade");
console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
