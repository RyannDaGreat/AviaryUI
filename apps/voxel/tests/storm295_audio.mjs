// Storm Siren loudness (owner R287 wind budgets, agents/reports/windfix295.md): the siren renders offline in headless Chrome (the game's audio code, default volumes, the game's meter) next to the
// footsteps, and must sit under the GALE budget of tests/wind295.mjs (footsteps - 4 dB), at the volume the game plays it (stormrun.js SIREN_VOLUME). The tornado itself has no sound of its own: its
// wind joins the weather wind, which has its own ceiling (sound/windlevel.js), so that part is covered by tests/wind295.mjs.
// Run: NODE_PATH=<a node_modules with puppeteer> node tests/storm295_audio.mjs     Exit code 1 on a failed check. A meter, not an ear: nobody has listened.
import {withAudioPage} from "./helpers/audio_page.mjs";
import {SIREN_VOLUME} from "../src/game/weather/stormrun.js";

/** Same as tests/wind295.mjs: the gale budget in dB under the footsteps. */
const GALE_BELOW_STEPS_DB = 4;
/** Seconds rendered: the siren is 16 s long and one play is measured. */
const SECONDS = 18;

const measured = await withAudioPage(page => page.evaluate(async ({volume, seconds}) => {
  const W = await import("/tests/helpers/wind_sources.mjs"), O = await import("/tests/helpers/offline_audio.mjs");
  const ref = await W.referenceLevels();
  const siren = O.measure(await O.render({seconds, groups: ["body"], script: (a, t) => { if (t === 0) a.play("storm_siren", {volume}); }}), 0);
  const full = O.measure(await O.render({seconds, groups: ["body"], script: (a, t) => { if (t === 0) a.play("storm_siren", {volume: 1}); }}), 0);
  return {ref, siren, full};
}, {volume: SIREN_VOLUME, seconds: SECONDS}));

const gale = measured.ref.steps - GALE_BELOW_STEPS_DB;
console.log(`footsteps ${measured.ref.steps.toFixed(1)} dB, music ${measured.ref.music.toFixed(1)}; gale budget ${gale.toFixed(1)}; siren at volume 1: ${measured.full.loud.toFixed(1)} dB, at the game's volume ${SIREN_VOLUME}: ${measured.siren.loud.toFixed(1)} dB (peak ${measured.siren.peak.toFixed(1)})`);
const ok = measured.siren.loud <= gale;
console.log(ok ? "ok   storm siren is under the gale budget" : "FAIL storm siren is over the gale budget");
console.log("RESULT " + JSON.stringify(measured));
process.exit(ok ? 0 : 1);
