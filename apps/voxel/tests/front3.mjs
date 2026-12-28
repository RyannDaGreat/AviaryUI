// The Front's Act III (front/act3.js, steps3.js, convoy.js, colossus.js), checked without a browser:
//  1. the pure rules and the doctest values of the new files
//  2. the world: the viaduct over a canyon with its kegs, the carrier and its bay, the strongholds, the keep and the Colossus
//  3. the runtime pieces: the charge count, the span's fall, the convoy, the strike (smoke, squadron, bombs counted)
//  4. the enemies: every Act III kind exists, shoots back (a gun or a lob) and can be killed by a real gun's damage
// Run: node tests/front3.mjs     (exit code 1 on a failure)
import {LiteWorld} from "./lite_world.mjs";
import {blocks, ID} from "../src/game/blocks.js";
import {KINDS} from "../src/game/mobs.js";
import {GUNS} from "../src/game/military/data.js";
import {MISSIONS, centreZ} from "../src/game/front/route.js";
import {END_X, LAND_Y, SEA_Y, ACT_THREE_END} from "../src/game/front/age.js";
import {A3, CONVOY, CANYON, VIADUCT, VIADUCT_Y, CHARGES, SHORE_BAY, CARRIER, STRONGHOLDS, IRONHOLD, canyonDepth, shoreDepth, inShoreBay, chargeSpots} from "../src/game/front/act3.js";
import {frontGenerator} from "../src/game/front/gen.js";
import {ENEMY_LOADOUTS, MACHINE_ROWS, ALLY_ROWS, mayAppear, kindOf} from "../src/game/front/loadouts.js";
import {postXs, stopLine} from "../src/game/front/convoy.js";
import {dropping, runRoute, ActThree} from "../src/game/front/steps3.js";
import {WEAPON_GUNS as PLAYER_GUNS} from "../src/game/weapons/data.js";
import {hardness, levelOf} from "../src/game/front/difficulty.js";
import {seedToInt} from "../src/game/noise.js";
import {FrontPart} from "../src/game/front/part.js";
import {NIGHT, nightAt, nightTime, freeClock} from "../src/game/front/night.js";
import {DAY_SECONDS} from "../src/game/weather/model.js";

const BASE = "penguin", SEED = `age:front:${BASE}`;
let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };
const gen = frontGenerator(seedToInt(BASE)), world = new LiteWorld(SEED);
const key = (x, y, z) => blocks[world.getBlock(x, y, z)].key;

/* ---------- 1. pure rules ---------- */
check("canyon: full depth inside, none outside", canyonDepth((CANYON.x0 + CANYON.x1) / 2) === CANYON.depth && canyonDepth(CANYON.x0 - CANYON.edge - 1) === 0 && canyonDepth(CANYON.x1 + CANYON.edge + 1) === 0);
check("the shore bay: water depth in the middle, none far off; inShoreBay spans the edges", shoreDepth((SHORE_BAY.x0 + SHORE_BAY.x1) / 2) > 0 && shoreDepth(SHORE_BAY.x0 - SHORE_BAY.edge - 5) === 0 && inShoreBay(SHORE_BAY.x0) && !inShoreBay(SHORE_BAY.x0 - SHORE_BAY.edge - 1));
check("charge spots: one per keg x, over the deck", chargeSpots().length === CHARGES.xs.length && chargeSpots().every(([x, y]) => CHARGES.xs.includes(x) && y === VIADUCT_Y + 1));
check("postXs reads the x of a spawn key; stopLine holds 70 before the first post still up", postXs(["fr_trooper:1234,45,67", "fr_sniper:1200,44,3"]).join() === "1200,1234" && stopLine([{x: 100, up: false}, {x: 300, up: true}], 120) === 230 && stopLine([{x: 100, up: false}], 50) === Infinity);
check("a bomber drops in the window ahead of the target and not before or after it", !dropping(4000, 5000) && dropping(4900, 5000) && !dropping(5010, 5000));
check("a squadron run is three waypoints at one lane and one height, flying east", (() => { const r = runRoute(1000, 50, 0, 24); return r.length === 3 && r.every(p => p[2] === 24 && p[1] === r[0][1]) && r[0][0] < r[1][0] && r[1][0] < r[2][0]; })());
check("Act III: six missions in a row after the Redoubt, the last one ends where Act IV starts", MISSIONS.length === 20 && MISSIONS[11].x0 === A3.convoy && MISSIONS[16].x1 === ACT_THREE_END && MISSIONS.slice(11, 17).every((m, i) => m.x0 === Object.values(A3)[i]));
check("every step kind is one the runtime knows", MISSIONS.flatMap(m => m.steps).every(s => ["reach", "clear", "kill", "board", "drive", "escort", "destroy", "strike", "rescue", "capture", "gate"].includes(s.kind)));
check("Act III rows only offer Act III's soldiers (plus the officer and the sniper)", [11, 12, 13, 14, 15, 16].every(i => mayAppear(i).every(([r]) => r.tier >= 11 || ["officer", "sniper"].includes(r.id))));

