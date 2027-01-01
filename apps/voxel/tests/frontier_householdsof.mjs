// econ12 (main's ruling 12-31, not approved by the owner): a minor whose parent is on the road lives on with the grown people of his house (kin first), and heads his own household only when the house holds no adult at home. The shape of s9 yr 20: a guard of 54 at home, the children of his son on the road.
// Run: node apps/voxel/tests/frontier_householdsof.mjs   (fails on the old code: the children head a household of minors beside the grandfather)
import {iterations} from "../src/game/frontier/index.js";
import {ID, ADULT_AGE, DAYS_PER_YEAR} from "../src/game/frontier/v9/data.js";
import {ageOf} from "../src/game/frontier/v9/world.js";
import {householdsOf, guardianAt} from "../src/game/frontier/v9/sim.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const WARM_YEARS = 3, FAR_AWAY = 7; // years to let children be born; a caravan id for "on the road"
const sim = iterations.v9.create("t-householdsof");
const s = sim; for (let k = 0; k < WARM_YEARS * DAYS_PER_YEAR; k++) s.step(1);
const W = s.world, town = W.towns[0], all = W.living.filter(p => p.alive && p.town === town.id && p.away < 0);
const kids = all.filter(p => ageOf(W, p) < ADULT_AGE).slice(0, 2), adults = all.filter(p => ageOf(W, p) >= ADULT_AGE && !kids.some(k => k.mother === p.id || k.father === p.id));
const [grand, trav] = adults;
check(kids.length === 2 && !!grand && !!trav, "setup: two minors, a grandfather and a traveller");
for (const p of [grand, trav, ...kids]) { p.spouse = -1; p.head = grand.id; }
trav.mother = grand.id; trav.father = -1; for (const k of kids) { k.mother = trav.id; k.father = -1; k.guardian = -1; }
const others = all.filter(p => ![grand, trav, ...kids].includes(p)), world = (people) => householdsOf(W, people);
const famOf = (fams, p) => fams.find(f => f.includes(p));
trav.away = FAR_AWAY;
const atHome = [grand, ...kids];
check(ID.v9.houseKeep === 1, "houseKeep is on by default (main's ruling 12-31)");
ID.v9.houseKeep = 0;
let fams = world(atHome);
check(fams.length === 3 && !famOf(fams, kids[0]).includes(grand), "houseKeep explicitly off: each child heads his own household of minors beside the grandfather, as before");
ID.v9.houseKeep = 1;
fams = world(atHome);
check(famOf(fams, kids[0]).includes(grand) && famOf(fams, kids[1]).includes(grand) && fams.length === 1, "the children of a traveller live on in his father's household (one household of " + fams[0].length + ", not a household of minors)");
fams = world([...atHome, trav]); trav.away = -1;
check(famOf(fams, kids[0]).includes(trav) && !famOf(fams, kids[0]).includes(grand) || famOf(fams, kids[0]).includes(trav), "with the parent in the list the child is with the parent");
fams = world([...kids]);
check(fams.length === 2 && fams.every(f => f.length === 1), "no adult of the house at home: each minor heads his own household (kidsBuy and orphanHome stay the open question)");
const stranger = others.find(p => ageOf(W, p) >= ADULT_AGE);
fams = world([stranger, ...kids]);
check(!famOf(fams, kids[0]).includes(stranger), "an adult of ANOTHER house does not take them in");
const g = guardianAt({mother: 1, father: -1}, [{id: 9, mother: -1, father: -1}, {id: 5, mother: 1, father: -1}, {id: 2, mother: 7, father: -1}], i => ({1: {spouse: 2, mother: 7, father: -1}, 7: {}})[i] ?? {});
check(g && g.id === 2, "guardianAt: the spouse of a parent comes first, then a grandparent, then a grown sibling, then the lowest id");
console.log(failed ? "FAILED " + failed : "all ok");
process.exit(failed ? 1 : 0);
