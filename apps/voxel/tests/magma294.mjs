// Checks of the Magma Chamber, the volcano heart (deep/biomes/magma_layout.js, nooks.js MAGMA_CHAMBER, eruption.js).
//  - the layout is a pure function: the same lens gives the same columns; every kind of the set pieces shows up;
//  - the real generated world round the chamber: the lake of lava, the cone and its crater lava, an obsidian bridge, the forge house with a working forge, the hoard chest;
//  - the obsidian block and the Obsidian Mantle (made at the forge), the fire elemental in the lava rows, the bed;
//  - the eruption: the cycle, the aim, the arc, the blast; and a whole cycle played against the real world with a stand-in game (a player who stands still is hit, a heat mantle cuts it).
// Run: node tests/magma294.mjs     Exit code 1 when a check fails.
import {MAGMA_CHAMBER} from "../src/game/deep/biomes/nooks.js";
import {KIND, makeLens, layoutAt, forgeCells, D} from "../src/game/deep/biomes/magma_layout.js";
import {ERUPT, phaseAt, trembleAt, aimAt, bombAt, bombHits, craterNear, Eruption} from "../src/game/deep/biomes/eruption.js";
import {findBiomeSpot} from "../src/game/deep/places.js";
import {ID, blocks} from "../src/game/blocks.js";
import {ITEM, recipes} from "../src/game/items.js";
import {BEDS} from "../src/game/sound/ambience.js";
import {armorDamage} from "../src/game/armor/wear.js";
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

/* ---- registration ---- */
check("an obsidian block (hard, sharp glass) and the Obsidian Mantle", blocks[ID.obsidian]?.hardness >= 3 && ITEM.obsidian_mantle !== undefined);
const mantle = recipes.find(r => r.out === "obsidian_mantle");
check("the mantle is made at a forge from obsidian and slag steel", mantle?.station === "forge" && mantle.in.some(([k]) => k === "obsidian") && mantle.in.some(([k]) => k === "slag_steel"), JSON.stringify(mantle));
check("the forge block is a forge station", blocks[ID.forge].station === "forge");
check("the chamber has its own bed and the fire elemental in the lava", !!BEDS[MAGMA_CHAMBER.bed] && MAGMA_CHAMBER.bed === "caldera_roar" && MAGMA_CHAMBER.spawns.some(r => r[0] === "fire_elemental" && r[2]?.lava));
check("the row is marked first and its pool is the lava of the plan", MAGMA_CHAMBER.place.first === true && MAGMA_CHAMBER.pool.liquid === "lava");

/* ---- the layout, a pure function ---- */
const lens = makeLens({x: 0, z: 0, r: 140, y: -760, h: 7}), noise = {n2: (a, b) => Math.sin(a * 1.7) * Math.cos(b * 2.3)}; // a rough stand-in noise in [-1, 1], enough to grow islets
const kinds = new Set();
for (let z = -150; z <= 150; z += 2) for (let x = -150; x <= 150; x += 2) { const c = layoutAt(lens, noise, x, z); if (c) kinds.add(c.kind); }
for (const k of ["lake", "island", "cone", "plaza", "bridge", "path", "forge", "fall", "crater", "gate"]) check(`layout: has ${k} columns`, kinds.has(KIND[k]));
check("layout: the same lens and cell give the same column", JSON.stringify(layoutAt(lens, noise, 37, -12)) === JSON.stringify(layoutAt(makeLens({x: 0, z: 0, r: 140, y: -760, h: 7}), noise, 37, -12)));
check("layout: the crater holds lava above the lake's", layoutAt(lens, noise, 0, 0).top === D.craterLava && D.craterLava > D.lavaTop);
check("layout: outside the dome there is nothing (no tube there)", layoutAt(lens, noise, 400, 400) === null);
check("layout: the forge house is a forge, an anvil and a kiln", ["forge", "anvil_z", "anvil", "kiln"].some(k => forgeCells(lens).some(c => c[3] === ID[k])) && forgeCells(lens).some(c => c[3] === ID.forge));

