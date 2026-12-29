// Crowd eating (owner 2026-12-29: residents eating made "the most disgusting, nasty, awful noises"). Renders a hall of eaters offline in headless Chrome
// with the game's own audio code (the Frontier's numbers: act "eat", 3.5 s cycle, bites at 0.9, 1.9, 2.9 s, eat_soft at volume 0.5) and fails when copies of
// the bite stack past the cap of sfx/mix.js, when the hall is not well under a footstep, or when a far eater is heard.
// Run: NODE_PATH=<a node_modules with puppeteer> node tests/crowd_eating.mjs     Exit code 1 when a check fails. About a minute. No human has listened: the numbers are a meter.
import {withAudioPage} from "./helpers/audio_page.mjs";
import {MIX, crowdVerdict} from "../src/game/sfx/mix.js";

/** The hall must sit this many dB under one footstep on grass (the quietest thing a player listens for). */
const HALL_BELOW_STEP_DB = 6;
let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

check("crowdVerdict doctests", same(crowdVerdict([0.2], 0.1, 2), {play: true, drop: -1}) && same(crowdVerdict([0.2, 0.05], 0.1, 2), {play: true, drop: 1}) && same(crowdVerdict([0.2, 0.3], 0.1, 2), {play: false, drop: -1}));
check("eat_soft has a crowd row", MIX.eat_soft?.poly >= 1 && MIX.eat_soft.share > 0 && MIX.eat_soft.share < 1 && MIX.eat_soft.range > 0);

const r = await withAudioPage(page => page.evaluate(async () => {
  const OA = window.OA, CYCLE = 3.5, BITES = [0.9, 1.9, 2.9], VOLUME = 0.5, SECONDS = 14;
  let s = 7; const rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const hall = Array.from({length: 30}, (_, i) => ({x: -6 + (i % 6) * 2.4, z: 3 + Math.floor(i / 6) * 2.4, phase: rnd() * CYCLE}));
  const eat = async eaters => {
    let maxVoices = 0, prev = -1;
    const samples = await OA.render({seconds: SECONDS, groups: ["body"], script: (audio, t) => {
      for (const e of eaters) for (let c = Math.floor((t - e.phase) / CYCLE) - 1; c <= Math.floor((t - e.phase) / CYCLE); c++) for (const b of BITES) {
        const at = e.phase + c * CYCLE + b;
        if (at > prev && at <= t && at >= 0) audio.play("eat_soft", {x: e.x, y: 1, z: e.z, volume: VOLUME});
      }
      prev = t; maxVoices = Math.max(maxVoices, audio.stats().voices);
    }});
    return {maxVoices, ...OA.measure(samples, 1)};
  };
  const step = OA.measure(await OA.render({seconds: 2, groups: ["body"], script: (audio, t) => { if (t === 0) audio.play("step_grass"); }}), 0);
  return {step, hall: await eat(hall), near: await eat([{x: 0, z: 3, phase: 0.3}]), far: await eat([{x: 0, z: 20, phase: 0.3}])};
}));
console.log(JSON.stringify(r));
check(`a hall of 30 eaters never plays more than ${MIX.eat_soft.poly} bites at once`, r.hall.maxVoices <= MIX.eat_soft.poly, `max ${r.hall.maxVoices}`);
check(`the hall sits ${HALL_BELOW_STEP_DB} dB under a footstep`, r.hall.loud <= r.step.loud - HALL_BELOW_STEP_DB, `hall ${r.hall.loud.toFixed(1)} dB, step ${r.step.loud.toFixed(1)} dB`);
check("one eater 3 blocks away is heard", r.near.loud > -70, `${r.near.loud.toFixed(1)} dB`);
check("an eater 20 blocks away is not heard", r.far.maxVoices === 0, `${r.far.maxVoices} voices`);
process.exit(failed ? 1 : 0);
