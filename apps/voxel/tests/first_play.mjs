// A recorded sound is never silent and never a stand-in the first time it is asked for (sfx/samples.js, audio.js holdPlay). Live audio in
// headless Chrome (a real AudioContext, not an offline render): every source the game starts is counted as a recording (a buffer longer
// than ATLAS_SECONDS: a decoded atlas) or a stand-in (an oscillator or a short noise buffer).
//   1. The audio start decodes EAGER_GROUPS and START_GROUPS; the time it takes is printed.
//   2. The first play of every recorded sound of those groups starts a recording at once (no stand-in).
//   3. A group that was released (unplayed for a while): the first play waits for the decode and then plays the recording, within
//      FIRST_PLAY_LATE (0.4 s), with no stand-in.
//   4. A large group kept warm (creature, as when a creature comes within CREATURE_AHEAD): its first play is a recording at once.
// Sounds with a crowd share (sfx/mix.js `share`: eat_soft, town_sow) are left out: only that share of their plays is meant to be heard.
// Run: NODE_PATH=<a node_modules with puppeteer> node tests/first_play.mjs     Exit code 1 when a check fails. About a minute.
import {withAudioPage} from "./helpers/audio_page.mjs";

/** Seconds a held play may take to sound (audio.js FIRST_PLAY_LATE) and a margin for the page's timers. */
const LATE_MS = 400, MARGIN_MS = 150;
let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };

const r = await withAudioPage(page => page.evaluate(async ({lateMs, marginMs}) => {
  const ATLAS_SECONDS = 5; // the shortest atlas is 6.9 s (workshop); a stand-in noise buffer is a second or two
  const A = await import("/src/game/audio.js"), S = await import("/src/game/sfx/samples.js"), M = await import("/src/game/sfx/mix.js");
  const I = await import("/src/game/sfx/samples/index.js"), T = await import("/src/game/sfx/town.js");
  const log = []; let cur = null;
  const bs = AudioBufferSourceNode.prototype.start, os = OscillatorNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...a) { log.push({name: cur, rec: this.buffer?.duration > ATLAS_SECONDS, ms: performance.now()}); return bs.apply(this, a); };
  OscillatorNode.prototype.start = function (...a) { log.push({name: cur, rec: false, ms: performance.now()}); return os.apply(this, a); };
  const wait = ms => new Promise(done => setTimeout(done, ms));
  const t0 = performance.now(), audio = A.createAudio({seed: 1});
  audio.startContext();
  const lib = await audio.ready;
  while (!audio.running) await wait(10);
  const ctx = audio.internals.ctx;
  await Promise.all([...S.EAGER_GROUPS, ...S.START_GROUPS].map(g => lib.wantGroup(ctx, g)));
  const startMs = performance.now() - t0;
  const out = {startMs, first: {}, held: {}, warm: {}};
  /** Command. Plays `name` once as the first request and returns what started during it (a held play starts later, see `held`). */
  const playOnce = async name => {
    cur = name; const from = log.length, voice = audio.play(name); cur = null;
    const now = log.slice(from);
    if (voice) audio.stopVoice(voice);
    await wait(60); // the stopped voice fades out (CHOKE_TAU) and is swept, so the 32-voice cap never refuses a later play
    return {rec: now.filter(e => e.rec).length, stand: now.filter(e => !e.rec).length};
  };
  const groupOf = new Map(I.SAMPLE_ATLASES.flatMap(a => Object.keys(a.takes).map(n => [n, a.group])));
  const started = new Set([...S.EAGER_GROUPS, ...S.START_GROUPS]);
  const names = [...[...groupOf].filter(([, g]) => started.has(g)).map(([n]) => n), ...T.TOWN_SOUNDS, ...T.RECORDED_OLD, ...Object.keys(T.SAME_AS), ...Object.keys(T.RETAKEN)]
    .filter(n => audio.names.includes(n) && M.MIX[n]?.share === undefined);
  for (const n of [...new Set(names)]) out.first[n] = await playOnce(n);
  // 3: release every group but the eager ones, then ask for a town sound and an item sound
  lib.releaseIdleGroups(ctx.currentTime + S.IDLE_RELEASE_SECONDS * 2);
  for (const n of ["town_scythe", "blade_clang"]) {
    const from = log.length, asked = performance.now();
    cur = n; audio.play(n); cur = null;
    const sync = log.length - from;
    await wait(lateMs + marginMs + 200);
    const after = log.slice(from).filter(e => e.ms >= asked);
    const firstRec = after.find(e => e.rec);
    out.held[n] = {sync, rec: after.filter(e => e.rec).length, stand: after.filter(e => !e.rec).length, ms: firstRec ? firstRec.ms - asked : null};
  }
  // 4: the creature group, warmed as the game does when a creature comes near
  await S.keepGroup("creature", ctx.currentTime);
  for (const n of ["foot_medium", "foot_small"]) out.warm[n] = await playOnce(n);
  return out;
}, {lateMs: LATE_MS, marginMs: MARGIN_MS}));

console.log(`audio start to every start group decoded: ${r.startMs.toFixed(0)} ms`);
const bad = Object.entries(r.first).filter(([, v]) => v.rec === 0 || v.stand > 0);
check(`the first play of each of ${Object.keys(r.first).length} recorded sounds of the start groups is a recording at once`, bad.length === 0, bad.slice(0, 12).map(([n, v]) => `${n} rec ${v.rec} stand-in ${v.stand}`).join("; "));
for (const [n, v] of Object.entries(r.held)) {
  check(`${n} after its group was released: nothing at once, then the recording within ${LATE_MS} ms, no stand-in`, v.sync === 0 && v.rec > 0 && v.stand === 0 && v.ms !== null && v.ms <= LATE_MS + MARGIN_MS, `${v.ms?.toFixed(0)} ms, rec ${v.rec}, stand-in ${v.stand}`);
}
for (const [n, v] of Object.entries(r.warm)) check(`${n} (creature group kept warm) is a recording at once`, v.rec > 0 && v.stand === 0, JSON.stringify(v));
process.exit(failed ? 1 : 0);
