// The Front's Act IV (front/act4.js, steps4.js, hostage.js, draw_act4.js), checked without a browser:
//  1. the pure rules and the doctest values of the new files
//  2. the route: three missions after Ironhold, in order, with steps the runtime knows
//  3. the world: the cages, the airfield with its flag, the dumps with their kegs, the bosses, the night
//  4. the runtime pieces: the rescue (free, follow, safe, lost, refill), the capture (hold, contest), the dumps, the planes that wait for the capture
//  5. the enemies and the prisoners: creatures, who shoots whom
// Run: node tests/front4.mjs     (exit code 1 on a failure)
import {LiteWorld} from "./lite_world.mjs";
import {blocks} from "../src/game/blocks.js";
import {KINDS} from "../src/game/mobs.js";
import {GUNS} from "../src/game/military/data.js";
import {MISSIONS, centreZ, missionIndexAt} from "../src/game/front/route.js";
import {END_X, ACT_THREE_END, LAND_Y} from "../src/game/front/age.js";
import {A4, LIFELINE, AIRFIELD, CAPTURE, DUMPS, SAFE_SHARE, rescueState, holdStep, airfieldPlanes, cageSpots} from "../src/game/front/act4.js";
import {APRON_SLOTS} from "../src/game/fleet/base_place.js";
import {frontGenerator, airfieldWeight} from "../src/game/front/gen.js";
import {ENEMY_LOADOUTS, MACHINE_ROWS, ALLY_ROWS, mayAppear, kindOf, actFirst} from "../src/game/front/loadouts.js";
import {ActFour} from "../src/game/front/steps4.js";
import {Rescue, HOSTAGE_KIND, line} from "../src/game/front/hostage.js";
import {isVanguard} from "../src/game/front/soldiers.js";
import {planeRows} from "../src/game/front/motorpool.js";
import {FrontRuntime} from "../src/game/front/runtime.js";
import {NIGHT, RAID_NIGHT, nightAt} from "../src/game/front/night.js";
import {actFourRows} from "../src/game/front/armory.js";
import {GRADE} from "../src/game/front/difficulty.js";
import {wantedGunships} from "../src/game/front/air.js";
import {postAt} from "../src/game/front/convoy.js";
import {boardRows, boardTotals, progressText, unlockText, ACTS} from "../src/game/front/board.js";
import {GUN_UNLOCKS, unlockedOffers, unlockLine, armoryUnlocks, missionsDone} from "../src/game/front/armory.js";
import {HOOKS} from "../src/game/front/hooks.js";
import {ITEM} from "../src/game/items.js";
import {WEAPON_GUNS, MORE_GUNS} from "../src/game/weapons/data.js";
import {seedToInt} from "../src/game/noise.js";

const BASE = "penguin", SEED = `age:front:${BASE}`;
let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };
const gen = frontGenerator(seedToInt(BASE)), world = new LiteWorld(SEED);
const key = (x, y, z) => blocks[world.getBlock(x, y, z)].key;
const ACT4 = MISSIONS.slice(17);

