// The Underworld coaster grid (coasters/plan.js UNDERWORLD, ERA_UNDERWORLD), reserve first, design later: older worlds have none; every cell of a new world holds a zone (a pure function of the seed: no terrain, no flight)
// that every other kind gives way to as a plain rectangle (the station square: it ranks first, asks for no kind); nothing is designed at the world's start nor for a column that misses the zone; the course is designed on demand, the same whoever asks first,
// wholly inside its zone, its stations inside the station square and its surface part clear of every village, town and city; the cart rides it; it has a plan card; its deep rows are a vast site; Places finds it.
// Run: node tests/underworld.mjs     Exit code 1 when a check fails. About three minutes.
import {planAt, plansOverlapping, structuresIn, structureTop, cellsAround} from "../src/game/structures.js";
import {NATURAL} from "../src/game/structures/kinds.js";
import {cardsOf} from "../src/game/structures/cards.js";
import {createTerrain} from "../src/game/terrain.js";
import {placeKinds} from "../src/game/places.js";
import {UNDERWORLD, underworldZone, underworldZoneAt, sitesByDistance, within, shrink, boundsOf, headingsToward, surfaceOnly, STATION_REACH, clearanceIn3d, samplesOf, STANDING_KINDS} from "../src/game/coasters/plan.js";
import {Track} from "../src/game/rails/track.js";
import {collides} from "../src/game/coasters/fit.js";
import {priorityOf, pairMayOverlap, neverYields, footprintOf, footprintsMeet, marginFor} from "../src/game/structures/claims.js";
import {rectsOverlap} from "../src/game/structures/kit.js";
import {rideCheck} from "../src/game/coasters/ridecheck.js";
import {siteOfPlan} from "../src/game/vast/hell/kind.js";
import {ERA_VARIETY, ERA_UNDERWORLD, CURRENT_ERA} from "../src/game/world/era.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };
const SEED = 1, CELLS = [[0, 0], [-1, 0], [0, -1], [-1, -1]], C = UNDERWORLD.cell, K = UNDERWORLD.keep, drive = it => { let r = it.next(); while (!r.done) r = it.next(); return r.value; };
const SETTLEMENTS = ["village", "town", "city"], STATION_ARC = 42; // the first blocks of the course: the station and the straight that leaves it (coasters/plan.js STATION_REACH)

check("era: a new world is still era 27 (the Underworld coasters are off by default); era 28 has them", CURRENT_ERA === ERA_VARIETY && ERA_UNDERWORLD > ERA_VARIETY);
check("lattice: the middle first, nine sites in a 20 block square of step 10", JSON.stringify(sitesByDistance([0, 0], [-10, -10, 10, 10], 10)[0]) === "[0,0]" && sitesByDistance([0, 0], [-10, -10, 10, 10], 10).length === 9);
const O = {cell: 8192, zone: 3000, station: 400, lead: 300, keep: 600, scatter: 500};
check("zone: a pure function of the cell and the seeded fractions (the doctest cases)", JSON.stringify(underworldZone(0, 0, O, [0, 0, 0])) === '{"rect":[600,0,3599,2999],"square":[900,300,1299,699]}' && JSON.stringify(underworldZone(-1, -1, O, [0, 0, 0]).rect) === "[-3600,-3000,-601,-1]" && JSON.stringify(underworldZone(0, 0, O, [1, 1, 1]).rect) === "[500,1100,3499,4099]");
check("helpers: within, shrink, boundsOf, headingsToward", within([1, 1, 5, 5], [0, 0, 9, 9]) && !within([1, 1, 10, 5], [0, 0, 9, 9]) && JSON.stringify(shrink([0, 0, 99, 49], 10)) === "[10,10,89,39]" && JSON.stringify(boundsOf([[0, 9, 0], [10, 9, 4]])) === "[-5,-5,15,9]" && JSON.stringify(headingsToward(0, 4).map(h => Math.round(h * 180 / Math.PI))) === "[0,90,-90,180]");
const KIND_INDEX = new Map(NATURAL.map((k, i) => [k.name, i]));
check("claims: the Underworld course ranks before every other kind (it asks for none)", NATURAL.every(k => k.name === "underworld" || priorityOf("underworld", KIND_INDEX) < priorityOf(k.name, KIND_INDEX)));
check("claims: a funfair and a theme park (YIELD_NEVER kinds) give way to the Underworld claim, and to no other kind", !pairMayOverlap("underworld", "funfair") && !pairMayOverlap("underworld", "themepark") && pairMayOverlap("town", "funfair") && pairMayOverlap("town", "themepark") && !neverYields("funfair") && neverYields("road"));

