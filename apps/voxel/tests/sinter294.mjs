// Checks of the Sinter Terraces (deep/biomes/sinter_terraces.js, sinter_geom.js, sinter_blocks.js, hot_water.js, vents.js GEYSERS, folk bath keeper):
//  - the pure helpers of the geometry (the examples of their docs, run);
//  - registration: blocks, items, tiles, the bed sound, the geyser sounds, the keeper's role and camp, the heat cause;
//  - the generated lens: the Great Spring with its rings of colour and the cone with the Geyser Vent, terraces holding still water, hot and warm pools, a stair with no step over a block, the bathhouse
//    (paving, bath, pillars, chest, keeper);
//  - the Old Gusher's cycle played against the real world with a stand-in game, and the hot water's heal and scald;
//  - the Places spot and the demo start.
// Run: node tests/sinter294.mjs     Exit code 1 when a check fails.
import {ID, blocks} from "../src/game/blocks.js";
import {BIOMES, blobsOfBiome} from "../src/game/deep/biomes/index.js";
import {lensMiddle} from "../src/game/deep/biomes/silk_geom.js";
import {warpFor} from "../src/game/deep/biomes/field.js";
import {SINTER_SPRINGS, bedBlock} from "../src/game/deep/biomes/sinter_terraces.js";
import {BED, NO_WATER, TERRACES, HOUSE, PLATEAU, SPRING_R, layoutOf, footprintSd, openness, ringAt, groundAt, tierLevel, poolOf, poolBed, pathFloor, columnAt, roofRel, inHouse, inBath, wallHeight, pillarHeight} from "../src/game/deep/biomes/sinter_geom.js";
import {localCell, fromLocal} from "../src/game/deep/biomes/cenote_geom.js";
import {HEALS, SCALDS, SCALD_TAG, waterEffect, bedKeyUnder, HotWater} from "../src/game/deep/biomes/hot_water.js";
import {Vents, GEYSERS, GEYSER} from "../src/game/deep/biomes/vents.js";
import {phaseOf} from "../src/game/deep/biomes/vent_layout.js";
import {findBiomeSpot} from "../src/game/deep/places.js";
import {UNDERGROUND_DEMOS} from "../src/game/deep/biomes/demos.js";
import {BEDS} from "../src/game/sound/ambience.js";
import {ROLES} from "../src/game/deep/folk/roles.js";
import {CAMPS} from "../src/game/deep/folk/camps.js";
import {armorDamage} from "../src/game/armor/wear.js";
import {ITEM} from "../src/game/items.js";
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* ---------- pure helpers ---------- */
check("layoutOf: a direction 0..3 and a side of 1 or -1, the same twice", layoutOf(1, 10, 20).dir >= 0 && layoutOf(1, 10, 20).dir <= 3 && Math.abs(layoutOf(1, 10, 20).side) === 1 && same(layoutOf(1, 10, 20), layoutOf(1, 10, 20)));
check("footprintSd: inside at the heart, on the edge at the radius, a fan downhill", footprintSd(0, 0) === -48 && footprintSd(0, 48) === 0 && footprintSd(100, 0) === -28 && footprintSd(130, 0) === 2);
check("openness: shut at the edge, open deep inside", openness(-30) === 1 && openness(0) === 0 && Math.abs(openness(-7) - 0.5) < 1e-9);
check("ringAt: cone, rust, teal, none outside the water", ringAt(1).floor === 4 && ringAt(5).code === BED.rust && ringAt(20).code === BED.teal && ringAt(SPRING_R + 1) === null);
check("the rings run from the cool rim to the hot middle: floors deepen inward", [20, 16, 12, 8, 5].map(d => ringAt(d).floor).every((f, i, a) => i === 0 || f < a[i - 1]));
check("groundAt and tierLevel: the plateau, a step of DROP per tier, flat from the last one", groundAt(0) === PLATEAU && groundAt(TERRACES.from + TERRACES.length) === PLATEAU - TERRACES.drop && groundAt(500) === PLATEAU - TERRACES.drop * TERRACES.count && tierLevel(2) === -7);
check("poolOf: a wall between pools, pools numbered across", poolOf(0, 0).wall === false && poolOf(0, 14.5).wall && poolOf(0, 14.5).j === poolOf(0, 15.5).j - 1);
check("poolBed: a warm or hot colour, the same twice; about a quarter are hot", (() => { let hot = 0, n = 2000; for (let j = 0; j < n; j++) { const b = poolBed(7, 0, 0, j % 9, j); if (b === BED.yellow || b === BED.orange) hot++; if (![BED.teal, BED.green, BED.yellow, BED.orange].includes(b) || b !== poolBed(7, 0, 0, j % 9, j)) return false; } return hot / n > 0.18 && hot / n < 0.34; })());
check("pathFloor falls one block per three: no step over a block along the stair", (() => { for (let u = TERRACES.from; u < TERRACES.from + 100; u++) if (Math.abs(pathFloor(u + 1) - pathFloor(u)) > 1) return false; return true; })());
check("columnAt: cone, the spring's rust ring under water, the plateau, a terrace pool", same(columnAt(0, 0, 0, () => BED.teal, 1), {floor: 4, water: NO_WATER, bed: BED.mound}) && same(columnAt(0, 5, 5, () => BED.teal, 1), {floor: -5, water: 0, bed: BED.rust})
  && columnAt(-20, -20, 28, () => BED.teal, 1).floor === PLATEAU && columnAt(30, 0, 30, () => BED.orange, 1).bed === BED.orange && columnAt(30, 0, 30, () => BED.orange, 1).water === tierLevel(0));