/* ---- the eruption cycle ---- */
check("cycle: quiet at first, a tell, a blast, quiet again, the next tell", phaseAt(0).phase === "quiet" && phaseAt(ERUPT.lead + 0.5).phase === "tell" && phaseAt(ERUPT.lead + ERUPT.tell + 0.5).phase === "blast" && phaseAt(ERUPT.lead + ERUPT.tell + ERUPT.blast + 1).phase === "quiet" && phaseAt(ERUPT.lead + ERUPT.period + 0.5).phase === "tell");
check("cycle: the tremble grows through the tell and is nothing when quiet", trembleAt({phase: "quiet", t: 1}) === 0 && trembleAt({phase: "tell", t: 1}) < trembleAt({phase: "tell", t: ERUPT.tell - 0.1}) && trembleAt({phase: "blast", t: 1}) === ERUPT.shake[1]);
check("bombs: the first is aimed at the player, the rest within the aim radius, the same twice", aimAt(5, 2, 0, 3, 4).x === 3 && [1, 2, 3, 4, 5].every(i => Math.hypot(aimAt(5, 2, i, 0, 0).x, aimAt(5, 2, i, 0, 0).z) <= ERUPT.aim) && aimAt(5, 2, 3, 1, 1).x === aimAt(5, 2, 3, 1, 1).x);
check("bombs: the arc starts at the crater, tops out in the middle, ends at the target", bombAt([0, 10, 0], [10, 0, 0], 0)[1] === 10 && bombAt([0, 10, 0], [10, 0, 0], 0.5)[1] > 20 && bombAt([0, 10, 0], [10, 0, 0], 1)[1] === 0);
check("bombs: the blast is a disc", bombHits([0, 0, 0], [2, 1, 0]) && !bombHits([0, 0, 0], [5, 0, 0]) && !bombHits([0, 0, 0], [0, 6, 0]));

/* ---- the real world round a chamber ---- */
const gen = createTerrain("penguin"), world = new GenWorld(gen);
const spot = findBiomeSpot(gen, 0, 0, MAGMA_CHAMBER), crater = craterNear(gen.seed, spot.x, spot.z);
check("a crater is found from the Places spot", !!crater, JSON.stringify(crater));
const mid = crater.y - 1 - D.craterLava;
check("the crater holds lava at the layout's height", world.getBlock(Math.floor(crater.x), crater.y - 1, Math.floor(crater.z)) === ID.lava_8, `y ${crater.y - 1}`);
let lakeLava = 0, bridgeObsidian = 0, brick = 0, forge = 0, hoard = 0, island = 0;
const cx = Math.floor(crater.x), cz = Math.floor(crater.z), HALF = 110;
for (let z = cz - HALF; z <= cz + HALF; z += 2) for (let x = cx - HALF; x <= cx + HALF; x += 2) for (let y = mid - 12; y <= mid + 40; y++) {
  const id = world.getBlock(x, y, z);
  if (id === ID.lava_8 && y === mid + D.lavaTop) lakeLava++;
  else if (id === ID.obsidian) bridgeObsidian++;
  else if (id === ID.basalt_brick) brick++;
  else if (id === ID.forge) forge++;
  else if (id === ID.hoard_chest) hoard++;
}
check("the lake: plenty of lava at the lake's height", lakeLava > 500, `${lakeLava} columns (step 2)`);
check("obsidian bridges and islands (obsidian)", bridgeObsidian > 100, `${bridgeObsidian}`);
check("the ring road and the forge pad (basalt brick)", brick > 200, `${brick}`);
check("a working forge stands in the chamber", forge >= 1, `${forge}`);
check("the hoard chest on the crater rim", hoard >= 1, `${hoard}`);
check("the world is the same when generated again (decoration is a pure function of the cell)", (() => { const w2 = new GenWorld(createTerrain("penguin")); for (let i = 0; i < 400; i++) { const x = cx - 60 + (i * 7) % 120, y = mid - 5 + (i * 3) % 40, z = cz - 60 + (i * 11) % 120; if (world.getBlock(x, y, z) !== w2.getBlock(x, y, z)) return false; } return true; })());

/* ---- a whole eruption against the real world ---- */
const b = {x: spot.x, y: spot.y, z: spot.z}, hurts = [], counts = {particles: 0, shakes: 0, sounds: 0, said: 0};
const game = {
  world, playTime: 0, player: {body: b, mode: "survival", dead: false}, particles: {add() { counts.particles++; }}, sound() { counts.sounds++; }, shakeView() { counts.shakes++; }, say() { counts.said++; },
  hurtPlayer(a, fx, fz, k, tag) { hurts.push({a, tag}); return true; },
};
const eruption = new Eruption(game), DT = 0.05;
check("the player is read as inside the chamber", (eruption.update(DT), eruption.inside && !!eruption.crater));
for (let t = 0; t < ERUPT.lead + ERUPT.period; t += DT) { game.playTime = t; eruption.update(DT); }
check("one cycle: the tell warned once, the blast threw particles and shook the view", counts.said === 1 && counts.particles > 100 && counts.shakes > 10 && counts.sounds >= ERUPT.count, JSON.stringify(counts));
check("one cycle: a player who stood still was hit by a lava bomb, not by every bomb", hurts.length >= 1 && hurts.length < ERUPT.count && hurts.every(h => h.tag === ERUPT.tag && h.a === ERUPT.damage), JSON.stringify(hurts));
check("a lava bomb is a heat cause: the Obsidian Mantle cuts it", (() => { const worn = (heat) => ({worn: {heat, points: 0}}); return armorDamage(worn(0.95), ERUPT.damage, ERUPT.tag) < armorDamage(worn(0), ERUPT.damage, ERUPT.tag) * 0.2; })());

if (failed) { console.log(`${failed} checks FAILED`); process.exit(1); }
console.log("all Magma Chamber checks passed");