const old = createTerrain(SEED, ERA_VARIETY), now = createTerrain(SEED, ERA_UNDERWORLD);
check("era: no zone and no plan in any of four cells of an era before it", CELLS.every(([ix, iz]) => underworldZoneAt(old, ix, iz) === null && planAt(old, "underworld", ix, iz) === null));
const zones = CELLS.map(([ix, iz]) => underworldZoneAt(now, ix, iz));
check("zone: inside its cell, the claim square inside the zone, and outside the disc round the spawn", zones.every((z, i) => { const [ix, iz] = CELLS[i]; return within(z.rect, [ix * C, iz * C, (ix + 1) * C - 1, (iz + 1) * C - 1]) && within(z.square, z.rect) && !rectsOverlap(z.rect, [-K, -K, K, K]); }), JSON.stringify(zones.map(z => z.rect)));
check("zone: the same in a second generator, and a plain function of the seed (another seed differs)", JSON.stringify(zones) === JSON.stringify(CELLS.map(([ix, iz]) => underworldZoneAt(createTerrain(SEED, ERA_UNDERWORLD), ix, iz))) && JSON.stringify(zones[0].rect) !== JSON.stringify(underworldZoneAt(createTerrain(SEED + 1, ERA_UNDERWORLD), 0, 0).rect));

// Lazy: nothing is designed at the world's start (a fresh generator), nor for a column that misses the zone.
const kind = NATURAL.find(k => k.name === "underworld"), plan = kind.plan; let designs = 0;
kind.plan = (...args) => { designs++; return plan(...args); };
const fresh = createTerrain(SEED, ERA_UNDERWORLD), SPAWN_SQUARE = [-64, -64, 63, 63];
structuresIn(fresh, [-K, -K, K, K]); structureTop(fresh, 0, 0); fresh.vast.columnTop(0, 0); fresh.vast.sitesAt(0, 0, 0, []); plansOverlapping(fresh, "underworld", [-300, -300, 300, 300]);
check("lazy: no course is designed by the structures round the spawn, a column at the spawn, or a point query", designs === 0, `${designs} designs`);
const inZone = zones[0].rect, probe = [inZone[0] + 5, inZone[1] + 5, inZone[0] + 20, inZone[1] + 20];
check("lazy: cellsAround skips a cell whose zone the rectangle misses, and keeps one it meets", cellsAround(kind, SPAWN_SQUARE, fresh).length === 0 && cellsAround(kind, probe, fresh).length === 1);
const first = plansOverlapping(fresh, "underworld", [inZone[0], inZone[1], inZone[2], inZone[3]]); // a column's question: the course is designed now
check("lazy: a question that meets the zone designs the course (once)", designs === 1 && first.length <= 1, `${designs} designs`);
kind.plan = plan;

const plans = CELLS.map(([ix, iz]) => [ix, iz, planAt(now, "underworld", ix, iz)]);
check("design: the cells beside the origin of seed 1 hold a plan (a zone whose search finds none stays empty ground: measured over 20 seeds in agents/.scratchpad/coaster5)", plans.filter(p => p[2]).length >= 1, `${plans.filter(p => p[2]).length} of ${plans.length}`);