check("columnAt: the bath is sunk in the paving and holds water", columnAt(-37, 0, 37, () => BED.orange, 1).floor === PLATEAU - 2 && columnAt(-37, 0, 37, () => BED.orange, 1).bed === BED.teal && inBath(-37, 0) && !inBath(-37, 5));
check("roofRel: the dome over the cone, plain over the plateau, shut at the hall's edge", roofRel(0, 0, 4, -48, 0) === 57 && roofRel(-30, 60, 1, -18, 0) === 19 && roofRel(0, 70, 1, 0, 0) === 2);
check("the bathhouse: paving inside, walls on the back and sides only, a door gap, pillars", inHouse(-40, 0) && !inHouse(0, 0) && wallHeight(1, 0, 0, 0, 0) === 0 && wallHeight(1, 0, 0, HOUSE.u[0], 0) === 0 && wallHeight(1, 0, 0, HOUSE.u[0], 8) >= 0 && pillarHeight(-41, -4) === 6 && pillarHeight(-30, 5) === 4 && pillarHeight(0, 0) === 0);
check("waterEffect: green heals, orange scalds more than yellow, sand does nothing", waterEffect("sinter_green").heal === HEALS.sinter_green && waterEffect("sinter_orange").scald > waterEffect("sinter_yellow").scald && same(waterEffect("sand"), {heal: 0, scald: 0}) && same(waterEffect(null), {heal: 0, scald: 0}));
check("bedKeyUnder: the first block under the water", bedKeyUnder((x, y) => y <= -2 ? ID.sand : ID.water_8, 0, 0, 0) === "sand" && bedKeyUnder(() => ID.water_8, 0, 0, 0) === null);
check("phaseOf: the gusher rumbles for 8 seconds then erupts for 6 at the end of each 90", phaseOf(90 - 14 + 1, {...GEYSER, period: 90, phase: 0}).phase === "tell" && phaseOf(90 - 6 + 1, {...GEYSER, period: 90, phase: 0}).phase === "blast" && phaseOf(10, {...GEYSER, period: 90, phase: 0}).phase === "quiet");

/* ---------- registration ---------- */
const MATS = ["sinter_teal", "sinter_green", "sinter_yellow", "sinter_orange", "sinter_rust"];
check("blocks: five mats and the geyser vent, each with an item and a light", [...MATS, "geyser_vent"].every(k => ID[k] !== undefined && ITEM[k] !== undefined) && MATS.every(k => blocks[ID[k]].light > 0));
check("blocks: ids are after the glass hollows (appended last)", ID.sinter_teal > ID.travertine && ID.geyser_vent === ID.sinter_teal + 5);
check("bedBlock: a block for every colour", [BED.teal, BED.green, BED.yellow, BED.orange, BED.rust, BED.white, BED.mound].every(c => bedBlock(c) > 0) && bedBlock(BED.none) === 0);
check("registered: layer basalt, its own bed, probes, spot, lookAt, a blurb", BIOMES.includes(SINTER_SPRINGS) && SINTER_SPRINGS.layer === "basalt" && !!BEDS[SINTER_SPRINGS.bed] && SINTER_SPRINGS.bed === "spring_bubble" && SINTER_SPRINGS.probes && SINTER_SPRINGS.lookAt && SINTER_SPRINGS.spot && !!SINTER_SPRINGS.blurb);
check("the keeper: a role that sells and buys, a fixed camp of the biome, a shop", !!ROLES.bath_keeper?.sells.length && ROLES.bath_keeper.buys.every(k => ITEM[k] !== undefined) && CAMPS.sinter_springs?.role === "bath_keeper" && CAMPS.sinter_springs.fixed === true && CAMPS.sinter_springs.lines.length === 8);
check("the scald is a heat cause: heat gear cuts it", (() => { const worn = heat => ({worn: {heat, points: 0}}); return armorDamage(worn(0.95), 4, SCALD_TAG) === 1 && armorDamage(worn(0), 4, SCALD_TAG) === 4; })());