/* ---------- 2. the world ---------- */
const deckRun = x => key(x, VIADUCT_Y, Math.round(centreZ(x)));
check("the viaduct's deck is one unbroken span of metal over the canyon", (() => { for (let x = VIADUCT.x0 + 2; x <= VIADUCT.x1 - 2; x++) if (!["iron_plate", "iron_grating"].includes(deckRun(x))) return false; return true; })());
check("under the span there is a canyon: air from the floor to the deck at its middle", (() => { const x = (CANYON.x0 + CANYON.x1) / 2, z = Math.round(centreZ(x)) + 8; return gen.groundAt(x, z) <= LAND_Y - CANYON.depth + 6 && key(x, VIADUCT_Y - 4, z) === "air"; })());
check("a Blast Keg sits on the deck at each charge", chargeSpots().every(([x, y, dz]) => key(x, y, Math.round(centreZ(x)) + dz) === "blast_keg"));
check("the bay holds water over the carrier's way, and the carrier's deck is solid at deck height", (() => { const x = CARRIER.x0 + 30, z = Math.round(centreZ(x)); return key(x, SEA_Y - 1, z + 20).startsWith("water") && blocks[world.getBlock(x, CARRIER.deckY, z)].solid; })());
check("the three strongholds stand on solid ground, in the order of the road", STRONGHOLDS.sites.every(({x, dz}, i, a) => (i === 0 || x > a[i - 1].x) && blocks[world.getBlock(x, gen.groundAt(x, Math.round(centreZ(x)) + dz), Math.round(centreZ(x)) + dz)].solid));
check("the Colossus is posted once, in the courtyard, and the flag is the last landmark", (() => { const rows = gen.soldiersBetween(IRONHOLD.outer, ACT_THREE_END).filter(s => s.kind === "fr_colossus"); return rows.length === 1 && Math.abs(rows[0].x - IRONHOLD.courtyard) < 40; })());
check("every Act III mission holds soldiers to clear", MISSIONS.slice(11).filter(m => m.steps.some(s => s.kind === "clear")).every(m => gen.soldiersBetween(m.x0, m.x1).length >= 10));

/* ---------- 3. the runtime pieces ---------- */
const edits = new Map(), at = (x, y, z) => `${x},${y},${z}`;
const g = {
  player: {body: {x: 0, y: 60, z: 0}, spawn: [0, 0, 0], health: 20, dead: false}, said: [],
  world: {getBlock: (x, y, z) => edits.get(at(x, y, z)) ?? world.getBlock(x, y, z), terrain: null},
  sim: {set: (x, y, z, v) => edits.set(at(x, y, z), v)},
  particles: {burst() {}}, sound() {}, say(t) { this.said.push(t); },
  mobs: {list: [], near: () => [], deadSpawnKeys: new Set()}, assemblies: {list: [], remove() {}}, fleet: {bombs: {list: []}, spawnFlyer: o => ({...o, pos: [o.x, o.y, o.z], controller: {brain: o.brain}})},
  arsenal: {shots: {clouds: {list: []}}}, inventory: {count: () => 0, add: () => 0},
};
const rt = {g, site: {origin: [0, 0], gen}, state: {done: []}, localX: 0, gen, said: g.said, say: t => g.said.push(t), keysOf: () => [], isDown: () => false};
const act = new ActThree(rt);
check("destroy: no keg has gone off at first", act.chargesBlown() === 0 && act.stepState({kind: "destroy"}).progress === "0 of 4 charges blown");
for (const [x, y, z] of act.chargeBlocks().slice(0, 2)) edits.set(at(x, y, z), 0);
check("destroy: a keg that is gone counts, the step is not done at two of four", act.chargesBlown() === 2 && !act.stepState({kind: "destroy"}).done);
for (const [x, y, z] of act.chargeBlocks()) edits.set(at(x, y, z), 0);
check("destroy: done when all four are gone", act.stepState({kind: "destroy"}).done);
rt.localX = VIADUCT.x0 - 20; act.updateSpan();
check("the span stands while you are west of it", !act.fall && deckRun(VIADUCT.x0 + 40) === "iron_grating");
rt.localX = VIADUCT.x1 + 20;
for (let i = 0; i < 80; i++) act.updateSpan();
check("once you are across, the span falls: the deck is air from end to end", (() => { for (let x = VIADUCT.x0; x <= VIADUCT.x1; x++) if (blocks[g.world.getBlock(x, VIADUCT_Y, Math.round(centreZ(x)))].solid) return false; return true; })());
check("the escort step reads the lead truck and says when none are left", act.stepState({kind: "escort", to: CONVOY.depot}).progress === "The convoy is lost" && !act.stepState({kind: "escort", to: CONVOY.depot}).done);
check("strike: a bomb that blows inside a stronghold is a hit; three hits end it; the step needs all three", (() => {
  const [x, , z] = act.strongholdAt(0), bomb = {pos: [x + 2, 50, z]};
  g.fleet.bombs.list.push(bomb); act.countBlasts(); g.fleet.bombs.list.length = 0; act.countBlasts();
  const one = act.strike.done[0] === 1;
  for (let k = 0; k < 2; k++) act.hit([x, 50, z]);
  return one && act.strike.done[0] === 3 && act.stepState({kind: "strike"}).progress === "1 of 3 strongholds bombed" && !act.stepState({kind: "strike"}).done;
})());
check("strike: a bomb that falls far from every stronghold counts for none", (() => { const before = [...act.strike.done]; act.hit([0, 50, 0]); return before.join() === act.strike.done.join(); })());
check("strike: smoke beside a stronghold calls three bombers, and smoke far away calls none", (() => {
  const s2 = act.strongholdAt(1);
  g.arsenal.shots.clouds.list.push({pos: [0, 50, 0]}); act.strike.look = 0; act.updateStrike(0.3);
  const far = act.strike.run === null;
  g.arsenal.shots.clouds.list.push({pos: [s2[0] + 5, s2[1] + 3, s2[2]]}); act.strike.look = 0; act.updateStrike(0.3);
  return far && act.strike.run?.planes.length === 3 && act.strike.run.target === 1;
})());