/* ---------- 1. pure rules ---------- */
check("rescueState: half safe and the rest lost is done; a lost majority is a failure", rescueState(["safe", "safe", "lost", "lost"]).done && !rescueState(["safe", "safe", "freed", "lost"]).done && rescueState(["safe", "lost", "lost", "lost"]).failed && !rescueState(["safe", "safe", "freed", "lost"]).failed);
check("rescueState: caged prisoners are not lost, and no one safe yet is not done", rescueState(["caged", "caged", "caged", "caged"]).lost === 0 && !rescueState(["caged", "caged", "caged", "caged"]).done && SAFE_SHARE === 0.5);
check("holdStep: grows on the flag with no defender, falls back when contested or away, never past the hold time or under zero", holdStep(3, 1, true, false) === 4 && holdStep(3, 1, true, true) === 2 && holdStep(3, 1, false, false) === 2 && holdStep(CAPTURE.seconds, 1, true, false) === CAPTURE.seconds && holdStep(0, 1, false, false) === 0);
check("the planes of Kestrel Field are the Highfield apron's types in its order, 30 blocks apart, on the strip", airfieldPlanes().map(p => p.type).join() === APRON_SLOTS.map(s => s.type).join() && airfieldPlanes().every(p => p.x >= AIRFIELD.x0 && p.x <= AIRFIELD.x1) && airfieldPlanes()[1].x - airfieldPlanes()[0].x === 30);
check("planes wait for the capture: none before it, six after, and Greystrip's are not affected", planeRows("kestrel", false).length === 0 && planeRows("kestrel", true).length === 6 && planeRows("airbase", false).length === 3 && planeRows("kestrel", true).every(r => r.z >= AIRFIELD.z0 && r.z <= AIRFIELD.z1));
check("the second night: dark over Operation Blackout, day over Lifeline and Kestrel's start, the Redoubt's night unchanged", nightAt(A4.blackout + 100) === 1 && nightAt(A4.lifeline + 100) === 0 && nightAt(A4.kestrel + 100) === 0 && nightAt((NIGHT.to + NIGHT.dawnFrom) / 2) === 1 && nightAt(RAID_NIGHT.from - 1) === 0);
check("the act of a mission: 0 before Act III, 11 and 17 after", actFirst(10) === 0 && actFirst(16) === 11 && actFirst(17) === 17 && actFirst(19) === 17);
check("Act IV rows only offer Act IV's soldiers (plus the officer and the sniper)", [17, 18, 19].every(i => mayAppear(i).every(([r]) => r.tier >= 17 || ["officer", "sniper"].includes(r.id))) && mayAppear(17).length < mayAppear(19).length);
check("the cage spots are four, in order of the road, off the road's middle", cageSpots().length === 4 && cageSpots().every(([x, dz], i, a) => (i === 0 || x > a[i - 1][0]) && Math.abs(dz) > 15 && x < LIFELINE.extract));

/* ---------- 2. the route ---------- */
check("Act IV: three missions after Ironhold, each starting where the one before ends, the last ending at the Front's end", MISSIONS.length === 20 && ACT4.length === 3 && ACT4[0].x0 === ACT_THREE_END && ACT4[0].x0 === A4.lifeline && ACT4.every((m, i) => i === 0 || m.x0 === ACT4[i - 1].x1) && ACT4.at(-1).x1 === END_X && ACT4.map(m => m.x0).join() === Object.values(A4).join());
check("the mission at every x of Act IV is the one that owns it", [A4.lifeline + 1, A4.kestrel + 1, A4.blackout + 1].map(missionIndexAt).join() === "17,18,19" && END_X <= 7900);
check("every step of Act IV stays inside its mission", ACT4.every(m => m.steps.every(s => [s.x, s.x0, s.x1].filter(v => v !== undefined).every(v => v >= m.x0 && v <= m.x1))));
check("Act IV has the three objectives: rescue (hostages), capture (an airfield, then a plane), destroy of the dumps (night)", ACT4[0].steps.some(s => s.kind === "rescue") && ACT4[1].steps.some(s => s.kind === "capture") && ACT4[1].steps.some(s => s.kind === "board" && s.vehicle === "plane") && ACT4[2].steps.some(s => s.kind === "destroy" && s.what === "dumps"));
check("the capture comes before the plane in Kestrel Field's steps", ACT4[1].steps.findIndex(s => s.kind === "capture") < ACT4[1].steps.findIndex(s => s.kind === "board"));
check("every mission of Act IV has a grade, gunships, a brief and a reward of medkits", ACT4.every((m, i) => GRADE[17 + i] && wantedGunships(17 + i) >= 3 && m.brief.length > 40 && m.reward.some(r => r[0] === "medkit")));

