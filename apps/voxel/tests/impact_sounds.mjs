// Impact sounds strike at the start of their take (sfx/strike.js): every take of every sound the Frontier plays at a tool's contact, played alone through samples.js playTake, reaches its strike
// within STRIKE_MAX_S of its start, so the sound heard is the sound of the frame the work cued it on. Also the pure functions' own checks. Real recordings, headless Chrome, the game's own audio code.
// Run: NODE_PATH=<a node_modules with puppeteer> node tests/impact_sounds.mjs     Exit code 1 when a check fails. Under a minute. No human has listened.
import {withAudioPage} from "./helpers/audio_page.mjs";
import {IMPACT_ALIGN, STRIKE_LEAD, strikeOffset, alignedTake} from "../src/game/sfx/strike.js";
import {CONTACTS} from "../src/game/frontier/world/activities.js";

/** The owner's bound: the sound starts within this of the contact (seconds). */
const STRIKE_MAX_S = 0.03;
/** The loudness reading of the test (seconds): its own, not strike.js's, so the check does not grade its own homework. */
const READ_S = 0.003;
/** Groups the contact sounds live in. */
const GROUPS = ["town", "townbed", "retake", "item", "material", "ui", "world", "water", "creature", "body", "machine"];
let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };

check("strikeOffset finds a hit after silence", Math.abs(strikeOffset(Float32Array.from({length: 1000}, (_, i) => (i < 500 ? 0 : 1)), 1000, 0.5) - 0.5) < 0.01);
check("strikeOffset of a take loud from the start is 0", strikeOffset(Float32Array.from({length: 1000}, () => 0.3), 1000, 0.5) === 0);
const hit = Float32Array.from({length: 4000}, (_, i) => (i < 1500 ? 0 : 1)), cut = alignedTake([1, 2], hit, 1000, 0.5);
check("alignedTake cuts the silence in front of the hit", Math.abs(cut[0] - 1.495) < 0.002 && Math.abs(cut[0] + cut[1] - 3) < 1e-9, JSON.stringify(cut));
check("alignedTake leaves a take that strikes at once", alignedTake([1.5, 1], hit, 1000, 0.5)[0] === 1.5);
check("the lead is short", STRIKE_LEAD <= 0.01);

// every sound a work act cues at its contact is aligned (the contact is the one impact event: activities.js CONTACTS)
const cued = new Set(Object.values(CONTACTS).flat().map(([, name]) => name));
const NOT_IMPACTS = new Set(["oven_roar", "page_flip", "leaf_rustle"]); // a fire and a rustle have no strike: they start when the thing starts
for (const name of cued) if (!NOT_IMPACTS.has(name)) check(`${name} is aligned to its strike`, name in IMPACT_ALIGN);

const names = Object.keys(IMPACT_ALIGN);
const r = await withAudioPage(page => page.evaluate(async ({names, groups, readS}) => {
  const OA = window.OA, S = await import("/src/game/sfx/samples.js"), out = {};
  await OA.render({seconds: 0.2, groups, script: () => {}}); // decodes the groups into the bank
  const mid = () => 0.5;
  for (const name of names) {
    const entry = S.sampleOf(name);
    if (!entry) { out[name] = null; continue; }
    out[name] = [];
    for (let i = 0; i < entry.at.length; i++) {
      const [, length] = entry.at[i], ctx = new OfflineAudioContext(1, Math.ceil((length + 0.1) * 48000), 48000), v = {k: {ctx}, out: ctx.destination, t: 0, pitch: 1, rand: mid, o: {}, end: 0};
      S.playTake(v, `alone:${name}:${i}`, {...entry, at: [entry.at[i]], peaks: [entry.peaks[i]], gains: [entry.gains[i]]});
      const x = (await ctx.startRendering()).getChannelData(0), w = Math.round(48000 * readS), rms = [];
      for (let k = 0; k + w <= x.length; k += 1) { let e = 0; for (let j = k; j < k + w; j += 4) e += x[j] ** 2; rms.push(Math.sqrt(e / (w / 4))); }
      const peak = Math.max(...rms), share = {}; for (const s of [0.1, 0.5]) share[s] = rms.findIndex(q => q >= s * peak) / 48000;
      out[name].push(share);
    }
  }
  return out;
}, {names, groups: GROUPS, readS: READ_S}));

for (const name of names) {
  const takes = r[name];
  if (!takes) { check(`${name} has recorded takes`, false, "not in the bank"); continue; }
  const share = IMPACT_ALIGN[name], worst = Math.max(...takes.map(t => t[share]));
  check(`${name} every take strikes within ${STRIKE_MAX_S * 1000} ms`, worst <= STRIKE_MAX_S, `${takes.length} takes, latest ${(worst * 1000).toFixed(0)} ms`);
}
if (failed) { console.log(`${failed} FAILED`); process.exit(1); }
console.log("all ok");