/* ---------- the generated lens ---------- */
const gen = createTerrain("penguin"), world = new GenWorld(gen), code = BIOMES.indexOf(SINTER_SPRINGS) + 1;
const blob = blobsOfBiome(gen.seed, code, 0, 0, 2)[0], heart = lensMiddle(warpFor(gen.seed), blob.x, blob.z), cx = Math.floor(heart.x), cz = Math.floor(heart.z), mid = Math.round(blob.y);
const layout = layoutOf(gen.seed, cx, cz), at = (u, v, rel) => { const [dx, dz] = fromLocal(u, v, layout.dir); return world.getBlock(cx + dx, mid + rel, cz + dz); };
const key = id => blocks[id]?.key, isWater = id => blocks[id]?.liquid === "water", solid = id => id > 0 && !blocks[id].liquid;
/** The bed under a column of water: its block id, scanning down from `rel`; null when the cell is not water. */
const bedUnder = (u, v, rel) => { if (!isWater(at(u, v, rel))) return null; let r = rel; while (r > rel - 40 && isWater(at(u, v, r))) r--; return at(u, v, r); };

check("the cone: a Geyser Vent on its top, white stone on its flank, air over it, water round it", at(0, 0, 4) === ID.geyser_vent && [ID.travertine, ID.chalk].includes(at(3, 0, 2)) && at(0, 0, 5) === 0 && isWater(at(6, 0, 0)), [key(at(0, 0, 4)), key(at(3, 0, 2))].join());
{
  const ring = (d, rel = 0) => [0, 1, 2, 3, 4, 5, 6, 7].map(k => k * Math.PI / 4).map(a => bedUnder(Math.round(d * Math.cos(a)), Math.round(d * Math.sin(a)), rel));
  const mostly = (list, id) => list.filter(b => b === id).length >= 5;
  check("the Great Spring's rings: teal at the rim, green, yellow, orange, rust toward the middle", mostly(ring(20), ID.sinter_teal) && mostly(ring(16), ID.sinter_green) && mostly(ring(12.5), ID.sinter_yellow) && mostly(ring(9), ID.sinter_orange) && mostly(ring(5), ID.sinter_rust),
    [20, 16, 12.5, 9, 5].map(d => ring(d).map(key).join("/")).join(" | "));
}
check("the spring's water ends: none 27 blocks out all round, a pavement one block over it", [1, 2, 3, 4, 5, 6, 7].map(k => k * Math.PI / 4).every(a => !isWater(at(Math.round(27 * Math.cos(a)), Math.round(27 * Math.sin(a)), 0)) && solid(at(Math.round(27 * Math.cos(a)), Math.round(27 * Math.sin(a)), 1))));
{
  const tier = i => TERRACES.from + TERRACES.bow + TERRACES.length * i + 3, still = (u, v, rel) => isWater(at(u, v, rel));
  check("terraces: each tier holds water at its own level, one step lower than the one before", [0, 1, 2, 3, 4, 5, 6, 7, 8].every(i => still(tier(i), 5, tierLevel(i)) && !still(tier(i), 5, tierLevel(i) + 1)), [0, 4, 8].map(i => key(at(tier(i), 5, tierLevel(i)))).join());
  /* no leak: a water cell of a pool (a bed within three blocks under it) has four horizontal neighbours that are water or solid, never air. Natural caves the pool level floods under the hall are not pools (their water has rock over it). */
  const isPoolCell = (u, v, rel) => { let up = rel + 1; while (isWater(at(u, v, up))) up++; if (at(u, v, up) !== 0) return false; for (let d = 1; d <= 3; d++) { const id = at(u, v, rel - d); if (!isWater(id)) return solid(id); } return false; };
  let leaks = 0, cells = 0;
  for (let u = TERRACES.from; u < TERRACES.from + 100; u += 1) for (let v = -30; v <= 30; v += 1) for (let rel = -30; rel <= 0; rel++) {
    if (!isWater(at(u, v, rel)) || !isPoolCell(u, v, rel)) continue;
    cells++;
    for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (at(u + du, v + dv, rel) === 0) leaks++;
  }
  check("terraces: still water, no cell of it beside air (nothing runs off)", cells > 3000 && leaks === 0, `${cells} water cells, ${leaks} open sides`);
  let teal = 0, green = 0, hot = 0, other = 0;
  for (let i = 0; i < TERRACES.count; i++) for (let v = -28; v <= 28; v += 3) { const b = bedUnder(tier(i), v, tierLevel(i)); if (b === ID.sinter_teal) teal++; else if (b === ID.sinter_green) green++; else if (b === ID.sinter_yellow || b === ID.sinter_orange) hot++; else if (b !== null) other++; }
  check("terraces: pools of teal and green beds (warm) and of yellow and orange (hot)", teal > 10 && green > 5 && hot > 5 && hot < teal + green, `${teal} teal ${green} green ${hot} hot ${other} other`);
  check("the runout pool at the foot is white and still", isWater(at(TERRACES.from + 9 * TERRACES.length + TERRACES.bow + 8, 0, tierLevel(TERRACES.count))) && bedUnder(TERRACES.from + 9 * TERRACES.length + TERRACES.bow + 8, 0, tierLevel(TERRACES.count)) === ID.travertine);
}
{
  /* the stair: on the shelf of the chosen side, from the plateau down to the runout, a step of one block at most */
  const side = layout.side, floorAt = u => { const hw = 44 + 0.1 * u - 14, v = side * Math.round(hw + 3); for (let rel = pathFloor(u) + 6; rel > -45; rel--) if (solid(at(u, v, rel)) && !solid(at(u, v, rel + 1))) return rel; return null; };
  let worst = 0, missing = 0, last = null;
  for (let u = TERRACES.from + 2; u < TERRACES.from + 9 * TERRACES.length; u++) { const f = floorAt(u); if (f === null) { missing++; continue; } if (last !== null) worst = Math.max(worst, Math.abs(f - last)); last = f; }
  check("the stair: floor all the way down, no step over one block", missing === 0 && worst <= 1, `worst step ${worst}, ${missing} missing`);
}
/* the bathhouse */
const [hdx, hdz] = [0, 0];
check("bathhouse: paving, a sunk bath of water, pillars with lanterns", at(-42, 3, PLATEAU) === ID.polished && isWater(at(-37, 0, 0)) && !isWater(at(-37, 0, 1)) && bedUnder(-37, 0, 0) === ID.sinter_teal && at(-41, -4, 4) === ID.pillar && at(-41, -4, PLATEAU + 7) === ID.lantern_paper_warm, [key(at(-42, 3, PLATEAU)), key(at(-41, -4, 4))].join());
check("bathhouse: counter, bench, chest on the paving; a wall on the back; a door gap", at(HOUSE.counter[0][0], HOUSE.counter[0][1], PLATEAU + 1) === ID.crate && at(HOUSE.benches[0][0], HOUSE.benches[0][1], PLATEAU + 1) === ID.stool_oak && at(HOUSE.chest[0], HOUSE.chest[1], PLATEAU + 1) === ID.hoard_chest
  && (() => { let walls = 0; for (let v = -12; v <= 12; v++) if (at(HOUSE.u[0], v, PLATEAU + 1) === ID.chalk_brick) walls++; return walls >= 8 && at(HOUSE.u[0], 0, PLATEAU + 1) === 0; })());
{
  const [kdx, kdz] = fromLocal(HOUSE.keeper[0], HOUSE.keeper[1], layout.dir), wx = cx + kdx, wz = cz + kdz;
  const column = gen.generateDeep(Math.floor(wx / 16), Math.floor(wz / 16), Math.floor(mid / 16) * 16, Math.floor(mid / 16) * 16 + 32), keepers = column.spawns.filter(s => s.shop === "folk_bath_keeper");
  check("keeper: one gnome with the bath keeper's shop at the desk, on the paving", keepers.length === 1 && Math.floor(keepers[0].x) === wx && Math.floor(keepers[0].z) === wz && keepers[0].y === mid + PLATEAU + 1 && keepers[0].kind === "gnome" && keepers[0].folk.nook === "sinter_springs", JSON.stringify(keepers));
}
void hdx; void hdz;