/* ---------- 3. the world ---------- */
check("each cage has a floor of grating and corner posts, and a stand of room above the floor", LIFELINE.cages.every(({x, dz}) => { const z = Math.round(centreZ(x)) + dz, gy = gen.groundAt(x, z); return key(x, gy, z) === "iron_grating" && key(x - 3, gy + 2, z - 3) === "iron_plate" && blocks[world.getBlock(x, gy + 1, z)].solid === false && blocks[world.getBlock(x, gy + 2, z)].solid === false; }));
check("a cage is open on the east side (the player right clicks the prisoner from there)", LIFELINE.cages.every(({x, dz}) => { const z = Math.round(centreZ(x)) + dz, gy = gen.groundAt(x, z); return !blocks[world.getBlock(x + 3, gy + 1, z)].solid && !blocks[world.getBlock(x + 3, gy + 2, z + 1)].solid; }));
check("a Blast Keg stands at each dump, on the ground", DUMPS.every(({x, dz}) => { const z = Math.round(centreZ(x)) + dz; return key(x, gen.groundAt(x, z) + 1, z) === "blast_keg"; }));
check("the airfield's runway is levelled and slate-grey plaster, the strip is flat", (() => { const ys = new Set(); for (let x = AIRFIELD.x0; x <= AIRFIELD.x1; x += 10) for (const z of [AIRFIELD.z0, 22, AIRFIELD.z1]) { ys.add(gen.groundAt(x, z)); if (airfieldWeight(x, z) !== 1) return false; } return ys.size === 1 && ys.has(LAND_Y) && key(7100, LAND_Y, 22) === "plaster_gray"; })());
check("the flag of the capture stands at its spot", (() => { const z = Math.round(centreZ(CAPTURE.x)) + CAPTURE.dz, gy = gen.groundAt(CAPTURE.x, z); return key(CAPTURE.x, gy + 5, z) === "iron_plate"; })());
check("each boss of Act IV is posted once, in its mission", [["commandant", 17], ["wingcmdr", 18], ["general", 19]].every(([id, m]) => { const rows = gen.soldiersBetween(MISSIONS[m].x0, MISSIONS[m].x1).filter(s => s.kind === `fr_${id}`); return rows.length === 1; }));
check("every Act IV mission holds soldiers to clear, and Lifeline's cages have guards", ACT4.every(m => gen.soldiersBetween(m.x0, m.x1).length >= 30) && LIFELINE.cages.every(({x}) => gen.soldiersBetween(x, x).some(s => s.kind === "fr_jailer")));
check("an Armory keeper stands at the start of each Act IV mission", actFourRows(gen.groundAt).length === 3 && actFourRows(gen.groundAt).every((r, i) => r.shop === "armory" && Math.abs(r.x - Object.values(A4)[i]) < 30));
check("no prisoner is posted by the generator (the rescue makes them: they are not soldiers to clear)", ACT4.every(m => gen.soldiersBetween(m.x0, m.x1).every(s => s.kind !== HOSTAGE_KIND)));

/* ---------- 4. the runtime pieces ---------- */
const edits = new Map(), at = (x, y, z) => `${x},${y},${z}`;
const made = [];
const g = {
  player: {body: {x: 0, y: 60, z: 0}, spawn: [0, 0, 0], health: 20, dead: false}, said: [],
  world: {getBlock: (x, y, z) => edits.get(at(x, y, z)) ?? world.getBlock(x, y, z), terrain: null},
  say(t) { this.said.push(t); },
  mobs: {hooks: {say: t => g.said.push(t)}, list: made, remove(m) { m.removed = true; }, spawn(kind, x, y, z, o) { const m = {kind, def: KINDS[kind], body: {x, y, z}, health: 28, bst: {}, home: o.home, removed: false}; made.push(m); return m; }},
};
const keys = [];
const down = new Set();
const rt = {g, site: {origin: [0, 0], gen}, state: {done: []}, localX: 0, gen, step: null, keysOf: () => keys, isDown: k => down.has(k), say: t => g.said.push(t)};
const act = new ActFour(rt);
act.rescue = new Rescue(g, rt.site);
check("rescue: no prisoner is made until you are near a cage, and the camp starts all caged", (() => { g.player.body.x = A4.lifeline; act.update(1, "lifeline"); return made.length === 0 && act.rescue.state().caged === 4; })());
check("rescue: standing by the first cage makes its prisoner on the cage's floor, caged", (() => {
  const [cx, , cz] = act.rescue.cageAt(0);
  g.player.body.x = cx; g.player.body.z = cz; act.rescue.clock = 0; act.update(1, "lifeline");
  const m = made[0];
  return m?.kind === HOSTAGE_KIND && Math.abs(m.body.x - cx) < 1 && m.body.y === gen.groundAt(LIFELINE.cages[0].x, Math.round(centreZ(LIFELINE.cages[0].x)) + LIFELINE.cages[0].dz) + 1 && act.rescue.states()[0] === "caged";
})());
check("the prisoner is a creature that is not hostile and has a click", (() => { const k = KINDS[HOSTAGE_KIND]; return k && !k.hostile && typeof k.interact === "function" && k.health === ALLY_ROWS.find(r => r.id === "hostage").health; })());
check("a caged prisoner is not a target for the Pale Regiment; a free one is", (() => { const m = made[0]; const before = isVanguard(m); KINDS[HOSTAGE_KIND].interact(g.mobs, m); return !before && isVanguard(m); })());
check("rescue: the click frees him, and the step shows one following", act.rescue.states()[0] === "freed" && act.stepState({kind: "rescue"}).progress.includes("1 following") && g.said.some(t => t.includes("free")));
check("rescue: past the extraction line a freed prisoner is safe", (() => { const m = made[0]; m.body.x = LIFELINE.extract + 3; line.x = LIFELINE.extract; m.bst.safe = true; return act.rescue.states()[0] === "safe"; })());
check("rescue: a prisoner who dies is lost, and the step is not done", (() => { made[0].health = 0; made[0].bst.safe = false; act.rescue.clock = 0; act.rescue.update(1); return act.rescue.states()[0] === "lost" && !act.stepState({kind: "rescue"}).done; })());
check("rescue: when too many are lost, fresh prisoners wait in the cages again", (() => { for (let i = 0; i < 3; i++) act.rescue.slots[i] = {mob: null, lost: true}; g.player.body.x = 0; act.rescue.clock = 0; act.rescue.update(1); return !act.rescue.state().failed && act.rescue.state().lost === 0 && g.said.some(t => t.includes("fresh prisoners")); })());
check("rescue: done when half are safe and the rest are lost", (() => { act.rescue.slots = [{mob: {bst: {safe: true, freed: true}}, lost: false}, {mob: {bst: {safe: true, freed: true}}, lost: false}, {mob: null, lost: true}, {mob: null, lost: true}]; return act.stepState({kind: "rescue"}).done; })());
check("destroy dumps: none has gone off at first, a gone keg counts, all gone is done", (() => {
  const first = act.stepState({kind: "destroy", what: "dumps"}).progress === "0 of 3 dumps blown" && act.dumpsBlown() === 0;
  act.dumpBlocks().slice(0, 2).forEach(([x, y, z]) => edits.set(at(x, y, z), 0));
  act.update(0.1, "blackout");
  const two = act.dumpsBlown() === 2 && !act.stepState({kind: "destroy", what: "dumps"}).done;
  act.dumpBlocks().slice(0, 1).forEach(([x, y, z]) => edits.set(at(x, y, z), -1)); // the first dump's chunk unloads once the player is far: it stays counted
  act.dumpBlocks().forEach(([x, y, z], i) => { if (i) edits.set(at(x, y, z), 0); });
  act.update(0.1, "blackout");
  return first && two && act.dumpsBlown() === 3 && act.stepState({kind: "destroy", what: "dumps"}).done;
})());
check("the charges of the viaduct are not the dumps' business", act.stepState({kind: "destroy", what: "charges"}) === undefined && act.stepState({kind: "escort"}) === undefined);

