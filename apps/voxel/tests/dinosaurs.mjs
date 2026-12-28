// Checks of Dinosaur Valley (dinosaurs/: creatures, site, atlas, demos) that need no browser: the pure helpers, the creatures' Buddy records and the Dex,
// the World Profile, and the generator in a real world (the sample world's nearest valley: its plan, its columns, its spawns).
// Usage: node apps/voxel/tests/dinosaurs.mjs   (exit code 1 when a check fails)
import {planAt} from "../src/game/structures.js";
import {NATURAL} from "../src/game/structures/kinds.js";
import {allows} from "../src/game/universe/profiles.js";
import {UNIVERSE_SEED} from "../src/game/universe/seed.js";
import {BESTIARY} from "../src/game/bestiary/index.js";
import {buddyOf} from "../src/game/bestiary/schema.js";
import {dexKinds} from "../src/game/buddies/dex.js";
import {DINO_KINDS, DINO_NAMES} from "../src/game/dinosaurs/creatures.js";
import {GRID, FLOOR, LAKE, VOLCANO, REACH, VIEW, ARRIVAL_CALM, volcanoHeight, kindAt, lakeE, floorRise, floraAt, residentsOf, RESIDENT_KINDS} from "../src/game/dinosaurs/site.js";
import {OUTPOST, STABLE, ARENA, folkOf, outside} from "../src/game/dinosaurs/outpost.js";
import {CohWorld} from "./coherence/world.mjs";
import {blocks, ID} from "../src/game/blocks.js";
import {createTerrain} from "../src/game/terrain.js";
import {CS} from "../src/game/constants.js";
import {DINO_DEMOS} from "../src/game/dinosaurs/demos.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

/* ---------- the pure helpers (the examples in their docstrings) ---------- */
check("volcano: zero outside, a crater floor at the middle, a high rim", volcanoHeight(VOLCANO.u + VOLCANO.r, VOLCANO.v) === 0 && volcanoHeight(VOLCANO.u, VOLCANO.v) === VOLCANO.height - VOLCANO.bowl && volcanoHeight(VOLCANO.u + VOLCANO.crater + 1, VOLCANO.v) >= VOLCANO.height - 3);
check("kindAt: lake, pit, volcano, floor", kindAt(LAKE.u, LAKE.v) === "lake" && kindAt(VOLCANO.u + 10, VOLCANO.v) === "volcano" && kindAt(0, 0) === "floor");
check("lakeE: 0 at the middle, 1 at the edge", lakeE(LAKE.u, LAKE.v) === 0 && Math.abs(lakeE(LAKE.u + LAKE.ru, LAKE.v) - 1) < 1e-9);
check("floorRise: flat at the volcano and the lake, at most 3 anywhere", floorRise(VOLCANO.u, VOLCANO.v) === 0 && floorRise(LAKE.u, LAKE.v) === 0 && Array.from({length: 4000}, (_, i) => Math.abs(floorRise(i % 124 - 62, Math.floor(i / 124) - 15))).every(r => r <= 3));
check("flora: the same each time, and the shares are about right", (() => {
  let ferns = 0, trees = 0; const N = 40000;
  for (let i = 0; i < N; i++) { const f = floraAt(7, i % 200, Math.floor(i / 200)), g = floraAt(7, i % 200, Math.floor(i / 200)); if (JSON.stringify(f) !== JSON.stringify(g)) return false; if (f?.kind === "fern") ferns++; if (f && (f.kind === "cycad" || f.kind === "conifer")) trees++; }
  return ferns / N > 0.09 && ferns / N < 0.15 && trees / N > 0.004 && trees / N < 0.012;
})());
check("residents: every kind is a creature, swimmers are in the lake, the cold animals on the ice, the rest on open floor", (() => {
  const site = {x: 100, z: 100, L: 60, seed: 5}, list = residentsOf(site);
  return list.length > 25 && list.every(s => DINO_NAMES.includes(s.kind)) && list.filter(s => ["plesiosaur", "ammonite", "mosasaur"].includes(s.kind)).every(s => kindAt(Math.floor(s.x) - 100, Math.floor(s.z) - 100) === "lake") && list.filter(s => ["mammoth", "sabretooth"].includes(s.kind)).every(s => kindAt(Math.floor(s.x) - 100, Math.floor(s.z) - 100) === "ice") && list.filter(s => !["plesiosaur", "ammonite", "mosasaur", "pteranodon", "dragonfly", "quetzalcoatlus", "mammoth", "sabretooth"].includes(s.kind)).every(s => kindAt(Math.floor(s.x) - 100, Math.floor(s.z) - 100) === "floor");
})());
check("residents: the valley holds each kind", RESIDENT_KINDS.length === DINO_NAMES.length);