/* ---------- the Old Gusher against the real world ---------- */
{
  const vent = {x: cx, y: mid + 4, z: cz}, counts = {particles: 0, shakes: 0, sounds: []}, hurts = [], pushes = [];
  let clock = 0;
  const player = {body: {x: vent.x + 0.5, y: vent.y + 1.5, z: vent.z + 0.5}, dead: false, push: (...v) => pushes.push(v)};
  const game = {world, player, particles: {add() { counts.particles++; }}, sound(n) { counts.sounds.push(n); }, shakeView() { counts.shakes++; }, hurtPlayer(a, fx, fz, k, tag) { hurts.push({a, tag}); return true; }};
  const run = body => {
    player.body = body; hurts.length = 0; pushes.length = 0; counts.particles = 0; counts.shakes = 0; counts.sounds.length = 0;
    const g = new Vents(game, () => clock, GEYSERS), DT = 0.1, period = GEYSER.period[0];
    for (let t = 0; t < 2 * period + 2; t += DT) { clock = t; g.update(DT); }
    return g;
  };
  const standing = run({x: vent.x + 0.5, y: vent.y + 1.5, z: vent.z + 0.5});
  check("gusher: a player on the cone is read as inside the Sinter Terraces", standing.inside);
  check("gusher: two cycles: the rumble and the roar, steam and a column of water, the view shook", counts.sounds.filter(s => s === "ug_geyser_rumble").length === 2 && counts.sounds.filter(s => s === "ug_geyser_roar").length >= 1 && counts.particles > 100 && counts.shakes > 10, JSON.stringify({sounds: counts.sounds, particles: counts.particles, shakes: counts.shakes}));
  check("gusher: a player in the column is scalded (the heat cause) once a blast and thrown up", hurts.length >= 1 && hurts.every(h => h.tag === "hot_spring" && h.a === GEYSER.damage) && pushes.some(v => v[1] === GEYSER.launch), JSON.stringify({hurts: hurts.length, pushes: pushes.length}));
  run({x: vent.x + 0.5 + GEYSER.radius + 5, y: vent.y + 1.5, z: vent.z + 0.5});
  check("gusher: a player beside the column is not touched", hurts.length === 0 && pushes.length === 0);
}

