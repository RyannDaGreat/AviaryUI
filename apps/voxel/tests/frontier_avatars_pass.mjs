// The avatars pass: nothing listed as shown loses its creature in the middle of the pass, and one resident whose step throws is reported by name while the others go on (life.js drop/flushDrops/pass/stepShown).
// The creatures are stand-ins (no renderer); the town, the day and the bodies are real. Run: node tests/frontier_avatars_pass.mjs
import {makeHeadTown} from "../src/game/frontier/match/headtown.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const NOON = 0.3, DT = 0.1, PASSES = 3, MORNING = 0.13, MORNING_DT = 0.25, MORNING_PASSES = 80, MIN_WALKERS = 5, LEFTOVER_DT = 7e-17, NEAR_SHIFT = 0.4, BANK = 1e6; // morning: the farmers and the market-goers leave; // time of day with the town awake; seconds of a pass; passes run

const head = makeHeadTown({simId: "v9", townId: 0}), {rt, av} = head, g = rt.g;
const errors = [], realError = console.error; console.error = (...a) => errors.push(a.join(" ")); // the reports go to the console: read here, not printed
const stubCreature = (x, y, z) => ({body: {x, y, z, w: 0.6, h: 1.25, vx: 0, vy: 0, vz: 0, onGround: true}, model: {group: {position: {y, set() {}}, scale: {setScalar() {}, x: 1}}, parts: {}, rig: null}, frontier: null});
g.mobs.spawn = (kind, x, y, z) => { const m = stubCreature(x, y, z); g.mobs.list.push(m); return m; };
g.mobs.animate = () => {}; g.player.body = {x: head.town.cx + 0.5, y: 41, z: head.town.cz + 0.5, vx: 0, vy: 0, vz: 0};
Object.assign(rt, {wayfarers: {hides: () => false}, roadcrews: {hides: () => false}, sitecrews: {hides: () => false, musterKey: () => ""}, scenes: {pose() {}, placeOf: () => null, actorsOf: () => []}, fieldwork: {works: () => true, farms: () => []}});
for (const [obj, names] of [[av.acts, ["tick", "apply"]], [av.deaths, ["update"]], [av.perf, ["update"]], [av.sky, ["update"]]]) for (const n of names) obj[n] = () => {};
av.showPacks = () => {}; av.acts.meals.frameOf = (e, w) => w; // no rig in the stand-in creatures
rt.clock = 1 + NOON; av.selectT = 0;

const pass = () => { av.update(DT); };
pass(); if (process.env.DBG) console.log("errors", errors.slice(0, 3).map(t => t.slice(0, 300)), "entries", av.entries.size, "selectT", av.selectT);
const shownNow = () => [...av.entries.values()].filter(e => e.mob);
check(shownNow().length > 10, `the town is shown: ${shownNow().length} residents have a creature`);

// 1. a plan change in the middle of the pass (something asks every resident's entry after the plan moved): nobody listed loses a creature while the pass runs
let reportsBefore = errors.length, lostInPass = 0;
av.acts.apply = e => { if (av.passing === false) return; if (e === shownNow()[0] || true) { av.planChanged(); for (const other of [...av.entries.values()]) { av.entry(other.person, other.town); } } };
for (let i = 0; i < PASSES; i++) { rt.clock += DT / 720; pass(); }
const noCreature = errors.slice(reportsBefore).filter(t => /has no creature/.test(t));
check(noCreature.length === 0, `a plan change in the middle of the pass: ${noCreature.length} reports of a listed resident with no creature (expect 0)`);

// 2. one resident's step throws: it is reported by name, the pass goes on for the rest
av.acts.apply = () => {}; av.selectT = 0; pass(); // the town is shown again after the plan change
const victim = shownNow()[3], seen = new Set(), others = shownNow().filter(e => e !== victim);
const stepped = new Set(), realStep = av.bodies.step.bind(av.bodies);
av.bodies.step = (e, ...rest) => { if (e === victim) throw new TypeError("Cannot read properties of null (reading 'model')"); stepped.add(e); return realStep(e, ...rest); };
const before = errors.length; let threw = null;
try { pass(); } catch (error) { threw = error; }
const told = errors.slice(before).filter(t => t.includes(victim.person.name));
check(threw === null, "one resident's step throws: the pass does not");
check(told.length >= 1, `the fault is reported loudly with the resident's name (${told.length} report)`);
check(others.every(e => stepped.has(e)), `the others went on: ${[...stepped].length} of ${others.length} stepped`);

// 3. a frame of no time (dt 0) is no stop: the bodies that walked read as walking after it (0 / 0 read "not moving": the page's dump had 40 of 67 adults "held up on the way", all with a complete route)
av.bodies.step = realStep; rt.speed = 1; rt.clock = 1 + MORNING; av.selectT = 0;
for (let i = 0; i < MORNING_PASSES; i++) { rt.clock += MORNING_DT / 720; av.update(MORNING_DT); }
const walkers = shownNow().filter(e => e.mob.body.moving);
av.update(0); av.update(LEFTOVER_DT); // a frame of no time, and the 7e-17 s leftover of game.js's frame loop (v9page's dt probe: 9 percent of the page's frames)
const stillWalking = walkers.filter(e => e.mob.body.moving);
check(walkers.length >= MIN_WALKERS, `${walkers.length} residents are walking in the morning`);
check(stillWalking.length === walkers.length, `a frame of no time (0 and 7e-17 s) keeps the walkers walking: ${stillWalking.length} of ${walkers.length} (old code: 0)`);

// 4. a spot inside a block that a body stands next to (blocked "near") is not searched again for a spot that moved a little: such a search takes the whole window (60000 cells on the page's town) and the crowd shifts the spot all day
const near = shownNow()[0], nb = near.mob.body, bodies = av.bodies, goal = [nb.x + NEAR_SHIFT, nb.z];
Object.assign(near.bd, {goal, route: null, searchAt: 0, retryAt: 0, blocked: {since: 0, version: -1, near: true, kind: "near", reason: "the spot is inside a block"}});
bodies.searchBank = BANK; const ran = bodies.findRouteFor(near, near.bd, nb, {x: goal[0] + NEAR_SHIFT, z: goal[1], doing: "is walking"});
check(ran === false && bodies.searchBank === BANK, `a near-blocked body does not search again for a spot that moved ${NEAR_SHIFT} blocks (ran ${ran}, bank spent ${BANK - bodies.searchBank}; old code: a search runs)`);

console.error = realError;
console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