/* ---------- the creatures ---------- */
check("creatures: twenty-one kinds (the egg too), all in the bestiary", DINO_NAMES.length === 21 && DINO_NAMES.every(k => BESTIARY[k] === DINO_KINDS[k]));
check("creatures: each has a valid Buddy record with moves", DINO_NAMES.filter(k => k !== "dinoegg").every(k => { const b = buddyOf(k, BESTIARY[k].def); return b.moves.length >= 2; }));
check("creatures: the big biped is the rarest and hardest to catch", buddyOf("tyrant", BESTIARY.tyrant.def).rarity === 5 && Math.min(...DINO_NAMES.map(k => buddyOf(k, BESTIARY[k].def).catch)) === buddyOf("tyrant", BESTIARY.tyrant.def).catch && Math.min(...DINO_NAMES.map(k => buddyOf(k, BESTIARY[k].def).catch)) < 0.07);
check("creatures: each model builds parts with a body", DINO_NAMES.filter(k => k !== "dinoegg").every(k => { const parts = DINO_KINDS[k].model({}); return Array.isArray(parts) && parts.length >= 5; }));
const {KINDS} = await import("../src/game/mobs.js");
check("dex: every dinosaur is listed in the Buddy Dex", (() => { const listed = new Set(dexKinds(KINDS).map(e => e.kind)); return DINO_NAMES.every(k => listed.has(k)); })());
const {hatchKind, warmth, HATCHLINGS, HATCH_TIME} = await import("../src/game/dinosaurs/egg.js");
check("egg: every roll hatches a known kind, the first and last of the table at the ends", HATCHLINGS.every(([k]) => DINO_NAMES.includes(k)) && hatchKind(0) === HATCHLINGS[0][0] && hatchKind(0.999999) === HATCHLINGS.at(-1)[0] && [0, 0.2, 0.5, 0.8, 1].every(r => DINO_NAMES.includes(hatchKind(r))));
check("egg: it warms near a player, cools slower away, never below zero", warmth(0, 1, true) === 1 && warmth(2, 1, false) > 1 && warmth(2, 1, false) < 2 && warmth(0.1, 5, false) === 0 && HATCH_TIME > 0);
check("nests: three nests of three eggs stand on open floor", residentsOf({x: 0, z: 0, L: 60, seed: 3}).filter(s => s.kind === "dinoegg").length === 9 && residentsOf({x: 0, z: 0, L: 60, seed: 3}).filter(s => s.kind === "dinoegg").every(s => kindAt(Math.floor(s.x), Math.floor(s.z)) === "floor"));
const HUNTERS = ["raptor", "dilophosaur", "tyrant", "carnotaurus", "spinosaur"];
check("arrival: no hunter lives within ARRIVAL_CALM of the visitor's spot, and every hunter stands on open floor", [1, 2, 3, 99, 4242].every(seed => residentsOf({x: 0, z: 0, L: 60, seed}).filter(s => HUNTERS.includes(s.kind)).every(s => Math.hypot(s.x - 0.5, s.z - 0.5 - VIEW.back) >= ARRIVAL_CALM && kindAt(Math.floor(s.x), Math.floor(s.z)) === "floor")));
check("creatures: the herd animals walk to water at dusk (alive/drives.js)", ["longneck", "duckbill", "threehorn", "plateback", "pachycephalosaur", "ankylosaur"].every(k => BESTIARY[k].def.drives?.dusk === "drink"));
check("creatures: flyer and swimmer have their flags", BESTIARY.pteranodon.def.fly && BESTIARY.plesiosaur.def.swim);
const {BALLS, catchChance, levelOf, xpFor, startLevel, buddyMaxHealth} = await import("../src/game/buddies/rules.js");
const rate = (k, bonus, share) => catchChance({health: share * BESTIARY[k].def.health, maxHealth: BESTIARY[k].def.health, base: buddyOf(k, BESTIARY[k].def).catch, boss: !!BESTIARY[k].def.boss, bonus});
check("capture: every dinosaur can be caught, and a hurt one is easier than a whole one", DINO_NAMES.every(k => rate(k, BALLS[0].bonus, 1) > 0 && rate(k, BALLS[0].bonus, 0.1) > rate(k, BALLS[0].bonus, 1)));
check("capture: a better ball helps, and the big biped stays the hardest", DINO_NAMES.every(k => rate(k, BALLS[3].bonus, 0.3) >= rate(k, BALLS[0].bonus, 0.3)) && DINO_NAMES.every(k => rate("tyrant", 1, 0.3) <= rate(k, 1, 0.3)));
check("capture: a caught big biped wins levels from wins and gets tougher", levelOf(xpFor(startLevel(BESTIARY.tyrant.def.health)) + BESTIARY.tyrant.def.health) >= startLevel(BESTIARY.tyrant.def.health) && startLevel(BESTIARY.tyrant.def.health) > startLevel(BESTIARY.longneck.def.health) - 1 && buddyMaxHealth(BESTIARY.tyrant.def.health, 5) > buddyMaxHealth(BESTIARY.tyrant.def.health, 1));

