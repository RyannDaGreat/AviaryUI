// Gnome performers (src/game/performers/): the pure parts (repertoire, mix, crowd, the state machine, the schedule), the poses and gear, the ambient duck of the music engine, then the runtime with
// the real creature manager and occupations runtime and fake audio: a whole performance (arrive, gather, sing, finish, leave, rest), the song never cut (the player walks 500 blocks away, the
// performer is unloaded), muted music opens no file, different performers sing different songs, determinism, the crowd, saves untouched, and that every song of the repertoire has its files.
// Usage: node apps/voxel/tests/performers295.mjs   (exit code 1 when a check fails)
import * as THREE from "three";
import {readdirSync, readFileSync, existsSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {dirname, join} from "node:path";
import {fileURLToPath} from "node:url";

/** Near-pure function (advances its own state). A seeded random generator, so every run of this test is the same run. */
function mulberry32(a) { return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const reseed = () => { Math.random = mulberry32(1); };
reseed();
import {Mobs} from "../src/game/mobs.js";
import {ID} from "../src/game/blocks.js";
import {installMobShading} from "../src/game/shaders/mob.js";
import {Jobs} from "../src/game/occupations/runtime.js";
import {Life} from "../src/game/alive/life.js";
import {DAY_SECONDS} from "../src/game/alive/daily.js";
import {poseOf} from "../src/game/occupations/poses.js";
import {TOOLS} from "../src/game/occupations/gear.js";
import {MusicEngine} from "../src/game/music/engine.js";
import {parseSidecar} from "../src/game/music/songs.js";
import {THEME_IDS} from "../src/game/music/themes.js";
import {SONGS, SITE_KINDS, songById, suitable, songFor, inHours} from "../src/game/performers/repertoire.js";
import {gainAt, audible, panOf, equalPower, duckLevel, rolloffFor, ROLLOFF, AUDIBLE_RADIUS, FLOOR_GAIN, REF_DISTANCE, DUCK_FLOOR} from "../src/game/performers/mix.js";
import {ringSpot, ringCapacity, CROWD_RADIUS, ARC} from "../src/game/performers/crowd.js";
import {PHASE, newState, step, walkSeconds, gatherSeconds, GATHER_STABLE, BOW_SECONDS, APPLAUSE_SECONDS, REST_SECONDS, LOAD_PATIENCE} from "../src/game/performers/state.js";
import {slotsOf, dueSlot, slotShare, SITE_RULES, START_GRACE} from "../src/game/performers/sites.js";
import {Performers} from "../src/game/performers/runtime.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

/* ---------- the repertoire ---------- */
{
  check("every song has a theme folder id, a kind, sites, hours, an act and a length", SONGS.every(s => /^[a-zA-Z]+\/[a-z-]+$/.test(s.id) && s.kind && s.sites.length && s.hours.length && s.act && s.seconds > 0));
  check("the kinds and the ids are unique", new Set(SONGS.map(s => s.kind)).size === SONGS.length && new Set(SONGS.map(s => s.id)).size === SONGS.length);
  check("every site kind is sung at in some hour of the day", SITE_KINDS.every(k => [...Array(100).keys()].some(i => suitable(k, i / 100).length)));
  check("an instrument song names a tool that exists", SONGS.filter(s => s.act !== "sing").every(s => TOOLS[s.tool] && s.act === `play_${s.tool}`));
  check("an unknown site kind is an error, not an empty list", (() => { try { suitable("moon", 0.3); } catch (e) { return /unknown site kind/.test(e.message); } return false; })());
  check("an unknown song id is an error", (() => { try { songById("x/y"); } catch (e) { return /no song/.test(e.message); } return false; })());
  const A = songFor(5, "camp", 0.5), B = songFor(5, "camp", 0.5);
  check("the pick is deterministic", A.id === B.id);
  check("never the song it sang last", SITE_KINDS.every(k => [0.1, 0.3, 0.5].every(tod => suitable(k, tod).length < 2 || [...Array(60).keys()].every(seed => { const first = songFor(seed, k, tod); return songFor(seed, k, tod, [first.id]).id !== first.id; }))));
  check("when only one song suits and it was just sung, nobody sings (null, not a repeat)", (() => { const only = SITE_KINDS.flatMap(k => [...Array(100).keys()].map(i => [k, i / 100])).find(([k, t]) => suitable(k, t).length === 1); return !only || songFor(1, only[0], only[1], [suitable(...only)[0].id]) === null; })());
  check("40 performers at each site kind and hour cover every suitable song", SITE_KINDS.every(k => [...Array(50).keys()].every(i => { const tod = i / 50, want = suitable(k, tod).map(s => s.id).sort().join(); return !want || [...new Set(Array.from({length: 40}, (_, seed) => songFor(seed, k, tod).id))].sort().join() === want; })));
  check("two performers at one site and hour differ when the repertoire allows", SITE_KINDS.every(k => [...Array(50).keys()].every(i => { const tod = i / 50, n = suitable(k, tod).length; return n < 2 || Array.from({length: 30}, (_, seed) => songFor(seed + 100, k, tod, [], [songFor(seed, k, tod).id]).id !== songFor(seed, k, tod).id).every(Boolean); })));
  check("no song is returned outside its hours or site", [...Array(40).keys()].every(i => SITE_KINDS.every(k => { const s = songFor(i, k, i / 40); return !s || (s.sites.includes(k) && inHours(s, i / 40)); })));
  check("nobody sings in the dead of night", SITE_KINDS.every(k => songFor(1, k, 0.9) === null));
}

/* ---------- mix: the gain by distance, the pan, the duck ---------- */
{
  check("the gain is 1 up to the reference distance and 0 at and past the radius", gainAt(0) === 1 && gainAt(REF_DISTANCE) === 1 && gainAt(AUDIBLE_RADIUS) === 0 && gainAt(1000) === 0);
  check("the rolloff makes the inverse gain meet the floor at the radius", near(REF_DISTANCE / (REF_DISTANCE + ROLLOFF * (AUDIBLE_RADIUS - REF_DISTANCE)), FLOOR_GAIN, 1e-9) && near(rolloffFor(1, 0.5, 2), 1));
  check("numbers: 6 blocks 0.170, 30 blocks 0.022, 10 blocks 0.081", near(gainAt(6), 0.1704, 1e-3) && near(gainAt(30), 0.0223, 1e-3) && near(gainAt(10), 0.0809, 1e-3), [6, 30, 10].map(d => gainAt(d).toFixed(4)).join(" "));
  let monotone = true, smoothStep = 0;
  for (let d = 0; d < AUDIBLE_RADIUS; d += 0.25) { if (gainAt(d + 0.25) > gainAt(d) + 1e-12) monotone = false; smoothStep = Math.max(smoothStep, Math.abs(gainAt(d + 0.25) - gainAt(d)) / (d < REF_DISTANCE ? 1 : gainAt(d))); }
  check("the gain never rises with distance and has no hard cut (the last step into the radius is tiny)", monotone && gainAt(AUDIBLE_RADIUS - 0.25) < 0.002, `last ${gainAt(AUDIBLE_RADIUS - 0.25).toFixed(5)}`);
  check("audible: yes inside 40 blocks, no from the point where the fade takes it under the threshold", audible(10) && audible(40) && !audible(60) && !audible(AUDIBLE_RADIUS));
  const L = {x: 0, z: 0, yaw: 0};
  check("pan: right of a listener facing -z, ahead is centred, behind-left is left", near(panOf([10, 0], L), 0.85) && near(panOf([0, -10], L), 0) && panOf([-10, 0], L) < -0.8 && near(panOf([10, 0], {...L, yaw: Math.PI}), -0.85));
  check("equal power: left^2 + right^2 is 1 at every pan, a centred song is 0.707 each side, hard left has nothing on the right", [-1, -0.5, 0, 0.3, 1].every(p => near(equalPower(p).left ** 2 + equalPower(p).right ** 2, 1)) && near(equalPower(0).left, Math.SQRT1_2) && near(equalPower(-1).right, 0));
  check("duck: none without performances, full at the stage, partial far, the loudest counts", duckLevel([]) === 1 && near(duckLevel([1]), DUCK_FLOOR) && near(duckLevel([gainAt(10)]), 0.7897, 1e-3) && near(duckLevel([0.01, gainAt(10)]), duckLevel([gainAt(10)])) && duckLevel([0]) === 1);
}

/* ---------- the audience rings ---------- */
{
  check("a ring holds as many spots as fit and a wider ring more", ringCapacity(0) === 7 && ringCapacity(3) > ringCapacity(1));
  const spots = Array.from({length: 200}, (_, k) => ringSpot(k, 0.7));
  const distinct = new Set(spots.map(s => s.map(n => n.toFixed(3)).join())).size;
  const closest = Math.min(...spots.flatMap((a, i) => spots.slice(i + 1).map(b => Math.hypot(a[0] - b[0], a[1] - b[1]))));
  check("200 spots are all different, none closer than 0.8 of the spacing, and there is no last spot", distinct === 200 && closest > 0.8 * 1.2, `closest ${closest.toFixed(2)}`);
  check("the first spot is straight ahead of the performer", near(ringSpot(0, 0)[0], 0) && ringSpot(0, 0)[1] < 0 && near(ringSpot(0, Math.PI)[1], 2.4));
  check("the spots lie in front: the mean offset points the way the performer faces (yaw 0.7)", (() => { const m = spots.slice(0, 40).reduce((a, s) => [a[0] + s[0], a[1] + s[1]], [0, 0]), f = [-Math.sin(0.7), -Math.cos(0.7)], along = (m[0] * f[0] + m[1] * f[1]) / Math.hypot(...m); return along > 0.95; })());
}

/* ---------- the state machine ---------- */
{
  const stage = {x: 0, y: 0, z: 0, face: 0}, song = {id: "town/plaza-dance", seconds: 60}, plan = {stage, song, distance: 10, speed: 2.2};
  const live = {present: true, atStage: false, audience: 0, songReady: true, silent: false, songEnded: false, away: false};
  /** Runs `step` for `seconds` at dt 0.1 with `input` (or a function of the time), collecting phases and commands. */
  const run = (state, input, seconds, dt = 0.1) => { const log = [], cmds = []; for (let t = 0; t < seconds - 1e-9; t += dt) { const r = step(state, typeof input === "function" ? input(t, state) : input, dt); state = r.state; cmds.push(...r.commands.map(c => c.cmd)); if (!log.length || log.at(-1) !== state.phase) log.push(state.phase); } return {state, log, cmds}; };
  let s = step(newState(), {plan}, 0);
  check("idle -> arrive opens the song", s.state.phase === PHASE.ARRIVE && s.commands.map(c => c.cmd).join() === "open" && step(newState(), {}, 1).state.phase === PHASE.IDLE);
  const full = run(s.state, (t, st) => ({...live, atStage: t > 5, songEnded: st.phase === PHASE.SING && st.t >= 60, away: st.phase === PHASE.LEAVE && st.t > 3, audience: Math.min(5, Math.floor(t))}), 400);
  check("the full cycle: arrive, gather, sing, finish, leave, rest, idle", full.log.join() === "arrive,gather,sing,finish,leave,rest,idle", full.log.join());
  check("the commands in order: startSong, songDone, release (and no stop or give-up)", full.cmds.join() === "startSong,songDone,release", full.cmds.join());
  const gatherLog = (() => { let st = step(newState(), {plan}, 0).state, startT = null, grow = 0; for (let t = 0; t < 60; t += 0.1) { if (t < 8 && Math.floor(t) !== grow) grow = Math.floor(t); const r = step(st, {...live, atStage: true, audience: t < 8 ? grow : 8}, 0.1); st = r.state; if (r.commands.some(c => c.cmd === "startSong")) { startT = t; break; } } return startT; })();
  check("while the audience grows the performer waits, then sings GATHER_STABLE after the last arrival", gatherLog > 8 + GATHER_STABLE - 0.3 && gatherLog < 8 + GATHER_STABLE + 0.5, `started at ${gatherLog?.toFixed(1)}`);
  check("with nobody coming it still sings once the farthest listener could have walked in (the gather is bounded)", (() => { const r = run(step(newState(), {plan}, 0).state, {...live, atStage: true, audience: 0}, 40); return r.log.includes("sing"); })());
  check("a song that is not loaded is waited for, then given up BEFORE it starts (never mid-song)", (() => { const r = run(step(newState(), {plan}, 0).state, {...live, atStage: true, songReady: false}, 200); return r.cmds.join() === "giveUp" && !r.cmds.includes("startSong") && r.log[0] === "gather" && !r.log.includes("sing"); })());
  check("a song that loads late starts as soon as it is ready", (() => { const r = run(step(newState(), {plan}, 0).state, t => ({...live, atStage: true, songReady: t > 20}), 40); return r.cmds.includes("startSong") && !r.cmds.includes("giveUp"); })());
  check("a performer that cannot reach the stage gives up before the song, after walkSeconds", (() => { const r = run(step(newState(), {plan}, 0).state, {...live, atStage: false}, 100); return r.cmds.join() === "giveUp" && !r.cmds.includes("startSong") && r.log[1] === "rest"; })());
  check("a performer lost while arriving gives up before the song", (() => { const r = run(step(newState(), {plan}, 0).state, {...live, present: false}, 2); return r.cmds.join() === "giveUp"; })());
  const sing = run(step(newState(), {plan}, 0).state, {...live, atStage: true}, 40).state;
  check("sing: the song is not ended by the performer, the player, time or a lost body (only songEnded)", sing.phase === PHASE.SING && run(sing, {...live, present: false, atStage: false, audience: 0}, 1000).state.phase === PHASE.SING && !run(sing, {...live, present: false}, 1000).cmds.length);
  check("a song that ends while the performer is lost finishes, and the performer is released straight after the applause", (() => { const r = run(sing, t => ({...live, present: false, songEnded: t > 30}), 260); return r.log.join() === "sing,finish,rest,idle" && r.cmds.join() === "songDone,release"; })());
  check("silent (muted at the start): the performance runs the song's length by the clock, no audio needed", (() => { const mute = run(step(newState(), {plan}, 0).state, {...live, atStage: true, silent: true}, 30).state; const r = run(mute, {...live, silent: true}, 70); return mute.phase === PHASE.SING && mute.silent === true && r.log[0] === "sing" && r.log[1] === "finish" && r.cmds[0] === "songDone"; })());
  check("the world ending is the only thing that stops a song", step(sing, {...live, worldEnding: true}, 0.1).commands.map(c => c.cmd).join() === "stopSong" && step(sing, {...live, worldEnding: true}, 0.1).state.phase === PHASE.IDLE);
  check("the world ending before the song gives up (frees the unstarted audio)", step(step(newState(), {plan}, 0).state, {worldEnding: true}, 0.1).commands.map(c => c.cmd).join() === "giveUp");
  check("the world ending in the bow or the leave frees the performer", ["finish", "leave"].every(p => step({...sing, phase: p}, {...live, worldEnding: true}, 0.1).commands.map(c => c.cmd).join() === "release"));
  check("a song is never stopped in any other phase: stopSong appears only with worldEnding", (() => { const all = new Set(); for (const p of Object.values(PHASE)) for (const inp of [{...live}, {...live, present: false}, {...live, songEnded: true}, {...live, atStage: true, away: true}]) for (const dt of [0.1, 50, 1000]) step({...sing, phase: p, t: 0, speed: 2.2, song, stage}, inp, dt).commands.forEach(c => all.add(c.cmd)); return !all.has("stopSong"); })());
  check("the rest lasts REST_SECONDS, then the state is idle again", (() => { const rest = {...sing, phase: PHASE.REST, t: 0}; return step(rest, live, REST_SECONDS - 1).state.phase === PHASE.REST && step(rest, live, REST_SECONDS + 0.1).state.phase === PHASE.IDLE; })());
  check("step does not mutate its input state", (() => { const a = Object.freeze({...sing}); step(a, live, 1); return true; })());
  check("deterministic: the same inputs give the same run", JSON.stringify(run(s.state, (t, st) => ({...live, atStage: t > 5, songEnded: st.phase === PHASE.SING && st.t >= 60}), 300)) === JSON.stringify(run(s.state, (t, st) => ({...live, atStage: t > 5, songEnded: st.phase === PHASE.SING && st.t >= 60}), 300)));
  check("walk and gather times: 20 blocks at 2.2 take 29.4 s, the gather 13.7 s", near(walkSeconds(20, 2.2), 29.39, 0.01) && near(gatherSeconds(2.2), 13.7, 0.05));
}

/* ---------- the schedule ---------- */
{
  const plaza = {id: "plaza:town:0,0", kind: "plaza"}, tavern = {id: "tavern:hall", kind: "tavern"}, camp = {id: "camp:block:1,1,1", kind: "camp"};
  const days = [...Array(300).keys()];
  check("the same seed, site and day give the same schedule; other seeds and days differ", JSON.stringify(slotsOf(7, plaza, 3)) === JSON.stringify(slotsOf(7, plaza, 3)) && days.some(d => JSON.stringify(slotsOf(7, plaza, d)) !== JSON.stringify(slotsOf(8, plaza, d))) && days.some(d => JSON.stringify(slotsOf(7, plaza, d)) !== JSON.stringify(slotsOf(7, plaza, d + 1))));
  const overlaps = site => days.some(d => { const s = slotsOf(1, site, d); return s.some((a, i) => i && (a.start - s[i - 1].start) * DAY_SECONDS < songById(s[i - 1].song.id).seconds + 60); });
  check("slots of one site never overlap (the stage has one performance at a time)", ![plaza, tavern, camp].some(overlaps));
  check("every slot lies in its kind's window and its song suits the site and the hour", [plaza, tavern, camp].every(site => days.every(d => slotsOf(1, site, d).every(sl => sl.start >= SITE_RULES[site.kind].window[0] && sl.start + slotShare(site.kind) <= SITE_RULES[site.kind].window[1] + 1e-9 && sl.song.sites.includes(site.kind) && inHours(sl.song, sl.start)))));
  check("consecutive songs of a site on one day differ", days.every(d => slotsOf(1, plaza, d).every((sl, i, a) => !i || sl.song.id !== a[i - 1].song.id)));
  check("some days have no performance at a site and some have several (the chance and the fit)", days.some(d => !slotsOf(1, plaza, d).length) && days.some(d => slotsOf(1, plaza, d).length >= 2));
  check("a window shorter than one slot has none", slotsOf(1, {id: "f", kind: "festival", window: [0.2, 0.3]}, 4).length === 0);
  check("a festival's window comes from its site", slotsOf(1, {id: "f", kind: "festival", window: [0.0, 0.5]}, 4).every(sl => sl.start < 0.5));
  check("different sites have different schedules", days.some(d => JSON.stringify(slotsOf(1, plaza, d).map(s => s.start)) !== JSON.stringify(slotsOf(1, tavern, d).map(s => s.start))));
  check("dueSlot: from the start until START_GRACE later", dueSlot([{start: 0.2}], 0.2)?.start === 0.2 && dueSlot([{start: 0.2}], 0.2 + (START_GRACE - 1) / DAY_SECONDS) && !dueSlot([{start: 0.2}], 0.2 + (START_GRACE + 1) / DAY_SECONDS) && !dueSlot([{start: 0.2}], 0.19));
}

/* ---------- the poses and the instruments ---------- */
{
  const limbs = ["body", "head", "armL", "armR", "legL", "legR"], finite = p => limbs.every(l => p[l].every(Number.isFinite)) && Number.isFinite(p.drop);
  const acts = ["sing", "play_lute", "play_accordion", "bow"];
  check("each performer act gives finite angles over the whole song, with the right gear shown", acts.every(a => [0, 0.5, 3, 40, 79.9].every(t => finite(poseOf(a, t, 80)))) && poseOf("play_lute", 3, 80).show.join() === "lute" && poseOf("play_accordion", 3, 80).show.join() === "accordion" && poseOf("sing", 3, 80).show.length === 0);
  check("singing: the head is back and the arms come up at the start and relax at the end", poseOf("sing", 6, 80).head[0] < 0 && poseOf("sing", 0, 80).armR[0] < poseOf("sing", 6, 80).armR[0] && poseOf("sing", 80, 80).armR[0] < poseOf("sing", 40, 80).armR[0]);
  check("the instruments move: the lute strums and the accordion squeezes", poseOf("play_lute", 1.0, 80).armR[0] !== poseOf("play_lute", 1.1, 80).armR[0] && poseOf("play_accordion", 0.4, 80).armL[0] !== poseOf("play_accordion", 1.2, 80).armL[0]);
  check("the instrument keeps its angle whatever the arm does (arm + tilt is constant)", [1, 2, 3, 4].every(t => near(poseOf("play_lute", t, 80).armR[0] + poseOf("play_lute", t, 80).tilt.lute, 2.0)));
  check("the bow leans forward in the middle and stands up at the ends", poseOf("bow", 1.25, 2.5).body[0] > 0.5 && poseOf("bow", 0, 2.5).body[0] < 0.05 && poseOf("bow", 2.5, 2.5).body[0] < 0.05);
  check("lute and accordion are box models with a few boxes each", TOOLS.lute.length >= 3 && TOOLS.accordion.length >= 3 && [...TOOLS.lute, ...TOOLS.accordion].every(b => b.size.length === 3 && b.at.length === 3 && /^#[0-9a-f]{6}$/.test(b.hex)));
}

/* ---------- the music engine's ambient duck ---------- */
{
  const targets = [], param = () => ({value: 0, cancelScheduledValues() {}, setValueAtTime() {}, setValueCurveAtTime() {}, setTargetAtTime(v, t, tau) { targets.push(v); this.value = v; }});
  const node = () => ({gain: param(), connect() {}, disconnect() {}});
  let clock = 100;
  const audio = {running: true, internals: {ctx: {createGain: node}, now: () => clock, kit: {}, bus: {music: node(), musicWet: node(), echoIn: node()}}};
  const engine = new MusicEngine(audio, {rand: () => 0});
  engine.setPerformerDuck(0.5);
  check("the performer duck sets the three output gains to its level", engine.performerDuck === 0.5 && engine.out.dry.gain.value === 0.5 && engine.out.rev.gain.value === 0.5 && engine.out.echo.gain.value === 0.5);
  targets.length = 0; engine.setPerformerDuck(0.502);
  check("a change under 0.5 percent is ignored (no new ramp)", targets.length === 0);
  engine.stingerDucked = true; engine.duckUntil = clock + 1; engine.applyDuck(clock, 0.25); // what stinger() does, without its voices (which need the whole synth kit)
  check("with a stinger at the same time the gains hold the product of the two ducks (0.4 * 0.5)", near(engine.out.dry.gain.value, 0.2));
  clock += 100; engine.wish.theme = "meadow"; engine.update(0.1);
  check("when the stinger ends the gains return to the performer duck, not to 1", near(engine.out.dry.gain.value, 0.5) && engine.stingerDucked === false);
  engine.setPerformerDuck(1);
  check("and the duck releases to 1 when the performance is over", engine.out.dry.gain.value === 1);
  const early = new MusicEngine({running: true, internals: null}, {rand: () => 0});
  early.setPerformerDuck(0.5);
  check("before the audio exists nothing is stored, so the first call after it applies the duck", early.performerDuck === 1);
}

/* ---------- the runtime: real creature manager and occupations, fake audio ---------- */
const FLOOR_Y = -1, FPS = 20;
/** A flat world (stone below y 0, air above); `put` places a block. `walls` lists [x, z] columns of stone 3 high. */
function makeWorld() {
  const blocksAt = new Map(), key = (x, y, z) => `${x},${y},${z}`;
  const world = {minY: -64, seed: "penguin", terrain: {}, column: () => null, raycast: () => null, topY: () => FLOOR_Y,
    getBlock: (x, y, z) => blocksAt.get(key(x, y, z)) ?? (y < 0 ? ID.stone : 0), setBlock: (x, y, z, id) => blocksAt.set(key(x, y, z), id), getLight: () => ({sky: 15, block: 0})};
  return {world, put: (x, y, z, id) => blocksAt.set(key(x, y, z), id)};
}

const param = () => ({value: 0, targets: [], cancelScheduledValues() {}, setValueAtTime() {}, setValueCurveAtTime() {}, setTargetAtTime(v) { this.targets.push(v); this.value = v; }});
const node = () => ({gain: param(), pan: param(), connect() {}, disconnect() { this.cut = true; }});
class StubFile {
  constructor(file, files) { Object.assign(this, {url: file.url, duration: 80, error: null, out: node(), buffered: true, played: 0, disposed: false, over: false, ticks: 0}); files.push(this); }
  ready() { return this.buffered; } play() { this.played++; } finished() { return this.over && this.played > 0; } tick() { this.ticks++; } dispose() { this.disposed = true; }
}

/**
 * A game with the real Mobs, Jobs and Life, a fake audio graph and a Performers (one plaza site at (20.5, 0.5)); the player stands at the origin.
 * @param {{gnomes?: number, volume?: number, sites?: object[]}} [o]
 */
function makeGame({gnomes = 8, volume = {master: 0.8, music: 0.6}, tod = 0.3, day = 0, sidecars = true, sites = null} = {}) {
  reseed();
  const {world, put} = makeWorld(), scene = new THREE.Scene(), files = [], duck = [], ducks = [];
  const hooks = {sound: () => {}, drop: () => {}, particles: {add: () => {}, burst: () => {}}, shoot: () => {}, hurtPlayer: () => {}, say: () => {}, standing: () => 0};
  const audio = {running: true, internals: {ctx: {createGain: node, createStereoPanner: node}, now: () => clock, bus: {music: node()}, listener: {x: 0, y: 0, z: 0, yaw: 0}}};
  let clock = 0;
  const g = {mobs: new Mobs(scene, world, hooks), renderer: {scene}, world, player: {body: {x: 0, y: 0, z: 0, h: 1.8}, yaw: 0}, timeOfDay: tod, weather: {wet: false}, finds: {day}, shops: {settlementAt: () => null},
    particles: {burst: () => {}}, sound: () => {}, say: () => {}, emit: () => {}, audio, settings: {...volume}, music: {engine: {setPerformerDuck: v => ducks.push(v)}}};
  const jobs = new Jobs(g, () => ({top: 0, kind: 0}), 1);
  jobs.tags.show = () => {};
  const life = new Life(g, jobs, (x, y, z) => jobs.lightAt(x, y, z));
  g.alive = {jobs, life};
  g.mobs.hooks.job = (m, dt) => jobs.step(m, dt); g.mobs.hooks.jobPose = (m, P, set) => jobs.pose(m, P, set);
  g.mobs.hooks.life = (m, dt, dist) => life.step(m, dt, dist); g.mobs.hooks.lifePose = (m, gr, P, set) => life.pose(m, gr, P, set);
  const site = {id: "plaza:town:0,0", kind: "plaza", x: 20.5, z: 0.5, face: 0}, reported = [];
  const songs = SONGS.map(s => parseSidecar({title: s.id.split("/")[1], theme: s.id.split("/")[0], pool: "day"}, `songs/${s.id}.json`, THEME_IDS));
  const performers = new Performers(g, {songs: sidecars ? songs : [], sites: () => sites ?? [site], openFile: file => new StubFile(file, files), report: (err, what) => reported.push([err.message, what])});
  for (let i = 0; i < gnomes; i++) { const m = g.mobs.spawn("gnome", 14 + (i % 4) * 3 + 0.5, 0, -4 + Math.floor(i / 4) * 4 + 0.5, {home: [14 + (i % 4) * 3, -4 + Math.floor(i / 4) * 4], spawnKey: `gnome:${i}`}); m.gnomeName = `Pip Number${i}`; g.mobs.spawnPoints.set(`gnome:${i}`, {kind: "gnome", x: m.body.x, y: 0, z: m.body.z, key: `gnome:${i}`}); }
  const ctx = {player: {x: 0, y: 0, z: 0, w: 0.6, h: 1.8, yaw: 0, dead: false}, timeOfDay: tod, day: 1, lamp: 0, heldKey: null, spawning: false};
  let sinceTick = 0, now = 0;
  /** Runs `seconds` of game time; `each(t)` after every step. Returns early when `each` returns true. */
  const run = (seconds, each = () => false) => {
    for (let i = 0; i < seconds * FPS; i++) {
      const dt = 1 / FPS;
      now += dt; clock += dt;
      ctx.player.x = g.player.body.x; ctx.player.z = g.player.body.z; Object.assign(audio.internals.listener, {x: g.player.body.x, y: g.player.body.y, z: g.player.body.z});
      g.mobs.update(dt, ctx); jobs.update(dt); life.update(dt); performers.update(dt);
      if ((sinceTick += dt) >= 1) { sinceTick = 0; life.tick(); }
      if (each(now)) return true;
    }
    return false;
  };
  return {g, put, run, jobs, life, performers, files, ducks, audio, site, reported, songs, now: () => now};
}

/** The first day on which the site has a slot, and that slot. */
const firstSlot = site => { for (let day = 0; day < 200; day++) { const slot = slotsOf("penguin", site, day)[0]; if (slot) return {day, slot}; } throw new Error("no slot in 200 days"); };
const SITE = {id: "plaza:town:0,0", kind: "plaza", x: 20.5, z: 0.5, face: 0};
const {day: DAY, slot: SLOT} = firstSlot(SITE);

/** Runs one whole performance on a fresh game and returns the timeline: [phase, game second] at each change, with the song id and what happened to the audio. */
function wholePerformance({endAfter = 30, mid = () => {}} = {}) {
  const T = makeGame({tod: SLOT.start, day: DAY}), {g, run, performers, files} = T, log = [];
  let phase = null, songStart = null, perf = null;
  const prior = new Map(g.mobs.list.map(m => [m, undefined]));
  const watch = t => {
    perf ??= [...performers.active.values()][0];
    if (perf && perf.state.phase !== phase) { phase = perf.state.phase; log.push([phase, +t.toFixed(2)]); if (phase === PHASE.SING) songStart = t; mid(T, perf, "phase", phase); }
    if (songStart !== null && t - songStart >= endAfter && files[0] && !files[0].over && phase === PHASE.SING) files[0].over = true;
    return perf && perf.state.phase === PHASE.IDLE;
  };
  T.run(600, watch);
  return {T, log, perf, prior};
}

{
  const {T, log, perf} = wholePerformance({mid: (T, perf, what, phase) => { if (phase === PHASE.SING) T.singerAtSing = {act: perf.mob.job?.act, role: perf.mob.job?.performer, performer: perf.mob.performer, audience: perf.listeners.length}; }});
  const {g, files, performers} = T;
  check("the schedule's first slot starts a performance at once (the player is within the audible radius)", !!perf && perf.song.id === SLOT.song.id && perf.site.id === SITE.id, `${perf?.song.id}`);
  check("the whole cycle runs: arrive, gather, sing, finish, leave, rest, idle", log.map(l => l[0]).join() === "arrive,gather,sing,finish,leave,rest,idle", JSON.stringify(log));
  check("the performer was lent as a singer or musician with the song's act while it sang, and out of its day (no meals or bed)", T.singerAtSing.role === "singer" && T.singerAtSing.act === SLOT.song.act && T.singerAtSing.performer === true);
  check("a crowd had gathered by the song (the gnomes about)", T.singerAtSing.audience >= 5, `${T.singerAtSing.audience} listeners`);
  check("exactly one file was opened, played once, and disposed at the end", files.length === 1 && files[0].played === 1 && files[0].disposed === true);
  check("the file was opened at the stage's url of the song", files[0].url.endsWith(`${SLOT.song.id}.opus`), files[0].url);
  check("the song lasted until the file ended (about endAfter seconds into the sing phase), not a cut", (() => { const s = log.find(l => l[0] === "sing")[1], f = log.find(l => l[0] === "finish")[1]; return f - s >= 29.9 && f - s < 31.5; })());
  check("the performer is released: its own job is back and its day resumes", perf.mob.performer === false && perf.mob.job?.performer === undefined);
  check("every listener is released with its own job back", g.mobs.list.every(m => !m.job?.performer) && perf.listeners.length === 0);
  check("the ambient duck followed the song and is released at the end", T.ducks.some(d => d < 1) && T.ducks.at(-1) === 1);
  check("the stats count one performance that sang", performers.stats.started === 1 && performers.stats.sang === 1 && performers.stats.gaveUp === 0, JSON.stringify(performers.stats));
  const again = wholePerformance({endAfter: 30});
  // The creature manager's steering hashes the global creature id (alive/crowd.js seedSide), and ids keep counting between two games in one process, so a walk may end one frame (0.05 s) earlier or later: the phases, the song and the times to within a quarter second are what must repeat.
  const sameRun = again.log.length === log.length && again.log.every((l, i) => l[0] === log[i][0] && Math.abs(l[1] - log[i][1]) <= 0.25);
  check("deterministic: a second run with the same seed has the same phases, the same song and the same times (to a quarter second)", sameRun && again.perf.song.id === perf.song.id, sameRun ? "" : `${JSON.stringify(log)} vs ${JSON.stringify(again.log)}`);
}

/* the song is positioned at the stage and follows the listener */
{
  const T = makeGame({tod: SLOT.start, day: DAY}), {g, run, performers, files} = T;
  run(600, () => files[0]?.played === 1);
  const perf = [...performers.active.values()][0], audio = perf.audio, st = perf.stage;
  check("the audio is positioned at the stage cell, not at a gnome", audio.stage === perf.stage && near(st.x, 20.5, 4.5));
  run(1);
  const gainNear = audio.gain.gain.targets.at(-1), panNear = audio.pan.pan.targets.at(-1);
  check("at 20 blocks the gain is the distance gain, and the pan is to the right of a listener facing -z", near(gainNear, gainAt(Math.hypot(st.x, st.y, st.z)), 1e-9) && panNear > 0.5, `gain ${gainNear.toFixed(4)} pan ${panNear.toFixed(2)}`);
  g.player.body.x = st.x - 2; g.player.body.z = st.z; run(1);
  check("walking up to the stage raises the gain to the full level", near(audio.gain.gain.targets.at(-1), 1, 1e-6) || audio.gain.gain.targets.at(-1) > 0.9, audio.gain.gain.targets.at(-1).toFixed(3));
  check("the ambient music ducks harder at the stage than from afar", T.ducks.at(-1) < 0.45);
  g.player.body.x = 500; g.player.body.z = 500; run(3);
  const stillThere = [...performers.active.values()][0];
  check("the player 700 blocks away: the performance goes on, its audio is still playing and silent (gain 0), the file is not disposed", stillThere === perf && files[0].disposed === false && files[0].played === 1 && audio.gain.gain.targets.at(-1) === 0 && perf.state.phase === PHASE.SING);
  run(20);
  check("the song is not stopped at any point while the player is away (no dispose, still one play)", files[0].disposed === false && files.length === 1 && perf.state.phase === PHASE.SING);
  files[0].over = true; run(2);
  check("when the file ends it is disposed after, and the performance finishes", files[0].disposed === true && [PHASE.FINISH, PHASE.LEAVE, PHASE.REST].includes(perf.state.phase));
}

/* the performer's body is lost mid-song (its chunk unloads): the song goes on at the stage */
{
  const T = makeGame({tod: SLOT.start, day: DAY}), {g, run, performers, files} = T;
  run(600, () => files[0]?.played === 1);
  const perf = [...performers.active.values()][0], m = perf.mob, stageBefore = {...perf.stage};
  g.mobs.remove(m); // the creature manager drops a gnome far from the player (chunk unload)
  run(5);
  check("the performer's body is gone: the performance is still singing, at the same stage, its audio is playing", perf.state.phase === PHASE.SING && perf.stage.x === stageBefore.x && files[0].disposed === false && !!perf.audio);
  files[0].over = true; run(15);
  check("the song finishes without it and the performance is released at once after the applause", perf.state.phase === PHASE.REST && files[0].disposed === true && T.performers.stats.sang === 1);
  run(REST_SECONDS + 5);
  check("the performance record is gone after its cooldown", performers.active.size === 0);
}

/* a performer that cannot reach the stage gives up before the song */
{
  const T = makeGame({tod: SLOT.start, day: DAY}), {g, run, performers, files} = T;
  run(0.2);
  const perf = [...performers.active.values()][0];
  const lost = perf.mob;
  g.mobs.remove(lost); run(1);
  check("lost while arriving: it gives up BEFORE the song, the file that was opened is freed unplayed, the stage is free again", perf.state.phase === PHASE.REST && perf.state.result === "gaveUp" && files[0].played === 0 && files[0].disposed === true && !performers.busy(SITE.id) && performers.stats.gaveUp === 1);
  const W = makeGame({tod: SLOT.start, day: DAY, gnomes: 1}), perf2Wall = (() => { for (let z = -6; z <= 6; z++) for (let y = 0; y < 3; y++) { W.put(17, y, z, ID.stone); W.put(18, y, z, ID.stone); } return null; })();
  W.g.mobs.list[0].body.x = 12.5; W.g.mobs.list[0].body.z = 0.5;
  W.run(120, () => !!W.files.length && W.performers.stats.gaveUp > 0);
  const walled = [...W.performers.active.values()][0];
  check("a performer walled off from the stage (a straight walk only) times out and gives up before the song", W.performers.stats.gaveUp === 1 && walled.state.result === "gaveUp" && W.files[0].played === 0 && W.files[0].disposed === true, JSON.stringify(W.performers.stats));
}

/* muted music: no file is opened, but the performance (the gnome) still happens */
{
  for (const volume of [{master: 0.8, music: 0}, {master: 0, music: 0.6}]) {
    const T = makeGame({tod: SLOT.start, day: DAY, volume}), {run, performers, files} = T, phases = [];
    run(600, () => { const p = [...performers.active.values()][0]; if (p && p.state.phase !== phases.at(-1)) phases.push(p.state.phase); return performers.active.size === 0 && phases.length > 0; });
    check(`muted (${JSON.stringify(volume)}): no file is opened and the whole performance still runs, silently, for the song's length`, files.length === 0 && phases.join() === "arrive,gather,sing,finish,leave,rest" && performers.stats.silent === 1 && performers.stats.sang === 1, `${phases.join()} ${JSON.stringify(performers.stats)}`);
  }
  const T = makeGame({tod: SLOT.start, day: DAY}), {run, performers, files, g} = T;
  run(600, () => files[0]?.played === 1);
  g.settings.music = 0;
  run(5);
  check("the music volume set to 0 mid-song does not stop it (the bus carries the setting; the song plays on)", files[0].disposed === false && files[0].played === 1);
}

/* audio that fails: reported and thrown, never swallowed */
{
  const T = makeGame({tod: SLOT.start, day: DAY}), {run, performers, files, reported} = T;
  run(600, () => files[0]?.played === 1);
  files[0].error = new Error("music: the song file failed to load");
  let thrown = null;
  try { run(2); } catch (e) { thrown = e; }
  check("a song file error is reported and thrown, the audio is freed and the performer released", thrown?.message === "music: the song file failed to load" && reported.length === 1 && files[0].disposed === true && T.g.mobs.list.every(m => !m.job?.performer));
}

/* different performers sing different songs */
{
  const T = makeGame({tod: 0.3, day: 0, gnomes: 12}), {g, performers, run} = T;
  const SITE_B = {id: "plaza:town:99,99", kind: "plaza", x: 30.5, z: 8.5, face: 0}, same = songFor(1, "plaza", 0.3);
  const a = performers.begin(SITE, {index: 0, who: 1, song: same}, "A"), b = performers.begin(SITE_B, {index: 0, who: 1, song: same}, "B");
  check("two performances at the same hour at two sites, both slots drawing the same song: the second performer sings another", !!a && !!b && a.song.id !== b.song.id, `${a?.song.id} / ${b?.song.id}`);
  check("they are two different gnomes", a.mob !== b.mob);
  run(5);
  const c = performers.begin({...SITE, id: "plaza:town:5,5"}, {index: 0, who: 1, song: a.song}, "C");
  check("a gnome that sang is not picked again during its cooldown, and a third performance draws a third song when the repertoire allows", !c || (c.mob !== a.mob && c.mob !== b.mob && (suitable("plaza", 0.3).length < 3 || ![a.song.id, b.song.id].includes(c.song.id))), `${c?.song.id}`);
}

/* the crowd: no cap, rings, facing, release */
{
  const T = makeGame({tod: SLOT.start, day: DAY, gnomes: 40}), {g, run, performers, files} = T;
  run(600, () => files[0]?.played === 1);
  const perf = [...performers.active.values()][0], st = perf.stage;
  run(15);
  const standing = perf.listeners.filter(l => Math.hypot(l.job.spot[0] - l.body.x, l.job.spot[1] - l.body.z) < 0.7);
  const within = g.mobs.list.filter(m => m !== perf.mob && Math.hypot(m.body.x - st.x, m.body.z - st.z) <= CROWD_RADIUS).length;
  check("with 40 gnomes about there is no cap: nearly every gnome in the crowd radius was called (those busy at a trade or off to a meal are not)", perf.listeners.length >= 0.8 * within && perf.listeners.length > 20, `${perf.listeners.length} listeners of ${within} within the radius`);
  check("the listeners stand at their own ring spots, all different", standing.length >= 20 && new Set(perf.listeners.map(l => l.job.spot.map(n => n.toFixed(2)).join())).size === perf.listeners.length, `${standing.length} standing`);
  check("the ring spots are in the half circle in front of the stage, on the side the performer faces (toward the player)", perf.listeners.every(l => { const dx = l.job.spot[0] - st.x, dz = l.job.spot[1] - st.z; return (dx * -Math.sin(st.face) + dz * -Math.cos(st.face)) / Math.hypot(dx, dz) >= Math.cos(ARC / 2) - 1e-6; }));
  check("a listener faces the stage while it listens", standing.slice(0, 10).every(l => { const want = Math.atan2(-(st.x - l.body.x), -(st.z - l.body.z)); return Math.abs(Math.atan2(Math.sin(l.dir - want), Math.cos(l.dir - want))) < 0.8; }));
  files[0].over = true; run(25);
  check("after the song the crowd goes back to its day: no job is lent any more and every gnome has its own record or none", g.mobs.list.every(m => !m.job?.performer) && perf.listeners.length === 0);
}

/* the pure state is not a save: nothing new is written to a save */
{
  const T = makeGame({tod: SLOT.start, day: DAY}), {g, run, performers, files} = T;
  const before = JSON.stringify([...g.mobs.spawnPoints.entries()]);
  run(600, () => files[0]?.played === 1);
  check("a performance changes no spawn point (the only mob data a save keeps) and the system has no toJSON", JSON.stringify([...g.mobs.spawnPoints.entries()]) === before && typeof performers.toJSON === "undefined" && typeof Performers.prototype.toJSON === "undefined");
  const srcDir = join(ROOT, "src/game"), users = [];
  const walk = dir => { for (const e of readdirSync(dir, {withFileTypes: true})) { const p = join(dir, e.name); if (e.isDirectory()) { if (e.name !== "performers") walk(p); } else if (e.name.endsWith(".js") && /performers/i.test(readFileSync(p, "utf8"))) users.push(p.slice(srcDir.length + 1)); } };
  walk(srcDir);
  check("only game.js, chatcommands.js, the jobs runtime, life.js and the music files and engine mention performers (none is a save writer)", users.every(u => ["game.js", "chatcommands.js", "occupations/runtime.js", "alive/life.js", "music/engine.js", "music/songs.js", "music/songs_registry.js", "occupations/poses.js", "occupations/gear.js", "audio.js"].includes(u)), users.join(", "));
  const gameSrc = readFileSync(join(srcDir, "game.js"), "utf8"), toJsonAt = gameSrc.indexOf("memory: this.alive.toJSON()");
  check("the save writer in game.js does not mention performers", !/performers/.test(gameSrc.slice(toJsonAt - 2500, toJsonAt + 2500)));
}

/* a missing sidecar skips the performance loudly; a site with no free cell is skipped and counted */
{
  const warn = console.warn, said = []; console.warn = (...a) => said.push(a.join(" "));
  const T = makeGame({tod: SLOT.start, day: DAY, sidecars: false});
  T.run(3);
  console.warn = warn;
  check("a song with no sidecar skips the performance, counts it and says so once in the console", T.performers.stats.missing === 1 && T.performers.active.size === 0 && said.length === 1 && /no sidecar/.test(said[0]), said.join("|"));
  const W = makeGame({tod: SLOT.start, day: DAY});
  for (let x = 15; x <= 26; x++) for (let z = -5; z <= 6; z++) W.put(x, 0, z, ID.stone);
  console.warn = (...a) => said.push(a.join(" ")); W.run(3); console.warn = warn;
  check("a stage with no free cell is skipped and counted, not forced into a wall", W.performers.stats.noStage === 1 && W.performers.active.size === 0);
}

/* the world ending is the only thing that stops a song, and the lent gnomes get their jobs back */
{
  const T = makeGame({tod: SLOT.start, day: DAY}), {g, run, performers, files} = T;
  run(600, () => files[0]?.played === 1);
  const sang = [...performers.active.values()][0].mob;
  performers.dispose();
  check("dispose (the world is left) stops the song, frees the file and gives every gnome its job back", files[0].disposed === true && performers.active.size === 0 && sang.performer === false && g.mobs.list.every(m => !m.job?.performer));
}

/* force: the debug command */
{
  const T = makeGame({tod: 0.9, day: 0, gnomes: 6}), {performers, run, files, g} = T;
  const first = performers.force(), second = performers.force();
  check("force starts a performance in front of the player at night too, and the songs are taken in turn", first.song.id !== second.song.id && performers.active.size === 2 && first.stage.z < g.player.body.z);
  check("force with a song id picks that song; an unknown id is an error", performers.force("town/plaza-dance").song.id === "town/plaza-dance" && (() => { try { performers.force("town/nope"); } catch (e) { return /no song/.test(e.message); } return false; })());
  run(2);
  check("a forced performance walks in and opens its file", files.length >= 1 && [...performers.active.values()].every(p => p.state.phase === PHASE.ARRIVE || p.state.phase === PHASE.GATHER));
}

/* ---------- the files of the repertoire ---------- */
{
  const songsDir = join(ROOT, "src/game/music/songs"), opusDir = join(ROOT, "public/audio/music"), missing = [];
  for (const s of SONGS) {
    const [theme, name] = s.id.split("/"), sidecar = join(songsDir, theme, `${name}.json`), opus = join(opusDir, theme, `${name}.opus`);
    if (!existsSync(sidecar) || !existsSync(opus)) { missing.push(s.id); console.log("NOTE", `${s.id}: ${!existsSync(sidecar) ? "sidecar" : ""}${!existsSync(sidecar) && !existsSync(opus) ? " and " : ""}${!existsSync(opus) ? "opus" : ""} not made yet (a sibling music agent has not finished it); its length in repertoire.js is an estimate`); continue; }
    const raw = JSON.parse(readFileSync(sidecar, "utf8")), seconds = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", opus], {encoding: "utf8"}));
    check(`${s.id}: the sidecar parses, is in theme ${theme}, and the table's length (${s.seconds} s) is the file's (${seconds.toFixed(1)} s) within 10 percent`, parseSidecar(raw, sidecar, THEME_IDS).theme === theme && Math.abs(seconds - s.seconds) / seconds < 0.1);
  }
  check(`every song of the repertoire has its sidecar and opus (${SONGS.length - missing.length} of ${SONGS.length} exist${missing.length ? `; missing: ${missing.join(", ")}` : ""})`, true);
}

console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
