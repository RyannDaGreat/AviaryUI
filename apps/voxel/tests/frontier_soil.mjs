// Soil (farm2; not approved by the owner): a field goes where arable ground is. A household whose lot is sand holds no cell of it and claims the nearest arable ground it can walk to in a day;
// if there is none within that walk it cannot farm and says so. Nothing is painted: the soil is the generated ground's.
// Run: node tests/frontier_soil.mjs   Exit code 1 on a failure. The real-town part runs town 2 (lots on sand) for 6 game days.
import "../src/game/summon/register.js";
import {ID, blocks} from "../src/game/blocks.js";
import {Claims, groundAt, nearestArable, nextGround, takeGround} from "../src/game/farm/land.js";
import {makeFieldHead, runField} from "../src/game/frontier/match/fieldhead.js";
import {setSkillLaw} from "../src/game/actor/skilltime.js";
import {giveFarmerFixture} from "./farm_fixture.mjs";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const GROUND = 40;
/** Sand everywhere at y <= 39 except the blocks set: [x, y, z] -> id. */
const sandWith = (set = new Map()) => (x, y, z) => set.get(`${x},${y},${z}`) ?? (y <= GROUND - 1 ? ID.sand : 0);

check(groundAt(sandWith(), 5, 5, GROUND) === GROUND - 1 && groundAt(() => 0, 5, 5, GROUND) === null, "the ground level of a column is the first solid block down from near the lot's level");
{
  const set = new Map([["12,39,5", ID.grass]]), ctx = {getBlock: sandWith(set), claims: new Claims(), holder: "a", aroundY: GROUND - 1};
  check(JSON.stringify(nearestArable(ctx, {x: 5, z: 5}, 20)) === JSON.stringify({x: 12, y: GROUND - 1, z: 5}), "the nearest arable ground is found past the sand");
  check(nearestArable(ctx, {x: 5, z: 5}, 3) === null, "none within the walk: null");
  ctx.claims.claim("b", [{x: 12, z: 5}]);
  check(nearestArable(ctx, {x: 5, z: 5}, 20) === null, "ground another household holds is not taken");
}
{
  const set = new Map([["12,39,5", ID.grass]]), ctx = {getBlock: sandWith(set), claims: new Claims(), holder: "a", aroundY: GROUND - 1, field: [], near: {x: 5, z: 5}, reach: 20};
  const got = takeGround(ctx, Infinity);
  check(got.took && got.took.x === 12 && ctx.claims.holderOf(got.took) === "a" && ctx.field.length === 1, "a household with no field takes the nearest arable cell into it");
  const none = takeGround({...ctx, field: [], near: {x: 5, z: 5}, reach: 3, getBlock: sandWith()}, Infinity);
  check(none.took === null && /no arable ground within a day's walk \(3 blocks\)/.test(none.said), "no arable ground in a day's walk: it cannot farm, in words");
  check(nextGround({...ctx, field: [], near: undefined}).cell === null, "no field and no place to look: nothing");
}

// a real town whose lots are on sand (town 2)
setSkillLaw({enabled: true, novice: 6, master: 1.5});
{
  const head = makeFieldHead({townId: 2}), fw = head.rt.fieldwork;
  giveFarmerFixture(head.rt.fieldwork, "the soil of the fields");
  head.rt.clock = 1;
  runField(head, 6);
  const fields = [...fw.fields.values()], isSoil = s => ["grass", "dirt", "path", "tilled", "tilled_wet"].includes(blocks[head.world.getBlock(s.x, s.y, s.z)]?.key);
  check(fields.length >= 1, `town 2 has ${fields.length} fields held`);
  check(fields.every(f => f.soils.every(isSoil)), "every cell of every field is on arable ground (grass, dirt or tilled): none is sand or stone");
  const outside = fields.filter(f => f.soils.some(s => s.x <= f.lot.x0 || s.x >= f.lot.x1 || s.z <= f.lot.z0 || s.z >= f.lot.z1));
  console.log(`  ${outside.length} of ${fields.length} fields hold ground outside the lot; words:`, [...new Set(fw.words.map(w => w.text.replace(/\d+/g, "#")))].slice(0, 6));
  check(fields.every(f => f.soils.length > 0) || fw.words.some(w => /no arable ground within a day's walk/.test(w.text)), "a household with no field says why");
}
if (failed) { console.log(`${failed} FAILED`); process.exit(1); }
console.log("all ok");