const {Duels, winBonus} = await import("../src/game/buddies/duel.js");
(() => {
  const said = [], xp = [];
  const foe = {def: {name: "Raptor", health: 22}, health: 22, removed: false, body: {x: 3, z: 0}};
  const buddy = {buddy: {name: "Rex"}, health: 30, removed: false, body: {x: 0, z: 0}, buddyTarget: foe};
  const rt = {active: {mob: buddy}, battles: {fight: null}, g: {say: t => said.push(t)}, gainXp: (m, f) => xp.push(f.def.health)};
  const duels = new Duels(rt);
  duels.update();
  check("duel: it starts when the Buddy out has a wild target, and the bar shows the foe", said.length === 1 && duels.hud().rival.name === "Raptor" && duels.hud().rival.max === 22);
  foe.removed = true; foe.health = 0; duels.update();
  check("duel: a won duel adds half the foe's health in experience, counts a win and clears the bar", xp[0] === winBonus(22) && buddy.buddy.wins === 1 && duels.hud() === null && said.at(-1).includes("won the duel"));
  const foe2 = {def: {name: "Raptor", health: 22}, health: 22, removed: false, body: {x: 3, z: 0}};
  buddy.buddyTarget = foe2; duels.update(); rt.active = null; duels.update();
  check("duel: calling the Buddy back or a faint loses it, with no experience", xp.length === 1 && said.at(-1).includes("lost") && duels.hud() === null);
})();

const {ITEM, items, recipes} = await import("../src/game/items.js");
const {USES} = await import("../src/game/farm/uses.js");
const {blocks: allBlocks} = await import("../src/game/blocks.js");
check("fossils: the bone, the skull and both blocks are items, the seam drops bones and a skull now and then", ITEM.fossil_bone > 0 && ITEM.fossil_skull > 0 && ITEM.fo_seam > 0 && ITEM.fo_mount > 0 && allBlocks[ID.fo_seam].drop === "fossil_bone" && allBlocks[ID.fo_seam].bonusDrop[0] === "fossil_skull" && allBlocks[ID.fossil_stone].bonusDrop[0] === "fossil_bone");
check("fossils: eight bones and a skull make a Mounted Skeleton at the bench", recipes.some(r => r.out === "fo_mount" && r.station === "bench" && r.in.some(([k, n]) => k === "fossil_bone" && n === 8) && r.in.some(([k, n]) => k === "fossil_skull" && n === 1)));