/* ---------- 3b. the night in the shared world ---------- */
check("freeClock: follows the game's step, stays put when the clock stood still, takes a clock set by someone else", Math.abs(freeClock(0.3, 0.75, 0.75 + 1 / DAY_SECONDS, 1) - (0.3 + 1 / DAY_SECONDS)) < 1e-12 && freeClock(0.3, 0.75, 0.75, 1) === 0.3 && freeClock(0.3, 0.75, 0.9, 1) === 0.9);
{
  // the part sets the clock to dusk-to-midnight while the player is in the stretch, and the world's own time runs on underneath, and is given back after
  const game = {timeOfDay: 0.3}, part = new FrontPart({g: game}), dt = 1, step = () => { game.timeOfDay = (game.timeOfDay + dt / DAY_SECONDS) % 1; };
  part.rt = {localX: 3000}; part.updateNight(dt);
  const day = game.timeOfDay === 0.3;
  part.rt.localX = NIGHT.to + 20; let steps = 0;
  for (; steps < 10; steps++) { step(); part.updateNight(dt); }
  const dark = Math.abs(game.timeOfDay - NIGHT.time) < 1e-9, free = part.clock.free;
  part.rt.localX = NIGHT.dawnTo + 10; step(); part.updateNight(dt);
  check("the Redoubt is night in the shared world: the clock reads midnight inside, the world's own time (0.3 plus the steps) is back after", day && dark && Math.abs(free - (0.3 + 10 / DAY_SECONDS)) < 1e-9 && Math.abs(game.timeOfDay - (0.3 + 11 / DAY_SECONDS)) < 1e-9 && part.clock === null, [game.timeOfDay, free]);
}

/* ---------- 4. the enemies ---------- */
const act3Rows = [...ENEMY_LOADOUTS, ...MACHINE_ROWS].filter(r => r.tier >= 11);
check("every Act III enemy is a registered creature with a name and a note", act3Rows.length >= 18 && act3Rows.every(r => KINDS[kindOf(r)]?.hostile && r.name && r.note));
check("the Vanguard truck is a creature that is not hostile and takes the Front's fire at a multiple", (() => { const k = KINDS[kindOf(ALLY_ROWS[0])]; return k && !k.hostile && k.hurtScale > 1 && k.health === ALLY_ROWS[0].health; })());
check("a soldier of Act III carries a gun of the Armory's table", ENEMY_LOADOUTS.filter(r => r.tier >= 11).every(r => GUNS[r.gun]));
check("a boss of Act III dies to the Armory's assault rifle in under two minutes of sustained fire (health at the Soldier level / damage per second)", (() => {
  const gun = PLAYER_GUNS.assault_rifle, dps = gun.dmg * gun.pellets / gun.cooldown;
  return ["tankace", "colossus"].every(id => { const r = MACHINE_ROWS.find(o => o.id === id); return r && r.health * hardness(r.tier, levelOf("soldier")).health / dps < 120; });
})());

console.log(failed ? `${failed} FAILED` : "all Act III checks passed");
process.exit(failed ? 1 : 0);