const capStep = {kind: "capture", x0: A4.kestrel + 50, x1: A4.blackout - 20};
const [fx, fz] = act.flagAt();
const postKey = (kind, x, z) => `${kind}:${Math.round(x)},45,${Math.round(z)}`;
const near = postKey("fr_fieldguard", fx + 20, fz), far = postKey("fr_fieldguard", fx + 200, fz);
keys.push(near, far);
rt.step = capStep;
check("capture: a defender near the flag contests it (a post up, within 45 blocks); one far off does not", act.defendersNear(capStep) === 1 && postAt(near).x === Math.round(fx + 20));
g.player.body.x = fx; g.player.body.z = fz; act.look = 0; act.updateCapture(1, capStep);
check("capture: standing on a contested flag holds nothing, and the step says so", act.held === 0 && act.stepState(capStep).progress.includes("contested") && !act.stepState(capStep).done);
down.add(near); act.look = 0;
for (let i = 0; i < 4; i++) act.updateCapture(1, capStep);
check("capture: with the defender down the hold grows second by second", act.held === 4 && act.stepState(capStep).progress === "Holding the flag: 4 of 8 s");
g.player.body.x = fx + 40; act.updateCapture(2, capStep);
check("capture: walking off the flag lets the hold fall back", act.held === 2);
g.player.body.x = fx;
for (let i = 0; i < 10; i++) act.updateCapture(1, capStep);
check("capture: eight seconds on the flag ends the step", act.stepState(capStep).done && act.held === CAPTURE.seconds);
check("the runtime knows the airfield is captured once the capture step is behind it (planes park then)", (() => { const k = MISSIONS.findIndex(m => m.id === "kestrel"), cap = MISSIONS[k].steps.findIndex(s => s.kind === "capture"), ask = (step, done = []) => FrontRuntime.prototype.captured.call({mission: MISSIONS[k], state: {step, done}}); return !ask(cap) && ask(cap + 1) && ask(0, ["kestrel"]) && !FrontRuntime.prototype.captured.call({mission: MISSIONS[17], state: {step: 3, done: []}}); })());