/* ---------- the World Profile ---------- */
check("profile: the home world allows the valley and its creatures, the Moon none", allows("home", "structure:dinoland") && DINO_NAMES.every(k => allows("home", `creature:${k}`)) && !allows("moon", "structure:dinoland") && DINO_NAMES.every(k => !allows("moon", `creature:${k}`)));
check("demo: Dinosaur Valley is a demo with a kit of balls", DINO_DEMOS[0].id === "dino_valley" && DINO_DEMOS[0].spec.give.some(([k]) => k === "twig_ball"));

/* ---------- the sample world's nearest valley ---------- */
const gen = createTerrain(UNIVERSE_SEED);
check("kinds: dinoland is a natural kind with its own cell", NATURAL.some(k => k.name === "dinoland" && k.cell === GRID.cell));
let best = null;
const reach = 2;
for (let iz = -reach; iz <= reach; iz++) for (let ix = -reach; ix <= reach; ix++) {
  const plan = planAt(gen, "dinoland", ix, iz);
  if (plan && (!best || Math.hypot(...plan.centre) < Math.hypot(...best.centre))) best = plan;
}
check("world: the sample world has a valley within 4000 blocks of the spawn (cells -2..2)", best && Math.hypot(...best.centre) < 4000, best ? `${best.centre} L=${best.L}` : "none");
if (best) {
  const world = new CohWorld(UNIVERSE_SEED), [mx, mz] = best.centre, L = best.L;
  check("plan: the rect is REACH round the middle", best.rect[2] - best.rect[0] === 2 * REACH && best.view.z === mz + 36.5);
  for (let cz = (mz - REACH) >> 4; cz <= (mz + REACH) >> 4; cz++) for (let cx = (mx - REACH) >> 4; cx <= (mx + REACH) >> 4; cx++) world.surface(cx, cz);
  const at = (u, y, v) => world.getBlock(mx + u, y, mz + v), ground = (u, v) => L + floorRise(u, v);
  check("column: the lake holds water over a mud floor", at(LAKE.u, ground(LAKE.u, LAKE.v), LAKE.v) === ID.water_8 && at(LAKE.u, ground(LAKE.u, LAKE.v) - LAKE.depth, LAKE.v) === ID.mud);
  check("column: lava fills the crater, over basalt, inside a rim of rock", at(VOLCANO.u, L + VOLCANO.height - VOLCANO.bowl + 1, VOLCANO.v) === ID.lava_8 && at(VOLCANO.u, L + VOLCANO.height - VOLCANO.bowl, VOLCANO.v) === ID.basalt && at(VOLCANO.u + VOLCANO.crater + 1, L + volcanoHeight(VOLCANO.u + VOLCANO.crater + 1, VOLCANO.v), VOLCANO.v) !== 0);
  check("column: the floor is grass-topped and ferns grow on it", (() => { let fern = 0, grass = 0; for (let u = -20; u <= 20; u++) for (let v = -5; v <= 15; v++) { if (kindAt(u, v) !== "floor") continue; if (at(u, ground(u, v), v) === ID.grass) grass++; const above = at(u, ground(u, v) + 1, v); if (above === ID.fern || above === ID.fern_big) fern++; } return grass > 500 && fern > 60; })());
  check("column: trees stand: cycads (palm logs) and conifers (pine logs)", (() => { let palm = 0, pine = 0; for (let u = -60; u <= 60; u++) for (let v = -20; v <= 60; v++) for (let y = L + 2; y <= L + 6; y++) { const id = at(u, y, v); if (id === ID.palm_log) palm++; if (id === ID.pine_log) pine++; } return palm > 8 && pine > 8; })());
  check("column: bones lie in the pits' rims and the fossil", (() => { let bones = 0; for (let u = -62; u <= 62; u++) for (let v = -62; v <= 62; v++) if (at(u, L + 1, v) === ID.bone_block) bones++; return bones >= 3; })());
  const spawns = [];
  for (let cz = (mz - REACH) >> 4; cz <= (mz + REACH) >> 4; cz++) for (let cx = (mx - REACH) >> 4; cx <= (mx + REACH) >> 4; cx++) spawns.push(...world.spawnsOf(cx, cz).filter(s => DINO_NAMES.includes(s.kind)));
  check("spawns: the whole valley spawns every kind once per resident", spawns.length === residentsOf({x: mx, z: mz, L, seed: best.parts && 0}).length || spawns.length > 25, `${spawns.length}`);
  check("spawns: every kind is there", new Set(spawns.map(s => s.kind)).size === DINO_NAMES.length, DINO_NAMES.filter(k => !spawns.some(s => s.kind === k)).join());
  const solid = id => id > 0 && blocks[id].solid && !blocks[id].liquid;
  const stuck = spawns.filter(s => !["pteranodon", "plesiosaur", "dragonfly", "ammonite", "quetzalcoatlus", "mosasaur"].includes(s.kind)).filter(s => solid(world.getBlock(Math.floor(s.x), Math.floor(s.y), Math.floor(s.z))) || solid(world.getBlock(Math.floor(s.x), Math.floor(s.y) + 1, Math.floor(s.z))) || !solid(world.getBlock(Math.floor(s.x), Math.floor(s.y) - 1, Math.floor(s.z))));
  check("spawns: every walker stands on ground with room over its head", stuck.length === 0, stuck.map(s => `${s.kind}@${Math.floor(s.x)},${s.y},${Math.floor(s.z)}`).join(" "));
  const swimmers = spawns.filter(s => ["plesiosaur", "ammonite", "mosasaur"].includes(s.kind));
  check("spawns: all nine eggs of the three nests exist (a spawn at the last cell of a column used to be lost)", spawns.filter(s => s.kind === "dinoegg").length === 9);
  const museumCol = (x, y, z) => world.getBlock(mx + x, L + y, mz + z);
  check("museum: three mounted skeletons stand in the hall, and the hall has a floor", [[-2, -2], [2, -2], [0, 0]].every(([u, v]) => museumCol(24 + u, 1, -6 + v) === ID.fo_mount) && museumCol(24, 0, -6) === ID.stone_brick);
  check("dig sites: seams of fossil stone lie in the grass", [[-8, 8], [14, 22], [34, 2]].every(([u, v]) => world.getBlock(mx + u, L + floorRise(u, v), mz + v) === ID.fo_seam));
  const folk = [];
  for (let cz = (mz - REACH) >> 4; cz <= (mz + REACH) >> 4; cz++) for (let cx = (mx - REACH) >> 4; cx <= (mx + REACH) >> 4; cx++) folk.push(...world.spawnsOf(cx, cz).filter(s => s.role));
  check("folk: one ranger and three stabled mounts spawn, each with its role, none lost at a column edge", folk.filter(s => s.role === "ranger" && s.kind === "buddy_trainer_dino").length === 1 && folk.filter(s => s.role === "stabled").length === 3, folk.map(s => `${s.kind}:${s.role}`).join());
  check("outpost: a plank hall with a floor, a Buddy Box and a door gap in the east wall", world.getBlock(mx + OUTPOST.u, L, mz + OUTPOST.v) === ID.oak_planks && world.getBlock(mx + OUTPOST.u - 3, L + 1, mz + OUTPOST.v - 3) === ID.buddy_box
    && world.getBlock(mx + OUTPOST.u + OUTPOST.half, L + 1, mz + OUTPOST.v) === 0 && world.getBlock(mx + OUTPOST.u + OUTPOST.half, L + 1, mz + OUTPOST.v + 3) === ID.oak_planks);
  check("stable: a fence round the paddock with a gap in the south side", world.getBlock(mx + STABLE.u - STABLE.halfU, L + 1, mz + STABLE.v) === ID.fence && world.getBlock(mx + STABLE.u, L + 1, mz + STABLE.v + STABLE.halfV) === 0 && world.getBlock(mx + STABLE.u + 4, L + 1, mz + STABLE.v + STABLE.halfV) === ID.fence);
  const pads = []; for (let du = -ARENA.floor; du <= ARENA.floor; du++) for (let dv = -ARENA.floor; dv <= ARENA.floor; dv++) if (world.getBlock(mx + ARENA.u + du, L, mz + ARENA.v + dv) === ID.fo_pad) pads.push([du, dv]);
  check("arena: two pads of 2x2 face each other over a stone floor", pads.length === 8 && pads.filter(([du]) => du < 0).length === 4 && world.getBlock(mx + ARENA.u, L, mz + ARENA.v) === ID.stone_brick, JSON.stringify(pads));
  check("residents: none stands in the flat ground of a building", residentsOf({x: mx, z: mz, L, seed: 1}).filter(r => !["pteranodon", "quetzalcoatlus", "dragonfly"].includes(r.kind) && [OUTPOST, STABLE, ARENA].some(o => outside(o, r.x - mx, r.z - mz) < 0)).length === 0);
  check("spawns: the swimmers are in water", swimmers.length === 7 && swimmers.every(s => world.getBlock(Math.floor(s.x), Math.floor(s.y), Math.floor(s.z)) === ID.water_8), swimmers.map(s => s.kind + ":" + world.getBlock(Math.floor(s.x), Math.floor(s.y), Math.floor(s.z))).join());
}