/* ---------- the hot water against the real world ---------- */
{
  const feet = (u, v, rel) => { const [dx, dz] = fromLocal(u, v, layout.dir); return {x: cx + dx + 0.5, y: mid + rel + 0.1, z: cz + dz + 0.5}; };
  const play = (body, seconds) => {
    const hurts = [], said = [], sounds = [], player = {body, dead: false, mode: "survival", inWater: true, health: 10};
    const g = new HotWater({world, player, loading: false, say: t => said.push(t), sound: n => sounds.push(n), hurtPlayer: (a, fx, fz, k, tag) => { hurts.push({a, tag}); return true; }});
    for (let t = 0; t < seconds; t += 0.1) g.update(0.1);
    return {hurts, said, health: player.health};
  };
  const [ru, rv] = [Math.round(9 * Math.cos(0.3)), Math.round(9 * Math.sin(0.3))], [tu, tv] = [Math.round(20 * Math.cos(0.3)), Math.round(20 * Math.sin(0.3))];
  const orange = play(feet(ru, rv, -2), 5), teal = play(feet(tu, tv, -0.5), 5);
  check("hot water: standing over orange sinter scalds with the heat cause, once a second, and says why", orange.hurts.length >= 4 && orange.hurts.every(h => h.tag === SCALD_TAG && h.a === SCALDS.sinter_orange) && orange.said.length === 1, JSON.stringify({hurts: orange.hurts.length, said: orange.said, bed: key(bedUnder(ru, rv, 0))}));
  check("hot water: standing over teal sinter heals and never hurts", teal.hurts.length === 0 && teal.health > 10 + 4 * HEALS.sinter_teal * 0.9 && teal.said.length === 1, JSON.stringify({health: teal.health, said: teal.said, bed: key(bedUnder(tu, tv, 0))}));
}

/* ---------- the Places spot and the demo ---------- */
const spot = findBiomeSpot(gen, 0, 0, SINTER_SPRINGS), demo = UNDERGROUND_DEMOS.find(d => d.id === "sinter_springs");
{
  const [su, sv] = spot ? localCell(Math.floor(spot.x) - cx, Math.floor(spot.z) - cz, layout.dir) : [0, 0], d = Math.hypot(su, sv);
  check("places: a spot on the plateau 28 to 44 blocks from the heart, outside the bathhouse", !!spot && d >= 28 && d <= 44 && !inHouse(su, sv) && spot.y === mid + PLATEAU + 1, JSON.stringify(spot));
}
check("demo: starts at the Places spot, named so Warp finds it by its common name", !!spot && demo.spec.player.x === spot.x && demo.spec.player.y === spot.y && demo.spec.player.z === spot.z && /hot spring/i.test(demo.name), JSON.stringify(demo.spec.player));

console.log(failed ? `${failed} checks FAILED` : "all Sinter Terraces checks passed");
process.exit(failed ? 1 : 0);