/* ---------- 5. the enemies ---------- */
const act4Rows = [...ENEMY_LOADOUTS, ...MACHINE_ROWS].filter(r => r.tier >= 17);
check("every Act IV enemy is a registered hostile creature with a name and a note", act4Rows.length >= 13 && act4Rows.every(r => KINDS[kindOf(r)]?.hostile && r.name && r.note));
check("a note is short (the Field Guide line)", [...act4Rows, ...ALLY_ROWS.filter(r => r.tier >= 17)].every(r => r.note.split(/\s+/).length <= 12));
check("a soldier of Act IV carries a gun of the Armory's table", ENEMY_LOADOUTS.filter(r => r.tier >= 17).every(r => GUNS[r.gun]));
check("a soldier id is used once", new Set([...ENEMY_LOADOUTS, ...MACHINE_ROWS, ...ALLY_ROWS].map(r => r.id)).size === ENEMY_LOADOUTS.length + MACHINE_ROWS.length + ALLY_ROWS.length);

/* ---------- 6. the board and the Armory ---------- */
const rows0 = boardRows({}), rowsMid = boardRows({done: ["landing", "harrow"], steps: {bridge: 2, kestrel: 3}, scores: {landing: {score: 1800, rank: "A"}}});
check("board: a row for every mission, acts head the right rows, and the headings are the four acts in order", rows0.length === MISSIONS.length && rows0.filter(r => r.heading).map(r => r.index).join() === ACTS.map(a => a.first).join() && rows0[17].heading === "Act IV: The Last Camps");
check("board: a finished mission shows every step, an open one the furthest step, an untouched one none", rowsMid[0].step === rowsMid[0].steps && rowsMid[2].step === 2 && rowsMid[18].step === 3 && rowsMid[19].step === 0 && rowsMid.every(r => r.step <= r.steps));
check("board: totals add up missions, steps and scores; the progress bar shows the steps", (() => { const t = boardTotals(rowsMid); return t.done === 2 && t.missions === 20 && t.steps === 3 + 3 + 2 + 3 && t.allSteps === MISSIONS.reduce((n, m) => n + m.steps.length, 0) && t.score === 1800 && progressText({step: 2, steps: 4}) === "[##..] 2 of 4 steps"; })());
check("board: the three Act IV missions each show the Armory gun they unlock, no other mission does", rows0.filter(r => r.unlock).map(r => r.id).join() === "lifeline,kestrel,blackout" && unlockText({done: false, unlock: rows0[17].unlock}).includes("after this mission") && unlockText({done: true, unlock: rows0[17].unlock}).includes("on sale now"));
check("Armory: the unlocked guns are real player guns, priced in credits, one per Act IV mission", GUN_UNLOCKS.length === 3 && GUN_UNLOCKS.every(([id, gun, credits], i) => id === ACT4[i].id && (WEAPON_GUNS[gun] || MORE_GUNS[gun]) && ITEM[gun] !== undefined && credits > 0) && new Set(GUN_UNLOCKS.map(u => u[1])).size === 3);
check("Armory: a gun is on sale only after its mission, for credits", unlockedOffers([]).length === 0 && unlockedOffers(["lifeline"]).length === 1 && unlockedOffers(["lifeline", "blackout"]).map(o => o.get[0]).join() === "suppressed_sniper,anti_materiel_rifle" && unlockedOffers(["kestrel"])[0].give[0] === "supply_credit");
check("Armory: the keeper reads the missions done from the Front Age's runtime, else from the shared world's Front part, else nothing", missionsDone({ages: {id: "front", run: {state: {done: ["lifeline"]}}}}).join() === "lifeline" && missionsDone({ages: {id: "home"}, vast: {front: {toJSON: () => ({done: ["kestrel"]})}}}).join() === "kestrel" && missionsDone({ages: {id: "home"}, vast: {front: {toJSON: () => null}}}).length === 0 && armoryUnlocks({ages: {id: "home"}}).length === 0);
check("a finished Act IV mission says which gun is on sale; other missions say nothing of the kind", GUN_UNLOCKS.every(([id]) => typeof HOOKS.onMissionEnd[id] === "function" && unlockLine(id).startsWith("Armory:")) && unlockLine("landing") === null && !HOOKS.onMissionEnd.landing);

console.log(failed ? `${failed} FAILED` : "all Act IV checks passed");
process.exit(failed ? 1 : 0);