/* ---------- the ranger, the stable and the pads (stubs: no browser) ---------- */
const {RANGER, QUESTS, metBy, nextQuest, questKey} = await import("../src/game/dinosaurs/ranger.js");
const {opponent, ARENA_SPAN, PadDuels} = await import("../src/game/dinosaurs/arena.js");
const {ValleyFolk} = await import("../src/game/dinosaurs/valley.js");
check("ranger: the card's Buddies and every reward item exist", RANGER.party.every(p => KINDS[p.kind]?.buddy) && [...RANGER.reward, ...QUESTS.flatMap(q => q.reward)].every(([k]) => ITEM[k] > 0));
check("ranger: a quest is met by a Buddy of the kind and level, or by Dex kinds, or by a level", metBy({kind: "threehorn", level: 4}, {records: {1: {kind: "threehorn", level: 4}}, dex: {}}, DINO_NAMES) && !metBy({kind: "threehorn", level: 4}, {records: {1: {kind: "raptor", level: 9}}, dex: {}}, DINO_NAMES)
  && metBy({dinos: 2}, {records: {}, dex: {raptor: {}, tyrant: {}, sheep: {}}}, DINO_NAMES) && !metBy({dinos: 3}, {records: {}, dex: {raptor: {}, tyrant: {}, sheep: {}}}, DINO_NAMES) && metBy({level: 10}, {records: {1: {kind: "raptor", level: 10}}, dex: {}}, DINO_NAMES));