for (const [ix, iz, p] of plans.filter(q => q[2])) {
  const name = `cell ${ix},${iz}`, course = p.coaster.course, zone = underworldZoneAt(now, ix, iz), c = course, h = c.h;
  check(`${name}: a Spiral Hell Coaster wholly inside its zone`, p.coaster.style === "hell" && p.coaster.spiral && within(p.rect, zone.rect), `rect ${p.rect}`);
  check(`${name}: the cart rides it`, rideCheck(course, {style: "hell"}).ok);
  check(`${name}: it claims its claim square`, JSON.stringify(p.claim) === JSON.stringify(zone.claim));
  const P = i => [c.P[3 * i], c.P[3 * i + 1], c.P[3 * i + 2]], per = Math.ceil(STATION_ARC / c.h), ends = [...Array(per).keys()].map(P), tower = P(0);
  check(`${name}: the tower stands in the station square and the start station lies inside it`, within([tower[0], tower[2], tower[0], tower[2]], shrink(zone.square, STATION_REACH)) && ends.every(([x, , z]) => within([x, z, x, z], zone.square)), `tower ${tower[0]},${tower[2]} square ${zone.square}`);
  const track = surfaceOnly({n: c.n, h: c.h, flags: {}, P: Array.from({length: c.n}, (_, i) => P(i))}, (x, z) => now.surfaceY(x, z)), settled = SETTLEMENTS.filter(kind => { const rects = plansOverlapping(now, kind, p.rect).flatMap(q => q.parts?.length ? q.parts.map(part => part.rect) : [q.rect]).filter(Boolean); return rects.length && collides(track, () => rects).length; });
  check(`${name}: its surface part touches no village, town or city`, settled.length === 0, `touches ${settled}`);
  const clear3d = clearanceIn3d(now, new Track({pts: samplesOf(c.P, 0, c.n - 1), ups: samplesOf(c.U, 0, c.n - 1), zones: c.zones}), (kind, rect) => plansOverlapping(now, kind, rect), STANDING_KINDS);
  check(`${name}: its tube and posts cut no standing structure (3D)`, clear3d.conflicts.length === 0, `conflicts ${JSON.stringify(clear3d.conflicts.slice(0, 3))}`);
  const meets = NATURAL.map(k => k.name).filter(n => !pairMayOverlap("underworld", n)).filter(n => plansOverlapping(now, n, zone.square).some(q => footprintsMeet(footprintOf(zone), footprintOf(q), marginFor("underworld"))));
  check(`${name}: no standing plan of a kind that must yield meets its claim`, meets.length === 0, `meets ${meets}`);
  const again = planAt(createTerrain(SEED, ERA_UNDERWORLD), "underworld", ix, iz);
  check(`${name}: the plan is the same in a second generator`, JSON.stringify(again.rect) === JSON.stringify(p.rect) && again.coaster.length === p.coaster.length);
  const card = structuredClone(cardsOf(now, "underworld", [[ix, iz]])[0][2]);
  check(`${name}: it has a plan card`, card?.kind === "greatcoaster" && card.parts.length === p.parts.length);
  const site = siteOfPlan(p);
  check(`${name}: its deep rows are a vast site inside the zone`, site && within(site.box, zone.rect));
}
if (first[0]) { const p = plans.find(q => q[0] === 0 && q[1] === 0)?.[2]; check("determinism: the course a column's question designed first is the one a Places-style planAt gives", !!p && JSON.stringify(first[0].rect) === JSON.stringify(p.rect) && first[0].coaster.length === p.coaster.length); }

const spiral = drive(placeKinds().find(k => k.id === "coaster:spiral").locate(now, {x: 0, z: 0})), hell = drive(placeKinds().find(k => k.id === "coaster:hell").locate(now, {x: 0, z: 0}));
check("places: the Spiral Hell Coaster row finds one near the spawn", !!spiral && Math.hypot(spiral.x, spiral.z) < 6000, JSON.stringify(spiral && [spiral.x, spiral.z]));
check("places: the Sky to Hell and Back row finds none in a world whose coasters are all spirals", hell === null);
console.log(failed ? `${failed} check(s) failed` : "all checks pass");
process.exit(failed ? 1 : 0);