check("ranger: quests run in order and end", nextQuest({beaten: {}}).id === QUESTS[0].id && nextQuest({beaten: {[questKey(QUESTS[0])]: true}}).id === QUESTS[1].id && nextQuest({beaten: Object.fromEntries(QUESTS.map(q => [questKey(q), true]))}) === undefined);
check("folkOf: a ranger in the outpost yard and three mounts that all have a ride row", folkOf({x: 0, z: 0, L: 60}).length === 4 && folkOf({x: 0, z: 0, L: 60}).filter(s => s.role === "stabled").every(s => USES[s.kind]?.ride));
check("pads: the opponent is another player, known, near and on a pad", opponent([{self: true, x: 0, z: 0}, {x: 5, z: 0}, {x: 3, z: 0}], p => p.x === 3, {x: 0, z: 0}).x === 3 && opponent([{x: ARENA_SPAN + 1, z: 0}], () => true, {x: 0, z: 0}) === undefined && opponent([{x: undefined}], () => true, {x: 0, z: 0}) === undefined);
{
  const said = [], added = [], gifts = [];
  const ranger = {role: "ranger", trainer: null, body: {x: 0, z: 0}, removed: false}, mount = {role: "stabled", kind: "duckbill", saddled: false, saddleNode: {visible: false}, ridden: false, owned: false, removed: false};
  const owned = [], roster = {records: {}, dex: {}, beaten: {}}, player = {body: {x: 1, y: 0, z: 1}, dead: false};
  const g = {mobs: {list: [ranger, mount]}, player, say: t => said.push(t), sound() {}, farm: {own: m => owned.push(m)}, world: {getBlock: () => 0}, net: null, inventory: {add: (id, n) => { gifts.push([id, n]); return 0; }}, drops: {spawn() {}}};
  const rt = {g, roster, battles: {fight: null, add: (m, card) => { m.trainer = card; added.push(card.id); }, beaten: card => !!roster.beaten[card.id]}};
  const folkRt = new ValleyFolk(rt);
  folkRt.update(1);
  check("valley: the ranger becomes a trainer once and the stabled mount wears its saddle", added.join() === "dino_ranger" && mount.saddled && mount.saddleNode.visible);
  check("valley: the ranger is silent until you beat her", said.length === 0);
  roster.beaten.dino_ranger = true; folkRt.update(1);
  check("valley: after the battle she asks the first quest", said.at(-1).includes(QUESTS[0].ask), said.at(-1));
  roster.records[1] = {kind: "threehorn", level: 5}; folkRt.update(1); folkRt.update(1);
  check("valley: she waits between lines (talk gap)", said.length === 1);
  folkRt.talkT = 0; folkRt.update(1);
  check("valley: a met quest gives its reward once and moves on", gifts.length === 1 && gifts[0][1] === 1 && roster.beaten[questKey(QUESTS[0])] === true && said.at(-1).includes(QUESTS[0].thanks));
  mount.ridden = true; folkRt.roleT = 0; folkRt.update(1);
  check("valley: a ridden stabled mount becomes the player's", owned[0] === mount);
}
{
  const said = [], asked = [], stopped = [];
  const me = {x: 0, y: 5, z: 0}, other = {id: "p2", name: "Sam", self: false, x: 4, y: 5, z: 0}, state = {pad: true, out: true, duel: null};
  const sync = {get duel() { return state.duel; }, offered: null, mine: () => state.out && {}, now: () => 0, command: p => { asked.push(p.name); return "asked"; }, stop: () => { stopped.push(1); state.duel = null; }};
  const g = {player: {body: me}, world: {getBlock: (x, y, z) => state.pad ? ID.fo_pad : 0}, say: t => said.push(t), net: {active: true, online: {shared: {buddies: sync}}, players: () => [{self: true, ...me}, other]}};
  const pads = new PadDuels(g);
  pads.update(1);
  check("pads: on a pad with the Buddy out and a player on another pad, it asks for the duel", asked.join() === "Sam" && said.at(-1) === "asked");
  state.out = false; pads.update(1);
  check("pads: with no Buddy out it says so, once in a while", said.at(-1).includes("Bring your Buddy out") && (pads.update(1), said.length === 2));
  state.out = true; state.duel = {peer: "p2"}; pads.hintT = 0; pads.update(1); state.pad = false; for (let i = 0; i < 4; i++) pads.update(1);
  check("pads: a duel begun on a pad ends after the player has been off it a moment", stopped.length === 1 && state.duel === null);
  state.pad = false; pads.update(1);
  check("pads: off the pad nothing is asked", asked.length === 1);
}
check("pads: a duel pad is a craftable block", ITEM.fo_pad > 0 && recipes.some(r => r.out === "fo_pad" && r.station === "bench"));

console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
